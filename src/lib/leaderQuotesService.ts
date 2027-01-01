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
import {
  deleteOfflineMediaUrl,
  loadOfflineMediaUrl,
  mirrorSetStorageItem,
  saveOfflineMediaUrl,
} from '../utils/persistentStorage';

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
export const REFERENCE_POSTER_PATH =
  '/assets/aistudio/WhatsApp_Image_2026-12-30_at_14.20.27_4e092f41.jpeg';
export const SAMPLE_QUOTE_IMAGE_PATH = REFERENCE_POSTER_PATH;
export const OFFICIAL_CREST_PATH =
  '/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg';

const VAULT_STORAGE_KEY = 'ga_leader_quotes_vault_v1';
const SAMPLE_GATE_KEY = 'ga_quotes_sample_gate_v1';
const QUOTES_UPDATED_EVENT = 'ga-leader-quotes-updated';
const MAX_FIRESTORE_THUMB_CHARS = 148000;

export const ASPECT_RATIO_DIMENSIONS: Record<
  QuoteAspectRatio,
  { width: number; height: number; label: string; useCase: string }
> = {
  '2:3': { width: 1080, height: 1620, label: '2:3 Poster', useCase: 'Matches Sample #1' },
  '4:5': { width: 1080, height: 1350, label: '4:5 Feed', useCase: 'Gallery & Social Feed' },
  '1:1': { width: 1080, height: 1080, label: '1:1 Square', useCase: 'Universal Card' },
  '9:16': { width: 1080, height: 1920, label: '9:16 Story', useCase: 'Phone Wallpaper & Status' },
};

export const SAMPLE_PRESERVATION_CHECKS: LogoPreservationCheck[] = [
  {
    id: 'ga-crest',
    label: 'Circular Gold GA Crest (dove, cross, worshipper, open Bible, heart)',
    verified: true,
    note: 'Extracted cleanly into the left-column emblem lockup with zero clipping or washout.',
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
    note: 'Rendered automatically in flowing cursive gold beneath a crisp divider bar.',
  },
  {
    id: 'corner-accents',
    label: 'Diagonal gold corner brush strokes & glowing sunrise Bible horizon',
    verified: true,
    note: 'Full warm amber sunrise horizon, open Bible glow, and corner brush accents framed cleanly.',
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
  storageOriginalPath: `leaderQuotes/${SAMPLE_QUOTE_ID}/original.jpeg`,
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

const AUTO_SPIRITUAL_KEYWORDS = [
  'spirit',
  'god',
  'jesus',
  'christ',
  'lord',
  'holy',
  'father',
  'grace',
  'faith',
  'prayer',
  'pray',
  'word',
  'light',
  'glory',
  'revival',
  'presence',
  'fire',
  'truth',
  'peace',
  'hope',
  'love',
  'worship',
  'kingdom',
  'cross',
  'mercy',
  'anointing',
  'arise',
  'revive',
  'impact',
  'altar',
  'scripture',
  'bible',
  'heaven',
];

function cleanWordToken(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Resolves manual + automatic focal gold-italic emphasis words and identifies
 * the single closing focal word that receives the tapered gold brush underline.
 */
export function extractQuoteEmphasisPlan(
  quoteText: string,
  explicitHighlights: string
): {
  highlightSet: Set<string>;
  underlineToken: string | null;
  detectedKeywords: string[];
} {
  const manualTokens = (explicitHighlights || '')
    .split(',')
    .map((w) => cleanWordToken(w))
    .filter(Boolean);

  const words = quoteText.trim().split(/\s+/).filter(Boolean);
  const detected: string[] = [];

  if (manualTokens.length > 0) {
    const manualSet = new Set(manualTokens);
    // Find actual order of appearance in quoteText so underline sits on last focal highlighted word
    let lastFound: string | null = null;
    for (const w of words) {
      const c = cleanWordToken(w);
      if (manualSet.has(c)) {
        lastFound = c;
        if (!detected.includes(c)) detected.push(c);
      }
    }
    return {
      highlightSet: manualSet,
      underlineToken: lastFound || manualTokens[manualTokens.length - 1] || null,
      detectedKeywords: detected.length > 0 ? detected : manualTokens,
    };
  }

  // Zero-edit auto-detection when admin leaves highlights blank
  const scored: Array<{ clean: string; idx: number; score: number }> = [];
  const keywordRank = new Map<string, number>();
  AUTO_SPIRITUAL_KEYWORDS.forEach((kw, i) => keywordRank.set(kw, AUTO_SPIRITUAL_KEYWORDS.length - i));

  words.forEach((w, idx) => {
    const c = cleanWordToken(w);
    const rank = keywordRank.get(c);
    if (rank) {
      const isSentenceEnd = /[.!?]["”']?$/.test(w) || idx === words.length - 1;
      scored.push({ clean: c, idx, score: rank + (isSentenceEnd ? 18 : 0) });
    }
  });

  const selectedSet = new Set<string>();
  const pickedInOrder: string[] = [];
  const topScored = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const topTokens = new Set(topScored.map((s) => s.clean));

  for (const w of words) {
    const c = cleanWordToken(w);
    if (topTokens.has(c) && !selectedSet.has(c)) {
      selectedSet.add(c);
      pickedInOrder.push(c);
    }
  }

  // Guarantee at least the final strong noun is emphasized if quote has no listed keyword
  if (selectedSet.size === 0 && words.length > 0) {
    for (let i = words.length - 1; i >= 0; i--) {
      const c = cleanWordToken(words[i]);
      if (c.length >= 3) {
        selectedSet.add(c);
        pickedInOrder.push(c);
        break;
      }
    }
  }

  const underlineToken =
    pickedInOrder.length > 0 ? pickedInOrder[pickedInOrder.length - 1] : null;

  return {
    highlightSet: selectedSet,
    underlineToken,
    detectedKeywords: pickedInOrder,
  };
}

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
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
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
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(SAMPLE_GATE_KEY, serialized);
    mirrorSetStorageItem(SAMPLE_GATE_KEY, serialized);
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

/**
 * Generates a compact WebP/JPEG thumbnail guaranteed <= 148KB so Firestore
 * document rules (thumbnailUrl <= 160,000 chars) and localStorage never reject
 * or corrupt inline images.
 */
export async function makeFirestoreSafeThumbnail(
  sourceCanvasOrUrl: HTMLCanvasElement | string,
  maxChars = MAX_FIRESTORE_THUMB_CHARS
): Promise<string> {
  if (typeof sourceCanvasOrUrl === 'string') {
    if (
      sourceCanvasOrUrl.startsWith('/assets/') ||
      sourceCanvasOrUrl.startsWith('https://') ||
      (sourceCanvasOrUrl.startsWith('data:image/') && sourceCanvasOrUrl.length <= maxChars)
    ) {
      return sourceCanvasOrUrl;
    }
  }

  let srcCanvas: HTMLCanvasElement;
  if (typeof sourceCanvasOrUrl === 'string') {
    const img = await loadImageElement(sourceCanvasOrUrl);
    srcCanvas = document.createElement('canvas');
    srcCanvas.width = img.naturalWidth || 720;
    srcCanvas.height = img.naturalHeight || 1080;
    const sctx = srcCanvas.getContext('2d');
    if (!sctx) return '';
    sctx.drawImage(img, 0, 0);
  } else {
    srcCanvas = sourceCanvasOrUrl;
  }

  const targetWidths = [640, 520, 420, 340];
  const qualities = [0.82, 0.72, 0.62, 0.5];

  for (const targetW of targetWidths) {
    const scale = Math.min(1, targetW / Math.max(1, srcCanvas.width));
    const w = Math.max(160, Math.round(srcCanvas.width * scale));
    const h = Math.max(160, Math.round(srcCanvas.height * scale));
    const temp = document.createElement('canvas');
    temp.width = w;
    temp.height = h;
    const tctx = temp.getContext('2d');
    if (!tctx) continue;
    tctx.drawImage(srcCanvas, 0, 0, w, h);

    for (const q of qualities) {
      const jpgUrl = temp.toDataURL('image/jpeg', q);
      if (jpgUrl.length <= maxChars) {
        return jpgUrl;
      }
    }
  }
  return '';
}

function saveLocalQuotesVault(items: LeaderQuoteRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(items);
    window.localStorage.setItem(VAULT_STORAGE_KEY, serialized);
    mirrorSetStorageItem(VAULT_STORAGE_KEY, serialized);
  } catch {
    try {
      // Keep valid references instead of truncating base64 mid-string!
      const compact = items.map((item) => ({
        ...item,
        originalImageUrl:
          item.originalImageUrl.startsWith('data:') && item.originalImageUrl.length > 90000
            ? ''
            : item.originalImageUrl,
        normalizedImageUrl:
          item.normalizedImageUrl.startsWith('data:') && item.normalizedImageUrl.length > MAX_FIRESTORE_THUMB_CHARS
            ? ''
            : item.normalizedImageUrl,
      }));
      const serialized = JSON.stringify(compact);
      window.localStorage.setItem(VAULT_STORAGE_KEY, serialized);
      mirrorSetStorageItem(VAULT_STORAGE_KEY, serialized);
    } catch {
      // ignore if browser storage is completely exhausted
    }
  }
  notifyQuotesUpdated();
}

function buildFirestoreQuotePayload(record: LeaderQuoteRecord) {
  const safeThumb =
    record.normalizedImageUrl.startsWith('/assets/') ||
    record.normalizedImageUrl.startsWith('https://') ||
    (record.normalizedImageUrl.startsWith('data:image/') &&
      record.normalizedImageUrl.length <= 160000)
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

  // Ensure Firestore thumbnailUrl is guaranteed compact <= 148KB if storage upload didn't give an https URL
  if (
    nextRecord.normalizedImageUrl.startsWith('data:image/') &&
    nextRecord.normalizedImageUrl.length > MAX_FIRESTORE_THUMB_CHARS
  ) {
    const compactThumb = await makeFirestoreSafeThumbnail(nextRecord.normalizedImageUrl);
    if (compactThumb) {
      nextRecord = { ...nextRecord, normalizedImageUrl: compactThumb };
    }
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

  // Archive full-resolution assets into IndexedDB media store before compacting vault copy
  if (record.originalImageUrl.startsWith('data:image/')) {
    await saveOfflineMediaUrl(`orig:${record.id}`, record.originalImageUrl);
  }
  if (record.normalizedImageUrl.startsWith('data:image/')) {
    await saveOfflineMediaUrl(`norm:${record.id}`, record.normalizedImageUrl);
  }

  const compactThumb =
    record.normalizedImageUrl.startsWith('data:image/') &&
    record.normalizedImageUrl.length > MAX_FIRESTORE_THUMB_CHARS
      ? (await makeFirestoreSafeThumbnail(record.normalizedImageUrl)) || record.normalizedImageUrl
      : record.normalizedImageUrl;

  const compactOriginal =
    record.originalImageUrl.startsWith('data:image/') && record.originalImageUrl.length > 90000
      ? ''
      : record.originalImageUrl;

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
    originalImageUrl: compactOriginal,
    normalizedImageUrl: compactThumb,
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
  await deleteOfflineMediaUrl(`orig:${quoteId}`);
  await deleteOfflineMediaUrl(`norm:${quoteId}`);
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
  const archivedOriginal =
    (await loadOfflineMediaUrl(`orig:${quoteId}`)) || target.originalImageUrl;

  if (target.sourceType === 'photo' && archivedOriginal) {
    try {
      const norm = await normalizeQuotePhotoOnCanvas(archivedOriginal, {
        aspectRatio: originalSnap.aspectRatio,
        brightness: 1,
        contrast: 1,
        saturation: 1,
        warmGoldTint: 0,
      });
      restoredNormalizedUrl = norm.dataUrl;
      restoredBlob = norm.blob;
    } catch {
      restoredNormalizedUrl = archivedOriginal;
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
      originalImageUrl: archivedOriginal || target.originalImageUrl,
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

// ---------- Canvas Helpers & Non-Destructive Mode A (Photo Enhancer) ----------
function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for canvas preview.'));
    img.src = src;
  });
}

/**
 * Lightweight 3x3 unsharp clarity pass (mild intensity so edges and typography
 * appear crisp without harsh haloing). Operates purely on canvas pixels.
 */
function applySubtleEdgeClarity(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  amount = 0.24
): void {
  if (w < 4 || h < 4 || amount <= 0) return;
  try {
    const src = ctx.getImageData(x, y, w, h);
    const out = ctx.createImageData(w, h);
    const d = src.data;
    const o = out.data;
    const stride = w * 4;

    for (let row = 0; row < h; row++) {
      for (let col = 0; col < w; col++) {
        const i = (row * w + col) * 4;
        if (row === 0 || row === h - 1 || col === 0 || col === w - 1) {
          o[i] = d[i];
          o[i + 1] = d[i + 1];
          o[i + 2] = d[i + 2];
          o[i + 3] = d[i + 3];
          continue;
        }
        for (let ch = 0; ch < 3; ch++) {
          const center = d[i + ch];
          const avg =
            (d[i - stride + ch] + d[i + stride + ch] + d[i - 4 + ch] + d[i + 4 + ch]) * 0.25;
          const sharp = center + (center - avg) * amount;
          o[i + ch] = sharp < 0 ? 0 : sharp > 255 ? 255 : sharp;
        }
        o[i + 3] = d[i + 3];
      }
    }
    ctx.putImageData(out, x, y);
  } catch {
    // Graceful skip if cross-origin canvas taint ever prevents pixel read
  }
}

function drawTexturedDiagonalCornerAccents(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number
): void {
  // Deterministic PRNG so brush bristles look organic and consistent across exports
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  ctx.save();
  ctx.lineCap = 'butt';

  const drawBristleBand = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    spread: number,
    strands: number,
    baseColor: string
  ) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    // Deep gold under-wash
    const wash = ctx.createLinearGradient(x1, y1, x2, y2);
    wash.addColorStop(0, '#F0CA65');
    wash.addColorStop(0.55, '#C89220');
    wash.addColorStop(1, 'rgba(154, 106, 16, 0.25)');
    ctx.strokeStyle = wash;
    ctx.lineWidth = spread * 0.72;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Individual textured bristles & paint gaps
    for (let i = 0; i < strands; i++) {
      const offset = (rand() - 0.5) * spread * 1.15;
      const startTrim = rand() * 0.08;
      const endTrim = rand() * 0.22;
      const sx = x1 + dx * startTrim + nx * offset;
      const sy = y1 + dy * startTrim + ny * offset;
      const ex = x2 - dx * endTrim + nx * (offset + (rand() - 0.5) * spread * 0.14);
      const ey = y2 - dy * endTrim + ny * (offset + (rand() - 0.5) * spread * 0.14);

      ctx.globalAlpha = 0.28 + rand() * 0.65;
      ctx.lineWidth = Math.max(1.2, (0.0018 + rand() * 0.0068) * W);
      ctx.strokeStyle =
        rand() > 0.68
          ? '#F6DC8C'
          : rand() > 0.35
            ? baseColor
            : '#8F6210';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    // Subtle dark dry-brush scratch lines to match authentic painted canvas edge
    for (let j = 0; j < Math.round(strands * 0.32); j++) {
      const offset = (rand() - 0.5) * spread * 0.9;
      ctx.globalAlpha = 0.35 + rand() * 0.45;
      ctx.lineWidth = Math.max(1, (0.001 + rand() * 0.0026) * W);
      ctx.strokeStyle = '#070604';
      ctx.beginPath();
      ctx.moveTo(x1 + nx * offset, y1 + ny * offset);
      ctx.lineTo(x2 - dx * (0.05 + rand() * 0.2) + nx * offset, y2 - dy * (0.05 + rand() * 0.2) + ny * offset);
      ctx.stroke();
    }
  };

  // Top-left diagonal gold brush slash
  drawBristleBand(-W * 0.03, H * 0.095, W * 0.19, -H * 0.02, W * 0.046, 36, '#D9A62E');

  // Bottom-right richer diagonal gold brush slash
  drawBristleBand(W * 0.70, H + H * 0.025, W + W * 0.03, H * 0.835, W * 0.068, 46, '#D9A62E');

  ctx.restore();
}

export interface NormalizedPhotoResult {
  dataUrl: string;
  compactThumbnailUrl: string;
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
  const targetW = options.targetWidth ?? 1080;
  const targetH = Math.round((targetW * spec.height) / spec.width);

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  // Deep obsidian-to-amber lighting in letterbox frame (never washes center image)
  const bg = ctx.createRadialGradient(
    targetW * 0.5,
    targetH * 0.44,
    targetW * 0.08,
    targetW * 0.5,
    targetH * 0.5,
    targetH * 0.78
  );
  bg.addColorStop(0, '#1B1408');
  bg.addColorStop(1, '#060504');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, targetW, targetH);

  // Subtle gold hairline border & diagonal accents ONLY in outer safe margin
  const pad = Math.round(targetW * 0.018);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.34)';
  ctx.lineWidth = Math.max(1.5, targetW * 0.002);
  ctx.strokeRect(pad, pad, targetW - pad * 2, targetH - pad * 2);

  // Zero-crop contain fit so existing crests, wordmarks & signatures inside the uploaded photo remain 100% untouched
  const inset = pad + Math.round(targetW * 0.012);
  const availW = targetW - inset * 2;
  const availH = targetH - inset * 2;
  const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
  const drawW = Math.round(img.naturalWidth * scale);
  const drawH = Math.round(img.naturalHeight * scale);
  const dx = Math.round((targetW - drawW) / 2);
  const dy = Math.round((targetH - drawH) / 2);

  ctx.save();
  ctx.filter = `brightness(${options.brightness.toFixed(2)}) contrast(${options.contrast.toFixed(2)}) saturate(${options.saturation.toFixed(2)})`;
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();

  // Gentle clarity & warmth normalization
  applySubtleEdgeClarity(ctx, dx, dy, drawW, drawH, 0.22);

  if (options.warmGoldTint > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = `rgba(212, 175, 55, ${options.warmGoldTint.toFixed(3)})`;
    ctx.fillRect(dx, dy, drawW, drawH);
    ctx.restore();
  }

  // Subtle corner gold accents strictly in outer letterbox margin when aspect ratios differ
  if (Math.abs(drawW - targetW) > targetW * 0.06 || Math.abs(drawH - targetH) > targetH * 0.06) {
    drawTexturedDiagonalCornerAccents(ctx, targetW, targetH);
  }

  const dataUrl = canvas.toDataURL('image/png');
  const compactThumbnailUrl = await makeFirestoreSafeThumbnail(canvas);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/webp', 0.9)
  );

  return {
    dataUrl,
    compactThumbnailUrl: compactThumbnailUrl || dataUrl,
    blob,
    width: targetW,
    height: targetH,
    sourceWidth: img.naturalWidth,
    sourceHeight: img.naturalHeight,
  };
}

// ---------- Canonical Reference-Matched Text-to-Card Poster Compositor ----------

function drawCurvedBrushUnderline(
  ctx: CanvasRenderingContext2D,
  startX: number,
  endX: number,
  y: number,
  thickness: number
): void {
  const width = Math.max(24, endX - startX);
  ctx.save();
  const grad = ctx.createLinearGradient(startX, y, endX, y);
  grad.addColorStop(0, '#D9A732');
  grad.addColorStop(0.5, '#F5D26E');
  grad.addColorStop(1, 'rgba(220, 168, 45, 0.72)');
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(startX, y);
  ctx.quadraticCurveTo(startX + width * 0.45, y - thickness * 0.9, endX, y - thickness * 0.45);
  ctx.quadraticCurveTo(
    startX + width * 0.5,
    y + thickness * 0.95,
    startX,
    y + thickness * 0.55
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSignatureUnderlineSweep(
  ctx: CanvasRenderingContext2D,
  startX: number,
  endX: number,
  y: number
): void {
  const span = Math.max(80, endX - startX);
  ctx.save();
  const grad = ctx.createLinearGradient(startX, y + 6, endX, y - 10);
  grad.addColorStop(0, 'rgba(218, 166, 44, 0.65)');
  grad.addColorStop(0.45, '#ECC152');
  grad.addColorStop(1, 'rgba(212, 160, 42, 0.12)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(startX, y + 6);
  ctx.quadraticCurveTo(startX + span * 0.45, y - 4, endX + span * 0.1, y - 14);
  ctx.stroke();
  ctx.restore();
}

async function compositeReferenceEmblemLockup(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  aspect: QuoteAspectRatio,
  wallpaperMode = false
): Promise<void> {
  const boxX = aspect === '1:1' ? W * 0.022 : W * 0.012;
  const boxY = wallpaperMode
    ? H * 0.21
    : aspect === '9:16'
      ? H * 0.145
      : aspect === '4:5'
        ? H * 0.075
        : H * 0.095;
  const boxW = aspect === '1:1' ? W * 0.425 : W * 0.47;

  // Prefer the high-resolution standalone official GA crest (pure black bg, screen-blended cleanly with zero blur or seam).
  try {
    const crestImg = await loadImageElement(OFFICIAL_CREST_PATH);
    const iw = crestImg.naturalWidth;
    const ih = crestImg.naturalHeight;

    // Crop cleanly above "I WILL POUR OUT MY SPIRIT..." while keeping the full crest, GREAT AWAKENING, and ARISE · REVIVE · IMPACT
    const sx = 0;
    const sy = 0;
    const sw = iw;
    const sh = Math.round(ih * 0.852);

    const drawW = Math.round(boxW);
    const drawH = Math.round((drawW * sh) / sw);

    const off = document.createElement('canvas');
    off.width = drawW;
    off.height = drawH;
    const octx = off.getContext('2d');
    if (!octx) throw new Error('Offscreen canvas unavailable');

    octx.drawImage(crestImg, sx, sy, sw, sh, 0, 0, drawW, drawH);

    // Subtle feather along bottom edge only so tagline settles seamlessly with zero hard line
    octx.globalCompositeOperation = 'destination-in';
    const bottomFade = octx.createLinearGradient(0, drawH * 0.94, 0, drawH);
    bottomFade.addColorStop(0, 'rgba(0,0,0,1)');
    bottomFade.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = bottomFade;
    octx.fillRect(0, drawH * 0.94, drawW, drawH * 0.06);

    ctx.save();
    // Screen blend makes pure black background pixels completely invisible on the warm obsidian-amber lighting
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(off, Math.round(boxX), Math.round(boxY));
    ctx.restore();
    return;
  } catch {
    // Fall back to reference poster emblem crop or crisp vector crest
  }

  try {
    const refImg = await loadImageElement(REFERENCE_POSTER_PATH);
    const iw = refImg.naturalWidth;
    const ih = refImg.naturalHeight;

    const sx = Math.round(iw * 0.005);
    const sy = Math.round(ih * 0.08);
    const sw = Math.round(iw * 0.485);
    const sh = Math.round(ih * 0.46);

    const drawW = Math.round(boxW);
    const drawH = Math.round((drawW * sh) / sw);

    const off = document.createElement('canvas');
    off.width = drawW;
    off.height = drawH;
    const octx = off.getContext('2d');
    if (!octx) throw new Error('Offscreen canvas unavailable');

    octx.drawImage(refImg, sx, sy, sw, sh, 0, 0, drawW, drawH);
    octx.globalCompositeOperation = 'destination-in';
    const rightMask = octx.createLinearGradient(drawW * 0.8, 0, drawW, 0);
    rightMask.addColorStop(0, 'rgba(0,0,0,1)');
    rightMask.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = rightMask;
    octx.fillRect(0, 0, drawW, drawH);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(off, Math.round(boxX), Math.round(boxY));
    ctx.restore();
  } catch {
    // Pure vector fallback if assets cannot be read
    const cx = boxX + boxW * 0.5;
    const cy = boxY + boxW * 0.46;
    const r = boxW * 0.36;
    ctx.save();
    ctx.fillStyle = '#0D0B07';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#EED486';
    ctx.font = `bold ${Math.round(r * 0.65)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GA', cx, cy);
    ctx.fillStyle = '#FAF5E9';
    ctx.font = '600 28px Georgia, serif';
    ctx.fillText('GREAT AWAKENING', cx, cy + r + 36);
    ctx.fillStyle = '#D4AF37';
    ctx.font = '500 14px sans-serif';
    ctx.fillText('ARISE · REVIVE · IMPACT', cx, cy + r + 64);
    ctx.restore();
  }
}

async function compositeSunriseOpenBibleHorizon(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  aspect: QuoteAspectRatio
): Promise<void> {
  const horizonH = Math.round(
    aspect === '9:16' ? H * 0.33 : aspect === '1:1' ? H * 0.30 : aspect === '4:5' ? H * 0.35 : H * 0.375
  );
  const destY = H - horizonH;

  try {
    const refImg = await loadImageElement(REFERENCE_POSTER_PATH);
    const iw = refImg.naturalWidth;
    const ih = refImg.naturalHeight;

    // Lower horizon slice (sunlit mountain horizon + glowing open Bible + warm clouds)
    const sx = 0;
    const sy = Math.round(ih * 0.632);
    const sw = iw;
    const sh = ih - sy;

    const off = document.createElement('canvas');
    off.width = W;
    off.height = horizonH;
    const octx = off.getContext('2d');
    if (!octx) throw new Error('Horizon offscreen unavailable');

    octx.drawImage(refImg, sx, sy, sw, sh, 0, 0, W, horizonH);

    // Paint completely opaque feathered obsidian veil over right-upper pocket (where reference's signature sat)
    // so generated cards NEVER display ghosted signature text, while keeping the open Bible crisp!
    octx.fillStyle = '#070604';
    octx.fillRect(Math.round(W * 0.56), 0, W, Math.round(horizonH * 0.58));

    const sigFeather = octx.createRadialGradient(
      W * 0.72,
      horizonH * 0.30,
      W * 0.08,
      W * 0.72,
      horizonH * 0.30,
      W * 0.36
    );
    sigFeather.addColorStop(0, 'rgba(7, 6, 4, 1)');
    sigFeather.addColorStop(0.68, 'rgba(7, 6, 4, 0.98)');
    sigFeather.addColorStop(1, 'rgba(7, 6, 4, 0)');
    octx.fillStyle = sigFeather;
    octx.fillRect(W * 0.38, 0, W * 0.62, horizonH * 0.80);

    // Soft top-edge blend gradient so horizon rises naturally from pure obsidian above
    octx.globalCompositeOperation = 'destination-in';
    const topFade = octx.createLinearGradient(0, 0, 0, horizonH);
    topFade.addColorStop(0, 'rgba(0,0,0,0)');
    topFade.addColorStop(0.28, 'rgba(0,0,0,1)');
    topFade.addColorStop(1, 'rgba(0,0,0,1)');
    octx.fillStyle = topFade;
    octx.fillRect(0, 0, W, horizonH);

    ctx.drawImage(off, 0, destY);
  } catch {
    const sunGlow = ctx.createRadialGradient(W * 0.16, H * 0.79, 10, W * 0.16, H * 0.79, W * 0.58);
    sunGlow.addColorStop(0, 'rgba(255, 212, 110, 0.50)');
    sunGlow.addColorStop(0.5, 'rgba(198, 138, 34, 0.22)');
    sunGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, destY, W, horizonH);
  }

  // Add subtle golden volumetric sun bloom above open Bible spine to match reference radiance
  const spineGlow = ctx.createRadialGradient(W * 0.17, destY + horizonH * 0.44, 6, W * 0.17, destY + horizonH * 0.44, W * 0.28);
  spineGlow.addColorStop(0, 'rgba(255, 224, 128, 0.32)');
  spineGlow.addColorStop(0.5, 'rgba(214, 152, 36, 0.10)');
  spineGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = spineGlow;
  ctx.fillRect(0, destY, W * 0.65, horizonH);
  ctx.restore();
}

export async function renderTextQuoteCardOnCanvas(options: {
  quoteText: string;
  highlightWords: string;
  author: string;
  reference: string;
  aspectRatio: QuoteAspectRatio;
  wallpaperMode?: boolean;
}): Promise<{
  dataUrl: string;
  compactThumbnailUrl: string;
  blob: Blob | null;
  width: number;
  height: number;
  detectedHighlights: string[];
}> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 1200)),
      ]);
    } catch {
      // Proceed immediately with installed/fallback fonts when offline
    }
  }

  const spec = ASPECT_RATIO_DIMENSIONS[options.aspectRatio];
  const W = spec.width;
  const H = spec.height;
  const wallpaperMode = Boolean(options.wallpaperMode);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  // 1. Canonical Obsidian & Warm Amber Volumetric Lighting Backdrop
  const baseGrad = ctx.createLinearGradient(0, 0, W, H);
  baseGrad.addColorStop(0, '#070604');
  baseGrad.addColorStop(0.48, '#080705');
  baseGrad.addColorStop(1, '#140E05');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Top-left warm amber cloud glow behind dove/cross above crest
  const topCloudGlow = ctx.createRadialGradient(W * 0.24, H * (wallpaperMode ? 0.14 : 0.05), 10, W * 0.24, H * (wallpaperMode ? 0.16 : 0.08), W * 0.44);
  topCloudGlow.addColorStop(0, 'rgba(222, 168, 56, 0.30)');
  topCloudGlow.addColorStop(0.52, 'rgba(165, 114, 28, 0.12)');
  topCloudGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topCloudGlow;
  ctx.fillRect(0, 0, W, H * 0.48);

  // Subtle right-hand warm amber ambient glow behind quote zone (matches reference poster warmth)
  const rightAmbient = ctx.createRadialGradient(W * 0.88, H * 0.36, 12, W * 0.84, H * 0.38, W * 0.56);
  rightAmbient.addColorStop(0, 'rgba(208, 148, 40, 0.18)');
  rightAmbient.addColorStop(0.55, 'rgba(145, 98, 22, 0.07)');
  rightAmbient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = rightAmbient;
  ctx.fillRect(W * 0.34, 0, W * 0.66, H);

  // 2. Luminous Sunrise & Open Bible Lower Horizon + Zero-Ghost Signature Mask
  await compositeSunriseOpenBibleHorizon(ctx, W, H, options.aspectRatio);

  // 3. Left Emblem Zone (high-res standalone GA crest + GREAT AWAKENING / ARISE · REVIVE · IMPACT)
  await compositeReferenceEmblemLockup(ctx, W, H, options.aspectRatio, wallpaperMode);

  // 4. Textured Multi-Bristle Diagonal Gold Corner Brush Accents (Top-Left + Bottom-Right)
  drawTexturedDiagonalCornerAccents(ctx, W, H);

  // 5. Right Editorial Serif Typography Column + Auto Gold Highlights + Underlined Focal Word + Cursive Signature
  const rightZoneX = options.aspectRatio === '1:1' ? W * 0.475 : W * 0.52;
  const maxTextW = options.aspectRatio === '1:1' ? W * 0.47 : W * 0.425;

  const cleanQuote = options.quoteText.trim().replace(/^["“]+/, '').replace(/["”]+$/, '');
  const quoteWords = `${cleanQuote}”`.split(/\s+/).filter(Boolean);

  // Auto-size serif font so short, medium, and long quotes balance boldly like the reference poster
  const targetMaxLines = options.aspectRatio === '1:1' ? 8 : options.aspectRatio === '4:5' ? 9 : 11;
  let fontSize = options.aspectRatio === '1:1' ? 50 : options.aspectRatio === '4:5' ? 58 : 66;
  if (cleanQuote.length > 165) fontSize -= 12;
  else if (cleanQuote.length > 115) fontSize -= 6;

  const serifFamily = '"Playfair Display", Georgia, "Times New Roman", serif';
  const computeLines = (size: number) => {
    ctx.font = `700 ${size}px ${serifFamily}`;
    const result: string[][] = [];
    let currentLine: string[] = [];
    for (const word of quoteWords) {
      const test = [...currentLine, word].join(' ');
      if (ctx.measureText(test).width > maxTextW && currentLine.length > 0) {
        result.push(currentLine);
        currentLine = [word];
      } else {
        currentLine.push(word);
      }
    }
    if (currentLine.length > 0) result.push(currentLine);
    return result;
  };

  let lines = computeLines(fontSize);
  while (lines.length > targetMaxLines && fontSize > 34) {
    fontSize -= 3;
    lines = computeLines(fontSize);
  }

  const lineHeight = Math.round(fontSize * 1.15);
  const blockTextHeight = lines.length * lineHeight;
  const signatureBlockH = options.reference.trim() ? 200 : 158;
  const totalBlockH = blockTextHeight + signatureBlockH;

  // Vertical balance inside right column above bottom-right brush band (extra top headroom in wallpaper mode)
  const availableTop = wallpaperMode ? H * 0.24 : options.aspectRatio === '9:16' ? H * 0.16 : H * 0.12;
  const availableBottom = H * (options.aspectRatio === '1:1' ? 0.85 : 0.835);
  const startY = Math.max(
    availableTop + fontSize,
    Math.round((availableTop + availableBottom - totalBlockH) / 2) + fontSize
  );

  // Opening Gold Quote Mark (“) tucked top-left of line 1
  ctx.save();
  ctx.fillStyle = '#E5B842';
  ctx.font = `700 ${Math.round(fontSize * 1.65)}px ${serifFamily}`;
  ctx.textAlign = 'left';
  ctx.fillText('“', rightZoneX - Math.round(fontSize * 0.86), startY - Math.round(fontSize * 0.08));
  ctx.restore();

  const emphasis = extractQuoteEmphasisPlan(cleanQuote, options.highlightWords);

  // Locate the LAST index of underlineToken so underline only decorates its focal appearance
  let underlineOccurrenceTarget: { lineIdx: number; wordIdx: number } | null = null;
  if (emphasis.underlineToken) {
    lines.forEach((lw, li) => {
      lw.forEach((w, wi) => {
        if (cleanWordToken(w) === emphasis.underlineToken) {
          underlineOccurrenceTarget = { lineIdx: li, wordIdx: wi };
        }
      });
    });
  }

  let y = startY;
  lines.forEach((lineWords, lineIdx) => {
    let cursorX = rightZoneX;
    ctx.textAlign = 'left';

    lineWords.forEach((w, wordIdx) => {
      const clean = cleanWordToken(w);
      const isGold = emphasis.highlightSet.has(clean);
      const fontSpec = `${isGold ? 'italic ' : ''}700 ${fontSize}px ${serifFamily}`;
      ctx.font = fontSpec;
      ctx.fillStyle = isGold ? '#E8BA44' : '#FAF6EE';

      if (isGold) {
        ctx.save();
        ctx.shadowColor = 'rgba(212, 175, 55, 0.25)';
        ctx.shadowBlur = 10;
        ctx.fillText(w, cursorX, y);
        ctx.restore();
      } else {
        ctx.fillText(w, cursorX, y);
      }

      const wordOnlyW = ctx.measureText(w).width;
      const wordSpaceW = ctx.measureText(`${w} `).width;

      if (
        underlineOccurrenceTarget &&
        underlineOccurrenceTarget.lineIdx === lineIdx &&
        underlineOccurrenceTarget.wordIdx === wordIdx
      ) {
        drawCurvedBrushUnderline(
          ctx,
          cursorX - 2,
          cursorX + wordOnlyW + 4,
          y + Math.round(fontSize * 0.22),
          Math.max(4, Math.round(fontSize * 0.085))
        );
      }

      cursorX += wordSpaceW;
    });

    y += lineHeight;
  });

  // Short crisp horizontal gold divider bar
  const ruleY = y + Math.round(fontSize * 0.45);
  ctx.save();
  ctx.strokeStyle = '#E5B842';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(rightZoneX + 4, ruleY);
  ctx.lineTo(rightZoneX + 94, ruleY);
  ctx.stroke();
  ctx.restore();

  // Cursive Gold Signature ("Joel Mugalya") + subtle curved upward brush sweep
  const authorText = options.author.trim() || 'Joel Mugalya';
  const sigFontSize = options.aspectRatio === '1:1' ? 58 : 72;
  const sigY = ruleY + Math.round(sigFontSize * 1.18);

  ctx.save();
  ctx.fillStyle = '#E8BA44';
  ctx.shadowColor = 'rgba(212, 175, 55, 0.25)';
  ctx.shadowBlur = 12;
  ctx.font = `400 ${sigFontSize}px "Great Vibes", "Brush Script MT", "Segoe Script", "Snell Roundhand", "Apple Chancery", Georgia, serif`;
  ctx.textAlign = 'left';
  ctx.fillText(authorText, rightZoneX + 2, sigY);
  const sigWidth = ctx.measureText(authorText).width;
  ctx.restore();

  drawSignatureUnderlineSweep(
    ctx,
    rightZoneX + 8,
    rightZoneX + Math.min(sigWidth + 18, maxTextW * 0.96),
    sigY + 12
  );

  if (options.reference.trim()) {
    ctx.save();
    ctx.fillStyle = '#C6BBA6';
    ctx.font = '500 22px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(options.reference.trim(), rightZoneX + 4, sigY + 52);
    ctx.restore();
  }

  const dataUrl = canvas.toDataURL('image/png');
  const compactThumbnailUrl = await makeFirestoreSafeThumbnail(canvas);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/webp', 0.92)
  );

  return {
    dataUrl,
    compactThumbnailUrl: compactThumbnailUrl || dataUrl,
    blob,
    width: W,
    height: H,
    detectedHighlights: emphasis.detectedKeywords,
  };
}

export type QuoteExportPreset = 'poster' | 'feed' | 'story' | 'wallpaper';

export async function exportQuoteCardPreset(
  record: LeaderQuoteRecord,
  preset: QuoteExportPreset
): Promise<{ dataUrl: string; filename: string; label: string }> {
  const aspectMap: Record<QuoteExportPreset, { ratio: QuoteAspectRatio; label: string }> = {
    poster: { ratio: '2:3', label: 'Poster 2:3 (1080×1620)' },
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
      wallpaperMode: preset === 'wallpaper',
    });
    return { dataUrl: rendered.dataUrl, filename, label: cfg.label };
  }

  const archivedOriginal =
    (await loadOfflineMediaUrl(`orig:${record.id}`)) ||
    record.originalImageUrl ||
    (await loadOfflineMediaUrl(`norm:${record.id}`)) ||
    record.normalizedImageUrl;

  const normalized = await normalizeQuotePhotoOnCanvas(archivedOriginal, {
    aspectRatio: cfg.ratio,
    brightness: 1.03,
    contrast: 1.05,
    saturation: 1.04,
    warmGoldTint: 0.04,
    targetWidth: 1080,
  });
  return { dataUrl: normalized.dataUrl, filename, label: cfg.label };
}
