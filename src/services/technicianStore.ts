import { DEFAULT_CITY, SAMPLE_TECHNICIANS } from '../data/sampleData';
import {
  CategoryId,
  TechnicianAccount,
  TechnicianApprovalStatus,
} from '../types';
import { IS_FIREBASE_BOOKING_CONFIGURED } from './bookingStore';

/**
 * FIXORA Technician Repository (Firestore-Ready Demo Mode)
 * --------------------------------------------------------
 * Manages technician onboarding registrations, profile updates, approval
 * statuses, and availability state.
 *
 * Approval policy enforced:
 * - Every newly registered technician starts with `approvalStatus: 'Pending Approval'`.
 * - Pending, Rejected, and Suspended technicians are never exposed in public
 *   customer-facing approved technician lists.
 * - Because Firebase Auth & Firestore are not connected yet, profiles are saved
 *   locally in browser storage under a clearly labeled Temporary Demo Mode.
 */

const DEMO_TECHNICIANS_STORAGE_KEY = 'fixora_demo_technicians_v1';
const DEMO_ACTIVE_TECH_ID_KEY = 'fixora_demo_active_tech_id_v1';

export const WORKING_DAY_PRESETS = [
  'Mon – Sat',
  'Mon – Sun (All Week)',
  'Mon – Fri',
  'Tue – Sun',
] as const;

export const WORKING_HOUR_OPTIONS = [
  '07:00 AM',
  '08:00 AM',
  '09:00 AM',
  '10:00 AM',
  '11:00 AM',
  '12:00 PM',
  '01:00 PM',
  '02:00 PM',
  '03:00 PM',
  '04:00 PM',
  '05:00 PM',
  '06:00 PM',
  '07:00 PM',
  '08:00 PM',
  '09:00 PM',
  '10:00 PM',
] as const;

export const JOB_REJECTION_REASONS = [
  'Already booked on another urgent visit at this time',
  'Service address is outside my active working area',
  'Required specialized spare parts or equipment unavailable',
  'Personal emergency / temporarily unavailable',
  'Other reason',
] as const;

export const SUGGESTED_SKILLS_BY_CATEGORY: Record<CategoryId, string[]> = {
  electrician: [
    'DB & Breaker Diagnostics',
    'UPS & Inverter Setup',
    'House Wiring & Fault Tracing',
    'Earthing & Surge Protection',
  ],
  plumbing: [
    'Concealed Leak Detection',
    'Water Motor & Pump Repair',
    'Sanitary & Mixer Fitting',
    'Drain Line Clearance',
  ],
  'ac-technician': [
    'Inverter PCB Diagnostics',
    'R-32 / R-410A Gas Refill',
    'Master Jet Coil Service',
    'Split AC Installation',
  ],
  painting: [
    'Interior Emulsion Coating',
    'Damp Wall Treatment',
    'Weather-Shield Exterior Paint',
    'Wood Polish & Primer',
  ],
  carpentry: [
    'Door Alignment & Planing',
    'Smart & Mortise Lock Fitting',
    'Kitchen Cabinet Hinges',
    'Wardrobe Channel Repair',
  ],
  'appliance-repair': [
    'Inverter Refrigerator Repair',
    'Automatic Washing Machine',
    'Microwave & Oven Servicing',
    'Compressor & Relay Testing',
  ],
  'cleaning-services': [
    'Kitchen Deep Degreasing',
    'Bathroom Descaling',
    'Water Tank Sanitization',
    'Sofa & Carpet Shampoo',
  ],
  'cctv-installation': [
    'HD & IP Camera Mounting',
    'DVR / NVR Setup',
    'Mobile Remote Viewing',
    'Concealed Security Cabling',
  ],
  'generator-repair': [
    'Generator Oil & Tune-Up',
    'ATS Panel Wiring',
    'Carburetor & Spark Service',
    'Voltage Output Calibration',
  ],
  'solar-services': [
    'Solar Panel Wash & Care',
    'Hybrid Inverter Setup',
    'DC/AC Surge Protection',
    'Battery Bank Health Check',
  ],
};

function buildSeededDemoTechnicians(): TechnicianAccount[] {
  const baselineTimestamp = '2026-01-15T09:00:00.000Z';
  return SAMPLE_TECHNICIANS.map((sample, idx) => ({
    id: sample.id,
    fullName: sample.name,
    email: `${sample.name.toLowerCase().replace(/\s+/g, '.')}@demo.fixora.local`,
    phone: idx === 0 ? '0300-4112201' : idx === 1 ? '0301-5112202' : idx === 2 ? '0302-6112203' : '0304-7112204',
    photoDataUrl: sample.avatarUrl,
    city: idx === 0 ? DEFAULT_CITY : sample.city,
    workingArea:
      idx === 0
        ? 'Farid Town, Shadman Town, Civil Lines & Satellite Town'
        : `Central Residential Sectors, ${sample.city}`,
    categoryIds: [sample.categoryId],
    skills: [...sample.skills],
    specialization: sample.specialization,
    experienceYears: sample.experienceYears,
    bio: sample.bio,
    startingPricePkr: sample.startingPricePkr,
    isAvailable: true,
    workingDays: 'Mon – Sat',
    workingHoursStart: '09:00 AM',
    workingHoursEnd: '07:00 PM',
    approvalStatus: 'Approved' as TechnicianApprovalStatus,
    approvalNote: 'Pre-approved Demo Technician workspace for testing assigned job workflows.',
    rating: sample.rating,
    isDemoSeed: true,
    storageMode: IS_FIREBASE_BOOKING_CONFIGURED ? 'firestore' : 'demo-local',
    createdAt: baselineTimestamp,
    updatedAt: baselineTimestamp,
  }));
}

function saveTechnicianAccounts(accounts: TechnicianAccount[]): void {
  try {
    window.localStorage.setItem(DEMO_TECHNICIANS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Strip large uploaded file previews if browser storage quota is exceeded
    const compact = accounts.map((acc) => ({
      ...acc,
      verificationDocDataUrl: undefined,
      photoDataUrl: acc.photoDataUrl?.startsWith('data:') ? undefined : acc.photoDataUrl,
    }));
    try {
      window.localStorage.setItem(DEMO_TECHNICIANS_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Retain active React state
    }
  }
}

export function loadTechnicianAccounts(): TechnicianAccount[] {
  const seeded = buildSeededDemoTechnicians();
  try {
    const raw = window.localStorage.getItem(DEMO_TECHNICIANS_STORAGE_KEY);
    if (!raw) {
      saveTechnicianAccounts(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      saveTechnicianAccounts(seeded);
      return seeded;
    }
    // Merge any missing seeded demo profiles so booking assignment IDs always resolve
    const existingIds = new Set((parsed as TechnicianAccount[]).map((item) => item.id));
    const merged = [
      ...(parsed as TechnicianAccount[]),
      ...seeded.filter((s) => !existingIds.has(s.id)),
    ];
    return merged;
  } catch {
    return seeded;
  }
}

export function loadActiveTechnicianId(accounts: TechnicianAccount[]): string {
  try {
    const saved = window.localStorage.getItem(DEMO_ACTIVE_TECH_ID_KEY);
    if (saved && accounts.some((acc) => acc.id === saved)) {
      return saved;
    }
  } catch {
    // Fallback below
  }
  return accounts[0]?.id ?? 'tech-sample-01';
}

export function saveActiveTechnicianId(techId: string): void {
  try {
    window.localStorage.setItem(DEMO_ACTIVE_TECH_ID_KEY, techId);
  } catch {
    // Ignore storage error
  }
}

export function generateTechnicianApplicationId(): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `TECH-${y}${m}-${rand}`;
}

export interface RegisterTechnicianInput {
  fullName: string;
  email: string;
  phone: string;
  photoDataUrl?: string;
  photoName?: string;
  city: string;
  workingArea: string;
  categoryIds: CategoryId[];
  skills: string[];
  specialization: string;
  experienceYears: number;
  bio: string;
  startingPricePkr: number;
  isAvailable: boolean;
  workingDays: string;
  workingHoursStart: string;
  workingHoursEnd: string;
  verificationDocName?: string;
  verificationDocType?: string;
  verificationDocSizeLabel?: string;
  verificationDocDataUrl?: string;
}

/**
 * Creates a new technician application.
 * Strictly initializes `approvalStatus` to `'Pending Approval'` so new
 * technicians cannot appear as approved/available to customers prior to Admin review.
 */
export function registerTechnicianAccount(input: RegisterTechnicianInput): {
  account: TechnicianAccount;
  accounts: TechnicianAccount[];
} {
  const existing = loadTechnicianAccounts();
  const nowIso = new Date().toISOString();

  const newAccount: TechnicianAccount = {
    id: generateTechnicianApplicationId(),
    fullName: input.fullName.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
    photoDataUrl: input.photoDataUrl,
    photoName: input.photoName,
    city: input.city || DEFAULT_CITY,
    workingArea: input.workingArea.trim(),
    categoryIds: input.categoryIds,
    skills: input.skills.map((s) => s.trim()).filter(Boolean),
    specialization: input.specialization.trim(),
    experienceYears: input.experienceYears,
    bio: input.bio.trim(),
    startingPricePkr: input.startingPricePkr,
    isAvailable: input.isAvailable,
    workingDays: input.workingDays,
    workingHoursStart: input.workingHoursStart,
    workingHoursEnd: input.workingHoursEnd,
    verificationDocName: input.verificationDocName,
    verificationDocType: input.verificationDocType,
    verificationDocSizeLabel: input.verificationDocSizeLabel,
    verificationDocDataUrl: input.verificationDocDataUrl,
    approvalStatus: 'Pending Approval',
    approvalNote:
      'Application submitted and awaiting FIXORA Admin verification. Your profile remains hidden from customers until approved.',
    isDemoSeed: false,
    storageMode: IS_FIREBASE_BOOKING_CONFIGURED ? 'firestore' : 'demo-local',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const updated = [newAccount, ...existing];
  saveTechnicianAccounts(updated);
  saveActiveTechnicianId(newAccount.id);

  return { account: newAccount, accounts: updated };
}

export function updateTechnicianAccountProfile(
  technicianId: string,
  updates: Partial<RegisterTechnicianInput>
): { accounts: TechnicianAccount[]; updatedAccount?: TechnicianAccount; error?: string } {
  const existing = loadTechnicianAccounts();
  const target = existing.find((item) => item.id === technicianId);

  if (!target) {
    return { accounts: existing, error: 'Technician profile not found.' };
  }

  const nowIso = new Date().toISOString();
  let updatedAccount: TechnicianAccount | undefined;

  const updatedList = existing.map((item) => {
    if (item.id !== technicianId) return item;
    updatedAccount = {
      ...item,
      fullName: updates.fullName !== undefined ? updates.fullName.trim() : item.fullName,
      email: updates.email !== undefined ? updates.email.trim() : item.email,
      phone: updates.phone !== undefined ? updates.phone.trim() : item.phone,
      photoDataUrl:
        updates.photoDataUrl !== undefined ? updates.photoDataUrl : item.photoDataUrl,
      photoName: updates.photoName !== undefined ? updates.photoName : item.photoName,
      city: updates.city !== undefined ? updates.city || DEFAULT_CITY : item.city,
      workingArea:
        updates.workingArea !== undefined ? updates.workingArea.trim() : item.workingArea,
      categoryIds: updates.categoryIds !== undefined ? updates.categoryIds : item.categoryIds,
      skills:
        updates.skills !== undefined
          ? updates.skills.map((s) => s.trim()).filter(Boolean)
          : item.skills,
      specialization:
        updates.specialization !== undefined
          ? updates.specialization.trim()
          : item.specialization,
      experienceYears:
        updates.experienceYears !== undefined ? updates.experienceYears : item.experienceYears,
      bio: updates.bio !== undefined ? updates.bio.trim() : item.bio,
      startingPricePkr:
        updates.startingPricePkr !== undefined
          ? updates.startingPricePkr
          : item.startingPricePkr,
      isAvailable: updates.isAvailable !== undefined ? updates.isAvailable : item.isAvailable,
      workingDays: updates.workingDays !== undefined ? updates.workingDays : item.workingDays,
      workingHoursStart:
        updates.workingHoursStart !== undefined
          ? updates.workingHoursStart
          : item.workingHoursStart,
      workingHoursEnd:
        updates.workingHoursEnd !== undefined ? updates.workingHoursEnd : item.workingHoursEnd,
      verificationDocName:
        updates.verificationDocName !== undefined
          ? updates.verificationDocName
          : item.verificationDocName,
      verificationDocType:
        updates.verificationDocType !== undefined
          ? updates.verificationDocType
          : item.verificationDocType,
      verificationDocSizeLabel:
        updates.verificationDocSizeLabel !== undefined
          ? updates.verificationDocSizeLabel
          : item.verificationDocSizeLabel,
      verificationDocDataUrl:
        updates.verificationDocDataUrl !== undefined
          ? updates.verificationDocDataUrl
          : item.verificationDocDataUrl,
      updatedAt: nowIso,
    };
    return updatedAccount;
  });

  saveTechnicianAccounts(updatedList);
  return { accounts: updatedList, updatedAccount };
}

export function toggleTechnicianAvailability(
  technicianId: string,
  nextAvailable: boolean
): { accounts: TechnicianAccount[]; error?: string } {
  const existing = loadTechnicianAccounts();
  const target = existing.find((item) => item.id === technicianId);

  if (!target) {
    return { accounts: existing, error: 'Technician account not found.' };
  }
  if (target.approvalStatus === 'Suspended' || target.approvalStatus === 'Rejected') {
    return {
      accounts: existing,
      error: `Availability cannot be changed while account status is "${target.approvalStatus}".`,
    };
  }

  const res = updateTechnicianAccountProfile(technicianId, { isAvailable: nextAvailable });
  return { accounts: res.accounts, error: res.error };
}

/**
 * Strictly returns only Admin-approved technicians so pending, rejected,
 * or suspended technicians are never exposed to customers.
 */
export function getApprovedPublicTechnicians(
  accounts: TechnicianAccount[]
): TechnicianAccount[] {
  return accounts.filter(
    (account) => account.approvalStatus === 'Approved' && account.isAvailable
  );
}

export function getTechnicianInitials(fullName: string): string {
  return (
    fullName
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'TX'
  );
}
