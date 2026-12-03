import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Loader2,
  Lock,
  LogIn,
  ShieldAlert,
} from 'lucide-react';
import {
  AuthSessionUser,
  isAuthorizedAdminUser,
} from '../../services/firebaseAuth';

interface AdminRouteGuardProps {
  authUser: AuthSessionUser | null;
  authLoading: boolean;
  isFirebaseReady: boolean;
  onRedirectToLogin: () => void;
  onRedirectToUserDashboard: (role: 'customer' | 'technician') => void;
  children: React.ReactNode;
}

const REDIRECT_DELAY_SECONDS = 3;

/**
 * Protects all Admin Dashboard routes and pages.
 * - Requires Firebase Authentication.
 * - Requires verified 'admin' role (from Firebase custom claims or Firestore users/{uid}.role).
 * - Redirects unauthenticated visitors to Login.
 * - Displays an Access Denied screen and redirects non-admin users to their correct dashboard.
 */
export const AdminRouteGuard: React.FC<AdminRouteGuardProps> = ({
  authUser,
  authLoading,
  isFirebaseReady,
  onRedirectToLogin,
  onRedirectToUserDashboard,
  children,
}) => {
  const isCheckingAccess =
    authLoading || Boolean(authUser && !authUser.roleVerified);
  const isUnauthenticated = !isCheckingAccess && (!isFirebaseReady || !authUser);
  const isUnauthorizedNonAdmin =
    !isCheckingAccess &&
    isFirebaseReady &&
    Boolean(authUser) &&
    !isAuthorizedAdminUser(authUser);

  const [countdown, setCountdown] = useState(REDIRECT_DELAY_SECONDS);

  // Unauthenticated users are redirected to Login immediately
  useEffect(() => {
    if (!isUnauthenticated) return;
    onRedirectToLogin();
  }, [isUnauthenticated, onRedirectToLogin]);

  // Logged-in non-admin users see Access Denied and are redirected to their correct dashboard
  useEffect(() => {
    if (!isUnauthorizedNonAdmin || !authUser) {
      setCountdown(REDIRECT_DELAY_SECONDS);
      return;
    }

    const nonAdminRole: 'customer' | 'technician' =
      authUser.role === 'technician' ? 'technician' : 'customer';

    setCountdown(REDIRECT_DELAY_SECONDS);
    const intervalId = window.setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const timeoutId = window.setTimeout(() => {
      onRedirectToUserDashboard(nonAdminRole);
    }, REDIRECT_DELAY_SECONDS * 1000);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [isUnauthorizedNonAdmin, authUser, onRedirectToUserDashboard]);

  if (isCheckingAccess) {
    return (
      <section className="min-h-[70vh] bg-[#F7F9FC] flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-[#0A1628] text-teal-300 flex items-center justify-center mx-auto mb-4">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
          <h1 className="text-lg font-bold text-[#0A1628]">
            Verifying Administrator Access
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Checking your Firebase Authentication session and account permissions...
          </p>
        </div>
      </section>
    );
  }

  if (isUnauthenticated) {
    return (
      <section className="min-h-[70vh] bg-[#F7F9FC] flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-[#0A1628] text-teal-300 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0D9488]">
            Protected Admin Route
          </p>
          <h1 className="mt-1 text-xl font-bold text-[#0A1628]">
            Administrator Sign-In Required
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            You must be signed in with an authorized administrator account to access the
            FIXORA Admin Dashboard.
          </p>
          <button
            type="button"
            onClick={onRedirectToLogin}
            className="mt-6 w-full py-3 px-4 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign In to Continue</span>
          </button>
        </div>
      </section>
    );
  }

  if (isUnauthorizedNonAdmin && authUser) {
    const nonAdminRole: 'customer' | 'technician' =
      authUser.role === 'technician' ? 'technician' : 'customer';
    const destinationLabel =
      nonAdminRole === 'technician' ? 'Technician Portal' : 'Customer Dashboard';

    return (
      <section className="min-h-[70vh] bg-[#F7F9FC] flex items-center justify-center px-4 py-16">
        <div
          role="alert"
          className="w-full max-w-md bg-white rounded-2xl border border-red-200 shadow-sm p-8 text-center"
        >
          <div className="w-12 h-12 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wider text-red-600">
            Access Denied
          </p>
          <h1 className="mt-1 text-xl font-bold text-[#0A1628]">
            Administrator Privileges Required
          </h1>
          <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
            Your account (<strong className="text-[#0A1628]">{authUser.email}</strong>) is
            signed in with the{' '}
            <strong className="capitalize text-[#0A1628]">{nonAdminRole}</strong> role and
            does not have permission to open admin pages.
          </p>
          <p className="mt-3 text-xs text-slate-500">
            Redirecting you to your {destinationLabel} in{' '}
            <span className="font-mono font-semibold text-[#0A1628]">{countdown}s</span>...
          </p>
          <button
            type="button"
            onClick={() => onRedirectToUserDashboard(nonAdminRole)}
            className="mt-5 w-full py-3 px-4 rounded-xl bg-[#0A1628] hover:bg-[#0D9488] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Go to {destinationLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    );
  }

  return <>{children}</>;
};
