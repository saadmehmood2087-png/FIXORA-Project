import {
  SAMPLE_SERVICES,
  SAMPLE_TESTIMONIALS,
  SERVICE_CATEGORIES,
} from '../data/sampleData';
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
} from '../types';
import { loadAllDemoBookings } from './bookingStore';
import { loadTechnicianAccounts } from './technicianStore';

/**
 * FIXORA Admin Repository (Temporary Demo Mode)
 * ---------------------------------------------
 * Connects Admin operations directly to the shared Demo Mode localStorage
 * collections so updates to bookings and technician approvals reflect
 * immediately across Customer Dashboard, Booking Tracking, and Admin views.
 */

const DEMO_BOOKINGS_STORAGE_KEY = 'fixora_demo_bookings_v1';
const DEMO_TECHNICIANS_STORAGE_KEY = 'fixora_demo_technicians_v1';
const DEMO_ADMIN_CATEGORIES_KEY = 'fixora_demo_admin_categories_v1';
const DEMO_ADMIN_SERVICES_KEY = 'fixora_demo_admin_services_v1';
const DEMO_ADMIN_REVIEWS_KEY = 'fixora_demo_admin_reviews_v1';

function persistBookings(records: BookingRecord[]): void {
  try {
    window.localStorage.setItem(DEMO_BOOKINGS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    const compact = records.map((item) => ({ ...item, problemPhotoDataUrl: undefined }));
    try {
      window.localStorage.setItem(DEMO_BOOKINGS_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Keep React state in sync
    }
  }
}

function persistTechnicians(accounts: TechnicianAccount[]): void {
  try {
    window.localStorage.setItem(DEMO_TECHNICIANS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Keep React state in sync
  }
}

/* ============================================================================
 * 1. ADMIN BOOKING MANAGEMENT (SYNCS WITH CUSTOMER DASHBOARD & TRACKING)
 * ========================================================================== */

export function adminUpdateBookingStatus(
  bookingId: string,
  nextStatus: BookingStatus,
  note = ''
): { allBookings: BookingRecord[]; error?: string } {
  const existing = loadAllDemoBookings();
  const target = existing.find((b) => b.id === bookingId);
  if (!target) {
    return { allBookings: existing, error: 'Booking record not found.' };
  }

  const nowIso = new Date().toISOString();
  const trimmedNote = note.trim();

  const updated = existing.map((item) => {
    if (item.id !== bookingId) return item;
    const baseHistory =
      item.statusHistory && item.statusHistory.length > 0
        ? [...item.statusHistory]
        : [{ status: 'Pending Confirmation' as const, timestamp: item.createdAt }];

    baseHistory.push({
      status: nextStatus,
      timestamp: nowIso,
      note: trimmedNote || `Status updated to "${nextStatus}" by FIXORA Admin.`,
    });

    return {
      ...item,
      status: nextStatus,
      cancellationReason:
        nextStatus === 'Cancelled'
          ? trimmedNote || item.cancellationReason || 'Cancelled by FIXORA Admin.'
          : item.cancellationReason,
      rejectionReason:
        nextStatus === 'Rejected'
          ? trimmedNote || item.rejectionReason || 'Rejected by FIXORA Admin.'
          : item.rejectionReason,
      cancelledAt: nextStatus === 'Cancelled' ? nowIso : item.cancelledAt,
      completedAt: nextStatus === 'Completed' ? nowIso : item.completedAt,
      statusHistory: baseHistory,
      updatedAt: nowIso,
    };
  });

  persistBookings(updated);
  return { allBookings: updated };
}

export function adminAssignTechnicianToBooking(
  bookingId: string,
  technician: TechnicianAccount
): { allBookings: BookingRecord[]; error?: string } {
  if (technician.approvalStatus !== 'Approved') {
    return {
      allBookings: loadAllDemoBookings(),
      error: 'Only approved technicians can be assigned to customer bookings.',
    };
  }

  const existing = loadAllDemoBookings();
  const target = existing.find((b) => b.id === bookingId);
  if (!target) {
    return { allBookings: existing, error: 'Booking record not found.' };
  }

  const nowIso = new Date().toISOString();
  const updated = existing.map((item) => {
    if (item.id !== bookingId) return item;
    const baseHistory =
      item.statusHistory && item.statusHistory.length > 0
        ? [...item.statusHistory]
        : [{ status: 'Pending Confirmation' as const, timestamp: item.createdAt }];

    if (!baseHistory.some((h) => h.status === 'Confirmed')) {
      baseHistory.push({
        status: 'Confirmed',
        timestamp: nowIso,
        note: 'Booking confirmed by FIXORA Admin.',
      });
    }

    const nextStatus: BookingStatus =
      item.status === 'Pending Confirmation' ||
      item.status === 'Confirmed' ||
      item.status === 'Rescheduled'
        ? 'Assigned'
        : item.status;

    baseHistory.push({
      status: 'Assigned',
      timestamp: nowIso,
      note: `${technician.fullName} assigned by FIXORA Admin.`,
    });

    return {
      ...item,
      status: nextStatus,
      assignedTechnicianId: technician.id,
      assignedTechnicianName: technician.fullName,
      assignedTechnicianSpecialization: technician.specialization,
      assignedTechnicianAvatarUrl: technician.photoDataUrl,
      assignedTechnicianRating: technician.rating,
      assignedTechnicianSkills: technician.skills,
      statusHistory: baseHistory,
      updatedAt: nowIso,
    };
  });

  persistBookings(updated);
  return { allBookings: updated };
}

/* ============================================================================
 * 2. ADMIN TECHNICIAN APPROVAL & STATUS MANAGEMENT
 * ========================================================================== */

export function adminUpdateTechnicianApproval(
  technicianId: string,
  approvalStatus: TechnicianApprovalStatus,
  note = ''
): { accounts: TechnicianAccount[]; error?: string } {
  const existing = loadTechnicianAccounts();
  const target = existing.find((t) => t.id === technicianId);
  if (!target) {
    return { accounts: existing, error: 'Technician profile not found.' };
  }

  const nowIso = new Date().toISOString();
  const defaultNotes: Record<TechnicianApprovalStatus, string> = {
    'Pending Approval': 'Returned to Pending Approval queue by FIXORA Admin.',
    Approved: 'Approved by FIXORA Admin and eligible to accept customer jobs.',
    Rejected: 'Application rejected during FIXORA Admin review.',
    Suspended: 'Account suspended by FIXORA Admin pending review.',
  };

  const updated = existing.map((item) => {
    if (item.id !== technicianId) return item;
    return {
      ...item,
      approvalStatus,
      isAvailable:
        approvalStatus === 'Suspended' || approvalStatus === 'Rejected'
          ? false
          : item.isAvailable,
      approvalNote: note.trim() || defaultNotes[approvalStatus],
      updatedAt: nowIso,
    };
  });

  persistTechnicians(updated);
  return { accounts: updated };
}

/* ============================================================================
 * 3. CUSTOMER DIRECTORY DERIVATION
 * ========================================================================== */

export interface AdminCustomerSummary {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  address: string;
  totalBookings: number;
  completedBookings: number;
  pendingBookings: number;
  totalEstimatedPkr: number;
  lastActivityAt: string;
  isDemoProfile: boolean;
}

export function deriveAdminCustomerDirectory(
  activeProfile: CustomerProfile,
  allBookings: BookingRecord[]
): AdminCustomerSummary[] {
  const map = new Map<string, AdminCustomerSummary>();

  map.set(activeProfile.id, {
    id: activeProfile.id,
    name: activeProfile.name,
    email: activeProfile.email,
    phone: activeProfile.phone || 'Not provided',
    city: activeProfile.city,
    address: activeProfile.address || 'No street address saved yet',
    totalBookings: 0,
    completedBookings: 0,
    pendingBookings: 0,
    totalEstimatedPkr: 0,
    lastActivityAt: activeProfile.updatedAt,
    isDemoProfile: activeProfile.authMode === 'demo-local',
  });

  for (const booking of allBookings) {
    const key = booking.customerId || booking.customerEmail.toLowerCase();
    const existing = map.get(key);
    const isPending =
      booking.status === 'Pending Confirmation' ||
      booking.status === 'Confirmed' ||
      booking.status === 'Assigned' ||
      booking.status === 'Rescheduled';
    const isCompleted = booking.status === 'Completed';

    if (existing) {
      existing.totalBookings += 1;
      if (isCompleted) existing.completedBookings += 1;
      if (isPending) existing.pendingBookings += 1;
      if (booking.status !== 'Cancelled' && booking.status !== 'Rejected') {
        existing.totalEstimatedPkr += booking.estimatedPricePkr;
      }
      if (booking.customerName && existing.name === 'FIXORA Customer') {
        existing.name = booking.customerName;
      }
      if (booking.customerPhone && existing.phone === 'Not provided') {
        existing.phone = booking.customerPhone;
      }
      if (booking.customerEmail && existing.email === 'customer.demo@fixora.local') {
        existing.email = booking.customerEmail;
      }
      if (booking.serviceAddress && existing.address === 'No street address saved yet') {
        existing.address = booking.serviceAddress;
      }
      if (booking.updatedAt > existing.lastActivityAt) {
        existing.lastActivityAt = booking.updatedAt;
      }
    } else {
      map.set(key, {
        id: key,
        name: booking.customerName,
        email: booking.customerEmail,
        phone: booking.customerPhone,
        city: booking.city,
        address: booking.serviceAddress,
        totalBookings: 1,
        completedBookings: isCompleted ? 1 : 0,
        pendingBookings: isPending ? 1 : 0,
        totalEstimatedPkr:
          booking.status !== 'Cancelled' && booking.status !== 'Rejected'
            ? booking.estimatedPricePkr
            : 0,
        lastActivityAt: booking.updatedAt,
        isDemoProfile: booking.storageMode === 'demo-local',
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => b.totalBookings - a.totalBookings);
}

/* ============================================================================
 * 4. SERVICE CATEGORIES & SERVICES MANAGEMENT (DEMO LOCAL STORAGE)
 * ========================================================================== */

export function loadAdminCategories(): ServiceCategory[] {
  try {
    const raw = window.localStorage.getItem(DEMO_ADMIN_CATEGORIES_KEY);
    if (!raw) return SERVICE_CATEGORIES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as ServiceCategory[];
    }
  } catch {
    // Fallback to defaults
  }
  return SERVICE_CATEGORIES;
}

export function saveAdminCategories(categories: ServiceCategory[]): void {
  try {
    window.localStorage.setItem(DEMO_ADMIN_CATEGORIES_KEY, JSON.stringify(categories));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAdminServices(): ServiceItem[] {
  try {
    const raw = window.localStorage.getItem(DEMO_ADMIN_SERVICES_KEY);
    if (!raw) return SAMPLE_SERVICES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as ServiceItem[];
    }
  } catch {
    // Fallback to defaults
  }
  return SAMPLE_SERVICES;
}

export function saveAdminServices(services: ServiceItem[]): void {
  try {
    window.localStorage.setItem(DEMO_ADMIN_SERVICES_KEY, JSON.stringify(services));
  } catch {
    // Ignore storage quota errors
  }
}

export function slugifyCategoryId(name: string): CategoryId {
  const cleaned = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (cleaned || 'electrician') as CategoryId;
}

/* ============================================================================
 * 5. REVIEWS MODERATION (UNIFIED WITH REVIEWSTORE — REAL REVIEWS ONLY)
 * ========================================================================== */

export { loadReviews as loadAdminReviews } from './reviewStore';
