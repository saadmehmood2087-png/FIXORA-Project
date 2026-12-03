import { BookingPaymentStatus, BookingRecord } from '../types';
import { getFirebaseAuth } from './firebase';

export interface SafepayReadinessResponse {
  configured: boolean;
  ready: boolean;
  environment: 'sandbox' | 'production';
  merchantApiKeyConfigured: boolean;
  secretKeyConfigured: boolean;
  webhookSecretConfigured: boolean;
  firebaseAdminConfigured: boolean;
  missingRequirements: string[];
}

export interface SafepaySessionResponse {
  checkoutUrl: string;
  tracker: string;
  bookingId: string;
  amountPkr: number;
  currency: 'PKR';
  environment: 'sandbox' | 'production';
}

export interface BookingPaymentStatusResponse {
  bookingId: string;
  serviceTitle: string;
  estimatedPricePkr: number;
  bookingStatus: string;
  paymentMethod: 'cash-after-service' | 'online-payment';
  paymentStatus: BookingPaymentStatus;
  paymentProvider?: string;
  safepayTracker?: string;
  safepayReference?: string;
  paidAt?: string;
  paymentFailureReason?: string;
  updatedAt?: string;
}

async function getCurrentFirebaseIdToken(): Promise<string> {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) {
    throw new Error('Please sign in to your FIXORA account before paying online.');
  }
  return user.getIdToken();
}

export async function fetchSafepayReadinessStatus(): Promise<SafepayReadinessResponse> {
  const res = await fetch('/api/payments/safepay/status', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const payload = (await res.json().catch(() => null)) as SafepayReadinessResponse | null;
  if (!res.ok || !payload) {
    return {
      configured: false,
      ready: false,
      environment: 'sandbox',
      merchantApiKeyConfigured: false,
      secretKeyConfigured: false,
      webhookSecretConfigured: false,
      firebaseAdminConfigured: false,
      missingRequirements: ['Payment gateway status endpoint unreachable'],
    };
  }
  return payload;
}

export async function createSafepayCheckoutSession(
  bookingId: string
): Promise<SafepaySessionResponse> {
  const idToken = await getCurrentFirebaseIdToken();
  const res = await fetch('/api/payments/safepay/session', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ bookingId }),
  });

  const payload = (await res.json().catch(() => null)) as
    | (SafepaySessionResponse & { error?: string })
    | { error?: string }
    | null;

  if (!res.ok || !payload || !('checkoutUrl' in payload) || !payload.checkoutUrl) {
    const errMsg =
      payload && 'error' in payload && typeof payload.error === 'string' && payload.error.trim()
        ? payload.error.trim()
        : 'Unable to initialize Safepay payment session.';
    throw new Error(errMsg);
  }

  return payload;
}

export async function fetchBookingPaymentStatus(
  bookingId: string
): Promise<BookingPaymentStatusResponse> {
  const idToken = await getCurrentFirebaseIdToken();
  const res = await fetch(
    `/api/payments/safepay/booking-status/${encodeURIComponent(bookingId)}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
    }
  );
  const payload = (await res.json().catch(() => null)) as
    | (BookingPaymentStatusResponse & { error?: string })
    | { error?: string }
    | null;

  if (!res.ok || !payload || !('bookingId' in payload)) {
    const errMsg =
      payload && 'error' in payload && typeof payload.error === 'string' && payload.error.trim()
        ? payload.error.trim()
        : 'Unable to verify payment status.';
    throw new Error(errMsg);
  }

  return payload;
}

export async function switchBookingToCashAfterService(bookingId: string): Promise<void> {
  const idToken = await getCurrentFirebaseIdToken();
  const res = await fetch('/api/payments/safepay/switch-to-cash', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ bookingId }),
  });
  const payload = (await res.json().catch(() => null)) as { error?: string } | null;
  if (!res.ok) {
    throw new Error(
      payload?.error || 'Unable to switch payment method to Cash After Service.'
    );
  }
}

export function resolveEffectivePaymentStatus(
  booking: Pick<BookingRecord, 'paymentMethod' | 'paymentStatus'>
): BookingPaymentStatus {
  if (booking.paymentStatus === 'paid') return 'paid';
  if (booking.paymentStatus === 'pending') return 'pending';
  if (booking.paymentStatus === 'failed') return 'failed';
  if (booking.paymentStatus === 'cancelled') return 'cancelled';
  return 'unpaid';
}

export function formatPaymentMethodLabel(
  booking: Pick<BookingRecord, 'paymentMethod' | 'paymentProvider'>
): string {
  if (booking.paymentMethod === 'cash-after-service') {
    return 'Cash After Service';
  }
  return booking.paymentProvider === 'safepay'
    ? 'Safepay Online Payment'
    : 'Online Payment (Safepay)';
}
