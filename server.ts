import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  bootstrapSingleInitialAdmin,
  extractBearerToken,
  getBootstrapReadinessStatus,
  getConfiguredBootstrapToken,
  getConfiguredInitialAdminEmail,
  isBootstrapCompletedInProcess,
  listTechniciansForAdminSdk,
  mapAdminSdkBootstrapError,
  requireServerAdminAuth,
  syncExistingAuthTechnicianByEmailAdminSdk,
  updateTechnicianApprovalAdminSdk,
  verifyBootstrapTokenTimingSafe,
  verifyFirebaseUserAndAdminStatus,
  type AdminRequest,
  type ServerTechnicianApprovalStatus,
} from './server/firebaseAdmin';
import {
  createSafepayCheckoutSession,
  getBookingPaymentStatusForCustomer,
  getSafepayReadinessStatus,
  processSafepayWebhook,
  resolveAppOrigin,
  SafepayHttpError,
  switchUnpaidBookingToCash,
} from './server/safepay';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const VALID_CATEGORY_IDS = [
  'electrician',
  'plumbing',
  'ac-technician',
  'painting',
  'carpentry',
  'appliance-repair',
  'cleaning-services',
  'cctv-installation',
  'generator-repair',
  'solar-services',
] as const;

type ValidCategoryId = (typeof VALID_CATEGORY_IDS)[number];

const CATEGORY_LABELS: Record<ValidCategoryId, string> = {
  electrician: 'Electrician',
  plumbing: 'Plumbing',
  'ac-technician': 'AC Repair',
  painting: 'Painting',
  carpentry: 'Carpentry',
  'appliance-repair': 'Appliance Repair',
  'cleaning-services': 'Cleaning',
  'cctv-installation': 'CCTV Installation',
  'generator-repair': 'Generator Repair',
  'solar-services': 'Solar Services',
};

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_LENGTH = 7 * 1024 * 1024; // ~5MB raw image

function getConfiguredApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return key;
}

/**
 * Clearly labeled Demo Mode analyzer used ONLY when GEMINI_API_KEY is not configured.
 * Never pretends to be live Gemini AI output.
 */
function buildDemoAnalysis(problemText: string, hasImage: boolean) {
  const lower = problemText.toLowerCase();

  // Safety-critical gas / fire / electrical hazard check
  if (
    /gas|smell|spark|burn|smoke|shock|short circuit|fire|exposed wire|flames/.test(lower)
  ) {
    const isGas = /gas|stove|geyser|heater|cylinder/.test(lower);
    return {
      possibleCause: isGas
        ? 'Potential residential gas leak or faulty gas valve/regulator connection requiring immediate professional inspection.'
        : 'Potential electrical short circuit, overloaded breaker, or loose energized wiring presenting a shock or fire hazard.',
      recommendedCategoryId: (isGas ? 'plumbing' : 'electrician') as ValidCategoryId,
      recommendedCategoryName: isGas ? 'Plumbing' : 'Electrician',
      urgencyLevel: 'High' as const,
      isSafetyCritical: true,
      safetyWarning: isGas
        ? 'Safety priority: Do not light matches, flip electrical switches, or attempt DIY pipe repairs. Open windows, shut off the main gas valve only if safely accessible, evacuate if odor is strong, and contact a qualified professional immediately.'
        : 'Safety priority: Do not touch exposed wiring, sparking outlets, or open the distribution board. Switch off the main breaker only if dry and safely accessible, keep family away, and hire a licensed electrician immediately.',
      recommendedSkills: isGas
        ? ['Gas Line Pressure Testing', 'Valve & Regulator Safety', 'Emergency Leak Isolation']
        : ['Distribution Board Fault Tracing', 'Short-Circuit Isolation', 'Earthing & Load Safety'],
      estimatedPriceMinPkr: 1500,
      estimatedPriceMaxPkr: 4500,
      safeTroubleshootingTips: isGas
        ? [
            'Ventilate the area by opening doors and windows if safe to do so.',
            'Avoid operating switches, flames, or appliances near the odor.',
            'Keep note of where the smell is strongest to inform the technician.',
          ]
        : [
            'Unplug non-essential appliances connected to the affected room only if outlets are dry and undamaged.',
            'Do not repeatedly force a tripping breaker back ON.',
            'Note which appliance was running when the fault occurred.',
          ],
      bookingDescription: `Urgent safety-priority inspection requested for: "${problemText.trim() || 'Uploaded residential hazard photo'}"${
        hasImage ? ' (Customer photo attached for context).' : '.'
      } Professional safety diagnostics required.`,
    };
  }

  if (/\bac\b|air condition|cool|inverter ac|compressor|thermostat|split/.test(lower)) {
    return {
      possibleCause:
        'Likely clogged indoor evaporator filters/drain line, dirty condenser coils, or low refrigerant pressure reducing cooling output.',
      recommendedCategoryId: 'ac-technician' as ValidCategoryId,
      recommendedCategoryName: 'AC Repair',
      urgencyLevel: 'Medium' as const,
      isSafetyCritical: false,
      safetyWarning:
        'Turn off the AC unit before wiping exterior vents. Do not open refrigerant valves or electrical control panels yourself.',
      recommendedSkills: [
        'Split & Inverter AC Diagnostics',
        'Indoor Coil Jet Wash & Drain Flush',
        'Refrigerant Pressure Testing',
      ],
      estimatedPriceMinPkr: 2500,
      estimatedPriceMaxPkr: 5500,
      safeTroubleshootingTips: [
        'Check that the remote is set to Cool mode (18–24°C) rather than Fan or Dry mode.',
        'Turn off the unit from the remote and breaker if water is dripping near wall sockets.',
        'Ensure indoor air intake vents and outdoor unit airflow are not obstructed by curtains or debris.',
      ],
      bookingDescription: `AC inspection and servicing requested: ${
        problemText.trim() || 'Air conditioning issue shown in attached photo'
      }.${hasImage ? ' Customer photo available for reference.' : ''}`,
    };
  }

  if (/leak|pipe|tap|faucet|sink|drain|toilet|water motor|tank|plumb|geyser/.test(lower)) {
    return {
      possibleCause:
        'Probable worn mixer cartridge, loose angle-valve washer, or pressurized pipe joint seal causing water seepage.',
      recommendedCategoryId: 'plumbing' as ValidCategoryId,
      recommendedCategoryName: 'Plumbing',
      urgencyLevel: /flood|burst|gush|heavy/.test(lower) ? ('High' as const) : ('Medium' as const),
      isSafetyCritical: false,
      safetyWarning:
        'If water is leaking near electrical outlets or a water pump motor, switch off power to that circuit before cleaning up standing water.',
      recommendedSkills: ['Leak Detection', 'Sanitary Mixer & Valve Repair', 'Line Pressure Testing'],
      estimatedPriceMinPkr: 1400,
      estimatedPriceMaxPkr: 3500,
      safeTroubleshootingTips: [
        'Close the nearest under-sink angle valve or main water supply valve to slow active dripping.',
        'Place a dry bucket or towel underneath to protect cabinets and flooring.',
        'Avoid overtightening corroded fittings with heavy tools to prevent pipe cracking.',
      ],
      bookingDescription: `Plumbing inspection and leak repair requested: ${
        problemText.trim() || 'Water fixture/leak issue shown in attached photo'
      }.${hasImage ? ' Customer photo available for reference.' : ''}`,
    };
  }

  if (/solar|panel|net meter|hybrid inverter/.test(lower)) {
    return {
      possibleCause:
        'Dust buildup on panels, DC/AC breaker trip, or hybrid inverter configuration fault lowering solar generation.',
      recommendedCategoryId: 'solar-services' as ValidCategoryId,
      recommendedCategoryName: 'Solar Services',
      urgencyLevel: 'Medium' as const,
      isSafetyCritical: true,
      safetyWarning:
        'Safety priority: Solar arrays carry live DC voltage during daylight even when grid power is off. Never open DC combiner boxes or climb wet rooftops without safety gear.',
      recommendedSkills: ['Solar Panel Cleaning', 'Hybrid Inverter Diagnostics', 'DC/AC Surge Protection'],
      estimatedPriceMinPkr: 3000,
      estimatedPriceMaxPkr: 6500,
      safeTroubleshootingTips: [
        'Note any error code or flashing LED displayed on the inverter screen from a safe distance.',
        'Check if nearby trees or tanks are casting new shade onto the rooftop array.',
        'Schedule panel washing during early morning or late afternoon when glass is cool.',
      ],
      bookingDescription: `Solar system inspection requested: ${
        problemText.trim() || 'Solar panel or inverter issue shown in attached photo'
      }.${hasImage ? ' Customer photo available for reference.' : ''}`,
    };
  }

  if (/camera|cctv|dvr|nvr|security/.test(lower)) {
    return {
      possibleCause:
        'Possible BNC/PoE cable disconnection, power adapter failure, or DVR recording configuration issue.',
      recommendedCategoryId: 'cctv-installation' as ValidCategoryId,
      recommendedCategoryName: 'CCTV Installation',
      urgencyLevel: 'Low' as const,
      isSafetyCritical: false,
      safetyWarning: 'Avoid climbing unstable ladders to adjust exterior soffit cameras.',
      recommendedSkills: ['HD / IP CCTV Diagnostics', 'DVR & Mobile App Setup', 'Concealed Cabling'],
      estimatedPriceMinPkr: 2500,
      estimatedPriceMaxPkr: 6000,
      safeTroubleshootingTips: [
        'Verify that the DVR unit and Wi-Fi router are powered on and connected.',
        'Note which camera channel shows no video or poor night vision.',
      ],
      bookingDescription: `CCTV security system check requested: ${
        problemText.trim() || 'Camera/security setup shown in photo'
      }.`,
    };
  }

  if (/paint|damp|seepage|wall|ceiling|peel/.test(lower)) {
    return {
      possibleCause:
        'Surface moisture seepage, aged putty/primer adhesion loss, or wall finish wear requiring scraping and anti-damp treatment.',
      recommendedCategoryId: 'painting' as ValidCategoryId,
      recommendedCategoryName: 'Painting',
      urgencyLevel: 'Low' as const,
      isSafetyCritical: false,
      safetyWarning:
        'Ensure rooms are ventilated when paint or primers are applied and verify any hidden pipe leak is repaired first.',
      recommendedSkills: ['Damp Wall Treatment', 'Putty & Primer Prep', 'Interior Emulsion Finishing'],
      estimatedPriceMinPkr: 4500,
      estimatedPriceMaxPkr: 9500,
      safeTroubleshootingTips: [
        'Check whether the adjacent bathroom or exterior wall shows active water seepage.',
        'Move delicate furniture slightly away from the affected wall prior to inspection.',
      ],
      bookingDescription: `Wall painting and dampness inspection requested: ${
        problemText.trim() || 'Wall finish issue shown in photo'
      }.`,
    };
  }

  if (/door|lock|hinge|cabinet|wood|wardrobe|drawer|carpenter/.test(lower)) {
    return {
      possibleCause:
        'Misaligned hinges, swollen wooden door frame, worn mortise lock cylinder, or damaged drawer channel.',
      recommendedCategoryId: 'carpentry' as ValidCategoryId,
      recommendedCategoryName: 'Carpentry',
      urgencyLevel: 'Low' as const,
      isSafetyCritical: false,
      safetyWarning: 'Do not force jammed locks with excessive pressure to avoid snapping keys inside.',
      recommendedSkills: ['Door Alignment & Planing', 'Lock Installation', 'Cabinet Hardware Repair'],
      estimatedPriceMinPkr: 1500,
      estimatedPriceMaxPkr: 3500,
      safeTroubleshootingTips: [
        'Check whether the door sticks at the top, bottom, or latch side.',
        'Keep any loose screws or broken hinge hardware aside for the carpenter to match.',
      ],
      bookingDescription: `Carpentry repair requested: ${
        problemText.trim() || 'Woodwork or door hardware issue shown in photo'
      }.`,
    };
  }

  if (/fridge|refrigerator|washing machine|washer|microwave|oven|appliance/.test(lower)) {
    return {
      possibleCause:
        'Possible thermostat/sensor fault, clogged drain pump filter, relay wear, or inverter control board error.',
      recommendedCategoryId: 'appliance-repair' as ValidCategoryId,
      recommendedCategoryName: 'Appliance Repair',
      urgencyLevel: 'Medium' as const,
      isSafetyCritical: false,
      safetyWarning:
        'Unplug appliances before checking external lint filters or hoses. Never open microwave enclosures or internal PCB covers due to stored high-voltage capacitors.',
      recommendedSkills: ['Inverter Appliance Diagnostics', 'PCB & Relay Testing', 'Pump & Seal Repair'],
      estimatedPriceMinPkr: 1800,
      estimatedPriceMaxPkr: 4500,
      safeTroubleshootingTips: [
        'Check that the power socket works and note any error code shown on the display.',
        'Ensure refrigerators have 3–4 inches of back clearance for ventilation.',
      ],
      bookingDescription: `Home appliance diagnostics requested: ${
        problemText.trim() || 'Appliance fault shown in photo'
      }.`,
    };
  }

  if (/generator|ats|backup/.test(lower)) {
    return {
      possibleCause:
        'Likely fouled spark plug, old engine oil/air filter, weak starter battery, or ATS transfer relay misalignment.',
      recommendedCategoryId: 'generator-repair' as ValidCategoryId,
      recommendedCategoryName: 'Generator Repair',
      urgencyLevel: 'Medium' as const,
      isSafetyCritical: true,
      safetyWarning:
        'Safety priority: Keep generators outdoors in open ventilation to prevent carbon monoxide buildup, and never refuel while hot or inspect live ATS relays yourself.',
      recommendedSkills: ['Generator Tune-Up & Carburetor', 'ATS Panel Inspection', 'Voltage Output Calibration'],
      estimatedPriceMinPkr: 2500,
      estimatedPriceMaxPkr: 5500,
      safeTroubleshootingTips: [
        'Confirm fuel valve position and note whether the starter battery cranks normally.',
        'Keep the area around the exhaust clear and well ventilated.',
      ],
      bookingDescription: `Home generator inspection and tuning requested: ${
        problemText.trim() || 'Generator issue shown in photo'
      }.`,
    };
  }

  if (/clean|sofa|tank|sanitize|grease|stain|wash/.test(lower)) {
    return {
      possibleCause:
        'Accumulated grease, hard-water mineral scale, or tank sediment requiring commercial-grade residential deep cleaning.',
      recommendedCategoryId: 'cleaning-services' as ValidCategoryId,
      recommendedCategoryName: 'Cleaning',
      urgencyLevel: 'Low' as const,
      isSafetyCritical: false,
      safetyWarning:
        'Avoid mixing bleach with acidic cleaners, as this produces hazardous fumes.',
      recommendedSkills: ['Deep Kitchen & Bath Sanitization', 'Water Tank Cleaning', 'Surface-Safe Descaling'],
      estimatedPriceMinPkr: 3000,
      estimatedPriceMaxPkr: 5500,
      safeTroubleshootingTips: [
        'Clear small countertop items before the cleaning team arrives.',
        'Point out delicate marble or coated fixtures so gentle agents are selected.',
      ],
      bookingDescription: `Residential deep cleaning requested: ${
        problemText.trim() || 'Cleaning area shown in photo'
      }.`,
    };
  }

  // Default fallback to Electrician / General Diagnostics
  return {
    possibleCause:
      'General residential fixture or electrical fault requiring an on-site diagnostic check to confirm exact cause and parts.',
    recommendedCategoryId: 'electrician' as ValidCategoryId,
    recommendedCategoryName: 'Electrician',
    urgencyLevel: 'Medium' as const,
    isSafetyCritical: /wire|breaker|ups|switch|socket|power|volt|fan|light/.test(lower),
    safetyWarning:
      'Switch off power to affected circuits before touching fittings, and always rely on a qualified technician for internal wiring or breaker work.',
    recommendedSkills: ['Residential Fault Diagnostics', 'Breaker & Switchboard Safety', 'UPS & Load Testing'],
    estimatedPriceMinPkr: 1500,
    estimatedPriceMaxPkr: 3800,
    safeTroubleshootingTips: [
      'Take note of when the issue started and whether it happens continuously or intermittently.',
      'Keep children and pets away from any damaged fixtures until inspected.',
    ],
    bookingDescription: `Home repair inspection requested: ${
      problemText.trim() || 'Residential issue shown in attached photo'
    }.${hasImage ? ' Customer photo available for technician review.' : ''}`,
  };
}

async function createServer() {
  const app = express();
  const httpServer = http.createServer(app);

  // CRITICAL: Register Safepay webhook BEFORE express.json() so HMAC verification
  // operates on the exact raw unparsed request body bytes.
  app.post(
    '/api/payments/safepay/webhook',
    express.raw({ type: '*/*', limit: '2mb' }),
    async (req: Request, res: Response) => {
      try {
        const rawBody = Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.from(typeof req.body === 'string' ? req.body : '', 'utf8');
        const result = await processSafepayWebhook({
          rawBody,
          headers: req.headers,
        });
        res.status(result.statusCode).json(result.body);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Webhook processing failed.';
        console.error('FIXORA Safepay webhook error:', message);
        res.status(500).json({ received: false, error: 'Internal webhook processing error.' });
      }
    }
  );

  // Handles both GET and POST browser returns from Safepay Hosted Checkout.
  // Never marks a booking as Paid from redirect parameters alone; verified webhooks handle Paid state.
  app.all(
    '/api/payments/safepay/return',
    express.urlencoded({ extended: false }),
    (req: Request, res: Response) => {
      const bookingId =
        (typeof req.query.bookingId === 'string' && req.query.bookingId.trim()) ||
        (req.body && typeof (req.body as { order_id?: unknown }).order_id === 'string'
          ? (req.body as { order_id: string }).order_id.trim()
          : '');
      const rawOutcome =
        typeof req.query.outcome === 'string' ? req.query.outcome.trim().toLowerCase() : '';
      const outcome =
        rawOutcome === 'cancel' || rawOutcome === 'cancelled'
          ? 'cancel'
          : rawOutcome === 'failed' || rawOutcome === 'failure'
            ? 'failed'
            : 'success';

      const targetParams = new URLSearchParams({
        payment: 'safepay-return',
        outcome,
      });
      if (bookingId) {
        targetParams.set('bookingId', bookingId);
      }
      res.redirect(303, `/?${targetParams.toString()}`);
    }
  );

  app.use(express.json({ limit: '12mb' }));

  // Check whether Gemini API key is configured server-side (never exposes the key)
  app.get('/api/ai/status', (_req: Request, res: Response) => {
    res.json({
      configured: Boolean(getConfiguredApiKey()),
    });
  });

  // Public non-sensitive Safepay payment readiness check (never exposes any key)
  app.get('/api/payments/safepay/status', (_req: Request, res: Response) => {
    res.json(getSafepayReadinessStatus());
  });

  /**
   * Creates a server-validated Safepay Sandbox Hosted Checkout session for an authenticated
   * customer's Firestore booking. Currency is strictly PKR and amount is resolved server-side.
   */
  app.post('/api/payments/safepay/session', async (req: Request, res: Response) => {
    const idToken = extractBearerToken(req);
    if (!idToken) {
      res.status(401).json({ error: 'Please sign in before paying online with Safepay.' });
      return;
    }

    let customerUid = '';
    try {
      const verified = await verifyFirebaseUserAndAdminStatus(idToken);
      customerUid = verified.uid;
    } catch {
      res.status(401).json({ error: 'Invalid or expired Firebase session. Please sign in again.' });
      return;
    }

    const bookingId =
      req.body && typeof (req.body as { bookingId?: unknown }).bookingId === 'string'
        ? (req.body as { bookingId: string }).bookingId.trim()
        : '';

    if (!bookingId) {
      res.status(400).json({ error: 'Booking ID is required to create a payment session.' });
      return;
    }

    try {
      const session = await createSafepayCheckoutSession({
        bookingId,
        customerUid,
        appOrigin: resolveAppOrigin(req),
      });
      res.json(session);
    } catch (err) {
      if (err instanceof SafepayHttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to start Safepay checkout session.',
      });
    }
  });

  app.get('/api/payments/safepay/booking-status/:bookingId', async (req: Request, res: Response) => {
    const idToken = extractBearerToken(req);
    if (!idToken) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    let customerUid = '';
    try {
      const verified = await verifyFirebaseUserAndAdminStatus(idToken);
      customerUid = verified.uid;
    } catch {
      res.status(401).json({ error: 'Invalid or expired authentication token.' });
      return;
    }

    try {
      const status = await getBookingPaymentStatusForCustomer({
        bookingId: typeof req.params.bookingId === 'string' ? req.params.bookingId : '',
        customerUid,
      });
      res.json(status);
    } catch (err) {
      if (err instanceof SafepayHttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to check booking payment status.' });
    }
  });

  app.post('/api/payments/safepay/switch-to-cash', async (req: Request, res: Response) => {
    const idToken = extractBearerToken(req);
    if (!idToken) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    let customerUid = '';
    try {
      const verified = await verifyFirebaseUserAndAdminStatus(idToken);
      customerUid = verified.uid;
    } catch {
      res.status(401).json({ error: 'Invalid or expired authentication token.' });
      return;
    }

    const bookingId =
      req.body && typeof (req.body as { bookingId?: unknown }).bookingId === 'string'
        ? (req.body as { bookingId: string }).bookingId.trim()
        : '';

    try {
      const result = await switchUnpaidBookingToCash({ bookingId, customerUid });
      res.json(result);
    } catch (err) {
      if (err instanceof SafepayHttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to update booking payment method.' });
    }
  });

  /**
   * Server-side Firebase Admin SDK verification of the caller's Firebase ID token.
   * Never grants admin privileges; strictly verifies Firebase Auth custom claims / role.
   */
  app.get('/api/admin/verify', async (req: Request, res: Response) => {
    const idToken = extractBearerToken(req);
    if (!idToken) {
      res.status(401).json({
        authenticated: false,
        isAdmin: false,
        error: 'Missing Firebase ID token.',
      });
      return;
    }

    try {
      const result = await verifyFirebaseUserAndAdminStatus(idToken);
      res.json({
        authenticated: true,
        uid: result.uid,
        isAdmin: result.isAdmin,
        hasAdminClaim: result.hasAdminClaim,
      });
    } catch {
      res.status(401).json({
        authenticated: false,
        isAdmin: false,
        error: 'Invalid or expired Firebase ID token.',
      });
    }
  });

  /**
   * Protected server-side admin health check proving server-side Admin middleware enforcement.
   */
  app.get('/api/admin/status', requireServerAdminAuth, (req: AdminRequest, res: Response) => {
    res.json({
      authorized: true,
      uid: req.verifiedAdmin?.uid,
      email: req.verifiedAdmin?.email,
      hasAdminClaim: req.verifiedAdmin?.hasAdminClaim ?? false,
    });
  });

  app.get('/api/admin/technicians', requireServerAdminAuth, async (_req: AdminRequest, res: Response) => {
    try {
      const technicians = await listTechniciansForAdminSdk();
      res.json({ technicians });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load technicians.',
      });
    }
  });

  app.post('/api/admin/technicians/sync-by-email', requireServerAdminAuth, async (req: AdminRequest, res: Response) => {
    const rawEmail =
      req.body && typeof (req.body as { email?: unknown }).email === 'string'
        ? (req.body as { email: string }).email
        : '';
    if (!rawEmail.trim()) {
      res.status(400).json({ error: 'Technician email address is required.' });
      return;
    }

    try {
      const result = await syncExistingAuthTechnicianByEmailAdminSdk(rawEmail);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to sync technician account.';
      const statusCode = message.toLowerCase().includes('no existing firebase')
        ? 404
        : message.toLowerCase().includes('administrator')
        ? 403
        : 400;
      res.status(statusCode).json({ error: message });
    }
  });

  app.patch('/api/admin/technicians/:uid/approval', requireServerAdminAuth, async (req: AdminRequest, res: Response) => {
    const uid = typeof req.params.uid === 'string' ? req.params.uid.trim() : '';
    const approvalStatus =
      req.body && typeof (req.body as { approvalStatus?: unknown }).approvalStatus === 'string'
        ? ((req.body as { approvalStatus: string }).approvalStatus as ServerTechnicianApprovalStatus)
        : undefined;
    const note =
      req.body && typeof (req.body as { note?: unknown }).note === 'string'
        ? (req.body as { note: string }).note
        : '';

    if (!uid || !approvalStatus) {
      res.status(400).json({ error: 'Technician ID and approvalStatus are required.' });
      return;
    }

    try {
      await updateTechnicianApprovalAdminSdk({
        technicianId: uid,
        approvalStatus,
        note,
      });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to update technician approval status.',
      });
    }
  });

  // Brute-force guard for one-time server bootstrap endpoint (max 5 failed attempts / 15 min)
  const BOOTSTRAP_WINDOW_MS = 15 * 60 * 1000;
  const MAX_BOOTSTRAP_FAILURES = 5;
  let bootstrapFailureTimestamps: number[] = [];

  /**
   * Read-only readiness check returning strictly non-sensitive booleans.
   * Never exposes FIXORA_ADMIN_EMAIL, FIXORA_ADMIN_BOOTSTRAP_TOKEN, or UIDs.
   */
  app.get('/api/admin/bootstrap/status', async (_req: Request, res: Response) => {
    const status = await getBootstrapReadinessStatus();
    res.json(status);
  });

  /**
   * One-time trusted server-side initial admin bootstrap endpoint.
   * Security controls:
   *  1. Server env vars FIXORA_ADMIN_EMAIL, FIXORA_ADMIN_BOOTSTRAP_TOKEN, and
   *     VITE_FIREBASE_PROJECT_ID must be configured on the server.
   *  2. Header `X-Admin-Bootstrap-Token` must match FIXORA_ADMIN_BOOTSTRAP_TOKEN (timing-safe).
   *  3. Rate-limited against brute-force attempts.
   *  4. Strictly operates ONLY on the server-configured FIXORA_ADMIN_EMAIL; rejects any
   *     mismatched email in request body or optional Bearer token.
   *  5. Creates the Firebase Auth user WITHOUT inventing a password if it does not exist yet,
   *     assigns Firebase Admin SDK custom claims `{ admin: true, role: 'admin' }`, and writes
   *     an atomic permanent lock (`system/admin_bootstrap`) preventing any reuse.
   */
  app.post('/api/admin/bootstrap', async (req: Request, res: Response) => {
    if (isBootstrapCompletedInProcess()) {
      res.status(409).json({
        error:
          'Initial admin account has already been initialized. One-time bootstrap is permanently locked.',
      });
      return;
    }

    const now = Date.now();
    bootstrapFailureTimestamps = bootstrapFailureTimestamps.filter(
      (ts) => now - ts < BOOTSTRAP_WINDOW_MS
    );
    if (bootstrapFailureTimestamps.length >= MAX_BOOTSTRAP_FAILURES) {
      res.status(429).json({
        error: 'Too many failed bootstrap attempts. Please wait 15 minutes before retrying.',
      });
      return;
    }

    const configuredEmail = getConfiguredInitialAdminEmail();
    const configuredToken = getConfiguredBootstrapToken();

    if (!configuredEmail || !configuredToken) {
      res.status(503).json({
        error:
          'Initial admin bootstrap is disabled until FIXORA_ADMIN_EMAIL and FIXORA_ADMIN_BOOTSTRAP_TOKEN are configured in server environment variables.',
      });
      return;
    }

    const providedBootstrapToken =
      typeof req.headers['x-admin-bootstrap-token'] === 'string'
        ? req.headers['x-admin-bootstrap-token'].trim()
        : '';

    if (!verifyBootstrapTokenTimingSafe(providedBootstrapToken, configuredToken)) {
      bootstrapFailureTimestamps.push(now);
      res.status(403).json({
        error: 'Invalid or missing X-Admin-Bootstrap-Token header.',
      });
      return;
    }

    // Reject if caller attempts to target a different email in the request body
    const bodyEmail =
      req.body && typeof (req.body as { email?: unknown }).email === 'string'
        ? (req.body as { email: string }).email.trim().toLowerCase()
        : '';
    if (bodyEmail && bodyEmail !== configuredEmail) {
      res.status(403).json({
        error:
          'Only the server-configured FIXORA_ADMIN_EMAIL is allowed to receive the initial admin role.',
      });
      return;
    }

    // If caller also sent a Firebase ID token, verify it belongs to FIXORA_ADMIN_EMAIL
    let expectedUid: string | undefined;
    const idToken = extractBearerToken(req);
    if (idToken) {
      try {
        const verifiedCaller = await verifyFirebaseUserAndAdminStatus(idToken);
        if (!verifiedCaller.email || verifiedCaller.email !== configuredEmail) {
          res.status(403).json({
            error:
              'Authenticated Firebase account does not match the server-configured FIXORA_ADMIN_EMAIL.',
          });
          return;
        }
        expectedUid = verifiedCaller.uid;
      } catch {
        res.status(401).json({
          error: 'Invalid or expired Firebase ID token in Authorization header.',
        });
        return;
      }
    }

    try {
      const result = await bootstrapSingleInitialAdmin({
        targetEmail: configuredEmail,
        expectedUid,
      });

      res.status(200).json({
        ok: true,
        createdNewUser: result.createdNewUser,
        needsPasswordSetup: result.needsPasswordSetup,
        message: result.needsPasswordSetup
          ? 'First and only FIXORA admin account initialized. No password was invented: set your private password via Firebase Console or "Forgot / Set Password?" on the Login screen, and remove FIXORA_ADMIN_BOOTSTRAP_TOKEN from server secrets.'
          : 'First and only FIXORA admin account initialized. Remove FIXORA_ADMIN_BOOTSTRAP_TOKEN from server secrets and sign out/in to refresh your admin ID token.',
        admin: {
          uid: result.uid,
          email: result.email,
          initializedAt: result.initializedAt,
        },
      });
    } catch (err) {
      const mapped = mapAdminSdkBootstrapError(err);
      res.status(mapped.statusCode).json({ error: mapped.message });
    }
  });

  // Multimodal Home Repair Assistant Endpoint
  app.post('/api/ai/analyze-problem', async (req: Request, res: Response) => {
    try {
      const { description, imageBase64, imageMimeType, forceDemo } = req.body as {
        description?: string;
        imageBase64?: string;
        imageMimeType?: string;
        forceDemo?: boolean;
      };

      const trimmedDescription = typeof description === 'string' ? description.trim() : '';

      // Support raw base64 OR full data URLs seamlessly, and normalize image/jpg -> image/jpeg
      let normalizedMime = typeof imageMimeType === 'string' ? imageMimeType.trim().toLowerCase() : '';
      if (normalizedMime === 'image/jpg') {
        normalizedMime = 'image/jpeg';
      }

      let cleanBase64 = typeof imageBase64 === 'string' ? imageBase64.trim() : '';
      if (cleanBase64.startsWith('data:')) {
        const match = /^data:([^;]+);base64,(.+)$/i.exec(cleanBase64);
        if (match) {
          if (!normalizedMime) {
            normalizedMime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
          }
          cleanBase64 = match[2].trim();
        }
      }
      // Strip whitespace/newlines that some encoders insert
      cleanBase64 = cleanBase64.replace(/\s+/g, '');

      const hasImage = cleanBase64.length > 0;

      if (!trimmedDescription && !hasImage) {
        res.status(400).json({
          error: 'Please describe your home repair problem or upload a photo to analyze.',
        });
        return;
      }

      if (trimmedDescription.length > 2000) {
        res.status(400).json({
          error: 'Problem description is too long. Please keep it under 2,000 characters.',
        });
        return;
      }

      if (hasImage) {
        if (!normalizedMime || !ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
          res.status(400).json({
            error: 'Unsupported image format. Please upload a JPG, PNG, or WebP photo.',
          });
          return;
        }
        if (cleanBase64.length > MAX_IMAGE_BASE64_LENGTH) {
          res.status(400).json({
            error: 'Image file is too large. Please upload a photo under 5 MB.',
          });
          return;
        }
      }

      const apiKey = getConfiguredApiKey();

      // Explicit Demo Mode only when API key is not configured or explicitly requested
      if (!apiKey || forceDemo) {
        const demoAnalysis = buildDemoAnalysis(trimmedDescription, hasImage);
        res.json({
          mode: 'demo',
          configured: Boolean(apiKey),
          notice: !apiKey
            ? 'Demo Mode active: Live Gemini AI is not configured in this environment. Results below are rule-based demonstration estimates.'
            : 'Demo Mode preview selected.',
          analysis: demoAnalysis,
        });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout: 22_000,
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const systemInstruction = `You are FIXORA's Smart Home Repair Assistant serving households in Pakistan (including Sahiwal, Punjab).
Analyze the homeowner's text description and/or uploaded repair photo of a home maintenance problem.
When a photo is attached, carefully examine the image for visible symptoms (e.g., leaks, moisture/stains, rust/corrosion, scorch marks, loose/damaged wiring, tripped breakers, frost/ice buildup, broken valves/pipes, cracked components, or error codes) and describe what you observe in possibleCause and bookingDescription.
Return a concise, practical JSON assessment following the schema strictly.

CRITICAL SAFETY RULES:
- For ANY electrical hazard (sparks, burning smell, exposed wires, tripping breakers, shocks, water near wiring), gas leak/smell, rooftop solar DC voltage, generator exhaust/ATS, microwave internals, or structural hazard:
  1. Set isSafetyCritical to true and urgencyLevel to "High" (or "Medium" if non-acute preventive check).
  2. Provide a clear, direct safetyWarning prioritizing immediate safety and hiring a qualified professional.
  3. NEVER give dangerous DIY repair instructions (never instruct opening circuit breakers, touching wires, tightening pressurized gas lines, or opening high-voltage appliances).
- Safe troubleshooting tips MUST be strictly non-hazardous checks (e.g., checking thermostat mode, closing an accessible shut-off valve, noting error codes, keeping clear of hazards).
- Price estimates MUST be realistic Pakistani Rupee (PKR) residential labor/inspection estimates (typically PKR 1,200 to PKR 12,000) and are always treated as rough estimates.
- recommendedCategoryId MUST be exactly one of: ${VALID_CATEGORY_IDS.join(', ')}.
- bookingDescription MUST be a clean 1–2 sentence summary written cleanly so the homeowner can send it directly to a technician when booking.`;

      const promptParts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (hasImage && normalizedMime && cleanBase64) {
        promptParts.push({
          inlineData: {
            mimeType: normalizedMime,
            data: cleanBase64,
          },
        });
      }

      promptParts.push({
        text: trimmedDescription
          ? hasImage
            ? `Inspect the attached repair photo alongside the homeowner's description and return an accurate diagnosis: ${trimmedDescription}`
            : `Homeowner problem description: ${trimmedDescription}`
          : 'Carefully inspect the attached photo of this home repair or maintenance issue. Describe the visible condition, likely cause, urgency level, safety warning, safe non-hazardous troubleshooting tips, PKR estimate range, and matching FIXORA service.',
      });

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          possibleCause: {
            type: Type.STRING,
            description:
              'Clear 1-3 sentence explanation of visible observations and likely root cause.',
          },
          recommendedCategoryId: {
            type: Type.STRING,
            enum: [...VALID_CATEGORY_IDS],
            description: 'Best matching FIXORA category ID.',
          },
          urgencyLevel: {
            type: Type.STRING,
            enum: ['Low', 'Medium', 'High'],
            description: 'Urgency level for scheduling a professional.',
          },
          isSafetyCritical: {
            type: Type.BOOLEAN,
            description:
              'True if electrical, gas, fire, high-voltage, or immediate hazard is involved.',
          },
          safetyWarning: {
            type: Type.STRING,
            description: 'Safety-first reminder advising professional repair when hazardous.',
          },
          recommendedSkills: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 to 4 relevant technician skills needed.',
          },
          estimatedPriceMinPkr: {
            type: Type.INTEGER,
            description: 'Estimated minimum price in Pakistani Rupees (PKR).',
          },
          estimatedPriceMaxPkr: {
            type: Type.INTEGER,
            description: 'Estimated maximum price in Pakistani Rupees (PKR).',
          },
          safeTroubleshootingTips: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 to 4 strictly safe, non-hazardous preliminary checks.',
          },
          bookingDescription: {
            type: Type.STRING,
            description:
              'Clean auto-generated booking summary ready to share with a technician.',
          },
        },
        required: [
          'possibleCause',
          'recommendedCategoryId',
          'urgencyLevel',
          'isSafetyCritical',
          'safetyWarning',
          'recommendedSkills',
          'estimatedPriceMinPkr',
          'estimatedPriceMaxPkr',
          'safeTroubleshootingTips',
          'bookingDescription',
        ],
      };

      const isDailyQuotaExhaustedError = (error: unknown): boolean => {
        const status =
          error && typeof error === 'object' && 'status' in error
            ? Number((error as { status?: unknown }).status)
            : undefined;
        const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
        return (
          (status === 429 || msg.includes('resource_exhausted')) &&
          (msg.includes('perday') ||
            msg.includes('per day') ||
            msg.includes('free_tier_requests') ||
            msg.includes('retrydelay'))
        );
      };

      const isTransientUpstreamError = (error: unknown): boolean => {
        if (isDailyQuotaExhaustedError(error)) {
          return false;
        }
        const status =
          error && typeof error === 'object' && 'status' in error
            ? Number((error as { status?: unknown }).status)
            : undefined;
        const name = error instanceof Error ? error.name : '';
        const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
        return (
          status === 503 ||
          status === 500 ||
          status === 429 ||
          name === 'TimeoutError' ||
          name === 'AbortError' ||
          msg.includes('unavailable') ||
          msg.includes('high demand') ||
          msg.includes('deadline') ||
          msg.includes('timed out') ||
          msg.includes('timeout') ||
          msg.includes('aborted')
        );
      };

      const requestStartedAt = Date.now();
      const MAX_TOTAL_AI_WAIT_MS = 45_000;

      const sleepMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

      const callModelWithRetry = async (modelName: string, attempts: number) => {
        let lastErr: unknown;
        for (let attempt = 1; attempt <= attempts; attempt++) {
          const remainingMs = MAX_TOTAL_AI_WAIT_MS - (Date.now() - requestStartedAt);
          if (remainingMs < 4_000) {
            throw lastErr ?? new Error('AI analysis timed out while waiting for upstream response.');
          }
          const perAttemptTimeoutMs = Math.min(18_000, remainingMs);
          try {
            return await ai.models.generateContent({
              model: modelName,
              contents: { parts: promptParts },
              config: {
                systemInstruction,
                responseMimeType: 'application/json',
                responseSchema,
                abortSignal: AbortSignal.timeout(perAttemptTimeoutMs),
              },
            });
          } catch (attemptErr) {
            lastErr = attemptErr;
            if (isDailyQuotaExhaustedError(attemptErr)) {
              throw attemptErr;
            }
            const stillHasTime =
              MAX_TOTAL_AI_WAIT_MS - (Date.now() - requestStartedAt) > 6_000;
            if (!isTransientUpstreamError(attemptErr) || attempt === attempts || !stillHasTime) {
              throw attemptErr;
            }
            await sleepMs(500 * attempt);
          }
        }
        throw lastErr;
      };

      const PRIMARY_AI_MODEL = 'gemini-3.5-flash-lite';
      const SECONDARY_AI_MODEL = 'gemini-3.1-flash-lite';

      let response;
      try {
        response = await callModelWithRetry(PRIMARY_AI_MODEL, 2);
      } catch (primaryErr) {
        const stillHasTime = MAX_TOTAL_AI_WAIT_MS - (Date.now() - requestStartedAt) > 5_000;
        if (
          stillHasTime &&
          (isTransientUpstreamError(primaryErr) || isDailyQuotaExhaustedError(primaryErr))
        ) {
          response = await callModelWithRetry(SECONDARY_AI_MODEL, 2);
        } else {
          throw primaryErr;
        }
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(500).json({
          error: 'AI service returned an empty response. Please try again.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        possibleCause: string;
        recommendedCategoryId: string;
        urgencyLevel: 'Low' | 'Medium' | 'High';
        isSafetyCritical: boolean;
        safetyWarning: string;
        recommendedSkills: string[];
        estimatedPriceMinPkr: number;
        estimatedPriceMaxPkr: number;
        safeTroubleshootingTips: string[];
        bookingDescription: string;
      };

      const safeCategoryId: ValidCategoryId = VALID_CATEGORY_IDS.includes(
        parsed.recommendedCategoryId as ValidCategoryId
      )
        ? (parsed.recommendedCategoryId as ValidCategoryId)
        : 'electrician';

      const minPrice = Math.max(800, Math.round(Number(parsed.estimatedPriceMinPkr) || 1500));
      const maxPrice = Math.max(
        minPrice + 500,
        Math.round(Number(parsed.estimatedPriceMaxPkr) || minPrice + 2000)
      );

      res.json({
        mode: 'live',
        configured: true,
        analysis: {
          possibleCause: parsed.possibleCause,
          recommendedCategoryId: safeCategoryId,
          recommendedCategoryName: CATEGORY_LABELS[safeCategoryId],
          urgencyLevel: parsed.urgencyLevel,
          isSafetyCritical: Boolean(parsed.isSafetyCritical),
          safetyWarning: parsed.safetyWarning,
          recommendedSkills: Array.isArray(parsed.recommendedSkills)
            ? parsed.recommendedSkills.slice(0, 4)
            : [],
          estimatedPriceMinPkr: minPrice,
          estimatedPriceMaxPkr: maxPrice,
          safeTroubleshootingTips: Array.isArray(parsed.safeTroubleshootingTips)
            ? parsed.safeTroubleshootingTips.slice(0, 4)
            : [],
          bookingDescription: parsed.bookingDescription,
        },
      });
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : 'Unexpected server error';
      const statusProp =
        err && typeof err === 'object' && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : undefined;

      const lowerMsg = rawMessage.toLowerCase();
      if (statusProp === 429 || lowerMsg.includes('resource_exhausted') || lowerMsg.includes('quota')) {
        res.status(429).json({
          error: 'AI analysis rate limit or daily quota exceeded. Please wait a moment and try again.',
          upstreamStatus: 429,
        });
        return;
      }
      if (
        statusProp === 400 &&
        (lowerMsg.includes('api_key_invalid') || lowerMsg.includes('api key'))
      ) {
        res.status(500).json({
          error: 'Server Gemini API key configuration error.',
          upstreamStatus: 400,
        });
        return;
      }
      if (statusProp === 403 || lowerMsg.includes('permission_denied')) {
        res.status(500).json({
          error: 'Gemini API permission denied for the configured key.',
          upstreamStatus: 403,
        });
        return;
      }
      if (statusProp === 404 || lowerMsg.includes('not_found')) {
        res.status(500).json({
          error: 'Configured AI model is unavailable right now.',
          upstreamStatus: 404,
        });
        return;
      }
      if (statusProp === 503 || lowerMsg.includes('unavailable') || lowerMsg.includes('high demand')) {
        res.status(500).json({
          error: 'The AI analysis service is temporarily experiencing high demand. Please retry in a few seconds.',
          upstreamStatus: 503,
        });
        return;
      }

      console.error('FIXORA AI Assistant error:', statusProp ?? 'unknown', rawMessage.slice(0, 200));
      res.status(500).json({
        error: 'Unable to complete live AI analysis right now. Please try again.',
        upstreamStatus: Number.isFinite(statusProp) ? statusProp : undefined,
      });
    }
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`FIXORA server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start FIXORA server:', err);
  process.exit(1);
});
