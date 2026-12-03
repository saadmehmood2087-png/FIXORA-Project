/**
 * FIXORA — One-Time Trusted Server-Side Initial Admin Bootstrap Script
 * --------------------------------------------------------------------
 * Usage:
 *   npm run bootstrap:admin
 *
 * Requires server environment variables:
 *   - VITE_FIREBASE_PROJECT_ID (or FIREBASE_PROJECT_ID)
 *   - FIXORA_ADMIN_EMAIL
 *
 * Security guarantees:
 * - Runs strictly server-side using Firebase Admin SDK (Application Default Credentials).
 * - Creates the Firebase Auth user WITHOUT inventing a password if it does not exist yet.
 * - Assigns Firebase Auth custom claims `{ role: 'admin', admin: true }`.
 * - Enforces a permanent single-admin lock (`system/admin_bootstrap`) so only the first
 *   and only authorized admin email can be provisioned.
 */
import 'dotenv/config';
import {
  bootstrapSingleInitialAdmin,
  getConfiguredInitialAdminEmail,
  getFirebaseProjectId,
  mapAdminSdkBootstrapError,
} from '../server/firebaseAdmin';

async function main() {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    console.error(
      'ERROR: Missing VITE_FIREBASE_PROJECT_ID (or FIREBASE_PROJECT_ID) environment variable.'
    );
    process.exit(1);
  }

  const configuredEmail = getConfiguredInitialAdminEmail();
  if (!configuredEmail) {
    console.error(
      'ERROR: Missing FIXORA_ADMIN_EMAIL environment variable. Set it in your server environment before running bootstrap.'
    );
    process.exit(1);
  }

  console.log(`Running one-time FIXORA initial admin bootstrap for project "${projectId}"...`);
  const result = await bootstrapSingleInitialAdmin({ targetEmail: configuredEmail });

  console.log('SUCCESS: First and only FIXORA admin account initialized and locked.');
  console.log(`  UID:              ${result.uid}`);
  console.log(`  Email:            ${result.email}`);
  console.log(
    `  Auth Account:     ${
      result.createdNewUser ? 'Created new Firebase Auth user (no password set)' : 'Existing Firebase Auth user updated'
    }`
  );
  console.log(`  Initialized At:   ${result.initializedAt}`);

  if (result.needsPasswordSetup) {
    console.log(
      'Next step: Set your private admin password via Firebase Console -> Authentication -> Users -> Reset password, or use "Forgot / Set Password?" in the FIXORA Login modal.'
    );
  } else {
    console.log(
      'Next step: Sign out and sign back into FIXORA with your admin email and password so Firebase issues a refreshed admin ID token.'
    );
  }
}

main().catch((err) => {
  const mapped = mapAdminSdkBootstrapError(err);
  console.error(`Admin bootstrap failed (${mapped.statusCode}): ${mapped.message}`);
  process.exit(1);
});
