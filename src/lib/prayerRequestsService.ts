import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  writeBatch,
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
  SNIPPET_MIN: 4,
  SNIPPET_MAX: 180,
  REMOVAL_REASON_MAX: 400,
  ANSWERED_NOTE_MAX: 1500,
  ADMIN_NOTE_MAX: 1500,
} as const;

export const TRACKER_ID_PATTERN = /^pt_[a-f0-9]{32}$/;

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
  trackerId?: string;
  removalRequested?: boolean;
  removalReason?: string;
  answeredNote?: string;
  shareAnsweredPrayer?: boolean;
  adminNote?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PrayerTrackerRecord {
  trackerId: string;
  requestId: string;
  category: PrayerCategory;
  snippet: string;
  status: PrayerStatus;
  removalRequested: boolean;
  removalReason?: string;
  answeredNote?: string;
  shareAnsweredPrayer: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface SavedPrayerReceipt {
  trackerId: string;
  requestId: string;
  name: string;
  phone: string;
  category: PrayerCategory;
  body: string;
  snippet: string;
  status: PrayerStatus;
  removalRequested: boolean;
  removalReason?: string;
  answeredNote?: string;
  shareAnsweredPrayer: boolean;
  removedByAdmin?: boolean;
  createdAtIso: string;
}

export interface SubmitPrayerRequestInput {
  name: string;
  phone: string;
  email: string;
  category: string;
  body: string;
}

const PRAYER_REQUESTS_COLLECTION = 'prayerRequests';
const PRAYER_TRACKERS_COLLECTION = 'prayerTrackers';
const LOCAL_RECEIPTS_KEY = 'ga_my_prayer_trackers_v1';

function generateSafePrayerId(): string {
  const timestamp = Date.now().toString(36);
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  const id = `p_${timestamp}_${randomPart}`;
  return SAFE_ID_PATTERN.test(id) ? id.slice(0, 64) : `p_${timestamp}`;
}

export function generateSecureTrackerId(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `pt_${hex}`;
}

function normalizeText(value: string, maxLength: number): string {
  return value.replace(/\r\n/g, '\n').trim().slice(0, maxLength);
}

function isValidPrayerCategory(value: string): value is PrayerCategory {
  return (PRAYER_CATEGORIES as readonly string[]).includes(value);
}

export function isValidTrackerIdFormat(trackerId: string): boolean {
  return TRACKER_ID_PATTERN.test(trackerId.trim());
}

export function validatePrayerRequestInput(input: SubmitPrayerRequestInput): string | null {
  const name = normalizeText(input.name, PRAYER_REQUEST_LIMITS.NAME_MAX);
  const phone = input.phone.trim();
  const email = input.email.trim().toLowerCase();
  const body = normalizeText(input.body, PRAYER_REQUEST_LIMITS.BODY_MAX);

  if (name.length < PRAYER_REQUEST_LIMITS.NAME_MIN) {
    return `Please enter your full name (at least ${PRAYER_REQUEST_LIMITS.NAME_MIN} characters).`;
  }
  if (
    phone.length < PRAYER_REQUEST_LIMITS.PHONE_MIN ||
    phone.length > PRAYER_REQUEST_LIMITS.PHONE_MAX ||
    !PHONE_PATTERN.test(phone)
  ) {
    return 'Please enter a valid phone number (include country code if outside Uganda, e.g. +256759667283).';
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

// ---------- Local Device Receipts ----------
export function loadSavedPrayerReceipts(): SavedPrayerReceipt[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_RECEIPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedPrayerReceipt =>
        Boolean(item) &&
        typeof item.trackerId === 'string' &&
        isValidTrackerIdFormat(item.trackerId)
    );
  } catch {
    return [];
  }
}

function writeSavedPrayerReceipts(receipts: SavedPrayerReceipt[]): void {
  try {
    window.localStorage.setItem(LOCAL_RECEIPTS_KEY, JSON.stringify(receipts.slice(0, 50)));
  } catch {
    // ignore storage errors
  }
}

export function upsertLocalPrayerReceipt(receipt: SavedPrayerReceipt): SavedPrayerReceipt[] {
  const existing = loadSavedPrayerReceipts();
  const next = [receipt, ...existing.filter((item) => item.trackerId !== receipt.trackerId)];
  writeSavedPrayerReceipts(next);
  return next;
}

export function removeLocalPrayerReceipt(trackerId: string): SavedPrayerReceipt[] {
  const next = loadSavedPrayerReceipts().filter((item) => item.trackerId !== trackerId);
  writeSavedPrayerReceipts(next);
  return next;
}

// ---------- Mappers ----------
function mapDocToPrayerTracker(
  trackerId: string,
  data: Record<string, unknown>
): PrayerTrackerRecord {
  const statusRaw = data.status;
  const status: PrayerStatus =
    statusRaw === 'praying' || statusRaw === 'answered' ? statusRaw : 'new';
  const categoryRaw = typeof data.category === 'string' ? data.category : 'Other';
  const category: PrayerCategory = isValidPrayerCategory(categoryRaw) ? categoryRaw : 'Other';

  return {
    trackerId,
    requestId: typeof data.requestId === 'string' ? data.requestId : '',
    category,
    snippet: typeof data.snippet === 'string' ? data.snippet : '',
    status,
    removalRequested: Boolean(data.removalRequested),
    removalReason: typeof data.removalReason === 'string' ? data.removalReason : undefined,
    answeredNote: typeof data.answeredNote === 'string' ? data.answeredNote : undefined,
    shareAnsweredPrayer: Boolean(data.shareAnsweredPrayer),
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null,
  };
}

function mapDocToPrayerRequest(
  id: string,
  data: Record<string, unknown>,
  tracker?: PrayerTrackerRecord
): PrayerRequestRecord {
  const rawStatus = data.status;
  let status: PrayerStatus =
    rawStatus === 'praying' || rawStatus === 'answered' ? rawStatus : 'new';
  if (tracker?.status === 'answered') {
    status = 'answered';
  }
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
    trackerId:
      typeof data.trackerId === 'string' && isValidTrackerIdFormat(data.trackerId)
        ? data.trackerId
        : undefined,
    removalRequested: Boolean(tracker?.removalRequested ?? data.removalRequested),
    removalReason:
      typeof (tracker?.removalReason ?? data.removalReason) === 'string'
        ? String(tracker?.removalReason ?? data.removalReason)
        : undefined,
    answeredNote:
      typeof (tracker?.answeredNote ?? data.answeredNote) === 'string'
        ? String(tracker?.answeredNote ?? data.answeredNote)
        : undefined,
    shareAnsweredPrayer: Boolean(tracker?.shareAnsweredPrayer ?? data.shareAnsweredPrayer),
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
    // Bubble removal requests to the very top for timely admin review
    if (Boolean(a.removalRequested) !== Boolean(b.removalRequested)) {
      return a.removalRequested ? -1 : 1;
    }
    if (priority[a.status] !== priority[b.status]) {
      return priority[a.status] - priority[b.status];
    }
    const aMs = a.createdAt ? a.createdAt.toMillis() : 0;
    const bMs = b.createdAt ? b.createdAt.toMillis() : 0;
    return bMs - aMs;
  });
}

// ---------- Public Create & Sender Self-Tracking ----------
export async function submitPrayerRequest(
  input: SubmitPrayerRequestInput
): Promise<{ id: string; trackerId: string; receipt: SavedPrayerReceipt }> {
  const validationError = validatePrayerRequestInput(input);
  if (validationError) {
    throw new Error(validationError);
  }

  const name = normalizeText(input.name, PRAYER_REQUEST_LIMITS.NAME_MAX);
  const phone = input.phone.trim();
  const email = input.email.trim().toLowerCase();
  const body = normalizeText(input.body, PRAYER_REQUEST_LIMITS.BODY_MAX);
  const snippetRaw = body.replace(/\s+/g, ' ').trim();
  const snippet =
    snippetRaw.length > PRAYER_REQUEST_LIMITS.SNIPPET_MAX
      ? `${snippetRaw.slice(0, PRAYER_REQUEST_LIMITS.SNIPPET_MAX - 1).trim()}…`
      : snippetRaw;

  const docId = generateSafePrayerId();
  const trackerId = generateSecureTrackerId();
  const docPath = `${PRAYER_REQUESTS_COLLECTION}/${docId}`;

  const requestPayload: Record<string, unknown> = {
    name,
    isAnonymous: false,
    phone,
    category: input.category,
    body,
    status: 'new',
    trackerId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (email.length > 0) {
    requestPayload.email = email;
  }

  const trackerPayload: Record<string, unknown> = {
    requestId: docId,
    category: input.category,
    snippet,
    status: 'new',
    removalRequested: false,
    shareAnsweredPrayer: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, PRAYER_REQUESTS_COLLECTION, docId), requestPayload);
    batch.set(doc(db, PRAYER_TRACKERS_COLLECTION, trackerId), trackerPayload);
    await batch.commit();

    const receipt: SavedPrayerReceipt = {
      trackerId,
      requestId: docId,
      name,
      phone,
      category: input.category as PrayerCategory,
      body,
      snippet,
      status: 'new',
      removalRequested: false,
      shareAnsweredPrayer: false,
      createdAtIso: new Date().toISOString(),
    };
    upsertLocalPrayerReceipt(receipt);
    return { id: docId, trackerId, receipt };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function fetchPrayerTracker(trackerIdRaw: string): Promise<PrayerTrackerRecord | null> {
  const trackerId = trackerIdRaw.trim();
  if (!isValidTrackerIdFormat(trackerId)) {
    throw new Error('That tracking code does not look valid. It should start with "pt_".');
  }
  const docPath = `${PRAYER_TRACKERS_COLLECTION}/${trackerId}`;
  try {
    const snap = await getDoc(doc(db, PRAYER_TRACKERS_COLLECTION, trackerId));
    if (!snap.exists()) return null;
    return mapDocToPrayerTracker(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function markPrayerAnsweredBySender(
  trackerIdRaw: string,
  answeredNoteRaw: string,
  shareAnsweredPrayer: boolean
): Promise<void> {
  const trackerId = trackerIdRaw.trim();
  if (!isValidTrackerIdFormat(trackerId)) {
    throw new Error('Invalid tracking code.');
  }
  const answeredNote = normalizeText(answeredNoteRaw, PRAYER_REQUEST_LIMITS.ANSWERED_NOTE_MAX);
  const docPath = `${PRAYER_TRACKERS_COLLECTION}/${trackerId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, PRAYER_TRACKERS_COLLECTION, trackerId), {
      status: 'answered',
      answeredNote,
      shareAnsweredPrayer: Boolean(shareAnsweredPrayer),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function requestPrayerRemovalBySender(
  trackerIdRaw: string,
  removalReasonRaw: string
): Promise<void> {
  const trackerId = trackerIdRaw.trim();
  if (!isValidTrackerIdFormat(trackerId)) {
    throw new Error('Invalid tracking code.');
  }
  const removalReason = normalizeText(removalReasonRaw, PRAYER_REQUEST_LIMITS.REMOVAL_REASON_MAX);
  const docPath = `${PRAYER_TRACKERS_COLLECTION}/${trackerId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, PRAYER_TRACKERS_COLLECTION, trackerId), {
      removalRequested: true,
      removalReason,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

// ---------- Admin Actions ----------
export async function fetchPrayerRequestsAdmin(): Promise<PrayerRequestRecord[]> {
  try {
    const [reqSnap, trackerSnap] = await Promise.all([
      getDocs(query(collection(db, PRAYER_REQUESTS_COLLECTION), limit(150))),
      getDocs(query(collection(db, PRAYER_TRACKERS_COLLECTION), limit(150))),
    ]);

    const trackerById = new Map<string, PrayerTrackerRecord>();
    for (const docSnap of trackerSnap.docs) {
      trackerById.set(
        docSnap.id,
        mapDocToPrayerTracker(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
    }

    const items = reqSnap.docs.map((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const tId = typeof data.trackerId === 'string' ? data.trackerId : undefined;
      return mapDocToPrayerRequest(docSnap.id, data, tId ? trackerById.get(tId) : undefined);
    });
    return sortPrayerRequests(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PRAYER_REQUESTS_COLLECTION);
  }
}

export async function updatePrayerRequestAdmin(
  id: string,
  status: PrayerStatus,
  adminNoteRaw: string,
  trackerId?: string
): Promise<void> {
  const adminNote = normalizeText(adminNoteRaw, PRAYER_REQUEST_LIMITS.ADMIN_NOTE_MAX);
  const docPath = `${PRAYER_REQUESTS_COLLECTION}/${id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, PRAYER_REQUESTS_COLLECTION, id), {
      status,
      adminNote,
      updatedAt: serverTimestamp(),
    });
    if (trackerId && isValidTrackerIdFormat(trackerId)) {
      batch.update(doc(db, PRAYER_TRACKERS_COLLECTION, trackerId), {
        status,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function declineRemovalRequestAdmin(
  id: string,
  trackerId?: string
): Promise<void> {
  const docPath = `${PRAYER_REQUESTS_COLLECTION}/${id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, PRAYER_REQUESTS_COLLECTION, id), {
      removalRequested: false,
      removalReason: '',
      updatedAt: serverTimestamp(),
    });
    if (trackerId && isValidTrackerIdFormat(trackerId)) {
      batch.update(doc(db, PRAYER_TRACKERS_COLLECTION, trackerId), {
        removalRequested: false,
        removalReason: '',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deletePrayerRequestAdmin(
  id: string,
  trackerId?: string
): Promise<void> {
  const docPath = `${PRAYER_REQUESTS_COLLECTION}/${id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, PRAYER_REQUESTS_COLLECTION, id));
    if (trackerId && isValidTrackerIdFormat(trackerId)) {
      batch.delete(doc(db, PRAYER_TRACKERS_COLLECTION, trackerId));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
