import {
  AdminReviewStatus,
  BookingRecord,
  ReviewRecord,
} from '../types';
import { IS_FIREBASE_BOOKING_CONFIGURED, loadAllDemoBookings } from './bookingStore';

/**
 * FIXORA Reviews & Ratings Repository (Firestore-Ready Demo Mode)
 * ---------------------------------------------------------------
 * Single source of truth for customer reviews linked to:
 *   - bookingId (1 review per completed booking; duplicates strictly prevented)
 *   - customerId (only the booking's actual customer can create/edit/delete)
 *   - serviceId & serviceTitle
 *   - technicianId & technicianName (when assigned)
 *
 * No fabricated reviews or fake ratings are injected into this store.
 * Ratings and review counts are calculated strictly from actual published reviews.
 */

const DEMO_REVIEWS_STORAGE_KEY = 'fixora_demo_reviews_v1';
const DEMO_BOOKINGS_STORAGE_KEY = 'fixora_demo_bookings_v1';

export const REPORT_REVIEW_REASONS = [
  'Spam or unrelated promotional text',
  'Inappropriate or abusive language',
  'Misleading or inaccurate service claim',
  'Contains private phone number or personal address',
] as const;

/**
 * Privacy-friendly customer display name:
 * "Ayesha Khalid" -> "Ayesha K.", "Saad" -> "Saad"
 */
export function formatPrivacyFriendlyName(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Verified Customer';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

export function formatReviewDate(isoDate?: string): string {
  if (!isoDate) return '';
  const dateObj = new Date(isoDate);
  if (Number.isNaN(dateObj.getTime())) return '';
  return dateObj.toLocaleDateString('en-PK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function saveReviewsToStorage(records: ReviewRecord[]): void {
  try {
    window.localStorage.setItem(DEMO_REVIEWS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Strip large inline base64 photo strings if browser storage quota is exceeded
    const compact = records.map((item) => ({ ...item, photoDataUrl: undefined }));
    try {
      window.localStorage.setItem(DEMO_REVIEWS_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Keep active React state
    }
  }
}

function syncBookingReviewSnapshot(
  bookingId: string,
  review: ReviewRecord | null
): void {
  try {
    const allBookings = loadAllDemoBookings();
    const updated = allBookings.map((b) => {
      if (b.id !== bookingId) return b;
      return {
        ...b,
        reviewSubmitted: review
          ? {
              rating: review.rating,
              comment: review.comment,
              photoDataUrl: review.photoDataUrl,
              photoName: review.photoName,
              submittedAt: review.updatedAt,
            }
          : undefined,
        updatedAt: new Date().toISOString(),
      };
    });
    window.localStorage.setItem(DEMO_BOOKINGS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadReviews(allBookings: BookingRecord[] = []): ReviewRecord[] {
  let stored: ReviewRecord[] = [];
  try {
    const raw = window.localStorage.getItem(DEMO_REVIEWS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        stored = parsed as ReviewRecord[];
      }
    }
  } catch {
    stored = [];
  }

  // Migrate any legacy booking.reviewSubmitted records that are not yet in the reviews store
  const existingBookingIds = new Set(stored.map((r) => r.bookingId));
  const migrated: ReviewRecord[] = [];

  for (const booking of allBookings) {
    if (
      booking.status === 'Completed' &&
      booking.reviewSubmitted &&
      !existingBookingIds.has(booking.id)
    ) {
      migrated.push({
        id: `REV-${booking.id}`,
        bookingId: booking.id,
        customerId: booking.customerId,
        customerName: booking.customerName,
        city: booking.city,
        serviceId: booking.serviceId,
        serviceTitle: booking.serviceTitle,
        categoryId: booking.categoryId,
        technicianId: booking.assignedTechnicianId,
        technicianName: booking.assignedTechnicianName,
        rating: booking.reviewSubmitted.rating,
        comment: booking.reviewSubmitted.comment,
        photoDataUrl: booking.reviewSubmitted.photoDataUrl,
        photoName: booking.reviewSubmitted.photoName,
        status: 'Published',
        createdAt: booking.reviewSubmitted.submittedAt,
        updatedAt: booking.reviewSubmitted.submittedAt,
        storageMode: IS_FIREBASE_BOOKING_CONFIGURED ? 'firestore' : 'demo-local',
      });
    }
  }

  if (migrated.length > 0) {
    const merged = [...migrated, ...stored];
    saveReviewsToStorage(merged);
    return merged;
  }

  return stored;
}

export interface CreateReviewInput {
  booking: BookingRecord;
  actingCustomerId: string;
  rating: number;
  comment: string;
  photoDataUrl?: string;
  photoName?: string;
}

/**
 * Creates a verified customer review.
 * Strict rules enforced:
 * 1. Booking must belong to the acting customer.
 * 2. Booking status must be 'Completed'.
 * 3. Duplicate reviews for the same bookingId are prevented.
 */
export function createCustomerReview(input: CreateReviewInput): {
  reviews: ReviewRecord[];
  created?: ReviewRecord;
  error?: string;
} {
  const existing = loadReviews();

  if (input.booking.customerId !== input.actingCustomerId) {
    return {
      reviews: existing,
      error: 'Only the customer who placed this booking can submit a review for it.',
    };
  }
  if (input.booking.status !== 'Completed') {
    return {
      reviews: existing,
      error: 'Reviews can only be submitted after your booking is marked Completed.',
    };
  }
  if (existing.some((r) => r.bookingId === input.booking.id)) {
    return {
      reviews: existing,
      error: 'You have already submitted a review for this booking. Edit it from My Reviews instead.',
    };
  }
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    return {
      reviews: existing,
      error: 'Please select a star rating between 1 and 5.',
    };
  }
  const trimmedComment = input.comment.trim();
  if (trimmedComment.length < 10) {
    return {
      reviews: existing,
      error: 'Please write at least 10 characters of feedback about your service.',
    };
  }

  const nowIso = new Date().toISOString();
  const newReview: ReviewRecord = {
    id: `REV-${Date.now().toString(36).toUpperCase()}`,
    bookingId: input.booking.id,
    customerId: input.booking.customerId,
    customerName: input.booking.customerName,
    city: input.booking.city,
    serviceId: input.booking.serviceId,
    serviceTitle: input.booking.serviceTitle,
    categoryId: input.booking.categoryId,
    technicianId: input.booking.assignedTechnicianId,
    technicianName: input.booking.assignedTechnicianName,
    rating: input.rating,
    comment: trimmedComment,
    photoDataUrl: input.photoDataUrl,
    photoName: input.photoName,
    status: 'Published',
    reported: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    storageMode: IS_FIREBASE_BOOKING_CONFIGURED ? 'firestore' : 'demo-local',
  };

  const updated = [newReview, ...existing];
  saveReviewsToStorage(updated);
  syncBookingReviewSnapshot(input.booking.id, newReview);
  return { reviews: updated, created: newReview };
}

export function canCustomerEditReview(
  review: ReviewRecord,
  actingCustomerId: string
): boolean {
  return review.customerId === actingCustomerId && review.status !== 'Hidden';
}

export function updateCustomerReview(
  reviewId: string,
  actingCustomerId: string,
  updates: {
    rating: number;
    comment: string;
    photoDataUrl?: string;
    photoName?: string;
  }
): { reviews: ReviewRecord[]; error?: string } {
  const existing = loadReviews();
  const target = existing.find((r) => r.id === reviewId);

  if (!target) {
    return { reviews: existing, error: 'Review not found.' };
  }
  if (target.customerId !== actingCustomerId) {
    return { reviews: existing, error: 'You can only edit your own reviews.' };
  }
  if (target.status === 'Hidden') {
    return {
      reviews: existing,
      error: 'This review has been hidden by FIXORA moderation and cannot be edited.',
    };
  }
  if (!Number.isInteger(updates.rating) || updates.rating < 1 || updates.rating > 5) {
    return { reviews: existing, error: 'Please select a star rating between 1 and 5.' };
  }
  const trimmed = updates.comment.trim();
  if (trimmed.length < 10) {
    return {
      reviews: existing,
      error: 'Please write at least 10 characters of feedback.',
    };
  }

  const nowIso = new Date().toISOString();
  let updatedTarget: ReviewRecord | null = null;
  const updatedList = existing.map((item) => {
    if (item.id !== reviewId) return item;
    updatedTarget = {
      ...item,
      rating: updates.rating,
      comment: trimmed,
      photoDataUrl: updates.photoDataUrl,
      photoName: updates.photoName,
      updatedAt: nowIso,
    };
    return updatedTarget;
  });

  saveReviewsToStorage(updatedList);
  if (updatedTarget) {
    syncBookingReviewSnapshot((updatedTarget as ReviewRecord).bookingId, updatedTarget);
  }
  return { reviews: updatedList };
}

export function deleteCustomerReview(
  reviewId: string,
  actingCustomerId: string
): { reviews: ReviewRecord[]; error?: string } {
  const existing = loadReviews();
  const target = existing.find((r) => r.id === reviewId);

  if (!target) {
    return { reviews: existing, error: 'Review not found.' };
  }
  if (target.customerId !== actingCustomerId) {
    return { reviews: existing, error: 'You can only delete your own reviews.' };
  }

  const updated = existing.filter((item) => item.id !== reviewId);
  saveReviewsToStorage(updated);
  syncBookingReviewSnapshot(target.bookingId, null);
  return { reviews: updated };
}

export function reportReview(
  reviewId: string,
  reason: string
): { reviews: ReviewRecord[]; error?: string } {
  const existing = loadReviews();
  const target = existing.find((r) => r.id === reviewId);
  if (!target) {
    return { reviews: existing, error: 'Review not found.' };
  }
  const trimmedReason = reason.trim();
  if (trimmedReason.length < 4) {
    return { reviews: existing, error: 'Please select or enter a report reason.' };
  }

  const nowIso = new Date().toISOString();
  const updated = existing.map((item) =>
    item.id === reviewId
      ? {
          ...item,
          reported: true,
          reportReason: trimmedReason,
          reportedAt: nowIso,
          status: 'Flagged' as AdminReviewStatus,
          updatedAt: nowIso,
        }
      : item
  );
  saveReviewsToStorage(updated);
  return { reviews: updated };
}

export function adminModerateReview(
  reviewId: string,
  status: AdminReviewStatus,
  moderationNote?: string
): ReviewRecord[] {
  const existing = loadReviews();
  const nowIso = new Date().toISOString();
  const updated = existing.map((item) => {
    if (item.id !== reviewId) return item;
    return {
      ...item,
      status,
      reported: status === 'Published' ? false : item.reported,
      moderationNote: moderationNote !== undefined ? moderationNote.trim() : item.moderationNote,
      updatedAt: nowIso,
    };
  });
  saveReviewsToStorage(updated);
  return updated;
}

export function adminDeleteReview(reviewId: string): ReviewRecord[] {
  const existing = loadReviews();
  const target = existing.find((r) => r.id === reviewId);
  const updated = existing.filter((item) => item.id !== reviewId);
  saveReviewsToStorage(updated);
  if (target) {
    syncBookingReviewSnapshot(target.bookingId, null);
  }
  return updated;
}

/**
 * Computes real average rating, total count, and 1–5 star distribution
 * strictly from actual Published reviews.
 */
export function calculateReviewStats(reviews: ReviewRecord[]): {
  totalReviews: number;
  averageRating: number | null;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
} {
  const published = reviews.filter((r) => r.status === 'Published');
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  if (published.length === 0) {
    return { totalReviews: 0, averageRating: null, distribution };
  }

  let sum = 0;
  for (const rev of published) {
    const clamped = Math.min(5, Math.max(1, Math.round(rev.rating))) as 1 | 2 | 3 | 4 | 5;
    distribution[clamped] += 1;
    sum += rev.rating;
  }

  return {
    totalReviews: published.length,
    averageRating: Number((sum / published.length).toFixed(1)),
    distribution,
  };
}
