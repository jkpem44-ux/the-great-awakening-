import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreErrors';
import { SAFE_ID_PATTERN } from './testimoniesService';

// Verbatim validation bounds synchronized with firebase-blueprint.json and firestore.rules
export const DEVOTION_LIMITS = {
  SERIES_LABEL_MAX: 200,
  TITLE_MIN: 2,
  TITLE_MAX: 500,
  DEVOTION_DATE_MIN: 4,
  DEVOTION_DATE_MAX: 60,
  SCRIPTURE_REF_MIN: 2,
  SCRIPTURE_REF_MAX: 300,
  SCRIPTURE_QUOTE_MAX: 20000,
  BODY_MIN: 20,
  BODY_MAX: 500000,
  FURTHER_STUDY_MIN: 3,
  FURTHER_STUDY_MAX: 20000,
  PRAYER_POINT_MIN: 10,
  PRAYER_POINT_MAX: 50000,
  AUTHOR_MIN: 2,
  AUTHOR_MAX: 200,
} as const;

export type DevotionStatus = 'draft' | 'ready';

export interface DevotionRecord {
  id: string;
  seriesLabel: string;
  title: string;
  devotionDate: string;
  scriptureRef: string;
  scriptureQuote: string;
  body: string;
  furtherStudy: string;
  prayerPoint: string;
  author: string;
  status: DevotionStatus;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface DevotionInput {
  seriesLabel: string;
  title: string;
  devotionDate: string;
  scriptureRef: string;
  scriptureQuote: string;
  body: string;
  furtherStudy: string;
  prayerPoint: string;
  author: string;
  status: DevotionStatus;
}

const DEVOTIONS_COLLECTION = 'devotions';
const DEVOTIONS_PAGE_SIZE = 500;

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
  const seriesLabel = normalizeText(input.seriesLabel, DEVOTION_LIMITS.SERIES_LABEL_MAX);
  const title = normalizeText(input.title, DEVOTION_LIMITS.TITLE_MAX);
  const devotionDate = normalizeText(input.devotionDate, DEVOTION_LIMITS.DEVOTION_DATE_MAX);
  const scriptureRef = normalizeText(input.scriptureRef, DEVOTION_LIMITS.SCRIPTURE_REF_MAX);
  const scriptureQuote = normalizeText(input.scriptureQuote, DEVOTION_LIMITS.SCRIPTURE_QUOTE_MAX);
  const body = normalizeText(input.body, DEVOTION_LIMITS.BODY_MAX);
  const furtherStudy = normalizeText(input.furtherStudy, DEVOTION_LIMITS.FURTHER_STUDY_MAX);
  const prayerPoint = normalizeText(input.prayerPoint, DEVOTION_LIMITS.PRAYER_POINT_MAX);
  const author = normalizeText(input.author, DEVOTION_LIMITS.AUTHOR_MAX);

  if (seriesLabel.length > DEVOTION_LIMITS.SERIES_LABEL_MAX) {
    return `Series label must be ${DEVOTION_LIMITS.SERIES_LABEL_MAX} characters or fewer.`;
  }
  if (title.length < DEVOTION_LIMITS.TITLE_MIN) {
    return 'Please enter a title for the devotion.';
  }
  if (devotionDate.length < DEVOTION_LIMITS.DEVOTION_DATE_MIN) {
    return 'Please enter the devotion date (e.g. 15/12/2026).';
  }
  if (devotionDate.length > DEVOTION_LIMITS.DEVOTION_DATE_MAX) {
    return `Date must be ${DEVOTION_LIMITS.DEVOTION_DATE_MAX} characters or fewer.`;
  }
  if (scriptureRef.length < DEVOTION_LIMITS.SCRIPTURE_REF_MIN) {
    return 'Please enter a Theme Scripture reference (e.g. Ephesians 6:10–13).';
  }
  if (scriptureQuote.length > DEVOTION_LIMITS.SCRIPTURE_QUOTE_MAX) {
    return `Scripture quote must be ${DEVOTION_LIMITS.SCRIPTURE_QUOTE_MAX} characters or fewer.`;
  }
  if (body.length < DEVOTION_LIMITS.BODY_MIN) {
    return `Please enter the devotion teaching (at least ${DEVOTION_LIMITS.BODY_MIN} characters).`;
  }
  if (furtherStudy.length < DEVOTION_LIMITS.FURTHER_STUDY_MIN) {
    return 'Please include at least one Further Study scripture reference.';
  }
  if (furtherStudy.length > DEVOTION_LIMITS.FURTHER_STUDY_MAX) {
    return `Further Study must be ${DEVOTION_LIMITS.FURTHER_STUDY_MAX} characters or fewer.`;
  }
  if (prayerPoint.length < DEVOTION_LIMITS.PRAYER_POINT_MIN) {
    return `Please include the closing prayer (at least ${DEVOTION_LIMITS.PRAYER_POINT_MIN} characters).`;
  }
  if (prayerPoint.length > DEVOTION_LIMITS.PRAYER_POINT_MAX) {
    return `Closing prayer must be ${DEVOTION_LIMITS.PRAYER_POINT_MAX} characters or fewer.`;
  }
  if (author.length < DEVOTION_LIMITS.AUTHOR_MIN) {
    return 'Please enter the preacher or author name.';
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
    seriesLabel: typeof data.seriesLabel === 'string' ? data.seriesLabel : '',
    title: typeof data.title === 'string' ? data.title : '',
    devotionDate: typeof data.devotionDate === 'string' ? data.devotionDate : '',
    scriptureRef: typeof data.scriptureRef === 'string' ? data.scriptureRef : '',
    scriptureQuote: typeof data.scriptureQuote === 'string' ? data.scriptureQuote : '',
    body: typeof data.body === 'string' ? data.body : '',
    furtherStudy: typeof data.furtherStudy === 'string' ? data.furtherStudy : '',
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
    const items: DevotionRecord[] = [];
    let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;

    while (true) {
      const q: Query<DocumentData> = lastDoc
        ? query(
            collection(db, DEVOTIONS_COLLECTION),
            orderBy(documentId()),
            startAfter(lastDoc),
            limit(DEVOTIONS_PAGE_SIZE)
          )
        : query(
            collection(db, DEVOTIONS_COLLECTION),
            orderBy(documentId()),
            limit(DEVOTIONS_PAGE_SIZE)
          );

      const snapshot: QuerySnapshot<DocumentData> = await getDocs(q);
      for (const docSnap of snapshot.docs) {
        items.push(mapDocToDevotion(docSnap.id, docSnap.data() as Record<string, unknown>));
      }

      if (snapshot.size < DEVOTIONS_PAGE_SIZE) {
        break;
      }
      lastDoc = snapshot.docs[snapshot.docs.length - 1];
    }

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
      seriesLabel: normalizeText(input.seriesLabel, DEVOTION_LIMITS.SERIES_LABEL_MAX),
      title: normalizeText(input.title, DEVOTION_LIMITS.TITLE_MAX),
      devotionDate: normalizeText(input.devotionDate, DEVOTION_LIMITS.DEVOTION_DATE_MAX),
      scriptureRef: normalizeText(input.scriptureRef, DEVOTION_LIMITS.SCRIPTURE_REF_MAX),
      scriptureQuote: normalizeText(input.scriptureQuote, DEVOTION_LIMITS.SCRIPTURE_QUOTE_MAX),
      body: normalizeText(input.body, DEVOTION_LIMITS.BODY_MAX),
      furtherStudy: normalizeText(input.furtherStudy, DEVOTION_LIMITS.FURTHER_STUDY_MAX),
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
      seriesLabel: normalizeText(input.seriesLabel, DEVOTION_LIMITS.SERIES_LABEL_MAX),
      title: normalizeText(input.title, DEVOTION_LIMITS.TITLE_MAX),
      devotionDate: normalizeText(input.devotionDate, DEVOTION_LIMITS.DEVOTION_DATE_MAX),
      scriptureRef: normalizeText(input.scriptureRef, DEVOTION_LIMITS.SCRIPTURE_REF_MAX),
      scriptureQuote: normalizeText(input.scriptureQuote, DEVOTION_LIMITS.SCRIPTURE_QUOTE_MAX),
      body: normalizeText(input.body, DEVOTION_LIMITS.BODY_MAX),
      furtherStudy: normalizeText(input.furtherStudy, DEVOTION_LIMITS.FURTHER_STUDY_MAX),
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
