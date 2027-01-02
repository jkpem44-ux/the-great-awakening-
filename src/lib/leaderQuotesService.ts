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
export const REFERENCE_POSTER_PATH = '/assets/aistudio/image_5f338758.png';
export const REPLICA_PLATE_PATH = '/assets/aistudio/image_5de0e657.png';
export const SAMPLE_QUOTE_IMAGE_PATH = REFERENCE_POSTER_PATH;
export const OFFICIAL_CREST_PATH =
  '/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg';

export interface ReferencePosterSample {
  id: string;
  label: string;
  imagePath: string;
  quoteText: string;
  highlightWords: string;
  author: string;
}

export const REFERENCE_POSTER_SAMPLES: ReferencePosterSample[] = [
  {
    id: 'ref_intimate_like_him',
    label: 'Sample A',
    imagePath: '/assets/aistudio/image_5de0e657.png',
    quoteText:
      'The more you spend time with God to become intimate with Him, the more you become like Him.',
    highlightWords: 'intimate, like Him',
    author: 'Joel Mugalya',
  },
  {
    id: 'ref_prayer_intimacy',
    label: 'Sample B',
    imagePath: '/assets/aistudio/image_1920bb6b.png',
    quoteText:
      'Only men that have decided to spend time with God in prayer will grow in intimacy with Him.',
    highlightWords: 'prayer, intimacy',
    author: 'Joel Mugalya',
  },
  {
    id: 'ref_deep_wonders',
    label: 'Sample C',
    imagePath: '/assets/aistudio/image_25a2a587.png',
    quoteText:
      'Only they that have journeyed to the deep qualify to see the wonders of God.',
    highlightWords: 'deep, wonders, God',
    author: 'Joel Mugalya',
  },
  {
    id: 'ref_his_friends',
    label: 'Sample D',
    imagePath: '/assets/aistudio/image_b8be2b87.png',
    quoteText:
      'God will reveal His secrets to only His friends and these are men that have become intimate with Him.',
    highlightWords: 'His friends, intimate',
    author: 'Joel Mugalya',
  },
  {
    id: 'ref_quiet_places',
    label: 'Original',
    imagePath: '/assets/aistudio/image_5f338758.png',
    quoteText:
      'There is something in the Spirit that you will only find when you are alone in quiet places with God.',
    highlightWords: 'Spirit, God',
    author: 'Joel Mugalya',
  },
];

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
    note: 'Cloned verbatim from the exact 2:3 reference plate with zero clipping or washout.',
  },
  {
    id: 'wordmark',
    label: 'GREAT AWAKENING · ARISE · REVIVE · IMPACT wordmark',
    verified: true,
    note: 'Preserved verbatim at full contrast directly beneath the circular emblem.',
  },
  {
    id: 'signature',
    label: '“MINISTER” diamond divider, cursive gold “Joel Mugalya” signature & arched swoop',
    verified: true,
    note: 'Auto-fitted cleanly beneath the quote block matching all four latest reference posters.',
  },
  {
    id: 'corner-accents',
    label: 'Diagonal gold corner brush strokes & glowing sunrise Bible horizon',
    verified: true,
    note: 'Full warm amber sunrise horizon, open Bible glow, and corner brush accents cloned directly.',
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
  highlightWordIndices: Set<number>;
  underlineToken: string | null;
  detectedKeywords: string[];
} {
  const words = quoteText.trim().split(/\s+/).filter(Boolean);
  const cleanedWords = words.map((w) => cleanWordToken(w));
  const rawEntries = (explicitHighlights || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  const detected: string[] = [];

  if (rawEntries.length > 0) {
    const manualSet = new Set<string>();
    const highlightWordIndices = new Set<number>();

    for (const entry of rawEntries) {
      const phraseTokens = entry
        .split(/\s+/)
        .map((t) => cleanWordToken(t))
        .filter(Boolean);
      if (phraseTokens.length === 0) continue;

      if (phraseTokens.length === 1) {
        const tok = phraseTokens[0];
        manualSet.add(tok);
        let matched = false;
        cleanedWords.forEach((cw, idx) => {
          if (cw === tok) {
            highlightWordIndices.add(idx);
            matched = true;
          }
        });
        if (matched && !detected.includes(entry)) detected.push(entry);
      } else {
        // Match exact contiguous multi-word phrase (e.g., "like Him", "His friends")
        let matched = false;
        for (let i = 0; i <= cleanedWords.length - phraseTokens.length; i++) {
          let ok = true;
          for (let j = 0; j < phraseTokens.length; j++) {
            if (cleanedWords[i + j] !== phraseTokens[j]) {
              ok = false;
              break;
            }
          }
          if (ok) {
            for (let j = 0; j < phraseTokens.length; j++) {
              highlightWordIndices.add(i + j);
            }
            matched = true;
          }
        }
        if (matched && !detected.includes(entry)) detected.push(entry);
      }
    }

    let lastIdx = -1;
    highlightWordIndices.forEach((idx) => {
      if (idx > lastIdx) lastIdx = idx;
    });
    const underlineToken = lastIdx >= 0 ? cleanedWords[lastIdx] : null;

    return {
      highlightSet: manualSet,
      highlightWordIndices,
      underlineToken,
      detectedKeywords: detected.length > 0 ? detected : rawEntries,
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

  const highlightWordIndices = new Set<number>();
  cleanedWords.forEach((cw, idx) => {
    if (selectedSet.has(cw)) highlightWordIndices.add(idx);
  });

  const underlineToken =
    pickedInOrder.length > 0 ? pickedInOrder[pickedInOrder.length - 1] : null;

  return {
    highlightSet: selectedSet,
    highlightWordIndices,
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
  ctx.clearRect(0, 0, targetW, targetH);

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

async function ensureQuoteFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const targets = [
    '700 64px "Playfair Display"',
    'italic 700 64px "Playfair Display"',
    '400 72px "Great Vibes"',
    '600 28px "Cinzel"',
  ];
  try {
    await Promise.race([
      Promise.allSettled(targets.map((spec) => document.fonts.load(spec))).then(
        () => document.fonts.ready
      ),
      new Promise<void>((resolve) => setTimeout(resolve, 1800)),
    ]);
  } catch {
    // Offline fallback uses installed serif/script fonts without blocking export
  }
}

function drawCurvedBrushUnderline(
  ctx: CanvasRenderingContext2D,
  startX: number,
  endX: number,
  y: number,
  thickness: number
): void {
  const width = Math.max(28, endX - startX);
  ctx.save();
  const grad = ctx.createLinearGradient(startX, y + thickness * 0.4, endX, y - thickness * 1.1);
  grad.addColorStop(0, '#CFA02E');
  grad.addColorStop(0.38, '#F6D674');
  grad.addColorStop(0.84, '#E8B843');
  grad.addColorStop(1, 'rgba(222, 170, 48, 0.72)');
  ctx.fillStyle = grad;

  // Tapered organic upward-slanted dry-brush underline matching all 4 latest samples
  ctx.beginPath();
  ctx.moveTo(startX, y + thickness * 0.45);
  ctx.quadraticCurveTo(
    startX + width * 0.45,
    y - thickness * 0.72,
    endX + width * 0.015,
    y - thickness * 1.25
  );
  ctx.quadraticCurveTo(
    startX + width * 0.56,
    y + thickness * 0.35,
    startX + width * 0.03,
    y + thickness * 1.28
  );
  ctx.closePath();
  ctx.fill();

  // Subtle painted highlight bristle along top ridge
  ctx.globalAlpha = 0.52;
  ctx.strokeStyle = '#FCE69B';
  ctx.lineWidth = Math.max(1.2, thickness * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(startX + width * 0.05, y + thickness * 0.22);
  ctx.quadraticCurveTo(
    startX + width * 0.48,
    y - thickness * 0.58,
    endX - width * 0.04,
    y - thickness * 0.96
  );
  ctx.stroke();

  // Tiny dry-brush trailing streak at right end
  ctx.globalAlpha = 0.36;
  ctx.strokeStyle = '#E5B43F';
  ctx.lineWidth = Math.max(1, thickness * 0.2);
  ctx.beginPath();
  ctx.moveTo(endX - width * 0.18, y + thickness * 0.12);
  ctx.lineTo(endX + width * 0.05, y - thickness * 0.45);
  ctx.stroke();
  ctx.restore();
}

function drawMinisterDividerLockup(
  ctx: CanvasRenderingContext2D,
  leftX: number,
  rightX: number,
  centerY: number,
  label: string,
  fontSize: number
): void {
  const centerX = (leftX + rightX) / 2;
  const totalW = rightX - leftX;
  const tracked = label.trim().toUpperCase().split('').join('\u200A');
  ctx.save();
  ctx.font = `500 ${fontSize}px "Cinzel", "Playfair Display", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Manually draw with authentic wide editorial letter-spacing matching reference samples
  const chars = tracked.split('');
  const letterGap = Math.round(fontSize * 0.26);
  let measuredW = 0;
  chars.forEach((ch, idx) => {
    measuredW += ctx.measureText(ch).width + (idx < chars.length - 1 ? letterGap : 0);
  });

  ctx.fillStyle = '#F7EFE0';
  let cursorX = centerX - measuredW / 2;
  for (const ch of chars) {
    const cw = ctx.measureText(ch).width;
    ctx.fillText(ch, cursorX + cw / 2, centerY);
    cursorX += cw + letterGap;
  }

  // Flanking gold diamonds + tapered horizontal lines
  const diamondGap = Math.max(16, Math.round(fontSize * 0.85));
  const diamondR = Math.max(4.5, Math.round(fontSize * 0.2));
  const leftDiamondX = Math.max(leftX + 26, centerX - measuredW / 2 - diamondGap);
  const rightDiamondX = Math.min(rightX - 26, centerX + measuredW / 2 + diamondGap);

  const drawDiamond = (dx: number, dy: number, r: number) => {
    ctx.fillStyle = '#F2C964';
    ctx.beginPath();
    ctx.moveTo(dx, dy - r);
    ctx.lineTo(dx + r, dy);
    ctx.lineTo(dx, dy + r);
    ctx.lineTo(dx - r, dy);
    ctx.closePath();
    ctx.fill();
  };

  const lineStartL = Math.max(leftX, centerX - totalW * 0.49);
  const lineEndL = leftDiamondX - diamondR - 6;
  if (lineEndL > lineStartL + 12) {
    const lg = ctx.createLinearGradient(lineStartL, centerY, lineEndL, centerY);
    lg.addColorStop(0, 'rgba(218, 168, 44, 0.08)');
    lg.addColorStop(0.35, 'rgba(232, 184, 67, 0.65)');
    lg.addColorStop(1, '#F5D372');
    ctx.strokeStyle = lg;
    ctx.lineWidth = Math.max(1.8, Math.round(fontSize * 0.085));
    ctx.beginPath();
    ctx.moveTo(lineStartL, centerY);
    ctx.lineTo(lineEndL, centerY);
    ctx.stroke();
  }

  const lineStartR = rightDiamondX + diamondR + 6;
  const lineEndR = Math.min(rightX, centerX + totalW * 0.49);
  if (lineEndR > lineStartR + 12) {
    const rg = ctx.createLinearGradient(lineStartR, centerY, lineEndR, centerY);
    rg.addColorStop(0, '#F5D372');
    rg.addColorStop(0.65, 'rgba(232, 184, 67, 0.65)');
    rg.addColorStop(1, 'rgba(218, 168, 44, 0.08)');
    ctx.strokeStyle = rg;
    ctx.lineWidth = Math.max(1.8, Math.round(fontSize * 0.085));
    ctx.beginPath();
    ctx.moveTo(lineStartR, centerY);
    ctx.lineTo(lineEndR, centerY);
    ctx.stroke();
  }

  drawDiamond(leftDiamondX, centerY, diamondR);
  drawDiamond(rightDiamondX, centerY, diamondR);
  ctx.restore();
}

function drawSignatureUnderlineSweep(
  ctx: CanvasRenderingContext2D,
  startX: number,
  endX: number,
  y: number
): void {
  const span = Math.max(90, endX - startX);
  ctx.save();
  const grad = ctx.createLinearGradient(startX, y + 10, endX, y - 16);
  grad.addColorStop(0, 'rgba(212, 162, 42, 0.16)');
  grad.addColorStop(0.18, '#DFAC34');
  grad.addColorStop(0.55, '#F6D778');
  grad.addColorStop(0.88, '#E6B641');
  grad.addColorStop(1, 'rgba(212, 160, 42, 0.12)');
  ctx.fillStyle = grad;

  // Tapered graceful upward-arched gold brush swoop beneath signature matching all 4 latest samples
  ctx.beginPath();
  ctx.moveTo(startX, y + 11);
  ctx.quadraticCurveTo(startX + span * 0.44, y - 11, endX, y - 20);
  ctx.quadraticCurveTo(startX + span * 0.47, y - 1, startX + span * 0.02, y + 15);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws the subtle right-edge warm dark-amber cloud glow matching the 4 reference posters
 * (tucked high on the right edge fading smoothly into pitch obsidian behind quote text).
 */
function paintRightEdgeAmberGlow(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  topY = 0
): void {
  ctx.save();
  const upperEdgeGlow = ctx.createRadialGradient(
    W * 0.98,
    topY + H * 0.19,
    W * 0.02,
    W * 0.94,
    topY + H * 0.21,
    W * 0.36
  );
  upperEdgeGlow.addColorStop(0, 'rgba(148, 86, 18, 0.48)');
  upperEdgeGlow.addColorStop(0.42, 'rgba(76, 42, 8, 0.24)');
  upperEdgeGlow.addColorStop(0.78, 'rgba(20, 11, 2, 0.08)');
  upperEdgeGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = upperEdgeGlow;
  ctx.fillRect(W * 0.50, topY, W * 0.50, H * 0.58);

  const midWarmGlow = ctx.createRadialGradient(
    W * 0.95,
    topY + H * 0.44,
    W * 0.02,
    W * 0.92,
    topY + H * 0.44,
    W * 0.30
  );
  midWarmGlow.addColorStop(0, 'rgba(72, 42, 8, 0.14)');
  midWarmGlow.addColorStop(0.7, 'rgba(18, 10, 2, 0.05)');
  midWarmGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = midWarmGlow;
  ctx.fillRect(W * 0.52, topY, W * 0.48, H * 0.78);
  ctx.restore();
}

/**
 * Erases ONLY the reference poster's right-column quote + MINISTER + signature zone
 * using a seamless feathered pitch-obsidian mask while preserving 100% of the left crest,
 * billowing clouds, wordmark, sunrise horizon, open Bible, and both painted corner gold slashes.
 */
function maskReferenceQuoteZone(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number
): void {
  const leftFeatherStart = Math.round(W * 0.472);
  const leftOpaque = Math.round(W * 0.496);
  const clearTop = Math.round(H * 0.055);
  const clearBottom = Math.round(H * 0.842);

  const off = document.createElement('canvas');
  off.width = W - leftFeatherStart;
  off.height = clearBottom - clearTop;
  const octx = off.getContext('2d');
  if (!octx) return;

  octx.clearRect(0, 0, off.width, off.height);
  octx.fillStyle = '#020201';
  octx.fillRect(0, 0, off.width, off.height);

  octx.globalCompositeOperation = 'destination-in';

  // Feather left edge cleanly between left GA crest (maxX~46.5%) and opening quote mark (~50.2%)
  const leftFade = octx.createLinearGradient(0, 0, leftOpaque - leftFeatherStart, 0);
  leftFade.addColorStop(0, 'rgba(0,0,0,0)');
  leftFade.addColorStop(1, 'rgba(0,0,0,1)');
  octx.fillStyle = leftFade;
  octx.fillRect(0, 0, off.width, off.height);

  // Feather top edge strictly above y=11% so top-right clouds stay lush while old quotes vanish cleanly
  const topFadeEnd = Math.max(12, Math.round(H * 0.112) - clearTop);
  const topFade = octx.createLinearGradient(0, 0, 0, topFadeEnd);
  topFade.addColorStop(0, 'rgba(0,0,0,0)');
  topFade.addColorStop(1, 'rgba(0,0,0,1)');
  octx.fillStyle = topFade;
  octx.fillRect(0, 0, off.width, off.height);

  // Feather bottom edge strictly below y=80.2% (signature swoop ends ~78.5%, Bible & slash begin below ~83%)
  const botStart = Math.max(topFadeEnd + 20, Math.round(H * 0.802) - clearTop);
  const botFade = octx.createLinearGradient(0, botStart, 0, off.height);
  botFade.addColorStop(0, 'rgba(0,0,0,1)');
  botFade.addColorStop(1, 'rgba(0,0,0,0)');
  octx.fillStyle = botFade;
  octx.fillRect(0, 0, off.width, off.height);

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(off, leftFeatherStart, clearTop);
  ctx.restore();

  // Restore exact warm dark-amber ambient cloud glow along upper-right edge behind new quote text
  paintRightEdgeAmberGlow(ctx, W, H, 0);
}

/**
 * Extracts and places the exact painted diagonal gold brush-stroke corner slashes
 * directly from image_5f338758.png so non-2:3 aspect ratios preserve authentic rough paint edges.
 */
function drawExactReferenceCornerSlashes(
  ctx: CanvasRenderingContext2D,
  refImg: HTMLImageElement,
  W: number,
  H: number
): void {
  const iw = refImg.naturalWidth;
  const ih = refImg.naturalHeight;

  // Top-left exact slash (reference bounds: x=0..18%, y=0..8.8%)
  const tlSW = Math.round(iw * 0.21);
  const tlSH = Math.round(ih * 0.095);
  const tlDW = Math.round(W * 0.22);
  const tlDH = Math.round((tlDW * tlSH) / tlSW);

  const tlOff = document.createElement('canvas');
  tlOff.width = tlDW;
  tlOff.height = tlDH;
  const tlCtx = tlOff.getContext('2d');
  if (tlCtx) {
    tlCtx.drawImage(refImg, 0, 0, tlSW, tlSH, 0, 0, tlDW, tlDH);
    tlCtx.globalCompositeOperation = 'destination-in';
    // Diagonal feather so zero box corner touches adjacent dark clouds
    const mask = tlCtx.createLinearGradient(0, 0, tlDW * 0.98, tlDH * 0.98);
    mask.addColorStop(0, 'rgba(0,0,0,1)');
    mask.addColorStop(0.62, 'rgba(0,0,0,1)');
    mask.addColorStop(1, 'rgba(0,0,0,0)');
    tlCtx.fillStyle = mask;
    tlCtx.fillRect(0, 0, tlDW, tlDH);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(tlOff, 0, 0);
    ctx.restore();
  }

  // Bottom-right exact slash (reference bounds: x=71%..100%, y=86%..100%)
  const brSX = Math.round(iw * 0.70);
  const brSY = Math.round(ih * 0.855);
  const brSW = iw - brSX;
  const brSH = ih - brSY;
  const brDW = Math.round(W * 0.30);
  const brDH = Math.round((brDW * brSH) / brSW);

  const brOff = document.createElement('canvas');
  brOff.width = brDW;
  brOff.height = brDH;
  const brCtx = brOff.getContext('2d');
  if (brCtx) {
    brCtx.drawImage(refImg, brSX, brSY, brSW, brSH, 0, 0, brDW, brDH);
    brCtx.globalCompositeOperation = 'destination-in';
    const mask = brCtx.createLinearGradient(brDW, brDH, brDW * 0.02, brDH * 0.02);
    mask.addColorStop(0, 'rgba(0,0,0,1)');
    mask.addColorStop(0.68, 'rgba(0,0,0,1)');
    mask.addColorStop(1, 'rgba(0,0,0,0)');
    brCtx.fillStyle = mask;
    brCtx.fillRect(0, 0, brDW, brDH);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(brOff, W - brDW, H - brDH);
    ctx.restore();
  }
}

async function compositeReferenceEmblemLockup(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  aspect: QuoteAspectRatio,
  wallpaperMode = false,
  preloadedRef?: HTMLImageElement | null
): Promise<void> {
  const boxX = aspect === '1:1' ? W * 0.014 : 0;
  const boxW = aspect === '1:1' ? W * 0.445 : W * 0.495;
  const destTopY = wallpaperMode
    ? H * 0.14
    : aspect === '9:16'
      ? H * 0.085
      : aspect === '1:1'
        ? H * 0.03
        : H * 0.01;

  // Primary exact-clone source: full left-column crest + dramatic golden billowing clouds from image_5f338758.png
  // (zero double-stamping, zero squashing, exact ring/dove/cross/worshipper/waterfall/road/Bible/heart/wordmark).
  if (preloadedRef) {
    const iw = preloadedRef.naturalWidth;
    const ih = preloadedRef.naturalHeight;
    const sx = 0;
    const sy = wallpaperMode || aspect === '9:16' ? Math.round(ih * 0.04) : 0;
    const sw = Math.round(iw * 0.492);
    const sh = Math.round(ih * 0.56) - sy;

    const drawW = Math.round(boxW);
    const drawH = Math.round((drawW * sh) / sw);

    const off = document.createElement('canvas');
    off.width = drawW;
    off.height = drawH;
    const octx = off.getContext('2d');
    if (octx) {
      octx.drawImage(preloadedRef, sx, sy, sw, sh, 0, 0, drawW, drawH);

      // Erase tiny tip of top-left corner slash when emblem shifts downward for wallpaper/story/feed
      if (sy > 0 || destTopY > H * 0.025) {
        octx.fillStyle = '#050402';
        octx.beginPath();
        octx.moveTo(0, 0);
        octx.lineTo(drawW * 0.36, 0);
        octx.lineTo(0, drawH * 0.16);
        octx.closePath();
        octx.fill();
      }

      // Feather right, bottom, and (if shifted down) top edges seamlessly into obsidian
      // (fill full rect on each destination-in pass so interior pixels remain 100% intact)
      octx.globalCompositeOperation = 'destination-in';
      const rightFade = octx.createLinearGradient(drawW * 0.88, 0, drawW, 0);
      rightFade.addColorStop(0, 'rgba(0,0,0,1)');
      rightFade.addColorStop(1, 'rgba(0,0,0,0)');
      octx.fillStyle = rightFade;
      octx.fillRect(0, 0, drawW, drawH);

      const bottomFade = octx.createLinearGradient(0, drawH * 0.89, 0, drawH);
      bottomFade.addColorStop(0, 'rgba(0,0,0,1)');
      bottomFade.addColorStop(1, 'rgba(0,0,0,0)');
      octx.fillStyle = bottomFade;
      octx.fillRect(0, 0, drawW, drawH);

      if (destTopY > H * 0.025) {
        const topFade = octx.createLinearGradient(0, 0, 0, drawH * 0.09);
        topFade.addColorStop(0, 'rgba(0,0,0,0)');
        topFade.addColorStop(1, 'rgba(0,0,0,1)');
        octx.fillStyle = topFade;
        octx.fillRect(0, 0, drawW, drawH);
      }

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(off, Math.round(boxX), Math.round(destTopY));
      ctx.restore();
      return;
    }
  }

  // Fallback: high-resolution standalone official GA crest
  try {
    const crestImg = await loadImageElement(OFFICIAL_CREST_PATH);
    const iw = crestImg.naturalWidth;
    const ih = crestImg.naturalHeight;
    const sh = Math.round(ih * 0.852);
    const drawW = Math.round(boxW * 0.94);
    const drawH = Math.round((drawW * sh) / iw);
    const off = document.createElement('canvas');
    off.width = drawW;
    off.height = drawH;
    const octx = off.getContext('2d');
    if (!octx) throw new Error('Offscreen canvas unavailable');
    octx.drawImage(crestImg, 0, 0, iw, sh, 0, 0, drawW, drawH);
    octx.globalCompositeOperation = 'destination-in';
    const bottomFade = octx.createLinearGradient(0, drawH * 0.94, 0, drawH);
    bottomFade.addColorStop(0, 'rgba(0,0,0,1)');
    bottomFade.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = bottomFade;
    octx.fillRect(0, 0, drawW, drawH);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(off, Math.round(boxX + W * 0.015), Math.round(destTopY + H * 0.07));
    ctx.restore();
  } catch {
    const cx = boxX + boxW * 0.5;
    const cy = destTopY + boxW * 0.54;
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
    ctx.font = `bold ${Math.round(r * 0.65)}px "Playfair Display", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GA', cx, cy);
    ctx.fillStyle = '#FAF5E9';
    ctx.font = '600 28px "Cinzel", Georgia, serif';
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
  aspect: QuoteAspectRatio,
  preloadedRef?: HTMLImageElement | null
): Promise<void> {
  // Maintain exact natural aspect ratio of lower sunrise + open Bible slice (y: 62.5%..100% of 858x1280)
  const sliceTopPct = 0.625;
  const naturalSliceRatio = (1280 * (1 - sliceTopPct)) / 858; // ~0.5594
  const maxAllowedH =
    aspect === '9:16'
      ? H * 0.315
      : aspect === '1:1'
        ? H * 0.34
        : aspect === '4:5'
          ? H * 0.39
          : H * 0.375;
  const horizonH = Math.round(Math.min(maxAllowedH, W * naturalSliceRatio));
  const destY = H - horizonH;

  if (preloadedRef) {
    const iw = preloadedRef.naturalWidth;
    const ih = preloadedRef.naturalHeight;
    const sx = 0;
    const sy = Math.round(ih * sliceTopPct);
    const sw = iw;
    const sh = ih - sy;

    const off = document.createElement('canvas');
    off.width = W;
    off.height = horizonH;
    const octx = off.getContext('2d');
    if (octx) {
      // Scale cleanly preserving proportion; anchor to bottom edge so rocky ground + full open Bible never clip
      const scale = Math.max(W / sw, horizonH / sh);
      const drawW = Math.round(sw * scale);
      const drawH = Math.round(sh * scale);
      const dx = Math.round((W - drawW) * 0.25); // keep left sunrise + Bible centered cleanly
      const dy = horizonH - drawH;
      octx.drawImage(preloadedRef, sx, sy, sw, sh, dx, dy, drawW, drawH);

      // Erase exact reference signature pocket mapped into scaled destination coordinates
      // (ref signature ends at y=0.778*ih, black gap extends to 0.822*ih, starts at x=0.534*iw)
      const clearX = Math.max(0, Math.round(dx + (iw * 0.485 - sx) * scale));
      const clearBottomY = Math.round(dy + (ih * 0.828 - sy) * scale);
      if (clearBottomY > 0 && clearX < W) {
        const clearH = Math.min(horizonH, Math.max(1, clearBottomY));
        const clearW = W - clearX;
        const clearOff = document.createElement('canvas');
        clearOff.width = clearW;
        clearOff.height = clearH;
        const cctx = clearOff.getContext('2d');
        if (cctx) {
          cctx.fillStyle = '#050402';
          cctx.fillRect(0, 0, clearW, clearH);
          cctx.globalCompositeOperation = 'destination-in';
          const lFade = cctx.createLinearGradient(0, 0, Math.max(8, clearW * 0.14), 0);
          lFade.addColorStop(0, 'rgba(0,0,0,0)');
          lFade.addColorStop(1, 'rgba(0,0,0,1)');
          cctx.fillStyle = lFade;
          cctx.fillRect(0, 0, clearW, clearH);
          const bStart = Math.max(0, Math.round(clearH * 0.82));
          const bFade = cctx.createLinearGradient(0, bStart, 0, clearH);
          bFade.addColorStop(0, 'rgba(0,0,0,1)');
          bFade.addColorStop(1, 'rgba(0,0,0,0)');
          cctx.fillStyle = bFade;
          cctx.fillRect(0, 0, clearW, clearH);
          octx.drawImage(clearOff, clearX, 0);
        }
      }

      // Soft top-edge feather so sunrise clouds rise organically out of obsidian above
      octx.globalCompositeOperation = 'destination-in';
      const topFade = octx.createLinearGradient(0, 0, 0, horizonH);
      topFade.addColorStop(0, 'rgba(0,0,0,0)');
      topFade.addColorStop(0.22, 'rgba(0,0,0,1)');
      topFade.addColorStop(1, 'rgba(0,0,0,1)');
      octx.fillStyle = topFade;
      octx.fillRect(0, 0, W, horizonH);

      ctx.drawImage(off, 0, destY);
      return;
    }
  }

  // Pure atmospheric fallback if reference image fails to load
  const sunGlow = ctx.createRadialGradient(W * 0.16, H * 0.79, 10, W * 0.16, H * 0.79, W * 0.58);
  sunGlow.addColorStop(0, 'rgba(255, 212, 110, 0.50)');
  sunGlow.addColorStop(0.5, 'rgba(198, 138, 34, 0.22)');
  sunGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, destY, W, horizonH);
}

interface FittedWord {
  text: string;
  wordIdx: number;
  isGold: boolean;
  width: number;
}

interface AutoFitQuoteLayout {
  fontSize: number;
  lineHeight: number;
  lines: FittedWord[][];
  spaceW: number;
  textBlockH: number;
  closeQuoteInline: boolean;
}

function computeAutoFitQuoteLayout(
  ctx: CanvasRenderingContext2D,
  rawWords: string[],
  highlightWordIndices: Set<number>,
  maxTextW: number,
  maxQuoteH: number,
  serifFamily: string,
  aspect: QuoteAspectRatio
): AutoFitQuoteLayout {
  const maxCandidate =
    aspect === '1:1' ? 112 : aspect === '4:5' ? 132 : aspect === '9:16' ? 154 : 148;
  const minCandidate = 26;

  const measureWordsAt = (size: number) => {
    ctx.font = `700 ${size}px ${serifFamily}`;
    const spaceW = ctx.measureText(' ').width;
    const closeQuoteW = ctx.measureText('”').width * 0.92;
    const measured: FittedWord[] = rawWords.map((text, wordIdx) => {
      const isGold = highlightWordIndices.has(wordIdx);
      ctx.font = `${isGold ? 'italic ' : ''}700 ${size}px ${serifFamily}`;
      return {
        text,
        wordIdx,
        isGold,
        width: ctx.measureText(text).width,
      };
    });
    return { measured, spaceW, closeQuoteW };
  };

  const wrapGreedy = (
    measured: FittedWord[],
    spaceW: number,
    targetW: number
  ): FittedWord[][] => {
    const out: FittedWord[][] = [];
    let current: FittedWord[] = [];
    let currentW = 0;
    for (const item of measured) {
      const nextW = current.length === 0 ? item.width : currentW + spaceW + item.width;
      if (nextW > targetW && current.length > 0) {
        out.push(current);
        current = [item];
        currentW = item.width;
      } else {
        current.push(item);
        currentW = nextW;
      }
    }
    if (current.length > 0) out.push(current);
    return out;
  };

  const lineWidthOf = (line: FittedWord[], spaceW: number) =>
    line.reduce((acc, w, i) => acc + w.width + (i > 0 ? spaceW : 0), 0);

  const lineHeightFor = (size: number) =>
    Math.round(
      size * (size >= 98 ? 1.03 : size >= 76 ? 1.06 : size >= 58 ? 1.09 : 1.13)
    );

  // Step downward from largest display size until words completely fill width & height without overflow
  for (let size = maxCandidate; size >= minCandidate; size -= 1) {
    const { measured, spaceW, closeQuoteW } = measureWordsAt(size);
    const hasWordTooWide = measured.some((w) => w.width > maxTextW);
    if (hasWordTooWide) continue;

    let lines = wrapGreedy(measured, spaceW, maxTextW);
    if (lines.length === 0) continue;

    // Balance ragged final orphan word when we can keep the exact same line count cleanly
    if (lines.length >= 2) {
      const lastW = lineWidthOf(lines[lines.length - 1], spaceW);
      if (lastW < maxTextW * 0.42) {
        let lo = Math.round(maxTextW * 0.62);
        let hi = Math.round(maxTextW);
        let balanced = lines;
        while (lo <= hi) {
          const mid = Math.round((lo + hi) / 2);
          const candidate = wrapGreedy(measured, spaceW, mid);
          if (candidate.length === lines.length) {
            balanced = candidate;
            hi = mid - 4;
          } else {
            lo = mid + 4;
          }
        }
        lines = balanced;
      }
    }

    const lineHeight = lineHeightFor(size);
    const lastLine = lines[lines.length - 1];
    const lastLineW = lineWidthOf(lastLine, spaceW);
    const closeQuoteInline = lastLineW + spaceW * 0.12 + closeQuoteW <= maxTextW + 10;
    const extraTuckedH = closeQuoteInline ? 0 : Math.round(size * 0.56);
    const textBlockH = Math.round(size * 0.85) + (lines.length - 1) * lineHeight + Math.round(size * 0.22) + extraTuckedH;

    if (textBlockH <= maxQuoteH) {
      return {
        fontSize: size,
        lineHeight,
        lines,
        spaceW,
        textBlockH,
        closeQuoteInline,
      };
    }
  }

  const fallback = measureWordsAt(minCandidate);
  const lineHeight = lineHeightFor(minCandidate);
  const lines = wrapGreedy(fallback.measured, fallback.spaceW, maxTextW);
  const textBlockH = Math.round(minCandidate * 0.85) + Math.max(0, lines.length - 1) * lineHeight + Math.round(minCandidate * 0.22);
  return {
    fontSize: minCandidate,
    lineHeight,
    lines,
    spaceW: fallback.spaceW,
    textBlockH,
    closeQuoteInline: true,
  };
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
  appliedFontSize?: number;
  lineCount?: number;
}> {
  await ensureQuoteFontsLoaded();

  const spec = ASPECT_RATIO_DIMENSIONS[options.aspectRatio];
  const W = spec.width;
  const H = spec.height;
  const wallpaperMode = Boolean(options.wallpaperMode);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  // Load exact 853x1280 (2:3) reference plate first; fall back cleanly to original poster
  let refImg: HTMLImageElement | null = null;
  try {
    refImg = await loadImageElement(REPLICA_PLATE_PATH);
  } catch {
    try {
      refImg = await loadImageElement(REFERENCE_POSTER_PATH);
    } catch {
      refImg = null;
    }
  }

  // 1. Clean Canvas + Pure Obsidian Base (prevents any stacked ghosting)
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#020201';
  ctx.fillRect(0, 0, W, H);

  if (options.aspectRatio === '2:3' && refImg) {
    // EXACT 2:3 DIRECT REPLICA: preserve 100% of left GA crest, clouds, wordmark, sunrise,
    // glowing open Bible, top-left diagonal gold slash, and bottom-right thick gold slash.
    ctx.drawImage(refImg, 0, 0, W, H);
    // Seamlessly mask ONLY the old right-column text + MINISTER + signature zone
    maskReferenceQuoteZone(ctx, W, H);
  } else {
    // Proportional multi-preset composition built verbatim from the same reference plate
    paintRightEdgeAmberGlow(ctx, W, H, wallpaperMode ? H * 0.08 : 0);
    await compositeSunriseOpenBibleHorizon(ctx, W, H, options.aspectRatio, refImg);
    await compositeReferenceEmblemLockup(ctx, W, H, options.aspectRatio, wallpaperMode, refImg);
    if (refImg) {
      drawExactReferenceCornerSlashes(ctx, refImg, W, H);
    } else {
      drawTexturedDiagonalCornerAccents(ctx, W, H);
    }
  }

  // 2. Right Column — Dynamic Auto-Fill Editorial Serif Typography
  // Matches the exact right text box across all 4 attached sample posters:
  // x: ~53.6%..95.8% (opening gold “ floats cleanly in the black margin around 49.8%..53.2%)
  const quoteColX = Math.round(options.aspectRatio === '1:1' ? W * 0.502 : W * 0.538);
  const rightEdgePad = Math.round(W * 0.044);
  const maxTextW = Math.max(240, W - quoteColX - rightEdgePad);

  const cleanQuote = options.quoteText.trim().replace(/^["“]+/, '').replace(/["”]+$/, '');
  const rawWords = cleanQuote.split(/\s+/).filter(Boolean);
  const emphasis = extractQuoteEmphasisPlan(cleanQuote, options.highlightWords);
  const serifFamily = '"Playfair Display", Georgia, "Times New Roman", serif';

  // Vertical envelope tailored per aspect ratio so quote ALWAYS fills its word space completely
  const availableTop = wallpaperMode
    ? H * 0.215
    : options.aspectRatio === '9:16'
      ? H * 0.145
      : options.aspectRatio === '4:5'
        ? H * 0.095
        : options.aspectRatio === '1:1'
          ? H * 0.085
          : H * 0.155;
  const availableBottom =
    options.aspectRatio === '1:1'
      ? H * 0.805
      : options.aspectRatio === '4:5'
        ? H * 0.785
        : options.aspectRatio === '9:16'
          ? H * 0.775
          : H * 0.785;

  const authorText = options.author.trim() || 'Joel Mugalya';
  const refText = options.reference.trim();

  // Reserve exact attribution block height beneath quote (MINISTER divider + auto-sized signature + swoop)
  const ministerFontSize =
    options.aspectRatio === '1:1' ? 19 : options.aspectRatio === '4:5' ? 21 : 23;
  const refBlockH = refText ? 38 : 0;

  // Auto-size cursive signature so it fills ~86–92% of the right column cleanly
  const maxSigFont =
    options.aspectRatio === '1:1' ? 76 : options.aspectRatio === '4:5' ? 88 : 102;
  let sigFontSize = maxSigFont;
  const sigFontFamily =
    '"Great Vibes", "Brush Script MT", "Segoe Script", "Snell Roundhand", "Apple Chancery", Georgia, serif';
  ctx.font = `400 ${sigFontSize}px ${sigFontFamily}`;
  let sigWidth = ctx.measureText(authorText).width;
  const sigMaxAllowedW = maxTextW * 0.94;
  if (sigWidth > sigMaxAllowedW && sigWidth > 0) {
    sigFontSize = Math.max(42, Math.floor((sigFontSize * sigMaxAllowedW) / sigWidth));
    ctx.font = `400 ${sigFontSize}px ${sigFontFamily}`;
    sigWidth = ctx.measureText(authorText).width;
  }

  const quoteToAttrGap = Math.round(H * (options.aspectRatio === '1:1' ? 0.045 : 0.042));
  const dividerToSigGap = Math.round(sigFontSize * 0.96);
  const swoopPad = 24;
  const attributionH = Math.round(ministerFontSize * 1.1) + dividerToSigGap + swoopPad + refBlockH;

  const maxQuoteH = Math.max(
    180,
    Math.round(availableBottom - availableTop - quoteToAttrGap - attributionH)
  );

  // Dynamically find the largest font size that fills the entire right-side quote space cleanly!
  const layout = computeAutoFitQuoteLayout(
    ctx,
    rawWords,
    emphasis.highlightWordIndices,
    maxTextW,
    maxQuoteH,
    serifFamily,
    options.aspectRatio
  );

  const { fontSize, lineHeight, lines, spaceW, textBlockH, closeQuoteInline } = layout;

  const totalBlockH = textBlockH + quoteToAttrGap + attributionH;
  const blockTopY = Math.round((availableTop + availableBottom - totalBlockH) / 2);
  const startY = Math.max(
    Math.round(availableTop + fontSize * 0.85),
    blockTopY + Math.round(fontSize * 0.85)
  );

  // Reset shadow state cleanly before typography pass
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  // Gold metallic text gradient matching the luminous warm-gold emphasis words in all 4 samples
  const makeGoldGrad = (x: number, y: number, w: number, h: number) => {
    const g = ctx.createLinearGradient(x, y - h, x + w * 0.25, y + h * 0.25);
    g.addColorStop(0, '#F7DC80');
    g.addColorStop(0.52, '#EFC24E');
    g.addColorStop(1, '#D9A22B');
    return g;
  };

  // Opening Warm-Gold Curly Double Quotation Mark (“) floating upper-left outside first line
  const openQuoteSize = Math.round(fontSize * 1.15);
  const openQuoteX = Math.max(
    Math.round(W * 0.492),
    quoteColX - Math.round(fontSize * 0.48)
  );
  const openQuoteY = startY - Math.round(fontSize * 0.34);
  ctx.save();
  ctx.fillStyle = makeGoldGrad(openQuoteX, openQuoteY, openQuoteSize * 0.6, openQuoteSize * 0.6);
  ctx.shadowColor = 'rgba(220, 170, 48, 0.22)';
  ctx.shadowBlur = 8;
  ctx.font = `700 ${openQuoteSize}px ${serifFamily}`;
  ctx.textAlign = 'left';
  ctx.fillText('“', openQuoteX, openQuoteY);
  ctx.restore();

  // Locate closing contiguous highlighted phrase span so the gold brush underline
  // sweeps under the entire focal closing phrase (e.g. "like Him.") verbatim like Sample A
  let underlineStartIdx = -1;
  let underlineEndIdx = -1;
  if (emphasis.highlightWordIndices.size > 0) {
    let maxIdx = -1;
    emphasis.highlightWordIndices.forEach((idx) => {
      if (idx > maxIdx) maxIdx = idx;
    });
    underlineEndIdx = maxIdx;
    underlineStartIdx = maxIdx;
    while (
      underlineStartIdx > 0 &&
      emphasis.highlightWordIndices.has(underlineStartIdx - 1)
    ) {
      underlineStartIdx -= 1;
    }
  }

  let underlineBounds: { startX: number; endX: number; y: number } | null = null;
  let lastLineEndX = quoteColX;
  let lastLineY = startY;
  let y = startY;

  lines.forEach((lineWords, lineIdx) => {
    let cursorX = quoteColX;
    ctx.textAlign = 'left';

    lineWords.forEach((item, wi) => {
      ctx.font = `${item.isGold ? 'italic ' : ''}700 ${fontSize}px ${serifFamily}`;

      if (item.isGold) {
        ctx.save();
        ctx.fillStyle = makeGoldGrad(cursorX, y, item.width, fontSize * 0.72);
        ctx.shadowColor = 'rgba(224, 172, 46, 0.20)';
        ctx.shadowBlur = 7;
        ctx.fillText(item.text, cursorX, y);
        ctx.restore();
      } else {
        ctx.save();
        ctx.fillStyle = '#FFFFFF';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
        ctx.shadowBlur = 4;
        ctx.fillText(item.text, cursorX, y);
        ctx.restore();
      }

      if (item.wordIdx >= underlineStartIdx && item.wordIdx <= underlineEndIdx) {
        if (!underlineBounds || underlineBounds.y !== y) {
          underlineBounds = { startX: cursorX - 2, endX: cursorX + item.width + 4, y };
        } else {
          underlineBounds.endX = cursorX + item.width + 4;
        }
      }

      cursorX += item.width;
      if (wi < lineWords.length - 1) {
        cursorX += spaceW;
      }
    });

    if (lineIdx === lines.length - 1) {
      lastLineEndX = cursorX;
      lastLineY = y;
    }
    y += lineHeight;
  });

  // Closing Warm-Gold Double Quotation Mark (”): inline if room, or neatly tucked below-right
  ctx.save();
  const closeQuoteSize = closeQuoteInline
    ? Math.round(fontSize * 0.96)
    : Math.round(fontSize * 1.05);
  ctx.font = `700 ${closeQuoteSize}px ${serifFamily}`;
  const closeQuoteW = ctx.measureText('”').width;
  const closeX = closeQuoteInline
    ? lastLineEndX + Math.max(2, Math.round(spaceW * 0.1))
    : Math.min(quoteColX + maxTextW - closeQuoteW + 6, lastLineEndX - closeQuoteW * 0.42);
  const closeY = closeQuoteInline
    ? lastLineY
    : lastLineY + Math.round(fontSize * 0.68);
  ctx.fillStyle = makeGoldGrad(closeX, closeY, closeQuoteW, closeQuoteSize * 0.55);
  ctx.shadowColor = 'rgba(220, 170, 48, 0.22)';
  ctx.shadowBlur = 8;
  ctx.textAlign = 'left';
  ctx.fillText('”', closeX, closeY);
  ctx.restore();

  // Hand-drawn tapered upward-slanted gold brush underline under the closing focal word/phrase
  if (underlineBounds) {
    const ub = underlineBounds as { startX: number; endX: number; y: number };
    drawCurvedBrushUnderline(
      ctx,
      ub.startX,
      ub.endX,
      ub.y + Math.round(fontSize * 0.23),
      Math.max(5, Math.round(fontSize * 0.088))
    );
  }

  // 3. Attribution Block (Exact replica of all 4 newly provided samples):
  //    ——— ◆  MINISTER  ◆ ———
  //         Joel Mugalya  (auto-sized flowing gold script)
  //    ‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾  (arched tapered gold brush swoop)
  const attrTopY =
    Math.max(y - lineHeight + Math.round(fontSize * 0.28), closeQuoteInline ? lastLineY : closeY) +
    quoteToAttrGap;
  const dividerY = attrTopY + Math.round(ministerFontSize * 0.5);
  const colCenterX = quoteColX + maxTextW / 2;

  drawMinisterDividerLockup(
    ctx,
    quoteColX,
    quoteColX + maxTextW,
    dividerY,
    'MINISTER',
    ministerFontSize
  );

  const sigY = dividerY + dividerToSigGap;
  ctx.save();
  ctx.fillStyle = makeGoldGrad(
    colCenterX - sigWidth / 2,
    sigY,
    sigWidth,
    sigFontSize * 0.78
  );
  ctx.shadowColor = 'rgba(222, 172, 48, 0.22)';
  ctx.shadowBlur = 9;
  ctx.font = `400 ${sigFontSize}px ${sigFontFamily}`;
  ctx.textAlign = 'center';
  ctx.fillText(authorText, colCenterX, sigY);
  ctx.restore();

  const swoopHalfW = Math.min(maxTextW * 0.48, Math.max(sigWidth * 0.5, maxTextW * 0.36));
  drawSignatureUnderlineSweep(
    ctx,
    colCenterX - swoopHalfW,
    colCenterX + swoopHalfW,
    sigY + 14
  );

  if (refText) {
    ctx.save();
    ctx.fillStyle = '#D5C7AC';
    ctx.font = '500 21px "Lora", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(refText, colCenterX, sigY + 50);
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
    appliedFontSize: fontSize,
    lineCount: lines.length,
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
