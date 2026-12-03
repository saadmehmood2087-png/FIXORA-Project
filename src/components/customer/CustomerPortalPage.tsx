import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Eye,
  Home,
  Info,
  LayoutDashboard,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Route,
  Search,
  Sparkles,
  Star,
  User,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  canCancelBooking,
  canRescheduleBooking,
  formatBookingServicesSummary,
  formatReadableDate,
  getBookingServices,
  IS_FIREBASE_BOOKING_CONFIGURED,
  isInProgressStatus,
  isUpcomingStatus,
} from '../../services/bookingStore';
import { formatPaymentMethodLabel } from '../../services/paymentService';
import { AuthModalMode, BookingRecord, CustomerProfile, ReviewRecord } from '../../types';
import { ServiceVisual } from '../common/ServiceVisual';
import { MyReviewsSection } from '../reviews/MyReviewsSection';
import { ReviewFormValues } from '../reviews/ReviewForm';
import { BookingDetailInitialTab, BookingDetailModal } from './BookingDetailModal';
import { BookingStatusBadge, PaymentStatusBadge } from './BookingStatusBadge';
import { CustomerProfileSection } from './CustomerProfileSection';

export type CustomerPortalTab = 'dashboard' | 'bookings' | 'reviews' | 'profile';
type BookingFilterTab = 'all' | 'upcoming' | 'in-progress' | 'completed' | 'cancelled';

interface CustomerPortalPageProps {
  activeTab: CustomerPortalTab;
  onChangeTab: (tab: CustomerPortalTab) => void;
  profile: CustomerProfile;
  bookings: BookingRecord[];
  customerReviews: ReviewRecord[];
  onSaveProfile: (
    updated: CustomerProfile
  ) => Promise<{ error?: string } | void> | { error?: string } | void;
  onCancelBooking: (
    bookingId: string,
    reason: string
  ) => Promise<{ error?: string }> | { error?: string };
  onRescheduleBooking: (
    bookingId: string,
    newDate: string,
    newSlot: string,
    note?: string
  ) => Promise<{ error?: string }> | { error?: string };
  onSubmitReview: (
    bookingId: string,
    values: ReviewFormValues
  ) => { error?: string };
  onUpdateReview: (
    reviewId: string,
    values: ReviewFormValues
  ) => { error?: string };
  onDeleteReview: (reviewId: string) => { error?: string };
  onBookService: () => void;
  onTrackBooking?: (bookingId?: string) => void;
  onOpenAiAssistant: () => void;
  onReturnHome: () => void;
  onOpenAuth: (mode: AuthModalMode) => void;
  initialSelectedBookingId?: string | null;
  onConsumeSelectedBooking?: () => void;
  safepayReturnNotice?: {
    bookingId: string;
    outcome: 'success' | 'cancel' | 'failed';
    tracker?: string;
  } | null;
  safepayActionLoadingId?: string | null;
  onDismissSafepayNotice?: () => void;
  onRefreshSafepayStatus?: (bookingId: string) => void;
  onRetrySafepayPayment?: (bookingId: string) => void;
  onSwitchToCashPayment?: (bookingId: string) => void;
}

export const CustomerPortalPage: React.FC<CustomerPortalPageProps> = ({
  activeTab,
  onChangeTab,
  profile,
  bookings,
  customerReviews,
  onSaveProfile,
  onCancelBooking,
  onRescheduleBooking,
  onSubmitReview,
  onUpdateReview,
  onDeleteReview,
  onBookService,
  onTrackBooking,
  onOpenAiAssistant,
  onReturnHome,
  onOpenAuth,
  initialSelectedBookingId = null,
  onConsumeSelectedBooking,
  safepayReturnNotice = null,
  safepayActionLoadingId = null,
  onDismissSafepayNotice,
  onRefreshSafepayStatus,
  onRetrySafepayPayment,
  onSwitchToCashPayment,
}) => {
  const [isLoadingView, setIsLoadingView] = useState(true);
  const [statusFilter, setStatusFilter] = useState<BookingFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [modalInitialTab, setModalInitialTab] = useState<BookingDetailInitialTab>('details');

  // Deep-link directly to the relevant booking when opened from a notification
  useEffect(() => {
    if (!initialSelectedBookingId) return;
    setStatusFilter('all');
    setSearchQuery('');
    setSelectedBookingId(initialSelectedBookingId);
    setModalInitialTab('details');
    onConsumeSelectedBooking?.();
  }, [initialSelectedBookingId, onConsumeSelectedBooking]);

  // Brief clean skeleton hydration state when opening the portal
  useEffect(() => {
    setIsLoadingView(true);
    const timer = window.setTimeout(() => setIsLoadingView(false), 180);
    return () => window.clearTimeout(timer);
  }, [activeTab]);

  // Filter strictly to the active customer account's bookings
  const customerBookings = useMemo(
    () => bookings.filter((b) => b.customerId === profile.id),
    [bookings, profile.id]
  );

  // Real computed statistics (zero fake hardcoded numbers)
  const stats = useMemo(() => {
    const total = customerBookings.length;
    const upcoming = customerBookings.filter((b) => isUpcomingStatus(b.status)).length;
    const inProgress = customerBookings.filter((b) => isInProgressStatus(b.status)).length;
    const completed = customerBookings.filter((b) => b.status === 'Completed').length;
    const cancelled = customerBookings.filter(
      (b) => b.status === 'Cancelled' || b.status === 'Rejected'
    ).length;
    return { total, upcoming, inProgress, completed, cancelled };
  }, [customerBookings]);

  const recentBookings = useMemo(() => customerBookings.slice(0, 4), [customerBookings]);

  const filteredBookings = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return customerBookings.filter((booking) => {
      if (statusFilter === 'upcoming' && !isUpcomingStatus(booking.status)) return false;
      if (statusFilter === 'in-progress' && !isInProgressStatus(booking.status)) return false;
      if (statusFilter === 'completed' && booking.status !== 'Completed') return false;
      if (
        statusFilter === 'cancelled' &&
        booking.status !== 'Cancelled' &&
        booking.status !== 'Rejected'
      ) {
        return false;
      }

      if (!query) return true;
      const bookingServices = getBookingServices(booking);
      const searchable = [
        booking.id,
        booking.serviceTitle,
        booking.categoryName,
        bookingServices.map((s) => `${s.serviceTitle} ${s.categoryName}`).join(' '),
        booking.assignedTechnicianName ?? '',
        booking.city,
        booking.serviceAddress,
        booking.status,
      ]
        .join(' ')
        .toLowerCase();
      return searchable.includes(query);
    });
  }, [customerBookings, statusFilter, searchQuery]);

  const activeBookingForModal = useMemo(
    () => customerBookings.find((b) => b.id === selectedBookingId) ?? null,
    [customerBookings, selectedBookingId]
  );

  const safepayReturnBooking = useMemo(
    () =>
      safepayReturnNotice
        ? customerBookings.find((b) => b.id === safepayReturnNotice.bookingId) ?? null
        : null,
    [customerBookings, safepayReturnNotice]
  );

  const openBookingModal = (
    bookingId: string,
    tab: BookingDetailInitialTab = 'details'
  ) => {
    setSelectedBookingId(bookingId);
    setModalInitialTab(tab);
  };

  const breadcrumbLabel =
    activeTab === 'dashboard'
      ? 'Customer Dashboard'
      : activeTab === 'bookings'
      ? 'My Bookings'
      : activeTab === 'reviews'
      ? 'My Reviews'
      : 'Profile & Address';

  const filterTabs: Array<{ id: BookingFilterTab; label: string; count: number }> = [
    { id: 'all', label: 'All Bookings', count: stats.total },
    { id: 'upcoming', label: 'Upcoming', count: stats.upcoming },
    { id: 'in-progress', label: 'In Progress', count: stats.inProgress },
    { id: 'completed', label: 'Completed', count: stats.completed },
    { id: 'cancelled', label: 'Cancelled', count: stats.cancelled },
  ];

  const renderEmptyBookingsCard = () => (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-10 sm:p-12 text-center space-y-4">
      <div className="w-14 h-14 rounded-2xl bg-[#0A1628]/5 border border-slate-200 text-[#0D9488] flex items-center justify-center mx-auto">
        <ClipboardList className="w-7 h-7" />
      </div>
      <div className="space-y-1.5">
        <h3 className="text-lg font-bold text-[#0A1628]">No Service Bookings Yet</h3>
        <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          Schedule your first trusted electrician, plumber, AC specialist, or home care visit
          in Sahiwal or across Pakistan with transparent PKR estimates.
        </p>
      </div>
      <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onBookService}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Book Your First Service</span>
        </button>
        <button
          type="button"
          onClick={onOpenAiAssistant}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-[#0A1628] transition-colors cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-[#0D9488]" />
          <span>Try AI Repair Assistant</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="bg-[#F7F9FC] min-h-screen pb-16">
      {/* Contextual Top Breadcrumb Header */}
      <div className="bg-white border-b border-slate-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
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
            <span className="font-semibold text-[#0A1628]">{breadcrumbLabel}</span>
          </div>

          <button
            type="button"
            onClick={onBookService}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Book a Service</span>
          </button>
        </div>
      </div>

      {/* Main Workspace Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8">
        {/* Clearly Labeled Demo / Guest Persistence Banner */}
        {(!IS_FIREBASE_BOOKING_CONFIGURED || profile.authMode !== 'firebase-auth') && (
          <div
            role="status"
            className="mb-6 rounded-xl bg-amber-50/90 border border-amber-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950"
          >
            <div className="flex items-start gap-2.5">
              <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong className="font-semibold">
                  {IS_FIREBASE_BOOKING_CONFIGURED ? 'Guest Browser Mode:' : 'Temporary Demo Mode:'}
                </strong>{' '}
                {IS_FIREBASE_BOOKING_CONFIGURED
                  ? 'Sign in to sync your profile and bookings with Firebase Firestore. Guest changes are stored temporarily in this browser only.'
                  : 'Firebase Auth and Firestore are not configured yet. Your dashboard, profile, and bookings are stored temporarily in this browser session.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="font-semibold text-amber-900 hover:text-[#0A1628] whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
            >
              {IS_FIREBASE_BOOKING_CONFIGURED ? 'Sign In →' : 'Auth Preview →'}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Workspace Sidebar (256px equivalent on desktop) */}
          <aside className="lg:col-span-3 space-y-5">
            {/* Customer Identity Summary */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[#0A1628] text-teal-300 font-bold text-sm flex items-center justify-center shrink-0">
                  {profile.name
                    .split(' ')
                    .filter(Boolean)
                    .map((w) => w[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase() || 'FC'}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0A1628] truncate">{profile.name}</p>
                  <p className="text-xs text-slate-500 truncate">{profile.city}</p>
                </div>
              </div>

              {/* Navigation Links */}
              <nav
                aria-label="Customer portal navigation"
                className="mt-5 pt-4 border-t border-slate-100 flex lg:flex-col gap-1.5 overflow-x-auto"
              >
                <button
                  type="button"
                  onClick={() => onChangeTab('dashboard')}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'dashboard'
                      ? 'bg-[#0A1628] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <LayoutDashboard
                      className={`w-4 h-4 ${
                        activeTab === 'dashboard' ? 'text-teal-300' : 'text-slate-500'
                      }`}
                    />
                    <span>Dashboard</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeTab('bookings')}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'bookings'
                      ? 'bg-[#0A1628] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <ClipboardList
                      className={`w-4 h-4 ${
                        activeTab === 'bookings' ? 'text-teal-300' : 'text-slate-500'
                      }`}
                    />
                    <span>My Bookings</span>
                  </span>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      activeTab === 'bookings' ? 'text-cyan-300' : 'text-slate-500'
                    }`}
                  >
                    {stats.total}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeTab('reviews')}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'reviews'
                      ? 'bg-[#0A1628] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Star
                      className={`w-4 h-4 ${
                        activeTab === 'reviews' ? 'text-teal-300' : 'text-slate-500'
                      }`}
                    />
                    <span>My Reviews</span>
                  </span>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      activeTab === 'reviews' ? 'text-cyan-300' : 'text-slate-500'
                    }`}
                  >
                    {customerReviews.length}
                  </span>
                </button>

                {onTrackBooking && (
                  <button
                    type="button"
                    onClick={() => onTrackBooking()}
                    className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Route className="w-4 h-4 text-slate-500" />
                      <span>Track Booking</span>
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onChangeTab('profile')}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'profile'
                      ? 'bg-[#0A1628] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <User
                      className={`w-4 h-4 ${
                        activeTab === 'profile' ? 'text-teal-300' : 'text-slate-500'
                      }`}
                    />
                    <span>Profile</span>
                  </span>
                </button>
              </nav>
            </div>

            {/* FIXORA Customer Support Card (Desktop sidebar) */}
            <div className="hidden lg:block bg-white rounded-2xl border border-slate-200/90 p-5 space-y-2.5 text-xs text-slate-600">
              <p className="font-bold text-[#0A1628]">FIXORA Support Desk</p>
              <p className="leading-relaxed text-slate-500">
                Need help modifying an active booking or assigning a technician?
              </p>
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                  <span>Sahiwal, Punjab, Pakistan</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                  <a
                    href="tel:0303-2208208"
                    className="font-mono text-[#0A1628] hover:text-[#0D9488] transition-colors"
                  >
                    0303-2208208
                  </a>
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                  <a
                    href="mailto:saadamir818@gmail.com"
                    className="text-[#0A1628] hover:text-[#0D9488] transition-colors truncate"
                  >
                    saadamir818@gmail.com
                  </a>
                </p>
              </div>
            </div>
          </aside>

          {/* Main Content Viewport */}
          <section className="lg:col-span-9 space-y-6">
            {isLoadingView ? (
              <div className="space-y-4" aria-busy="true" aria-label="Loading customer portal">
                <div className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse" />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((item) => (
                    <div
                      key={item}
                      className="h-24 rounded-2xl bg-white border border-slate-200 animate-pulse"
                    />
                  ))}
                </div>
                <div className="h-52 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              </div>
            ) : (
              <>
                {/* Safepay Return Verification Banner */}
                {safepayReturnNotice && (
                  <div
                    role="status"
                    className={`rounded-2xl border p-5 space-y-3 ${
                      safepayReturnBooking?.paymentStatus === 'paid'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : safepayReturnNotice.outcome === 'failed' ||
                          safepayReturnBooking?.paymentStatus === 'failed'
                        ? 'bg-red-50 border-red-200 text-red-950'
                        : safepayReturnNotice.outcome === 'cancel' ||
                          safepayReturnBooking?.paymentStatus === 'cancelled'
                        ? 'bg-slate-100 border-slate-300 text-[#0A1628]'
                        : 'bg-amber-50 border-amber-200 text-amber-950'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        {safepayReturnBooking?.paymentStatus === 'paid' ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        ) : safepayReturnNotice.outcome === 'failed' ||
                          safepayReturnBooking?.paymentStatus === 'failed' ? (
                          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                        ) : safepayReturnNotice.outcome === 'cancel' ||
                          safepayReturnBooking?.paymentStatus === 'cancelled' ? (
                          <XCircle className="w-5 h-5 text-slate-600 shrink-0 mt-0.5" />
                        ) : (
                          <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                        )}

                        <div className="space-y-1 text-xs sm:text-sm">
                          <p className="font-bold">
                            {safepayReturnBooking?.paymentStatus === 'paid'
                              ? `Payment Confirmed for Booking ${safepayReturnNotice.bookingId}`
                              : safepayReturnNotice.outcome === 'failed' ||
                                safepayReturnBooking?.paymentStatus === 'failed'
                              ? `Safepay Payment Failed for Booking ${safepayReturnNotice.bookingId}`
                              : safepayReturnNotice.outcome === 'cancel' ||
                                safepayReturnBooking?.paymentStatus === 'cancelled'
                              ? `Safepay Checkout Cancelled for Booking ${safepayReturnNotice.bookingId}`
                              : `Awaiting Safepay Webhook Confirmation (${safepayReturnNotice.bookingId})`}
                          </p>
                          <p className="text-xs leading-relaxed opacity-90">
                            {safepayReturnBooking?.paymentStatus === 'paid'
                              ? 'Your payment has been verified via Safepay webhook confirmation and recorded on your booking.'
                              : safepayReturnNotice.outcome === 'failed' ||
                                safepayReturnBooking?.paymentStatus === 'failed'
                              ? safepayReturnBooking?.paymentFailureReason ||
                                'The payment could not be completed. Your booking has NOT been marked as Paid. You can retry Safepay checkout or switch to Cash After Service.'
                              : safepayReturnNotice.outcome === 'cancel' ||
                                safepayReturnBooking?.paymentStatus === 'cancelled'
                              ? 'You returned from Safepay before completing payment. Your booking remains saved and unpaid until verified payment or switching to Cash After Service.'
                              : 'Redirecting from Safepay alone never marks a booking as Paid. We are verifying your transaction status directly with Safepay webhook records.'}
                          </p>
                          {(safepayReturnBooking?.safepayTracker || safepayReturnNotice.tracker) && (
                            <p className="font-mono text-[11px] opacity-80">
                              Tracker:{' '}
                              {safepayReturnBooking?.safepayTracker || safepayReturnNotice.tracker}
                              {safepayReturnBooking?.safepayReference
                                ? ` · Ref: ${safepayReturnBooking.safepayReference}`
                                : ''}
                            </p>
                          )}
                        </div>
                      </div>

                      {onDismissSafepayNotice && (
                        <button
                          type="button"
                          onClick={onDismissSafepayNotice}
                          aria-label="Dismiss payment notice"
                          className="p-1.5 rounded-lg hover:bg-black/5 self-end sm:self-start cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {safepayReturnBooking?.paymentStatus !== 'paid' && onRefreshSafepayStatus && (
                        <button
                          type="button"
                          disabled={safepayActionLoadingId === safepayReturnNotice.bookingId}
                          onClick={() => onRefreshSafepayStatus(safepayReturnNotice.bookingId)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-[#0A1628] transition-colors cursor-pointer"
                        >
                          {safepayActionLoadingId === safepayReturnNotice.bookingId ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5 text-[#0D9488]" />
                          )}
                          <span>Verify Payment Status</span>
                        </button>
                      )}

                      {safepayReturnBooking?.paymentStatus !== 'paid' &&
                        safepayReturnBooking?.paymentMethod === 'online-payment' &&
                        onRetrySafepayPayment && (
                          <button
                            type="button"
                            disabled={safepayActionLoadingId === safepayReturnNotice.bookingId}
                            onClick={() => onRetrySafepayPayment(safepayReturnNotice.bookingId)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A1628] hover:bg-[#0D9488] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>Retry Safepay Checkout</span>
                          </button>
                        )}

                      {safepayReturnBooking?.paymentStatus !== 'paid' &&
                        safepayReturnBooking?.paymentMethod === 'online-payment' &&
                        onSwitchToCashPayment && (
                          <button
                            type="button"
                            disabled={safepayActionLoadingId === safepayReturnNotice.bookingId}
                            onClick={() => onSwitchToCashPayment(safepayReturnNotice.bookingId)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-[#0A1628] transition-colors cursor-pointer"
                          >
                            <Banknote className="w-3.5 h-3.5 text-[#0D9488]" />
                            <span>Switch to Cash After Service</span>
                          </button>
                        )}
                    </div>
                  </div>
                )}

                {/* =========================================================
                    TAB 1: CUSTOMER DASHBOARD OVERVIEW
                   ========================================================= */}
                {activeTab === 'dashboard' && (
                  <div className="space-y-6">
                    {/* Welcome Banner */}
                    <div className="bg-[#0A1628] rounded-2xl p-6 sm:p-7 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                      <div>
                        <p className="text-xs font-semibold text-teal-300">
                          Customer Portal · {profile.city}
                        </p>
                        <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">
                          Welcome back, {profile.name}
                        </h1>
                        <p className="mt-1.5 text-sm text-slate-300 max-w-xl leading-relaxed">
                          Track your scheduled home repair visits, manage appointment times,
                          and keep your service address ready in one place.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={onBookService}
                          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0D9488] hover:bg-[#14B8A6] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Book a Service</span>
                        </button>
                      </div>
                    </div>

                    {/* Real KPI Stat Cards (Derived exclusively from real customer bookings) */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter('all');
                          onChangeTab('bookings');
                        }}
                        className="bg-white rounded-2xl border border-slate-200/90 p-5 text-left hover:border-[#0D9488] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-slate-500">
                          <span className="text-xs font-medium">Total Bookings</span>
                          <ClipboardList className="w-4 h-4 text-[#0A1628]" />
                        </div>
                        <p className="mt-3 font-mono text-3xl font-bold text-[#0A1628] tabular-nums">
                          {stats.total}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">All recorded requests</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter('upcoming');
                          onChangeTab('bookings');
                        }}
                        className="bg-white rounded-2xl border border-slate-200/90 p-5 text-left hover:border-[#0D9488] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-slate-500">
                          <span className="text-xs font-medium">Upcoming</span>
                          <Clock className="w-4 h-4 text-amber-600" />
                        </div>
                        <p className="mt-3 font-mono text-3xl font-bold text-[#0A1628] tabular-nums">
                          {stats.upcoming}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Pending, confirmed &amp; assigned
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter('completed');
                          onChangeTab('bookings');
                        }}
                        className="bg-white rounded-2xl border border-slate-200/90 p-5 text-left hover:border-[#0D9488] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-slate-500">
                          <span className="text-xs font-medium">Completed</span>
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        </div>
                        <p className="mt-3 font-mono text-3xl font-bold text-[#0A1628] tabular-nums">
                          {stats.completed}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">Finished service visits</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter('cancelled');
                          onChangeTab('bookings');
                        }}
                        className="bg-white rounded-2xl border border-slate-200/90 p-5 text-left hover:border-[#0D9488] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-slate-500">
                          <span className="text-xs font-medium">Cancelled</span>
                          <XCircle className="w-4 h-4 text-red-600" />
                        </div>
                        <p className="mt-3 font-mono text-3xl font-bold text-[#0A1628] tabular-nums">
                          {stats.cancelled}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">Cancelled appointments</p>
                      </button>
                    </div>

                    {/* Recent Bookings Section */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <h2 className="text-lg font-bold text-[#0A1628]">Recent Bookings</h2>
                          <p className="text-xs text-slate-500">
                            Your latest home service requests and current statuses
                          </p>
                        </div>
                        {customerBookings.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setStatusFilter('all');
                              onChangeTab('bookings');
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#0A1628] transition-colors cursor-pointer"
                          >
                            <span>View All Bookings</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {recentBookings.length === 0 ? (
                        renderEmptyBookingsCard()
                      ) : (
                        <div className="bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100 overflow-hidden">
                          {recentBookings.map((booking) => (
                            <div
                              key={booking.id}
                              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                            >
                              <div className="flex items-center gap-4 min-w-0">
                                <div className="w-16 h-14 rounded-xl overflow-hidden border border-slate-200 shrink-0">
                                  <ServiceVisual
                                    categoryId={booking.categoryId}
                                    title={booking.serviceTitle}
                                    imageUrl={booking.serviceImageUrl}
                                    className="w-full h-full"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                    <span className="font-mono font-semibold text-[#0A1628]">
                                      {booking.id}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#0D9488] font-medium">
                                      {booking.categoryName}
                                    </span>
                                  </div>
                                  <h3 className="text-sm font-bold text-[#0A1628] truncate mt-0.5">
                                    {formatBookingServicesSummary(booking)}
                                  </h3>
                                  {getBookingServices(booking).length > 1 && (
                                    <p className="text-[11px] text-slate-600 truncate mt-0.5">
                                      {getBookingServices(booking)
                                        .map((s) => `${s.serviceTitle} (PKR ${s.pricePkr.toLocaleString()})`)
                                        .join(' · ')}
                                    </p>
                                  )}
                                  <p className="text-xs text-slate-500 mt-0.5">
                                    {formatReadableDate(booking.bookingDate)} · {booking.timeSlot}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-3 shrink-0">
                                <div className="sm:text-right">
                                  <p className="font-mono text-sm font-bold text-[#0A1628] tabular-nums">
                                    PKR {booking.estimatedPricePkr.toLocaleString()}
                                  </p>
                                  <div className="mt-1 flex flex-wrap items-center justify-end gap-1.5">
                                    <PaymentStatusBadge
                                      paymentMethod={booking.paymentMethod}
                                      paymentStatus={booking.paymentStatus}
                                    />
                                    <BookingStatusBadge status={booking.status} />
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => openBookingModal(booking.id, 'details')}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:border-[#0D9488] hover:text-[#0D9488] text-xs font-semibold text-[#0A1628] transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View Details</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* =========================================================
                    TAB 2: MY BOOKINGS (DEDICATED FILTERABLE PAGE)
                   ========================================================= */}
                {activeTab === 'bookings' && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="text-2xl font-extrabold tracking-tight text-[#0A1628]">
                        My Bookings
                      </h1>
                      <p className="mt-1 text-sm text-slate-600">
                        View booking status, reschedule upcoming visits, or manage cancellations.
                      </p>
                    </div>

                    {/* Search & Status Filter Toolbar */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3.5">
                      {/* Live Search Input */}
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search by Booking ID, service, technician, or location..."
                          aria-label="Search my bookings"
                          className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-200 bg-[#F7F9FC] focus:bg-white text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488] transition-colors"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="Clear booking search"
                            className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Segmented Status Filters */}
                      <div
                        role="tablist"
                        aria-label="Filter bookings by status"
                        className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
                      >
                        {filterTabs.map((tab) => {
                          const active = statusFilter === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => setStatusFilter(tab.id)}
                              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                active
                                  ? 'bg-[#0A1628] text-white'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                              }`}
                            >
                              <span>{tab.label}</span>
                              <span
                                className={`font-mono text-[11px] tabular-nums ${
                                  active ? 'text-cyan-300' : 'text-slate-500'
                                }`}
                              >
                                {tab.count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Bookings List / Empty States */}
                    {customerBookings.length === 0 ? (
                      renderEmptyBookingsCard()
                    ) : filteredBookings.length === 0 ? (
                      <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center space-y-3">
                        <p className="text-base font-bold text-[#0A1628]">
                          No matching bookings found
                        </p>
                        <p className="text-xs text-slate-600 max-w-sm mx-auto">
                          Try adjusting your search keywords or switching to another status tab.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setStatusFilter('all');
                            setSearchQuery('');
                          }}
                          className="mt-1 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0A1628] transition-colors cursor-pointer"
                        >
                          Reset Filters
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {filteredBookings.map((booking) => {
                          const allowResched = canRescheduleBooking(booking.status);
                          const allowCancel = canCancelBooking(booking.status);

                          return (
                            <article
                              key={booking.id}
                              className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden hover:border-slate-300 transition-colors"
                            >
                              <div className="grid grid-cols-1 md:grid-cols-12">
                                {/* Service Image */}
                                <div className="md:col-span-3">
                                  <ServiceVisual
                                    categoryId={booking.categoryId}
                                    title={booking.serviceTitle}
                                    imageUrl={booking.serviceImageUrl}
                                    className="aspect-[16/10] md:aspect-auto md:h-full w-full min-h-[165px]"
                                  />
                                </div>

                                {/* Booking Card Body */}
                                <div className="md:col-span-9 p-5 flex flex-col justify-between gap-4">
                                  {/* Top Row: ID + Service Name + Status Badge */}
                                  <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                        <span className="font-mono font-semibold text-[#0A1628]">
                                          {booking.id}
                                        </span>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-semibold text-[#0D9488]">
                                          {booking.categoryName}
                                        </span>
                                        {booking.rescheduleRequest &&
                                          booking.status !== 'Cancelled' && (
                                            <>
                                              <span aria-hidden="true">·</span>
                                              <span className="text-teal-700 font-medium">
                                                Reschedule Requested
                                              </span>
                                            </>
                                          )}
                                      </div>
                                      <h2 className="mt-1 text-base sm:text-lg font-bold text-[#0A1628]">
                                        {formatBookingServicesSummary(booking)}
                                      </h2>
                                      {getBookingServices(booking).length > 1 && (
                                        <div className="mt-2 flex flex-wrap gap-1.5">
                                          {getBookingServices(booking).map((srv, idx) => (
                                            <span
                                              key={`${srv.serviceId}-${idx}`}
                                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F7F9FC] border border-slate-200 text-[11px] text-[#0A1628]"
                                            >
                                              <span className="font-medium">{srv.serviceTitle}</span>
                                              <span className="font-mono text-[#0D9488] font-semibold">
                                                PKR {srv.pricePkr.toLocaleString()}
                                              </span>
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </div>

                                    <BookingStatusBadge status={booking.status} />
                                  </div>

                                  {/* Middle Structured Metadata Grid */}
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
                                    <div>
                                      <span className="block text-[11px] text-slate-500">
                                        Date &amp; Time
                                      </span>
                                      <p className="mt-0.5 font-semibold text-[#0A1628] inline-flex items-center gap-1">
                                        <Calendar className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                                        <span>{formatReadableDate(booking.bookingDate)}</span>
                                      </p>
                                      <p className="text-slate-600 mt-0.5">{booking.timeSlot}</p>
                                    </div>

                                    <div>
                                      <span className="block text-[11px] text-slate-500">
                                        Technician
                                      </span>
                                      <p className="mt-0.5 font-semibold text-[#0A1628] inline-flex items-center gap-1">
                                        <UserCheck className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                                        <span className="truncate">
                                          {booking.assignedTechnicianName ?? 'Pending Assignment'}
                                        </span>
                                      </p>
                                      <p className="text-slate-500 mt-0.5 truncate">
                                        {booking.assignedTechnicianSpecialization ??
                                          'Auto-assigned specialist'}
                                      </p>
                                    </div>

                                    <div>
                                      <span className="block text-[11px] text-slate-500">
                                        Location
                                      </span>
                                      <p className="mt-0.5 font-semibold text-[#0A1628] truncate">
                                        {booking.serviceAddress}
                                      </p>
                                      <p className="text-slate-600 mt-0.5 truncate">
                                        {booking.city}
                                      </p>
                                    </div>

                                    <div>
                                      <span className="block text-[11px] text-slate-500">
                                        Estimate &amp; Payment
                                      </span>
                                      <p className="mt-0.5 font-mono font-bold text-sm text-[#0A1628] tabular-nums">
                                        PKR {booking.estimatedPricePkr.toLocaleString()}
                                      </p>
                                      <p className="text-slate-600 mt-0.5 text-[11px] font-medium">
                                        {formatPaymentMethodLabel(booking)}
                                      </p>
                                      <div className="mt-1">
                                        <PaymentStatusBadge
                                          paymentMethod={booking.paymentMethod}
                                          paymentStatus={booking.paymentStatus}
                                        />
                                      </div>
                                      {booking.safepayTracker && (
                                        <p className="mt-1 font-mono text-[10px] text-slate-500 truncate">
                                          Ref: {booking.safepayReference || booking.safepayTracker}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  {/* Action Footer */}
                                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => openBookingModal(booking.id, 'details')}
                                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A1628] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors cursor-pointer"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>View Details</span>
                                      </button>

                                      {onTrackBooking && (
                                        <button
                                          type="button"
                                          onClick={() => onTrackBooking(booking.id)}
                                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-teal-200 bg-teal-50/70 hover:bg-teal-100/70 text-xs font-semibold text-[#0D9488] transition-colors cursor-pointer"
                                        >
                                          <Route className="w-3.5 h-3.5" />
                                          <span>Track Status</span>
                                        </button>
                                      )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                      {booking.paymentMethod === 'online-payment' &&
                                        booking.paymentStatus !== 'paid' &&
                                        booking.status !== 'Cancelled' &&
                                        booking.status !== 'Rejected' &&
                                        onRetrySafepayPayment && (
                                          <button
                                            type="button"
                                            disabled={safepayActionLoadingId === booking.id}
                                            onClick={() => onRetrySafepayPayment(booking.id)}
                                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                                          >
                                            {safepayActionLoadingId === booking.id ? (
                                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            ) : (
                                              <CreditCard className="w-3.5 h-3.5" />
                                            )}
                                            <span>
                                              {booking.paymentStatus === 'failed' ||
                                              booking.paymentStatus === 'cancelled'
                                                ? 'Retry Safepay'
                                                : 'Pay with Safepay'}
                                            </span>
                                          </button>
                                        )}

                                      {booking.paymentMethod === 'online-payment' &&
                                        booking.paymentStatus !== 'paid' &&
                                        booking.status !== 'Cancelled' &&
                                        booking.status !== 'Rejected' &&
                                        onSwitchToCashPayment && (
                                          <button
                                            type="button"
                                            disabled={safepayActionLoadingId === booking.id}
                                            onClick={() => onSwitchToCashPayment(booking.id)}
                                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:border-[#0D9488] disabled:opacity-60 text-xs font-semibold text-slate-700 hover:text-[#0D9488] transition-colors cursor-pointer"
                                          >
                                            <Banknote className="w-3.5 h-3.5" />
                                            <span>Use Cash</span>
                                          </button>
                                        )}

                                      {allowResched && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openBookingModal(booking.id, 'reschedule')
                                          }
                                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:border-[#0D9488] text-xs font-semibold text-slate-700 hover:text-[#0D9488] transition-colors cursor-pointer"
                                        >
                                          <CalendarClock className="w-3.5 h-3.5" />
                                          <span>Reschedule</span>
                                        </button>
                                      )}

                                      {allowCancel && (
                                        <button
                                          type="button"
                                          onClick={() => openBookingModal(booking.id, 'cancel')}
                                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 hover:bg-red-50 text-xs font-semibold text-red-600 transition-colors cursor-pointer"
                                        >
                                          <XCircle className="w-3.5 h-3.5" />
                                          <span>Cancel</span>
                                        </button>
                                      )}

                                      {booking.status === 'Completed' && (
                                        <button
                                          type="button"
                                          onClick={() => openBookingModal(booking.id, 'review')}
                                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-teal-200 bg-teal-50/70 hover:bg-teal-100/70 text-xs font-semibold text-[#0D9488] transition-colors cursor-pointer"
                                        >
                                          <Star className="w-3.5 h-3.5" />
                                          <span>
                                            {booking.reviewSubmitted
                                              ? 'View Review'
                                              : 'Leave Review'}
                                          </span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* =========================================================
                    TAB 3: MY REVIEWS
                   ========================================================= */}
                {activeTab === 'reviews' && (
                  <MyReviewsSection
                    customerId={profile.id}
                    customerBookings={customerBookings}
                    customerReviews={customerReviews}
                    onCreateReview={onSubmitReview}
                    onUpdateReview={onUpdateReview}
                    onDeleteReview={onDeleteReview}
                  />
                )}

                {/* =========================================================
                    TAB 4: CUSTOMER PROFILE & ADDRESS
                   ========================================================= */}
                {activeTab === 'profile' && (
                  <CustomerProfileSection
                    profile={profile}
                    onSaveProfile={onSaveProfile}
                    onOpenAuth={onOpenAuth}
                  />
                )}
              </>
            )}
          </section>
        </div>
      </div>

      {/* Booking Details / Reschedule / Cancel / Review Modal */}
      <BookingDetailModal
        booking={activeBookingForModal}
        initialTab={modalInitialTab}
        onClose={() => setSelectedBookingId(null)}
        onCancelBooking={onCancelBooking}
        onRescheduleBooking={onRescheduleBooking}
        onSubmitReview={onSubmitReview}
        onOpenMyReviews={() => onChangeTab('reviews')}
        safepayActionLoading={
          activeBookingForModal ? safepayActionLoadingId === activeBookingForModal.id : false
        }
        onRefreshSafepayStatus={onRefreshSafepayStatus}
        onRetrySafepayPayment={onRetrySafepayPayment}
        onSwitchToCashPayment={onSwitchToCashPayment}
      />
    </div>
  );
};
