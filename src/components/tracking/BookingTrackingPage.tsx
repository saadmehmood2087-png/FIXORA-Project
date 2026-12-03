import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Banknote,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Home,
  Info,
  Loader2,
  Mail,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Search,
  SearchX,
  ShieldCheck,
  Star,
  UserCheck,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  findDemoBookingById,
  formatBookingServicesSummary,
  formatReadableDate,
  formatTimestamp,
  getAssignedTechnicianDetails,
  getBookingServices,
  IS_FIREBASE_BOOKING_CONFIGURED,
} from '../../services/bookingStore';
import { getBookingByIdFromFirestore } from '../../services/firestoreService';
import { formatPaymentMethodLabel } from '../../services/paymentService';
import { BookingRecord, BookingStatus, CustomerProfile } from '../../types';
import { ServiceVisual, TechnicianAvatar } from '../common/ServiceVisual';
import { BookingStatusBadge, PaymentStatusBadge } from '../customer/BookingStatusBadge';

interface BookingTrackingPageProps {
  initialBookingId?: string;
  customerProfile: CustomerProfile;
  customerBookings: BookingRecord[];
  onOpenMyBookings: () => void;
  onBookService: () => void;
  onReturnHome: () => void;
}

interface TimelineStageDefinition {
  status: BookingStatus;
  title: string;
  completedMessage: string;
  activeMessage: string;
  upcomingMessage: string;
  Icon: React.FC<{ className?: string }>;
}

const TRACKING_STAGES: TimelineStageDefinition[] = [
  {
    status: 'Pending Confirmation',
    title: 'Booking Submitted — Pending',
    completedMessage: 'Your service request was received and logged in FIXORA.',
    activeMessage:
      'Your request is queued for dispatch confirmation. You will be notified once confirmed.',
    upcomingMessage: 'Booking details will be logged upon submission.',
    Icon: Clock,
  },
  {
    status: 'Confirmed',
    title: 'Booking Confirmed',
    completedMessage: 'Your preferred date, time slot, and service scope were confirmed.',
    activeMessage:
      'Your appointment slot is confirmed and ready for specialist assignment.',
    upcomingMessage:
      'FIXORA will confirm your arrival window and service estimate.',
    Icon: ShieldCheck,
  },
  {
    status: 'Assigned',
    title: 'Technician Assigned',
    completedMessage: 'A verified trade specialist was assigned to your booking.',
    activeMessage:
      'Your specialist has been assigned and is preparing tools for your scheduled slot.',
    upcomingMessage:
      'A qualified technician matching your trade category will be assigned.',
    Icon: UserCheck,
  },
  {
    status: 'On The Way',
    title: 'Technician On The Way',
    completedMessage: 'Your technician departed for your service address.',
    activeMessage:
      'Your technician is heading toward your address for the scheduled window.',
    upcomingMessage:
      'You will see an update here when the technician departs for your location.',
    Icon: Navigation,
  },
  {
    status: 'In Progress',
    title: 'Service In Progress',
    completedMessage: 'On-site inspection and repair work were completed.',
    activeMessage:
      'Your technician is currently on-site performing the inspection and service.',
    upcomingMessage:
      'Once on-site, work begins after confirming any spare part estimates with you.',
    Icon: Wrench,
  },
  {
    status: 'Completed',
    title: 'Service Completed',
    completedMessage: 'Your home service visit is complete. Thank you for choosing FIXORA.',
    activeMessage:
      'Service has been marked complete. You can now review this booking in My Bookings.',
    upcomingMessage:
      'After final testing and payment settlement, the job is marked completed.',
    Icon: CheckCircle2,
  },
];

const STAGE_ORDER: Record<BookingStatus, number> = {
  'Pending Confirmation': 0,
  Rescheduled: 0,
  Confirmed: 1,
  Assigned: 2,
  'On The Way': 3,
  'In Progress': 4,
  Completed: 5,
  Cancelled: -1,
  Rejected: -1,
};

function getLastCompletedStageIndexBeforeStop(booking: BookingRecord): number {
  const history = booking.statusHistory ?? [];
  let maxStage = 0;
  for (const entry of history) {
    const idx = STAGE_ORDER[entry.status];
    if (idx !== undefined && idx >= 0 && idx > maxStage) {
      maxStage = idx;
    }
  }
  if (booking.assignedTechnicianName && maxStage < 2 && booking.status !== 'Pending Confirmation') {
    maxStage = 2;
  }
  return maxStage;
}

function getStageTimestamp(booking: BookingRecord, stageStatus: BookingStatus): string | undefined {
  const history = booking.statusHistory ?? [];
  const match = [...history].reverse().find((entry) => entry.status === stageStatus);
  if (match?.timestamp) return match.timestamp;
  if (stageStatus === 'Pending Confirmation') return booking.createdAt;
  if (booking.status === stageStatus) return booking.updatedAt;
  return undefined;
}

export const BookingTrackingPage: React.FC<BookingTrackingPageProps> = ({
  initialBookingId = '',
  customerProfile,
  customerBookings,
  onOpenMyBookings,
  onBookService,
  onReturnHome,
}) => {
  const [searchInput, setSearchInput] = useState(initialBookingId);
  const [activeTrackedId, setActiveTrackedId] = useState<string>(initialBookingId);
  const [remoteTrackedBooking, setRemoteTrackedBooking] = useState<BookingRecord | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(Boolean(initialBookingId));
  const [copiedId, setCopiedId] = useState(false);

  const isCloudTrackingActive =
    IS_FIREBASE_BOOKING_CONFIGURED && customerProfile.authMode === 'firebase-auth';

  // Sync when navigated here with a specific Booking ID
  useEffect(() => {
    if (initialBookingId) {
      setSearchInput(initialBookingId);
      setActiveTrackedId(initialBookingId);
      setHasSearched(true);
      setValidationError(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [initialBookingId]);

  // Default to latest customer booking once Firestore/local bookings hydrate
  useEffect(() => {
    if (!initialBookingId && !activeTrackedId && customerBookings.length > 0) {
      setActiveTrackedId(customerBookings[0].id);
      setSearchInput(customerBookings[0].id);
      setHasSearched(true);
    }
  }, [initialBookingId, activeTrackedId, customerBookings]);

  // Always resolve against latest booking records so status updates reflect automatically
  const trackedBooking = useMemo<BookingRecord | null>(() => {
    if (!activeTrackedId.trim()) return null;
    const normalized = activeTrackedId.trim().toUpperCase();
    const fromState = customerBookings.find((b) => b.id.toUpperCase() === normalized);
    if (fromState) return fromState;
    if (
      remoteTrackedBooking &&
      remoteTrackedBooking.id.toUpperCase() === normalized
    ) {
      return remoteTrackedBooking;
    }
    return findDemoBookingById(normalized);
  }, [activeTrackedId, customerBookings, remoteTrackedBooking]);

  const technicianDetails = useMemo(
    () => (trackedBooking ? getAssignedTechnicianDetails(trackedBooking) : null),
    [trackedBooking]
  );

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (!trimmed) {
      setValidationError('Please enter your Booking ID (for example: FXR-261130-4821).');
      return;
    }
    if (trimmed.length < 5 || !/^[A-Za-z0-9-]+$/.test(trimmed)) {
      setValidationError(
        'Booking ID format looks invalid. Use letters, numbers, and hyphens only (e.g. FXR-261130-4821).'
      );
      return;
    }

    const normalized = trimmed.toUpperCase();
    setValidationError(null);
    setIsSearching(true);
    setRemoteTrackedBooking(null);

    const alreadyLocal = customerBookings.some(
      (b) => b.id.toUpperCase() === normalized
    );
    if (!alreadyLocal && isCloudTrackingActive) {
      try {
        const fetched = await getBookingByIdFromFirestore(normalized);
        if (fetched) {
          setRemoteTrackedBooking(fetched);
        }
      } catch {
        // Security rules or missing doc: show standard not-found state cleanly
      }
    }

    setActiveTrackedId(normalized);
    setHasSearched(true);
    setIsSearching(false);
  };

  const handleSelectOwnBooking = (bookingId: string) => {
    setValidationError(null);
    setSearchInput(bookingId);
    setRemoteTrackedBooking(null);
    setActiveTrackedId(bookingId);
    setHasSearched(true);
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setActiveTrackedId('');
    setRemoteTrackedBooking(null);
    setHasSearched(false);
    setValidationError(null);
  };

  const handleCopyBookingId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  // Determine current stage index for timeline visualization
  const isTerminalStopped =
    trackedBooking?.status === 'Cancelled' || trackedBooking?.status === 'Rejected';
  const currentStageIndex = trackedBooking
    ? isTerminalStopped
      ? getLastCompletedStageIndexBeforeStop(trackedBooking)
      : STAGE_ORDER[trackedBooking.status] ?? 0
    : 0;

  // System contact permission rule: direct technician contact only permitted during active assigned/en-route/in-progress windows
  const isDirectContactPermitted = Boolean(
    trackedBooking &&
      technicianDetails &&
      (trackedBooking.status === 'Assigned' ||
        trackedBooking.status === 'On The Way' ||
        trackedBooking.status === 'In Progress')
  );

  return (
    <div className="bg-[#F7F9FC] min-h-screen pb-16">
      {/* Top Breadcrumb Bar */}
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
            <span className="font-semibold text-[#0A1628]">Booking Tracking</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenMyBookings}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A1628] hover:text-[#0D9488] transition-colors cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>My Bookings</span>
            </button>
            <button
              type="button"
              onClick={onBookService}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Book a Service</span>
            </button>
          </div>
        </div>
      </div>

      {/* Navy Search Banner */}
      <section className="bg-[#0A1628] text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-teal-300 mb-2">
              FIXORA Status Tracking · Transparent Milestone Updates
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Track Your Home Service Booking
            </h1>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              Enter your unique Booking ID below or select one of your bookings to view current
              progress, timestamps, and assigned technician details.
            </p>
          </div>

          {/* Search Form */}
          <form onSubmit={handleSearchSubmit} noValidate className="mt-6 max-w-2xl">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="Enter Booking ID (e.g. FXR-261130-4821)"
                  aria-label="Booking ID"
                  aria-invalid={Boolean(validationError)}
                  className={`w-full h-12 pl-10 pr-10 rounded-xl bg-white text-sm font-mono text-[#0A1628] placeholder:font-sans placeholder:text-slate-400 border focus:outline-none transition-colors ${
                    validationError
                      ? 'border-red-400 focus:border-red-500'
                      : 'border-white/20 focus:border-[#14B8A6]'
                  }`}
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    aria-label="Clear Booking ID"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={isSearching}
                className="h-12 px-6 rounded-xl bg-[#0D9488] hover:bg-[#14B8A6] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSearching ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Checking...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>Track Booking</span>
                  </>
                )}
              </button>
            </div>

            {validationError && (
              <p
                role="alert"
                className="mt-2.5 text-xs text-red-300 flex items-center gap-1.5"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{validationError}</span>
              </p>
            )}
          </form>

          {/* Customer's Own Bookings Quick Picker */}
          {customerBookings.length > 0 && (
            <div className="mt-6 pt-5 border-t border-white/10">
              <p className="text-xs font-medium text-slate-300 mb-2.5">
                Your Bookings ({customerProfile.name}):
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {customerBookings.slice(0, 6).map((b) => {
                  const isSelected =
                    trackedBooking?.id.toUpperCase() === b.id.toUpperCase();
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => handleSelectOwnBooking(b.id)}
                      className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-teal-500/20 border-teal-400 text-white'
                          : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <span className="font-mono font-semibold text-cyan-300">{b.id}</span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="max-w-[150px] truncate">{b.serviceTitle}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Main Content Container */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {/* Transparent Demo / Guest Mode Notice */}
        {!isCloudTrackingActive && (
          <div
            role="status"
            className="rounded-xl bg-amber-50/90 border border-amber-200 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950"
          >
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="font-semibold">
                {IS_FIREBASE_BOOKING_CONFIGURED ? 'Guest Browser Mode:' : 'Temporary Demo Mode:'}
              </strong>{' '}
              {IS_FIREBASE_BOOKING_CONFIGURED
                ? 'Sign in to track your Firestore-synced bookings in real time. Guest tracking reads from this browser only.'
                : 'Tracking reads directly from your current browser’s FIXORA booking records and stays synced with My Bookings without simulated GPS maps or fake locations.'}
            </p>
          </div>
        )}

        {/* Loading State */}
        {isSearching ? (
          <div
            className="grid grid-cols-1 lg:grid-cols-12 gap-6"
            aria-busy="true"
            aria-label="Loading booking tracking status"
          >
            <div className="lg:col-span-7 h-96 rounded-2xl bg-white border border-slate-200 animate-pulse" />
            <div className="lg:col-span-5 space-y-5">
              <div className="h-56 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              <div className="h-44 rounded-2xl bg-white border border-slate-200 animate-pulse" />
            </div>
          </div>
        ) : hasSearched && !trackedBooking ? (
          /* Not-Found State */
          <div className="bg-white rounded-2xl border border-slate-200/90 p-10 sm:p-12 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
              <SearchX className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-[#0A1628]">Booking ID Not Found</h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                We could not find a booking matching{' '}
                <span className="font-mono font-semibold text-[#0A1628]">{activeTrackedId}</span>.
                Please verify the Booking ID from your confirmation receipt or select a booking
                from My Bookings.
              </p>
            </div>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onOpenMyBookings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0A1628] hover:bg-[#0D9488] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <ClipboardList className="w-4 h-4" />
                <span>View My Bookings</span>
              </button>
              <button
                type="button"
                onClick={handleClearSearch}
                className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-[#0A1628] transition-colors cursor-pointer"
              >
                Try Another ID
              </button>
            </div>
            <p className="pt-3 text-xs text-slate-500">
              Need help locating your booking? Call{' '}
              <a
                href="tel:0303-2208208"
                className="font-mono font-semibold text-[#0D9488] hover:text-[#0A1628]"
              >
                0303-2208208
              </a>{' '}
              or email{' '}
              <a
                href="mailto:saadamir818@gmail.com"
                className="font-semibold text-[#0D9488] hover:text-[#0A1628]"
              >
                saadamir818@gmail.com
              </a>
              .
            </p>
          </div>
        ) : !trackedBooking ? (
          /* Empty State (No Bookings & No Search Yet) */
          <div className="bg-white rounded-2xl border border-slate-200/90 p-10 sm:p-12 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#0A1628]/5 border border-slate-200 text-[#0D9488] flex items-center justify-center mx-auto">
              <ClipboardList className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-[#0A1628]">
                No Active Bookings to Track Yet
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                Once you book a FIXORA home service, you will receive a unique Booking ID (such
                as <span className="font-mono">FXR-261130-4821</span>) to track every step from
                confirmation to completion.
              </p>
            </div>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onBookService}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Book a Service</span>
              </button>
              <button
                type="button"
                onClick={onReturnHome}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-[#0A1628] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Return to Home</span>
              </button>
            </div>
          </div>
        ) : (
          /* TRACKED BOOKING DETAILS + VISUAL 6-STAGE TIMELINE */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Column: Visual Status Timeline */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-bold text-[#0A1628]">
                        {trackedBooking.id}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyBookingId(trackedBooking.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D9488] hover:text-[#0A1628] transition-colors cursor-pointer"
                      >
                        {copiedId ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy ID</span>
                          </>
                        )}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span>Updated {formatTimestamp(trackedBooking.updatedAt)}</span>
                    </div>
                    <h2 className="mt-1.5 text-xl font-extrabold text-[#0A1628]">
                      Booking Status Timeline
                    </h2>
                  </div>
                  <BookingStatusBadge status={trackedBooking.status} />
                </div>

                {/* Special Exception Banners: Cancelled / Rejected / Rescheduled */}
                {trackedBooking.status === 'Cancelled' && (
                  <div className="mt-5 rounded-xl bg-red-50 border border-red-200 p-4 space-y-1.5 text-xs text-red-900">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-red-800 inline-flex items-center gap-1.5">
                        <XCircle className="w-4 h-4 text-red-600" />
                        <span>Booking Cancelled</span>
                      </p>
                      {(trackedBooking.cancelledAt || trackedBooking.updatedAt) && (
                        <span className="font-mono text-[11px] text-red-700 tabular-nums">
                          {formatTimestamp(trackedBooking.cancelledAt || trackedBooking.updatedAt)}
                        </span>
                      )}
                    </div>
                    <p className="leading-relaxed">
                      <strong>Reason:</strong>{' '}
                      {trackedBooking.cancellationReason ||
                        'Cancelled by customer prior to service execution.'}
                    </p>
                  </div>
                )}

                {trackedBooking.status === 'Rejected' && (
                  <div className="mt-5 rounded-xl bg-rose-50 border border-rose-200 p-4 space-y-1.5 text-xs text-rose-950">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-rose-800 inline-flex items-center gap-1.5">
                        <Ban className="w-4 h-4 text-rose-600" />
                        <span>Booking Rejected</span>
                      </p>
                      <span className="font-mono text-[11px] text-rose-700 tabular-nums">
                        {formatTimestamp(trackedBooking.updatedAt)}
                      </span>
                    </div>
                    <p className="leading-relaxed">
                      <strong>Reason:</strong>{' '}
                      {trackedBooking.rejectionReason ||
                        'Service request could not be accommodated for the selected slot.'}
                    </p>
                  </div>
                )}

                {(trackedBooking.status === 'Rescheduled' ||
                  trackedBooking.rescheduleRequest) &&
                  !isTerminalStopped && (
                    <div className="mt-5 rounded-xl bg-teal-50/80 border border-teal-200 p-4 space-y-1.5 text-xs text-teal-950">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold text-[#0D9488] inline-flex items-center gap-1.5">
                          <CalendarClock className="w-4 h-4" />
                          <span>
                            Booking Rescheduled (
                            {trackedBooking.rescheduleRequest?.status || 'Updated'})
                          </span>
                        </p>
                        {trackedBooking.rescheduleRequest?.requestedAt && (
                          <span className="font-mono text-[11px] text-teal-800 tabular-nums">
                            {formatTimestamp(trackedBooking.rescheduleRequest.requestedAt)}
                          </span>
                        )}
                      </div>
                      <p>
                        Updated schedule:{' '}
                        <strong>
                          {formatReadableDate(
                            trackedBooking.rescheduleRequest?.requestedDate ||
                              trackedBooking.bookingDate
                          )}
                        </strong>{' '}
                        ·{' '}
                        <strong>
                          {trackedBooking.rescheduleRequest?.requestedTimeSlot ||
                            trackedBooking.timeSlot}
                        </strong>
                      </p>
                      {trackedBooking.rescheduleRequest?.note && (
                        <p className="text-slate-700">
                          Note: {trackedBooking.rescheduleRequest.note}
                        </p>
                      )}
                    </div>
                  )}

                {/* 6-Stage Vertical Progress Timeline */}
                <ol className="mt-7 space-y-0" aria-label="Booking progress stages">
                  {TRACKING_STAGES.map((stage, index) => {
                    const isCompleted = isTerminalStopped
                      ? index <= currentStageIndex
                      : index < currentStageIndex ||
                        (trackedBooking.status === 'Completed' && index === 5);
                    const isCurrent =
                      !isTerminalStopped &&
                      index === currentStageIndex &&
                      trackedBooking.status !== 'Completed';
                    const isUpcoming = !isCompleted && !isCurrent;
                    const isLast = index === TRACKING_STAGES.length - 1;
                    const stageTimestamp = getStageTimestamp(trackedBooking, stage.status);
                    const StageIcon = stage.Icon;

                    return (
                      <li key={stage.status} className="relative flex gap-4 pb-7 last:pb-0">
                        {/* Vertical Connector Line */}
                        {!isLast && (
                          <span
                            aria-hidden="true"
                            className={`absolute left-[17px] top-10 bottom-0 w-0.5 ${
                              isCompleted ? 'bg-[#0D9488]' : 'bg-slate-200'
                            }`}
                          />
                        )}

                        {/* Stage Marker Circle */}
                        <div
                          className={`relative z-10 w-9 h-9 rounded-full flex items-center justify-center shrink-0 border-2 transition-colors ${
                            isCompleted
                              ? 'bg-[#0D9488] border-[#0D9488] text-white'
                              : isCurrent
                              ? 'bg-[#0A1628] border-[#0D9488] text-teal-300 ring-4 ring-teal-500/15'
                              : 'bg-white border-slate-200 text-slate-400'
                          }`}
                        >
                          {isCompleted ? (
                            <Check className="w-4 h-4 stroke-[2.5]" />
                          ) : (
                            <StageIcon className="w-4 h-4" />
                          )}
                        </div>

                        {/* Stage Text & Timestamp */}
                        <div className="flex-1 min-w-0 pt-0.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h3
                              className={`text-sm font-bold ${
                                isCurrent
                                  ? 'text-[#0A1628]'
                                  : isCompleted
                                  ? 'text-[#0A1628]'
                                  : 'text-slate-400'
                              }`}
                            >
                              <span className="font-mono text-xs text-slate-400 mr-1.5">
                                0{index + 1}.
                              </span>
                              {stage.title}
                            </h3>

                            {isCurrent && (
                              <span className="text-[11px] font-semibold text-[#0D9488]">
                                Current Stage
                              </span>
                            )}

                            {!isCurrent && stageTimestamp && isCompleted && (
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                {formatTimestamp(stageTimestamp)}
                              </span>
                            )}
                          </div>

                          <p
                            className={`mt-1 text-xs leading-relaxed ${
                              isUpcoming ? 'text-slate-400' : 'text-slate-600'
                            }`}
                          >
                            {isCompleted
                              ? stage.completedMessage
                              : isCurrent
                              ? stage.activeMessage
                              : isTerminalStopped
                              ? 'Not reached because this booking was closed.'
                              : stage.upcomingMessage}
                          </p>

                          {isCurrent && stageTimestamp && (
                            <p className="mt-1.5 font-mono text-[11px] text-slate-500 tabular-nums">
                              Updated: {formatTimestamp(stageTimestamp)}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>

            {/* Right Column: Booking Details & Technician Information */}
            <aside className="lg:col-span-5 space-y-6">
              {/* Booking Summary Details Card */}
              <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
                <ServiceVisual
                  categoryId={trackedBooking.categoryId}
                  title={trackedBooking.serviceTitle}
                  imageUrl={trackedBooking.serviceImageUrl}
                  className="aspect-[16/9] w-full"
                />
                <div className="p-6 space-y-4">
                  <div>
                    <p className="text-xs font-semibold text-[#0D9488]">
                      {trackedBooking.categoryName} · {trackedBooking.estimatedDuration}
                    </p>
                    <h3 className="mt-1 text-lg font-bold text-[#0A1628]">
                      {formatBookingServicesSummary(trackedBooking)}
                    </h3>
                    {getBookingServices(trackedBooking).length > 1 && (
                      <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5">
                        {getBookingServices(trackedBooking).map((srv, idx) => (
                          <div
                            key={`${srv.serviceId}-${idx}`}
                            className="flex items-start justify-between gap-2 text-xs bg-[#F7F9FC] border border-slate-200/70 rounded-lg px-2.5 py-1.5"
                          >
                            <span className="font-medium text-[#0A1628]">{srv.serviceTitle}</span>
                            <span className="font-mono font-semibold text-[#0D9488] shrink-0 tabular-nums">
                              PKR {srv.pricePkr.toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="py-3.5 border-y border-slate-100 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-slate-500 shrink-0">Booking ID</span>
                      <span className="font-mono font-semibold text-[#0A1628]">
                        {trackedBooking.id}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-slate-500 shrink-0">Date &amp; Time</span>
                      <span className="text-right font-semibold text-[#0A1628]">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-[#0D9488]" />
                          {formatReadableDate(trackedBooking.bookingDate)}
                        </span>
                        <span className="block font-normal text-slate-600 mt-0.5">
                          {trackedBooking.timeSlot}
                        </span>
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-slate-500 shrink-0">Location</span>
                      <span className="text-right font-medium text-[#0A1628]">
                        {trackedBooking.serviceAddress}
                        <span className="block text-slate-500 font-normal">
                          {trackedBooking.city}
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
                      <span className="text-slate-500">Price Estimate</span>
                      <strong className="font-mono text-base text-[#0A1628] tabular-nums">
                        PKR {trackedBooking.estimatedPricePkr.toLocaleString()}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-500">Payment Method</span>
                      <span className="font-semibold text-[#0D9488]">
                        {formatPaymentMethodLabel(trackedBooking)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-500">Payment Status</span>
                      <PaymentStatusBadge
                        paymentMethod={trackedBooking.paymentMethod}
                        paymentStatus={trackedBooking.paymentStatus}
                      />
                    </div>
                    {(trackedBooking.safepayReference || trackedBooking.safepayTracker) && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-500">Safepay Reference</span>
                        <span className="font-mono text-[11px] text-[#0A1628]">
                          {trackedBooking.safepayReference || trackedBooking.safepayTracker}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onOpenMyBookings}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-[#0A1628] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Manage in My Bookings
                    </button>
                    <button
                      type="button"
                      onClick={onReturnHome}
                      className="py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#0A1628] transition-colors cursor-pointer"
                    >
                      Home
                    </button>
                  </div>
                </div>
              </div>

              {/* Technician Information Card */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0A1628]">Assigned Technician</h3>
                  {technicianDetails && (
                    <span className="text-[11px] text-slate-500">
                      {technicianDetails.isSampleData ? 'Demo Profile' : 'Verified Pro'}
                    </span>
                  )}
                </div>

                {technicianDetails ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3.5">
                      <TechnicianAvatar
                        name={technicianDetails.name}
                        initials={technicianDetails.initials}
                        avatarUrl={technicianDetails.avatarUrl}
                        accentHue="teal"
                      />
                      <div className="min-w-0">
                        <p className="text-base font-bold text-[#0A1628] truncate">
                          {technicianDetails.name}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {technicianDetails.specialization}
                        </p>
                        {typeof technicianDetails.rating === 'number' && (
                          <p className="mt-1.5 text-xs text-slate-600 inline-flex items-center gap-1">
                            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                            <span className="font-mono font-semibold text-[#0A1628] tabular-nums">
                              {technicianDetails.rating.toFixed(1)}
                            </span>
                            <span className="text-slate-500">
                              {technicianDetails.isSampleData ? '(Demo Rating)' : 'Rating'}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Skills rendered cleanly without pill clutter */}
                    {technicianDetails.skills.length > 0 && (
                      <div className="pt-3 border-t border-slate-100 text-xs">
                        <span className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Skills &amp; Specialization
                        </span>
                        <p className="text-slate-700 leading-relaxed">
                          {technicianDetails.skills.join(' · ')}
                        </p>
                      </div>
                    )}

                    {/* System-permitted Contact Action */}
                    <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                      {isDirectContactPermitted ? (
                        <>
                          <p className="text-slate-600 leading-relaxed">
                            Active visit coordination is enabled through FIXORA Dispatch Support:
                          </p>
                          <a
                            href="tel:0303-2208208"
                            className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white font-semibold transition-colors"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call Dispatch (0303-2208208)</span>
                          </a>
                        </>
                      ) : (
                        <p className="text-slate-500 leading-relaxed">
                          Direct technician contact is only permitted once a booking is active
                          (Assigned, On The Way, or In Progress). For assistance, contact FIXORA
                          Support below.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#F7F9FC] border border-slate-200/80 p-4 flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 text-slate-400 flex items-center justify-center shrink-0">
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#0A1628]">
                        Technician not assigned yet.
                      </p>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                        Once your booking is confirmed, a qualified {trackedBooking.categoryName}{' '}
                        specialist for {trackedBooking.city} will appear here with their profile
                        and skills.
                      </p>
                    </div>
                  </div>
                )}

                {/* FIXORA Support Contact Details */}
                <div className="pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                  <p className="font-semibold text-[#0A1628]">FIXORA Support Desk</p>
                  <p className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                    <span>Sahiwal, Punjab, Pakistan</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                    <a
                      href="tel:0303-2208208"
                      className="font-mono hover:text-[#0D9488] transition-colors"
                    >
                      0303-2208208
                    </a>
                  </p>
                  <p className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                    <a
                      href="mailto:saadamir818@gmail.com"
                      className="hover:text-[#0D9488] transition-colors"
                    >
                      saadamir818@gmail.com
                    </a>
                  </p>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
