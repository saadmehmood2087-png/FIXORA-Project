import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Camera,
  CheckCircle2,
  Clock,
  Cpu,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  MapPin,
  Search,
  Star,
  X,
} from 'lucide-react';
import { SAMPLE_SERVICES } from '../../data/sampleData';
import {
  AuthRole,
  AuthSessionUser,
  isFirebaseAuthConfigured,
  loginWithEmailPassword,
  mapFirebaseAuthError,
  missingFirebaseConfigKeys,
  sendPasswordResetForEmail,
  signUpWithEmailPassword,
} from '../../services/firebaseAuth';
import {
  AuthModalMode,
  CategoryId,
  ReviewRecord,
  ServiceItem,
  TechnicianProfile,
} from '../../types';
import { calculateReviewStats } from '../../services/reviewStore';
import { ServiceVisual, TechnicianAvatar } from '../common/ServiceVisual';
import { ReviewSection } from '../reviews/ReviewSection';

interface ServiceDetailModalProps {
  service: ServiceItem | null;
  selectedCity: string;
  onClose: () => void;
  onOpenAuth: (mode: AuthModalMode) => void;
}

export const ServiceDetailModal: React.FC<ServiceDetailModalProps> = ({
  service,
  selectedCity,
  onClose,
  onOpenAuth,
}) => {
  useEffect(() => {
    if (!service) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [service, onClose]);

  if (!service) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060D1A]/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="service-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Visual Banner */}
        <div className="relative">
          <ServiceVisual
            categoryId={service.visualTheme}
            title={service.title}
            imageUrl={service.imageUrl}
            className="h-44 sm:h-52 w-full"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close service details"
            className="absolute top-3.5 right-3.5 w-10 h-10 rounded-lg bg-[#0A1628]/80 hover:bg-[#0A1628] text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
              <span className="font-semibold text-[#0D9488]">{service.categoryName}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                {service.estimatedDuration}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {service.rating.toFixed(1)} (Demo rating)
              </span>
              {selectedCity && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#0A1628] font-medium">
                    <MapPin className="w-3.5 h-3.5 text-[#0D9488]" />
                    {selectedCity}
                  </span>
                </>
              )}
            </div>

            <h3
              id="service-modal-title"
              className="text-xl sm:text-2xl font-bold text-[#0A1628]"
            >
              {service.title}
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {service.shortDescription}
            </p>
          </div>

          {/* Included Checklist */}
          <div className="pt-4 border-t border-slate-200/80">
            <h4 className="text-sm font-bold text-[#0A1628] mb-3">
              Standard Inspection &amp; Task Scope
            </h4>
            <ul className="space-y-2.5">
              {service.includedTasks.map((task) => (
                <li key={task} className="flex items-start gap-2.5 text-sm text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                  <span>{task}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Pricing & Stage 1 Honesty Note */}
          <div className="pt-4 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500">Sample starting estimate</p>
              <p className="font-mono text-xl font-bold text-[#0A1628] tabular-nums">
                PKR {service.startingPricePkr.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                UI demonstration data — live booking connects in the next milestone.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth('signup');
                }}
                className="px-5 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                Continue to Book
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface AuthPreviewModalProps {
  mode: AuthModalMode | null;
  contextMessage?: string | null;
  onClose: () => void;
  onSwitchMode: (mode: AuthModalMode) => void;
  onAuthSuccess?: (user: AuthSessionUser, mode: AuthModalMode) => void;
  onAuthError?: (message: string, mode: AuthModalMode) => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AuthPreviewModal: React.FC<AuthPreviewModalProps> = ({
  mode,
  contextMessage = null,
  onClose,
  onSwitchMode,
  onAuthSuccess,
  onAuthError,
}) => {
  const [role, setRole] = useState<AuthRole>('customer');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});

  useEffect(() => {
    setErrorMessage(null);
    setResetNotice(null);
    setFieldErrors({});
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
  }, [mode]);

  useEffect(() => {
    if (!mode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, submitting, onClose]);

  if (!mode) return null;

  const validateForm = (): boolean => {
    const nextErrors: typeof fieldErrors = {};
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (mode === 'signup' && trimmedName.length < 2) {
      nextErrors.fullName = 'Please enter your full name (at least 2 characters).';
    }

    if (!trimmedEmail) {
      nextErrors.email = 'Email address is required.';
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (!password) {
      nextErrors.password = 'Password is required.';
    } else if (password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters long.';
    }

    if (mode === 'signup') {
      if (!confirmPassword) {
        nextErrors.confirmPassword = 'Please confirm your password.';
      } else if (confirmPassword !== password) {
        nextErrors.confirmPassword = 'Passwords do not match.';
      }
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!validateForm()) {
      onAuthError?.('Please correct the highlighted fields and try again.', mode);
      return;
    }

    if (!isFirebaseAuthConfigured) {
      const configMsg = `Firebase Authentication is not configured yet. Please add ${missingFirebaseConfigKeys.join(', ')} to your environment variables.`;
      setErrorMessage(configMsg);
      onAuthError?.(configMsg, mode);
      return;
    }

    setSubmitting(true);
    try {
      const user =
        mode === 'signup'
          ? await signUpWithEmailPassword({
              fullName,
              email,
              password,
              role,
            })
          : await loginWithEmailPassword({
              email,
              password,
            });

      setPassword('');
      setConfirmPassword('');
      onAuthSuccess?.(user, mode);
      onClose();
    } catch (err) {
      const readableError = mapFirebaseAuthError(err);
      setErrorMessage(readableError);
      onAuthError?.(readableError, mode);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendPasswordReset = async () => {
    setErrorMessage(null);
    setResetNotice(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setFieldErrors((prev) => ({
        ...prev,
        email: 'Enter your account email address first to receive a password setup/reset link.',
      }));
      return;
    }

    setSendingReset(true);
    try {
      await sendPasswordResetForEmail(trimmedEmail);
      setResetNotice(
        `Password setup/reset email sent to ${trimmedEmail}. Check your inbox (and spam folder) to set your private password, then return here to sign in.`
      );
    } catch (err) {
      const readableError = mapFirebaseAuthError(err);
      setErrorMessage(readableError);
      onAuthError?.(readableError, 'login');
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060D1A]/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 sm:p-7 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-semibold text-[#0D9488] mb-1">
              FIXORA Account Access
            </p>
            <h3 id="auth-modal-title" className="text-xl font-bold text-[#0A1628]">
              {mode === 'login' ? 'Sign in to FIXORA' : 'Create your FIXORA account'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close account modal"
            className="w-9 h-9 rounded-lg text-slate-500 hover:text-[#0A1628] hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-5">
          <button
            type="button"
            disabled={submitting}
            onClick={() => onSwitchMode('login')}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-60 ${
              mode === 'login'
                ? 'bg-white text-[#0A1628] shadow-xs'
                : 'text-slate-600 hover:text-[#0A1628]'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => onSwitchMode('signup')}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-60 ${
              mode === 'signup'
                ? 'bg-white text-[#0A1628] shadow-xs'
                : 'text-slate-600 hover:text-[#0A1628]'
            }`}
          >
            Sign Up
          </button>
        </div>

        {!isFirebaseAuthConfigured && (
          <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Firebase configuration required</p>
              <p className="mt-0.5 text-amber-800 leading-relaxed">
                Add your Firebase Web SDK keys (
                <span className="font-mono">{missingFirebaseConfigKeys.join(', ')}</span>)
                and enable Email/Password in Firebase Console to activate live sign-in.
              </p>
            </div>
          </div>
        )}

        {contextMessage && mode === 'login' && (
          <div
            role="status"
            className="mb-4 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-[#0A1628] flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
            <p className="leading-relaxed">{contextMessage}</p>
          </div>
        )}

        {resetNotice && (
          <div
            role="status"
            className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{resetNotice}</p>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Role Selection — Signup only (Customer & Technician only; Admin signup disabled publicly) */}
          {mode === 'signup' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Account Role
                </label>
                <span className="text-[11px] text-slate-500">
                  Customer or Technician
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['customer', 'technician'] as AuthRole[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    disabled={submitting}
                    onClick={() => setRole(item)}
                    className={`py-2.5 px-3 rounded-lg border text-xs font-semibold capitalize transition-colors cursor-pointer disabled:opacity-60 ${
                      role === item
                        ? 'bg-[#0A1628] text-white border-[#0A1628]'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-[#0D9488]'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-fullname" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name
              </label>
              <input
                id="auth-fullname"
                type="text"
                autoComplete="name"
                disabled={submitting}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (fieldErrors.fullName) {
                    setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                  }
                }}
                placeholder="e.g. Saad Mehmood"
                className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0A1628] transition-colors ${
                  fieldErrors.fullName
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-slate-200 focus:border-[#0D9488]'
                }`}
              />
              {fieldErrors.fullName && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.fullName}</p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              disabled={submitting}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) {
                  setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }
              }}
              placeholder="name@example.com"
              className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0A1628] transition-colors ${
                fieldErrors.email
                  ? 'border-red-400 focus:border-red-500'
                  : 'border-slate-200 focus:border-[#0D9488]'
              }`}
            />
            {fieldErrors.email && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700">
                Password
              </label>
              {mode === 'login' && isFirebaseAuthConfigured && (
                <button
                  type="button"
                  disabled={submitting || sendingReset}
                  onClick={handleSendPasswordReset}
                  className="text-[11px] font-semibold text-[#0D9488] hover:text-[#0A1628] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {sendingReset ? 'Sending link...' : 'Forgot / Set Password?'}
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                disabled={submitting}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
                placeholder="Minimum 6 characters"
                className={`w-full h-11 pl-3.5 pr-10 rounded-lg border text-sm text-[#0A1628] transition-colors ${
                  fieldErrors.password
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-slate-200 focus:border-[#0D9488]'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>
            )}
          </div>

          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-confirm-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Confirm Password
              </label>
              <input
                id="auth-confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                disabled={submitting}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (fieldErrors.confirmPassword) {
                    setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                  }
                }}
                placeholder="Re-enter your password"
                className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0A1628] transition-colors ${
                  fieldErrors.confirmPassword
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-slate-200 focus:border-[#0D9488]'
                }`}
              />
              {fieldErrors.confirmPassword && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.confirmPassword}</p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {submitting
                ? mode === 'login'
                  ? 'Signing In...'
                  : 'Creating Account...'
                : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};

interface QuickSearchModalProps {
  isOpen: boolean;
  initialQuery: string;
  onClose: () => void;
  onSelectQuery: (query: string) => void;
}

export const QuickSearchModal: React.FC<QuickSearchModalProps> = ({
  isOpen,
  initialQuery,
  onClose,
  onSelectQuery,
}) => {
  const [query, setQuery] = useState(initialQuery);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const trimmed = query.trim().toLowerCase();
  const matches = trimmed
    ? SAMPLE_SERVICES.filter(
        (srv) =>
          srv.title.toLowerCase().includes(trimmed) ||
          srv.categoryName.toLowerCase().includes(trimmed)
      )
    : SAMPLE_SERVICES.slice(0, 5);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSelectQuery(query);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-[#060D1A]/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Quick service search"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="flex items-center gap-3 px-4 py-3 border-b border-slate-200">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search home services (e.g. Electrician, AC, Plumbing)..."
            className="w-full text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1.5 text-slate-400 hover:text-[#0A1628] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </form>

        <div className="p-2 max-h-72 overflow-y-auto">
          {matches.length > 0 ? (
            matches.map((srv) => (
              <button
                key={srv.id}
                type="button"
                onClick={() => {
                  onSelectQuery(srv.categoryName);
                  onClose();
                }}
                className="w-full px-3.5 py-2.5 rounded-lg hover:bg-slate-50 text-left flex items-center justify-between gap-4 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0A1628] truncate">
                    {srv.title}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {srv.categoryName} · {srv.estimatedDuration}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#0D9488] whitespace-nowrap tabular-nums">
                  PKR {srv.startingPricePkr.toLocaleString()}
                </span>
              </button>
            ))
          ) : (
            <p className="px-4 py-6 text-center text-sm text-slate-500">
              Press Enter to filter the catalog by “{query}”.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

interface TechnicianProfileModalProps {
  technician: TechnicianProfile | null;
  technicianReviews?: ReviewRecord[];
  onReportReview?: (reviewId: string, reason: string) => { error?: string };
  onClose: () => void;
  onExploreCategory: (categoryId: CategoryId) => void;
}

export const TechnicianProfileModal: React.FC<TechnicianProfileModalProps> = ({
  technician,
  technicianReviews = [],
  onReportReview,
  onClose,
  onExploreCategory,
}) => {
  useEffect(() => {
    if (!technician) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [technician, onClose]);

  if (!technician) return null;

  const techReviewStats = calculateReviewStats(technicianReviews);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060D1A]/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="technician-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 sm:p-7 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <TechnicianAvatar
              name={technician.name}
              initials={technician.initials}
              avatarUrl={technician.avatarUrl}
              accentHue={technician.accentHue}
            />
            <div>
              <p className="text-xs font-semibold text-[#0D9488] mb-0.5">
                Sample Technician Profile · Demo Data
              </p>
              <h3
                id="technician-modal-title"
                className="text-xl font-bold text-[#0A1628]"
              >
                {technician.name}
              </h3>
              <p className="text-sm text-slate-600">{technician.specialization}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close technician profile"
            className="w-9 h-9 rounded-lg text-slate-500 hover:text-[#0A1628] hover:bg-slate-100 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Metadata strip */}
        <div className="mt-5 py-3.5 border-y border-slate-200/80 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#0D9488]" />
            {technician.city}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Briefcase className="w-3.5 h-3.5 text-[#0D9488]" />
            {technician.experienceYears} years experience
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          {techReviewStats.averageRating !== null ? (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              <strong className="font-mono text-[#0A1628]">
                {techReviewStats.averageRating.toFixed(1)}
              </strong>{' '}
              ({techReviewStats.totalReviews}{' '}
              {techReviewStats.totalReviews === 1 ? 'verified review' : 'verified reviews'})
            </span>
          ) : (
            <span className="text-slate-500">No verified customer reviews yet</span>
          )}
        </div>

        {/* Bio & Skills */}
        <p className="mt-4 text-sm text-slate-600 leading-relaxed">
          {technician.bio}
        </p>

        <div className="mt-5">
          <h4 className="text-xs font-bold text-[#0A1628] mb-2.5">
            Key Specializations
          </h4>
          <ul className="space-y-2">
            {technician.skills.map((skill) => (
              <li key={skill} className="flex items-center gap-2 text-sm text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0" />
                <span>{skill}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Real Verified Customer Reviews for this Technician */}
        <div className="mt-5 pt-5 border-t border-slate-200/80">
          <ReviewSection
            compact
            title={`Reviews for ${technician.name}`}
            reviews={technicianReviews}
            onReportReview={onReportReview}
            emptyMessage={`No customer reviews yet for ${technician.name}. Completed bookings assigned to this technician can be reviewed by the customer.`}
          />
        </div>

        {/* Footer Actions */}
        <div className="mt-6 pt-5 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">Sample inspection fee</p>
            <p className="font-mono text-lg font-bold text-[#0A1628] tabular-nums">
              PKR {technician.startingPricePkr.toLocaleString()}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onExploreCategory(technician.categoryId);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Browse Matching Services</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface AiScenario {
  id: string;
  label: string;
  sampleInput: string;
  likelyCause: string;
  recommendedCategoryId: CategoryId;
  recommendedCategoryName: string;
  estimatedFee: string;
}

const SAMPLE_AI_SCENARIOS: AiScenario[] = [
  {
    id: 'ac-warm',
    label: 'AC blowing warm air',
    sampleInput:
      'Bedroom inverter AC turns on normally, blows uncooled air, and drips water from the indoor unit.',
    likelyCause: 'Restricted indoor coil / clogged drain pipe or low refrigerant charge.',
    recommendedCategoryId: 'ac-technician',
    recommendedCategoryName: 'AC Technician',
    estimatedFee: 'PKR 2,500',
  },
  {
    id: 'breaker-trip',
    label: 'Main breaker tripping',
    sampleInput:
      'Distribution board breaker trips whenever the UPS switches over during load-shedding.',
    likelyCause: 'Overloaded MCB circuit or loose changeover terminal inside the DB.',
    recommendedCategoryId: 'electrician',
    recommendedCategoryName: 'Electrician',
    estimatedFee: 'PKR 1,500',
  },
  {
    id: 'sink-leak',
    label: 'Kitchen sink leaking',
    sampleInput:
      'Water is steadily dripping under the kitchen sink near the braided supply hose and angle valve.',
    likelyCause: 'Worn washer seal or corroded angle-cock fitting under pressure.',
    recommendedCategoryId: 'plumbing',
    recommendedCategoryName: 'Plumbing',
    estimatedFee: 'PKR 1,400',
  },
];

interface AiAssistantPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onJumpToCategory: (categoryId: CategoryId) => void;
}

export const AiAssistantPreviewModal: React.FC<AiAssistantPreviewModalProps> = ({
  isOpen,
  onClose,
  onJumpToCategory,
}) => {
  const [selectedScenarioId, setSelectedScenarioId] = useState(SAMPLE_AI_SCENARIOS[0].id);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeScenario =
    SAMPLE_AI_SCENARIOS.find((s) => s.id === selectedScenarioId) ?? SAMPLE_AI_SCENARIOS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060D1A]/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-preview-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 sm:p-7 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0A1628] text-cyan-300 flex items-center justify-center shrink-0">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#0D9488]">
                Upcoming AI Module · Interactive Walkthrough
              </p>
              <h3
                id="ai-preview-modal-title"
                className="text-xl font-bold text-[#0A1628]"
              >
                FIXORA AI Repair Assistant
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Assistant preview"
            className="w-9 h-9 rounded-lg text-slate-500 hover:text-[#0A1628] hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-4 text-sm text-slate-600 leading-relaxed">
          Live text and photo analysis is not connected yet in Stage 1. Select a sample
          scenario below to preview how the planned assistant will diagnose issues and route
          customers to the right service category.
        </p>

        {/* Sample Scenario Selector */}
        <div className="mt-5 flex flex-wrap gap-2">
          {SAMPLE_AI_SCENARIOS.map((scenario) => (
            <button
              key={scenario.id}
              type="button"
              onClick={() => setSelectedScenarioId(scenario.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                scenario.id === activeScenario.id
                  ? 'bg-[#0A1628] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {scenario.label}
            </button>
          ))}
        </div>

        {/* Simulated Output Card */}
        <div className="mt-5 rounded-xl bg-[#F7F9FC] border border-slate-200 p-4 space-y-3.5">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 mb-1">
              Sample Customer Description
            </p>
            <p className="text-sm text-[#0A1628]">“{activeScenario.sampleInput}”</p>
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Camera className="w-3.5 h-3.5 text-[#0D9488]" />
              Photo upload analysis will connect via Firebase Storage &amp; AI API in a future stage
            </p>
          </div>

          <div className="pt-3 border-t border-slate-200/80 space-y-2">
            <p className="text-xs font-semibold text-[#0D9488]">
              Example Preliminary Recommendation
            </p>
            <p className="text-sm font-semibold text-[#0A1628]">
              {activeScenario.likelyCause}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
              <span>
                Suggested Category:{' '}
                <strong className="text-[#0A1628]">
                  {activeScenario.recommendedCategoryName}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-mono font-semibold text-[#0D9488] tabular-nums">
                Est. {activeScenario.estimatedFee}
              </span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onJumpToCategory(activeScenario.recommendedCategoryId);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>View {activeScenario.recommendedCategoryName} Services</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface LogoutConfirmModalProps {
  isOpen: boolean;
  isLoading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const LogoutConfirmModal: React.FC<LogoutConfirmModalProps> = ({
  isOpen,
  isLoading = false,
  onCancel,
  onConfirm,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060D1A]/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-confirm-title"
      aria-describedby="logout-confirm-message"
      onClick={() => {
        if (!isLoading) onCancel();
      }}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-100 flex items-center justify-center text-red-600 shrink-0">
              <LogOut className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="logout-confirm-title"
                className="text-lg font-bold text-[#0F172A] leading-tight"
              >
                Confirm Logout
              </h3>
              <p
                id="logout-confirm-message"
                className="mt-1 text-sm text-slate-600"
              >
                Do you really want to logout?
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            aria-label="Close logout confirmation"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Logging Out...</span>
              </>
            ) : (
              <>
                <LogOut className="w-4 h-4" />
                <span>Yes, Logout</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};


