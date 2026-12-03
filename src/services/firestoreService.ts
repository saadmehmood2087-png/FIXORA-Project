import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { DEFAULT_CITY, SERVICE_CATEGORIES } from '../data/sampleData';
import {
  BookingRecord,
  CategoryId,
  CustomerProfile,
  TechnicianAccount,
  TechnicianApprovalStatus,
  TechnicianProfileFormInput,
} from '../types';
import {
  getFirebaseAuth,
  getFirebaseDb,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from './firebase';

const USERS_COLLECTION = 'users';
const BOOKINGS_COLLECTION = 'bookings';
/** Keep inline photo previews well under Firestore's 1 MiB document size ceiling. */
const MAX_INLINE_PHOTO_CHARS = 350_000;

const VALID_CATEGORY_ID_SET = new Set<CategoryId>(
  SERVICE_CATEGORIES.map((category) => category.id)
);

function resolveCategoryIdsFromDoc(
  rawCategoryIds: unknown,
  primarySkill: string,
  specialization: string
): CategoryId[] {
  const collected: CategoryId[] = [];
  if (Array.isArray(rawCategoryIds)) {
    for (const item of rawCategoryIds) {
      if (typeof item === 'string' && VALID_CATEGORY_ID_SET.has(item as CategoryId)) {
        const catId = item as CategoryId;
        if (!collected.includes(catId)) collected.push(catId);
      }
    }
  }

  const labelCandidate = (primarySkill || specialization || '').trim().toLowerCase();
  if (labelCandidate) {
    const matched = SERVICE_CATEGORIES.find(
      (cat) =>
        cat.id === labelCandidate ||
        cat.name.toLowerCase() === labelCandidate ||
        labelCandidate.includes(cat.name.toLowerCase()) ||
        labelCandidate.includes(cat.id.replace('-', ' '))
    );
    if (matched && !collected.includes(matched.id)) {
      collected.unshift(matched.id);
    }
  }

  return collected;
}

export function calculateTechnicianProfileCompletion(
  profile: Partial<TechnicianAccount> | null | undefined
): { percentage: number; missingFields: string[]; isComplete: boolean } {
  const checks: Array<{ label: string; done: boolean }> = [
    {
      label: 'Full Name',
      done: Boolean(profile?.fullName && profile.fullName.trim().length >= 2),
    },
    {
      label: 'Phone Number',
      done: Boolean(
        profile?.phone &&
          profile.phone.trim() &&
          profile.phone.trim().toLowerCase() !== 'not provided'
      ),
    },
    {
      label: 'Email Address',
      done: Boolean(profile?.email && profile.email.includes('@')),
    },
    {
      label: 'City',
      done: Boolean(profile?.city && profile.city.trim().length >= 2),
    },
    {
      label: 'Primary Skill',
      done: Boolean(
        (profile?.primarySkill && profile.primarySkill.trim().length >= 2) ||
          (profile?.categoryIds && profile.categoryIds.length > 0)
      ),
    },
    {
      label: 'Additional Skills',
      done: Boolean(profile?.skills && profile.skills.length > 0),
    },
    {
      label: 'Experience (Years)',
      done:
        typeof profile?.experienceYears === 'number' &&
        Number.isFinite(profile.experienceYears) &&
        profile.experienceYears >= 0 &&
        Boolean(profile?.profileCompleted || profile.experienceYears > 0 || (profile?.bio && profile.bio.trim().length >= 10)),
    },
    {
      label: 'Professional Bio',
      done: Boolean(profile?.bio && profile.bio.trim().length >= 15),
    },
    {
      label: 'Working Areas',
      done: Boolean(profile?.workingArea && profile.workingArea.trim().length >= 3),
    },
    {
      label: 'Working Schedule',
      done: Boolean(
        profile?.workingDays &&
          profile?.workingHoursStart &&
          profile?.workingHoursEnd
      ),
    },
  ];

  const completedCount = checks.filter((item) => item.done).length;
  const percentage = Math.round((completedCount / checks.length) * 100);
  const missingFields = checks.filter((item) => !item.done).map((item) => item.label);
  const isComplete =
    checks.find((c) => c.label === 'Full Name')?.done === true &&
    checks.find((c) => c.label === 'Phone Number')?.done === true &&
    checks.find((c) => c.label === 'City')?.done === true &&
    checks.find((c) => c.label === 'Primary Skill')?.done === true &&
    checks.find((c) => c.label === 'Additional Skills')?.done === true &&
    checks.find((c) => c.label === 'Working Areas')?.done === true &&
    checks.find((c) => c.label === 'Professional Bio')?.done === true;

  return { percentage, missingFields, isComplete };
}

export function mapFirestoreUserDocToTechnicianAccount(
  uid: string,
  data: Record<string, unknown>,
  fallback?: { displayName?: string; email?: string }
): TechnicianAccount {
  const approvalStatus: TechnicianApprovalStatus =
    data.approvalStatus === 'Pending Approval' ||
    data.approvalStatus === 'Approved' ||
    data.approvalStatus === 'Rejected' ||
    data.approvalStatus === 'Suspended'
      ? data.approvalStatus
      : 'Pending Approval';

  const nowIso =
    typeof data.updatedAt === 'string' && data.updatedAt
      ? data.updatedAt
      : new Date().toISOString();

  const rawFullName =
    typeof data.fullName === 'string' && data.fullName.trim()
      ? data.fullName.trim()
      : typeof data.name === 'string' && data.name.trim()
      ? data.name.trim()
      : fallback?.displayName?.trim() || '';

  const email =
    typeof data.email === 'string' && data.email.trim()
      ? data.email.trim()
      : fallback?.email?.trim() || '';

  const fullName =
    rawFullName || (email ? email.split('@')[0] : 'FIXORA Technician');

  const city =
    typeof data.city === 'string' && data.city.trim()
      ? data.city.trim()
      : DEFAULT_CITY;

  const workingArea =
    typeof data.workingArea === 'string' && data.workingArea.trim()
      ? data.workingArea.trim()
      : typeof data.address === 'string' && data.address.trim()
      ? data.address.trim()
      : '';

  const primarySkill =
    typeof data.primarySkill === 'string' && data.primarySkill.trim()
      ? data.primarySkill.trim()
      : typeof data.specialization === 'string' &&
        data.specialization.trim() &&
        data.specialization.trim() !== 'Registered FIXORA Technician'
      ? data.specialization.trim()
      : '';

  const categoryIds = resolveCategoryIdsFromDoc(
    data.categoryIds,
    primarySkill,
    typeof data.specialization === 'string' ? data.specialization : ''
  );

  const resolvedPrimarySkill =
    primarySkill ||
    (categoryIds[0]
      ? SERVICE_CATEGORIES.find((cat) => cat.id === categoryIds[0])?.name || ''
      : '');

  const specialization =
    typeof data.specialization === 'string' && data.specialization.trim()
      ? data.specialization.trim()
      : resolvedPrimarySkill || 'Technician Profile Pending Completion';

  const skills = Array.isArray(data.skills)
    ? data.skills
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
    : [];

  const experienceYears =
    typeof data.experienceYears === 'number' && Number.isFinite(data.experienceYears)
      ? Math.max(0, Math.min(60, Math.round(data.experienceYears)))
      : 0;

  const startingPricePkr =
    typeof data.startingPricePkr === 'number' && Number.isFinite(data.startingPricePkr)
      ? Math.max(500, Math.round(data.startingPricePkr))
      : 1500;

  const bio = typeof data.bio === 'string' ? data.bio.trim() : '';

  const workingDays =
    typeof data.workingDays === 'string' && data.workingDays.trim()
      ? data.workingDays.trim()
      : 'Mon – Sat';
  const workingHoursStart =
    typeof data.workingHoursStart === 'string' && data.workingHoursStart.trim()
      ? data.workingHoursStart.trim()
      : '09:00 AM';
  const workingHoursEnd =
    typeof data.workingHoursEnd === 'string' && data.workingHoursEnd.trim()
      ? data.workingHoursEnd.trim()
      : '07:00 PM';

  const isAvailable =
    approvalStatus !== 'Suspended' &&
    approvalStatus !== 'Rejected' &&
    data.isAvailable !== false;

  const mapped: TechnicianAccount = {
    id: uid,
    fullName,
    email,
    phone: typeof data.phone === 'string' ? data.phone.trim() : '',
    city,
    workingArea,
    primarySkill: resolvedPrimarySkill,
    categoryIds,
    skills,
    specialization,
    experienceYears,
    bio,
    startingPricePkr,
    isAvailable,
    workingDays,
    workingHoursStart,
    workingHoursEnd,
    approvalStatus,
    approvalNote:
      typeof data.approvalNote === 'string' && data.approvalNote.trim()
        ? data.approvalNote.trim()
        : approvalStatus === 'Pending Approval'
        ? 'Awaiting FIXORA Admin review and verification.'
        : 'Firebase-authenticated technician account.',
    profileCompleted:
      data.profileCompleted === true ||
      calculateTechnicianProfileCompletion({
        fullName,
        phone: typeof data.phone === 'string' ? data.phone.trim() : '',
        email,
        city,
        primarySkill: resolvedPrimarySkill,
        categoryIds,
        skills,
        experienceYears,
        bio,
        workingArea,
        workingDays,
        workingHoursStart,
        workingHoursEnd,
      }).isComplete,
    isDemoSeed: false,
    storageMode: 'firestore',
    createdAt: typeof data.createdAt === 'string' && data.createdAt ? data.createdAt : nowIso,
    updatedAt: nowIso,
  };

  return mapped;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        clean[k] = stripUndefinedDeep(v);
      }
    }
    return clean as T;
  }
  return value;
}

function sanitizeBookingForFirestore(record: BookingRecord): Record<string, unknown> {
  const safePhotoDataUrl =
    record.problemPhotoDataUrl && record.problemPhotoDataUrl.length <= MAX_INLINE_PHOTO_CHARS
      ? record.problemPhotoDataUrl
      : undefined;

  const safeServiceImageUrl =
    record.serviceImageUrl && record.serviceImageUrl.length <= MAX_INLINE_PHOTO_CHARS
      ? record.serviceImageUrl
      : undefined;

  const safeTechAvatarUrl =
    record.assignedTechnicianAvatarUrl &&
    record.assignedTechnicianAvatarUrl.length <= MAX_INLINE_PHOTO_CHARS
      ? record.assignedTechnicianAvatarUrl
      : undefined;

  const normalized: BookingRecord = {
    ...record,
    serviceImageUrl: safeServiceImageUrl,
    assignedTechnicianAvatarUrl: safeTechAvatarUrl,
    problemPhotoDataUrl: safePhotoDataUrl,
    storageMode: 'firestore',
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

  return stripUndefinedDeep(normalized) as unknown as Record<string, unknown>;
}

export function getReadableFirestoreErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    const inner = (parsed.error || raw).toLowerCase();
    if (inner.includes('permission') || inner.includes('insufficient')) {
      return 'Permission denied by Firestore security rules. Please verify your signed-in account access.';
    }
    if (inner.includes('offline') || inner.includes('unavailable')) {
      return 'Unable to reach Firestore right now. Check your internet connection and Firebase configuration.';
    }
    if (inner.includes('quota')) {
      return 'Firestore quota exceeded. Please try again later.';
    }
    return parsed.error || 'Could not sync data with Firestore.';
  } catch {
    if (raw.toLowerCase().includes('permission')) {
      return 'Permission denied by Firestore security rules. Please verify your signed-in account access.';
    }
    return raw || 'Could not sync data with Firestore.';
  }
}

export function isFirestoreAvailable(): boolean {
  return isFirebaseConfigured && getFirebaseDb() !== null;
}

/**
 * Fetches a user's profile document from `users/{uid}` including authoritative role.
 */
export async function fetchCustomerProfileFromFirestore(
  uid: string
): Promise<(CustomerProfile & { role?: 'customer' | 'technician' | 'admin' }) | null> {
  const db = getFirebaseDb();
  if (!db) return null;

  const path = `${USERS_COLLECTION}/${uid}`;
  try {
    const snap = await getDoc(doc(db, USERS_COLLECTION, uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<CustomerProfile> & {
      role?: string;
      fullName?: string;
      workingArea?: string;
    };
    const resolvedRole =
      data.role === 'admin' || data.role === 'technician' || data.role === 'customer'
        ? data.role
        : undefined;
    const resolvedName =
      typeof data.fullName === 'string' && data.fullName.trim()
        ? data.fullName.trim()
        : typeof data.name === 'string' && data.name.trim()
        ? data.name.trim()
        : 'FIXORA Customer';
    return {
      id: uid,
      name: resolvedName,
      phone: typeof data.phone === 'string' ? data.phone : '',
      email: typeof data.email === 'string' ? data.email : '',
      city: typeof data.city === 'string' && data.city ? data.city : DEFAULT_CITY,
      address:
        typeof data.address === 'string' && data.address
          ? data.address
          : typeof data.workingArea === 'string'
          ? data.workingArea
          : '',
      authMode: 'firebase-auth',
      updatedAt:
        typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
      role: resolvedRole,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Ensures an initial non-admin `users/{uid}` document exists (used during signup
 * and automatic profile synchronization on sign-in for previously un-synced Auth accounts).
 */
export async function ensureUserProfileDocInFirestore(params: {
  uid: string;
  name: string;
  email: string;
  role: 'customer' | 'technician';
}): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;

  const docRef = doc(db, USERS_COLLECTION, params.uid);
  const path = `${USERS_COLLECTION}/${params.uid}`;
  const nowIso = new Date().toISOString();
  const safeName = (params.name || params.email.split('@')[0] || 'FIXORA User').trim();
  const safeEmail = params.email.trim();

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      const createPayload =
        params.role === 'technician'
          ? stripUndefinedDeep({
              id: params.uid,
              name: safeName,
              fullName: safeName,
              email: safeEmail,
              phone: '',
              city: DEFAULT_CITY,
              address: '',
              workingArea: '',
              primarySkill: '',
              specialization: '',
              categoryIds: [],
              skills: [],
              experienceYears: 0,
              bio: '',
              startingPricePkr: 1500,
              isAvailable: true,
              workingDays: 'Mon – Sat',
              workingHoursStart: '09:00 AM',
              workingHoursEnd: '07:00 PM',
              profileCompleted: false,
              approvalStatus: 'Pending Approval',
              role: 'technician',
              authMode: 'firebase-auth',
              createdAt: nowIso,
              updatedAt: nowIso,
            })
          : stripUndefinedDeep({
              id: params.uid,
              name: safeName,
              email: safeEmail,
              phone: '',
              city: DEFAULT_CITY,
              address: '',
              role: 'customer',
              authMode: 'firebase-auth',
              createdAt: nowIso,
              updatedAt: nowIso,
            });

      await setDoc(docRef, createPayload);
      return;
    }

    const existing = snap.data() as Record<string, unknown>;
    if (existing.role === 'admin') {
      return;
    }

    const repairFields: Record<string, unknown> = {};
    if (existing.role !== 'customer' && existing.role !== 'technician') {
      repairFields.role = params.role;
    }
    if (
      (existing.role === 'technician' || repairFields.role === 'technician') &&
      typeof existing.approvalStatus !== 'string'
    ) {
      repairFields.approvalStatus = 'Pending Approval';
    }
    if (typeof existing.name !== 'string' || !existing.name.trim()) {
      repairFields.name = safeName;
    }
    if (typeof existing.email !== 'string' || !existing.email.trim()) {
      repairFields.email = safeEmail;
    }
    if (Object.keys(repairFields).length > 0) {
      repairFields.id = params.uid;
      repairFields.authMode = 'firebase-auth';
      repairFields.updatedAt = nowIso;
      await setDoc(docRef, stripUndefinedDeep(repairFields), { merge: true });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Saves/merges a user's profile document into `users/{uid}`.
 * Never allows writing `role: 'admin'` or editing `approvalStatus` from client code.
 */
export async function saveCustomerProfileToFirestore(
  uid: string,
  profile: Partial<CustomerProfile>,
  role?: 'customer' | 'technician'
): Promise<CustomerProfile> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firestore is not configured.');
  }

  const docRef = doc(db, USERS_COLLECTION, uid);
  const path = `${USERS_COLLECTION}/${uid}`;
  const nowIso = new Date().toISOString();
  const normalized: CustomerProfile = {
    id: uid,
    name: (profile.name || 'FIXORA Customer').trim(),
    phone: (profile.phone || '').trim(),
    email: (profile.email || '').trim(),
    city: profile.city || DEFAULT_CITY,
    address: (profile.address || '').trim(),
    authMode: 'firebase-auth',
    updatedAt: nowIso,
  };

  try {
    const existingSnap = await getDoc(docRef);
    const existingData = existingSnap.exists()
      ? (existingSnap.data() as Record<string, unknown>)
      : null;

    const safeRole =
      existingData?.role === 'customer' || existingData?.role === 'technician'
        ? existingData.role
        : existingData?.role === 'admin'
        ? undefined
        : role === 'customer' || role === 'technician'
        ? role
        : undefined;

    const payload = stripUndefinedDeep({
      ...normalized,
      ...(safeRole ? { role: safeRole } : {}),
      ...(!existingSnap.exists() ? { createdAt: nowIso } : {}),
      ...(!existingSnap.exists() && safeRole === 'technician'
        ? { approvalStatus: 'Pending Approval', isAvailable: true, profileCompleted: false }
        : {}),
    });

    await setDoc(docRef, payload, { merge: true });
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Saves the complete Technician Profile in `users/{uid}` using the authenticated UID as doc ID.
 * Security guarantees:
 * - Enforces `role: 'technician'` (never `'admin'`).
 * - Never allows technicians to modify their own `approvalStatus` or `approvalNote`.
 * - Initializes `approvalStatus: 'Pending Approval'` only if not yet present on the document.
 */
export async function saveTechnicianProfileToFirestore(
  uid: string,
  input: TechnicianProfileFormInput
): Promise<TechnicianAccount> {
  const db = getFirebaseDb();
  const currentUser = getFirebaseAuth()?.currentUser;
  if (!db) {
    throw new Error('Firestore is not configured.');
  }
  if (!currentUser || currentUser.uid !== uid) {
    throw new Error('You must be signed in as this technician account to save your profile.');
  }

  const docRef = doc(db, USERS_COLLECTION, uid);
  const path = `${USERS_COLLECTION}/${uid}`;
  const nowIso = new Date().toISOString();

  const fullName = input.fullName.trim();
  const phone = input.phone.trim();
  const email = (currentUser.email || input.email || '').trim();
  const city = input.city.trim() || DEFAULT_CITY;
  const workingArea = input.workingArea.trim();
  const primarySkill = input.primarySkill.trim();
  const categoryIds = resolveCategoryIdsFromDoc(
    input.categoryIds,
    primarySkill,
    primarySkill
  );
  const cleanSkills = Array.from(
    new Set(input.skills.map((item) => item.trim()).filter(Boolean))
  ).slice(0, 25);
  const experienceYears = Math.max(
    0,
    Math.min(60, Math.round(Number(input.experienceYears) || 0))
  );
  const bio = input.bio.trim();
  const workingDays = input.workingDays.trim() || 'Mon – Sat';
  const workingHoursStart = input.workingHoursStart.trim() || '09:00 AM';
  const workingHoursEnd = input.workingHoursEnd.trim() || '07:00 PM';
  const startingPricePkr = Math.max(
    500,
    Math.min(500_000, Math.round(Number(input.startingPricePkr) || 1500))
  );

  const completion = calculateTechnicianProfileCompletion({
    fullName,
    phone,
    email,
    city,
    primarySkill,
    categoryIds,
    skills: cleanSkills,
    experienceYears,
    bio,
    workingArea,
    workingDays,
    workingHoursStart,
    workingHoursEnd,
    profileCompleted: true,
  });

  try {
    const existingSnap = await getDoc(docRef);
    const existingData = existingSnap.exists()
      ? (existingSnap.data() as Record<string, unknown>)
      : {};

    if (existingData.role === 'admin') {
      throw new Error('Administrator accounts cannot be converted to technician profiles.');
    }

    const existingStatus = existingData.approvalStatus;
    const isLockedUnavailable =
      existingStatus === 'Suspended' || existingStatus === 'Rejected';
    const nextIsAvailable = isLockedUnavailable ? false : Boolean(input.isAvailable);

    const payload: Record<string, unknown> = stripUndefinedDeep({
      id: uid,
      name: fullName,
      fullName,
      phone,
      email,
      city,
      address: workingArea,
      workingArea,
      primarySkill,
      specialization: primarySkill,
      categoryIds,
      skills: cleanSkills,
      experienceYears,
      bio,
      startingPricePkr,
      isAvailable: nextIsAvailable,
      workingDays,
      workingHoursStart,
      workingHoursEnd,
      profileCompleted: completion.isComplete,
      authMode: 'firebase-auth',
      updatedAt: nowIso,
      // Only set role on create or repair missing role; keep existing 'technician'
      ...(!existingSnap.exists() || existingData.role !== 'technician'
        ? { role: 'technician' }
        : {}),
      ...(!existingSnap.exists() ? { createdAt: nowIso } : {}),
      // Never overwrite an existing approvalStatus; initialize only if absent
      ...(typeof existingStatus !== 'string'
        ? { approvalStatus: 'Pending Approval' }
        : {}),
    });

    await setDoc(docRef, payload, { merge: true });

    return mapFirestoreUserDocToTechnicianAccount(
      uid,
      { ...existingData, ...payload },
      { displayName: fullName, email }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Subscribes in real time to the signed-in technician's profile document at `users/{uid}`.
 */
export function subscribeToTechnicianProfile(
  uid: string,
  fallback: { displayName: string; email: string },
  onProfile: (profile: TechnicianAccount) => void,
  onError?: (error: unknown) => void
): () => void {
  const db = getFirebaseDb();
  if (!db || !uid) return () => {};

  const path = `${USERS_COLLECTION}/${uid}`;
  return onSnapshot(
    doc(db, USERS_COLLECTION, uid),
    (snap) => {
      const data = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
      onProfile(mapFirestoreUserDocToTechnicianAccount(uid, data, fallback));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

/**
 * Subscribes in real time to the signed-in user's profile document at `users/{uid}`.
 */
export function subscribeToCustomerProfile(
  uid: string,
  fallback: { displayName: string; email: string },
  onProfile: (profile: CustomerProfile) => void,
  onError?: (error: unknown) => void
): () => void {
  const db = getFirebaseDb();
  if (!db) return () => {};

  const path = `${USERS_COLLECTION}/${uid}`;
  return onSnapshot(
    doc(db, USERS_COLLECTION, uid),
    (snap) => {
      if (!snap.exists()) {
        onProfile({
          id: uid,
          name: fallback.displayName || 'FIXORA Customer',
          phone: '',
          email: fallback.email || '',
          city: DEFAULT_CITY,
          address: '',
          authMode: 'firebase-auth',
          updatedAt: new Date().toISOString(),
        });
        return;
      }

      const data = snap.data() as Partial<CustomerProfile> & {
        fullName?: string;
        workingArea?: string;
      };
      const resolvedName =
        typeof data.fullName === 'string' && data.fullName.trim()
          ? data.fullName.trim()
          : typeof data.name === 'string' && data.name.trim()
          ? data.name
          : fallback.displayName || 'FIXORA Customer';
      onProfile({
        id: uid,
        name: resolvedName,
        phone: typeof data.phone === 'string' ? data.phone : '',
        email:
          typeof data.email === 'string' && data.email.trim()
            ? data.email
            : fallback.email || '',
        city: typeof data.city === 'string' && data.city ? data.city : DEFAULT_CITY,
        address:
          typeof data.address === 'string' && data.address
            ? data.address
            : typeof data.workingArea === 'string'
            ? data.workingArea
            : '',
        authMode: 'firebase-auth',
        updatedAt:
          typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

/**
 * Subscribes in real time to bookings owned by the signed-in customer (`customerId == uid`).
 */
export function subscribeToCustomerBookings(
  customerId: string,
  onBookings: (bookings: BookingRecord[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const db = getFirebaseDb();
  const currentUid = getFirebaseAuth()?.currentUser?.uid;
  if (!db || !customerId || !currentUid || currentUid !== customerId) {
    onBookings([]);
    return () => {};
  }

  const bookingsQuery = query(
    collection(db, BOOKINGS_COLLECTION),
    where('customerId', '==', customerId)
  );

  return onSnapshot(
    bookingsQuery,
    (snapshot) => {
      const records: BookingRecord[] = [];
      for (const docSnap of snapshot.docs) {
        const data = docSnap.data() as BookingRecord;
        if (data.customerId !== customerId) continue;
        records.push({
          ...data,
          id: data.id || docSnap.id,
          storageMode: 'firestore',
        });
      }

      records.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onBookings(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, BOOKINGS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

/**
 * Persists a newly created booking record to `bookings/{booking.id}`.
 */
export async function createBookingInFirestore(
  booking: BookingRecord
): Promise<BookingRecord> {
  const db = getFirebaseDb();
  const currentUser = getFirebaseAuth()?.currentUser;
  if (!db) {
    throw new Error('Firestore is not configured.');
  }
  if (!currentUser) {
    throw new Error('Please sign in with your FIXORA account before submitting a cloud booking.');
  }

  const payload = sanitizeBookingForFirestore({
    ...booking,
    customerId: currentUser.uid,
  });
  const path = `${BOOKINGS_COLLECTION}/${booking.id}`;

  try {
    await setDoc(doc(db, BOOKINGS_COLLECTION, booking.id), payload);
    return payload as unknown as BookingRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Updates an existing booking record in `bookings/{bookingId}` (e.g., cancellation or reschedule).
 */
export async function updateBookingInFirestore(
  bookingId: string,
  updates: Partial<BookingRecord>
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firestore is not configured.');
  }

  const cleanUpdates = stripUndefinedDeep({
    ...updates,
    storageMode: 'firestore',
    updatedAt: updates.updatedAt || new Date().toISOString(),
  });
  const path = `${BOOKINGS_COLLECTION}/${bookingId}`;

  try {
    await updateDoc(doc(db, BOOKINGS_COLLECTION, bookingId), cleanUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Looks up a single booking document by Booking ID from `bookings/{bookingId}`.
 * Returns null if the document does not exist or access is denied by security rules.
 */
export async function getBookingByIdFromFirestore(
  bookingId: string
): Promise<BookingRecord | null> {
  const db = getFirebaseDb();
  const currentUid = getFirebaseAuth()?.currentUser?.uid;
  const normalized = bookingId.trim().toUpperCase();
  if (!db || !currentUid || !normalized) return null;

  const path = `${BOOKINGS_COLLECTION}/${normalized}`;
  try {
    const snap = await getDoc(doc(db, BOOKINGS_COLLECTION, normalized));
    if (!snap.exists()) return null;
    const data = snap.data() as BookingRecord;
    return {
      ...data,
      id: data.id || snap.id,
      storageMode: 'firestore',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Subscribes in real time to all Firestore bookings.
 * Caller MUST verify `isAuthorizedAdminUser(authUser)` before subscribing.
 */
export function subscribeToAllBookingsForAdmin(
  onBookings: (bookings: BookingRecord[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const db = getFirebaseDb();
  if (!db) {
    onBookings([]);
    return () => {};
  }

  return onSnapshot(
    collection(db, BOOKINGS_COLLECTION),
    (snapshot) => {
      const records: BookingRecord[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data() as BookingRecord;
        return {
          ...data,
          id: data.id || docSnap.id,
          storageMode: 'firestore',
        };
      });
      records.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onBookings(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, BOOKINGS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

/**
 * Subscribes in real time to bookings assigned to the signed-in technician (`assignedTechnicianId == uid`).
 */
export function subscribeToTechnicianBookings(
  technicianId: string,
  onBookings: (bookings: BookingRecord[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const db = getFirebaseDb();
  const currentUid = getFirebaseAuth()?.currentUser?.uid;
  if (!db || !technicianId || !currentUid || currentUid !== technicianId) {
    onBookings([]);
    return () => {};
  }

  const techBookingsQuery = query(
    collection(db, BOOKINGS_COLLECTION),
    where('assignedTechnicianId', '==', technicianId)
  );

  return onSnapshot(
    techBookingsQuery,
    (snapshot) => {
      const records: BookingRecord[] = [];
      for (const docSnap of snapshot.docs) {
        const data = docSnap.data() as BookingRecord;
        if (data.assignedTechnicianId !== technicianId) continue;
        records.push({
          ...data,
          id: data.id || docSnap.id,
          storageMode: 'firestore',
        });
      }
      records.sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
      onBookings(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, BOOKINGS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

/**
 * Subscribes to Firebase-registered technician accounts (`users` where `role == 'technician'`)
 * so Admins can approve, manage, and assign real signed-in technicians to bookings.
 */
export function subscribeToFirestoreTechniciansForAdmin(
  onTechnicians: (technicians: TechnicianAccount[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const db = getFirebaseDb();
  if (!db) {
    onTechnicians([]);
    return () => {};
  }

  const techUsersQuery = query(
    collection(db, USERS_COLLECTION),
    where('role', '==', 'technician')
  );

  return onSnapshot(
    techUsersQuery,
    (snapshot) => {
      const accounts: TechnicianAccount[] = snapshot.docs.map((docSnap) =>
        mapFirestoreUserDocToTechnicianAccount(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        )
      );

      accounts.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      onTechnicians(accounts);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, USERS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

/**
 * Updates a Firestore technician's approval status in `users/{technicianId}`.
 */
export async function updateTechnicianApprovalInFirestore(
  technicianId: string,
  approvalStatus: TechnicianApprovalStatus,
  note = ''
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firestore is not configured.');
  }

  const path = `${USERS_COLLECTION}/${technicianId}`;
  try {
    await updateDoc(doc(db, USERS_COLLECTION, technicianId), {
      approvalStatus,
      isAvailable: approvalStatus !== 'Suspended' && approvalStatus !== 'Rejected',
      approvalNote: note.trim() || `Status updated to "${approvalStatus}" by FIXORA Admin.`,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

