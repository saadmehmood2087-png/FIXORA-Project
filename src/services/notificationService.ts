import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AppNotification,
  BookingRecord,
  BookingStatus,
  NotificationTargetView,
  NotificationType,
  TechnicianAccount,
  UserRole,
} from '../types';
import {
  getFirebaseAuth,
  getFirebaseDb,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from './firebase';
import { formatBookingServicesSummary } from './bookingStore';

const NOTIFICATIONS_COLLECTION = 'notifications';
const MAX_TITLE_LENGTH = 120;
const MAX_MESSAGE_LENGTH = 400;

function generateNotificationId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `notif_${Date.now()}_${rand}`;
}

function clampText(value: string, maxLength: number): string {
  const trimmed = value.trim();
  return trimmed.length > maxLength ? `${trimmed.slice(0, maxLength - 1)}…` : trimmed;
}

function normalizeNotificationDoc(
  docId: string,
  raw: Record<string, unknown>
): AppNotification | null {
  const recipientId = typeof raw.recipientId === 'string' ? raw.recipientId : '';
  const recipientRole = raw.recipientRole;
  const title = typeof raw.title === 'string' ? raw.title : '';
  const message = typeof raw.message === 'string' ? raw.message : '';
  const createdAt =
    typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString();

  if (
    !recipientId ||
    (recipientRole !== 'customer' &&
      recipientRole !== 'technician' &&
      recipientRole !== 'admin') ||
    !title
  ) {
    return null;
  }

  const targetView: NotificationTargetView =
    raw.targetView === 'admin-dashboard' ||
    raw.targetView === 'technician-portal' ||
    raw.targetView === 'my-bookings'
      ? raw.targetView
      : recipientRole === 'admin'
      ? 'admin-dashboard'
      : recipientRole === 'technician'
      ? 'technician-portal'
      : 'my-bookings';

  const type: NotificationType =
    raw.type === 'booking_submitted' ||
    raw.type === 'booking_confirmed' ||
    raw.type === 'technician_assigned' ||
    raw.type === 'booking_status_changed' ||
    raw.type === 'booking_completed' ||
    raw.type === 'booking_cancelled' ||
    raw.type === 'job_assigned'
      ? raw.type
      : 'booking_status_changed';

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : docId,
    recipientId,
    recipientRole,
    type,
    title,
    message,
    bookingId: typeof raw.bookingId === 'string' && raw.bookingId ? raw.bookingId : undefined,
    serviceTitle:
      typeof raw.serviceTitle === 'string' && raw.serviceTitle
        ? raw.serviceTitle
        : undefined,
    targetView,
    isRead: raw.isRead === true,
    readAt: typeof raw.readAt === 'string' ? raw.readAt : undefined,
    actorId: typeof raw.actorId === 'string' ? raw.actorId : '',
    createdAt,
  };
}

export interface CreateNotificationInput {
  recipientId: string;
  recipientRole: UserRole;
  type: NotificationType;
  title: string;
  message: string;
  bookingId?: string;
  serviceTitle?: string;
  targetView: NotificationTargetView;
}

/**
 * Persists a validated notification document in Firestore `/notifications/{id}`.
 * Requires an active authenticated Firebase user and stamps `actorId` from `auth.currentUser.uid`.
 */
export async function createNotificationInFirestore(
  input: CreateNotificationInput
): Promise<AppNotification | null> {
  if (!isFirebaseConfigured) return null;
  const db = getFirebaseDb();
  const auth = getFirebaseAuth();
  const currentUser = auth?.currentUser;

  if (!db || !currentUser || !input.recipientId.trim()) {
    return null;
  }

  const id = generateNotificationId();
  const nowIso = new Date().toISOString();
  const record: AppNotification = {
    id,
    recipientId: input.recipientId.trim(),
    recipientRole: input.recipientRole,
    type: input.type,
    title: clampText(input.title, MAX_TITLE_LENGTH),
    message: clampText(input.message, MAX_MESSAGE_LENGTH),
    ...(input.bookingId ? { bookingId: input.bookingId.trim() } : {}),
    ...(input.serviceTitle
      ? { serviceTitle: clampText(input.serviceTitle, 120) }
      : {}),
    targetView: input.targetView,
    isRead: false,
    actorId: currentUser.uid,
    createdAt: nowIso,
  };

  const path = `${NOTIFICATIONS_COLLECTION}/${id}`;
  try {
    await setDoc(doc(db, NOTIFICATIONS_COLLECTION, id), record);
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Real-time subscription strictly scoped to the authenticated user & verified role.
 * - Customers receive only notifications where `recipientId == uid` and `recipientRole == 'customer'`.
 * - Technicians receive only notifications where `recipientId == uid` and `recipientRole == 'technician'`.
 * - Verified Admins receive notifications where `recipientRole == 'admin'` (addressed to `'admin'` or their UID).
 * Uses single-field queries and client-side sorting to avoid requiring manual composite indexes.
 */
export function subscribeToUserNotifications(
  uid: string,
  role: UserRole,
  roleVerified: boolean,
  onNotifications: (items: AppNotification[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const db = getFirebaseDb();
  if (!isFirebaseConfigured || !db || !uid || !roleVerified) {
    onNotifications([]);
    return () => {};
  }

  const notificationsQuery =
    role === 'admin'
      ? query(
          collection(db, NOTIFICATIONS_COLLECTION),
          where('recipientRole', '==', 'admin')
        )
      : query(
          collection(db, NOTIFICATIONS_COLLECTION),
          where('recipientId', '==', uid)
        );

  return onSnapshot(
    notificationsQuery,
    (snapshot) => {
      const items: AppNotification[] = [];
      for (const docSnap of snapshot.docs) {
        const normalized = normalizeNotificationDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        );
        if (!normalized) continue;

        // Defense-in-depth client-side recipient & role isolation
        if (role === 'admin') {
          if (
            normalized.recipientRole === 'admin' &&
            (normalized.recipientId === 'admin' || normalized.recipientId === uid)
          ) {
            items.push(normalized);
          }
        } else if (normalized.recipientId === uid && normalized.recipientRole === role) {
          items.push(normalized);
        }
      }

      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onNotifications(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, NOTIFICATIONS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

/**
 * Marks a single notification as read in Firestore.
 * Only modifies `isRead` and `readAt` to satisfy strict Firestore security rules.
 */
export async function markNotificationAsReadInFirestore(
  notificationId: string
): Promise<void> {
  const db = getFirebaseDb();
  if (!isFirebaseConfigured || !db || !notificationId) return;

  const path = `${NOTIFICATIONS_COLLECTION}/${notificationId}`;
  try {
    await updateDoc(doc(db, NOTIFICATIONS_COLLECTION, notificationId), {
      isRead: true,
      readAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Marks all unread notifications belonging to the active user as read in a Firestore batch.
 */
export async function markAllNotificationsAsReadInFirestore(
  unreadIds: string[]
): Promise<void> {
  const db = getFirebaseDb();
  if (!isFirebaseConfigured || !db || unreadIds.length === 0) return;

  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);
  for (const id of unreadIds.slice(0, 450)) {
    batch.update(doc(db, NOTIFICATIONS_COLLECTION, id), {
      isRead: true,
      readAt: nowIso,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, NOTIFICATIONS_COLLECTION);
  }
}

/* ============================================================================
 * DOMAIN NOTIFICATION DISPATCH HELPERS (CALLED ONLY AFTER ACTION SUCCEEDS)
 * ========================================================================== */

export async function dispatchBookingSubmittedNotifications(
  booking: BookingRecord
): Promise<void> {
  const tasks: Promise<AppNotification | null>[] = [];
  const serviceSummary = formatBookingServicesSummary(booking);

  if (booking.customerId && booking.customerId !== 'guest-demo') {
    tasks.push(
      createNotificationInFirestore({
        recipientId: booking.customerId,
        recipientRole: 'customer',
        type: 'booking_submitted',
        title: 'Booking Submitted',
        message: `Your booking ${booking.id} for ${serviceSummary} has been submitted and is awaiting confirmation.`,
        bookingId: booking.id,
        serviceTitle: serviceSummary,
        targetView: 'my-bookings',
      })
    );
  }

  tasks.push(
    createNotificationInFirestore({
      recipientId: 'admin',
      recipientRole: 'admin',
      type: 'booking_submitted',
      title: 'New Booking Submitted',
      message: `${booking.customerName} booked ${serviceSummary} (${booking.id}) in ${booking.city}.`,
      bookingId: booking.id,
      serviceTitle: serviceSummary,
      targetView: 'admin-dashboard',
    })
  );

  await Promise.allSettled(tasks);
}

export async function dispatchBookingStatusNotifications(params: {
  booking: BookingRecord;
  nextStatus: BookingStatus;
  note?: string;
  actorRole: UserRole;
  actorName?: string;
}): Promise<void> {
  const { booking, nextStatus, note, actorRole, actorName } = params;
  const tasks: Promise<AppNotification | null>[] = [];
  const serviceSummary = formatBookingServicesSummary(booking);

  let type: NotificationType = 'booking_status_changed';
  let title = 'Booking Status Updated';
  let customerMessage = `Your booking ${booking.id} (${serviceSummary}) is now ${nextStatus}.`;

  if (nextStatus === 'Confirmed') {
    type = 'booking_confirmed';
    title = 'Booking Confirmed';
    customerMessage = `Your booking ${booking.id} for ${serviceSummary} has been confirmed.`;
  } else if (nextStatus === 'Completed') {
    type = 'booking_completed';
    title = 'Booking Completed';
    customerMessage = `Your booking ${booking.id} for ${serviceSummary} has been completed. You can now leave a review.`;
  } else if (nextStatus === 'Cancelled') {
    type = 'booking_cancelled';
    title = 'Booking Cancelled';
    customerMessage = `Your booking ${booking.id} for ${serviceSummary} has been cancelled.${
      note?.trim() ? ` Reason: ${note.trim()}` : ''
    }`;
  } else if (actorRole === 'technician' && actorName) {
    customerMessage = `${actorName} updated your booking ${booking.id} (${serviceSummary}) to ${nextStatus}.`;
  }

  if (booking.customerId && booking.customerId !== 'guest-demo') {
    tasks.push(
      createNotificationInFirestore({
        recipientId: booking.customerId,
        recipientRole: 'customer',
        type,
        title,
        message: customerMessage,
        bookingId: booking.id,
        serviceTitle: serviceSummary,
        targetView: 'my-bookings',
      })
    );
  }

  if (actorRole === 'customer' && nextStatus === 'Cancelled') {
    tasks.push(
      createNotificationInFirestore({
        recipientId: 'admin',
        recipientRole: 'admin',
        type: 'booking_cancelled',
        title: 'Booking Cancelled by Customer',
        message: `${booking.customerName} cancelled booking ${booking.id} (${serviceSummary}).`,
        bookingId: booking.id,
        serviceTitle: serviceSummary,
        targetView: 'admin-dashboard',
      })
    );
  }

  await Promise.allSettled(tasks);
}

export async function dispatchTechnicianAssignedNotifications(
  booking: BookingRecord,
  technician: TechnicianAccount
): Promise<void> {
  const tasks: Promise<AppNotification | null>[] = [];
  const serviceSummary = formatBookingServicesSummary(booking);

  if (booking.customerId && booking.customerId !== 'guest-demo') {
    tasks.push(
      createNotificationInFirestore({
        recipientId: booking.customerId,
        recipientRole: 'customer',
        type: 'technician_assigned',
        title: 'Technician Assigned',
        message: `${technician.fullName} has been assigned to your booking ${booking.id} (${serviceSummary}).`,
        bookingId: booking.id,
        serviceTitle: serviceSummary,
        targetView: 'my-bookings',
      })
    );
  }

  if (technician.id) {
    tasks.push(
      createNotificationInFirestore({
        recipientId: technician.id,
        recipientRole: 'technician',
        type: 'job_assigned',
        title: 'New Job Assigned',
        message: `You have been assigned booking ${booking.id}: ${serviceSummary} for ${booking.customerName} in ${booking.city}.`,
        bookingId: booking.id,
        serviceTitle: serviceSummary,
        targetView: 'technician-portal',
      })
    );
  }

  await Promise.allSettled(tasks);
}

export function formatNotificationDateTime(isoString: string): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) {
    const timeStr = date.toLocaleTimeString('en-PK', {
      hour: 'numeric',
      minute: '2-digit',
    });
    return `${diffHours}h ago · ${timeStr}`;
  }

  return date.toLocaleString('en-PK', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}
