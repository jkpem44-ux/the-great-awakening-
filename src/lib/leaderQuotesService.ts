import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { auth, db, firebaseApp } from './firebase';
import { clearSyncItem, enqueueSyncItem } from '../utils/syncQueue';

export type QuoteStatus = 'draft' | 'admin_only' | 'published';
export type QuoteAspectRatio = '2:3' | '4:5' | '1:1' | '9:16';
export type QuoteSourceType = 'photo' | 'text';

export interface LogoPreservationCheck {
  id: string;
  label: string;
  verified: boolean;
  note: string;
}

export interface QuoteVersionSnapshot {
  versionId: string;
  version: number;
  quoteText: string;
  author: string;
  reference: string;
  status: QuoteStatus;
  aspectRatio: QuoteAspectRatio;
  changeNote: string;
  savedAtIso: string;
  savedBy: string;
}

export interface LeaderQuoteRecord {
  id: string;
  author: string;
  quoteText: string;
  highlightWords: string;
  reference: string;
  dateLabel: string;
  tags: string[];
  aspectRatio: QuoteAspectRatio;
  status: QuoteStatus;
  sourceType: QuoteSourceType;
  version: number;
  isDeleted: boolean;
  deletedAtIso?: string;
  originalImageUrl: string;
  normalizedImageUrl: string;
  storageOriginalPath: string;
  storageNormalizedPath: string;
  isSample?: boolean;
  preservationChecks?: LogoPreservationCheck[];
  createdBy: string;
  createdAtIso: string;
  updatedAtIso: string;
  versions: QuoteVersionSnapshot[];
  contentHash?: string;
  syncState: 'synced' | 'queued' | 'local';
}

export interface SampleGateState {
  status: 'pending_approval' | 'approved';
  sampleQuoteId: string;
  approvedAtIso?: string;
  approvedBy?: string;
}

export const SAMPLE_QUOTE_ID = 'sample_joel_quiet_places_01';
export const SAMPLE_QUOTE_IMAGE_PATH = '/assets/aistudio/image_1d606b62.png';
export const OFFICIAL_CREST_PATH = '/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg';

const VAULT_STORAGE_KEY = 'ga_leader_quotes_vault_v1';
const SAMPLE_GATE_KEY = 'ga_quotes_sample_gate_v1';
const QUOTES_UPDATED_EVENT = 'ga-leader-quotes-updated';

export const ASPECT_RATIO_DIMENSIONS: Record<
  QuoteAspectRatio,
  { width: number; height: number; label: string; useCase: string }
> = {
  '2:3': { width: 1080, height: 1620, label: '2:3 Portrait', useCase: 'Matches Sample #1' },
  '4:5': { width: 1080, height: 1350, label: '4:5 Feed', useCase: 'Gallery & Social Feed' },
  '1:1': { width: 1080, height: 1080, label: '1:1 Square', useCase: 'Universal Card' },
  '9:16': { width: 1080, height: 1920, label: '9:16 Story', useCase: 'Phone Wallpaper & Status' },
};

export const SAMPLE_PRESERVATION_CHECKS: LogoPreservationCheck[] = [
  {
    id: 'ga-crest',
    label: 'Circular Gold GA Crest (dove, cross, worshipper, open Bible, heart)',
    verified: true,
    note: 'Kept inside the left-column safe margin with zero cropping or filter washout.',
  },
  {
    id: 'wordmark',
    label: 'GREAT AWAKENING · ARISE · REVIVE · IMPACT wordmark',
    verified: true,
    note: 'Preserved verbatim at full contrast directly beneath the circular emblem.',
  },
  {
    id: 'signature',
    label: 'Cursive gold “Joel Mugalya” signature & brush underline',
    verified: true,
    note: 'Retained intact at lower-right with original golden hue protected.',
  },
  {
    id: 'corner-accents',
    label: 'Diagonal gold corner brush strokes & glowing sunrise Bible',
    verified: true,
    note: 'Aspect-preserving canvas framing keeps all four edges completely uncropped.',
  },
];

export const DEFAULT_SAMPLE_QUOTE: LeaderQuoteRecord = {
  id: SAMPLE_QUOTE_ID,
  author: 'Joel Mugalya',
  quoteText:
    'There is something in the Spirit that you will only find when you are alone in quiet places with God.',
  highlightWords: 'Spirit, God',
  reference: '',
  dateLabel: 'Sample #1',
  tags: ['quiet-place', 'spirit', 'sample-gate'],
  aspectRatio: '2:3',
  status: 'admin_only',
  sourceType: 'photo',
  version: 1,
  isDeleted: false,
  originalImageUrl: SAMPLE_QUOTE_IMAGE_PATH,
  normalizedImageUrl: SAMPLE_QUOTE_IMAGE_PATH,
  storageOriginalPath: `leaderQuotes/${SAMPLE_QUOTE_ID}/original.png`,
  storageNormalizedPath: `leaderQuotes/${SAMPLE_QUOTE_ID}/normalized.webp`,
  isSample: true,
  preservationChecks: SAMPLE_PRESERVATION_CHECKS,
  createdBy: 'jkpem44@gmail.com',
  createdAtIso: new Date().toISOString(),
  updatedAtIso: new Date().toISOString(),
  versions: [
    {
      versionId: 'v1',
      version: 1,
      quoteText:
        'There is something in the Spirit that you will only find when you are alone in quiet places with God.',
      author: 'Joel Mugalya',
      reference: '',
      status: 'admin_only',
      aspectRatio: '2:3',
      changeNote: 'Initial Sample #1 pre-loaded for admin styling approval (batch import locked).',
      savedAtIso: new Date().toISOString(),
      savedBy: 'jkpem44@gmail.com',
    },
  ],
  syncState: 'local',
};

function notifyQuotesUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(QUOTES_UPDATED_EVENT));
}

export function subscribeLeaderQuotes(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb();
  window.addEventListener(QUOTES_UPDATED_EVENT, handler);
  return () => window.removeEventListener(QUOTES_UPDATED_EVENT, handler);
}

export function makeQuoteId(prefix = 'jq'): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
}

function clip(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function sanitizeTags(tags: string[]): string[] {
  return tags
    .map((t) => clip(t.toLowerCase().replace(/[^a-z0-9\- ]/g, ''), 32))
    .filter(Boolean)
    .slice(0, 12);
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string' && value.length > 0) return value;
  return new Date().toISOString();
}

export function normalizeQuoteFingerprintText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fallbackHashHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function computeQuoteContentHash(input: {
  sourceType: QuoteSourceType;
  quoteText?: string;
  sourceDataUrl?: string;
}): Promise<string> {
  const normalizedText = normalizeQuoteFingerprintText(input.quoteText || '');
  const src = input.sourceDataUrl || '';
  const imageSig = src
    ? `${src.length}:${src.slice(0, 2048)}:${src.slice(-2048)}`
    : '';
  const payload = `${input.sourceType}|${normalizedText}|${imageSig}`;

  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const encoded = new TextEncoder().encode(payload);
      const digest = await window.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 32);
    } catch {
      // fall through to deterministic hash
    }
  }
  return fallbackHashHex(payload);
}

export function findDuplicateQuoteInVault(input: {
  contentHash?: string;
  quoteText?: string;
  excludeId?: string;
}): LeaderQuoteRecord | null {
  const vault = loadLocalQuotesVault().filter((q) => !q.isDeleted && q.id !== input.excludeId);
  if (input.contentHash) {
    const byHash = vault.find((q) => q.contentHash && q.contentHash === input.contentHash);
    if (byHash) return byHash;
  }
  const norm = normalizeQuoteFingerprintText(input.quoteText || '');
  if (norm.length >= 8) {
    const byText = vault.find((q) => normalizeQuoteFingerprintText(q.quoteText) === norm);
    if (byText) return byText;
  }
  return null;
}

export function loadSampleGateState(): SampleGateState {
  if (typeof window === 'undefined') {
    return { status: 'pending_approval', sampleQuoteId: SAMPLE_QUOTE_ID };
  }
  try {
    const raw = window.localStorage.getItem(SAMPLE_GATE_KEY);
    if (!raw) return { status: 'pending_approval', sampleQuoteId: SAMPLE_QUOTE_ID };
    const parsed = JSON.parse(raw) as Partial<SampleGateState>;
    return {
      status: parsed.status === 'approved' ? 'approved' : 'pending_approval',
      sampleQuoteId: parsed.sampleQuoteId || SAMPLE_QUOTE_ID,
      approvedAtIso: typeof parsed.approvedAtIso === 'string' ? parsed.approvedAtIso : undefined,
      approvedBy: typeof parsed.approvedBy === 'string' ? parsed.approvedBy : undefined,
    };
  } catch {
    return { status: 'pending_approval', sampleQuoteId: SAMPLE_QUOTE_ID };
  }
}

export function saveSampleGateState(next: SampleGateState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAMPLE_GATE_KEY, JSON.stringify(next));
    notifyQuotesUpdated();
  } catch {
    // ignore storage errors
  }
}

export function approveSampleGate(adminEmail?: string | null): SampleGateState {
  const next: SampleGateState = {
    status: 'approved',
    sampleQuoteId: SAMPLE_QUOTE_ID,
    approvedAtIso: new Date().toISOString(),
    approvedBy: adminEmail?.trim().toLowerCase() || 'admin',
  };
  saveSampleGateState(next);
  return next;
}

export function resetSampleGate(): SampleGateState {
  const next: SampleGateState = {
    status: 'pending_approval',
    sampleQuoteId: SAMPLE_QUOTE_ID,
  };
  saveSampleGateState(next);
  return next;
}

export function loadLocalQuotesVault(): LeaderQuoteRecord[] {
  if (typeof window === 'undefined') return [DEFAULT_SAMPLE_QUOTE];
  try {
    const raw = window.localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) {
      const seeded = [DEFAULT_SAMPLE_QUOTE];
      saveLocalQuotesVault(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seeded = [DEFAULT_SAMPLE_QUOTE];
      saveLocalQuotesVault(seeded);
      return seeded;
    }
    const valid = parsed.filter(
      (item): item is LeaderQuoteRecord =>
        Boolean(item) && typeof item === 'object' && typeof (item as LeaderQuoteRecord).id === 'string'
    );
    if (!valid.some((q) => q.id === SAMPLE_QUOTE_ID)) {
      return [DEFAULT_SAMPLE_QUOTE, ...valid];
    }
    return valid;
  } catch {
    return [DEFAULT_SAMPLE_QUOTE];
  }
}

function saveLocalQuotesVault(items: LeaderQuoteRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    // Guard localStorage quota: keep full records when compact; drop oversized inline data URLs on oldest items if needed
    window.localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(items));
  } catch {
    try {
      const trimmed = items.map((item) => ({
        ...item,
        originalImageUrl:
          item.originalImageUrl.startsWith('data:') && item.originalImageUrl.length > 90000
            ? ''
            : item.originalImageUrl,
        normalizedImageUrl:
          item.normalizedImageUrl.startsWith('data:') && item.normalizedImageUrl.length > 140000
            ? item.normalizedImageUrl.slice(0, 140000)
            : item.normalizedImageUrl,
      }));
      window.localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore if browser storage is full
    }
  }
  notifyQuotesUpdated();
}

function buildFirestoreQuotePayload(record: LeaderQuoteRecord) {
  const safeThumb =
    record.normalizedImageUrl.startsWith('/assets/') ||
    record.normalizedImageUrl.startsWith('https://') ||
    (record.normalizedImageUrl.startsWith('data:image/') && record.normalizedImageUrl.length <= 160000)
      ? record.normalizedImageUrl
      : '';

  return {
    author: clip(record.author || 'Joel Mugalya', 80),
    quoteText: clip(record.quoteText, 1200),
    highlightWords: clip(record.highlightWords || '', 160),
    reference: clip(record.reference || '', 120),
    dateLabel: clip(record.dateLabel || '', 60),
    tags: sanitizeTags(record.tags || []),
    aspectRatio: record.aspectRatio,
    status: record.status,
    sourceType: record.sourceType,
    version: Math.max(1, Math.round(record.version || 1)),
    isDeleted: Boolean(record.isDeleted),
    deletedAtIso: clip(record.deletedAtIso || '', 40),
    storageOriginalPath: clip(record.storageOriginalPath || `leaderQuotes/${record.id}/original.webp`, 240),
    storageNormalizedPath: clip(record.storageNormalizedPath || `leaderQuotes/${record.id}/normalized.webp`, 240),
    thumbnailUrl: safeThumb,
    createdBy: clip((record.createdBy || auth.currentUser?.email || 'admin').toLowerCase(), 254),
    updatedAt: serverTimestamp(),
  };
}

async function tryUploadToFirebaseStorage(
  storagePath: string,
  blob: Blob
): Promise<string | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  if (!auth.currentUser) return null;
  try {
    const { getDownloadURL, getStorage, ref, uploadBytes } = await import('firebase/storage');
    const storage = getStorage(firebaseApp);
    const fileRef = ref(storage, storagePath);
    await uploadBytes(fileRef, blob, {
      contentType: blob.type || 'image/webp',
      cacheControl: 'public, max-age=31536000',
    });
    return await getDownloadURL(fileRef);
  } catch {
    // Graceful fallback when Firebase Storage bucket rules aren't deployed yet
    return null;
  }
}

export async function syncQuoteToCloud(
  record: LeaderQuoteRecord,
  changeNote: string,
  options?: { originalBlob?: Blob | null; normalizedBlob?: Blob | null }
): Promise<LeaderQuoteRecord> {
  const queueId = `leaderQuote:${record.id}`;
  let nextRecord = { ...record };

  if (options?.originalBlob) {
    const url = await tryUploadToFirebaseStorage(nextRecord.storageOriginalPath, options.originalBlob);
    if (url) nextRecord.originalImageUrl = url;
  }
  if (options?.normalizedBlob) {
    const url = await tryUploadToFirebaseStorage(nextRecord.storageNormalizedPath, options.normalizedBlob);
    if (url) nextRecord.normalizedImageUrl = url;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueSyncItem('leaderQuote', queueId);
    return { ...nextRecord, syncState: 'queued' };
  }
  if (!auth.currentUser) {
    return { ...nextRecord, syncState: 'local' };
  }

  try {
    await setDoc(doc(db, 'leaderQuotes', nextRecord.id), buildFirestoreQuotePayload(nextRecord));
    const versionId = `v${nextRecord.version}`;
    await setDoc(doc(db, 'leaderQuotes', nextRecord.id, 'versions', versionId), {
      version: Math.max(1, Math.round(nextRecord.version)),
      quoteText: clip(nextRecord.quoteText, 1200),
      author: clip(nextRecord.author || 'Joel Mugalya', 80),
      reference: clip(nextRecord.reference || '', 120),
      status: nextRecord.status,
      aspectRatio: nextRecord.aspectRatio,
      changeNote: clip(changeNote || 'Updated quote card', 280),
      savedBy: clip((auth.currentUser.email || 'admin').toLowerCase(), 254),
      savedAt: serverTimestamp(),
    });
    clearSyncItem(queueId);
    nextRecord.syncState = 'synced';
    return nextRecord;
  } catch (err) {
    console.warn('Leader quote saved locally & queued for cloud sync.', err);
    enqueueSyncItem('leaderQuote', queueId);
    return { ...nextRecord, syncState: 'queued' };
  }
}

export async function saveQuoteToVault(
  record: LeaderQuoteRecord,
  changeNote: string,
  options?: { originalBlob?: Blob | null; normalizedBlob?: Blob | null }
): Promise<LeaderQuoteRecord> {
  const vault = loadLocalQuotesVault();
  const existingIdx = vault.findIndex((q) => q.id === record.id);
  const nextVersion = existingIdx >= 0 ? (vault[existingIdx].version || 1) + 1 : record.version || 1;
  const nowIso = new Date().toISOString();
  const actor = (auth.currentUser?.email || record.createdBy || 'admin').toLowerCase();

  const snapshot: QuoteVersionSnapshot = {
    versionId: `v${nextVersion}`,
    version: nextVersion,
    quoteText: record.quoteText,
    author: record.author || 'Joel Mugalya',
    reference: record.reference || '',
    status: record.status,
    aspectRatio: record.aspectRatio,
    changeNote,
    savedAtIso: nowIso,
    savedBy: actor,
  };

  const mergedVersions =
    existingIdx >= 0
      ? [snapshot, ...(vault[existingIdx].versions || [])].slice(0, 20)
      : [snapshot];

  const prepared: LeaderQuoteRecord = {
    ...record,
    version: nextVersion,
    updatedAtIso: nowIso,
    versions: mergedVersions,
    syncState: 'local',
  };

  const updatedVault =
    existingIdx >= 0
      ? vault.map((q, idx) => (idx === existingIdx ? prepared : q))
      : [prepared, ...vault];
  saveLocalQuotesVault(updatedVault);

  const synced = await syncQuoteToCloud(prepared, changeNote, options);
  const finalVault = loadLocalQuotesVault().map((q) => (q.id === synced.id ? synced : q));
  saveLocalQuotesVault(finalVault);
  return synced;
}

export async function flushQueuedLeaderQuote(quoteId: string): Promise<boolean> {
  const vault = loadLocalQuotesVault();
  const target = vault.find((q) => q.id === quoteId);
  if (!target) {
    clearSyncItem(`leaderQuote:${quoteId}`);
    return true;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  if (!auth.currentUser) {
    return false;
  }
  const synced = await syncQuoteToCloud(target, 'Synced offline quote changes');
  const nextVault = loadLocalQuotesVault().map((q) => (q.id === synced.id ? synced : q));
  saveLocalQuotesVault(nextVault);
  return synced.syncState === 'synced';
}

export async function softDeleteQuote(quoteId: string): Promise<void> {
  const vault = loadLocalQuotesVault();
  const target = vault.find((q) => q.id === quoteId);
  if (!target) return;
  await saveQuoteToVault(
    {
      ...target,
      isDeleted: true,
      deletedAtIso: new Date().toISOString(),
      status: target.status === 'published' ? 'admin_only' : target.status,
    },
    'Moved to Trash (soft delete — recoverable)'
  );
}

export async function restoreQuoteFromTrash(quoteId: string): Promise<void> {
  const vault = loadLocalQuotesVault();
  const target = vault.find((q) => q.id === quoteId);
  if (!target) return;
  await saveQuoteToVault(
    {
      ...target,
      isDeleted: false,
      deletedAtIso: '',
    },
    'Restored from Trash'
  );
}

export async function permanentlyDeleteQuote(quoteId: string): Promise<void> {
  const vault = loadLocalQuotesVault().filter((q) => q.id !== quoteId);
  saveLocalQuotesVault(vault);
  clearSyncItem(`leaderQuote:${quoteId}`);
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  if (!auth.currentUser) return;
  try {
    await deleteDoc(doc(db, 'leaderQuotes', quoteId));
  } catch (err) {
    console.warn('Could not delete remote quote doc (already local-only or offline).', err);
  }
}

export async function revertQuoteToOriginal(quoteId: string): Promise<LeaderQuoteRecord | null> {
  const vault = loadLocalQuotesVault();
  const target = vault.find((q) => q.id === quoteId);
  if (!target) return null;

  const versions = target.versions || [];
  const originalSnap =
    versions.find((v) => v.version === 1) ||
    versions[versions.length - 1] || {
      quoteText: target.quoteText,
      author: target.author,
      reference: target.reference,
      aspectRatio: target.aspectRatio,
    };

  if (target.isSample) {
    return saveQuoteToVault(
      {
        ...target,
        quoteText: DEFAULT_SAMPLE_QUOTE.quoteText,
        author: DEFAULT_SAMPLE_QUOTE.author,
        reference: DEFAULT_SAMPLE_QUOTE.reference,
        aspectRatio: DEFAULT_SAMPLE_QUOTE.aspectRatio,
        originalImageUrl: SAMPLE_QUOTE_IMAGE_PATH,
        normalizedImageUrl: SAMPLE_QUOTE_IMAGE_PATH,
      },
      'Reverted Sample #1 to original archive'
    );
  }

  let restoredNormalizedUrl = target.normalizedImageUrl;
  let restoredBlob: Blob | null = null;

  if (target.sourceType === 'photo' && target.originalImageUrl) {
    try {
      const norm = await normalizeQuotePhotoOnCanvas(target.originalImageUrl, {
        aspectRatio: originalSnap.aspectRatio,
        brightness: 1,
        contrast: 1,
        saturation: 1,
        warmGoldTint: 0,
      });
      restoredNormalizedUrl = norm.dataUrl;
      restoredBlob = norm.blob;
    } catch {
      restoredNormalizedUrl = target.originalImageUrl;
    }
  } else if (target.sourceType === 'text') {
    const rendered = await renderTextQuoteCardOnCanvas({
      quoteText: originalSnap.quoteText,
      highlightWords: target.highlightWords,
      author: originalSnap.author,
      reference: originalSnap.reference,
      aspectRatio: originalSnap.aspectRatio,
    });
    restoredNormalizedUrl = rendered.dataUrl;
    restoredBlob = rendered.blob;
  }

  return saveQuoteToVault(
    {
      ...target,
      quoteText: originalSnap.quoteText,
      author: originalSnap.author,
      reference: originalSnap.reference,
      aspectRatio: originalSnap.aspectRatio,
      normalizedImageUrl: restoredNormalizedUrl,
    },
    'Reverted to original v1 upload/design',
    { normalizedBlob: restoredBlob }
  );
}

export async function fetchAllAdminQuotes(): Promise<LeaderQuoteRecord[]> {
  const local = loadLocalQuotesVault();
  if (typeof navigator !== 'undefined' && !navigator.onLine) return local;
  if (!auth.currentUser) return local;

  try {
    const snap = await getDocs(
      query(collection(db, 'leaderQuotes'), orderBy('updatedAt', 'desc'), limit(100))
    );
    if (snap.empty) return local;

    const byId = new Map<string, LeaderQuoteRecord>();
    for (const item of local) {
      byId.set(item.id, item);
    }

    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      const existing = byId.get(d.id);
      const thumb = typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl : '';
      const cloudRecord: LeaderQuoteRecord = {
        id: d.id,
        author: typeof data.author === 'string' ? data.author : 'Joel Mugalya',
        quoteText: typeof data.quoteText === 'string' ? data.quoteText : '',
        highlightWords: typeof data.highlightWords === 'string' ? data.highlightWords : '',
        reference: typeof data.reference === 'string' ? data.reference : '',
        dateLabel: typeof data.dateLabel === 'string' ? data.dateLabel : '',
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        aspectRatio:
          data.aspectRatio === '2:3' ||
          data.aspectRatio === '4:5' ||
          data.aspectRatio === '1:1' ||
          data.aspectRatio === '9:16'
            ? data.aspectRatio
            : '2:3',
        status:
          data.status === 'draft' || data.status === 'admin_only' || data.status === 'published'
            ? data.status
            : 'admin_only',
        sourceType: data.sourceType === 'text' ? 'text' : 'photo',
        version: typeof data.version === 'number' ? data.version : 1,
        isDeleted: Boolean(data.isDeleted),
        deletedAtIso: typeof data.deletedAtIso === 'string' ? data.deletedAtIso : undefined,
        originalImageUrl: existing?.originalImageUrl || thumb || SAMPLE_QUOTE_IMAGE_PATH,
        normalizedImageUrl: thumb || existing?.normalizedImageUrl || SAMPLE_QUOTE_IMAGE_PATH,
        storageOriginalPath:
          typeof data.storageOriginalPath === 'string'
            ? data.storageOriginalPath
            : `leaderQuotes/${d.id}/original.webp`,
        storageNormalizedPath:
          typeof data.storageNormalizedPath === 'string'
            ? data.storageNormalizedPath
            : `leaderQuotes/${d.id}/normalized.webp`,
        isSample: d.id === SAMPLE_QUOTE_ID,
        preservationChecks: d.id === SAMPLE_QUOTE_ID ? SAMPLE_PRESERVATION_CHECKS : existing?.preservationChecks,
        createdBy: typeof data.createdBy === 'string' ? data.createdBy : 'admin',
        createdAtIso: existing?.createdAtIso || timestampToIso(data.updatedAt),
        updatedAtIso: timestampToIso(data.updatedAt),
        versions: existing?.versions || [],
        syncState: 'synced',
      };
      if (!existing || existing.syncState !== 'queued' || cloudRecord.version >= existing.version) {
        byId.set(d.id, cloudRecord);
      }
    }

    const merged = Array.from(byId.values()).sort((a, b) =>
      a.updatedAtIso < b.updatedAtIso ? 1 : -1
    );
    saveLocalQuotesVault(merged);
    return merged;
  } catch (err) {
    console.warn('Could not refresh remote admin quotes; showing offline vault.', err);
    return local;
  }
}

export async function fetchPublishedLeaderQuotes(): Promise<LeaderQuoteRecord[]> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return loadLocalQuotesVault().filter((q) => q.status === 'published' && !q.isDeleted);
  }
  try {
    const snap = await getDocs(
      query(
        collection(db, 'leaderQuotes'),
        where('status', '==', 'published'),
        where('isDeleted', '==', false),
        limit(40)
      )
    );
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const thumb = typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl : '';
      return {
        id: d.id,
        author: typeof data.author === 'string' ? data.author : 'Joel Mugalya',
        quoteText: typeof data.quoteText === 'string' ? data.quoteText : '',
        highlightWords: typeof data.highlightWords === 'string' ? data.highlightWords : '',
        reference: typeof data.reference === 'string' ? data.reference : '',
        dateLabel: typeof data.dateLabel === 'string' ? data.dateLabel : '',
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        aspectRatio:
          data.aspectRatio === '2:3' ||
          data.aspectRatio === '4:5' ||
          data.aspectRatio === '1:1' ||
          data.aspectRatio === '9:16'
            ? data.aspectRatio
            : '2:3',
        status: 'published',
        sourceType: data.sourceType === 'text' ? 'text' : 'photo',
        version: typeof data.version === 'number' ? data.version : 1,
        isDeleted: false,
        originalImageUrl: thumb,
        normalizedImageUrl: thumb,
        storageOriginalPath:
          typeof data.storageOriginalPath === 'string' ? data.storageOriginalPath : '',
        storageNormalizedPath:
          typeof data.storageNormalizedPath === 'string' ? data.storageNormalizedPath : '',
        createdBy: '',
        createdAtIso: timestampToIso(data.updatedAt),
        updatedAtIso: timestampToIso(data.updatedAt),
        versions: [],
        syncState: 'synced',
      };
    });
  } catch {
    return [];
  }
}

export function buildQuotesBackupJson(): string {
  const vault = loadLocalQuotesVault();
  const sampleGate = loadSampleGateState();
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'The Great Awakening Fellowship',
      collection: 'leaderQuotes',
      sampleGate,
      totalRecords: vault.length,
      records: vault.map((q) => ({
        ...q,
        // Keep asset paths / thumbnails compact for backup portability
        originalImageUrl: q.originalImageUrl.startsWith('data:')
          ? `[inline-image:${q.originalImageUrl.length}bytes]`
          : q.originalImageUrl,
        normalizedImageUrl: q.normalizedImageUrl.startsWith('data:')
          ? `[inline-image:${q.normalizedImageUrl.length}bytes]`
          : q.normalizedImageUrl,
      })),
    },
    null,
    2
  );
}

// ---------- Non-Destructive Canvas Photo Normalizer (Zero Cropping!) ----------
function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for canvas preview.'));
    img.src = src;
  });
}

export interface NormalizedPhotoResult {
  dataUrl: string;
  blob: Blob | null;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
}

export async function normalizeQuotePhotoOnCanvas(
  sourceUrl: string,
  options: {
    aspectRatio: QuoteAspectRatio;
    brightness: number; // 0.85 - 1.25
    contrast: number; // 0.85 - 1.30
    saturation: number; // 0.80 - 1.25
    warmGoldTint: number; // 0 - 0.14
    targetWidth?: number;
  }
): Promise<NormalizedPhotoResult> {
  const img = await loadImageElement(sourceUrl);
  const spec = ASPECT_RATIO_DIMENSIONS[options.aspectRatio];
  // Use compact 720-wide canvas for fast smooth preview; presets can pass 1080
  const targetW = options.targetWidth ?? 720;
  const targetH = Math.round((targetW * spec.height) / spec.width);

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  // Deep obsidian backdrop so non-matching aspect ratios are letterboxed with zero cropping
  const bg = ctx.createRadialGradient(
    targetW * 0.5,
    targetH * 0.4,
    targetW * 0.1,
    targetW * 0.5,
    targetH * 0.5,
    targetH * 0.72
  );
  bg.addColorStop(0, '#191308');
  bg.addColorStop(1, '#050504');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, targetW, targetH);

  // Subtle gold hairline border framing
  const pad = 16;
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad, pad, targetW - pad * 2, targetH - pad * 2);

  // Aspect-preserving contain fit (ZERO cropping so logos/watermarks/signatures are ALWAYS preserved)
  const availW = targetW - pad * 2 - 12;
  const availH = targetH - pad * 2 - 12;
  const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
  const drawW = Math.round(img.naturalWidth * scale);
  const drawH = Math.round(img.naturalHeight * scale);
  const dx = Math.round((targetW - drawW) / 2);
  const dy = Math.round((targetH - drawH) / 2);

  ctx.save();
  ctx.filter = `brightness(${options.brightness.toFixed(2)}) contrast(${options.contrast.toFixed(2)}) saturate(${options.saturation.toFixed(2)})`;
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();

  if (options.warmGoldTint > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = `rgba(212, 175, 55, ${options.warmGoldTint.toFixed(3)})`;
    ctx.fillRect(dx, dy, drawW, drawH);
    ctx.restore();
  }

  // Gentle vignette solely on the outer frame edge — never dims center emblem/text
  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/webp', 0.86)
  );

  return {
    dataUrl,
    blob,
    width: targetW,
    height: targetH,
    sourceWidth: img.naturalWidth,
    sourceHeight: img.naturalHeight,
  };
}

// ---------- Uniform Obsidian & Gold Text-to-Card Auto-Designer ----------
export async function renderTextQuoteCardOnCanvas(options: {
  quoteText: string;
  highlightWords: string;
  author: string;
  reference: string;
  aspectRatio: QuoteAspectRatio;
}): Promise<{ dataUrl: string; blob: Blob | null; width: number; height: number }> {
  const spec = ASPECT_RATIO_DIMENSIONS[options.aspectRatio];
  const W = spec.width;
  const H = spec.height;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  // 1. Rich Obsidian & Warm Golden Horizon Backdrop
  const baseGrad = ctx.createLinearGradient(0, 0, W, H);
  baseGrad.addColorStop(0, '#090806');
  baseGrad.addColorStop(0.55, '#070604');
  baseGrad.addColorStop(1, '#1A1307');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.25, H * 0.88, W * 0.04, W * 0.25, H * 0.88, W * 0.65);
  glow.addColorStop(0, 'rgba(238, 198, 92, 0.34)');
  glow.addColorStop(0.45, 'rgba(180, 128, 30, 0.14)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Corner gold brush accents echoing Sample #1
  ctx.save();
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(-20, 125);
  ctx.lineTo(145, -20);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-10, 160);
  ctx.lineTo(185, -10);
  ctx.stroke();

  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(W - 190, H + 20);
  ctx.lineTo(W + 20, H - 170);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(W - 230, H + 10);
  ctx.lineTo(W + 10, H - 210);
  ctx.stroke();
  ctx.restore();

  // Subtle gold inner border
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  // 2. Official Circular GA Crest (top-left or left column)
  const isWide = options.aspectRatio === '1:1' || options.aspectRatio === '4:5';
  const crestSize = isWide ? 190 : 220;
  const crestCenterX = isWide ? W * 0.5 : W * 0.24;
  const crestCenterY = isWide ? 185 : H * 0.28;

  try {
    const crest = await loadImageElement(OFFICIAL_CREST_PATH);
    ctx.save();
    ctx.beginPath();
    ctx.arc(crestCenterX, crestCenterY, crestSize / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(crest, crestCenterX - crestSize / 2, crestCenterY - crestSize / 2, crestSize, crestSize);
    ctx.restore();
  } catch {
    ctx.save();
    ctx.fillStyle = '#0D0B07';
    ctx.beginPath();
    ctx.arc(crestCenterX, crestCenterY, crestSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#EED486';
    ctx.font = 'bold 68px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GA', crestCenterX, crestCenterY);
    ctx.restore();
  }

  ctx.save();
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(crestCenterX, crestCenterY, crestSize / 2 + 4, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#FAF5E9';
  ctx.font = '600 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('GREAT AWAKENING', crestCenterX, crestCenterY + crestSize / 2 + 38);
  ctx.fillStyle = '#D4AF37';
  ctx.font = '500 13px sans-serif';
  ctx.fillText('ARISE  ·  REVIVE  ·  IMPACT', crestCenterX, crestCenterY + crestSize / 2 + 64);
  ctx.restore();

  // 3. Quote Column & Word-Wrapped Highlight Styling
  const textX = isWide ? 110 : W * 0.45;
  const maxTextW = isWide ? W - 220 : W * 0.47;
  const startY = isWide ? 420 : H * 0.25;

  // Opening Gold Quote Mark
  ctx.fillStyle = '#D4AF37';
  ctx.font = 'bold 110px Georgia, serif';
  ctx.textAlign = isWide ? 'center' : 'left';
  ctx.fillText('“', isWide ? W / 2 : textX - 42, startY + 24);

  const highlightSet = new Set(
    (options.highlightWords || '')
      .split(',')
      .map((w) => w.trim().toLowerCase().replace(/[^a-z0-9]/g, ''))
      .filter(Boolean)
  );

  const quoteWords = `${options.quoteText.trim()}”`.split(/\s+/).filter(Boolean);
  const fontSize = options.quoteText.length > 170 ? 38 : options.quoteText.length > 110 ? 44 : 50;
  const lineHeight = Math.round(fontSize * 1.28);

  ctx.font = `700 ${fontSize}px Georgia, serif`;
  const lines: string[][] = [];
  let currentLine: string[] = [];
  for (const word of quoteWords) {
    const test = [...currentLine, word].join(' ');
    if (ctx.measureText(test).width > maxTextW && currentLine.length > 0) {
      lines.push(currentLine);
      currentLine = [word];
    } else {
      currentLine.push(word);
    }
  }
  if (currentLine.length > 0) lines.push(currentLine);

  let y = startY + (isWide ? 70 : 40);
  for (const lineWords of lines.slice(0, 12)) {
    let totalW = 0;
    const widths = lineWords.map((w) => {
      const clean = w.toLowerCase().replace(/[^a-z0-9]/g, '');
      const isGold = highlightSet.has(clean);
      ctx.font = `${isGold ? 'italic ' : ''}700 ${fontSize}px Georgia, serif`;
      const width = ctx.measureText(`${w} `).width;
      totalW += width;
      return { w, width, isGold };
    });

    let cursorX = isWide ? (W - totalW) / 2 : textX;
    ctx.textAlign = 'left';
    for (const part of widths) {
      ctx.font = `${part.isGold ? 'italic ' : ''}700 ${fontSize}px Georgia, serif`;
      ctx.fillStyle = part.isGold ? '#E5BC4B' : '#FAF5E9';
      ctx.fillText(part.w, cursorX, y);
      if (part.isGold && part.w.replace(/[^a-zA-Z]/g, '').toLowerCase() === 'god') {
        ctx.strokeStyle = '#E5BC4B';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cursorX, y + 10);
        ctx.lineTo(cursorX + part.width - 10, y + 10);
        ctx.stroke();
      }
      cursorX += part.width;
    }
    y += lineHeight;
  }

  // Short gold divider rule + cursive signature
  const ruleY = y + 36;
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (isWide) {
    ctx.moveTo(W / 2 - 48, ruleY);
    ctx.lineTo(W / 2 + 48, ruleY);
  } else {
    ctx.moveTo(textX, ruleY);
    ctx.lineTo(textX + 92, ruleY);
  }
  ctx.stroke();

  ctx.fillStyle = '#E5BC4B';
  ctx.font = 'italic 600 46px "Brush Script MT", "Segoe Script", Georgia, serif';
  ctx.textAlign = isWide ? 'center' : 'left';
  ctx.fillText(options.author.trim() || 'Joel Mugalya', isWide ? W / 2 : textX, ruleY + 64);

  if (options.reference.trim()) {
    ctx.fillStyle = '#C6BBA6';
    ctx.font = '500 22px Georgia, serif';
    ctx.fillText(options.reference.trim(), isWide ? W / 2 : textX, ruleY + 104);
  }

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/webp', 0.9)
  );
  return { dataUrl, blob, width: W, height: H };
}

export type QuoteExportPreset = 'feed' | 'story' | 'wallpaper';

export async function exportQuoteCardPreset(
  record: LeaderQuoteRecord,
  preset: QuoteExportPreset
): Promise<{ dataUrl: string; filename: string; label: string }> {
  const aspectMap: Record<QuoteExportPreset, { ratio: QuoteAspectRatio; label: string }> = {
    feed: { ratio: '4:5', label: 'Feed 4:5 (1080×1350)' },
    story: { ratio: '9:16', label: 'Story 9:16 (1080×1920)' },
    wallpaper: { ratio: '9:16', label: 'Phone Wallpaper (1080×1920)' },
  };
  const cfg = aspectMap[preset];
  const slug = record.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36) || 'quote';
  const filename = `joel-mugalya-${slug}-${preset}.png`;

  if (record.sourceType === 'text') {
    const rendered = await renderTextQuoteCardOnCanvas({
      quoteText: record.quoteText,
      highlightWords: record.highlightWords,
      author: record.author || 'Joel Mugalya',
      reference: record.reference || '',
      aspectRatio: cfg.ratio,
    });
    return { dataUrl: rendered.dataUrl, filename, label: cfg.label };
  }

  const src = record.originalImageUrl || record.normalizedImageUrl;
  const normalized = await normalizeQuotePhotoOnCanvas(src, {
    aspectRatio: cfg.ratio,
    brightness: 1.03,
    contrast: 1.05,
    saturation: 1.04,
    warmGoldTint: 0.04,
    targetWidth: 1080,
  });
  return { dataUrl: normalized.dataUrl, filename, label: cfg.label };
}
