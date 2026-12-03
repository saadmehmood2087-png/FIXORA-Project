import { FirebaseError } from 'firebase/app';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { UserRole } from '../types';
import {
  getFirebaseAuth,
  isFirebaseConfigured,
  missingFirebaseConfigKeys,
} from './firebase';
import {
  ensureUserProfileDocInFirestore,
  fetchCustomerProfileFromFirestore,
} from './firestoreService';

/** Publicly registrable roles only — Admin signup is strictly forbidden. */
export type AuthRole = 'customer' | 'technician';

export interface AuthSessionUser {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  /** True once Firebase Auth custom claims and Firestore users/{uid} role verification finish. */
  roleVerified: boolean;
}

export { missingFirebaseConfigKeys };
export const isFirebaseAuthConfigured = isFirebaseConfigured;

const ROLE_STORAGE_KEY = 'fixora_firebase_auth_roles_v1';

export function isAuthorizedAdminUser(user: AuthSessionUser | null): boolean {
  return Boolean(user && user.role === 'admin' && user.roleVerified);
}

function assertAllowedPublicRole(role: string): AuthRole {
  if (role === 'customer' || role === 'technician') {
    return role;
  }
  throw new Error('Only Customer and Technician accounts can be registered publicly.');
}

function readStoredRolesMap(): Record<string, AuthRole> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(ROLE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, AuthRole> = {};
    for (const [uid, value] of Object.entries(parsed)) {
      // Never trust or read 'admin' from browser localStorage
      if (value === 'customer' || value === 'technician') {
        clean[uid] = value;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveNonAdminRoleCache(uid: string, role: AuthRole): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = readStoredRolesMap();
    existing[uid] = role;
    window.localStorage.setItem(ROLE_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

function getStoredNonAdminRole(uid: string): AuthRole | null {
  const existing = readStoredRolesMap();
  return existing[uid] ?? null;
}

function buildUnverifiedSessionUser(
  user: User,
  fallbackRole: AuthRole = 'customer'
): AuthSessionUser {
  const storedRole = getStoredNonAdminRole(user.uid);
  const role: AuthRole = storedRole ?? fallbackRole;
  const email = user.email ?? '';
  const fallbackName = email ? email.split('@')[0] : 'FIXORA User';
  return {
    uid: user.uid,
    email,
    displayName: user.displayName?.trim() || fallbackName,
    role,
    roleVerified: false,
  };
}

/**
 * Verifies the user's authoritative role from Firebase Auth custom claims,
 * server-side Firebase Admin SDK token verification (`/api/admin/verify`),
 * and Firestore `users/{uid}.role`.
 * Automatically repairs missing `users/{uid}` documents on sign-in for non-admin users.
 * Never grants admin privileges from frontend code, client inputs, or localStorage.
 */
async function resolveAuthoritativeSessionUser(
  firebaseUser: User
): Promise<AuthSessionUser> {
  const email = firebaseUser.email ?? '';
  const fallbackName = email ? email.split('@')[0] : 'FIXORA User';
  let displayName = firebaseUser.displayName?.trim() || fallbackName;
  let hasAdminClaim = false;
  let serverVerifiedAdmin = false;

  try {
    const tokenResult = await firebaseUser.getIdTokenResult();
    hasAdminClaim =
      tokenResult.claims.admin === true || tokenResult.claims.role === 'admin';

    if (tokenResult.token) {
      try {
        const resp = await fetch('/api/admin/verify', {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${tokenResult.token}`,
          },
        });
        if (resp.ok) {
          const data = (await resp.json()) as { isAdmin?: boolean };
          serverVerifiedAdmin = data.isAdmin === true;
        }
      } catch {
        // Server verification unavailable in static preview; rely on Firebase claims & Firestore
      }
    }
  } catch {
    hasAdminClaim = false;
  }

  let firestoreRole: UserRole | undefined;
  let firestoreReadSucceeded = false;
  let firestoreDocExists = false;
  try {
    const profile = await fetchCustomerProfileFromFirestore(firebaseUser.uid);
    firestoreReadSucceeded = true;
    if (profile) {
      firestoreDocExists = true;
      firestoreRole = profile.role;
      if (profile.name && profile.name !== 'FIXORA Customer') {
        displayName = profile.name;
      }
    }
  } catch {
    // Firestore profile read failed
  }

  let resolvedRole: UserRole;
  if (serverVerifiedAdmin || hasAdminClaim || firestoreRole === 'admin') {
    resolvedRole = 'admin';
  } else if (firestoreRole === 'technician' || firestoreRole === 'customer') {
    resolvedRole = firestoreRole;
    saveNonAdminRoleCache(firebaseUser.uid, firestoreRole);
  } else {
    resolvedRole = getStoredNonAdminRole(firebaseUser.uid) ?? 'customer';
    if (firestoreReadSucceeded && (!firestoreDocExists || !firestoreRole)) {
      try {
        await ensureUserProfileDocInFirestore({
          uid: firebaseUser.uid,
          name: displayName,
          email,
          role: resolvedRole,
        });
      } catch {
        // Profile completion / manual save will retry if rules reject initial sync
      }
    }
  }

  return {
    uid: firebaseUser.uid,
    email,
    displayName,
    role: resolvedRole,
    roleVerified: true,
  };
}

export function mapFirebaseAuthError(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/user-disabled':
        return 'This account has been disabled. Please contact FIXORA support.';
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'Invalid email or password. Please check your credentials and try again.';
      case 'auth/email-already-in-use':
        return 'An account with this email already exists. Try logging in instead.';
      case 'auth/weak-password':
        return 'Password is too weak. Please use at least 6 characters.';
      case 'auth/missing-password':
        return 'Please enter your password.';
      case 'auth/operation-not-allowed':
        return 'Email/Password sign-in is not enabled in Firebase Console yet. Enable it under Authentication → Sign-in method.';
      case 'auth/too-many-requests':
        return 'Too many failed attempts. Please wait a few minutes before trying again.';
      case 'auth/network-request-failed':
        return 'Network error while connecting to Firebase. Check your internet connection and try again.';
      case 'auth/invalid-api-key':
      case 'auth/configuration-not-found':
      case 'auth/app-not-authorized':
        return 'Firebase Authentication configuration is invalid or incomplete. Verify your VITE_FIREBASE_* credentials.';
      default:
        return error.message || 'Authentication failed. Please try again.';
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Authentication failed. Please try again.';
}

export function subscribeToAuthSession(
  onSessionChange: (user: AuthSessionUser | null) => void
): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    onSessionChange(null);
    return () => {};
  }

  let activeEventId = 0;

  return onAuthStateChanged(auth, (firebaseUser) => {
    const eventId = ++activeEventId;
    if (!firebaseUser) {
      onSessionChange(null);
      return;
    }

    // Emit immediate non-admin unverified session while verifying Firebase claims & Firestore role
    onSessionChange(buildUnverifiedSessionUser(firebaseUser));

    void resolveAuthoritativeSessionUser(firebaseUser).then((verifiedUser) => {
      if (eventId === activeEventId) {
        onSessionChange(verifiedUser);
      }
    });
  });
}

export async function signUpWithEmailPassword(params: {
  fullName: string;
  email: string;
  password: string;
  role: AuthRole;
}): Promise<AuthSessionUser> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error(
      `Firebase Authentication is not configured yet. Missing: ${missingFirebaseConfigKeys.join(', ')}.`
    );
  }

  // Strictly enforce non-admin public registration
  const safeRole = assertAllowedPublicRole(params.role);
  const trimmedName = params.fullName.trim();
  const trimmedEmail = params.email.trim();

  await setPersistence(auth, browserLocalPersistence);
  const credential = await createUserWithEmailAndPassword(
    auth,
    trimmedEmail,
    params.password
  );

  if (trimmedName) {
    await updateProfile(credential.user, { displayName: trimmedName });
  }

  saveNonAdminRoleCache(credential.user.uid, safeRole);

  const displayName =
    trimmedName || credential.user.displayName || trimmedEmail.split('@')[0];
  const email = credential.user.email ?? trimmedEmail;

  // Ensure initial Firestore profile document is persisted immediately with non-admin role
  try {
    await credential.user.getIdToken(true);
    await ensureUserProfileDocInFirestore({
      uid: credential.user.uid,
      name: displayName,
      email,
      role: safeRole,
    });
  } catch {
    try {
      await new Promise((resolve) => setTimeout(resolve, 300));
      await ensureUserProfileDocInFirestore({
        uid: credential.user.uid,
        name: displayName,
        email,
        role: safeRole,
      });
    } catch (syncErr) {
      console.warn('Initial Firestore user profile sync deferred:', syncErr);
    }
  }

  return {
    uid: credential.user.uid,
    email,
    displayName,
    role: safeRole,
    roleVerified: true,
  };
}

export async function loginWithEmailPassword(params: {
  email: string;
  password: string;
}): Promise<AuthSessionUser> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error(
      `Firebase Authentication is not configured yet. Missing: ${missingFirebaseConfigKeys.join(', ')}.`
    );
  }

  const trimmedEmail = params.email.trim();
  await setPersistence(auth, browserLocalPersistence);
  const credential = await signInWithEmailAndPassword(auth, trimmedEmail, params.password);

  return resolveAuthoritativeSessionUser(credential.user);
}

export async function sendPasswordResetForEmail(email: string): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error(
      `Firebase Authentication is not configured yet. Missing: ${missingFirebaseConfigKeys.join(', ')}.`
    );
  }
  const trimmedEmail = email.trim();
  if (!trimmedEmail) {
    throw new Error('Please enter your email address first.');
  }
  await sendPasswordResetEmail(auth, trimmedEmail);
}

export async function logoutCurrentUser(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  await signOut(auth);
}
