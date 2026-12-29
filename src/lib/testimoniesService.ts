import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, PRIMARY_OWNER_EMAIL } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreErrors';

// Verbatim validation bounds synchronized with firebase-blueprint.json and firestore.rules
export const TESTIMONY_LIMITS = {
  NAME_MIN: 2,
  NAME_MAX: 80,
  ROLE_MIN: 2,
  ROLE_MAX: 60,
  EXCERPT_MAX: 260,
  BODY_MIN: 20,
  BODY_MAX: 5000,
  PHOTO_MAX: 180000,
  AGE_MIN: 5,
  AGE_MAX: 120,
  PHONE_MIN: 7,
  PHONE_MAX: 30,
  EMAIL_MIN: 5,
  EMAIL_MAX: 254,
  HOW_HEARD_MIN: 2,
  HOW_HEARD_MAX: 200,
  INVITED_BY_MIN: 2,
  INVITED_BY_MAX: 120,
} as const;

export const ADMIN_LIMITS = {
  DISPLAY_NAME_MIN: 2,
  DISPLAY_NAME_MAX: 80,
  EMAIL_MIN: 5,
  EMAIL_MAX: 254,
} as const;

export const EMAIL_PATTERN = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;
export const PHONE_PATTERN = /^\+?[0-9\s()\-]{7,30}$/;
export const SAFE_ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const PHOTO_URL_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export type TestimonyStatus = 'pending' | 'approved' | 'rejected';

export interface TestimonyRecord {
  id: string;
  name: string;
  role: string;
  excerpt: string;
  body: string;
  photoUrl: string;
  status: TestimonyStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  approvedBy?: string;
  approvedAt?: Timestamp | null;
}

export interface TestimonyMetaRecord {
  age: number;
  phone: string;
  email: string;
  howHeard: string;
  invitedBy: string;
  createdAt: Timestamp | null;
}

export interface AdminMemberRecord {
  email: string;
  displayName: string;
  addedBy: string;
  createdAt: Timestamp | null;
}

export interface SubmitTestimonyInput {
  name: string;
  age: string;
  phone: string;
  email: string;
  howHeard: string;
  invitedBy: string;
  body: string;
  photoUrl?: string;
  role?: string;
}

export interface UpdateTestimonyInput {
  name: string;
  role: string;
  excerpt: string;
  body: string;
  photoUrl: string;
  status: TestimonyStatus;
}

const TESTIMONIES_COLLECTION = 'testimonies';
const TESTIMONY_META_COLLECTION = 'testimonyMeta';
const ADMINS_COLLECTION = 'admins';

function generateSafeTestimonyId(): string {
  const timestamp = Date.now().toString(36);
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  const id = `t_${timestamp}_${randomPart}`;
  return SAFE_ID_PATTERN.test(id) ? id.slice(0, 64) : `t_${timestamp}`;
}

export function normalizeTestimonyText(value: string, maxLength: number): string {
  return value.replace(/\r\n/g, '\n').trim().slice(0, maxLength);
}

export function isValidPhotoUrlValue(value: string): boolean {
  if (!value) return true;
  return value.length <= TESTIMONY_LIMITS.PHOTO_MAX && PHOTO_URL_PATTERN.test(value);
}

export function deriveExcerpt(body: string, explicitExcerpt?: string): string {
  const cleanedExplicit = (explicitExcerpt ?? '').replace(/\s+/g, ' ').trim();
  if (cleanedExplicit.length > 0) {
    return cleanedExplicit.slice(0, TESTIMONY_LIMITS.EXCERPT_MAX);
  }
  const normalizedBody = body.replace(/\s+/g, ' ').trim();
  if (!normalizedBody) return '';
  if (normalizedBody.length <= 185) return normalizedBody;
  const sliced = normalizedBody.slice(0, 182);
  const lastSpace = sliced.lastIndexOf(' ');
  const cutoff = lastSpace > 90 ? sliced.slice(0, lastSpace) : sliced;
  return `${cutoff.replace(/[,;:\s]+$/, '')}...`.slice(0, TESTIMONY_LIMITS.EXCERPT_MAX);
}

export function splitTestimonyParagraphs(body: string): string[] {
  const paragraphs = body
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((chunk) => chunk.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (paragraphs.length > 0) return paragraphs;
  const single = body.replace(/\s+/g, ' ').trim();
  return single ? [single] : [];
}

function mapDocToTestimony(id: string, data: Record<string, unknown>): TestimonyRecord {
  const statusRaw = data.status;
  const status: TestimonyStatus =
    statusRaw === 'approved' || statusRaw === 'rejected' ? statusRaw : 'pending';
  const rawPhoto = typeof data.photoUrl === 'string' ? data.photoUrl : '';

  return {
    id,
    name: typeof data.name === 'string' ? data.name : '',
    role: typeof data.role === 'string' ? data.role : 'Fellowship Member',
    excerpt: typeof data.excerpt === 'string' ? data.excerpt : '',
    body: typeof data.body === 'string' ? data.body : '',
    photoUrl: isValidPhotoUrlValue(rawPhoto) ? rawPhoto : '',
    status,
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null,
    approvedBy: typeof data.approvedBy === 'string' ? data.approvedBy : undefined,
    approvedAt: data.approvedAt instanceof Timestamp ? data.approvedAt : null,
  };
}

function sortByCreatedAtDesc(items: TestimonyRecord[]): TestimonyRecord[] {
  return [...items].sort((a, b) => {
    const aMs = a.createdAt ? a.createdAt.toMillis() : 0;
    const bMs = b.createdAt ? b.createdAt.toMillis() : 0;
    return bMs - aMs;
  });
}

function sortForAdminModeration(items: TestimonyRecord[]): TestimonyRecord[] {
  const priority: Record<TestimonyStatus, number> = {
    pending: 0,
    approved: 1,
    rejected: 2,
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

export function validateSubmissionInput(input: SubmitTestimonyInput): string | null {
  const name = normalizeTestimonyText(input.name, TESTIMONY_LIMITS.NAME_MAX);
  const ageTrimmed = input.age.trim();
  const ageNum = Number(ageTrimmed);
  const phone = input.phone.trim();
  const email = input.email.trim().toLowerCase();
  const howHeard = normalizeTestimonyText(input.howHeard, TESTIMONY_LIMITS.HOW_HEARD_MAX);
  const invitedBy = normalizeTestimonyText(input.invitedBy, TESTIMONY_LIMITS.INVITED_BY_MAX);
  const body = normalizeTestimonyText(input.body, TESTIMONY_LIMITS.BODY_MAX);
  const photoUrl = input.photoUrl ?? '';

  if (name.length < TESTIMONY_LIMITS.NAME_MIN) {
    return 'Please enter your full names.';
  }
  if (!ageTrimmed || !Number.isInteger(ageNum) || ageNum < TESTIMONY_LIMITS.AGE_MIN || ageNum > TESTIMONY_LIMITS.AGE_MAX) {
    return `Please enter your age as a whole number between ${TESTIMONY_LIMITS.AGE_MIN} and ${TESTIMONY_LIMITS.AGE_MAX}.`;
  }
  if (
    phone.length < TESTIMONY_LIMITS.PHONE_MIN ||
    phone.length > TESTIMONY_LIMITS.PHONE_MAX ||
    !PHONE_PATTERN.test(phone)
  ) {
    return 'Please enter a valid phone number (include country code if outside Uganda, e.g. +256759667283).';
  }
  if (
    email.length < TESTIMONY_LIMITS.EMAIL_MIN ||
    email.length > TESTIMONY_LIMITS.EMAIL_MAX ||
    !EMAIL_PATTERN.test(email)
  ) {
    return 'Please enter a valid email address.';
  }
  if (howHeard.length < TESTIMONY_LIMITS.HOW_HEARD_MIN) {
    return 'Please tell us how you got to know about The Great Awakening Fellowship.';
  }
  if (invitedBy.length < TESTIMONY_LIMITS.INVITED_BY_MIN) {
    return 'Please tell us who brought you to the group.';
  }
  if (body.length < TESTIMONY_LIMITS.BODY_MIN) {
    return `Please write your full testimony (at least ${TESTIMONY_LIMITS.BODY_MIN} characters).`;
  }
  if (!isValidPhotoUrlValue(photoUrl)) {
    return 'The selected photo is invalid or too large. Please pick another image or leave it blank.';
  }
  return null;
}

export function validateAdminEditInput(input: UpdateTestimonyInput): string | null {
  const name = normalizeTestimonyText(input.name, TESTIMONY_LIMITS.NAME_MAX);
  const role = normalizeTestimonyText(input.role, TESTIMONY_LIMITS.ROLE_MAX);
  const excerpt = normalizeTestimonyText(input.excerpt, TESTIMONY_LIMITS.EXCERPT_MAX);
  const body = normalizeTestimonyText(input.body, TESTIMONY_LIMITS.BODY_MAX);

  if (name.length < TESTIMONY_LIMITS.NAME_MIN) {
    return `Display name must be at least ${TESTIMONY_LIMITS.NAME_MIN} characters.`;
  }
  if (role.length < TESTIMONY_LIMITS.ROLE_MIN) {
    return `Role must be at least ${TESTIMONY_LIMITS.ROLE_MIN} characters.`;
  }
  if (body.length < TESTIMONY_LIMITS.BODY_MIN) {
    return `Full testimony must be at least ${TESTIMONY_LIMITS.BODY_MIN} characters.`;
  }
  if (excerpt.length > TESTIMONY_LIMITS.EXCERPT_MAX) {
    return `Highlight quote must be ${TESTIMONY_LIMITS.EXCERPT_MAX} characters or fewer.`;
  }
  if (!isValidPhotoUrlValue(input.photoUrl)) {
    return 'Photo data is invalid or exceeds the allowed size.';
  }
  return null;
}

export function validateAdminMemberInput(emailRaw: string, displayNameRaw: string): string | null {
  const email = emailRaw.trim().toLowerCase();
  const displayName = normalizeTestimonyText(displayNameRaw, ADMIN_LIMITS.DISPLAY_NAME_MAX);

  if (
    email.length < ADMIN_LIMITS.EMAIL_MIN ||
    email.length > ADMIN_LIMITS.EMAIL_MAX ||
    !EMAIL_PATTERN.test(email)
  ) {
    return 'Please enter a valid Google email address.';
  }
  if (displayName.length < ADMIN_LIMITS.DISPLAY_NAME_MIN) {
    return `Please enter a name for this admin (at least ${ADMIN_LIMITS.DISPLAY_NAME_MIN} characters).`;
  }
  return null;
}

export async function fetchApprovedTestimonies(): Promise<TestimonyRecord[]> {
  try {
    const q = query(
      collection(db, TESTIMONIES_COLLECTION),
      where('status', '==', 'approved'),
      limit(50)
    );
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map((docSnap) =>
      mapDocToTestimony(docSnap.id, docSnap.data() as Record<string, unknown>)
    );
    return sortByCreatedAtDesc(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, TESTIMONIES_COLLECTION);
  }
}

export async function submitTestimony(input: SubmitTestimonyInput): Promise<string> {
  const validationError = validateSubmissionInput(input);
  if (validationError) {
    throw new Error(validationError);
  }

  const name = normalizeTestimonyText(input.name, TESTIMONY_LIMITS.NAME_MAX);
  const role = normalizeTestimonyText(
    input.role && input.role.trim().length >= TESTIMONY_LIMITS.ROLE_MIN
      ? input.role
      : 'Fellowship Member',
    TESTIMONY_LIMITS.ROLE_MAX
  );
  const age = Number(input.age.trim());
  const phone = input.phone.trim();
  const email = input.email.trim().toLowerCase();
  const howHeard = normalizeTestimonyText(input.howHeard, TESTIMONY_LIMITS.HOW_HEARD_MAX);
  const invitedBy = normalizeTestimonyText(input.invitedBy, TESTIMONY_LIMITS.INVITED_BY_MAX);
  const body = normalizeTestimonyText(input.body, TESTIMONY_LIMITS.BODY_MAX);
  const photoUrl = input.photoUrl ?? '';
  const docId = generateSafeTestimonyId();
  const docPath = `${TESTIMONIES_COLLECTION}/${docId}`;

  try {
    // Atomic batch: public testimony (held pending) + admin-only private intake metadata
    const batch = writeBatch(db);

    const testimonyPayload: Record<string, unknown> = {
      name,
      role,
      excerpt: '',
      body,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (photoUrl) {
      testimonyPayload.photoUrl = photoUrl;
    }

    batch.set(doc(db, TESTIMONIES_COLLECTION, docId), testimonyPayload);
    batch.set(doc(db, TESTIMONY_META_COLLECTION, docId), {
      age,
      phone,
      email,
      howHeard,
      invitedBy,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function checkIsCurrentUserAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.email || !user.emailVerified) {
    return false;
  }
  const email = user.email.trim().toLowerCase();
  if (email === PRIMARY_OWNER_EMAIL) {
    return true;
  }
  if (!EMAIL_PATTERN.test(email)) {
    return false;
  }
  try {
    const snap = await getDoc(doc(db, ADMINS_COLLECTION, email));
    return snap.exists();
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (code === 'permission-denied' || msg.includes('missing or insufficient permissions') || msg.includes('permission-denied')) {
      return false;
    }
    if (
      code === 'unavailable' ||
      msg.includes('client is offline') ||
      msg.includes('unavailable') ||
      msg.includes('could not reach cloud firestore') ||
      msg.includes('network')
    ) {
      console.warn('Firestore is temporarily offline while checking account role; treating as regular member session.');
      return false;
    }
    handleFirestoreError(error, OperationType.GET, `${ADMINS_COLLECTION}/${email}`);
  }
}

export async function fetchAllTestimoniesAdmin(): Promise<TestimonyRecord[]> {
  try {
    const q = query(collection(db, TESTIMONIES_COLLECTION), limit(100));
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map((docSnap) =>
      mapDocToTestimony(docSnap.id, docSnap.data() as Record<string, unknown>)
    );
    return sortForAdminModeration(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, TESTIMONIES_COLLECTION);
  }
}

export async function fetchAllTestimonyMetaAdmin(): Promise<Record<string, TestimonyMetaRecord>> {
  try {
    const q = query(collection(db, TESTIMONY_META_COLLECTION), limit(100));
    const snapshot = await getDocs(q);
    const map: Record<string, TestimonyMetaRecord> = {};
    for (const docSnap of snapshot.docs) {
      const data = docSnap.data() as Record<string, unknown>;
      map[docSnap.id] = {
        age: typeof data.age === 'number' ? data.age : 0,
        phone: typeof data.phone === 'string' ? data.phone : '',
        email: typeof data.email === 'string' ? data.email : '',
        howHeard: typeof data.howHeard === 'string' ? data.howHeard : '',
        invitedBy: typeof data.invitedBy === 'string' ? data.invitedBy : '',
        createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
      };
    }
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, TESTIMONY_META_COLLECTION);
  }
}

export async function updateTestimonyAdmin(
  id: string,
  updates: UpdateTestimonyInput,
  adminEmail: string,
  previousStatus: TestimonyStatus
): Promise<void> {
  const validationError = validateAdminEditInput(updates);
  if (validationError) {
    throw new Error(validationError);
  }

  const name = normalizeTestimonyText(updates.name, TESTIMONY_LIMITS.NAME_MAX);
  const role = normalizeTestimonyText(updates.role, TESTIMONY_LIMITS.ROLE_MAX);
  const excerpt = normalizeTestimonyText(updates.excerpt, TESTIMONY_LIMITS.EXCERPT_MAX);
  const body = normalizeTestimonyText(updates.body, TESTIMONY_LIMITS.BODY_MAX);
  const normalizedAdmin = adminEmail.trim().toLowerCase();
  const docPath = `${TESTIMONIES_COLLECTION}/${id}`;

  const payload: Record<string, unknown> = {
    name,
    role,
    excerpt,
    body,
    photoUrl: updates.photoUrl ?? '',
    status: updates.status,
    updatedAt: serverTimestamp(),
  };

  if (updates.status === 'approved' && previousStatus !== 'approved') {
    payload.approvedBy = normalizedAdmin;
    payload.approvedAt = serverTimestamp();
  }

  try {
    await updateDoc(doc(db, TESTIMONIES_COLLECTION, id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteTestimonyAdmin(id: string): Promise<void> {
  const docPath = `${TESTIMONIES_COLLECTION}/${id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, TESTIMONIES_COLLECTION, id));
    batch.delete(doc(db, TESTIMONY_META_COLLECTION, id));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function fetchAdmins(): Promise<AdminMemberRecord[]> {
  try {
    const q = query(collection(db, ADMINS_COLLECTION), limit(50));
    const snapshot = await getDocs(q);
    const items: AdminMemberRecord[] = snapshot.docs.map((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      return {
        email: typeof data.email === 'string' ? data.email : docSnap.id,
        displayName: typeof data.displayName === 'string' ? data.displayName : docSnap.id,
        addedBy: typeof data.addedBy === 'string' ? data.addedBy : PRIMARY_OWNER_EMAIL,
        createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
      };
    });
    return items.sort((a, b) => a.email.localeCompare(b.email));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ADMINS_COLLECTION);
  }
}

export async function addAdminMember(
  emailRaw: string,
  displayNameRaw: string,
  callerEmailRaw: string
): Promise<void> {
  const validationError = validateAdminMemberInput(emailRaw, displayNameRaw);
  if (validationError) {
    throw new Error(validationError);
  }

  const email = emailRaw.trim().toLowerCase();
  if (email === PRIMARY_OWNER_EMAIL) {
    throw new Error(`${PRIMARY_OWNER_EMAIL} is already the primary owner admin.`);
  }

  const displayName = normalizeTestimonyText(displayNameRaw, ADMIN_LIMITS.DISPLAY_NAME_MAX);
  const callerEmail = callerEmailRaw.trim().toLowerCase();
  const docPath = `${ADMINS_COLLECTION}/${email}`;

  try {
    await setDoc(doc(db, ADMINS_COLLECTION, email), {
      email,
      displayName,
      addedBy: callerEmail,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function removeAdminMember(emailRaw: string): Promise<void> {
  const email = emailRaw.trim().toLowerCase();
  if (email === PRIMARY_OWNER_EMAIL) {
    throw new Error('The primary owner account cannot be removed from this panel.');
  }
  const docPath = `${ADMINS_COLLECTION}/${email}`;
  try {
    await deleteDoc(doc(db, ADMINS_COLLECTION, email));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
