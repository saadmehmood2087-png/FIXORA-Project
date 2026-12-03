import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth, type DecodedIdToken, type UserRecord } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

const ADMIN_BOOTSTRAP_DOC_PATH = 'system/admin_bootstrap';
const USERS_COLLECTION = 'users';

/** In-process one-time latch supplementing the persistent Firestore lock document. */
let bootstrapCompletedInProcess = false;

function sanitizeServerEnv(raw: string | undefined): string {
  if (!raw) return '';
  let cleaned = raw.trim();
  if (cleaned.endsWith(',')) {
    cleaned = cleaned.slice(0, -1).trim();
  }
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (
    !cleaned ||
    cleaned.startsWith('MY_') ||
    cleaned.startsWith('YOUR_') ||
    cleaned === 'undefined'
  ) {
    return '';
  }
  return cleaned;
}

type ServiceAccountParseResult =
  | { status: 'not_configured' }
  | { status: 'invalid'; error: string }
  | { status: 'valid'; serviceAccount: ServiceAccount; projectId: string };

/**
 * Safely parses the server-only FIREBASE_SERVICE_ACCOUNT_JSON secret.
 * Never logs or includes secret values or private keys in error messages.
 */
function parseServiceAccountFromEnv(): ServiceAccountParseResult {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() || '';
  if (
    !raw ||
    raw === 'undefined' ||
    raw.startsWith('MY_') ||
    raw.startsWith('YOUR_')
  ) {
    return { status: 'not_configured' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
    // Handle double-encoded JSON strings from env secret editors
    if (typeof parsed === 'string') {
      parsed = JSON.parse(parsed);
    }
  } catch {
    // Handle outer single quotes wrapping JSON in .env files
    if (
      (raw.startsWith("'") && raw.endsWith("'")) ||
      (raw.startsWith('"') && raw.endsWith('"'))
    ) {
      try {
        const unwrapped = raw.slice(1, -1).trim();
        parsed = JSON.parse(unwrapped);
        if (typeof parsed === 'string') {
          parsed = JSON.parse(parsed);
        }
      } catch {
        return {
          status: 'invalid',
          error:
            'FIREBASE_SERVICE_ACCOUNT_JSON could not be parsed as valid JSON. Verify that the complete service account JSON is stored intact on the server.',
        };
      }
    } else {
      return {
        status: 'invalid',
        error:
          'FIREBASE_SERVICE_ACCOUNT_JSON could not be parsed as valid JSON. Verify that the complete service account JSON is stored intact on the server.',
      };
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      status: 'invalid',
      error:
        'FIREBASE_SERVICE_ACCOUNT_JSON must contain a valid Google Cloud service account JSON object.',
    };
  }

  const record = parsed as Record<string, unknown>;
  const projectId =
    typeof record.project_id === 'string'
      ? record.project_id.trim()
      : typeof record.projectId === 'string'
        ? record.projectId.trim()
        : '';
  const clientEmail =
    typeof record.client_email === 'string'
      ? record.client_email.trim()
      : typeof record.clientEmail === 'string'
        ? record.clientEmail.trim()
        : '';
  const rawPrivateKey =
    typeof record.private_key === 'string'
      ? record.private_key
      : typeof record.privateKey === 'string'
        ? record.privateKey
        : '';
  const privateKey = rawPrivateKey.replace(/\\n/g, '\n').trim();

  if (
    !projectId ||
    !clientEmail ||
    !privateKey ||
    !privateKey.includes('BEGIN') ||
    !privateKey.includes('PRIVATE KEY')
  ) {
    return {
      status: 'invalid',
      error:
        'FIREBASE_SERVICE_ACCOUNT_JSON is missing required service account fields (project_id, client_email, or private_key).',
    };
  }

  return {
    status: 'valid',
    projectId,
    serviceAccount: {
      projectId,
      clientEmail,
      privateKey,
    },
  };
}

function getExplicitFirebaseProjectId(): string {
  return (
    sanitizeServerEnv(process.env.FIREBASE_PROJECT_ID) ||
    sanitizeServerEnv(process.env.VITE_FIREBASE_PROJECT_ID)
  );
}

export function getFirebaseProjectId(): string {
  const explicit = getExplicitFirebaseProjectId();
  if (explicit) return explicit;
  const parsed = parseServiceAccountFromEnv();
  return parsed.status === 'valid' ? parsed.projectId : '';
}

export function getFirestoreDatabaseId(): string {
  const raw =
    sanitizeServerEnv(process.env.FIREBASE_DATABASE_ID) ||
    sanitizeServerEnv(process.env.VITE_FIREBASE_DATABASE_ID);
  return raw && raw !== '(default)' ? raw : '';
}

export function getConfiguredInitialAdminEmail(): string {
  return sanitizeServerEnv(process.env.FIXORA_ADMIN_EMAIL).toLowerCase();
}

export function getConfiguredBootstrapToken(): string {
  return sanitizeServerEnv(process.env.FIXORA_ADMIN_BOOTSTRAP_TOKEN);
}

export function isBootstrapCompletedInProcess(): boolean {
  return bootstrapCompletedInProcess;
}

/**
 * Initializes Firebase Admin SDK once using the server-only
 * FIREBASE_SERVICE_ACCOUNT_JSON secret via cert(), falling back safely to
 * Application Default Credentials (ADC) only when no service account JSON is set.
 * Never logs or exposes credentials.
 */
export function getFirebaseAdminApp(): App | null {
  if (getApps().length > 0) {
    return getApp();
  }

  const serviceAccountResult = parseServiceAccountFromEnv();
  if (serviceAccountResult.status === 'valid') {
    const projectId =
      getExplicitFirebaseProjectId() || serviceAccountResult.projectId;
    return initializeApp({
      credential: cert(serviceAccountResult.serviceAccount),
      projectId,
    });
  }

  // If FIREBASE_SERVICE_ACCOUNT_JSON is set but invalid, do not silently fall back to ADC.
  if (serviceAccountResult.status === 'invalid') {
    return null;
  }

  // Safe fallback to Application Default Credentials when FIREBASE_SERVICE_ACCOUNT_JSON is unset.
  const projectId = getExplicitFirebaseProjectId();
  if (!projectId) return null;

  return initializeApp({ projectId });
}

export function getFirebaseAdminAuth() {
  const app = getFirebaseAdminApp();
  if (!app) return null;
  return getAuth(app);
}

export function getFirebaseAdminDb(): Firestore | null {
  const app = getFirebaseAdminApp();
  if (!app) return null;

  const databaseId = getFirestoreDatabaseId();
  return databaseId ? getFirestore(app, databaseId) : getFirestore(app);
}

/**
 * Timing-safe comparison for private server-side bootstrap tokens.
 */
export function verifyBootstrapTokenTimingSafe(
  providedToken: string,
  expectedToken: string
): boolean {
  if (!providedToken || !expectedToken) return false;
  const providedBuf = Buffer.from(providedToken, 'utf8');
  const expectedBuf = Buffer.from(expectedToken, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function mapAdminSdkBootstrapError(err: unknown): {
  statusCode: number;
  message: string;
} {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err);
  // Defense in depth: never echo messages that could accidentally include key material
  const safeMessage =
    rawMessage.includes('PRIVATE KEY') || rawMessage.includes('private_key')
      ? 'Firebase Admin SDK credential configuration error.'
      : rawMessage;
  const lower = `${code} ${safeMessage}`.toLowerCase();

  if (lower.includes('already') || lower.includes('locked')) {
    return { statusCode: 409, message: safeMessage };
  }

  if (lower.includes('firebase_service_account_json')) {
    return { statusCode: 503, message: safeMessage };
  }

  if (
    lower.includes('permission_denied') ||
    lower.includes('insufficient-permission') ||
    lower.includes('insufficient permission') ||
    lower.includes('7 permission_denied') ||
    lower.includes('forbidden') ||
    lower.includes('caller does not have permission')
  ) {
    return {
      statusCode: 403,
      message:
        'Firebase Admin SDK permission denied. Verify that the configured service account has roles/firebaseauth.admin and roles/datastore.user in Google Cloud IAM on your Firebase project, then retry.',
    };
  }

  if (
    lower.includes('credential') ||
    lower.includes('could not load the default credentials') ||
    lower.includes('metadata') ||
    lower.includes('invalid_grant') ||
    lower.includes('private key')
  ) {
    return {
      statusCode: 503,
      message:
        'Firebase Admin SDK credentials are not available or invalid. Set a valid server-only FIREBASE_SERVICE_ACCOUNT_JSON environment variable (or configure Application Default Credentials) and retry.',
    };
  }

  return {
    statusCode: 400,
    message: safeMessage || 'Initial admin bootstrap failed.',
  };
}

export interface VerifiedAdminResult {
  uid: string;
  email: string;
  isAdmin: boolean;
  hasAdminClaim: boolean;
  decoded: DecodedIdToken;
}

/**
 * Verifies a Firebase ID token on the server using Firebase Admin SDK.
 * Checks Firebase Auth custom claims (`admin === true` or `role === 'admin'`).
 * If IAM Firestore read is available, also verifies `users/{uid}.role === 'admin'`.
 */
export async function verifyFirebaseUserAndAdminStatus(
  idToken: string
): Promise<VerifiedAdminResult> {
  const adminAuth = getFirebaseAdminAuth();
  if (!adminAuth) {
    const saStatus = parseServiceAccountFromEnv();
    if (saStatus.status === 'invalid') {
      throw new Error(saStatus.error);
    }
    throw new Error(
      'Firebase Admin SDK is not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON or VITE_FIREBASE_PROJECT_ID in your server environment.'
    );
  }

  const decoded = await adminAuth.verifyIdToken(idToken);
  const hasAdminClaim = decoded.admin === true || decoded.role === 'admin';

  let hasFirestoreAdminRole = false;
  if (!hasAdminClaim) {
    const db = getFirebaseAdminDb();
    if (db) {
      try {
        const userSnap = await db.collection(USERS_COLLECTION).doc(decoded.uid).get();
        hasFirestoreAdminRole = userSnap.exists && userSnap.data()?.role === 'admin';
      } catch {
        // Server service account may not have IAM Firestore viewer role yet;
        // rely strictly on verified Firebase ID token custom claims.
        hasFirestoreAdminRole = false;
      }
    }
  }

  return {
    uid: decoded.uid,
    email: (decoded.email || '').toLowerCase(),
    isAdmin: hasAdminClaim || hasFirestoreAdminRole,
    hasAdminClaim,
    decoded,
  };
}

export interface AdminRequest extends Request {
  verifiedAdmin?: VerifiedAdminResult;
}

/**
 * Express middleware that protects server-side admin routes using Firebase Admin SDK
 * ID token verification and authoritative admin role checks.
 */
export async function requireServerAdminAuth(
  req: AdminRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: 'Authentication required. Missing Firebase ID token.',
    });
    return;
  }

  try {
    const verified = await verifyFirebaseUserAndAdminStatus(token);
    if (!verified.isAdmin) {
      res.status(403).json({
        error: 'Access denied. Administrator privileges are required.',
      });
      return;
    }
    req.verifiedAdmin = verified;
    next();
  } catch {
    res.status(401).json({
      error: 'Invalid or expired Firebase authentication token.',
    });
  }
}

/**
 * Returns non-sensitive readiness booleans for server-side initial admin bootstrap.
 * Never exposes emails, tokens, private keys, UIDs, or internal metadata.
 */
export async function getBootstrapReadinessStatus(): Promise<{
  firebaseProjectConfigured: boolean;
  serviceAccountConfigured: boolean;
  projectIdMatches: boolean;
  authConnected: boolean;
  firestoreConnected: boolean;
  authStatus: 'ok' | 'permission_denied' | 'error' | 'not_configured';
  firestoreStatus: 'ok' | 'permission_denied' | 'error' | 'not_configured';
  adminEmailConfigured: boolean;
  bootstrapTokenConfigured: boolean;
  readyToRun: boolean;
  initialized: boolean | null;
}> {
  const serviceAccountResult = parseServiceAccountFromEnv();
  const serviceAccountConfigured = serviceAccountResult.status === 'valid';
  const explicitProjectId = getExplicitFirebaseProjectId();
  const firebaseProjectConfigured = Boolean(getFirebaseProjectId());
  const projectIdMatches =
    serviceAccountResult.status === 'valid'
      ? !explicitProjectId || serviceAccountResult.projectId === explicitProjectId
      : false;
  const adminEmailConfigured = Boolean(getConfiguredInitialAdminEmail());
  const bootstrapTokenConfigured = Boolean(getConfiguredBootstrapToken());

  let initialized: boolean | null = bootstrapCompletedInProcess ? true : null;
  let firestoreConnected = false;
  let firestoreStatus: 'ok' | 'permission_denied' | 'error' | 'not_configured' =
    'not_configured';
  let authConnected = false;
  let authStatus: 'ok' | 'permission_denied' | 'error' | 'not_configured' =
    'not_configured';

  const classifyConnectivityError = (
    err: unknown
  ): 'permission_denied' | 'error' => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const msg = err instanceof Error ? err.message : '';
    const lower = `${code} ${msg}`.toLowerCase();
    if (
      lower.includes('permission_denied') ||
      lower.includes('insufficient-permission') ||
      lower.includes('insufficient permission') ||
      lower.includes('forbidden') ||
      lower.includes('7 permission_denied')
    ) {
      return 'permission_denied';
    }
    return 'error';
  };

  if (firebaseProjectConfigured && serviceAccountResult.status !== 'invalid') {
    const db = getFirebaseAdminDb();
    if (db) {
      try {
        const lockSnap = await db.doc(ADMIN_BOOTSTRAP_DOC_PATH).get();
        firestoreConnected = true;
        firestoreStatus = 'ok';
        if (lockSnap.exists && lockSnap.data()?.initialized === true) {
          bootstrapCompletedInProcess = true;
          initialized = true;
        } else if (!bootstrapCompletedInProcess) {
          initialized = false;
        }
      } catch (err) {
        firestoreConnected = false;
        firestoreStatus = classifyConnectivityError(err);
        if (!bootstrapCompletedInProcess) {
          initialized = null;
        }
      }
    }

    const adminAuth = getFirebaseAdminAuth();
    if (adminAuth) {
      try {
        await adminAuth.listUsers(1);
        authConnected = true;
        authStatus = 'ok';
      } catch (err) {
        authConnected = false;
        authStatus = classifyConnectivityError(err);
      }
    }
  }

  const projectMismatch =
    serviceAccountResult.status === 'valid' && !projectIdMatches;

  return {
    firebaseProjectConfigured,
    serviceAccountConfigured,
    projectIdMatches,
    authConnected,
    firestoreConnected,
    authStatus,
    firestoreStatus,
    adminEmailConfigured,
    bootstrapTokenConfigured,
    readyToRun:
      firebaseProjectConfigured &&
      serviceAccountResult.status !== 'invalid' &&
      !projectMismatch &&
      authConnected &&
      firestoreConnected &&
      adminEmailConfigured &&
      bootstrapTokenConfigured &&
      initialized !== true,
    initialized,
  };
}

export interface BootstrapInitialAdminResult {
  uid: string;
  email: string;
  createdNewUser: boolean;
  needsPasswordSetup: boolean;
  initializedAt: string;
}

function isUserNotFoundError(err: unknown): boolean {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: unknown }).code) === 'auth/user-not-found';
  }
  return false;
}

/**
 * Atomically provisions the FIRST AND ONLY authorized FIXORA admin account
 * using Firebase Admin SDK custom claims + Firestore `users/{uid}` + a permanent
 * `system/admin_bootstrap` lock document.
 *
 * Security invariants:
 * - Only grants admin to the exact server-configured `FIXORA_ADMIN_EMAIL`.
 * - Creates the Firebase Auth account WITHOUT inventing or setting a password if it
 *   does not exist yet; the admin sets their password privately via Firebase password reset
 *   or Firebase Console.
 * - Permanently refuses to run if `system/admin_bootstrap` already exists, if any
 *   `users` document already has `role == 'admin'`, or if the user already holds admin claims.
 * - Preserves all existing customer and technician accounts untouched.
 */
export async function bootstrapSingleInitialAdmin(params: {
  targetEmail: string;
  expectedUid?: string;
}): Promise<BootstrapInitialAdminResult> {
  if (bootstrapCompletedInProcess) {
    throw new Error(
      'Initial admin account has already been set up. Additional admin bootstrap attempts are permanently blocked.'
    );
  }

  const configuredEmail = getConfiguredInitialAdminEmail();
  if (!configuredEmail) {
    throw new Error(
      'FIXORA_ADMIN_EMAIL is not configured on the server. Set FIXORA_ADMIN_EMAIL in server environment variables first.'
    );
  }

  const normalizedEmail = params.targetEmail.trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('A valid admin email address is required.');
  }

  if (normalizedEmail !== configuredEmail) {
    throw new Error(
      'Only the server-configured FIXORA_ADMIN_EMAIL is permitted to receive the initial admin role.'
    );
  }

  const adminAuth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();

  if (!adminAuth || !db) {
    const saStatus = parseServiceAccountFromEnv();
    if (saStatus.status === 'invalid') {
      throw new Error(saStatus.error);
    }
    throw new Error(
      'Firebase Admin SDK is not initialized. Set FIREBASE_SERVICE_ACCOUNT_JSON or VITE_FIREBASE_PROJECT_ID in your server environment.'
    );
  }

  const bootstrapRef = db.doc(ADMIN_BOOTSTRAP_DOC_PATH);

  // 1. Pre-check permanent lock and existing admin accounts BEFORE creating or modifying any Auth user
  const preLockSnap = await bootstrapRef.get();
  if (preLockSnap.exists && preLockSnap.data()?.initialized === true) {
    bootstrapCompletedInProcess = true;
    throw new Error(
      'Initial admin account has already been initialized. Additional admin provisioning is permanently locked.'
    );
  }

  const existingAdminsSnap = await db
    .collection(USERS_COLLECTION)
    .where('role', '==', 'admin')
    .limit(1)
    .get();

  if (!existingAdminsSnap.empty) {
    bootstrapCompletedInProcess = true;
    throw new Error(
      'An authorized admin account already exists. Initial admin bootstrap is permanently locked.'
    );
  }

  // 2. Look up the configured admin email in Firebase Auth; create it WITHOUT any password if absent
  let userRecord: UserRecord;
  let createdNewUser = false;

  try {
    userRecord = await adminAuth.getUserByEmail(normalizedEmail);
  } catch (lookupErr) {
    if (!isUserNotFoundError(lookupErr)) {
      throw lookupErr;
    }

    if (params.expectedUid) {
      throw new Error(
        'Authenticated user does not match an existing Firebase Auth account for FIXORA_ADMIN_EMAIL.'
      );
    }

    // Create the Firebase Auth user with NO password (never invent or hardcode a password)
    userRecord = await adminAuth.createUser({
      email: normalizedEmail,
      displayName: 'FIXORA Administrator',
      emailVerified: false,
    });
    createdNewUser = true;
  }

  if (params.expectedUid && userRecord.uid !== params.expectedUid) {
    throw new Error(
      'Authenticated user UID does not match the configured initial admin email account.'
    );
  }

  if (
    userRecord.customClaims?.admin === true ||
    userRecord.customClaims?.role === 'admin'
  ) {
    bootstrapCompletedInProcess = true;
    throw new Error(
      'This account already holds Firebase Auth admin custom claims. Initial admin bootstrap is already complete.'
    );
  }

  const userDocRef = db.collection(USERS_COLLECTION).doc(userRecord.uid);
  const nowIso = new Date().toISOString();

  // 3. Atomically claim the one-time bootstrap lock in Firestore before granting custom claims
  await db.runTransaction(async (tx) => {
    const lockSnap = await tx.get(bootstrapRef);
    if (lockSnap.exists && lockSnap.data()?.initialized === true) {
      throw new Error(
        'Initial admin account has already been initialized. Additional admin provisioning is permanently locked.'
      );
    }

    const existingUserSnap = await tx.get(userDocRef);
    const existingUserData = existingUserSnap.exists ? existingUserSnap.data() : {};

    tx.set(bootstrapRef, {
      initialized: true,
      singleAdminPolicy: true,
      adminUid: userRecord.uid,
      adminEmail: normalizedEmail,
      createdNewAuthUser: createdNewUser,
      initializedAt: nowIso,
    });

    tx.set(
      userDocRef,
      {
        id: userRecord.uid,
        name:
          (typeof existingUserData?.name === 'string' && existingUserData.name.trim()) ||
          userRecord.displayName ||
          'FIXORA Administrator',
        email: normalizedEmail,
        phone: typeof existingUserData?.phone === 'string' ? existingUserData.phone : '',
        city: typeof existingUserData?.city === 'string' ? existingUserData.city : 'Sahiwal',
        address:
          typeof existingUserData?.address === 'string' ? existingUserData.address : '',
        authMode: 'firebase-auth',
        role: 'admin',
        updatedAt: nowIso,
      },
      { merge: true }
    );
  });

  // 4. Assign authoritative Firebase Auth custom claims via Firebase Admin SDK
  try {
    const existingClaims = userRecord.customClaims ?? {};
    await adminAuth.setCustomUserClaims(userRecord.uid, {
      ...existingClaims,
      role: 'admin',
      admin: true,
    });
  } catch (claimErr) {
    // Roll back lock document if custom claim assignment fails
    try {
      await bootstrapRef.delete();
    } catch {
      // Best-effort rollback
    }
    throw claimErr;
  }

  bootstrapCompletedInProcess = true;

  const hasPasswordProvider = userRecord.providerData.some(
    (provider) => provider.providerId === 'password'
  );

  return {
    uid: userRecord.uid,
    email: normalizedEmail,
    createdNewUser,
    needsPasswordSetup: createdNewUser || !hasPasswordProvider,
    initializedAt: nowIso,
  };
}

export type ServerTechnicianApprovalStatus =
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Suspended';

function formatAdminSdkTechnicianDoc(
  uid: string,
  data: Record<string, unknown>
): Record<string, unknown> {
  const approvalStatus: ServerTechnicianApprovalStatus =
    data.approvalStatus === 'Pending Approval' ||
    data.approvalStatus === 'Approved' ||
    data.approvalStatus === 'Rejected' ||
    data.approvalStatus === 'Suspended'
      ? data.approvalStatus
      : 'Pending Approval';

  const nowIso =
    typeof data.updatedAt === 'string' && data.updatedAt
      ? data.updatedAt
      : new Date().toISOString();
  const email = typeof data.email === 'string' ? data.email : '';
  const fullName =
    typeof data.fullName === 'string' && data.fullName.trim()
      ? data.fullName.trim()
      : typeof data.name === 'string' && data.name.trim()
      ? data.name.trim()
      : email
      ? email.split('@')[0]
      : 'FIXORA Technician';

  const primarySkill =
    typeof data.primarySkill === 'string' && data.primarySkill.trim()
      ? data.primarySkill.trim()
      : typeof data.specialization === 'string' && data.specialization.trim()
      ? data.specialization.trim()
      : '';

  return {
    id: uid,
    fullName,
    email,
    phone: typeof data.phone === 'string' ? data.phone : '',
    city: typeof data.city === 'string' && data.city ? data.city : 'Sahiwal, Punjab, Pakistan',
    workingArea:
      typeof data.workingArea === 'string' && data.workingArea
        ? data.workingArea
        : typeof data.address === 'string'
        ? data.address
        : '',
    primarySkill,
    categoryIds: Array.isArray(data.categoryIds) ? data.categoryIds : [],
    skills: Array.isArray(data.skills) ? data.skills : [],
    specialization:
      typeof data.specialization === 'string' && data.specialization.trim()
        ? data.specialization.trim()
        : primarySkill || 'Technician Profile Pending Completion',
    experienceYears:
      typeof data.experienceYears === 'number' ? data.experienceYears : 0,
    bio: typeof data.bio === 'string' ? data.bio : '',
    startingPricePkr:
      typeof data.startingPricePkr === 'number' ? data.startingPricePkr : 1500,
    isAvailable:
      approvalStatus !== 'Suspended' &&
      approvalStatus !== 'Rejected' &&
      data.isAvailable !== false,
    workingDays:
      typeof data.workingDays === 'string' && data.workingDays
        ? data.workingDays
        : 'Mon – Sat',
    workingHoursStart:
      typeof data.workingHoursStart === 'string' && data.workingHoursStart
        ? data.workingHoursStart
        : '09:00 AM',
    workingHoursEnd:
      typeof data.workingHoursEnd === 'string' && data.workingHoursEnd
        ? data.workingHoursEnd
        : '07:00 PM',
    approvalStatus,
    approvalNote:
      typeof data.approvalNote === 'string' && data.approvalNote
        ? data.approvalNote
        : 'Synced via Firebase Admin SDK.',
    profileCompleted: Boolean(data.profileCompleted),
    isDemoSeed: false,
    storageMode: 'firestore',
    createdAt: typeof data.createdAt === 'string' && data.createdAt ? data.createdAt : nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Lists all Firestore technician accounts (`role == 'technician'`) via Firebase Admin SDK.
 * Also detects any non-admin `users` doc that contains technician-only attributes
 * (`primarySkill`, `approvalStatus`, or `skills`) without a `role` field yet.
 */
export async function listTechniciansForAdminSdk(): Promise<
  Array<Record<string, unknown>>
> {
  const db = getFirebaseAdminDb();
  if (!db) {
    throw new Error('Firebase Admin Firestore is not initialized.');
  }

  const byId = new Map<string, Record<string, unknown>>();
  const techSnap = await db
    .collection(USERS_COLLECTION)
    .where('role', '==', 'technician')
    .get();

  for (const docSnap of techSnap.docs) {
    byId.set(
      docSnap.id,
      formatAdminSdkTechnicianDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
    );
  }

  // Repair/include any non-admin doc that was saved with technician metadata before `role` was set
  const allUsersSnap = await db.collection(USERS_COLLECTION).limit(300).get();
  for (const docSnap of allUsersSnap.docs) {
    if (byId.has(docSnap.id)) continue;
    const data = docSnap.data() as Record<string, unknown>;
    if (data.role === 'admin' || data.role === 'customer') continue;
    const hasTechMetadata =
      typeof data.primarySkill === 'string' ||
      typeof data.approvalStatus === 'string' ||
      (Array.isArray(data.skills) && data.skills.length > 0);
    if (!hasTechMetadata) continue;

    await docSnap.ref.set(
      {
        id: docSnap.id,
        role: 'technician',
        approvalStatus:
          typeof data.approvalStatus === 'string'
            ? data.approvalStatus
            : 'Pending Approval',
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    byId.set(
      docSnap.id,
      formatAdminSdkTechnicianDoc(docSnap.id, {
        ...data,
        role: 'technician',
      })
    );
  }

  return Array.from(byId.values()).sort((a, b) =>
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
  );
}

/**
 * Synchronizes an existing Firebase Authentication account (by email) into Firestore
 * `users/{uid}` as a technician WITHOUT creating duplicate accounts.
 * Strictly blocks converting any admin account.
 */
export async function syncExistingAuthTechnicianByEmailAdminSdk(
  targetEmail: string
): Promise<{
  uid: string;
  email: string;
  createdFirestoreDoc: boolean;
  technician: Record<string, unknown>;
}> {
  const adminAuth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!adminAuth || !db) {
    throw new Error('Firebase Admin SDK is not initialized.');
  }

  const normalizedEmail = targetEmail.trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Please enter a valid registered email address.');
  }

  const configuredAdminEmail = getConfiguredInitialAdminEmail();
  if (configuredAdminEmail && normalizedEmail === configuredAdminEmail) {
    throw new Error('Administrator accounts cannot be registered as technicians.');
  }

  let userRecord: UserRecord;
  try {
    userRecord = await adminAuth.getUserByEmail(normalizedEmail);
  } catch (err) {
    if (isUserNotFoundError(err)) {
      throw new Error(
        `No existing Firebase Authentication account found for "${normalizedEmail}". Ask the technician to register first.`
      );
    }
    throw err;
  }

  if (
    userRecord.customClaims?.admin === true ||
    userRecord.customClaims?.role === 'admin'
  ) {
    throw new Error('Administrator accounts cannot be converted to technicians.');
  }

  const userDocRef = db.collection(USERS_COLLECTION).doc(userRecord.uid);
  const existingSnap = await userDocRef.get();
  const existingData = existingSnap.exists
    ? (existingSnap.data() as Record<string, unknown>)
    : {};

  if (existingData.role === 'admin') {
    throw new Error('Administrator accounts cannot be converted to technicians.');
  }

  const nowIso = new Date().toISOString();
  const displayName =
    (typeof existingData.fullName === 'string' && existingData.fullName.trim()) ||
    (typeof existingData.name === 'string' && existingData.name.trim()) ||
    userRecord.displayName?.trim() ||
    normalizedEmail.split('@')[0];

  const approvalStatus: ServerTechnicianApprovalStatus =
    existingData.approvalStatus === 'Pending Approval' ||
    existingData.approvalStatus === 'Approved' ||
    existingData.approvalStatus === 'Rejected' ||
    existingData.approvalStatus === 'Suspended'
      ? existingData.approvalStatus
      : 'Pending Approval';

  const mergedPayload: Record<string, unknown> = {
    id: userRecord.uid,
    name: displayName,
    fullName: displayName,
    email: userRecord.email || normalizedEmail,
    phone:
      typeof existingData.phone === 'string' && existingData.phone
        ? existingData.phone
        : userRecord.phoneNumber || '',
    city:
      typeof existingData.city === 'string' && existingData.city
        ? existingData.city
        : 'Sahiwal, Punjab, Pakistan',
    address:
      typeof existingData.address === 'string'
        ? existingData.address
        : typeof existingData.workingArea === 'string'
        ? existingData.workingArea
        : '',
    workingArea:
      typeof existingData.workingArea === 'string'
        ? existingData.workingArea
        : typeof existingData.address === 'string'
        ? existingData.address
        : '',
    primarySkill:
      typeof existingData.primarySkill === 'string' ? existingData.primarySkill : '',
    specialization:
      typeof existingData.specialization === 'string'
        ? existingData.specialization
        : '',
    categoryIds: Array.isArray(existingData.categoryIds) ? existingData.categoryIds : [],
    skills: Array.isArray(existingData.skills) ? existingData.skills : [],
    experienceYears:
      typeof existingData.experienceYears === 'number'
        ? existingData.experienceYears
        : 0,
    bio: typeof existingData.bio === 'string' ? existingData.bio : '',
    startingPricePkr:
      typeof existingData.startingPricePkr === 'number'
        ? existingData.startingPricePkr
        : 1500,
    isAvailable:
      approvalStatus !== 'Suspended' &&
      approvalStatus !== 'Rejected' &&
      existingData.isAvailable !== false,
    workingDays:
      typeof existingData.workingDays === 'string' && existingData.workingDays
        ? existingData.workingDays
        : 'Mon – Sat',
    workingHoursStart:
      typeof existingData.workingHoursStart === 'string' &&
      existingData.workingHoursStart
        ? existingData.workingHoursStart
        : '09:00 AM',
    workingHoursEnd:
      typeof existingData.workingHoursEnd === 'string' && existingData.workingHoursEnd
        ? existingData.workingHoursEnd
        : '07:00 PM',
    profileCompleted: Boolean(existingData.profileCompleted),
    approvalStatus,
    approvalNote:
      typeof existingData.approvalNote === 'string' && existingData.approvalNote
        ? existingData.approvalNote
        : 'Account synchronized into FIXORA Technician directory.',
    role: 'technician',
    authMode: 'firebase-auth',
    createdAt:
      typeof existingData.createdAt === 'string' && existingData.createdAt
        ? existingData.createdAt
        : nowIso,
    updatedAt: nowIso,
  };

  await userDocRef.set(mergedPayload, { merge: true });

  return {
    uid: userRecord.uid,
    email: userRecord.email || normalizedEmail,
    createdFirestoreDoc: !existingSnap.exists,
    technician: formatAdminSdkTechnicianDoc(userRecord.uid, mergedPayload),
  };
}

/**
 * Updates a technician's approval status via Firebase Admin SDK (`users/{uid}`).
 */
export async function updateTechnicianApprovalAdminSdk(params: {
  technicianId: string;
  approvalStatus: ServerTechnicianApprovalStatus;
  note?: string;
}): Promise<void> {
  const db = getFirebaseAdminDb();
  if (!db) {
    throw new Error('Firebase Admin Firestore is not initialized.');
  }

  const validStatuses: ServerTechnicianApprovalStatus[] = [
    'Pending Approval',
    'Approved',
    'Rejected',
    'Suspended',
  ];
  if (!validStatuses.includes(params.approvalStatus)) {
    throw new Error('Invalid technician approval status.');
  }

  const docRef = db.collection(USERS_COLLECTION).doc(params.technicianId);
  const snap = await docRef.get();
  if (!snap.exists || snap.data()?.role !== 'technician') {
    throw new Error('Technician profile not found.');
  }

  await docRef.update({
    approvalStatus: params.approvalStatus,
    isAvailable:
      params.approvalStatus !== 'Suspended' && params.approvalStatus !== 'Rejected',
    approvalNote:
      (params.note || '').trim() ||
      `Status updated to "${params.approvalStatus}" by FIXORA Admin.`,
    updatedAt: new Date().toISOString(),
  });
}
