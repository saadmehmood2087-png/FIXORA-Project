import crypto from 'crypto';
import type { Request } from 'express';
import { getFirebaseAdminAuth, getFirebaseAdminDb } from './firebaseAdmin';

export type SafepayEnvironment = 'sandbox' | 'production';
export type ServerPaymentStatus = 'unpaid' | 'pending' | 'paid' | 'failed' | 'cancelled';

const BOOKINGS_COLLECTION = 'bookings';
const SERVICES_COLLECTION = 'services';
const PAYMENT_EVENTS_COLLECTION = 'payment_events';
const NOTIFICATIONS_COLLECTION = 'notifications';
const WEBHOOK_TIMESTAMP_TOLERANCE_MS = 5 * 60 * 1000;

/**
 * Authoritative PKR starting prices matching FIXORA's official service catalog.
 * Payment sessions strictly validate amounts against this server-side catalog
 * (and optional Firestore `/services/{id}` records), never trusting client-submitted prices.
 */
const AUTHORITATIVE_SERVICE_PRICES_PKR: Record<string, number> = {
  'srv-ac-service': 2500,
  'srv-electrical-inspection': 1500,
  'srv-plumbing-leak': 1400,
  'srv-solar-maintenance': 3500,
  'srv-cctv-setup': 5500,
  'srv-appliance-fridge': 1800,
  'srv-interior-painting': 6500,
  'srv-carpentry-doors': 1600,
  'srv-deep-cleaning': 4200,
  'srv-generator-tuneup': 2800,
  'srv-ups-inverter-install': 2200,
  'srv-water-motor-repair': 1700,
  'srv-ac-gas-refill': 4800,
  'srv-water-tank-cleaning': 3200,
};

function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  let val = raw.trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  if (!val || val.startsWith('MY_') || val.startsWith('YOUR_') || val === 'undefined') {
    return '';
  }
  return val;
}

function getSafepayConfig() {
  const merchantApiKey = cleanEnvValue(process.env.SAFEPAY_MERCHANT_API_KEY);
  const secretKey = cleanEnvValue(process.env.SAFEPAY_SECRET_KEY);
  const webhookSecret = cleanEnvValue(process.env.SAFEPAY_WEBHOOK_SECRET);
  const rawEnv = cleanEnvValue(process.env.SAFEPAY_ENV).toLowerCase();
  const environment: SafepayEnvironment =
    rawEnv === 'production' || rawEnv === 'live' ? 'production' : 'sandbox';
  const envValid = !rawEnv || rawEnv === 'sandbox' || rawEnv === 'production' || rawEnv === 'live';

  const apiBase =
    environment === 'production'
      ? 'https://api.getsafepay.com'
      : 'https://sandbox.api.getsafepay.com';

  const checkoutHost =
    environment === 'production'
      ? 'https://getsafepay.com/embedded/'
      : 'https://sandbox.api.getsafepay.com/embedded/';

  return {
    merchantApiKey,
    secretKey,
    webhookSecret,
    environment,
    envValid,
    apiBase,
    checkoutHost,
  };
}

export function getSafepayReadinessStatus() {
  const cfg = getSafepayConfig();
  const dbReady = Boolean(getFirebaseAdminDb() && getFirebaseAdminAuth());
  const merchantApiKeyConfigured = Boolean(cfg.merchantApiKey);
  const secretKeyConfigured = Boolean(cfg.secretKey);
  const webhookSecretConfigured = Boolean(cfg.webhookSecret);

  const missingRequirements: string[] = [];
  if (!merchantApiKeyConfigured) missingRequirements.push('SAFEPAY_MERCHANT_API_KEY');
  if (!secretKeyConfigured) missingRequirements.push('SAFEPAY_SECRET_KEY');
  if (!webhookSecretConfigured) missingRequirements.push('SAFEPAY_WEBHOOK_SECRET');
  if (!cfg.envValid) missingRequirements.push('SAFEPAY_ENV (must be sandbox or production)');
  if (!dbReady) missingRequirements.push('Firebase Admin SDK credentials');

  const ready = missingRequirements.length === 0;

  return {
    configured: merchantApiKeyConfigured && secretKeyConfigured && webhookSecretConfigured,
    ready,
    environment: cfg.environment,
    merchantApiKeyConfigured,
    secretKeyConfigured,
    webhookSecretConfigured,
    firebaseAdminConfigured: dbReady,
    missingRequirements,
  };
}

/**
 * Resolves a safe public origin URL for return/cancel redirects without trusting arbitrary host headers.
 */
export function resolveAppOrigin(req: Request): string {
  const envAppUrl = cleanEnvValue(process.env.APP_URL);
  if (envAppUrl) {
    try {
      return new URL(envAppUrl).origin;
    } catch {
      // Fall back to request origin below if APP_URL is malformed
    }
  }

  const forwardedProto =
    typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim()
      : '';
  const proto = forwardedProto === 'https' || req.secure ? 'https' : req.protocol || 'http';
  const host =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : req.get('host') || 'localhost:3000';

  return `${proto}://${host}`;
}

async function resolveAuthoritativeAmountPkr(serviceId: string): Promise<number> {
  const normalizedId = serviceId.trim();
  if (!normalizedId) {
    throw new SafepayHttpError(400, 'Booking is missing a valid service identifier.');
  }

  const db = getFirebaseAdminDb();
  if (db) {
    try {
      const serviceSnap = await db.collection(SERVICES_COLLECTION).doc(normalizedId).get();
      if (serviceSnap.exists) {
        const price = serviceSnap.data()?.startingPricePkr;
        if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
          return Math.round(price);
        }
      }
    } catch {
      // Non-fatal fallback to static catalog below
    }
  }

  const catalogPrice = AUTHORITATIVE_SERVICE_PRICES_PKR[normalizedId];
  if (typeof catalogPrice === 'number' && catalogPrice > 0) {
    return catalogPrice;
  }

  throw new SafepayHttpError(
    400,
    `Service pricing for "${normalizedId}" could not be verified on the server.`
  );
}

async function resolveBookingAuthoritativeAmountPkr(
  booking: Record<string, unknown>
): Promise<{ amountPkr: number; serviceCount: number }> {
  const rawServices = booking.services;
  if (Array.isArray(rawServices) && rawServices.length > 0) {
    if (rawServices.length > 20) {
      throw new SafepayHttpError(400, 'Booking contains too many service items for checkout.');
    }

    let combinedTotalPkr = 0;
    for (const entry of rawServices) {
      if (!entry || typeof entry !== 'object') {
        throw new SafepayHttpError(400, 'Booking contains an invalid service item.');
      }
      const itemObj = entry as Record<string, unknown>;
      const itemServiceId = typeof itemObj.serviceId === 'string' ? itemObj.serviceId.trim() : '';
      const itemPrice = await resolveAuthoritativeAmountPkr(itemServiceId);

      if (
        typeof itemObj.pricePkr === 'number' &&
        Number.isFinite(itemObj.pricePkr) &&
        Math.round(itemObj.pricePkr) !== itemPrice
      ) {
        throw new SafepayHttpError(
          400,
          'One or more service prices do not match authoritative server pricing. Payment aborted.'
        );
      }
      combinedTotalPkr += itemPrice;
    }

    if (combinedTotalPkr <= 0) {
      throw new SafepayHttpError(400, 'Combined booking amount must be greater than PKR 0.');
    }

    return { amountPkr: Math.round(combinedTotalPkr), serviceCount: rawServices.length };
  }

  const serviceId = typeof booking.serviceId === 'string' ? booking.serviceId : '';
  const singleAmount = await resolveAuthoritativeAmountPkr(serviceId);
  return { amountPkr: singleAmount, serviceCount: 1 };
}

function formatBookingServiceLabel(booking: Record<string, unknown>): string {
  const services = booking.services;
  if (Array.isArray(services) && services.length > 1) {
    const firstTitle =
      services[0] &&
      typeof services[0] === 'object' &&
      typeof (services[0] as { serviceTitle?: unknown }).serviceTitle === 'string'
        ? (services[0] as { serviceTitle: string }).serviceTitle
        : typeof booking.serviceTitle === 'string'
          ? booking.serviceTitle
          : 'Home Service';
    return `${firstTitle} + ${services.length - 1} more`;
  }
  return typeof booking.serviceTitle === 'string' && booking.serviceTitle.trim()
    ? booking.serviceTitle.trim()
    : 'Home Service';
}

function extractSafepayErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const obj = payload as Record<string, unknown>;
  const statusObj =
    obj.status && typeof obj.status === 'object'
      ? (obj.status as Record<string, unknown>)
      : null;

  if (Array.isArray(statusObj?.errors) && statusObj.errors.length > 0) {
    const first = statusObj.errors[0];
    if (typeof first === 'string' && first.trim()) return first.trim();
    if (first && typeof first === 'object' && typeof (first as { message?: unknown }).message === 'string') {
      return ((first as { message: string }).message).trim();
    }
  }
  if (typeof statusObj?.message === 'string' && statusObj.message.trim()) {
    return statusObj.message.trim();
  }
  if (typeof obj.message === 'string' && obj.message.trim()) {
    return obj.message.trim();
  }
  if (typeof obj.error === 'string' && obj.error.trim()) {
    return obj.error.trim();
  }
  return fallback;
}

export async function createSafepayCheckoutSession(params: {
  bookingId: string;
  customerUid: string;
  appOrigin: string;
}): Promise<{
  checkoutUrl: string;
  tracker: string;
  bookingId: string;
  amountPkr: number;
  currency: 'PKR';
  environment: SafepayEnvironment;
}> {
  const readiness = getSafepayReadinessStatus();
  if (!readiness.ready) {
    throw new SafepayHttpError(
      503,
      `Online payment gateway is not configured on the server (missing: ${readiness.missingRequirements.join(
        ', '
      )}). Please use Cash After Service or complete server configuration.`
    );
  }

  const db = getFirebaseAdminDb();
  if (!db) {
    throw new SafepayHttpError(503, 'Firebase Admin Firestore is unavailable.');
  }

  const bookingId = params.bookingId.trim();
  if (!bookingId || !/^[A-Za-z0-9_-]{3,128}$/.test(bookingId)) {
    throw new SafepayHttpError(400, 'Invalid booking ID.');
  }

  const bookingRef = db.collection(BOOKINGS_COLLECTION).doc(bookingId);
  const bookingSnap = await bookingRef.get();
  if (!bookingSnap.exists) {
    throw new SafepayHttpError(404, `Booking ${bookingId} was not found.`);
  }

  const booking = bookingSnap.data() as Record<string, unknown>;
  if (booking.customerId !== params.customerUid) {
    throw new SafepayHttpError(
      403,
      'Permission denied: you can only initiate payment for your own booking.'
    );
  }

  if (booking.status === 'Cancelled' || booking.status === 'Rejected') {
    throw new SafepayHttpError(
      400,
      `Cannot initiate payment for a booking that is already ${String(booking.status)}.`
    );
  }

  if (booking.paymentStatus === 'paid') {
    throw new SafepayHttpError(409, `Booking ${bookingId} has already been paid.`);
  }

  const { amountPkr: authoritativeAmountPkr, serviceCount } =
    await resolveBookingAuthoritativeAmountPkr(booking);
  const storedEstimate =
    typeof booking.estimatedPricePkr === 'number' ? Math.round(booking.estimatedPricePkr) : 0;

  if (
    (storedEstimate > 0 || serviceCount > 1) &&
    storedEstimate !== authoritativeAmountPkr
  ) {
    throw new SafepayHttpError(
      400,
      'Booking price does not match authoritative server service pricing. Payment aborted.'
    );
  }

  const cfg = getSafepayConfig();
  const amountPaisas = Math.round(authoritativeAmountPkr * 100);

  // 1. Create Safepay order payment tracker (v3 API)
  let orderResponseJson: unknown;
  try {
    const orderRes = await fetch(`${cfg.apiBase}/order/payments/v3/`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-SFPY-MERCHANT-SECRET': cfg.secretKey,
      },
      body: JSON.stringify({
        merchant_api_key: cfg.merchantApiKey,
        intent: 'CYBERSOURCE',
        mode: 'payment',
        currency: 'PKR',
        amount: amountPaisas,
      }),
    });

    orderResponseJson = await orderRes.json().catch(() => null);
    if (!orderRes.ok) {
      const reason = extractSafepayErrorMessage(
        orderResponseJson,
        `Safepay order setup failed (HTTP ${orderRes.status}).`
      );
      throw new SafepayHttpError(502, reason);
    }
  } catch (err) {
    if (err instanceof SafepayHttpError) throw err;
    throw new SafepayHttpError(
      502,
      'Unable to reach Safepay sandbox order API. Please check network connectivity or try Cash After Service.'
    );
  }

  const orderData = (orderResponseJson as { data?: Record<string, unknown> } | null)?.data;
  const trackerObj = orderData?.tracker as Record<string, unknown> | undefined;
  const trackerToken =
    typeof trackerObj?.token === 'string'
      ? trackerObj.token.trim()
      : typeof orderData?.token === 'string'
        ? orderData.token.trim()
        : '';

  if (!trackerToken) {
    throw new SafepayHttpError(
      502,
      'Safepay API did not return a valid payment tracker token.'
    );
  }

  // 2. Attach internal booking metadata to Safepay tracker (best-effort; tracker is also persisted in Firestore)
  try {
    await fetch(
      `${cfg.apiBase}/order/payments/v3/${encodeURIComponent(trackerToken)}/metadata`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-SFPY-MERCHANT-SECRET': cfg.secretKey,
        },
        body: JSON.stringify({
          data: {
            order_id: bookingId,
            booking_id: bookingId,
            customer_uid: params.customerUid,
            source: 'fixora',
          },
        }),
      }
    );
  } catch {
    // Non-fatal: webhook lookup also matches by safepayTracker stored in Firestore
  }

  // 3. Create short-lived Safepay Time-Based Token (TBT)
  let passportJson: unknown;
  try {
    const passportRes = await fetch(`${cfg.apiBase}/client/passport/v1/token`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-SFPY-MERCHANT-SECRET': cfg.secretKey,
      },
      body: JSON.stringify({}),
    });

    passportJson = await passportRes.json().catch(() => null);
    if (!passportRes.ok) {
      const reason = extractSafepayErrorMessage(
        passportJson,
        `Safepay authentication token request failed (HTTP ${passportRes.status}).`
      );
      throw new SafepayHttpError(502, reason);
    }
  } catch (err) {
    if (err instanceof SafepayHttpError) throw err;
    throw new SafepayHttpError(
      502,
      'Unable to authenticate checkout session with Safepay Passport API.'
    );
  }

  const passportData = (passportJson as { data?: unknown } | null)?.data;
  const tbt =
    typeof passportData === 'string'
      ? passportData.trim()
      : passportData &&
          typeof passportData === 'object' &&
          typeof (passportData as { token?: unknown }).token === 'string'
        ? ((passportData as { token: string }).token).trim()
        : '';

  if (!tbt) {
    throw new SafepayHttpError(
      502,
      'Safepay Passport API did not return a valid session token.'
    );
  }

  // 4. Construct Safepay Hosted Checkout URL (redirecting back to FIXORA return handler)
  const returnBase = `${params.appOrigin}/api/payments/safepay/return`;
  const redirectUrl = `${returnBase}?bookingId=${encodeURIComponent(
    bookingId
  )}&outcome=success`;
  const cancelUrl = `${returnBase}?bookingId=${encodeURIComponent(
    bookingId
  )}&outcome=cancel`;

  const checkoutParams = new URLSearchParams({
    environment: cfg.environment,
    env: cfg.environment,
    tracker: trackerToken,
    tbt,
    source: 'hosted',
    order_id: bookingId,
    redirect_url: redirectUrl,
    cancel_url: cancelUrl,
    webhooks: 'true',
  });

  const checkoutUrl = `${cfg.checkoutHost}?${checkoutParams.toString()}`;
  const nowIso = new Date().toISOString();

  // 5. Persist tracker & pending payment state in Firestore (never marks Paid yet!)
  await bookingRef.update({
    paymentMethod: 'online-payment',
    paymentProvider: 'safepay',
    paymentEnvironment: cfg.environment,
    paymentStatus: 'pending' satisfies ServerPaymentStatus,
    paymentCurrency: 'PKR',
    paymentAmountPkr: authoritativeAmountPkr,
    estimatedPricePkr: authoritativeAmountPkr,
    safepayTracker: trackerToken,
    paymentFailureReason: null,
    paymentUpdatedAt: nowIso,
    updatedAt: nowIso,
  });

  return {
    checkoutUrl,
    tracker: trackerToken,
    bookingId,
    amountPkr: authoritativeAmountPkr,
    currency: 'PKR',
    environment: cfg.environment,
  };
}

function safeTimingEqualUtf8OrHex(expected: string, actual: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies Safepay webhook requests strictly using `X-SFPY-SIGNATURE` and `SAFEPAY_WEBHOOK_SECRET`.
 * Supports Safepay's timestamped HMAC-SHA256 standard (`X-SFPY-TIMESTAMP` + "." + rawBody -> `sha256=<hex>`)
 * as well as Safepay v1 HMAC-SHA512 (`JSON.stringify(body.data)`) when timestamp header is absent.
 */
export function verifySafepayWebhookSignature(params: {
  rawBody: Buffer;
  headers: Request['headers'];
}): { valid: boolean; reason?: string } {
  const cfg = getSafepayConfig();
  if (!cfg.webhookSecret) {
    return { valid: false, reason: 'SAFEPAY_WEBHOOK_SECRET is not configured.' };
  }

  const rawSignature = params.headers['x-sfpy-signature'];
  const signatureHeader =
    typeof rawSignature === 'string'
      ? rawSignature.trim()
      : Array.isArray(rawSignature) && typeof rawSignature[0] === 'string'
        ? rawSignature[0].trim()
        : '';

  if (!signatureHeader) {
    return { valid: false, reason: 'Missing X-SFPY-SIGNATURE header.' };
  }

  const rawTimestamp = params.headers['x-sfpy-timestamp'];
  const timestampHeader =
    typeof rawTimestamp === 'string'
      ? rawTimestamp.trim()
      : Array.isArray(rawTimestamp) && typeof rawTimestamp[0] === 'string'
        ? rawTimestamp[0].trim()
        : '';

  // Primary Safepay v3 webhook verification: HMAC-SHA256 over `${timestamp}.${rawBody}`
  if (timestampHeader) {
    const parsedTs = Date.parse(timestampHeader);
    if (
      Number.isNaN(parsedTs) ||
      Math.abs(Date.now() - parsedTs) > WEBHOOK_TIMESTAMP_TOLERANCE_MS
    ) {
      return { valid: false, reason: 'Expired or invalid X-SFPY-TIMESTAMP header.' };
    }

    const normalizedSig = signatureHeader.toLowerCase();
    const candidateKeys: Buffer[] = [Buffer.from(cfg.webhookSecret, 'utf8')];
    try {
      const b64Decoded = Buffer.from(cfg.webhookSecret, 'base64');
      if (
        b64Decoded.length > 0 &&
        b64Decoded.toString('base64').replace(/=+$/, '') ===
          cfg.webhookSecret.replace(/=+$/, '')
      ) {
        candidateKeys.push(b64Decoded);
      }
    } catch {
      // Not base64; UTF-8 candidate already registered
    }

    for (const secretKeyBuf of candidateKeys) {
      const mac = crypto.createHmac('sha256', secretKeyBuf);
      mac.update(timestampHeader);
      mac.update('.');
      mac.update(params.rawBody);
      const hexDigest = mac.digest('hex').toLowerCase();
      const prefixedDigest = `sha256=${hexDigest}`;

      if (
        safeTimingEqualUtf8OrHex(prefixedDigest, normalizedSig) ||
        safeTimingEqualUtf8OrHex(hexDigest, normalizedSig)
      ) {
        return { valid: true };
      }
    }

    return { valid: false, reason: 'Invalid X-SFPY-SIGNATURE HMAC-SHA256 digest.' };
  }

  // Fallback for Safepay v1 webhooks without X-SFPY-TIMESTAMP (HMAC-SHA512 of JSON data block)
  if (/^[a-f0-9]{128}$/i.test(signatureHeader)) {
    try {
      const parsed = JSON.parse(params.rawBody.toString('utf8')) as { data?: unknown };
      if (parsed && typeof parsed === 'object' && parsed.data !== undefined) {
        const expectedSha512 = crypto
          .createHmac('sha512', cfg.webhookSecret)
          .update(Buffer.from(JSON.stringify(parsed.data)))
          .digest('hex')
          .toLowerCase();
        if (safeTimingEqualUtf8OrHex(expectedSha512, signatureHeader.toLowerCase())) {
          return { valid: true };
        }
      }
    } catch {
      return { valid: false, reason: 'Invalid JSON body for Safepay webhook.' };
    }
  }

  return { valid: false, reason: 'Invalid or unverified Safepay webhook signature.' };
}

function getHeaderString(headers: Request['headers'], name: string): string {
  const val = headers[name.toLowerCase()];
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0].trim();
  return '';
}

function toSafeFirestoreDocId(rawId: string): string {
  const cleaned = rawId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `evt_${crypto.createHash('sha256').update(rawId).digest('hex').slice(0, 24)}`;
}

function parseSafepayWebhookMetadata(rawBody: Buffer, headers: Request['headers']) {
  const payload = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
  const data =
    payload.data && typeof payload.data === 'object'
      ? (payload.data as Record<string, unknown>)
      : {};
  const trackerObj =
    data.tracker && typeof data.tracker === 'object'
      ? (data.tracker as Record<string, unknown>)
      : {};
  const trackerMeta =
    trackerObj.metadata && typeof trackerObj.metadata === 'object'
      ? (trackerObj.metadata as Record<string, unknown>)
      : {};
  const dataMeta =
    data.metadata && typeof data.metadata === 'object'
      ? (data.metadata as Record<string, unknown>)
      : {};

  const eventTypeRaw =
    getHeaderString(headers, 'x-sfpy-event-type') ||
    (typeof payload.event_type === 'string' ? payload.event_type : '') ||
    (typeof payload.webhook_event_type === 'string' ? payload.webhook_event_type : '') ||
    (typeof payload.type === 'string' ? payload.type : '');
  const eventType = eventTypeRaw.trim().toLowerCase();

  const tracker =
    (typeof trackerObj.token === 'string' && trackerObj.token.trim()) ||
    (typeof data.tracker === 'string' && data.tracker.trim()) ||
    (typeof payload.tracker === 'string' && payload.tracker.trim()) ||
    (typeof data.token === 'string' && data.token.trim()) ||
    '';

  const bookingId =
    (typeof trackerMeta.order_id === 'string' && trackerMeta.order_id.trim()) ||
    (typeof trackerMeta.booking_id === 'string' && trackerMeta.booking_id.trim()) ||
    (typeof dataMeta.order_id === 'string' && dataMeta.order_id.trim()) ||
    (typeof dataMeta.booking_id === 'string' && dataMeta.booking_id.trim()) ||
    (typeof data.order_id === 'string' && data.order_id.trim()) ||
    (typeof payload.order_id === 'string' && payload.order_id.trim()) ||
    '';

  const reference =
    (typeof data.reference === 'string' && data.reference.trim()) ||
    (typeof trackerObj.reference === 'string' && trackerObj.reference.trim()) ||
    (typeof data.transaction_id === 'string' && data.transaction_id.trim()) ||
    (typeof payload.reference === 'string' && payload.reference.trim()) ||
    tracker;

  const rawEventId =
    getHeaderString(headers, 'x-sfpy-event-id') ||
    (typeof payload.event_id === 'string' && payload.event_id.trim()) ||
    (typeof payload.id === 'string' && payload.id.trim()) ||
    crypto
      .createHash('sha256')
      .update(`${eventType}:${tracker}:${bookingId}:`)
      .update(rawBody)
      .digest('hex');

  const rawAmount =
    typeof trackerObj.amount === 'number'
      ? trackerObj.amount
      : typeof data.amount === 'number'
        ? data.amount
        : undefined;

  const rawCurrency =
    (typeof trackerObj.currency === 'string' && trackerObj.currency.trim().toUpperCase()) ||
    (typeof data.currency === 'string' && data.currency.trim().toUpperCase()) ||
    undefined;

  const failureReason =
    (typeof data.failure_reason === 'string' && data.failure_reason.trim()) ||
    (typeof trackerObj.failure_reason === 'string' && trackerObj.failure_reason.trim()) ||
    (typeof data.message === 'string' && data.message.trim()) ||
    undefined;

  return {
    eventId: rawEventId,
    eventType,
    tracker,
    bookingId,
    reference,
    rawAmount,
    rawCurrency,
    failureReason,
  };
}

export async function processSafepayWebhook(params: {
  rawBody: Buffer;
  headers: Request['headers'];
}): Promise<{
  statusCode: number;
  body: Record<string, unknown>;
}> {
  const sigCheck = verifySafepayWebhookSignature(params);
  if (!sigCheck.valid) {
    console.warn('FIXORA Safepay webhook rejected:', sigCheck.reason);
    return {
      statusCode: 401,
      body: { received: false, error: 'Webhook signature verification failed.' },
    };
  }

  const db = getFirebaseAdminDb();
  if (!db) {
    return {
      statusCode: 503,
      body: { received: false, error: 'Firestore Admin SDK is unavailable.' },
    };
  }

  let parsed: ReturnType<typeof parseSafepayWebhookMetadata>;
  try {
    parsed = parseSafepayWebhookMetadata(params.rawBody, params.headers);
  } catch {
    return {
      statusCode: 400,
      body: { received: false, error: 'Malformed webhook JSON payload.' },
    };
  }

  const { eventId, eventType, tracker, bookingId, reference, rawAmount, rawCurrency, failureReason } =
    parsed;

  if (!eventType) {
    return {
      statusCode: 400,
      body: { received: false, error: 'Missing Safepay webhook event type.' },
    };
  }

  let resolvedBookingId = bookingId;
  if (!resolvedBookingId && tracker) {
    const trackerMatchSnap = await db
      .collection(BOOKINGS_COLLECTION)
      .where('safepayTracker', '==', tracker)
      .limit(1)
      .get();
    if (!trackerMatchSnap.empty) {
      resolvedBookingId = trackerMatchSnap.docs[0].id;
    }
  }

  const eventDocId = toSafeFirestoreDocId(eventId);
  const eventRef = db.collection(PAYMENT_EVENTS_COLLECTION).doc(eventDocId);
  const nowIso = new Date().toISOString();
  const cfg = getSafepayConfig();

  if (!resolvedBookingId) {
    // Still store event idempotently to avoid retries if unknown test ping
    await eventRef.set(
      {
        eventId,
        eventType,
        tracker: tracker || null,
        bookingId: null,
        outcome: 'unmatched_booking',
        processedAt: nowIso,
      },
      { merge: true }
    );
    return {
      statusCode: 200,
      body: { received: true, matched: false, eventId, eventType },
    };
  }

  const bookingRef = db.collection(BOOKINGS_COLLECTION).doc(resolvedBookingId);

  const txResult = await db.runTransaction(async (tx) => {
    const existingEventSnap = await tx.get(eventRef);
    if (existingEventSnap.exists) {
      return { duplicate: true, action: 'duplicate_ignored' as const };
    }

    const bookingSnap = await tx.get(bookingRef);
    if (!bookingSnap.exists) {
      tx.set(eventRef, {
        eventId,
        eventType,
        tracker: tracker || null,
        bookingId: resolvedBookingId,
        outcome: 'booking_not_found',
        processedAt: nowIso,
      });
      return { duplicate: false, action: 'booking_not_found' as const };
    }

    const bookingData = bookingSnap.data() as Record<string, unknown>;
    const currentPaymentStatus =
      typeof bookingData.paymentStatus === 'string' ? bookingData.paymentStatus : 'unpaid';
    const expectedAmountPkr =
      typeof bookingData.paymentAmountPkr === 'number' && bookingData.paymentAmountPkr > 0
        ? Math.round(bookingData.paymentAmountPkr)
        : typeof bookingData.estimatedPricePkr === 'number'
          ? Math.round(bookingData.estimatedPricePkr)
          : 0;

    if (eventType === 'payment.succeeded' || eventType === 'payment.completed') {
      if (rawCurrency && rawCurrency !== 'PKR') {
        tx.set(eventRef, {
          eventId,
          eventType,
          tracker: tracker || null,
          bookingId: resolvedBookingId,
          outcome: 'currency_mismatch',
          processedAt: nowIso,
        });
        return { duplicate: false, action: 'currency_mismatch' as const };
      }

      if (typeof rawAmount === 'number' && expectedAmountPkr > 0) {
        const expectedPaisas = expectedAmountPkr * 100;
        const amountMatches =
          Math.round(rawAmount) === expectedPaisas || Math.round(rawAmount) === expectedAmountPkr;
        if (!amountMatches) {
          tx.set(eventRef, {
            eventId,
            eventType,
            tracker: tracker || null,
            bookingId: resolvedBookingId,
            outcome: 'amount_mismatch',
            processedAt: nowIso,
          });
          return { duplicate: false, action: 'amount_mismatch' as const };
        }
      }

      const alreadyPaid = currentPaymentStatus === 'paid';
      tx.update(bookingRef, {
        paymentMethod: 'online-payment',
        paymentProvider: 'safepay',
        paymentEnvironment: cfg.environment,
        paymentStatus: 'paid' satisfies ServerPaymentStatus,
        paymentCurrency: 'PKR',
        ...(expectedAmountPkr > 0 ? { paymentAmountPkr: expectedAmountPkr } : {}),
        ...(tracker ? { safepayTracker: tracker } : {}),
        ...(reference ? { safepayReference: reference } : {}),
        paidAt:
          alreadyPaid && typeof bookingData.paidAt === 'string' ? bookingData.paidAt : nowIso,
        lastPaymentEventId: eventId,
        paymentFailureReason: null,
        paymentUpdatedAt: nowIso,
        updatedAt: nowIso,
      });

      tx.set(eventRef, {
        eventId,
        eventType,
        tracker: tracker || null,
        bookingId: resolvedBookingId,
        outcome: alreadyPaid ? 'already_paid' : 'marked_paid',
        processedAt: nowIso,
      });

      return {
        duplicate: false,
        action: alreadyPaid ? ('already_paid' as const) : ('marked_paid' as const),
        customerId: typeof bookingData.customerId === 'string' ? bookingData.customerId : '',
        serviceTitle: formatBookingServiceLabel(bookingData),
        amountPkr: expectedAmountPkr,
      };
    }

    if (
      eventType === 'payment.failed' ||
      eventType === 'payment.declined' ||
      eventType === 'payment.error'
    ) {
      if (currentPaymentStatus === 'paid') {
        tx.set(eventRef, {
          eventId,
          eventType,
          tracker: tracker || null,
          bookingId: resolvedBookingId,
          outcome: 'ignored_already_paid',
          processedAt: nowIso,
        });
        return { duplicate: false, action: 'ignored_already_paid' as const };
      }

      tx.update(bookingRef, {
        paymentMethod: 'online-payment',
        paymentProvider: 'safepay',
        paymentEnvironment: cfg.environment,
        paymentStatus: 'failed' satisfies ServerPaymentStatus,
        ...(tracker ? { safepayTracker: tracker } : {}),
        paymentFailureReason:
          failureReason || 'Online payment could not be completed on Safepay.',
        lastPaymentEventId: eventId,
        paymentUpdatedAt: nowIso,
        updatedAt: nowIso,
      });

      tx.set(eventRef, {
        eventId,
        eventType,
        tracker: tracker || null,
        bookingId: resolvedBookingId,
        outcome: 'marked_failed',
        processedAt: nowIso,
      });

      return { duplicate: false, action: 'marked_failed' as const };
    }

    if (
      eventType === 'payment.cancelled' ||
      eventType === 'payment.canceled' ||
      eventType === 'payment.expired' ||
      eventType === 'payment.voided'
    ) {
      if (currentPaymentStatus === 'paid') {
        tx.set(eventRef, {
          eventId,
          eventType,
          tracker: tracker || null,
          bookingId: resolvedBookingId,
          outcome: 'ignored_already_paid',
          processedAt: nowIso,
        });
        return { duplicate: false, action: 'ignored_already_paid' as const };
      }

      tx.update(bookingRef, {
        paymentMethod: 'online-payment',
        paymentProvider: 'safepay',
        paymentEnvironment: cfg.environment,
        paymentStatus: 'cancelled' satisfies ServerPaymentStatus,
        ...(tracker ? { safepayTracker: tracker } : {}),
        paymentFailureReason:
          failureReason || 'Safepay checkout session was cancelled before completion.',
        lastPaymentEventId: eventId,
        paymentUpdatedAt: nowIso,
        updatedAt: nowIso,
      });

      tx.set(eventRef, {
        eventId,
        eventType,
        tracker: tracker || null,
        bookingId: resolvedBookingId,
        outcome: 'marked_cancelled',
        processedAt: nowIso,
      });

      return { duplicate: false, action: 'marked_cancelled' as const };
    }

    // Other informational webhook events (never escalate to paid)
    tx.set(eventRef, {
      eventId,
      eventType,
      tracker: tracker || null,
      bookingId: resolvedBookingId,
      outcome: 'ignored_non_terminal_event',
      processedAt: nowIso,
    });
    return { duplicate: false, action: 'ignored_non_terminal_event' as const };
  });

  // Notify customer & admin strictly on verified first transition to Paid
  if (txResult.action === 'marked_paid') {
    const notifications: Array<Promise<unknown>> = [];
    if (txResult.customerId && txResult.customerId !== 'guest-demo') {
      const custNotifId = `notif_pay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      notifications.push(
        db.collection(NOTIFICATIONS_COLLECTION).doc(custNotifId).set({
          id: custNotifId,
          recipientId: txResult.customerId,
          recipientRole: 'customer',
          type: 'booking_confirmed',
          title: 'Payment Confirmed',
          message: `Safepay verified your PKR ${txResult.amountPkr.toLocaleString()} payment for booking ${resolvedBookingId} (${
            txResult.serviceTitle || 'Home Service'
          }).`,
          bookingId: resolvedBookingId,
          serviceTitle: txResult.serviceTitle || 'FIXORA Service',
          targetView: 'my-bookings',
          isRead: false,
          actorId: 'system-safepay',
          createdAt: nowIso,
        })
      );
    }

    const adminNotifId = `notif_pay_adm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    notifications.push(
      db.collection(NOTIFICATIONS_COLLECTION).doc(adminNotifId).set({
        id: adminNotifId,
        recipientId: 'admin',
        recipientRole: 'admin',
        type: 'booking_confirmed',
        title: 'Online Payment Received',
        message: `Booking ${resolvedBookingId} (${
          txResult.serviceTitle || 'Home Service'
        }) was paid via Safepay (PKR ${txResult.amountPkr.toLocaleString()}).`,
        bookingId: resolvedBookingId,
        serviceTitle: txResult.serviceTitle || 'FIXORA Service',
        targetView: 'admin-dashboard',
        isRead: false,
        actorId: 'system-safepay',
        createdAt: nowIso,
      })
    );

    await Promise.allSettled(notifications);
  }

  return {
    statusCode: 200,
    body: {
      received: true,
      eventId,
      eventType,
      bookingId: resolvedBookingId,
      duplicate: txResult.duplicate,
      action: txResult.action,
    },
  };
}

export async function getBookingPaymentStatusForCustomer(params: {
  bookingId: string;
  customerUid: string;
}) {
  const db = getFirebaseAdminDb();
  if (!db) {
    throw new SafepayHttpError(503, 'Firebase Admin Firestore is unavailable.');
  }

  const bookingId = params.bookingId.trim();
  if (!bookingId || !/^[A-Za-z0-9_-]{3,128}$/.test(bookingId)) {
    throw new SafepayHttpError(400, 'Invalid booking ID.');
  }

  const snap = await db.collection(BOOKINGS_COLLECTION).doc(bookingId).get();
  if (!snap.exists) {
    throw new SafepayHttpError(404, `Booking ${bookingId} was not found.`);
  }

  const data = snap.data() as Record<string, unknown>;
  if (data.customerId !== params.customerUid) {
    throw new SafepayHttpError(403, 'Access denied for this booking.');
  }

  return {
    bookingId,
    serviceTitle: typeof data.serviceTitle === 'string' ? data.serviceTitle : '',
    estimatedPricePkr: typeof data.estimatedPricePkr === 'number' ? data.estimatedPricePkr : 0,
    bookingStatus: typeof data.status === 'string' ? data.status : 'Pending Confirmation',
    paymentMethod:
      data.paymentMethod === 'online-payment' ? 'online-payment' : 'cash-after-service',
    paymentStatus: (typeof data.paymentStatus === 'string'
      ? data.paymentStatus
      : 'unpaid') as ServerPaymentStatus,
    paymentProvider: typeof data.paymentProvider === 'string' ? data.paymentProvider : undefined,
    safepayTracker: typeof data.safepayTracker === 'string' ? data.safepayTracker : undefined,
    safepayReference:
      typeof data.safepayReference === 'string' ? data.safepayReference : undefined,
    paidAt: typeof data.paidAt === 'string' ? data.paidAt : undefined,
    paymentFailureReason:
      typeof data.paymentFailureReason === 'string' ? data.paymentFailureReason : undefined,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
  };
}

export async function switchUnpaidBookingToCash(params: {
  bookingId: string;
  customerUid: string;
}) {
  const db = getFirebaseAdminDb();
  if (!db) {
    throw new SafepayHttpError(503, 'Firebase Admin Firestore is unavailable.');
  }

  const bookingId = params.bookingId.trim();
  if (!bookingId || !/^[A-Za-z0-9_-]{3,128}$/.test(bookingId)) {
    throw new SafepayHttpError(400, 'Invalid booking ID.');
  }

  const docRef = db.collection(BOOKINGS_COLLECTION).doc(bookingId);
  const snap = await docRef.get();
  if (!snap.exists) {
    throw new SafepayHttpError(404, `Booking ${bookingId} was not found.`);
  }

  const data = snap.data() as Record<string, unknown>;
  if (data.customerId !== params.customerUid) {
    throw new SafepayHttpError(403, 'Access denied for this booking.');
  }
  if (data.paymentStatus === 'paid') {
    throw new SafepayHttpError(
      409,
      'This booking has already been paid online via Safepay.'
    );
  }
  if (data.status === 'Cancelled' || data.status === 'Rejected') {
    throw new SafepayHttpError(
      400,
      `Cannot switch payment method for a ${String(data.status)} booking.`
    );
  }

  const nowIso = new Date().toISOString();
  await docRef.update({
    paymentMethod: 'cash-after-service',
    paymentStatus: 'unpaid' satisfies ServerPaymentStatus,
    paymentFailureReason: null,
    paymentUpdatedAt: nowIso,
    updatedAt: nowIso,
  });

  return {
    ok: true,
    bookingId,
    paymentMethod: 'cash-after-service',
    paymentStatus: 'unpaid',
  };
}

export class SafepayHttpError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'SafepayHttpError';
    this.statusCode = statusCode;
  }
}
