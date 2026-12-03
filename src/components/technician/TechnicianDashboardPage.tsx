import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  Home,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEFAULT_CITY,
  SERVICE_CATEGORIES,
  SUPPORTED_CITIES,
} from '../../data/sampleData';
import {
  formatBookingServicesSummary,
  formatReadableDate,
  formatTimestamp,
  getBookingServices,
} from '../../services/bookingStore';
import { AuthSessionUser } from '../../services/firebaseAuth';
import { calculateTechnicianProfileCompletion } from '../../services/firestoreService';
import {
  SUGGESTED_SKILLS_BY_CATEGORY,
  WORKING_DAY_PRESETS,
  WORKING_HOUR_OPTIONS,
} from '../../services/technicianStore';
import {
  BookingRecord,
  BookingStatus,
  CategoryId,
  TechnicianAccount,
  TechnicianProfileFormInput,
} from '../../types';
import { BookingStatusBadge } from '../customer/BookingStatusBadge';
import {
  TechnicianApprovalBadge,
  TechnicianAvailabilityBadge,
} from './TechnicianStatusBadge';

interface TechnicianDashboardPageProps {
  authUser: AuthSessionUser | null;
  technicianProfile: TechnicianAccount | null;
  jobs: BookingRecord[];
  initialSelectedJobId?: string | null;
  onConsumeSelectedJob?: () => void;
  onSaveProfile: (
    input: TechnicianProfileFormInput
  ) => Promise<{ error?: string; profile?: TechnicianAccount }>;
  onUpdateJobStatus: (
    bookingId: string,
    status: BookingStatus,
    note?: string
  ) => Promise<{ error?: string }>;
  onOpenLogin: () => void;
  onReturnHome: () => void;
}

type JobFilterTab = 'all' | 'active' | 'completed';
type TechnicianPortalTab = 'jobs' | 'profile';

export const TechnicianDashboardPage: React.FC<TechnicianDashboardPageProps> = ({
  authUser,
  technicianProfile,
  jobs,
  initialSelectedJobId = null,
  onConsumeSelectedJob,
  onSaveProfile,
  onUpdateJobStatus,
  onOpenLogin,
  onReturnHome,
}) => {
  const [activeTab, setActiveTab] = useState<TechnicianPortalTab>('jobs');
  const [hasAutoRoutedProfile, setHasAutoRoutedProfile] = useState(false);

  const [filterTab, setFilterTab] = useState<JobFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [updatingJobId, setUpdatingJobId] = useState<string | null>(null);

  // Technician Profile Completion Form State
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState(DEFAULT_CITY);
  const [primaryCategoryId, setPrimaryCategoryId] = useState<CategoryId>('electrician');
  const [additionalCategoryIds, setAdditionalCategoryIds] = useState<CategoryId[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [customSkillInput, setCustomSkillInput] = useState('');
  const [experienceYears, setExperienceYears] = useState('2');
  const [bio, setBio] = useState('');
  const [workingArea, setWorkingArea] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [workingDays, setWorkingDays] = useState<string>(WORKING_DAY_PRESETS[0]);
  const [workingHoursStart, setWorkingHoursStart] = useState<string>('09:00 AM');
  const [workingHoursEnd, setWorkingHoursEnd] = useState<string>('07:00 PM');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFormError, setProfileFormError] = useState<string | null>(null);
  const [profileSavedNotice, setProfileSavedNotice] = useState<string | null>(null);

  const completion = useMemo(
    () => calculateTechnicianProfileCompletion(technicianProfile),
    [technicianProfile]
  );

  // Sync local form fields whenever Firestore technicianProfile loads or updates
  useEffect(() => {
    if (!authUser) return;
    if (!technicianProfile) {
      setFullName(authUser.displayName || '');
      setEmail(authUser.email || '');
      return;
    }

    setFullName(technicianProfile.fullName || authUser.displayName || '');
    setPhone(
      technicianProfile.phone && technicianProfile.phone !== 'Not provided'
        ? technicianProfile.phone
        : ''
    );
    setEmail(technicianProfile.email || authUser.email || '');
    setCity(technicianProfile.city || DEFAULT_CITY);

    const primaryCat =
      technicianProfile.categoryIds?.[0] ||
      SERVICE_CATEGORIES.find(
        (cat) =>
          cat.name.toLowerCase() ===
          (technicianProfile.primarySkill || '').trim().toLowerCase()
      )?.id ||
      'electrician';
    setPrimaryCategoryId(primaryCat);

    setAdditionalCategoryIds(
      (technicianProfile.categoryIds || []).filter((id) => id !== primaryCat)
    );
    setSelectedSkills(technicianProfile.skills || []);
    setExperienceYears(String(technicianProfile.experienceYears ?? 0));
    setBio(technicianProfile.bio || '');
    setWorkingArea(technicianProfile.workingArea || '');
    setIsAvailable(technicianProfile.isAvailable !== false);
    setWorkingDays(technicianProfile.workingDays || WORKING_DAY_PRESETS[0]);
    setWorkingHoursStart(technicianProfile.workingHoursStart || '09:00 AM');
    setWorkingHoursEnd(technicianProfile.workingHoursEnd || '07:00 PM');
  }, [authUser, technicianProfile]);

  // After registration or when profile is incomplete, default straight to the Profile Completion form
  useEffect(() => {
    if (!technicianProfile || hasAutoRoutedProfile) return;
    if (!completion.isComplete) {
      setActiveTab('profile');
    }
    setHasAutoRoutedProfile(true);
  }, [technicianProfile, completion.isComplete, hasAutoRoutedProfile]);

  useEffect(() => {
    if (!initialSelectedJobId) return;
    setActiveTab('jobs');
    setFilterTab('all');
    setSearchQuery('');
    setSelectedJobId(initialSelectedJobId);
    onConsumeSelectedJob?.();
  }, [initialSelectedJobId, onConsumeSelectedJob]);

  const activeCategoryIds = useMemo(() => {
    const merged = [primaryCategoryId, ...additionalCategoryIds];
    return Array.from(new Set(merged));
  }, [primaryCategoryId, additionalCategoryIds]);

  const suggestedSkillOptions = useMemo(() => {
    const set = new Set<string>();
    for (const catId of activeCategoryIds) {
      for (const skill of SUGGESTED_SKILLS_BY_CATEGORY[catId] || []) {
        set.add(skill);
      }
    }
    for (const existing of selectedSkills) {
      set.add(existing);
    }
    return Array.from(set);
  }, [activeCategoryIds, selectedSkills]);

  const assignedJobs = useMemo(() => {
    if (!authUser || authUser.role !== 'technician' || !authUser.roleVerified) {
      return [];
    }
    return jobs.filter((job) => job.assignedTechnicianId === authUser.uid);
  }, [jobs, authUser]);

  const stats = useMemo(() => {
    const total = assignedJobs.length;
    const active = assignedJobs.filter(
      (j) =>
        j.status === 'Assigned' ||
        j.status === 'Confirmed' ||
        j.status === 'On The Way' ||
        j.status === 'In Progress' ||
        j.status === 'Pending Confirmation'
    ).length;
    const completed = assignedJobs.filter((j) => j.status === 'Completed').length;
    return { total, active, completed };
  }, [assignedJobs]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assignedJobs.filter((job) => {
      if (
        filterTab === 'active' &&
        (job.status === 'Completed' || job.status === 'Cancelled' || job.status === 'Rejected')
      ) {
        return false;
      }
      if (filterTab === 'completed' && job.status !== 'Completed') {
        return false;
      }
      if (!q) return true;
      const itemText = getBookingServices(job)
        .map((s) => `${s.serviceTitle} ${s.categoryName}`)
        .join(' ');
      return [
        job.id,
        job.serviceTitle,
        job.categoryName,
        itemText,
        job.customerName,
        job.city,
        job.serviceAddress,
        job.status,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [assignedJobs, filterTab, searchQuery]);

  const activeJobModal = useMemo(
    () => assignedJobs.find((j) => j.id === selectedJobId) ?? null,
    [assignedJobs, selectedJobId]
  );

  // Role protection: require signed-in technician account
  if (!authUser) {
    return (
      <div className="bg-[#F7F9FC] min-h-[70vh] flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-7 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#0A1628] text-teal-300 flex items-center justify-center mx-auto">
            <Briefcase className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#0A1628]">Technician Sign-In Required</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Sign in with your FIXORA technician account to complete your professional
            profile, manage availability, and update assigned jobs.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={onOpenLogin}
              className="px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onReturnHome}
              className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-[#0A1628] transition-colors cursor-pointer"
            >
              Return Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (authUser.role !== 'technician') {
    return (
      <div className="bg-[#F7F9FC] min-h-[70vh] flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-md bg-white rounded-2xl border border-red-200 shadow-sm p-7 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#0A1628]">Technician Access Only</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            This dashboard is restricted to signed-in FIXORA Technician accounts.
          </p>
          <button
            type="button"
            onClick={onReturnHome}
            className="px-5 py-2.5 rounded-xl bg-[#0A1628] hover:bg-[#0D9488] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Return to Home
          </button>
        </div>
      </div>
    );
  }

  const toggleAdditionalCategory = (catId: CategoryId) => {
    if (catId === primaryCategoryId) return;
    setAdditionalCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((item) => item !== catId) : [...prev, catId]
    );
  };

  const toggleSkill = (skill: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((item) => item !== skill) : [...prev, skill]
    );
  };

  const handleAddCustomSkill = () => {
    const trimmed = customSkillInput.trim();
    if (!trimmed) return;
    if (!selectedSkills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setSelectedSkills((prev) => [...prev, trimmed]);
    }
    setCustomSkillInput('');
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileFormError(null);
    setProfileSavedNotice(null);

    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const trimmedArea = workingArea.trim();
    const trimmedBio = bio.trim();
    const parsedExp = Number(experienceYears);

    if (trimmedName.length < 2) {
      setProfileFormError('Please enter your full name.');
      return;
    }
    if (trimmedPhone.length < 7) {
      setProfileFormError('Please enter a valid contact phone number.');
      return;
    }
    if (!city.trim()) {
      setProfileFormError('Please select your service city.');
      return;
    }
    if (selectedSkills.length === 0) {
      setProfileFormError('Please select or add at least one technical skill.');
      return;
    }
    if (!Number.isFinite(parsedExp) || parsedExp < 0 || parsedExp > 60) {
      setProfileFormError('Please enter valid experience in years (0 to 60).');
      return;
    }
    if (trimmedArea.length < 3) {
      setProfileFormError('Please enter your working areas or sectors.');
      return;
    }
    if (trimmedBio.length < 15) {
      setProfileFormError(
        'Please write a short professional bio (at least 15 characters) describing your expertise.'
      );
      return;
    }

    const primaryCategoryName =
      SERVICE_CATEGORIES.find((cat) => cat.id === primaryCategoryId)?.name ||
      'Technician';

    setSavingProfile(true);
    try {
      const result = await onSaveProfile({
        fullName: trimmedName,
        phone: trimmedPhone,
        email: authUser.email || email.trim(),
        city: city.trim(),
        primarySkill: primaryCategoryName,
        categoryIds: activeCategoryIds,
        skills: selectedSkills,
        experienceYears: Math.round(parsedExp),
        bio: trimmedBio,
        workingArea: trimmedArea,
        isAvailable,
        workingDays,
        workingHoursStart,
        workingHoursEnd,
        startingPricePkr: technicianProfile?.startingPricePkr ?? 1500,
      });

      if (result.error) {
        setProfileFormError(result.error);
      } else {
        setProfileSavedNotice(
          'Your technician profile and skills have been saved permanently to your account.'
        );
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleProgressJob = async (
    bookingId: string,
    nextStatus: BookingStatus,
    note: string
  ) => {
    setUpdatingJobId(bookingId);
    try {
      await onUpdateJobStatus(bookingId, nextStatus, note);
    } finally {
      setUpdatingJobId(null);
    }
  };

  const approvalStatus = technicianProfile?.approvalStatus ?? 'Pending Approval';
  const approvalLockedUnavailable =
    approvalStatus === 'Suspended' || approvalStatus === 'Rejected';

  return (
    <div className="bg-[#F7F9FC] min-h-screen pb-16">
      {/* Contextual Top Bar */}
      <div className="bg-white border-b border-slate-200/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <button
              type="button"
              onClick={onReturnHome}
              className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-[#0D9488] transition-colors cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-[#0A1628]">Technician Dashboard</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600">
            <TechnicianApprovalBadge status={approvalStatus} />
            <TechnicianAvailabilityBadge
              isAvailable={!approvalLockedUnavailable && isAvailable}
            />
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6">
        {/* Header Banner */}
        <div className="bg-[#0A1628] rounded-2xl p-6 sm:p-7 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-teal-300">
              FIXORA Technician Portal · Profile &amp; Assigned Jobs
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome, {technicianProfile?.fullName || authUser.displayName}
            </h1>
            <p className="mt-1.5 text-sm text-slate-300 max-w-xl leading-relaxed">
              Keep your professional skills, working areas, and availability up to date for
              Admin verification, and manage your assigned customer jobs in real time.
            </p>
          </div>
          <span className="font-mono text-xs text-teal-300 bg-white/10 border border-white/15 px-3.5 py-2 rounded-xl self-start sm:self-center">
            {stats.active} Active {stats.active === 1 ? 'Job' : 'Jobs'}
          </span>
        </div>

        {/* Profile Completion Indicator Card */}
        <section
          aria-label="Technician profile completion status"
          className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-[#0A1628]">
                  Profile Completion
                </h2>
                <span
                  className={`font-mono text-xs font-bold px-2.5 py-0.5 rounded-md ${
                    completion.percentage === 100
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {completion.percentage}%
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                {completion.isComplete
                  ? 'Your profile has all required details for FIXORA Admin review and job matching.'
                  : `Complete your remaining details (${completion.missingFields.slice(0, 4).join(', ')}${
                      completion.missingFields.length > 4 ? ', ...' : ''
                    }) so FIXORA Admin can verify and assign matching jobs to you.`}
              </p>
            </div>

            {activeTab !== 'profile' && (
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors shrink-0 cursor-pointer"
              >
                {completion.isComplete ? 'Edit Profile & Skills' : 'Complete Profile Now'}
              </button>
            )}
          </div>

          <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                completion.percentage === 100 ? 'bg-emerald-600' : 'bg-[#0D9488]'
              }`}
              style={{ width: `${completion.percentage}%` }}
            />
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
              <span>
                Admin Approval Status:{' '}
                <strong className="text-[#0A1628]">{approvalStatus}</strong> (managed by
                FIXORA Admin only)
              </span>
            </span>
            {technicianProfile?.approvalNote && (
              <span className="text-slate-500">{technicianProfile.approvalNote}</span>
            )}
          </div>
        </section>

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('jobs')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === 'jobs'
                ? 'bg-[#0A1628] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:border-[#0D9488]'
            }`}
          >
            <Briefcase className="w-4 h-4" />
            <span>Assigned Jobs ({stats.total})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-[#0A1628] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:border-[#0D9488]'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Profile &amp; Skills</span>
            {!completion.isComplete && (
              <span className="w-2 h-2 rounded-full bg-amber-400" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* ===================================================================
            TAB 1: TECHNICIAN PROFILE COMPLETION & SKILLS FORM
           =================================================================== */}
        {activeTab === 'profile' && (
          <form
            onSubmit={handleSubmitProfile}
            className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-7 space-y-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-[#0A1628]">
                  Technician Professional Profile &amp; Skills
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-600">
                  Saved securely to your verified Firebase account (`users/{authUser.uid}`).
                  Accurate skills and working areas help FIXORA Admin assign the right jobs
                  to you.
                </p>
              </div>
              <TechnicianApprovalBadge status={approvalStatus} />
            </div>

            {profileFormError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{profileFormError}</span>
              </div>
            )}

            {profileSavedNotice && (
              <div
                role="status"
                className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900 flex items-start gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{profileSavedNotice}</span>
              </div>
            )}

            {/* Personal & Contact Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="tech-fullname"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Full Name *
                </label>
                <input
                  id="tech-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Muhammad Bilal"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-[#F7F9FC] focus:bg-white text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                />
              </div>

              <div>
                <label
                  htmlFor="tech-phone"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Phone Number *
                </label>
                <input
                  id="tech-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 0300-1234567"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-[#F7F9FC] focus:bg-white text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                />
              </div>

              <div>
                <label
                  htmlFor="tech-email"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Account Email
                </label>
                <input
                  id="tech-email"
                  type="email"
                  readOnly
                  value={authUser.email || email}
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-slate-100 text-sm text-slate-600 cursor-not-allowed"
                />
              </div>

              <div>
                <label
                  htmlFor="tech-city"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  City *
                </label>
                <select
                  id="tech-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-[#F7F9FC] focus:bg-white text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                >
                  {SUPPORTED_CITIES.map((cityOption) => (
                    <option key={cityOption} value={cityOption}>
                      {cityOption}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Primary Skill & Experience */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="tech-primary-skill"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Primary Skill / Trade *
                </label>
                <select
                  id="tech-primary-skill"
                  value={primaryCategoryId}
                  onChange={(e) => {
                    const nextPrimary = e.target.value as CategoryId;
                    setPrimaryCategoryId(nextPrimary);
                    setAdditionalCategoryIds((prev) =>
                      prev.filter((id) => id !== nextPrimary)
                    );
                  }}
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-[#F7F9FC] focus:bg-white text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                >
                  {SERVICE_CATEGORIES.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="tech-experience"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Experience (Years) *
                </label>
                <input
                  id="tech-experience"
                  type="number"
                  min={0}
                  max={60}
                  required
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-[#F7F9FC] focus:bg-white text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                />
              </div>
            </div>

            {/* Additional Service Categories (Multi-Select) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Additional Service Categories (Optional Multi-Select)
              </label>
              <div className="flex flex-wrap gap-2">
                {SERVICE_CATEGORIES.filter((cat) => cat.id !== primaryCategoryId).map(
                  (category) => {
                    const checked = additionalCategoryIds.includes(category.id);
                    return (
                      <button
                        key={category.id}
                        type="button"
                        onClick={() => toggleAdditionalCategory(category.id)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#0A1628] text-white border-[#0A1628]'
                            : 'bg-[#F7F9FC] text-slate-700 border-slate-200 hover:border-[#0D9488]'
                        }`}
                      >
                        {checked ? '✓ ' : '+ '}
                        {category.name}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* Technical Skills (Multiple Selection + Custom Add) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Specific Technical Skills (Select Multiple) *
                </label>
                <span className="font-mono text-[11px] text-slate-500">
                  {selectedSkills.length} selected
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {suggestedSkillOptions.map((skill) => {
                  const active = selectedSkills.includes(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => toggleSkill(skill)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-teal-50 border-[#0D9488] text-[#0A1628] font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {skill}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={customSkillInput}
                  onChange={(e) => setCustomSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomSkill();
                    }
                  }}
                  placeholder="Add another skill (e.g. Smart Thermostat Setup)"
                  className="flex-1 h-10 px-3.5 rounded-lg border border-slate-200 bg-[#F7F9FC] focus:bg-white text-xs sm:text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSkill}
                  className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0A1628] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Skill</span>
                </button>
              </div>
            </div>

            {/* Working Areas & Professional Bio */}
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="tech-working-area"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Working Areas / Neighborhoods *
                </label>
                <input
                  id="tech-working-area"
                  type="text"
                  required
                  value={workingArea}
                  onChange={(e) => setWorkingArea(e.target.value)}
                  placeholder="e.g. Farid Town, Civil Lines, Shadman Town, Satellite Town"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-[#F7F9FC] focus:bg-white text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                />
              </div>

              <div>
                <label
                  htmlFor="tech-bio"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Professional Bio *
                </label>
                <textarea
                  id="tech-bio"
                  rows={3}
                  required
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Summarize your certifications, tools, and repair experience..."
                  className="w-full p-3.5 rounded-lg border border-slate-200 bg-[#F7F9FC] focus:bg-white text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488] resize-none"
                />
              </div>
            </div>

            {/* Availability & Working Hours */}
            <div className="bg-[#F7F9FC] rounded-xl border border-slate-200/80 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[#0A1628]">
                    Service Availability
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {approvalLockedUnavailable
                      ? `Your availability is locked while account status is "${approvalStatus}".`
                      : 'Toggle whether you are currently available to take new job assignments.'}
                  </p>
                </div>

                <label className="inline-flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={approvalLockedUnavailable}
                    checked={!approvalLockedUnavailable && isAvailable}
                    onChange={(e) => setIsAvailable(e.target.checked)}
                    className="w-4 h-4 accent-[#0D9488]"
                  />
                  <span className="text-xs font-semibold text-[#0A1628]">
                    {!approvalLockedUnavailable && isAvailable
                      ? 'Available for Bookings'
                      : 'Currently Unavailable'}
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="tech-working-days"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Working Days
                  </label>
                  <select
                    id="tech-working-days"
                    value={workingDays}
                    onChange={(e) => setWorkingDays(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                  >
                    {WORKING_DAY_PRESETS.map((preset) => (
                      <option key={preset} value={preset}>
                        {preset}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tech-hours-start"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Start Time
                  </label>
                  <select
                    id="tech-hours-start"
                    value={workingHoursStart}
                    onChange={(e) => setWorkingHoursStart(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                  >
                    {WORKING_HOUR_OPTIONS.map((hour) => (
                      <option key={hour} value={hour}>
                        {hour}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tech-hours-end"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    End Time
                  </label>
                  <select
                    id="tech-hours-end"
                    value={workingHoursEnd}
                    onChange={(e) => setWorkingHoursEnd(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                  >
                    {WORKING_HOUR_OPTIONS.map((hour) => (
                      <option key={hour} value={hour}>
                        {hour}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-slate-500">
                Approval status ({approvalStatus}) can only be modified by FIXORA Admin.
              </p>
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {savingProfile ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{savingProfile ? 'Saving Profile...' : 'Save Technician Profile'}</span>
              </button>
            </div>
          </form>
        )}

        {/* ===================================================================
            TAB 2: ASSIGNED JOBS WORKSPACE
           =================================================================== */}
        {activeTab === 'jobs' && (
          <div className="space-y-6">
            {/* Real KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium">Total Assigned Jobs</span>
                  <ClipboardList className="w-4 h-4 text-[#0A1628]" />
                </div>
                <p className="mt-3 font-mono text-3xl font-bold text-[#0A1628] tabular-nums">
                  {stats.total}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium">Active / In Progress</span>
                  <Clock className="w-4 h-4 text-[#0D9488]" />
                </div>
                <p className="mt-3 font-mono text-3xl font-bold text-[#0A1628] tabular-nums">
                  {stats.active}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium">Completed Jobs</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                </div>
                <p className="mt-3 font-mono text-3xl font-bold text-[#0A1628] tabular-nums">
                  {stats.completed}
                </p>
              </div>
            </div>

            {/* Search & Filter Toolbar */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search assigned jobs by Booking ID, service, customer, or address..."
                  className="w-full h-10 pl-9 pr-4 rounded-lg border border-slate-200 bg-[#F7F9FC] focus:bg-white text-xs sm:text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                />
              </div>

              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Jobs', count: stats.total },
                    { id: 'active', label: 'Active', count: stats.active },
                    { id: 'completed', label: 'Completed', count: stats.completed },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterTab(tab.id)}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      filterTab === tab.id
                        ? 'bg-[#0A1628] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}{' '}
                    <span className="font-mono text-[11px] opacity-80">({tab.count})</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Assigned Jobs List */}
            {filteredJobs.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center space-y-2.5">
                <Briefcase className="w-8 h-8 text-slate-400 mx-auto" />
                <h2 className="text-base font-bold text-[#0A1628]">
                  {assignedJobs.length === 0 ? 'No Assigned Jobs Yet' : 'No Matching Jobs Found'}
                </h2>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  {assignedJobs.length === 0
                    ? 'When FIXORA Admin assigns a customer booking to your technician account, it will appear here automatically along with a notification.'
                    : 'Try clearing your search or switching the status filter.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredJobs.map((job) => {
                  const isBusy = updatingJobId === job.id;
                  const isTerminal =
                    job.status === 'Completed' ||
                    job.status === 'Cancelled' ||
                    job.status === 'Rejected';

                  return (
                    <article
                      key={job.id}
                      className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono font-bold text-[#0A1628]">
                              {job.id}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#0D9488]">
                              {job.categoryName}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5 text-[#0D9488]" />
                              {formatReadableDate(job.bookingDate)} ({job.timeSlot})
                            </span>
                          </div>
                          <h2 className="mt-1 text-base sm:text-lg font-bold text-[#0A1628]">
                            {formatBookingServicesSummary(job)}
                          </h2>
                          {getBookingServices(job).length > 1 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {getBookingServices(job).map((srv, idx) => (
                                <span
                                  key={`${srv.serviceId}-${idx}`}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F7F9FC] border border-slate-200 text-[11px] text-[#0A1628]"
                                >
                                  <span className="font-medium">{srv.serviceTitle}</span>
                                  <span className="font-mono font-semibold text-[#0D9488]">
                                    PKR {srv.pricePkr.toLocaleString()}
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}
                          <p className="mt-1.5 text-xs text-slate-600">
                            Customer:{' '}
                            <strong className="text-[#0A1628]">{job.customerName}</strong> ·{' '}
                            <span className="font-mono">{job.customerPhone}</span>
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600 inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                            <span>
                              {job.serviceAddress}, {job.city}
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1.5">
                          <BookingStatusBadge status={job.status} />
                          <span className="font-mono text-sm font-bold text-[#0A1628] tabular-nums">
                            PKR {job.estimatedPricePkr.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 bg-[#F7F9FC] rounded-xl px-3.5 py-2.5 border border-slate-200/80">
                        <strong className="text-[#0A1628]">Issue Details:</strong>{' '}
                        {job.problemDescription}
                      </p>

                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => setSelectedJobId(job.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 hover:border-[#0D9488] text-xs font-semibold text-[#0A1628] hover:text-[#0D9488] transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Job Details</span>
                        </button>

                        {!isTerminal && (
                          <div className="flex flex-wrap items-center gap-2">
                            {job.status !== 'On The Way' && job.status !== 'In Progress' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleProgressJob(
                                    job.id,
                                    'On The Way',
                                    `${authUser.displayName} is on the way to the service address.`
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-teal-200 bg-teal-50/70 hover:bg-teal-100 text-xs font-semibold text-[#0D9488] transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Navigation className="w-3.5 h-3.5" />
                                )}
                                <span>On The Way</span>
                              </button>
                            )}

                            {job.status !== 'In Progress' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleProgressJob(
                                    job.id,
                                    'In Progress',
                                    `${authUser.displayName} started work on site.`
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A1628] hover:bg-[#132642] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Wrench className="w-3.5 h-3.5" />
                                )}
                                <span>Start Job</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleProgressJob(
                                  job.id,
                                  'Completed',
                                  `Service completed by ${authUser.displayName}.`
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              <span>Mark Completed</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Job Details Modal */}
      {activeJobModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060D1A]/70 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tech-job-modal-title"
          onClick={() => setSelectedJobId(null)}
        >
          <div
            className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#0A1628] text-white flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-xs text-teal-300">{activeJobModal.id}</p>
                <h2 id="tech-job-modal-title" className="text-lg font-bold mt-0.5">
                  {formatBookingServicesSummary(activeJobModal)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedJobId(null)}
                aria-label="Close job details"
                className="w-8 h-8 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs sm:text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <BookingStatusBadge status={activeJobModal.status} />
                <span className="font-mono font-bold text-[#0A1628]">
                  PKR {activeJobModal.estimatedPricePkr.toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F7F9FC] rounded-xl p-4 border border-slate-200/80">
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">
                    Customer Contact
                  </p>
                  <p className="font-bold text-[#0A1628]">{activeJobModal.customerName}</p>
                  <p className="inline-flex items-center gap-1.5 text-slate-600 font-mono text-xs">
                    <Phone className="w-3.5 h-3.5 text-[#0D9488]" />
                    {activeJobModal.customerPhone}
                  </p>
                  <p className="text-slate-600 text-xs">{activeJobModal.customerEmail}</p>
                </div>

                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">
                    Schedule &amp; Address
                  </p>
                  <p className="font-bold text-[#0A1628]">
                    {formatReadableDate(activeJobModal.bookingDate)}
                  </p>
                  <p className="text-slate-600 text-xs">{activeJobModal.timeSlot}</p>
                  <p className="text-slate-700 text-xs">
                    {activeJobModal.serviceAddress}, {activeJobModal.city}
                  </p>
                </div>
              </div>

              {(() => {
                const jobServices = getBookingServices(activeJobModal);
                return (
                  <div className="rounded-xl bg-[#F7F9FC] border border-slate-200/80 p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0A1628]">
                        Assigned Services ({jobServices.length})
                      </span>
                      <span className="font-mono font-bold text-[#0D9488] tabular-nums">
                        Total: PKR {activeJobModal.estimatedPricePkr.toLocaleString()}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {jobServices.map((srv, idx) => (
                        <div
                          key={`${srv.serviceId}-${idx}`}
                          className="flex items-start justify-between gap-2 bg-white border border-slate-200/80 rounded-lg px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0A1628]">{srv.serviceTitle}</p>
                            <p className="text-[11px] text-slate-500">
                              {srv.categoryName} · {srv.estimatedDuration}
                            </p>
                          </div>
                          <span className="font-mono font-semibold text-[#0A1628] shrink-0 tabular-nums">
                            PKR {srv.pricePkr.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div>
                <p className="text-xs font-bold text-[#0A1628] mb-1">Problem Description</p>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed bg-slate-50 rounded-xl p-3.5 border border-slate-200/70">
                  {activeJobModal.problemDescription}
                </p>
              </div>

              {activeJobModal.statusHistory && activeJobModal.statusHistory.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-[#0A1628] mb-2">Job Timeline</p>
                  <ul className="space-y-2 border-l-2 border-teal-200 pl-3.5">
                    {activeJobModal.statusHistory.map((entry, idx) => (
                      <li key={`${entry.status}-${idx}`} className="text-xs">
                        <span className="font-semibold text-[#0A1628]">{entry.status}</span>
                        <span className="text-slate-400"> · </span>
                        <span className="text-slate-500">
                          {formatTimestamp(entry.timestamp)}
                        </span>
                        {entry.note && (
                          <p className="text-slate-600 mt-0.5">{entry.note}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedJobId(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[#0A1628] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
