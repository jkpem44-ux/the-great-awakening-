import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreErrors';
import { EMAIL_PATTERN, PHONE_PATTERN, SAFE_ID_PATTERN } from './testimoniesService';

// Verbatim validation bounds synchronized with firebase-blueprint.json and firestore.rules
export const PRAYER_REQUEST_LIMITS = {
  NAME_MIN: 2,
  NAME_MAX: 80,
  PHONE_MIN: 7,
  PHONE_MAX: 30,
  EMAIL_MIN: 5,
  EMAIL_MAX: 254,
  BODY_MIN: 10,
  BODY_MAX: 3000,
  ADMIN_NOTE_MAX: 1500,
} as const;

export const PRAYER_CATEGORIES = [
  'Healing',
  'Family & Relationships',
  'Spiritual Growth',
  'Studies & Career',
  'Deliverance & Breakthrough',
  'Thanksgiving',
  'Other',
] as const;

export type PrayerCategory = (typeof PRAYER_CATEGORIES)[number];
export type PrayerStatus = 'new' | 'praying' | 'answered';

export interface PrayerRequestRecord {
  id: string;
  name: string;
  isAnonymous: boolean;
  phone?: string;
  email?: string;
  category: PrayerCategory;
  body: string;
  status: PrayerStatus;
  adminNote?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface SubmitPrayerRequestInput {
  name: string;
  isAnonymous: boolean;
  phone: string;
  email: string;
  category: string;
  body: string;
}

const PRAYER_REQUESTS_COLLECTION = 'prayerRequests';

function generateSafePrayerId(): string {
  const timestamp = Date.now().toString(36);
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  const id = `p_${timestamp}_${randomPart}`;
  return SAFE_ID_PATTERN.test(id) ? id.slice(0, 64) : `p_${timestamp}`;
}

function normalizeText(value: string, maxLength: number): string {
  return value.replace(/\r\n/g, '\n').trim().slice(0, maxLength);
}

function isValidPrayerCategory(value: string): value is PrayerCategory {
  return (PRAYER_CATEGORIES as readonly string[]).includes(value);
}

export function validatePrayerRequestInput(input: SubmitPrayerRequestInput): string | null {
  const name = normalizeText(input.name, PRAYER_REQUEST_LIMITS.NAME_MAX);
  const phone = input.phone.trim();
  const email = input.email.trim().toLowerCase();
  const body = normalizeText(input.body, PRAYER_REQUEST_LIMITS.BODY_MAX);

  if (!input.isAnonymous && name.length > 0 && name.length < PRAYER_REQUEST_LIMITS.NAME_MIN) {
    return `Please enter at least ${PRAYER_REQUEST_LIMITS.NAME_MIN} characters for your name, or choose to submit anonymously.`;
  }
  if (phone.length > 0) {
    if (
      phone.length < PRAYER_REQUEST_LIMITS.PHONE_MIN ||
      phone.length > PRAYER_REQUEST_LIMITS.PHONE_MAX ||
      !PHONE_PATTERN.test(phone)
    ) {
      return 'Please enter a valid phone number (include country code if outside Uganda, e.g. +256759667283), or leave it blank.';
    }
  }
  if (email.length > 0) {
    if (
      email.length < PRAYER_REQUEST_LIMITS.EMAIL_MIN ||
      email.length > PRAYER_REQUEST_LIMITS.EMAIL_MAX ||
      !EMAIL_PATTERN.test(email)
    ) {
      return 'Please enter a valid email address, or leave it blank.';
    }
  }
  if (!isValidPrayerCategory(input.category)) {
    return 'Please choose a prayer request category.';
  }
  if (body.length < PRAYER_REQUEST_LIMITS.BODY_MIN) {
    return `Please share a little more in your prayer request (at least ${PRAYER_REQUEST_LIMITS.BODY_MIN} characters).`;
  }
  return null;
}

function mapDocToPrayerRequest(id: string, data: Record<string, unknown>): PrayerRequestRecord {
  const statusRaw = data.status;
  const status: PrayerStatus =
    statusRaw === 'praying' || statusRaw === 'answered' ? statusRaw : 'new';
  const categoryRaw = typeof data.category === 'string' ? data.category : 'Other';
  const category: PrayerCategory = isValidPrayerCategory(categoryRaw) ? categoryRaw : 'Other';

  return {
    id,
    name: typeof data.name === 'string' ? data.name : 'Anonymous',
    isAnonymous: Boolean(data.isAnonymous),
    phone: typeof data.phone === 'string' && data.phone.length > 0 ? data.phone : undefined,
    email: typeof data.email === 'string' && data.email.length > 0 ? data.email : undefined,
    category,
    body: typeof data.body === 'string' ? data.body : '',
    status,
    adminNote: typeof data.adminNote === 'string' ? data.adminNote : '',
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null,
  };
}

function sortPrayerRequests(items: PrayerRequestRecord[]): PrayerRequestRecord[] {
  const priority: Record<PrayerStatus, number> = {
    new: 0,
    praying: 1,
    answered: 2,
  };
  return [...items].sort((a, b) => {
    if (priority[a.status] !== priority[b.status]) {
      return priority[a.status] - priority[b.status];
    }
    const aMs = a.createdAt ? a.createdAt.toMillis() : 0;
    const bMs = b.createdAt ? b.createdAt.toMillis() : 0;
    return bMs - aMs;
  });
}

export async function submitPrayerRequest(input: SubmitPrayerRequestInput): Promise<string> {
  const validationError = validatePrayerRequestInput(input);
  if (validationError) {
    throw new Error(validationError);
  }

  const trimmedName = normalizeText(input.name, PRAYER_REQUEST_LIMITS.NAME_MAX);
  const isAnonymous = input.isAnonymous || trimmedName.length === 0;
  const finalName = isAnonymous ? 'Anonymous' : trimmedName;
  const phone = input.phone.trim();
  const email = input.email.trim().toLowerCase();
  const body = normalizeText(input.body, PRAYER_REQUEST_LIMITS.BODY_MAX);

  const docId = generateSafePrayerId();
  const docPath = `${PRAYER_REQUESTS_COLLECTION}/${docId}`;

  const payload: Record<string, unknown> = {
    name: finalName,
    isAnonymous,
    category: input.category,
    body,
    status: 'new',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (phone.length > 0) {
    payload.phone = phone;
  }
  if (email.length > 0) {
    payload.email = email;
  }

  try {
    await setDoc(doc(db, PRAYER_REQUESTS_COLLECTION, docId), payload);
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function fetchPrayerRequestsAdmin(): Promise<PrayerRequestRecord[]> {
  try {
    const q = query(collection(db, PRAYER_REQUESTS_COLLECTION), limit(100));
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map((docSnap) =>
      mapDocToPrayerRequest(docSnap.id, docSnap.data() as Record<string, unknown>)
    );
    return sortPrayerRequests(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PRAYER_REQUESTS_COLLECTION);
  }
}

export async function updatePrayerRequestAdmin(
  id: string,
  status: PrayerStatus,
  adminNoteRaw: string
): Promise<void> {
  const adminNote = normalizeText(adminNoteRaw, PRAYER_REQUEST_LIMITS.ADMIN_NOTE_MAX);
  const docPath = `${PRAYER_REQUESTS_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, PRAYER_REQUESTS_COLLECTION, id), {
      status,
      adminNote,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deletePrayerRequestAdmin(id: string): Promise<void> {
  const docPath = `${PRAYER_REQUESTS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, PRAYER_REQUESTS_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
