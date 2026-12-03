import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, browserLocalPersistence, getAuth, setPersistence } from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  databaseId?: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const REQUIRED_FIREBASE_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

function sanitizeEnvValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let cleaned = raw.trim();
  // Strip accidental trailing commas and wrapping quotes from copied Firebase config snippets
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

function readFirebaseConfig(): FirebaseClientConfig {
  const rawDbId = sanitizeEnvValue(import.meta.env.VITE_FIREBASE_DATABASE_ID);
  const databaseId = rawDbId && rawDbId !== '(default)' ? rawDbId : '';
  return {
    apiKey: sanitizeEnvValue(import.meta.env.VITE_FIREBASE_API_KEY),
    authDomain: sanitizeEnvValue(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
    projectId: sanitizeEnvValue(import.meta.env.VITE_FIREBASE_PROJECT_ID),
    storageBucket: sanitizeEnvValue(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
    messagingSenderId: sanitizeEnvValue(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
    appId: sanitizeEnvValue(import.meta.env.VITE_FIREBASE_APP_ID),
    ...(databaseId ? { databaseId } : {}),
  };
}

const firebaseConfig = readFirebaseConfig();

export const missingFirebaseConfigKeys: string[] = REQUIRED_FIREBASE_ENV_KEYS.filter((key) => {
  switch (key) {
    case 'VITE_FIREBASE_API_KEY':
      return !firebaseConfig.apiKey;
    case 'VITE_FIREBASE_AUTH_DOMAIN':
      return !firebaseConfig.authDomain;
    case 'VITE_FIREBASE_PROJECT_ID':
      return !firebaseConfig.projectId;
    case 'VITE_FIREBASE_APP_ID':
      return !firebaseConfig.appId;
  }
});

export const isFirebaseConfigured = missingFirebaseConfigKeys.length === 0;

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let connectionTestStarted = false;

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured) return null;
  if (cachedApp) return cachedApp;

  const { databaseId: _databaseId, ...sdkConfig } = firebaseConfig;
  cachedApp = getApps().length > 0 ? getApp() : initializeApp(sdkConfig);
  return cachedApp;
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (cachedAuth) return cachedAuth;

  cachedAuth = getAuth(app);
  void setPersistence(cachedAuth, browserLocalPersistence).catch(() => {
    // Fallback to Firebase SDK default persistence if browser storage is restricted.
  });
  return cachedAuth;
}

export function getFirebaseDb(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (cachedDb) return cachedDb;

  const settings = {
    experimentalAutoDetectLongPolling: true,
  };

  try {
    cachedDb = firebaseConfig.databaseId
      ? initializeFirestore(app, settings, firebaseConfig.databaseId)
      : initializeFirestore(app, settings);
  } catch {
    // Fallback if Firestore was already initialized on this app instance
    cachedDb = firebaseConfig.databaseId
      ? getFirestore(app, firebaseConfig.databaseId)
      : getFirestore(app);
  }
  return cachedDb;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const auth = getFirebaseAuth();
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.warn('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Validates Firestore server reachability on startup without blocking app boot.
 * Permission denial on `test/connection` confirms Firestore is reachable and secured;
 * offline/unavailable errors are logged as warnings so the app stays responsive.
 */
export async function testFirestoreConnection(): Promise<boolean> {
  if (connectionTestStarted) return isFirebaseConfigured;
  connectionTestStarted = true;

  const db = getFirebaseDb();
  if (!db) return false;

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn(
        'Firestore could not reach the server on startup (client offline). Verify Firestore Database is created in your Firebase project and your VITE_FIREBASE_* values match.'
      );
      return false;
    }
    // Non-offline errors (e.g., permission-denied on secured test/connection)
    // confirm the Firestore backend responded normally.
    return true;
  }
}
