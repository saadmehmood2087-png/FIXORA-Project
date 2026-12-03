import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  MapPin,
  Save,
  User,
} from 'lucide-react';
import { DEFAULT_CITY, SUPPORTED_CITIES } from '../../data/sampleData';
import {
  IS_FIREBASE_BOOKING_CONFIGURED,
  isValidEmailAddress,
  isValidPhoneNumber,
} from '../../services/bookingStore';
import { AuthModalMode, CustomerProfile } from '../../types';

interface CustomerProfileSectionProps {
  profile: CustomerProfile;
  onSaveProfile: (
    updated: CustomerProfile
  ) => Promise<{ error?: string } | void> | { error?: string } | void;
  onOpenAuth: (mode: AuthModalMode) => void;
}

interface ProfileErrors {
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
}

export const CustomerProfileSection: React.FC<CustomerProfileSectionProps> = ({
  profile,
  onSaveProfile,
  onOpenAuth,
}) => {
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [email, setEmail] = useState(profile.email);
  const [city, setCity] = useState(profile.city || DEFAULT_CITY);
  const [address, setAddress] = useState(profile.address);

  const [errors, setErrors] = useState<ProfileErrors>({});
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const isCloudProfile =
    IS_FIREBASE_BOOKING_CONFIGURED && profile.authMode === 'firebase-auth';

  useEffect(() => {
    setName(profile.name);
    setPhone(profile.phone);
    setEmail(profile.email);
    setCity(profile.city || DEFAULT_CITY);
    setAddress(profile.address);
  }, [profile]);

  const clearError = (field: keyof ProfileErrors) => {
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (savedNotice) setSavedNotice(null);
    if (saveError) setSaveError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: ProfileErrors = {};

    if (!name.trim() || name.trim().length < 2) {
      nextErrors.name = 'Please enter your full name (at least 2 characters).';
    }
    if (phone.trim() && !isValidPhoneNumber(phone)) {
      nextErrors.phone =
        'Enter a valid Pakistani phone number (e.g. 0303-2208208 or +92 303 2208208).';
    }
    if (!isCloudProfile && email.trim() && !isValidEmailAddress(email)) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (address.trim() && address.trim().length < 6) {
      nextErrors.address = 'Please enter a complete street/colony address.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setSavedNotice(null);
      setSaveError(null);
      return;
    }

    setErrors({});
    setSaveError(null);
    setSavedNotice(null);
    setSaving(true);
    try {
      const result = await Promise.resolve(
        onSaveProfile({
          ...profile,
          name: name.trim(),
          phone: phone.trim(),
          // Preserve authentication-locked email when Firebase Auth is active
          email: isCloudProfile ? profile.email : email.trim() || profile.email,
          city,
          address: address.trim(),
          updatedAt: new Date().toISOString(),
        })
      );
      if (result && result.error) {
        setSaveError(result.error);
        return;
      }
      setSavedNotice(
        isCloudProfile
          ? 'Profile changes saved to your FIXORA cloud account.'
          : 'Profile updated in temporary browser demo storage.'
      );
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to save profile changes.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#0A1628] text-teal-300 flex items-center justify-center shrink-0">
              <User className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#0A1628]">Customer Profile &amp; Address</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Keep your contact details and default address up to date for faster service
                bookings.
              </p>
            </div>
          </div>

          <span className="font-mono text-xs text-slate-500">
            Account ID: {profile.id}
          </span>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          {savedNotice && (
            <div
              role="status"
              className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-start gap-2.5 text-xs text-emerald-900"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{savedNotice}</span>
            </div>
          )}

          {saveError && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex items-start gap-2.5 text-xs text-red-800"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{saveError}</span>
            </div>
          )}

          {Object.keys(errors).length > 0 && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex items-start gap-2.5 text-xs text-red-800"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>Please review the highlighted profile fields below.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="prof-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Full Name <span className="text-red-500">*</span>
              </label>
              <input
                id="prof-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  clearError('name');
                }}
                placeholder="Enter your full name"
                className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0A1628] focus:outline-none transition-colors ${
                  errors.name
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-slate-200 focus:border-[#0D9488]'
                }`}
              />
              {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
            </div>

            <div>
              <label
                htmlFor="prof-phone"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Phone Number
              </label>
              <input
                id="prof-phone"
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearError('phone');
                }}
                placeholder="0303-2208208"
                className={`w-full h-11 px-3.5 rounded-lg border text-sm text-[#0A1628] focus:outline-none transition-colors ${
                  errors.phone
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-slate-200 focus:border-[#0D9488]'
                }`}
              />
              {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone}</p>}
            </div>
          </div>

          {/* Email field with explicit authentication restriction */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="prof-email"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Account Email
                </label>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                  <Lock className="w-3 h-3" />
                  Auth-managed
                </span>
              </div>
              <input
                id="prof-email"
                type="email"
                value={email}
                readOnly
                aria-readonly="true"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-600 cursor-not-allowed"
              />
              <p className="mt-1.5 text-[11px] text-slate-500 leading-relaxed">
                Email changes require verified account authentication.{' '}
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="text-[#0D9488] font-semibold hover:text-[#0A1628] cursor-pointer"
                >
                  View Auth Settings
                </button>
              </p>
            </div>

            <div>
              <label
                htmlFor="prof-city"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                City / Location
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-[#0D9488] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="prof-city"
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value);
                    if (savedNotice) setSavedNotice(null);
                  }}
                  className="w-full h-11 pl-9 pr-7 rounded-lg border border-slate-200 bg-white text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488] cursor-pointer"
                >
                  {SUPPORTED_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="prof-address"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Default Service Address
            </label>
            <textarea
              id="prof-address"
              rows={3}
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                clearError('address');
              }}
              placeholder="House / Flat No., Street, Colony / Sector, Landmark"
              className={`w-full p-3.5 rounded-lg border text-sm text-[#0A1628] focus:outline-none resize-none transition-colors ${
                errors.address
                  ? 'border-red-400 focus:border-red-500'
                  : 'border-slate-200 focus:border-[#0D9488]'
              }`}
            />
            {errors.address && <p className="mt-1 text-xs text-red-600">{errors.address}</p>}
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
            <span className="text-xs text-slate-500">
              Saved details automatically pre-fill future booking forms.
            </span>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
