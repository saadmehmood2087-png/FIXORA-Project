import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Ban,
  BarChart3,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  EyeOff,
  Flag,
  Home,
  Info,
  LayoutDashboard,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  UserCheck,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { SUPPORTED_CITIES } from '../../data/sampleData';
import {
  AdminCustomerSummary,
  deriveAdminCustomerDirectory,
} from '../../services/adminStore';
import {
  formatBookingServicesSummary,
  formatReadableDate,
  formatTimestamp,
  getBookingCategoryIds,
  getBookingServices,
  IS_FIREBASE_BOOKING_CONFIGURED,
} from '../../services/bookingStore';
import { calculateTechnicianProfileCompletion } from '../../services/firestoreService';
import { formatPaymentMethodLabel } from '../../services/paymentService';
import {
  getTechnicianInitials,
  SUGGESTED_SKILLS_BY_CATEGORY,
} from '../../services/technicianStore';
import {
  AdminReviewRecord,
  AdminReviewStatus,
  BookingRecord,
  BookingStatus,
  CategoryId,
  CustomerProfile,
  ServiceCategory,
  ServiceItem,
  TechnicianAccount,
  TechnicianApprovalStatus,
} from '../../types';
import { ServiceVisual, TechnicianAvatar } from '../common/ServiceVisual';
import { BookingStatusBadge, PaymentStatusBadge } from '../customer/BookingStatusBadge';
import {
  TechnicianApprovalBadge,
  TechnicianAvailabilityBadge,
} from '../technician/TechnicianStatusBadge';
import { AdminServicesManager } from './AdminServicesManager';

export type AdminSectionTab =
  | 'overview'
  | 'bookings'
  | 'technicians'
  | 'customers'
  | 'services'
  | 'reviews'
  | 'reports';

interface AdminDashboardPageProps {
  allBookings: BookingRecord[];
  customerProfile: CustomerProfile;
  technicians: TechnicianAccount[];
  categories: ServiceCategory[];
  services: ServiceItem[];
  reviews: AdminReviewRecord[];
  onUpdateBookingStatus: (
    bookingId: string,
    status: BookingStatus,
    note?: string
  ) => Promise<{ error?: string }> | { error?: string };
  onAssignTechnician: (
    bookingId: string,
    technician: TechnicianAccount
  ) => Promise<{ error?: string }> | { error?: string };
  onUpdateTechnicianApproval: (
    technicianId: string,
    status: TechnicianApprovalStatus,
    note?: string
  ) => Promise<{ error?: string }> | { error?: string };
  onSyncTechnicianByEmail?: (email: string) => Promise<{ error?: string }>;
  onSaveCategories: (updated: ServiceCategory[]) => void;
  onSaveServices: (updated: ServiceItem[]) => void;
  onModerateReview: (reviewId: string, status: AdminReviewStatus) => void;
  onDeleteReview: (reviewId: string) => void;
  onTrackBooking: (bookingId: string) => void;
  onReturnHome: () => void;
  initialSelectedBookingId?: string | null;
  onConsumeSelectedBooking?: () => void;
}

function doesTechnicianMatchSingleCategory(
  tech: TechnicianAccount,
  categoryId: CategoryId,
  fallbackCategoryName: string,
  categories: ServiceCategory[]
): boolean {
  if (tech.categoryIds.includes(categoryId)) {
    return true;
  }

  const category = categories.find((c) => c.id === categoryId);
  const categoryNameLower = (category?.name || fallbackCategoryName || '').toLowerCase();
  const categoryIdWords = categoryId.replace(/-/g, ' ').toLowerCase();
  const primaryAndSpec = `${tech.primarySkill || ''} ${tech.specialization || ''}`.toLowerCase();

  if (
    categoryNameLower &&
    (primaryAndSpec.includes(categoryNameLower) || primaryAndSpec.includes(categoryIdWords))
  ) {
    return true;
  }

  const categorySkillKeywords = (
    SUGGESTED_SKILLS_BY_CATEGORY[categoryId] || []
  ).map((s) => s.toLowerCase());

  const techSkillsLower = tech.skills.map((s) => s.toLowerCase());
  return techSkillsLower.some(
    (skill) =>
      (categoryNameLower && skill.includes(categoryNameLower)) ||
      skill.includes(categoryIdWords) ||
      categorySkillKeywords.some((suggested) => suggested === skill)
  );
}

function doesTechnicianMatchBookingCategory(
  tech: TechnicianAccount,
  booking: BookingRecord,
  categories: ServiceCategory[]
): boolean {
  const bookingItems = getBookingServices(booking);
  if (bookingItems.length > 0) {
    return bookingItems.some((item) =>
      doesTechnicianMatchSingleCategory(tech, item.categoryId, item.categoryName, categories)
    );
  }
  return doesTechnicianMatchSingleCategory(
    tech,
    booking.categoryId,
    booking.categoryName,
    categories
  );
}

const ADMIN_UPDATABLE_STATUSES: BookingStatus[] = [
  'Pending Confirmation',
  'Confirmed',
  'Assigned',
  'On The Way',
  'In Progress',
  'Completed',
  'Rescheduled',
  'Cancelled',
];

const REVIEW_BADGE_MAP: Record<AdminReviewStatus, string> = {
  Published: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  Flagged: 'bg-rose-50 text-rose-800 border-rose-200',
  Hidden: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  allBookings,
  customerProfile,
  technicians,
  categories,
  services,
  reviews,
  onUpdateBookingStatus,
  onAssignTechnician,
  onUpdateTechnicianApproval,
  onSyncTechnicianByEmail,
  onSaveCategories,
  onSaveServices,
  onModerateReview,
  onDeleteReview,
  onTrackBooking,
  onReturnHome,
  initialSelectedBookingId = null,
  onConsumeSelectedBooking,
}) => {
  const [activeTab, setActiveTab] = useState<AdminSectionTab>('overview');
  const [actionNotice, setActionNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Filters
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState<'all' | BookingStatus>('all');
  const [techSearch, setTechSearch] = useState('');
  const [techSkillFilter, setTechSkillFilter] = useState<string>('all');
  const [techCityFilter, setTechCityFilter] = useState<string>('all');
  const [techStatusFilter, setTechStatusFilter] = useState<'all' | TechnicianApprovalStatus>('all');
  const [syncTechEmail, setSyncTechEmail] = useState('');
  const [syncingTech, setSyncingTech] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [reviewFilter, setReviewFilter] = useState<'all' | 'reported' | AdminReviewStatus>('all');
  const [reviewRatingFilter, setReviewRatingFilter] = useState<'all' | '5' | '4' | '3' | '2' | '1'>('all');
  const [reviewServiceFilter, setReviewServiceFilter] = useState<string>('all');
  const [reviewTechFilter, setReviewTechFilter] = useState<string>('all');
  const [confirmRemoveReview, setConfirmRemoveReview] = useState<AdminReviewRecord | null>(null);

  // Detail & Action Modals
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [cancelModalBooking, setCancelModalBooking] = useState<BookingRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const [selectedTechId, setSelectedTechId] = useState<string | null>(null);
  const [techModerationModal, setTechModerationModal] = useState<{
    tech: TechnicianAccount;
    targetStatus: 'Rejected' | 'Suspended';
  } | null>(null);
  const [techModerationNote, setTechModerationNote] = useState('');

  const [selectedCustomer, setSelectedCustomer] = useState<AdminCustomerSummary | null>(null);

  const notify = (type: 'success' | 'error', text: string) => {
    setActionNotice({ type, text });
    window.setTimeout(() => setActionNotice(null), 4000);
  };

  // Deep-link directly to Bookings tab & relevant booking modal when opened from an admin notification
  useEffect(() => {
    if (!initialSelectedBookingId) return;
    setActiveTab('bookings');
    setBookingSearch('');
    setBookingStatusFilter('all');
    setSelectedBookingId(initialSelectedBookingId);
    onConsumeSelectedBooking?.();
  }, [initialSelectedBookingId, onConsumeSelectedBooking]);

  // Derived Directories & Real Metrics
  const customers = useMemo(
    () => deriveAdminCustomerDirectory(customerProfile, allBookings),
    [customerProfile, allBookings]
  );

  const approvedTechnicians = useMemo(
    () => technicians.filter((t) => t.approvalStatus === 'Approved'),
    [technicians]
  );

  const stats = useMemo(() => {
    const totalBookings = allBookings.length;
    const completedJobs = allBookings.filter((b) => b.status === 'Completed').length;
    const pendingBookings = allBookings.filter(
      (b) => b.status === 'Pending Confirmation' || b.status === 'Rescheduled'
    ).length;
    const activeBookings = allBookings.filter(
      (b) =>
        b.status === 'Confirmed' ||
        b.status === 'Assigned' ||
        b.status === 'On The Way' ||
        b.status === 'In Progress'
    ).length;
    const cancelledOrRejected = allBookings.filter(
      (b) => b.status === 'Cancelled' || b.status === 'Rejected'
    ).length;

    const pendingTechnicians = technicians.filter(
      (t) => t.approvalStatus === 'Pending Approval'
    ).length;
    const completedRevenuePkr = allBookings
      .filter((b) => b.status === 'Completed')
      .reduce((acc, item) => acc + item.estimatedPricePkr, 0);
    const activePipelinePkr = allBookings
      .filter(
        (b) =>
          b.status !== 'Completed' && b.status !== 'Cancelled' && b.status !== 'Rejected'
      )
      .reduce((acc, item) => acc + item.estimatedPricePkr, 0);

    return {
      customerCount: customers.length,
      technicianCount: technicians.length,
      approvedTechCount: approvedTechnicians.length,
      pendingTechnicians,
      totalBookings,
      completedJobs,
      pendingBookings,
      activeBookings,
      cancelledOrRejected,
      completedRevenuePkr,
      activePipelinePkr,
    };
  }, [allBookings, customers.length, technicians, approvedTechnicians.length]);

  const filteredBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return allBookings.filter((b) => {
      if (bookingStatusFilter !== 'all' && b.status !== bookingStatusFilter) return false;
      if (!q) return true;
      const itemText = getBookingServices(b)
        .map((s) => `${s.serviceTitle} ${s.categoryName}`)
        .join(' ');
      return [
        b.id,
        b.serviceTitle,
        b.categoryName,
        itemText,
        b.customerName,
        b.city,
        b.assignedTechnicianName ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [allBookings, bookingSearch, bookingStatusFilter]);

  const techCityOptions = useMemo(() => {
    const citySet = new Set<string>(SUPPORTED_CITIES);
    for (const tech of technicians) {
      if (tech.city && tech.city.trim()) citySet.add(tech.city.trim());
    }
    return Array.from(citySet);
  }, [technicians]);

  const techSkillOptions = useMemo(() => {
    const skillSet = new Set<string>();
    for (const cat of categories) {
      skillSet.add(cat.name);
    }
    for (const tech of technicians) {
      if (tech.primarySkill) skillSet.add(tech.primarySkill);
      for (const skill of tech.skills) {
        if (skill.trim()) skillSet.add(skill.trim());
      }
    }
    return Array.from(skillSet).sort((a, b) => a.localeCompare(b));
  }, [categories, technicians]);

  const filteredTechnicians = useMemo(() => {
    const q = techSearch.trim().toLowerCase();
    const cityFilterLower = techCityFilter.toLowerCase();
    const skillFilterLower = techSkillFilter.toLowerCase();

    return technicians.filter((t) => {
      if (techStatusFilter !== 'all' && t.approvalStatus !== techStatusFilter) {
        return false;
      }
      if (
        techCityFilter !== 'all' &&
        t.city.toLowerCase() !== cityFilterLower &&
        !t.city.toLowerCase().includes(cityFilterLower)
      ) {
        return false;
      }
      if (techSkillFilter !== 'all') {
        const matchedCat = categories.find(
          (cat) => cat.name.toLowerCase() === skillFilterLower
        );
        const matchesSkill =
          (matchedCat && t.categoryIds.includes(matchedCat.id)) ||
          (t.primarySkill || '').toLowerCase() === skillFilterLower ||
          t.specialization.toLowerCase().includes(skillFilterLower) ||
          t.skills.some((s) => s.toLowerCase() === skillFilterLower);
        if (!matchesSkill) return false;
      }
      if (!q) return true;
      return [
        t.fullName,
        t.email,
        t.phone,
        t.city,
        t.workingArea,
        t.primarySkill || '',
        t.specialization,
        t.skills.join(' '),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [technicians, categories, techSearch, techStatusFilter, techCityFilter, techSkillFilter]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return customers.filter((c) => {
      if (!q) return true;
      return [c.name, c.email, c.phone, c.city, c.address].join(' ').toLowerCase().includes(q);
    });
  }, [customers, customerSearch]);

  const reportedReviewCount = useMemo(
    () => reviews.filter((r) => r.reported || r.status === 'Flagged').length,
    [reviews]
  );

  const filteredReviews = useMemo(
    () =>
      reviews.filter((r) => {
        if (reviewFilter === 'reported' && !r.reported && r.status !== 'Flagged') return false;
        if (
          reviewFilter !== 'all' &&
          reviewFilter !== 'reported' &&
          r.status !== reviewFilter
        ) {
          return false;
        }
        if (reviewRatingFilter !== 'all' && Math.round(r.rating) !== Number(reviewRatingFilter)) {
          return false;
        }
        if (reviewServiceFilter !== 'all' && r.serviceId !== reviewServiceFilter) return false;
        if (reviewTechFilter !== 'all' && (r.technicianId ?? 'unassigned') !== reviewTechFilter) {
          return false;
        }
        return true;
      }),
    [reviews, reviewFilter, reviewRatingFilter, reviewServiceFilter, reviewTechFilter]
  );

  // Reports Breakdown
  const reportData = useMemo(() => {
    const categoryTotals = categories
      .map((cat) => {
        const catBookings = allBookings.filter((b) =>
          getBookingCategoryIds(b).includes(cat.id)
        );
        const catServices = services.filter((s) => s.categoryId === cat.id);
        const estimatedPkr = catBookings
          .filter((b) => b.status !== 'Cancelled' && b.status !== 'Rejected')
          .reduce((sum, b) => {
            const matchingItemsSum = getBookingServices(b)
              .filter((item) => item.categoryId === cat.id)
              .reduce((itemAcc, item) => itemAcc + item.pricePkr, 0);
            return sum + (matchingItemsSum > 0 ? matchingItemsSum : b.estimatedPricePkr);
          }, 0);
        return {
          id: cat.id,
          name: cat.name,
          bookingCount: catBookings.length,
          serviceCount: catServices.length,
          estimatedPkr,
        };
      })
      .sort((a, b) => b.bookingCount - a.bookingCount || b.serviceCount - a.serviceCount);

    const cityMap = new Map<string, number>();
    for (const b of allBookings) {
      cityMap.set(b.city, (cityMap.get(b.city) ?? 0) + 1);
    }
    const cityBreakdown = Array.from(cityMap.entries())
      .map(([city, count]) => ({ city, count }))
      .sort((a, b) => b.count - a.count);

    return { categoryTotals, cityBreakdown };
  }, [allBookings, categories, services]);

  const activeBookingModal = useMemo(
    () => allBookings.find((b) => b.id === selectedBookingId) ?? null,
    [allBookings, selectedBookingId]
  );

  const activeTechModal = useMemo(
    () => technicians.find((t) => t.id === selectedTechId) ?? null,
    [technicians, selectedTechId]
  );

  /* ---------------- ACTION HANDLERS ---------------- */
  const handleStatusChange = async (
    bookingId: string,
    nextStatus: BookingStatus,
    note?: string
  ) => {
    const res = await Promise.resolve(onUpdateBookingStatus(bookingId, nextStatus, note));
    if (res.error) {
      notify('error', res.error);
    } else {
      notify('success', `Booking ${bookingId} updated to "${nextStatus}".`);
    }
  };

  const handleAssignTech = async (bookingId: string, techId: string) => {
    if (!techId) return;
    const tech = approvedTechnicians.find((t) => t.id === techId);
    if (!tech) return;
    const res = await Promise.resolve(onAssignTechnician(bookingId, tech));
    if (res.error) {
      notify('error', res.error);
    } else {
      notify('success', `Assigned ${tech.fullName} to booking ${bookingId}.`);
    }
  };

  const handleConfirmCancelBooking = () => {
    if (!cancelModalBooking) return;
    const trimmed = cancelReason.trim();
    if (trimmed.length < 4) {
      notify('error', 'Please enter a short cancellation reason (at least 4 characters).');
      return;
    }
    void handleStatusChange(cancelModalBooking.id, 'Cancelled', trimmed);
    setCancelModalBooking(null);
    setCancelReason('');
  };

  const handleTechApproval = async (
    tech: TechnicianAccount,
    status: TechnicianApprovalStatus,
    note?: string
  ) => {
    const res = await Promise.resolve(onUpdateTechnicianApproval(tech.id, status, note));
    if (res.error) {
      notify('error', res.error);
    } else {
      notify('success', `${tech.fullName} status changed to "${status}".`);
    }
  };

  const handleConfirmTechModeration = () => {
    if (!techModerationModal) return;
    handleTechApproval(
      techModerationModal.tech,
      techModerationModal.targetStatus,
      techModerationNote
    );
    setTechModerationModal(null);
    setTechModerationNote('');
  };

  const handleSyncTechAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSyncTechnicianByEmail) return;
    const trimmed = syncTechEmail.trim();
    if (!trimmed) {
      notify('error', 'Enter a registered technician email address to sync.');
      return;
    }
    setSyncingTech(true);
    try {
      const res = await onSyncTechnicianByEmail(trimmed);
      if (res.error) {
        notify('error', res.error);
      } else {
        setSyncTechEmail('');
        notify('success', `Synchronized technician account (${trimmed}) into directory.`);
      }
    } finally {
      setSyncingTech(false);
    }
  };

  const handleModerateReview = (reviewId: string, status: AdminReviewStatus) => {
    onModerateReview(reviewId, status);
    notify('success', `Review status updated to "${status}".`);
  };

  const handleConfirmDeleteReview = () => {
    if (!confirmRemoveReview) return;
    onDeleteReview(confirmRemoveReview.id);
    setConfirmRemoveReview(null);
    notify('success', 'Inappropriate review removed.');
  };

  const navItems: Array<{
    id: AdminSectionTab;
    label: string;
    Icon: React.FC<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
    { id: 'bookings', label: 'Bookings', Icon: ClipboardList, count: stats.totalBookings },
    {
      id: 'technicians',
      label: 'Technicians',
      Icon: UserCheck,
      count: stats.technicianCount,
    },
    { id: 'customers', label: 'Customers', Icon: Users, count: stats.customerCount },
    { id: 'services', label: 'Services', Icon: Wrench, count: services.length },
    { id: 'reviews', label: 'Reviews', Icon: MessageSquare, count: reviews.length },
    { id: 'reports', label: 'Reports', Icon: BarChart3 },
  ];

  const activeNavLabel = navItems.find((i) => i.id === activeTab)?.label ?? 'Overview';

  return (
    <div className="bg-[#F7F9FC] min-h-screen pb-16">
      {/* Contextual Top Bar */}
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
            <span>Admin Console</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-[#0A1628]">{activeNavLabel}</span>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
            <span className="font-semibold text-[#0A1628]">FIXORA Admin Operations</span>
          </div>
        </div>
      </div>

      {/* Workspace Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8">
        {/* Transparent Demo Mode Notice */}
        {!IS_FIREBASE_BOOKING_CONFIGURED && (
          <div
            role="status"
            className="mb-6 rounded-xl bg-amber-50/90 border border-amber-200 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950"
          >
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="font-semibold">Temporary Demo Mode:</strong> Firebase Auth and
              Firestore are not connected yet. Admin actions update local browser state (synced
              live with Customer Dashboard and Booking Tracking in this browser) and are not
              permanently persisted to a remote database.
            </p>
          </div>
        )}

        {actionNotice && (
          <div
            role={actionNotice.type === 'error' ? 'alert' : 'status'}
            className={`mb-5 rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs ${
              actionNotice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {actionNotice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{actionNotice.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setActionNotice(null)}
              aria-label="Dismiss notification"
              className="text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Responsive Sidebar */}
          <aside className="lg:col-span-3 space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#0A1628] text-teal-300 font-bold text-sm flex items-center justify-center shrink-0">
                  AD
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0A1628] truncate">FIXORA Admin</p>
                  <p className="text-xs text-slate-500 truncate">Operations · Sahiwal</p>
                </div>
              </div>

              <nav
                aria-label="Admin dashboard navigation"
                className="mt-5 pt-4 border-t border-slate-100 flex lg:flex-col gap-1.5 overflow-x-auto"
              >
                {navItems.map(({ id, label, Icon, count }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#0A1628] text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Icon
                          className={`w-4 h-4 ${
                            active ? 'text-teal-300' : 'text-slate-500'
                          }`}
                        />
                        <span>{label}</span>
                      </span>
                      {count !== undefined && (
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            active ? 'text-cyan-300' : 'text-slate-500'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Admin Operations Contact Card */}
            <div className="hidden lg:block bg-white rounded-2xl border border-slate-200/90 p-5 space-y-2.5 text-xs text-slate-600">
              <p className="font-bold text-[#0A1628]">FIXORA Dispatch Desk</p>
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                  <span>Sahiwal, Punjab, Pakistan</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                  <a
                    href="tel:0303-2208208"
                    className="font-mono text-[#0A1628] hover:text-[#0D9488]"
                  >
                    0303-2208208
                  </a>
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                  <a
                    href="mailto:saadamir818@gmail.com"
                    className="text-[#0A1628] hover:text-[#0D9488] truncate"
                  >
                    saadamir818@gmail.com
                  </a>
                </p>
              </div>
            </div>
          </aside>

          {/* Main Admin Viewport */}
          <section className="lg:col-span-9 space-y-6">
            {/* ===============================================================
                1. OVERVIEW TAB
               =============================================================== */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="bg-[#0A1628] rounded-2xl p-6 sm:p-7 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-teal-300">
                      FIXORA Marketplace Control Center
                    </p>
                    <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">
                      Admin Overview
                    </h1>
                    <p className="mt-1.5 text-sm text-slate-300 max-w-xl leading-relaxed">
                      Monitor live booking activity, assign approved technicians, review
                      onboarding applications, and manage catalog services.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('bookings')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#14B8A6] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                  >
                    <span>Manage Bookings</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                {/* 5 Core Overview KPI Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4">
                  {[
                    {
                      label: 'Customers',
                      value: stats.customerCount,
                      sub: 'Active directory',
                      Icon: Users,
                      iconClass: 'text-[#0A1628]',
                      tab: 'customers' as AdminSectionTab,
                    },
                    {
                      label: 'Technicians',
                      value: stats.technicianCount,
                      sub: `${stats.approvedTechCount} approved`,
                      Icon: UserCheck,
                      iconClass: 'text-[#0D9488]',
                      tab: 'technicians' as AdminSectionTab,
                    },
                    {
                      label: 'Total Bookings',
                      value: stats.totalBookings,
                      sub: 'Recorded requests',
                      Icon: ClipboardList,
                      iconClass: 'text-sky-600',
                      tab: 'bookings' as AdminSectionTab,
                    },
                    {
                      label: 'Completed Jobs',
                      value: stats.completedJobs,
                      sub: 'Finished visits',
                      Icon: CheckCircle2,
                      iconClass: 'text-emerald-600',
                      tab: 'bookings' as AdminSectionTab,
                    },
                    {
                      label: 'Pending Bookings',
                      value: stats.pendingBookings,
                      sub: 'Needs action',
                      Icon: Clock,
                      iconClass: 'text-amber-600',
                      tab: 'bookings' as AdminSectionTab,
                    },
                  ].map((card) => (
                    <button
                      key={card.label}
                      type="button"
                      onClick={() => setActiveTab(card.tab)}
                      className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 text-left hover:border-[#0D9488] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-slate-500">
                        <span className="text-xs font-medium">{card.label}</span>
                        <card.Icon className={`w-4 h-4 ${card.iconClass}`} />
                      </div>
                      <p className="mt-3 font-mono text-2xl sm:text-3xl font-bold text-[#0A1628] tabular-nums">
                        {card.value}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">{card.sub}</p>
                    </button>
                  ))}
                </div>

                {/* Recent Bookings + Pending Approvals Split */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                  <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-bold text-[#0A1628]">Recent Bookings</h2>
                        <p className="text-xs text-slate-500">
                          Latest service requests synced from Customer Booking
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('bookings')}
                        className="text-xs font-semibold text-[#0D9488] hover:text-[#0A1628] cursor-pointer"
                      >
                        View All →
                      </button>
                    </div>

                    {allBookings.length === 0 ? (
                      <div className="p-8 text-center space-y-2">
                        <ClipboardList className="w-7 h-7 text-slate-400 mx-auto" />
                        <p className="text-sm font-bold text-[#0A1628]">
                          No bookings submitted yet
                        </p>
                        <p className="text-xs text-slate-500 max-w-sm mx-auto">
                          Create a booking from the Services catalog to manage confirmation,
                          technician assignment, and status updates here.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {allBookings.slice(0, 5).map((booking) => (
                          <div
                            key={booking.id}
                            className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                                <span className="font-mono font-semibold text-[#0A1628]">
                                  {booking.id}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{booking.customerName}</span>
                              </div>
                              <p className="text-sm font-semibold text-[#0A1628] truncate">
                                {formatBookingServicesSummary(booking)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <BookingStatusBadge status={booking.status} />
                              <button
                                type="button"
                                onClick={() => setSelectedBookingId(booking.id)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#0D9488] hover:text-[#0D9488] cursor-pointer"
                              >
                                Inspect
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-bold text-[#0A1628]">
                          Technician Roster
                        </h2>
                        <p className="text-xs text-slate-500">
                          {stats.pendingTechnicians} awaiting approval ·{' '}
                          {stats.approvedTechCount} approved
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('technicians')}
                        className="text-xs font-semibold text-[#0D9488] hover:text-[#0A1628] cursor-pointer"
                      >
                        Manage →
                      </button>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {technicians.slice(0, 5).map((tech) => (
                        <div
                          key={tech.id}
                          className="px-5 py-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#0A1628] truncate">
                              {tech.fullName}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {tech.specialization}
                            </p>
                          </div>
                          <TechnicianApprovalBadge status={tech.approvalStatus} />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ===============================================================
                2. MANAGE BOOKINGS TAB
               =============================================================== */}
            {activeTab === 'bookings' && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight text-[#0A1628]">
                    Manage Bookings
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    Confirm requests, assign approved technicians, update visit stages, or cancel
                    bookings. Changes sync automatically with Booking Tracking.
                  </p>
                </div>

                {/* Search & Status Filter */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-4 flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={bookingSearch}
                      onChange={(e) => setBookingSearch(e.target.value)}
                      placeholder="Search by Booking ID, customer, service, or technician..."
                      className="w-full h-10 pl-9 pr-8 rounded-lg border border-slate-200 bg-[#F7F9FC] focus:bg-white text-xs sm:text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                    />
                  </div>
                  <select
                    value={bookingStatusFilter}
                    onChange={(e) =>
                      setBookingStatusFilter(e.target.value as 'all' | BookingStatus)
                    }
                    aria-label="Filter bookings by status"
                    className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-medium text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                  >
                    <option value="all">All Statuses ({allBookings.length})</option>
                    {ADMIN_UPDATABLE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>

                {filteredBookings.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center space-y-2">
                    <ClipboardList className="w-8 h-8 text-slate-400 mx-auto" />
                    <p className="text-base font-bold text-[#0A1628]">No bookings found</p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      {allBookings.length === 0
                        ? 'No bookings have been created in this browser session yet. Book a service from the Services catalog to test Admin booking management.'
                        : 'No bookings match your current search or status filter.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredBookings.map((booking) => {
                      const isTerminal =
                        booking.status === 'Completed' ||
                        booking.status === 'Cancelled' ||
                        booking.status === 'Rejected';

                      return (
                        <article
                          key={booking.id}
                          className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span className="font-mono font-bold text-[#0A1628]">
                                  {booking.id}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-[#0D9488]">
                                  {booking.categoryName}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {formatReadableDate(booking.bookingDate)} ({booking.timeSlot})
                                </span>
                              </div>
                              <h2 className="mt-1 text-base font-bold text-[#0A1628]">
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
                                      <span className="font-mono font-semibold text-[#0D9488]">
                                        PKR {srv.pricePkr.toLocaleString()}
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              )}
                              <p className="mt-1 text-xs text-slate-600">
                                Customer: <strong>{booking.customerName}</strong> ·{' '}
                                <span className="font-mono">{booking.customerPhone}</span> ·{' '}
                                {booking.serviceAddress}, {booking.city}
                              </p>
                            </div>

                            <div className="flex flex-col items-end gap-1.5">
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                <PaymentStatusBadge
                                  paymentMethod={booking.paymentMethod}
                                  paymentStatus={booking.paymentStatus}
                                />
                                <BookingStatusBadge status={booking.status} />
                              </div>
                              <span className="font-mono text-sm font-bold text-[#0A1628] tabular-nums">
                                PKR {booking.estimatedPricePkr.toLocaleString()}
                              </span>
                              {(booking.safepayReference || booking.safepayTracker) && (
                                <span className="font-mono text-[10px] text-slate-500">
                                  Safepay: {booking.safepayReference || booking.safepayTracker}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Admin Operational Controls */}
                          <div className="pt-3.5 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                            {/* Assign Approved Technician (Filtered by Booking Category/Skills) */}
                            {(() => {
                              const matchingApprovedTechs = approvedTechnicians
                                .filter((tech) =>
                                  doesTechnicianMatchBookingCategory(tech, booking, categories)
                                )
                                .sort((a, b) => {
                                  if (a.isAvailable !== b.isAvailable) {
                                    return a.isAvailable ? -1 : 1;
                                  }
                                  const aSameCity = a.city === booking.city ? 1 : 0;
                                  const bSameCity = b.city === booking.city ? 1 : 0;
                                  if (aSameCity !== bSameCity) return bSameCity - aSameCity;
                                  return b.experienceYears - a.experienceYears;
                                });

                              const currentlyAssigned = booking.assignedTechnicianId
                                ? technicians.find((t) => t.id === booking.assignedTechnicianId)
                                : undefined;

                              return (
                                <div className="md:col-span-5">
                                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                    Assign Approved {booking.categoryName} Technician
                                  </label>
                                  <select
                                    value={booking.assignedTechnicianId ?? ''}
                                    disabled={isTerminal}
                                    onChange={(e) => handleAssignTech(booking.id, e.target.value)}
                                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F7F9FC] text-xs font-medium text-[#0A1628] disabled:opacity-50 focus:outline-none focus:border-[#0D9488]"
                                  >
                                    <option value="">
                                      {matchingApprovedTechs.length > 0
                                        ? `Unassigned — Select Matching (${matchingApprovedTechs.length})`
                                        : `No approved ${booking.categoryName} technicians`}
                                    </option>
                                    {currentlyAssigned &&
                                      !matchingApprovedTechs.some(
                                        (t) => t.id === currentlyAssigned.id
                                      ) && (
                                        <option value={currentlyAssigned.id}>
                                          {currentlyAssigned.fullName} ({currentlyAssigned.city} ·{' '}
                                          {currentlyAssigned.experienceYears} yrs · Current)
                                        </option>
                                      )}
                                    {matchingApprovedTechs.map((tech) => (
                                      <option key={tech.id} value={tech.id}>
                                        {tech.fullName} — {tech.city} · {tech.experienceYears} yrs exp ·{' '}
                                        {tech.isAvailable ? 'Available' : 'Unavailable'}
                                      </option>
                                    ))}
                                  </select>
                                  <p className="mt-1 text-[11px] text-slate-500 truncate">
                                    {matchingApprovedTechs.length > 0
                                      ? `Showing ${matchingApprovedTechs.length} approved ${booking.categoryName} specialist${
                                          matchingApprovedTechs.length === 1 ? '' : 's'
                                        }`
                                      : `Approve a technician with "${booking.categoryName}" skills to assign.`}
                                  </p>
                                </div>
                              );
                            })()}

                            {/* Update Status */}
                            <div className="md:col-span-3">
                              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                Update Status
                              </label>
                              <select
                                value={booking.status}
                                onChange={(e) => {
                                  const next = e.target.value as BookingStatus;
                                  if (next === 'Cancelled') {
                                    setCancelModalBooking(booking);
                                    setCancelReason('');
                                  } else {
                                    handleStatusChange(booking.id, next);
                                  }
                                }}
                                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                              >
                                {ADMIN_UPDATABLE_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>

                            {/* Quick Action Buttons */}
                            <div className="md:col-span-4 flex flex-wrap items-center justify-start md:justify-end gap-2">
                              {booking.status === 'Pending Confirmation' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleStatusChange(
                                      booking.id,
                                      'Confirmed',
                                      'Booking confirmed by FIXORA Admin.'
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Confirm</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setSelectedBookingId(booking.id)}
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 hover:border-[#0D9488] text-xs font-semibold text-[#0A1628] hover:text-[#0D9488] transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Details</span>
                              </button>

                              {!isTerminal && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCancelModalBooking(booking);
                                    setCancelReason('');
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Cancel</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ===============================================================
                3. MANAGE TECHNICIANS TAB
               =============================================================== */}
            {activeTab === 'technicians' && (
              <div className="space-y-5">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                  <div>
                    <h1 className="text-2xl font-extrabold tracking-tight text-[#0A1628]">
                      Manage Technicians
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">
                      Review technician profiles, skills, city, and availability, then approve,
                      reject, or suspend accounts. Only approved technicians can be assigned to
                      bookings.
                    </p>
                  </div>

                  {onSyncTechnicianByEmail && (
                    <form
                      onSubmit={handleSyncTechAccount}
                      className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl p-1.5 shrink-0"
                    >
                      <input
                        type="email"
                        value={syncTechEmail}
                        onChange={(e) => setSyncTechEmail(e.target.value)}
                        placeholder="Sync registered email (e.g. name@gmail.com)"
                        aria-label="Sync existing registered technician by email"
                        className="h-8 px-2.5 text-xs text-[#0A1628] bg-transparent focus:outline-none w-56 sm:w-64"
                      />
                      <button
                        type="submit"
                        disabled={syncingTech}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#0A1628] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${syncingTech ? 'animate-spin' : ''}`}
                        />
                        <span>{syncingTech ? 'Syncing...' : 'Sync Account'}</span>
                      </button>
                    </form>
                  )}
                </div>

                {/* Search + Skill, City, and Approval Status Filters */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                  <div className="relative lg:col-span-5">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={techSearch}
                      onChange={(e) => setTechSearch(e.target.value)}
                      placeholder="Search by name, email, phone, skill, or area..."
                      className="w-full h-10 pl-9 pr-4 rounded-lg border border-slate-200 bg-[#F7F9FC] focus:bg-white text-xs sm:text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                    />
                  </div>

                  <select
                    value={techSkillFilter}
                    onChange={(e) => setTechSkillFilter(e.target.value)}
                    aria-label="Filter technicians by skill"
                    className="lg:col-span-3 h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-medium text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                  >
                    <option value="all">All Skills &amp; Trades</option>
                    {techSkillOptions.map((skill) => (
                      <option key={skill} value={skill}>
                        {skill}
                      </option>
                    ))}
                  </select>

                  <select
                    value={techCityFilter}
                    onChange={(e) => setTechCityFilter(e.target.value)}
                    aria-label="Filter technicians by city"
                    className="lg:col-span-2 h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-medium text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                  >
                    <option value="all">All Cities</option>
                    {techCityOptions.map((cityOption) => (
                      <option key={cityOption} value={cityOption}>
                        {cityOption}
                      </option>
                    ))}
                  </select>

                  <select
                    value={techStatusFilter}
                    onChange={(e) =>
                      setTechStatusFilter(
                        e.target.value as 'all' | TechnicianApprovalStatus
                      )
                    }
                    aria-label="Filter technicians by approval status"
                    className="lg:col-span-2 h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-medium text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                  >
                    <option value="all">All Statuses ({technicians.length})</option>
                    <option value="Pending Approval">Pending Approval</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>

                <div className="space-y-4">
                  {filteredTechnicians.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center space-y-2">
                      <p className="text-sm font-semibold text-[#0A1628]">
                        No technician profiles match your filters.
                      </p>
                      {(techSearch ||
                        techSkillFilter !== 'all' ||
                        techCityFilter !== 'all' ||
                        techStatusFilter !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setTechSearch('');
                            setTechSkillFilter('all');
                            setTechCityFilter('all');
                            setTechStatusFilter('all');
                          }}
                          className="text-xs font-semibold text-[#0D9488] hover:underline cursor-pointer"
                        >
                          Clear technician filters
                        </button>
                      )}
                    </div>
                  ) : (
                    filteredTechnicians.map((tech) => {
                      const assignedCount = allBookings.filter(
                        (b) => b.assignedTechnicianId === tech.id
                      ).length;
                      const completionInfo = calculateTechnicianProfileCompletion(tech);

                      return (
                        <article
                          key={tech.id}
                          className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col gap-4"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                            <div className="flex items-start gap-3.5 min-w-0">
                              <TechnicianAvatar
                                name={tech.fullName}
                                initials={getTechnicianInitials(tech.fullName)}
                                avatarUrl={tech.photoDataUrl}
                                accentHue="teal"
                              />
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h2 className="text-base font-bold text-[#0A1628]">
                                    {tech.fullName}
                                  </h2>
                                  {tech.isDemoSeed && (
                                    <span className="text-[11px] text-slate-500">
                                      · Demo Profile
                                    </span>
                                  )}
                                  {!tech.isDemoSeed && (
                                    <span
                                      className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border ${
                                        completionInfo.isComplete
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                          : 'bg-amber-50 text-amber-800 border-amber-200'
                                      }`}
                                    >
                                      {completionInfo.percentage}% Profile
                                    </span>
                                  )}
                                </div>

                                <p className="text-xs font-semibold text-[#0D9488]">
                                  {tech.primarySkill || tech.specialization} ·{' '}
                                  <span className="font-mono text-[#0A1628]">
                                    {tech.experienceYears} yrs exp
                                  </span>
                                </p>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                                  <span className="inline-flex items-center gap-1">
                                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                                    <span>{tech.email || 'No email'}</span>
                                  </span>
                                  <span className="inline-flex items-center gap-1 font-mono">
                                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                                    <span>{tech.phone || 'Not provided'}</span>
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                    <span>
                                      {tech.city}
                                      {tech.workingArea ? ` (${tech.workingArea})` : ''}
                                    </span>
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                                    <span>
                                      {tech.workingDays} · {assignedCount} assigned{' '}
                                      {assignedCount === 1 ? 'job' : 'jobs'}
                                    </span>
                                  </span>
                                </div>

                                {tech.skills.length > 0 && (
                                  <div className="pt-1 flex flex-wrap gap-1.5">
                                    {tech.skills.map((skill) => (
                                      <span
                                        key={skill}
                                        className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium"
                                      >
                                        {skill}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <TechnicianApprovalBadge status={tech.approvalStatus} />
                              <TechnicianAvailabilityBadge isAvailable={tech.isAvailable} />
                            </div>
                          </div>

                          {tech.approvalNote && (
                            <p className="text-xs text-slate-600 bg-[#F7F9FC] border border-slate-200/70 rounded-xl px-3.5 py-2.5">
                              <strong className="text-[#0A1628]">Review Note:</strong>{' '}
                              {tech.approvalNote}
                            </p>
                          )}

                          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                            <button
                              type="button"
                              onClick={() => setSelectedTechId(tech.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 hover:border-[#0D9488] text-xs font-semibold text-[#0A1628] hover:text-[#0D9488] transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View Profile</span>
                            </button>

                            <div className="flex flex-wrap items-center gap-2">
                              {tech.approvalStatus !== 'Approved' && (
                                <button
                                  type="button"
                                  onClick={() => handleTechApproval(tech, 'Approved')}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>Approve</span>
                                </button>
                              )}

                              {tech.approvalStatus !== 'Rejected' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTechModerationModal({ tech, targetStatus: 'Rejected' });
                                    setTechModerationNote('');
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Reject</span>
                                </button>
                              )}

                              {tech.approvalStatus !== 'Suspended' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTechModerationModal({ tech, targetStatus: 'Suspended' });
                                    setTechModerationNote('');
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 bg-amber-50/70 text-xs font-semibold text-amber-900 hover:bg-amber-100/70 transition-colors cursor-pointer"
                                >
                                  <ShieldAlert className="w-3.5 h-3.5" />
                                  <span>Suspend</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* ===============================================================
                4. MANAGE CUSTOMERS TAB
               =============================================================== */}
            {activeTab === 'customers' && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight text-[#0A1628]">
                    Manage Customers
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    View active customer profiles derived from your local profile and submitted
                    bookings.
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/90 p-4">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Search customers by name, email, phone, or city..."
                      className="w-full h-10 pl-9 pr-8 rounded-lg border border-slate-200 bg-[#F7F9FC] focus:bg-white text-xs sm:text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                    />
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/90 overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead>
                      <tr className="border-b border-slate-200 bg-[#F7F9FC] text-[11px] font-semibold text-slate-500">
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Contact</th>
                        <th className="py-3 px-4">Location</th>
                        <th className="py-3 px-4 text-right">Bookings</th>
                        <th className="py-3 px-4 text-right">Est. Total (PKR)</th>
                        <th className="py-3 px-4 text-right">Profile</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredCustomers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-500">
                            No matching customers found.
                          </td>
                        </tr>
                      ) : (
                        filteredCustomers.map((customer) => (
                          <tr
                            key={customer.id}
                            className="hover:bg-slate-50/70 transition-colors"
                          >
                            <td className="py-3.5 px-4">
                              <p className="font-bold text-[#0A1628]">{customer.name}</p>
                              <p className="text-[11px] font-mono text-slate-400">
                                {customer.id}
                              </p>
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="text-slate-700">{customer.email}</p>
                              <p className="font-mono text-slate-500">{customer.phone}</p>
                            </td>
                            <td className="py-3.5 px-4 text-slate-600">{customer.city}</td>
                            <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#0A1628] tabular-nums">
                              {customer.totalBookings}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#0A1628] tabular-nums">
                              {customer.totalEstimatedPkr.toLocaleString()}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => setSelectedCustomer(customer)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#0D9488] text-xs font-semibold text-[#0A1628] hover:text-[#0D9488] cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View</span>
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ===============================================================
                5. MANAGE SERVICES & CATEGORIES TAB
               =============================================================== */}
            {activeTab === 'services' && (
              <AdminServicesManager
                categories={categories}
                services={services}
                onSaveCategories={onSaveCategories}
                onSaveServices={onSaveServices}
              />
            )}

            {/* ===============================================================
                6. REVIEWS MANAGEMENT TAB (RATING / SERVICE / TECHNICIAN / REPORTED)
               =============================================================== */}
            {activeTab === 'reviews' && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight text-[#0A1628]">
                    Reviews Moderation
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    Filter verified customer reviews by rating, service, technician, or reported
                    flags, and approve, hide, or remove inappropriate content.
                  </p>
                </div>

                {/* Status & Reported Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(
                    [
                      { id: 'all', label: 'All Reviews', count: reviews.length },
                      {
                        id: 'reported',
                        label: 'Reported',
                        count: reportedReviewCount,
                      },
                      {
                        id: 'Published',
                        label: 'Approved',
                        count: reviews.filter((r) => r.status === 'Published').length,
                      },
                      {
                        id: 'Pending',
                        label: 'Pending',
                        count: reviews.filter((r) => r.status === 'Pending').length,
                      },
                      {
                        id: 'Hidden',
                        label: 'Hidden',
                        count: reviews.filter((r) => r.status === 'Hidden').length,
                      },
                    ] as const
                  ).map((tab) => {
                    const active = reviewFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setReviewFilter(tab.id)}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#0A1628] text-white'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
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

                {/* Filter by Rating, Service & Technician */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Filter by Rating
                    </label>
                    <select
                      value={reviewRatingFilter}
                      onChange={(e) =>
                        setReviewRatingFilter(
                          e.target.value as 'all' | '5' | '4' | '3' | '2' | '1'
                        )
                      }
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                    >
                      <option value="all">All Ratings</option>
                      <option value="5">5 Stars</option>
                      <option value="4">4 Stars</option>
                      <option value="3">3 Stars</option>
                      <option value="2">2 Stars</option>
                      <option value="1">1 Star</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Filter by Service
                    </label>
                    <select
                      value={reviewServiceFilter}
                      onChange={(e) => setReviewServiceFilter(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                    >
                      <option value="all">All Services</option>
                      {services.map((srv) => (
                        <option key={srv.id} value={srv.id}>
                          {srv.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Filter by Technician
                    </label>
                    <select
                      value={reviewTechFilter}
                      onChange={(e) => setReviewTechFilter(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                    >
                      <option value="all">All Technicians</option>
                      {technicians.map((tech) => (
                        <option key={tech.id} value={tech.id}>
                          {tech.fullName}
                        </option>
                      ))}
                      <option value="unassigned">Unassigned Technician</option>
                    </select>
                  </div>
                </div>

                {filteredReviews.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center space-y-2">
                    <MessageSquare className="w-7 h-7 text-slate-400 mx-auto" />
                    <p className="text-base font-bold text-[#0A1628]">
                      {reviews.length === 0
                        ? 'No customer reviews submitted yet'
                        : 'No reviews match these filters'}
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      {reviews.length === 0
                        ? 'Once a booking is marked Completed and reviewed by the customer, it will appear here for moderation.'
                        : 'Try clearing the rating, service, or technician filters.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredReviews.map((review) => (
                      <article
                        key={review.id}
                        className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <strong className="text-[#0A1628]">{review.customerName}</strong>
                              <span aria-hidden="true">·</span>
                              <span>{review.city}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[#0D9488]">
                                {review.bookingId}
                              </span>
                              {review.technicianName && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Tech: {review.technicianName}</span>
                                </>
                              )}
                            </div>
                            <p className="mt-0.5 text-sm font-bold text-[#0A1628]">
                              {review.serviceTitle}
                            </p>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-amber-600 tabular-nums">
                              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                              {review.rating.toFixed(1)}
                            </span>
                            <span
                              className={`px-2.5 py-1 rounded-md border text-xs font-semibold ${
                                REVIEW_BADGE_MAP[review.status]
                              }`}
                            >
                              {review.status}
                            </span>
                          </div>
                        </div>

                        {(review.reported || review.reportReason) && (
                          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-900">
                            <Flag className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            <div>
                              <p className="font-semibold">Reported Review</p>
                              <p className="text-rose-800">
                                {review.reportReason || 'Flagged for admin review.'}
                              </p>
                            </div>
                          </div>
                        )}

                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-[#F7F9FC] border border-slate-200/70 rounded-xl p-3.5">
                          &ldquo;{review.comment}&rdquo;
                        </p>

                        {review.photoDataUrl && (
                          <div>
                            <img
                              src={review.photoDataUrl}
                              alt={`Review attachment for ${review.serviceTitle}`}
                              referrerPolicy="no-referrer"
                              className="w-28 h-20 rounded-lg object-cover border border-slate-200"
                            />
                          </div>
                        )}

                        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500">
                            {formatTimestamp(review.createdAt) || 'Recorded'}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {review.status !== 'Published' && (
                              <button
                                type="button"
                                onClick={() => handleModerateReview(review.id, 'Published')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                            )}
                            {review.status !== 'Hidden' && (
                              <button
                                type="button"
                                onClick={() => handleModerateReview(review.id, 'Hidden')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>Hide</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveReview(review)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}

                {confirmRemoveReview && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Confirm remove review"
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1628]/60 backdrop-blur-xs"
                    onClick={(e) => {
                      if (e.target === e.currentTarget) setConfirmRemoveReview(null);
                    }}
                  >
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-sm p-5 space-y-4">
                      <h3 className="text-base font-bold text-[#0A1628]">
                        Remove Review Permanently?
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Remove review from{' '}
                        <strong className="text-[#0A1628]">
                          {confirmRemoveReview.customerName}
                        </strong>{' '}
                        for{' '}
                        <strong className="text-[#0A1628]">
                          {confirmRemoveReview.serviceTitle}
                        </strong>
                        ?
                      </p>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveReview(null)}
                          className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmDeleteReview}
                          className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Remove Review
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ===============================================================
                7. REPORTS SECTION (REAL SUMMARY CALCULATIONS)
               =============================================================== */}
            {activeTab === 'reports' && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight text-[#0A1628]">
                    Reports &amp; Summaries
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    Live booking volume, estimated PKR values, and service category coverage
                    calculated directly from current Demo Mode records.
                  </p>
                </div>

                {/* Financial & Volume Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-5">
                    <p className="text-xs font-medium text-slate-500">
                      Completed Job Value (Est.)
                    </p>
                    <p className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                      PKR {stats.completedRevenuePkr.toLocaleString()}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      From {stats.completedJobs} completed{' '}
                      {stats.completedJobs === 1 ? 'booking' : 'bookings'}
                    </p>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200/90 p-5">
                    <p className="text-xs font-medium text-slate-500">
                      Active &amp; Pending Pipeline
                    </p>
                    <p className="mt-2 font-mono text-2xl font-bold text-[#0A1628] tabular-nums">
                      PKR {stats.activePipelinePkr.toLocaleString()}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {stats.pendingBookings + stats.activeBookings} open requests
                    </p>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200/90 p-5">
                    <p className="text-xs font-medium text-slate-500">Catalog Coverage</p>
                    <p className="mt-2 font-mono text-2xl font-bold text-[#0D9488] tabular-nums">
                      {services.length} Services
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Across {categories.length} active categories
                    </p>
                  </div>
                </div>

                {/* Booking Status Distribution */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
                  <h2 className="text-base font-bold text-[#0A1628]">
                    Booking Status Distribution
                  </h2>
                  <div className="space-y-3">
                    {[
                      {
                        label: 'Pending / Rescheduled',
                        count: stats.pendingBookings,
                        barClass: 'bg-amber-500',
                      },
                      {
                        label: 'Confirmed / Assigned / Active',
                        count: stats.activeBookings,
                        barClass: 'bg-[#0D9488]',
                      },
                      {
                        label: 'Completed',
                        count: stats.completedJobs,
                        barClass: 'bg-emerald-600',
                      },
                      {
                        label: 'Cancelled / Rejected',
                        count: stats.cancelledOrRejected,
                        barClass: 'bg-red-500',
                      },
                    ].map((row) => {
                      const pct =
                        stats.totalBookings > 0
                          ? Math.round((row.count / stats.totalBookings) * 100)
                          : 0;
                      return (
                        <div key={row.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700">{row.label}</span>
                            <span className="font-mono text-[#0A1628] tabular-nums">
                              {row.count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${row.barClass}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Service Category Summary Table */}
                <div className="bg-white rounded-2xl border border-slate-200/90 overflow-x-auto">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#0A1628]">
                      Category &amp; Service Summary
                    </h2>
                    <Briefcase className="w-4 h-4 text-[#0D9488]" />
                  </div>
                  <table className="w-full text-left border-collapse min-w-[520px]">
                    <thead>
                      <tr className="border-b border-slate-200 bg-[#F7F9FC] text-[11px] font-semibold text-slate-500">
                        <th className="py-3 px-5">Category</th>
                        <th className="py-3 px-4 text-right">Listed Services</th>
                        <th className="py-3 px-4 text-right">Bookings</th>
                        <th className="py-3 px-5 text-right">Est. Value (PKR)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {reportData.categoryTotals.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-5 font-semibold text-[#0A1628]">{row.name}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                            {row.serviceCount}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0A1628] font-semibold">
                            {row.bookingCount}
                          </td>
                          <td className="py-3 px-5 text-right font-mono tabular-nums text-[#0D9488] font-semibold">
                            {row.estimatedPkr.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* City Breakdown */}
                {reportData.cityBreakdown.length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
                    <h2 className="text-base font-bold text-[#0A1628]">Bookings by City</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {reportData.cityBreakdown.map((item) => (
                        <div
                          key={item.city}
                          className="rounded-xl bg-[#F7F9FC] border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs"
                        >
                          <span className="font-semibold text-[#0A1628] truncate">
                            {item.city}
                          </span>
                          <span className="font-mono font-bold text-[#0D9488] tabular-nums">
                            {item.count}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* =====================================================================
          MODAL 1: ADMIN BOOKING DETAILS
         ===================================================================== */}
      {activeBookingModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Booking details"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1628]/60 backdrop-blur-xs overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedBookingId(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden my-auto">
            <div className="bg-[#0A1628] text-white px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-xs text-cyan-300">{activeBookingModal.id}</p>
                <h2 className="text-base sm:text-lg font-bold">
                  {formatBookingServicesSummary(activeBookingModal)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBookingId(null)}
                aria-label="Close booking details"
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <BookingStatusBadge status={activeBookingModal.status} />
                <button
                  type="button"
                  onClick={() => {
                    const id = activeBookingModal.id;
                    setSelectedBookingId(null);
                    onTrackBooking(id);
                  }}
                  className="text-[#0D9488] hover:text-[#0A1628] font-semibold cursor-pointer"
                >
                  Open in Booking Tracking →
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="font-bold text-[#0A1628]">Customer</p>
                  <p className="text-slate-700">{activeBookingModal.customerName}</p>
                  <p className="font-mono text-slate-600">{activeBookingModal.customerPhone}</p>
                  <p className="text-slate-600">{activeBookingModal.customerEmail}</p>
                  <p className="text-slate-700 pt-1">
                    {activeBookingModal.serviceAddress}, {activeBookingModal.city}
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="font-bold text-[#0A1628]">Schedule &amp; Estimate</p>
                  <p className="text-slate-700">
                    {formatReadableDate(activeBookingModal.bookingDate)} ·{' '}
                    {activeBookingModal.timeSlot}
                  </p>
                  <p className="font-mono font-bold text-[#0A1628] tabular-nums">
                    PKR {activeBookingModal.estimatedPricePkr.toLocaleString()}
                  </p>
                  <p className="text-slate-600">
                    Technician:{' '}
                    <strong>
                      {activeBookingModal.assignedTechnicianName ?? 'Not assigned yet'}
                    </strong>
                  </p>
                  <p className="text-slate-600">
                    Payment Method:{' '}
                    <strong>{formatPaymentMethodLabel(activeBookingModal)}</strong>
                  </p>
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <PaymentStatusBadge
                      paymentMethod={activeBookingModal.paymentMethod}
                      paymentStatus={activeBookingModal.paymentStatus}
                    />
                  </div>
                  {activeBookingModal.safepayTracker && (
                    <p className="font-mono text-[11px] text-slate-500">
                      Tracker: {activeBookingModal.safepayTracker}
                    </p>
                  )}
                  {activeBookingModal.safepayReference && (
                    <p className="font-mono text-[11px] text-slate-500">
                      Reference: {activeBookingModal.safepayReference}
                    </p>
                  )}
                  {activeBookingModal.paidAt && (
                    <p className="font-mono text-[11px] text-emerald-700">
                      Paid: {formatTimestamp(activeBookingModal.paidAt)}
                    </p>
                  )}
                  {activeBookingModal.paymentFailureReason && (
                    <p className="text-[11px] text-red-700">
                      Failure: {activeBookingModal.paymentFailureReason}
                    </p>
                  )}
                </div>
              </div>

              {(() => {
                const modalServices = getBookingServices(activeBookingModal);
                return (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-[#0A1628]">
                        Booked Services ({modalServices.length})
                      </p>
                      <span className="font-mono font-bold text-[#0D9488] tabular-nums">
                        Combined Total: PKR {activeBookingModal.estimatedPricePkr.toLocaleString()}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {modalServices.map((srv, idx) => (
                        <div
                          key={`${srv.serviceId}-${idx}`}
                          className="flex items-start justify-between gap-2 bg-[#F7F9FC] border border-slate-200/80 rounded-lg px-3 py-2"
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

              <div className="pt-3 border-t border-slate-100">
                <p className="font-bold text-[#0A1628] mb-1">Problem Description</p>
                <p className="text-slate-700 bg-[#F7F9FC] border border-slate-200/80 rounded-xl p-3 leading-relaxed">
                  {activeBookingModal.problemDescription}
                </p>
              </div>

              {activeBookingModal.statusHistory &&
                activeBookingModal.statusHistory.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <p className="font-bold text-[#0A1628]">Status Audit Log</p>
                    <div className="space-y-1.5">
                      {activeBookingModal.statusHistory.map((entry, idx) => (
                        <div
                          key={`${entry.status}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#F7F9FC] rounded-lg px-3 py-2"
                        >
                          <span className="font-semibold text-[#0A1628]">
                            {entry.status}
                            {entry.note ? ` — ${entry.note}` : ''}
                          </span>
                          <span className="font-mono text-slate-500">
                            {formatTimestamp(entry.timestamp)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: CANCEL BOOKING REASON
         ===================================================================== */}
      {cancelModalBooking && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1628]/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCancelModalBooking(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-4">
            <h3 className="text-base font-bold text-[#0A1628]">
              Cancel Booking {cancelModalBooking.id}?
            </h3>
            <p className="text-xs text-slate-600">
              Provide a cancellation note. This reason will appear in Customer Dashboard and
              Booking Tracking.
            </p>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Customer requested cancellation over phone..."
              className="w-full p-3 rounded-lg border border-slate-200 text-xs text-[#0A1628] focus:outline-none focus:border-red-400 resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModalBooking(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelBooking}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Cancellation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: TECHNICIAN PROFILE VIEW
         ===================================================================== */}
      {activeTechModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Technician profile"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1628]/60 backdrop-blur-xs overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedTechId(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden my-auto">
            <div className="bg-[#0A1628] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">{activeTechModal.fullName}</h2>
                <p className="text-xs text-teal-300">{activeTechModal.specialization}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTechId(null)}
                aria-label="Close technician profile"
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <TechnicianApprovalBadge status={activeTechModal.approvalStatus} />
                <TechnicianAvailabilityBadge isAvailable={activeTechModal.isAvailable} />
              </div>

              <div className="grid grid-cols-2 gap-3 bg-[#F7F9FC] border border-slate-200/70 rounded-xl p-3.5">
                <div>
                  <span className="text-slate-500 block">Phone</span>
                  <strong className="font-mono text-[#0A1628]">{activeTechModal.phone}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Email</span>
                  <strong className="text-[#0A1628] break-all">{activeTechModal.email}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">City &amp; Area</span>
                  <strong className="text-[#0A1628]">
                    {activeTechModal.workingArea}, {activeTechModal.city}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Working Hours</span>
                  <strong className="text-[#0A1628]">
                    {activeTechModal.workingDays} · {activeTechModal.workingHoursStart} –{' '}
                    {activeTechModal.workingHoursEnd}
                  </strong>
                </div>
              </div>

              <div>
                <p className="font-bold text-[#0A1628] mb-1">Bio</p>
                <p className="text-slate-600 leading-relaxed">{activeTechModal.bio}</p>
              </div>

              <div>
                <p className="font-bold text-[#0A1628] mb-1">Skills</p>
                <p className="text-slate-700">{activeTechModal.skills.join(' · ')}</p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                {activeTechModal.approvalStatus !== 'Approved' && (
                  <button
                    type="button"
                    onClick={() => {
                      handleTechApproval(activeTechModal, 'Approved');
                      setSelectedTechId(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white font-semibold cursor-pointer"
                  >
                    Approve Technician
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedTechId(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 4: REJECT / SUSPEND TECHNICIAN REASON
         ===================================================================== */}
      {techModerationModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1628]/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTechModerationModal(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-4">
            <h3 className="text-base font-bold text-[#0A1628]">
              {techModerationModal.targetStatus === 'Rejected'
                ? `Reject ${techModerationModal.tech.fullName}?`
                : `Suspend ${techModerationModal.tech.fullName}?`}
            </h3>
            <p className="text-xs text-slate-600">
              Add an optional reason for this status change. The technician will immediately be
              unavailable for new customer booking assignments.
            </p>
            <textarea
              rows={3}
              value={techModerationNote}
              onChange={(e) => setTechModerationNote(e.target.value)}
              placeholder="Enter admin review note..."
              className="w-full p-3 rounded-lg border border-slate-200 text-xs text-[#0A1628] focus:outline-none focus:border-[#0D9488] resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTechModerationModal(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmTechModeration}
                className={`px-4 py-2 rounded-lg text-white text-xs font-semibold cursor-pointer ${
                  techModerationModal.targetStatus === 'Rejected'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                Confirm {techModerationModal.targetStatus}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 5: CUSTOMER PROFILE VIEW
         ===================================================================== */}
      {selectedCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Customer profile"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1628]/60 backdrop-blur-xs overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedCustomer(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden my-auto">
            <div className="bg-[#0A1628] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">{selectedCustomer.name}</h2>
                <p className="text-xs text-cyan-300 font-mono">{selectedCustomer.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                aria-label="Close customer profile"
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-[#F7F9FC] border border-slate-200/70 rounded-xl p-3.5">
                <div>
                  <span className="text-slate-500 block">Email</span>
                  <strong className="text-[#0A1628] break-all">{selectedCustomer.email}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Phone</span>
                  <strong className="font-mono text-[#0A1628]">{selectedCustomer.phone}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 block">Location &amp; Address</span>
                  <strong className="text-[#0A1628]">
                    {selectedCustomer.address} · {selectedCustomer.city}
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="font-mono text-lg font-bold text-[#0A1628] tabular-nums">
                    {selectedCustomer.totalBookings}
                  </p>
                  <p className="text-[11px] text-slate-500">Bookings</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
                    {selectedCustomer.completedBookings}
                  </p>
                  <p className="text-[11px] text-slate-500">Completed</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="font-mono text-lg font-bold text-[#0D9488] tabular-nums">
                    {selectedCustomer.totalEstimatedPkr.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-slate-500">Est. PKR</p>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
