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
import { SAFE_ID_PATTERN } from './testimoniesService';

// Verbatim validation bounds synchronized with firebase-blueprint.json and firestore.rules
export const DEVOTION_LIMITS = {
  TITLE_MIN: 2,
  TITLE_MAX: 120,
  SCRIPTURE_REF_MIN: 2,
  SCRIPTURE_REF_MAX: 80,
  SCRIPTURE_QUOTE_MAX: 600,
  BODY_MIN: 20,
  BODY_MAX: 6000,
  PRAYER_POINT_MAX: 1000,
  AUTHOR_MIN: 2,
  AUTHOR_MAX: 80,
} as const;

export type DevotionStatus = 'draft' | 'ready';

export interface DevotionRecord {
  id: string;
  title: string;
  scriptureRef: string;
  scriptureQuote: string;
  body: string;
  prayerPoint: string;
  author: string;
  status: DevotionStatus;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface DevotionInput {
  title: string;
  scriptureRef: string;
  scriptureQuote: string;
  body: string;
  prayerPoint: string;
  author: string;
  status: DevotionStatus;
}

const DEVOTIONS_COLLECTION = 'devotions';

function generateSafeDevotionId(): string {
  const timestamp = Date.now().toString(36);
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  const id = `d_${timestamp}_${randomPart}`;
  return SAFE_ID_PATTERN.test(id) ? id.slice(0, 64) : `d_${timestamp}`;
}

function normalizeText(value: string, maxLength: number): string {
  return value.replace(/\r\n/g, '\n').trim().slice(0, maxLength);
}

export function validateDevotionInput(input: DevotionInput): string | null {
  const title = normalizeText(input.title, DEVOTION_LIMITS.TITLE_MAX);
  const scriptureRef = normalizeText(input.scriptureRef, DEVOTION_LIMITS.SCRIPTURE_REF_MAX);
  const scriptureQuote = normalizeText(input.scriptureQuote, DEVOTION_LIMITS.SCRIPTURE_QUOTE_MAX);
  const body = normalizeText(input.body, DEVOTION_LIMITS.BODY_MAX);
  const prayerPoint = normalizeText(input.prayerPoint, DEVOTION_LIMITS.PRAYER_POINT_MAX);
  const author = normalizeText(input.author, DEVOTION_LIMITS.AUTHOR_MAX);

  if (title.length < DEVOTION_LIMITS.TITLE_MIN) {
    return 'Please enter a title for the devotion.';
  }
  if (scriptureRef.length < DEVOTION_LIMITS.SCRIPTURE_REF_MIN) {
    return 'Please enter a Scripture reference (e.g. Joel 2:28).';
  }
  if (scriptureQuote.length > DEVOTION_LIMITS.SCRIPTURE_QUOTE_MAX) {
    return `Scripture quote must be ${DEVOTION_LIMITS.SCRIPTURE_QUOTE_MAX} characters or fewer.`;
  }
  if (body.length < DEVOTION_LIMITS.BODY_MIN) {
    return `Please write the devotion message (at least ${DEVOTION_LIMITS.BODY_MIN} characters).`;
  }
  if (prayerPoint.length > DEVOTION_LIMITS.PRAYER_POINT_MAX) {
    return `Prayer point must be ${DEVOTION_LIMITS.PRAYER_POINT_MAX} characters or fewer.`;
  }
  if (author.length < DEVOTION_LIMITS.AUTHOR_MIN) {
    return 'Please enter the author or minister name.';
  }
  if (input.status !== 'draft' && input.status !== 'ready') {
    return 'Please select a valid devotion status.';
  }
  return null;
}

function mapDocToDevotion(id: string, data: Record<string, unknown>): DevotionRecord {
  const status: DevotionStatus = data.status === 'ready' ? 'ready' : 'draft';
  return {
    id,
    title: typeof data.title === 'string' ? data.title : '',
    scriptureRef: typeof data.scriptureRef === 'string' ? data.scriptureRef : '',
    scriptureQuote: typeof data.scriptureQuote === 'string' ? data.scriptureQuote : '',
    body: typeof data.body === 'string' ? data.body : '',
    prayerPoint: typeof data.prayerPoint === 'string' ? data.prayerPoint : '',
    author: typeof data.author === 'string' ? data.author : '',
    status,
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null,
  };
}

function sortDevotions(items: DevotionRecord[]): DevotionRecord[] {
  return [...items].sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === 'ready' ? -1 : 1;
    }
    const aMs = a.updatedAt ? a.updatedAt.toMillis() : a.createdAt ? a.createdAt.toMillis() : 0;
    const bMs = b.updatedAt ? b.updatedAt.toMillis() : b.createdAt ? b.createdAt.toMillis() : 0;
    return bMs - aMs;
  });
}

export async function fetchDevotionsAdmin(): Promise<DevotionRecord[]> {
  try {
    const q = query(collection(db, DEVOTIONS_COLLECTION), limit(100));
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map((docSnap) =>
      mapDocToDevotion(docSnap.id, docSnap.data() as Record<string, unknown>)
    );
    return sortDevotions(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, DEVOTIONS_COLLECTION);
  }
}

export async function createDevotionAdmin(
  input: DevotionInput,
  callerEmailRaw: string
): Promise<string> {
  const validationError = validateDevotionInput(input);
  if (validationError) {
    throw new Error(validationError);
  }

  const docId = generateSafeDevotionId();
  const docPath = `${DEVOTIONS_COLLECTION}/${docId}`;
  const createdBy = callerEmailRaw.trim().toLowerCase();

  try {
    await setDoc(doc(db, DEVOTIONS_COLLECTION, docId), {
      title: normalizeText(input.title, DEVOTION_LIMITS.TITLE_MAX),
      scriptureRef: normalizeText(input.scriptureRef, DEVOTION_LIMITS.SCRIPTURE_REF_MAX),
      scriptureQuote: normalizeText(input.scriptureQuote, DEVOTION_LIMITS.SCRIPTURE_QUOTE_MAX),
      body: normalizeText(input.body, DEVOTION_LIMITS.BODY_MAX),
      prayerPoint: normalizeText(input.prayerPoint, DEVOTION_LIMITS.PRAYER_POINT_MAX),
      author: normalizeText(input.author, DEVOTION_LIMITS.AUTHOR_MAX),
      status: input.status,
      createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateDevotionAdmin(id: string, input: DevotionInput): Promise<void> {
  const validationError = validateDevotionInput(input);
  if (validationError) {
    throw new Error(validationError);
  }

  const docPath = `${DEVOTIONS_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, DEVOTIONS_COLLECTION, id), {
      title: normalizeText(input.title, DEVOTION_LIMITS.TITLE_MAX),
      scriptureRef: normalizeText(input.scriptureRef, DEVOTION_LIMITS.SCRIPTURE_REF_MAX),
      scriptureQuote: normalizeText(input.scriptureQuote, DEVOTION_LIMITS.SCRIPTURE_QUOTE_MAX),
      body: normalizeText(input.body, DEVOTION_LIMITS.BODY_MAX),
      prayerPoint: normalizeText(input.prayerPoint, DEVOTION_LIMITS.PRAYER_POINT_MAX),
      author: normalizeText(input.author, DEVOTION_LIMITS.AUTHOR_MAX),
      status: input.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteDevotionAdmin(id: string): Promise<void> {
  const docPath = `${DEVOTIONS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, DEVOTIONS_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
