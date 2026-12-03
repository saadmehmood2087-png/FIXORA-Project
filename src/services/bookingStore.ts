import { DEFAULT_CITY, SAMPLE_TECHNICIANS } from '../data/sampleData';
import {
  BookingRecord,
  BookingServiceItem,
  BookingStatus,
  CategoryId,
  CustomerProfile,
  TechnicianProfile,
} from '../types';
import { isFirebaseConfigured } from './firebase';

/**
 * FIXORA Booking & Customer Repository
 * ------------------------------------
 * Uses Firebase Firestore for authenticated users when Firebase environment
 * variables are configured, with a clearly labeled Temporary Demo Mode
 * browser fallback for guest/unconfigured sessions.
 */

export const IS_FIREBASE_BOOKING_CONFIGURED = isFirebaseConfigured;
export const IS_ONLINE_PAYMENT_CONFIGURED = true;

export const DEMO_CUSTOMER_ID = 'guest-demo';
const DEMO_BOOKINGS_STORAGE_KEY = 'fixora_demo_bookings_v1';
const DEMO_PROFILE_STORAGE_KEY = 'fixora_demo_customer_profile_v1';

export const AVAILABLE_TIME_SLOTS = [
  { id: 'slot-morning', label: '09:00 AM – 11:00 AM', note: 'Morning Window' },
  { id: 'slot-midday', label: '11:30 AM – 01:30 PM', note: 'Midday Window' },
  { id: 'slot-afternoon', label: '02:30 PM – 04:30 PM', note: 'Afternoon Window' },
  { id: 'slot-evening', label: '05:00 PM – 07:00 PM', note: 'Evening Window' },
] as const;

export const CANCELLATION_REASONS = [
  'Change in schedule / not available at selected time',
  'Issue resolved or no longer needed',
  'Booked wrong service category by mistake',
  'Need to update address or city details',
  'Other reason',
] as const;

export function generateUniqueBookingId(): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `FXR-${y}${m}${d}-${rand}`;
}

export function getTodayLocalIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatReadableDate(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString('en-PK', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTimestamp(isoTimestamp?: string): string {
  if (!isoTimestamp) return '';
  const dateObj = new Date(isoTimestamp);
  if (Number.isNaN(dateObj.getTime())) return '';
  return dateObj.toLocaleString('en-PK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function isUpcomingStatus(status: BookingStatus): boolean {
  return (
    status === 'Pending Confirmation' ||
    status === 'Confirmed' ||
    status === 'Assigned' ||
    status === 'Rescheduled'
  );
}

export function isInProgressStatus(status: BookingStatus): boolean {
  return status === 'On The Way' || status === 'In Progress';
}

/**
 * Sensible business rules for booking cancellation & rescheduling:
 * - Completed, Cancelled, and Rejected bookings cannot be cancelled or rescheduled.
 * - On The Way / In Progress bookings cannot be self-cancelled or rescheduled online
 *   (customer must coordinate directly with FIXORA support).
 */
export function canCancelBooking(status: BookingStatus): boolean {
  return isUpcomingStatus(status);
}

export function canRescheduleBooking(status: BookingStatus): boolean {
  return isUpcomingStatus(status);
}

/**
 * Returns normalized booking service items.
 * Preserves full backward compatibility with legacy single-service bookings
 * that only store top-level `serviceId`, `serviceTitle`, and `estimatedPricePkr`.
 */
export function getBookingServices(booking: BookingRecord): BookingServiceItem[] {
  if (Array.isArray(booking.services) && booking.services.length > 0) {
    return booking.services.map((item) => ({
      serviceId: item.serviceId || booking.serviceId,
      serviceTitle: item.serviceTitle || booking.serviceTitle,
      categoryId: (item.categoryId || booking.categoryId) as CategoryId,
      categoryName: item.categoryName || booking.categoryName,
      pricePkr: typeof item.pricePkr === 'number' && Number.isFinite(item.pricePkr) ? item.pricePkr : 0,
      estimatedDuration: item.estimatedDuration || booking.estimatedDuration || '60–90 mins',
      ...(item.serviceImageUrl ? { serviceImageUrl: item.serviceImageUrl } : {}),
    }));
  }

  return [
    {
      serviceId: booking.serviceId,
      serviceTitle: booking.serviceTitle,
      categoryId: booking.categoryId,
      categoryName: booking.categoryName,
      pricePkr:
        typeof booking.estimatedPricePkr === 'number' && Number.isFinite(booking.estimatedPricePkr)
          ? booking.estimatedPricePkr
          : 0,
      estimatedDuration: booking.estimatedDuration || '60–90 mins',
      ...(booking.serviceImageUrl ? { serviceImageUrl: booking.serviceImageUrl } : {}),
    },
  ];
}

export function getBookingCombinedTotalPkr(
  bookingOrServices: BookingRecord | BookingServiceItem[]
): number {
  const items = Array.isArray(bookingOrServices)
    ? bookingOrServices
    : getBookingServices(bookingOrServices);
  if (items.length === 0) {
    return Array.isArray(bookingOrServices) ? 0 : bookingOrServices.estimatedPricePkr || 0;
  }
  const sum = items.reduce((acc, item) => acc + (Number.isFinite(item.pricePkr) ? item.pricePkr : 0), 0);
  if (!Array.isArray(bookingOrServices) && sum === 0 && bookingOrServices.estimatedPricePkr > 0) {
    return bookingOrServices.estimatedPricePkr;
  }
  return Math.round(sum);
}

export function formatBookingServicesSummary(booking: BookingRecord): string {
  const items = getBookingServices(booking);
  if (items.length <= 1) {
    return items[0]?.serviceTitle || booking.serviceTitle || 'Home Service';
  }
  return `${items[0].serviceTitle} + ${items.length - 1} more (${items.length} services)`;
}

export function getBookingCategoryIds(booking: BookingRecord): CategoryId[] {
  const seen = new Set<CategoryId>();
  for (const item of getBookingServices(booking)) {
    if (item.categoryId) {
      seen.add(item.categoryId);
    }
  }
  if (seen.size === 0 && booking.categoryId) {
    seen.add(booking.categoryId);
  }
  return Array.from(seen);
}

export function getBookingCategoryNames(booking: BookingRecord): string[] {
  const seen = new Set<string>();
  for (const item of getBookingServices(booking)) {
    if (item.categoryName) {
      seen.add(item.categoryName);
    }
  }
  if (seen.size === 0 && booking.categoryName) {
    seen.add(booking.categoryName);
  }
  return Array.from(seen);
}

export function getAiRecommendedTechnician(categoryId: CategoryId): TechnicianProfile {
  const exactMatch = SAMPLE_TECHNICIANS.find((tech) => tech.categoryId === categoryId);
  if (exactMatch) return exactMatch;

  if (categoryId === 'solar-services' || categoryId === 'generator-repair') {
    return (
      SAMPLE_TECHNICIANS.find((tech) => tech.categoryId === 'electrician') ??
      SAMPLE_TECHNICIANS[0]
    );
  }
  if (categoryId === 'appliance-repair' || categoryId === 'carpentry') {
    return (
      SAMPLE_TECHNICIANS.find((tech) => tech.categoryId === 'cctv-installation') ??
      SAMPLE_TECHNICIANS[0]
    );
  }
  return SAMPLE_TECHNICIANS[0];
}

function saveBookingsToStorage(records: BookingRecord[]): void {
  try {
    window.localStorage.setItem(DEMO_BOOKINGS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Strip large inline image strings if localStorage quota is reached
    const compact = records.map((item) => ({ ...item, problemPhotoDataUrl: undefined }));
    try {
      window.localStorage.setItem(DEMO_BOOKINGS_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Fall back to active React state
    }
  }
}

export function loadDemoBookings(customerId: string = DEMO_CUSTOMER_ID): BookingRecord[] {
  try {
    const raw = window.localStorage.getItem(DEMO_BOOKINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as BookingRecord[]).filter(
      (record) => !customerId || record.customerId === customerId
    );
  } catch {
    return [];
  }
}

export function persistDemoBooking(record: BookingRecord): BookingRecord[] {
  const existing = loadDemoBookings('');
  const normalizedRecord: BookingRecord = {
    ...record,
    statusHistory:
      record.statusHistory && record.statusHistory.length > 0
        ? record.statusHistory
        : [
            {
              status: record.status,
              timestamp: record.createdAt,
              note: 'Booking submitted and awaiting confirmation.',
            },
          ],
  };
  const updated = [normalizedRecord, ...existing];
  saveBookingsToStorage(updated);
  return updated.filter((item) => item.customerId === record.customerId);
}

export function findDemoBookingById(bookingId: string): BookingRecord | null {
  const normalized = bookingId.trim().toUpperCase();
  if (!normalized) return null;
  const all = loadDemoBookings('');
  return all.find((item) => item.id.toUpperCase() === normalized) ?? null;
}

export function getAssignedTechnicianDetails(booking: BookingRecord): {
  id?: string;
  name: string;
  initials: string;
  specialization: string;
  avatarUrl?: string;
  rating?: number;
  skills: string[];
  isSampleData: boolean;
} | null {
  if (!booking.assignedTechnicianName && !booking.assignedTechnicianId) {
    return null;
  }

  const matchedProfile = booking.assignedTechnicianId
    ? SAMPLE_TECHNICIANS.find((t) => t.id === booking.assignedTechnicianId)
    : undefined;

  const name = booking.assignedTechnicianName || matchedProfile?.name || 'Assigned Specialist';
  const initials =
    matchedProfile?.initials ||
    name
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

  return {
    id: booking.assignedTechnicianId || matchedProfile?.id,
    name,
    initials,
    specialization:
      booking.assignedTechnicianSpecialization ||
      matchedProfile?.specialization ||
      `${booking.categoryName} Specialist`,
    avatarUrl: booking.assignedTechnicianAvatarUrl || matchedProfile?.avatarUrl,
    rating: booking.assignedTechnicianRating ?? matchedProfile?.rating,
    skills:
      booking.assignedTechnicianSkills && booking.assignedTechnicianSkills.length > 0
        ? booking.assignedTechnicianSkills
        : matchedProfile?.skills ?? [booking.categoryName],
    isSampleData: matchedProfile?.isSampleData ?? true,
  };
}

export function buildCancelledBookingUpdate(
  target: BookingRecord,
  reason: string
): { update?: Partial<BookingRecord>; error?: string } {
  if (!canCancelBooking(target.status)) {
    return {
      error: `Bookings with status "${target.status}" cannot be cancelled.`,
    };
  }
  const trimmedReason = reason.trim();
  if (trimmedReason.length < 3) {
    return {
      error: 'Please provide a reason for cancelling this booking.',
    };
  }

  const nowIso = new Date().toISOString();
  const baseHistory =
    target.statusHistory && target.statusHistory.length > 0
      ? target.statusHistory
      : [{ status: 'Pending Confirmation' as const, timestamp: target.createdAt }];

  return {
    update: {
      status: 'Cancelled',
      cancellationReason: trimmedReason,
      cancelledAt: nowIso,
      statusHistory: [
        ...baseHistory,
        {
          status: 'Cancelled',
          timestamp: nowIso,
          note: trimmedReason,
        },
      ],
      updatedAt: nowIso,
    },
  };
}

export function buildRescheduledBookingUpdate(
  target: BookingRecord,
  requestedDate: string,
  requestedTimeSlot: string,
  note = ''
): { update?: Partial<BookingRecord>; error?: string } {
  if (!canRescheduleBooking(target.status)) {
    return {
      error: `Bookings with status "${target.status}" cannot be rescheduled.`,
    };
  }
  if (!requestedDate || requestedDate < getTodayLocalIsoDate()) {
    return {
      error: 'Reschedule date cannot be in the past.',
    };
  }
  if (!requestedTimeSlot) {
    return {
      error: 'Please select a new available time slot.',
    };
  }

  const nowIso = new Date().toISOString();
  const baseHistory =
    target.statusHistory && target.statusHistory.length > 0
      ? target.statusHistory
      : [{ status: 'Pending Confirmation' as const, timestamp: target.createdAt }];

  return {
    update: {
      bookingDate: requestedDate,
      timeSlot: requestedTimeSlot,
      status: 'Rescheduled',
      rescheduleRequest: {
        requestedDate,
        requestedTimeSlot,
        note: note.trim() || undefined,
        requestedAt: nowIso,
        status: 'Pending Review',
      },
      statusHistory: [
        ...baseHistory,
        {
          status: 'Rescheduled',
          timestamp: nowIso,
          note: `Rescheduled to ${formatReadableDate(requestedDate)} (${requestedTimeSlot})`,
        },
      ],
      updatedAt: nowIso,
    },
  };
}

export function cancelDemoBooking(
  bookingId: string,
  reason: string,
  customerId: string = DEMO_CUSTOMER_ID
): { bookings: BookingRecord[]; error?: string } {
  const existing = loadDemoBookings('');
  const target = existing.find((item) => item.id === bookingId);

  if (!target) {
    return {
      bookings: existing.filter((i) => i.customerId === customerId),
      error: 'Booking record not found.',
    };
  }

  const built = buildCancelledBookingUpdate(target, reason);
  if (built.error || !built.update) {
    return {
      bookings: existing.filter((i) => i.customerId === customerId),
      error: built.error,
    };
  }

  const updated = existing.map((item) =>
    item.id === bookingId ? { ...item, ...built.update } : item
  );
  saveBookingsToStorage(updated);
  return { bookings: updated.filter((i) => i.customerId === customerId) };
}

export function requestDemoReschedule(
  bookingId: string,
  requestedDate: string,
  requestedTimeSlot: string,
  note = '',
  customerId: string = DEMO_CUSTOMER_ID
): { bookings: BookingRecord[]; error?: string } {
  const existing = loadDemoBookings('');
  const target = existing.find((item) => item.id === bookingId);

  if (!target) {
    return {
      bookings: existing.filter((i) => i.customerId === customerId),
      error: 'Booking record not found.',
    };
  }

  const built = buildRescheduledBookingUpdate(
    target,
    requestedDate,
    requestedTimeSlot,
    note
  );
  if (built.error || !built.update) {
    return {
      bookings: existing.filter((i) => i.customerId === customerId),
      error: built.error,
    };
  }

  const updated = existing.map((item) =>
    item.id === bookingId ? { ...item, ...built.update } : item
  );
  saveBookingsToStorage(updated);
  return { bookings: updated.filter((i) => i.customerId === customerId) };
}

export function submitDemoBookingReview(
  bookingId: string,
  rating: number,
  comment: string,
  customerId: string = DEMO_CUSTOMER_ID
): { bookings: BookingRecord[]; error?: string } {
  const existing = loadDemoBookings('');
  const target = existing.find((item) => item.id === bookingId);

  if (!target || target.status !== 'Completed') {
    return {
      bookings: existing.filter((i) => i.customerId === customerId),
      error: 'Only completed bookings can be reviewed.',
    };
  }
  if (rating < 1 || rating > 5) {
    return {
      bookings: existing.filter((i) => i.customerId === customerId),
      error: 'Please select a star rating between 1 and 5.',
    };
  }

  const nowIso = new Date().toISOString();
  const updated = existing.map((item) =>
    item.id === bookingId
      ? {
          ...item,
          reviewSubmitted: {
            rating,
            comment: comment.trim(),
            submittedAt: nowIso,
          },
          updatedAt: nowIso,
        }
      : item
  );
  saveBookingsToStorage(updated);
  return { bookings: updated.filter((i) => i.customerId === customerId) };
}

export function loadAllDemoBookings(): BookingRecord[] {
  return loadDemoBookings('');
}

/**
 * Technician Job Lifecycle Actions
 * --------------------------------
 * Strictly enforces technician ownership (booking.assignedTechnicianId === technicianId).
 * Every mutation updates both the booking record and its statusHistory so
 * Customer Dashboard, My Bookings, and Booking Tracking reflect changes immediately.
 */
export function technicianAcceptJob(
  bookingId: string,
  technicianId: string
): { allBookings: BookingRecord[]; error?: string } {
  const existing = loadDemoBookings('');
  const target = existing.find((item) => item.id === bookingId);

  if (!target) {
    return { allBookings: existing, error: 'Assigned booking record not found.' };
  }
  if (target.assignedTechnicianId !== technicianId) {
    return {
      allBookings: existing,
      error: 'Permission denied: you can only manage jobs assigned to your technician account.',
    };
  }
  if (
    target.status === 'Completed' ||
    target.status === 'Cancelled' ||
    target.status === 'Rejected'
  ) {
    return {
      allBookings: existing,
      error: `Cannot accept a booking that is already "${target.status}".`,
    };
  }

  const nowIso = new Date().toISOString();
  const updated = existing.map((item) => {
    if (item.id !== bookingId) return item;
    const baseHistory =
      item.statusHistory && item.statusHistory.length > 0
        ? [...item.statusHistory]
        : [{ status: 'Pending Confirmation' as const, timestamp: item.createdAt }];

    const hasConfirmed = baseHistory.some((entry) => entry.status === 'Confirmed');
    if (!hasConfirmed) {
      baseHistory.push({
        status: 'Confirmed',
        timestamp: nowIso,
        note: 'Booking confirmed for scheduled visit.',
      });
    }
    baseHistory.push({
      status: 'Assigned',
      timestamp: nowIso,
      note: `${item.assignedTechnicianName ?? 'Assigned technician'} accepted the job.`,
    });

    return {
      ...item,
      status: 'Assigned' as const,
      technicianAcceptedAt: nowIso,
      statusHistory: baseHistory,
      updatedAt: nowIso,
    };
  });

  saveBookingsToStorage(updated);
  return { allBookings: updated };
}

export function technicianRejectJob(
  bookingId: string,
  technicianId: string,
  reason: string
): { allBookings: BookingRecord[]; error?: string } {
  const existing = loadDemoBookings('');
  const target = existing.find((item) => item.id === bookingId);

  if (!target) {
    return { allBookings: existing, error: 'Assigned booking record not found.' };
  }
  if (target.assignedTechnicianId !== technicianId) {
    return {
      allBookings: existing,
      error: 'Permission denied: you can only manage jobs assigned to your technician account.',
    };
  }
  if (
    target.status === 'In Progress' ||
    target.status === 'Completed' ||
    target.status === 'Cancelled' ||
    target.status === 'Rejected'
  ) {
    return {
      allBookings: existing,
      error: `Jobs with status "${target.status}" cannot be rejected.`,
    };
  }
  const trimmedReason = reason.trim();
  if (trimmedReason.length < 4) {
    return {
      allBookings: existing,
      error: 'Please provide a clear reason before rejecting this job.',
    };
  }

  const nowIso = new Date().toISOString();
  const updated = existing.map((item) => {
    if (item.id !== bookingId) return item;
    const baseHistory =
      item.statusHistory && item.statusHistory.length > 0
        ? [...item.statusHistory]
        : [{ status: 'Pending Confirmation' as const, timestamp: item.createdAt }];

    baseHistory.push({
      status: 'Rejected',
      timestamp: nowIso,
      note: trimmedReason,
    });

    return {
      ...item,
      status: 'Rejected' as const,
      rejectionReason: trimmedReason,
      statusHistory: baseHistory,
      updatedAt: nowIso,
    };
  });

  saveBookingsToStorage(updated);
  return { allBookings: updated };
}

export function technicianUpdateJobStatus(
  bookingId: string,
  technicianId: string,
  nextStatus: 'On The Way' | 'In Progress' | 'Completed',
  note = ''
): { allBookings: BookingRecord[]; error?: string } {
  const existing = loadDemoBookings('');
  const target = existing.find((item) => item.id === bookingId);

  if (!target) {
    return { allBookings: existing, error: 'Assigned booking record not found.' };
  }
  if (target.assignedTechnicianId !== technicianId) {
    return {
      allBookings: existing,
      error: 'Permission denied: you can only update jobs assigned to your technician account.',
    };
  }
  if (
    target.status === 'Cancelled' ||
    target.status === 'Rejected' ||
    target.status === 'Completed'
  ) {
    return {
      allBookings: existing,
      error: `Cannot change status of a "${target.status}" booking.`,
    };
  }

  const validTransitions: Record<
    'On The Way' | 'In Progress' | 'Completed',
    BookingStatus[]
  > = {
    'On The Way': ['Assigned'],
    'In Progress': ['Assigned', 'On The Way'],
    Completed: ['In Progress'],
  };

  if (!validTransitions[nextStatus].includes(target.status)) {
    return {
      allBookings: existing,
      error: `Please advance the job sequentially before marking it "${nextStatus}".`,
    };
  }

  const defaultNotes: Record<'On The Way' | 'In Progress' | 'Completed', string> = {
    'On The Way': `${target.assignedTechnicianName ?? 'Technician'} is traveling to the service location.`,
    'In Progress': `${target.assignedTechnicianName ?? 'Technician'} arrived and started work on site.`,
    Completed: `Service completed by ${target.assignedTechnicianName ?? 'Technician'}.`,
  };

  const nowIso = new Date().toISOString();
  const updated = existing.map((item) => {
    if (item.id !== bookingId) return item;
    const baseHistory =
      item.statusHistory && item.statusHistory.length > 0
        ? [...item.statusHistory]
        : [{ status: 'Pending Confirmation' as const, timestamp: item.createdAt }];

    baseHistory.push({
      status: nextStatus,
      timestamp: nowIso,
      note: note.trim() || defaultNotes[nextStatus],
    });

    return {
      ...item,
      status: nextStatus,
      completedAt: nextStatus === 'Completed' ? nowIso : item.completedAt,
      statusHistory: baseHistory,
      updatedAt: nowIso,
    };
  });

  saveBookingsToStorage(updated);
  return { allBookings: updated };
}

export function getDefaultCustomerProfile(): CustomerProfile {
  return {
    id: DEMO_CUSTOMER_ID,
    name: 'FIXORA Customer',
    phone: '',
    email: 'customer.demo@fixora.local',
    city: DEFAULT_CITY,
    address: '',
    authMode: IS_FIREBASE_BOOKING_CONFIGURED ? 'firebase-auth' : 'demo-local',
    updatedAt: new Date().toISOString(),
  };
}

export function loadCustomerProfile(): CustomerProfile {
  try {
    const raw = window.localStorage.getItem(DEMO_PROFILE_STORAGE_KEY);
    if (!raw) return getDefaultCustomerProfile();
    const parsed = JSON.parse(raw) as Partial<CustomerProfile>;
    const fallback = getDefaultCustomerProfile();
    return {
      ...fallback,
      ...parsed,
      id: parsed.id || fallback.id,
      city: parsed.city || DEFAULT_CITY,
      authMode: IS_FIREBASE_BOOKING_CONFIGURED ? 'firebase-auth' : 'demo-local',
    };
  } catch {
    return getDefaultCustomerProfile();
  }
}

export function saveCustomerProfile(profile: CustomerProfile): CustomerProfile {
  const normalized: CustomerProfile = {
    ...profile,
    name: profile.name.trim(),
    phone: profile.phone.trim(),
    email: profile.email.trim(),
    city: profile.city || DEFAULT_CITY,
    address: profile.address.trim(),
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(DEMO_PROFILE_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage error; React state remains updated
  }
  return normalized;
}

/**
 * Validates Pakistani mobile/landline phone formats:
 * e.g. 0303-2208208, 03032208208, +92 303 2208208, 040-1234567
 */
export function isValidPhoneNumber(phone: string): boolean {
  const cleaned = phone.replace(/[\s()-]/g, '');
  return /^((\+92|0092|92)3\d{9}|03\d{9}|0\d{9,10})$/.test(cleaned);
}

export function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}
