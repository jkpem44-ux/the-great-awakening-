import { getBibleVersion, getStudyCommentary, type BibleVersionConfig } from '../data/bibleVersions';
import {
  buildKjvBookUrl,
  getBookByNum,
  getBookByUsfm,
  getBookMeta,
  KJV_BOOKS,
  type KjvBookMeta,
} from '../data/kjvBooks';
import { matchBibleTopics, type BibleTopicEntry } from '../data/bibleTopics';
import {
  CHAPTER_IDB_STORE,
  downloadKjvBooksPack,
  ESSENTIAL_OFFLINE_CHAPTERS,
  findAnyCachedChapter,
  findAnyCachedCommentaryForChapter,
  getCachedKeysForVersion,
  getExpectedVersionChapters,
  getOfflineLibraryStats,
  idbPutChapterBatch,
  notifyOfflineLibraryUpdated,
  openBibleIdb,
  readIdbCommentary,
  readIdbCrossRefs,
  TOTAL_CANONICAL_CHAPTERS,
  writeIdbCommentary,
  writeIdbCrossRefs,
  type OfflineDownloadProgress,
  type OfflinePackId,
} from './bibleOfflineDb';
import {
  buildOfflineCrossReferences,
  buildOfflineStudyGuide,
  expandOfflineSearchTerms,
  findBundledVerseText,
  searchBundledBibleIndex,
} from './bibleOfflineIndex';

export interface BibleVerseItem {
  verse: number;
  text: string;
}

export interface BibleChapterData {
  versionId: string;
  book: string;
  chapter: number;
  verses: BibleVerseItem[];
  source: string;
}

export interface BibleSearchHit {
  book: string;
  chapter: number;
  verse: number;
  endVerse?: number;
  ref: string;
  text: string;
  translation: string;
  source: 'reference' | 'topic' | 'search';
  topicTitle?: string;
}

export interface BibleSearchResult {
  query: string;
  effectiveQuery: string;
  translation: string;
  directRef: { book: string; chapter: number; verse?: number; endVerse?: number } | null;
  topics: BibleTopicEntry[];
  verses: BibleSearchHit[];
  totalMatches: number;
  page: number;
  hasMore: boolean;
  usedFallbackTranslation?: string;
  searchError?: string;
  sourceMode?: 'online' | 'offline-full' | 'offline-partial';
  precisionPercent?: number;
  modeVersionLabel?: string;
}

export type BibleBookSection =
  | 'Law'
  | 'History'
  | 'Wisdom & Poetry'
  | 'Prophets'
  | 'Gospels & Acts'
  | 'Epistles'
  | 'Revelation';

export type RelatedFilterMode =
  | 'balanced'
  | 'precise'
  | 'OT'
  | 'NT'
  | 'other-books'
  | 'same-book';

export const RELATED_FILTER_OPTIONS: Array<{ id: RelatedFilterMode; label: string }> = [
  { id: 'balanced', label: 'Best Mix' },
  { id: 'precise', label: 'Most Exact' },
  { id: 'OT', label: 'Old T.' },
  { id: 'NT', label: 'New T.' },
  { id: 'other-books', label: 'Other Books' },
  { id: 'same-book', label: 'Same Book' },
];

export type RelatedStrength = 'strong' | 'moderate' | 'broader';

export interface CrossReferenceItem {
  book: string;
  chapter: number;
  verse: number;
  endVerse?: number;
  ref: string;
  score: number;
  testament: 'OT' | 'NT';
  section: BibleBookSection;
  isSameBook: boolean;
  strength: RelatedStrength;
}

export function getBookSection(bookNum: number): BibleBookSection {
  if (bookNum <= 5) return 'Law';
  if (bookNum <= 17) return 'History';
  if (bookNum <= 22) return 'Wisdom & Poetry';
  if (bookNum <= 39) return 'Prophets';
  if (bookNum <= 44) return 'Gospels & Acts';
  if (bookNum <= 65) return 'Epistles';
  return 'Revelation';
}

const CHAPTER_CACHE_PREFIX = 'ga_bible_ch_v2_';
const CHAPTER_CACHE_INDEX_KEY = 'ga_bible_ch_idx_v2';
const MAX_CACHED_CHAPTERS = 60;
const REQUEST_TIMEOUT_MS = 8500;

const chapterMemoryCache = new Map<string, BibleChapterData>();
const crossRefMemoryCache = new Map<string, Map<number, CrossReferenceItem[]>>();

// Clean up any legacy oversized full-book KJV cache entries so devices don't hit QuotaExceededError
function pruneLegacyKjvCacheOnce(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('ga_kjv_book_v1_')) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // ignore storage errors
  }
}

let legacyPruned = false;

function makeChapterCacheKey(versionId: string, usfm: string, chapter: number): string {
  return `${versionId}_${usfm}_${chapter}`;
}

async function readIdbChapter(key: string): Promise<BibleChapterData | null> {
  const db = await openBibleIdb();
  if (!db) return null;
  if (!db.objectStoreNames.contains(CHAPTER_IDB_STORE)) return null;
  return new Promise<BibleChapterData | null>((resolve) => {
    try {
      const tx = db.transaction(CHAPTER_IDB_STORE, 'readonly');
      const req = tx.objectStore(CHAPTER_IDB_STORE).get(key);
      req.onsuccess = () => {
        const val = req.result as BibleChapterData | undefined;
        if (val && Array.isArray(val.verses) && val.verses.length > 0) {
          chapterMemoryCache.set(key, val);
          resolve(val);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function writeIdbChapter(key: string, data: BibleChapterData): void {
  void openBibleIdb().then((db) => {
    if (!db || !db.objectStoreNames.contains(CHAPTER_IDB_STORE)) return;
    try {
      const tx = db.transaction(CHAPTER_IDB_STORE, 'readwrite');
      tx.objectStore(CHAPTER_IDB_STORE).put(data, key);
    } catch {
      // Non-fatal
    }
  });
}

async function loadAllOfflineChapters(): Promise<BibleChapterData[]> {
  const found = new Map<string, BibleChapterData>();
  chapterMemoryCache.forEach((val, key) => found.set(key, val));
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(CHAPTER_CACHE_PREFIX)) continue;
      const raw = window.localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as BibleChapterData;
      if (parsed && Array.isArray(parsed.verses) && parsed.verses.length > 0) {
        found.set(k.slice(CHAPTER_CACHE_PREFIX.length), parsed);
      }
    }
  } catch {
    // ignore
  }
  const db = await openBibleIdb();
  if (db && db.objectStoreNames.contains(CHAPTER_IDB_STORE)) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(CHAPTER_IDB_STORE, 'readonly');
        const store = tx.objectStore(CHAPTER_IDB_STORE);
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) {
            resolve();
            return;
          }
          const val = cursor.value as BibleChapterData | undefined;
          if (val && Array.isArray(val.verses) && val.verses.length > 0) {
            found.set(String(cursor.key), val);
          }
          cursor.continue();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  return Array.from(found.values());
}

function readCachedChapter(key: string): BibleChapterData | null {
  const mem = chapterMemoryCache.get(key);
  if (mem) return mem;
  try {
    const raw = window.localStorage.getItem(`${CHAPTER_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BibleChapterData;
    if (!parsed || !Array.isArray(parsed.verses) || parsed.verses.length === 0) return null;
    chapterMemoryCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedChapter(key: string, data: BibleChapterData): void {
  chapterMemoryCache.set(key, data);
  writeIdbChapter(key, data);
  try {
    if (!legacyPruned) {
      legacyPruned = true;
      pruneLegacyKjvCacheOnce();
    }
    const rawIndex = window.localStorage.getItem(CHAPTER_CACHE_INDEX_KEY);
    const idx: string[] = rawIndex ? (JSON.parse(rawIndex) as string[]) : [];
    const nextIdx = [key, ...idx.filter((k) => k !== key)];

    while (nextIdx.length > MAX_CACHED_CHAPTERS) {
      const evicted = nextIdx.pop();
      if (evicted) window.localStorage.removeItem(`${CHAPTER_CACHE_PREFIX}${evicted}`);
    }

    window.localStorage.setItem(`${CHAPTER_CACHE_PREFIX}${key}`, JSON.stringify(data));
    window.localStorage.setItem(CHAPTER_CACHE_INDEX_KEY, JSON.stringify(nextIdx));
  } catch {
    // If quota is still tight, evict half the cached chapters and retry once silently (IndexedDB keeps the full library)
    try {
      const rawIndex = window.localStorage.getItem(CHAPTER_CACHE_INDEX_KEY);
      const idx: string[] = rawIndex ? (JSON.parse(rawIndex) as string[]) : [];
      const keep = idx.slice(0, 15);
      for (const old of idx.slice(15)) {
        window.localStorage.removeItem(`${CHAPTER_CACHE_PREFIX}${old}`);
      }
      window.localStorage.setItem(CHAPTER_CACHE_INDEX_KEY, JSON.stringify([key, ...keep]));
      window.localStorage.setItem(`${CHAPTER_CACHE_PREFIX}${key}`, JSON.stringify(data));
    } catch {
      // Keep in-memory + IndexedDB cache working without interrupting reading
    }
  }
}

function stripScriptureMarkup(raw: string): string {
  return raw
    .replace(/<S>\d+<\/S>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 && code < 1114111 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 1114111 ? String.fromCodePoint(code) : '';
    })
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

// ---------- Provider 1: HelloAO Free Use Bible API ----------
function extractHelloaoVerseContent(content: unknown[]): string {
  const chunks: string[] = [];
  for (const part of content) {
    if (typeof part === 'string') {
      chunks.push(part);
    } else if (part && typeof part === 'object') {
      const obj = part as Record<string, unknown>;
      if (typeof obj.text === 'string') {
        chunks.push(obj.text);
      } else if (obj.lineBreak) {
        chunks.push(' ');
      }
    }
  }
  return stripScriptureMarkup(chunks.join(' '));
}

async function fetchFromHelloao(
  version: BibleVersionConfig,
  book: KjvBookMeta,
  chapter: number
): Promise<BibleChapterData> {
  if (!version.helloaoId) throw new Error('Version unavailable on HelloAO');
  const url = `https://bible.helloao.org/api/${encodeURIComponent(version.helloaoId)}/${book.usfm}/${chapter}.json`;
  const data = await fetchJsonWithTimeout<{
    chapter?: { content?: Array<{ type?: string; number?: number; content?: unknown[] }> };
  }>(url);

  const rawContent = data?.chapter?.content;
  if (!Array.isArray(rawContent)) throw new Error('Invalid HelloAO response');

  const verses: BibleVerseItem[] = [];
  for (const item of rawContent) {
    if (item && item.type === 'verse' && typeof item.number === 'number' && Array.isArray(item.content)) {
      const text = extractHelloaoVerseContent(item.content);
      if (text) verses.push({ verse: item.number, text });
    }
  }
  if (verses.length === 0) throw new Error('Empty chapter from HelloAO');
  return { versionId: version.id, book: book.name, chapter, verses, source: 'HelloAO' };
}

// ---------- Provider 2: Midvash Bible API (Cloudflare edge) ----------
async function fetchFromMidvash(
  version: BibleVersionConfig,
  book: KjvBookMeta,
  chapter: number
): Promise<BibleChapterData> {
  if (!version.midvashSlug) throw new Error('Version unavailable on Midvash');
  const url = `https://api.midvash.com/v1/${encodeURIComponent(version.midvashSlug)}/${book.slug}/${chapter}`;
  const data = await fetchJsonWithTimeout<{ data?: { verses?: string[] } }>(url);
  const rawVerses = data?.data?.verses;
  if (!Array.isArray(rawVerses) || rawVerses.length === 0) {
    throw new Error('Invalid Midvash response');
  }
  const verses: BibleVerseItem[] = rawVerses
    .map((text, idx) => ({
      verse: idx + 1,
      text: stripScriptureMarkup(String(text ?? '')),
    }))
    .filter((v) => v.text.length > 0);
  if (verses.length === 0) throw new Error('Empty chapter from Midvash');
  return { versionId: version.id, book: book.name, chapter, verses, source: 'Midvash' };
}

// ---------- Provider 3: Bolls.life ----------
async function fetchFromBolls(
  version: BibleVersionConfig,
  book: KjvBookMeta,
  chapter: number
): Promise<BibleChapterData> {
  if (!version.bollsCode) throw new Error('Version unavailable on Bolls');
  const url = `https://bolls.life/get-text/${encodeURIComponent(version.bollsCode)}/${book.num}/${chapter}/`;
  const data = await fetchJsonWithTimeout<Array<{ verse?: number; text?: string }>>(url);
  if (!Array.isArray(data) || data.length === 0) throw new Error('Invalid Bolls response');
  const verses: BibleVerseItem[] = data
    .filter((v) => typeof v.verse === 'number' && typeof v.text === 'string')
    .map((v) => ({
      verse: v.verse as number,
      text: stripScriptureMarkup(v.text as string),
    }))
    .filter((v) => v.text.length > 0);
  if (verses.length === 0) throw new Error('Empty chapter from Bolls');
  return { versionId: version.id, book: book.name, chapter, verses, source: 'Bolls' };
}

// ---------- Provider 4: bible-api.com ----------
async function fetchFromBibleApi(
  version: BibleVersionConfig,
  book: KjvBookMeta,
  chapter: number
): Promise<BibleChapterData> {
  if (!version.bibleApiSlug) throw new Error('Version unavailable on bible-api');
  const ref = encodeURIComponent(`${book.name} ${chapter}`);
  const url = `https://bible-api.com/${ref}?translation=${encodeURIComponent(version.bibleApiSlug)}`;
  const data = await fetchJsonWithTimeout<{ verses?: Array<{ verse?: number; text?: string }> }>(url);
  if (!Array.isArray(data?.verses) || data.verses.length === 0) {
    throw new Error('Invalid bible-api response');
  }
  const verses: BibleVerseItem[] = data.verses
    .filter((v) => typeof v.verse === 'number' && typeof v.text === 'string')
    .map((v) => ({
      verse: v.verse as number,
      text: stripScriptureMarkup(v.text as string),
    }))
    .filter((v) => v.text.length > 0);
  if (verses.length === 0) throw new Error('Empty chapter from bible-api');
  return { versionId: version.id, book: book.name, chapter, verses, source: 'bible-api.com' };
}

// ---------- Provider 5: jsDelivr KJV JSON fallback ----------
async function fetchKjvFromJsdelivr(book: KjvBookMeta, chapter: number): Promise<BibleChapterData> {
  const data = await fetchJsonWithTimeout<{
    chapters?: Array<{ chapter: string; verses: Array<{ verse: string; text: string }> }>;
  }>(buildKjvBookUrl(book.fileKey));
  if (!Array.isArray(data?.chapters)) throw new Error('Invalid jsDelivr KJV response');
  const chObj =
    data.chapters.find((c) => Number.parseInt(c.chapter, 10) === chapter) ?? data.chapters[0];
  if (!chObj || !Array.isArray(chObj.verses)) throw new Error('Chapter not found on jsDelivr');
  const verses: BibleVerseItem[] = chObj.verses.map((v) => ({
    verse: Number.parseInt(v.verse, 10),
    text: stripScriptureMarkup(v.text),
  }));
  return { versionId: 'KJV', book: book.name, chapter, verses, source: 'jsDelivr' };
}

/**
 * Fetches a single chapter using a fast cache + automatic multi-provider fallback chain,
 * dramatically eliminating "Try Again" errors across slow or filtered mobile networks.
 */
export async function fetchBibleChapter(
  versionId: string,
  bookName: string,
  chapter: number
): Promise<BibleChapterData> {
  const version = getBibleVersion(versionId);
  const book = getBookMeta(bookName);
  if (!book) {
    throw new Error(`Unknown Bible book: ${bookName}`);
  }
  const safeChapter = Math.max(1, Math.min(book.chapters, chapter));
  const cacheKey = makeChapterCacheKey(version.id, book.usfm, safeChapter);

  // Gracefully fall back to KJV when viewing a testament outside a partial edition's scope
  if (version.testamentScope === 'OT' && book.testament === 'NT') {
    const kjvData = await fetchBibleChapter('KJV', book.name, safeChapter);
    return {
      ...kjvData,
      source: `KJV (${version.shortName} is Old Testament only)`,
    };
  }
  if (version.testamentScope === 'NT' && book.testament === 'OT') {
    const kjvData = await fetchBibleChapter('KJV', book.name, safeChapter);
    return {
      ...kjvData,
      source: `KJV (${version.shortName} is New Testament only)`,
    };
  }

  const cached = readCachedChapter(cacheKey) || (await readIdbChapter(cacheKey));
  if (cached) return cached;

  // Offline-first guard: avoid slow multi-provider timeout cascade when device is offline
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const anyCached = await findAnyCachedChapter(book.usfm, safeChapter);
    if (anyCached) {
      const label =
        anyCached.versionId === 'KJV'
          ? 'KJV offline library'
          : `${anyCached.versionId} offline cache`;
      return { ...anyCached, source: label };
    }
    throw new Error(
      'This chapter is not saved offline yet. Open Books → Offline Bible Library to save the Bible for offline reading.'
    );
  }

  const providers: Array<() => Promise<BibleChapterData>> = [];
  if (version.helloaoId) providers.push(() => fetchFromHelloao(version, book, safeChapter));
  if (version.midvashSlug) providers.push(() => fetchFromMidvash(version, book, safeChapter));
  if (version.bollsCode) providers.push(() => fetchFromBolls(version, book, safeChapter));
  if (version.bibleApiSlug) providers.push(() => fetchFromBibleApi(version, book, safeChapter));
  if (version.hasLocalKjvFallback) providers.push(() => fetchKjvFromJsdelivr(book, safeChapter));

  let lastError: unknown = null;
  for (const loader of providers) {
    try {
      const result = await loader();
      writeCachedChapter(cacheKey, result);
      return result;
    } catch (err) {
      lastError = err;
    }
  }

  // Last resort: if requested version couldn't load, fall back to any cached translation on this device
  const anyCached = await findAnyCachedChapter(book.usfm, safeChapter);
  if (anyCached) {
    return { ...anyCached, source: `${anyCached.versionId} offline cache` };
  }

  throw lastError instanceof Error
    ? new Error('Could not load this chapter right now. Open Offline Bible Library or reconnect once to save it.')
    : new Error('Could not load this chapter right now. Please tap Retry.');
}

export interface VerseSnippetMeta {
  text: string;
  sourceLabel: string;
  isOfflineFallback: boolean;
}

/**
 * Loads a verse snippet with source metadata so Compare & Cross-References can gracefully
 * display cached alternate translations or bundled offline KJV excerpts when offline.
 */
export async function fetchVerseSnippetWithMeta(
  versionId: string,
  bookName: string,
  chapter: number,
  verse: number,
  endVerse?: number
): Promise<VerseSnippetMeta> {
  const version = getBibleVersion(versionId);
  const book = getBookMeta(bookName);
  if (!book) return { text: '', sourceLabel: version.shortName, isOfflineFallback: false };

  const last = endVerse && endVerse > verse ? Math.min(endVerse, verse + 2) : verse;

  try {
    const data = await fetchBibleChapter(versionId, bookName, chapter);
    const matched = data.verses.filter((v) => v.verse >= verse && v.verse <= last);
    if (matched.length > 0) {
      const isFallback = data.versionId !== version.id;
      return {
        text: matched.map((v) => v.text).join(' '),
        sourceLabel: isFallback ? `${data.versionId} (saved offline)` : version.shortName,
        isOfflineFallback: isFallback,
      };
    }
  } catch {
    // Fall through to bundled offline core index
  }

  const bundled = findBundledVerseText(book.name, chapter, verse, endVerse);
  if (bundled) {
    return {
      text: bundled.isSummary ? `Summary: ${bundled.text}` : bundled.text,
      sourceLabel: bundled.isSummary ? 'Offline Topic Summary' : 'KJV (bundled offline)',
      isOfflineFallback: true,
    };
  }

  return { text: '', sourceLabel: version.shortName, isOfflineFallback: false };
}

/**
 * Loads a short preview snippet for a specific verse or small range (used by Cross-References & Topic search).
 */
export async function fetchVerseSnippet(
  versionId: string,
  bookName: string,
  chapter: number,
  verse: number,
  endVerse?: number
): Promise<string> {
  const meta = await fetchVerseSnippetWithMeta(versionId, bookName, chapter, verse, endVerse);
  return meta.text;
}

/**
 * Loads exact text for a full scripture reference (single verse or range like "Joel 2:28–29")
 * in the requested translation, used to sync Daily Scripture with the user's chosen version.
 */
export async function fetchPassageForReference(
  versionId: string,
  bookName: string,
  chapter: number,
  verse: number,
  endVerse?: number
): Promise<{ text: string; resolvedVersion: string; isFallbackToKjv: boolean } | null> {
  const version = getBibleVersion(versionId);
  const book = getBookMeta(bookName);
  if (!book) return null;

  try {
    const data = await fetchBibleChapter(version.id, book.name, chapter);
    const last = endVerse && endVerse >= verse ? endVerse : verse;
    const matched = data.verses.filter((v) => v.verse >= verse && v.verse <= last);
    if (matched.length === 0) return null;
    const text = matched.map((v) => v.text).join(' ');
    const isFallback = data.versionId !== version.id;
    return {
      text,
      resolvedVersion: isFallback ? 'KJV' : version.shortName,
      isFallbackToKjv: isFallback,
    };
  } catch {
    return null;
  }
}

// ---------- Whole-Bible Live Search (Words, Phrases, Natural Phrasing & Pagination) ----------
interface BollsSearchResponse {
  total?: number;
  exact_matches?: number;
  results?: Array<{
    book?: number;
    chapter?: number;
    verse?: number;
    text?: string;
  }>;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'has', 'had', 'are', 'was', 'were',
  'what', 'when', 'where', 'which', 'how', 'why', 'who', 'whom', 'about', 'into', 'onto', 'upon',
  'your', 'yours', 'you', 'our', 'ours', 'their', 'his', 'her', 'its', 'can', 'will', 'would',
  'should', 'could', 'shall', 'does', 'did', 'not', 'but', 'all', 'any', 'some', 'more', 'very',
  'verse', 'verses', 'scripture', 'scriptures', 'bible', 'say', 'says', 'said', 'talk', 'talks',
  'mean', 'means', 'find', 'show', 'give', 'tell', 'please', 'help', 'feel', 'feeling', 'want',
  'need', 'like', 'know', 'gods', 'being', 'been', 'also', 'just', 'than', 'then', 'there',
]);

const SEARCH_PAGE_SIZE = 100;

export function extractHighlightTerms(raw: string): string[] {
  const words = raw
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return Array.from(new Set(words)).slice(0, 6);
}

function simplifyQueryToKeywords(raw: string): string {
  return extractHighlightTerms(raw).slice(0, 4).join(' ');
}

function resolveSearchTranslationCode(versionId: string): string {
  const version = getBibleVersion(versionId);
  // Partial-testament editions (like OT-only LXXE) search KJV so users never miss half the Bible
  if (version.bollsCode && !version.testamentScope) {
    return version.bollsCode;
  }
  return 'KJV';
}

async function fetchBollsSearchPage(
  code: string,
  queryText: string,
  page = 1,
  limit = SEARCH_PAGE_SIZE
): Promise<{ hits: BibleSearchHit[]; total: number }> {
  const url = `https://bolls.life/v2/find/${encodeURIComponent(code)}?search=${encodeURIComponent(
    queryText
  )}&limit=${limit}&page=${page}&match_case=false&match_whole=false`;
  const data = await fetchJsonWithTimeout<BollsSearchResponse>(url, 9500);
  const hits: BibleSearchHit[] = [];
  const seen = new Set<string>();
  for (const item of data?.results ?? []) {
    if (typeof item.book !== 'number' || item.book < 1 || item.book > 66) continue;
    const meta = getBookByNum(item.book);
    if (!meta || typeof item.chapter !== 'number' || typeof item.verse !== 'number') continue;
    const dedupeKey = `${meta.name}|${item.chapter}|${item.verse}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    const text = stripScriptureMarkup(item.text ?? '');
    if (!text) continue;
    hits.push({
      book: meta.name,
      chapter: item.chapter,
      verse: item.verse,
      ref: `${meta.name} ${item.chapter}:${item.verse}`,
      text,
      translation: code,
      source: 'search',
    });
  }
  const reportedTotal = typeof data?.total === 'number' ? data.total : hits.length;
  return { hits, total: Math.max(reportedTotal, hits.length) };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function rankSearchHits(
  hits: BibleSearchHit[],
  rawQuery: string,
  contentTerms: string[],
  topicRefs: Set<string>
): BibleSearchHit[] {
  const phraseLower = rawQuery.trim().toLowerCase();
  const phraseRegex =
    phraseLower.length >= 3 ? new RegExp(`\\b${escapeRegex(phraseLower)}\\b`, 'i') : null;
  const termRegexes = contentTerms.map((term) => ({
    term,
    exact: new RegExp(`\\b${escapeRegex(term)}\\b`, 'i'),
    prefix: new RegExp(`\\b${escapeRegex(term)}`, 'i'),
  }));

  return [...hits].sort((a, b) => {
    const aLower = a.text.toLowerCase();
    const bLower = b.text.toLowerCase();
    let scoreA = 0;
    let scoreB = 0;

    // Exact whole-phrase match gets the highest precision boost
    if (phraseRegex) {
      if (phraseRegex.test(aLower)) scoreA += 160;
      else if (aLower.includes(phraseLower)) scoreA += 95;
      if (phraseRegex.test(bLower)) scoreB += 160;
      else if (bLower.includes(phraseLower)) scoreB += 95;
    }

    // Whole-word precision & unique keyword coverage (prevents "sin" matching "since")
    let matchedCountA = 0;
    let matchedCountB = 0;
    for (const { exact, prefix } of termRegexes) {
      if (exact.test(aLower)) {
        scoreA += 42;
        matchedCountA += 1;
      } else if (prefix.test(aLower)) {
        scoreA += 18;
        matchedCountA += 1;
      }
      if (exact.test(bLower)) {
        scoreB += 42;
        matchedCountB += 1;
      } else if (prefix.test(bLower)) {
        scoreB += 18;
        matchedCountB += 1;
      }
    }

    // Strong reward when a verse contains ALL the user's searched keywords
    if (termRegexes.length >= 2) {
      if (matchedCountA === termRegexes.length) scoreA += 65;
      if (matchedCountB === termRegexes.length) scoreB += 65;
    }

    if (topicRefs.has(a.ref)) scoreA += 35;
    if (topicRefs.has(b.ref)) scoreB += 35;

    // Prefer concise, crisp verses slightly when tied
    if (scoreA === scoreB) {
      return a.text.length - b.text.length;
    }
    return scoreB - scoreA;
  });
}

function mergeUniqueHits(existing: BibleSearchHit[], incoming: BibleSearchHit[]): BibleSearchHit[] {
  const seen = new Set(existing.map((h) => `${h.book}|${h.chapter}|${h.verse}`));
  const merged = [...existing];
  for (const h of incoming) {
    const k = `${h.book}|${h.chapter}|${h.verse}`;
    if (seen.has(k)) continue;
    seen.add(k);
    merged.push(h);
  }
  return merged;
}

export async function searchWholeBible(
  rawQuery: string,
  versionId: string,
  parsedRef: { book: string; chapter: number; verse?: number; endVerse?: number } | null
): Promise<BibleSearchResult> {
  const trimmed = rawQuery.trim();
  const version = getBibleVersion(versionId);
  const topics = matchBibleTopics(trimmed);
  const contentTerms = extractHighlightTerms(trimmed);

  const searchVersionCode = resolveSearchTranslationCode(versionId);
  const fallbackCode = searchVersionCode === 'BSB' ? 'KJV' : 'BSB';

  const result: BibleSearchResult = {
    query: trimmed,
    effectiveQuery: trimmed,
    translation: searchVersionCode,
    directRef: parsedRef,
    topics,
    verses: [],
    totalMatches: 0,
    page: 1,
    hasMore: false,
  };

  if (trimmed.length < 2) {
    return result;
  }

  const topicRefs = new Set<string>();
  for (const t of topics) {
    for (const p of t.passages) {
      topicRefs.add(`${p.book} ${p.chapter}:${p.verse}`);
    }
  }

  const runLocalChaptersSearch = async (
    targetVersionOnly: boolean,
    offlineStatusFallback: boolean
  ): Promise<{
    hits: BibleSearchHit[];
    mode: 'online' | 'offline-full' | 'offline-partial';
    precisionPercent: number;
    versionLabel: string;
  }> => {
    const lowerQuery = trimmed.toLowerCase();
    const baseTerms = contentTerms.length > 0 ? contentTerms : [lowerQuery];
    const expandedTerms = expandOfflineSearchTerms(baseTerms);
    const termRegexes = expandedTerms
      .filter((t) => t.length >= 3)
      .map((t) => ({
        term: t,
        isBase: baseTerms.includes(t),
        exact: new RegExp(`\\b${escapeRegex(t)}\\b`, 'i'),
      }));

    const [chapters, stats] = await Promise.all([
      loadAllOfflineChapters(),
      getOfflineLibraryStats(),
    ]);

    const preferredChapters = chapters.filter((c) => c.versionId === version.id);
    const secondaryChapters = targetVersionOnly
      ? []
      : chapters.filter((c) => c.versionId !== version.id);

    const scanGroup = (group: BibleChapterData[]): BibleSearchHit[] => {
      const hits: BibleSearchHit[] = [];
      for (const ch of group) {
        for (const v of ch.verses) {
          const txtLower = v.text.toLowerCase();
          const matchesPhrase = lowerQuery.length >= 3 && txtLower.includes(lowerQuery);
          let matchedAny = matchesPhrase;
          if (!matchedAny) {
            for (const tr of termRegexes) {
              if (tr.exact.test(txtLower) || (tr.isBase && txtLower.includes(tr.term))) {
                matchedAny = true;
                break;
              }
            }
          }
          if (!matchedAny) continue;
          hits.push({
            book: ch.book,
            chapter: ch.chapter,
            verse: v.verse,
            ref: `${ch.book} ${ch.chapter}:${v.verse}`,
            text: v.text,
            translation: ch.versionId,
            source: 'search',
          });
        }
      }
      return hits;
    };

    const preferredHits = scanGroup(preferredChapters);
    const secondaryHits = targetVersionOnly ? [] : scanGroup(secondaryChapters);
    const bundledHits = targetVersionOnly
      ? []
      : searchBundledBibleIndex(trimmed, contentTerms, topicRefs);

    let merged = mergeUniqueHits(preferredHits, secondaryHits);
    merged = mergeUniqueHits(merged, bundledHits);

    const expectedForVersion = getExpectedVersionChapters(version.testamentScope);
    const savedForVersion = stats.chaptersByVersion[version.id] ?? 0;
    const isVersionFull = savedForVersion >= expectedForVersion - 10;
    const isAnyFull = isVersionFull || stats.hasFullKjv;

    const ranked = rankSearchHits(merged, trimmed, expandedTerms, topicRefs).slice(
      0,
      targetVersionOnly ? 140 : isAnyFull ? 120 : 80
    );

    if (!offlineStatusFallback && targetVersionOnly) {
      return {
        hits: ranked,
        mode: 'online',
        precisionPercent: 100,
        versionLabel: version.shortName,
      };
    }

    return {
      hits: ranked,
      mode: isAnyFull ? 'offline-full' : 'offline-partial',
      precisionPercent: isAnyFull
        ? Math.max(92, stats.estimatedPrecisionPercent)
        : Math.max(70, stats.estimatedPrecisionPercent),
      versionLabel: isVersionFull ? version.shortName : stats.hasFullKjv ? 'KJV' : version.shortName,
    };
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const offline = await runLocalChaptersSearch(false, true);
    result.verses = offline.hits;
    result.totalMatches = offline.hits.length;
    result.hasMore = false;
    result.sourceMode = offline.mode;
    result.precisionPercent = offline.precisionPercent;
    result.modeVersionLabel = offline.versionLabel;
    if (offline.hits.length === 0 && topics.length === 0 && !parsedRef) {
      result.searchError =
        'No saved chapters matched yet. Connect once or download your chosen Bible version in Books → Offline Bible Library.';
    }
    return result;
  }

  // If the user downloaded this exact version locally (especially editions not indexed on Bolls search API,
  // e.g. LEB, MSB, DARBY, BBE, WEBBE, WEBSTER), search their full downloaded version directly at 100% precision.
  const statsNow = await getOfflineLibraryStats();
  const expectedNow = getExpectedVersionChapters(version.testamentScope);
  const savedNow = statsNow.chaptersByVersion[version.id] ?? 0;
  const hasFullChosenOffline = savedNow >= expectedNow - 10;
  if (hasFullChosenOffline && (!version.bollsCode || Boolean(version.testamentScope))) {
    const localFull = await runLocalChaptersSearch(true, false);
    result.verses = localFull.hits;
    result.totalMatches = localFull.hits.length;
    result.hasMore = false;
    result.translation = version.shortName;
    result.sourceMode = 'online';
    result.precisionPercent = 100;
    result.modeVersionLabel = version.shortName;
    return result;
  }

  try {
    let usedCode = searchVersionCode;
    let effectiveQuery = trimmed;
    let collected: BibleSearchHit[] = [];
    let bestTotal = 0;

    // Strategy 1: Exact cleaned query (skip punctuation quirks if pure reference query had no text)
    const primary = await fetchBollsSearchPage(searchVersionCode, trimmed, 1, SEARCH_PAGE_SIZE);
    collected = primary.hits;
    bestTotal = primary.total;

    // Strategy 2: Strip filler words (fixes Bolls returning 0 for e.g. "for god so loved" or "what does bible say about worrying")
    const simplified = simplifyQueryToKeywords(trimmed);
    if (simplified && simplified.toLowerCase() !== trimmed.toLowerCase() && collected.length < 15) {
      try {
        const simRes = await fetchBollsSearchPage(searchVersionCode, simplified, 1, SEARCH_PAGE_SIZE);
        if (simRes.hits.length > 0) {
          collected = mergeUniqueHits(collected, simRes.hits);
          if (simRes.total > bestTotal) {
            bestTotal = simRes.total;
            effectiveQuery = simplified;
          }
        }
      } catch {
        // continue with remaining strategies
      }
    }

    // Strategy 3: Parallel single-keyword search for multi-word phrases that returned very few verses (e.g. "peace storm")
    if (collected.length < 10 && contentTerms.length >= 2) {
      const topTerms = [...contentTerms].sort((a, b) => b.length - a.length).slice(0, 3);
      const settled = await Promise.allSettled(
        topTerms.map((term) => fetchBollsSearchPage(searchVersionCode, term, 1, 45))
      );
      for (let i = 0; i < settled.length; i += 1) {
        const s = settled[i];
        if (s.status === 'fulfilled' && s.value.hits.length > 0) {
          collected = mergeUniqueHits(collected, s.value.hits);
          if (bestTotal < collected.length) {
            bestTotal = collected.length;
            if (primary.hits.length === 0) effectiveQuery = topTerms[i];
          }
        }
      }
    }

    // Strategy 4: Merge top matched topic's anchor keyword so related scriptures always appear generously
    if (collected.length < 20 && topics.length > 0) {
      try {
        const topicRes = await fetchBollsSearchPage(
          searchVersionCode,
          topics[0].searchTerm,
          1,
          SEARCH_PAGE_SIZE
        );
        if (topicRes.hits.length > 0) {
          collected = mergeUniqueHits(collected, topicRes.hits);
          if (topicRes.total > bestTotal) {
            bestTotal = topicRes.total;
            if (primary.hits.length === 0) effectiveQuery = topics[0].searchTerm;
          }
        }
      } catch {
        // keep what we already found
      }
    }

    // Strategy 5: If selected version still came back empty, retry in BSB/KJV
    if (collected.length === 0) {
      const retryQuery = simplified || topics[0]?.searchTerm || trimmed;
      const fbRes = await fetchBollsSearchPage(fallbackCode, retryQuery, 1, SEARCH_PAGE_SIZE);
      if (fbRes.hits.length > 0) {
        collected = fbRes.hits;
        bestTotal = fbRes.total;
        effectiveQuery = retryQuery;
        usedCode = fallbackCode;
      }
    }

    const ranked = rankSearchHits(collected, trimmed, contentTerms, topicRefs);
    result.verses = ranked;
    result.effectiveQuery = effectiveQuery;
    result.totalMatches = Math.max(bestTotal, ranked.length);
    result.hasMore = bestTotal > SEARCH_PAGE_SIZE && effectiveQuery.length >= 2;
    result.translation = usedCode;
    result.sourceMode = 'online';
    result.precisionPercent = 100;
    if (usedCode !== version.id) {
      result.usedFallbackTranslation = usedCode;
    }
  } catch {
    // Offline fallback: search saved chapters + bundled 366 Daily Verses & topics
    const offline = await runLocalChaptersSearch(false, true);
    result.verses = offline.hits;
    result.totalMatches = offline.hits.length;
    result.sourceMode = offline.mode;
    result.precisionPercent = offline.precisionPercent;
    result.modeVersionLabel = offline.versionLabel;
    if (offline.hits.length === 0 && topics.length === 0 && !parsedRef) {
      result.searchError =
        'Showing offline results right now. Browse topics below or download your chosen Bible version in Books → Offline Bible Library.';
    }
  }

  return result;
}

export async function loadMoreBibleSearchHits(
  effectiveQuery: string,
  translationCode: string,
  nextPage: number
): Promise<{ hits: BibleSearchHit[]; total: number; hasMore: boolean }> {
  const res = await fetchBollsSearchPage(translationCode, effectiveQuery, nextPage, SEARCH_PAGE_SIZE);
  return {
    hits: res.hits,
    total: res.total,
    hasMore: nextPage * SEARCH_PAGE_SIZE < res.total && res.hits.length > 0,
  };
}

// ---------- Cross-References / Related Passages (Treasury of Scripture Knowledge / OpenBible) ----------
interface HelloaoCrossRefResponse {
  chapter?: {
    content?: Array<{
      verse?: number;
      references?: Array<{
        book?: string;
        chapter?: number;
        verse?: number;
        endVerse?: number;
        score?: number;
      }>;
    }>;
  };
}

function classifyRefStrength(score: number, maxScore: number): RelatedStrength {
  if (score <= 0) return 'broader';
  if (score >= 220 || (maxScore > 0 && score >= maxScore * 0.55)) return 'strong';
  if (score >= 70 || (maxScore > 0 && score >= maxScore * 0.25)) return 'moderate';
  return 'broader';
}

export async function fetchChapterCrossReferences(
  bookName: string,
  chapter: number
): Promise<Map<number, CrossReferenceItem[]>> {
  const book = getBookMeta(bookName);
  const empty = new Map<number, CrossReferenceItem[]>();
  if (!book) return empty;

  const cacheKey = `${book.usfm}_${chapter}`;
  const cached = crossRefMemoryCache.get(cacheKey);
  if (cached) return cached;

  const idbCached = await readIdbCrossRefs(cacheKey);
  if (idbCached) {
    crossRefMemoryCache.set(cacheKey, idbCached);
    return idbCached;
  }

  const buildFallback = async (): Promise<Map<number, CrossReferenceItem[]>> => {
    const chData = await findAnyCachedChapter(book.usfm, chapter);
    return buildOfflineCrossReferences(book, chapter, chData?.verses ?? []);
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return buildFallback();
  }

  try {
    const url = `https://bible.helloao.org/api/d/open-cross-ref/${book.usfm}/${chapter}.json`;
    const data = await fetchJsonWithTimeout<HelloaoCrossRefResponse>(url, 7500);
    const map = new Map<number, CrossReferenceItem[]>();

    for (const entry of data?.chapter?.content ?? []) {
      if (typeof entry.verse !== 'number' || !Array.isArray(entry.references)) continue;
      const rawItems: Array<{
        book: string;
        chapter: number;
        verse: number;
        endVerse?: number;
        ref: string;
        score: number;
        testament: 'OT' | 'NT';
        section: BibleBookSection;
        isSameBook: boolean;
      }> = [];

      // Deduplicate by target book + chapter + starting verse (keep highest-scoring range)
      const dedupe = new Map<string, (typeof rawItems)[number]>();

      for (const ref of entry.references) {
        if (!ref.book || typeof ref.chapter !== 'number' || typeof ref.verse !== 'number') continue;
        const targetMeta = getBookByUsfm(ref.book);
        if (!targetMeta) continue;

        // Skip trivial self-reference to exact same verse
        if (
          targetMeta.name === book.name &&
          ref.chapter === chapter &&
          ref.verse === entry.verse &&
          (!ref.endVerse || ref.endVerse === entry.verse)
        ) {
          continue;
        }

        const endVerse =
          typeof ref.endVerse === 'number' && ref.endVerse > ref.verse ? ref.endVerse : undefined;
        const refLabel = endVerse
          ? `${targetMeta.name} ${ref.chapter}:${ref.verse}–${endVerse}`
          : `${targetMeta.name} ${ref.chapter}:${ref.verse}`;
        const score = typeof ref.score === 'number' ? ref.score : 0;
        const key = `${targetMeta.usfm}|${ref.chapter}|${ref.verse}`;

        const candidate = {
          book: targetMeta.name,
          chapter: ref.chapter,
          verse: ref.verse,
          endVerse,
          ref: refLabel,
          score,
          testament: targetMeta.testament,
          section: getBookSection(targetMeta.num),
          isSameBook: targetMeta.name === book.name,
        };

        const existing = dedupe.get(key);
        if (
          !existing ||
          candidate.score > existing.score ||
          (candidate.score === existing.score &&
            (candidate.endVerse ?? candidate.verse) > (existing.endVerse ?? existing.verse))
        ) {
          dedupe.set(key, candidate);
        }
      }

      rawItems.push(...dedupe.values());
      rawItems.sort((a, b) => b.score - a.score);
      if (rawItems.length === 0) continue;

      const maxScore = rawItems[0].score;
      const items: CrossReferenceItem[] = rawItems.slice(0, 30).map((item) => ({
        ...item,
        strength: classifyRefStrength(item.score, maxScore),
      }));

      map.set(entry.verse, items);
    }

    if (map.size > 0) {
      crossRefMemoryCache.set(cacheKey, map);
      writeIdbCrossRefs(cacheKey, map);
      return map;
    }
    return buildFallback();
  } catch {
    return buildFallback();
  }
}

/**
 * Selects related scriptures according to either pure score precision or
 * balanced cross-book / cross-testament diversity so readers get both accuracy
 * and a wide variety of biblical witnesses.
 */
export function selectDiverseRelatedRefs(
  items: CrossReferenceItem[],
  mode: RelatedFilterMode = 'balanced',
  maxCount = items.length
): CrossReferenceItem[] {
  if (items.length === 0 || maxCount <= 0) return [];

  let filtered = items;
  if (mode === 'OT') filtered = items.filter((i) => i.testament === 'OT');
  else if (mode === 'NT') filtered = items.filter((i) => i.testament === 'NT');
  else if (mode === 'other-books') filtered = items.filter((i) => !i.isSameBook);
  else if (mode === 'same-book') filtered = items.filter((i) => i.isSameBook);

  const sorted = [...filtered].sort((a, b) => b.score - a.score);
  if (mode !== 'balanced' || sorted.length <= 2) {
    return sorted.slice(0, maxCount);
  }

  // Balanced interleave: keep highest-precision hits first while diversifying across
  // distinct books & canonical sections so one book never monopolizes the list.
  const picked: CrossReferenceItem[] = [];
  const usedIndices = new Set<number>();
  const bookCounts = new Map<string, number>();
  const sectionCounts = new Map<BibleBookSection, number>();

  // First guarantee the single strongest exact match leads
  picked.push(sorted[0]);
  usedIndices.add(0);
  bookCounts.set(sorted[0].book, 1);
  sectionCounts.set(sorted[0].section, 1);

  // Also ensure the opposite testament gets represented early when available
  const oppTestament = sorted[0].testament === 'OT' ? 'NT' : 'OT';
  const oppIdx = sorted.findIndex((item, idx) => !usedIndices.has(idx) && item.testament === oppTestament);
  if (oppIdx > 0 && picked.length < maxCount) {
    picked.push(sorted[oppIdx]);
    usedIndices.add(oppIdx);
    bookCounts.set(sorted[oppIdx].book, 1);
    sectionCounts.set(
      sorted[oppIdx].section,
      (sectionCounts.get(sorted[oppIdx].section) ?? 0) + 1
    );
  }

  // Greedily pick remaining items optimizing precision + book/section variety
  while (picked.length < Math.min(maxCount, sorted.length)) {
    let bestIdx = -1;
    let bestRank = -Infinity;
    const maxScore = Math.max(sorted[0].score, 1);

    for (let i = 0; i < sorted.length; i += 1) {
      if (usedIndices.has(i)) continue;
      const cand = sorted[i];
      const normalizedScore = cand.score / maxScore; // 0..1
      const sameBookPenalty = (bookCounts.get(cand.book) ?? 0) * 0.28;
      const sameSectionPenalty = (sectionCounts.get(cand.section) ?? 0) * 0.14;
      const otherBookBonus = cand.isSameBook ? 0 : 0.1;
      const rank = normalizedScore + otherBookBonus - sameBookPenalty - sameSectionPenalty;
      if (rank > bestRank) {
        bestRank = rank;
        bestIdx = i;
      }
    }

    if (bestIdx === -1) break;
    const chosen = sorted[bestIdx];
    picked.push(chosen);
    usedIndices.add(bestIdx);
    bookCounts.set(chosen.book, (bookCounts.get(chosen.book) ?? 0) + 1);
    sectionCounts.set(chosen.section, (sectionCounts.get(chosen.section) ?? 0) + 1);
  }

  return picked;
}

// ---------- Study Bible Commentaries (Tyndale Open Study Notes, Matthew Henry, JFB, Geneva, Adam Clarke) ----------
export interface StudyNoteEntry {
  verse: number;
  text: string;
}

const commentaryMemoryCache = new Map<string, StudyNoteEntry[]>();

function extractCommentaryText(content: unknown[]): string {
  const parts: string[] = [];
  for (const item of content) {
    if (typeof item === 'string') {
      parts.push(item);
    } else if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      if (typeof obj.text === 'string') parts.push(obj.text);
      else if (typeof obj.content === 'string') parts.push(obj.content);
    }
  }
  return parts
    .join('\n\n')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function fetchChapterCommentary(
  commentaryId: string,
  bookName: string,
  chapter: number
): Promise<StudyNoteEntry[]> {
  const book = getBookMeta(bookName);
  if (!book) return [];

  const cacheKey = `${commentaryId}|${book.usfm}|${chapter}`;
  const cached = commentaryMemoryCache.get(cacheKey);
  if (cached) return cached;

  const idbCached = await readIdbCommentary(cacheKey);
  if (idbCached) {
    commentaryMemoryCache.set(cacheKey, idbCached);
    return idbCached;
  }

  const commentaryMeta = getStudyCommentary(commentaryId);

  const buildFallback = async (): Promise<StudyNoteEntry[]> => {
    const alternate = await findAnyCachedCommentaryForChapter(book.usfm, chapter, commentaryId);
    if (alternate) {
      const altMeta = getStudyCommentary(alternate.commentaryId);
      return alternate.entries.map((entry, idx) =>
        idx === 0
          ? {
              ...entry,
              text: `[Offline · Showing saved ${altMeta.shortName} notes]\n\n${entry.text}`,
            }
          : entry
      );
    }
    const chData = await findAnyCachedChapter(book.usfm, chapter);
    return buildOfflineStudyGuide(commentaryMeta.shortName, book, chapter, chData?.verses ?? []);
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return buildFallback();
  }

  try {
    const url = `https://bible.helloao.org/api/c/${encodeURIComponent(commentaryId)}/${book.usfm}/${chapter}.json`;
    const data = await fetchJsonWithTimeout<{
      chapter?: { content?: Array<{ type?: string; number?: number; content?: unknown[] }> };
    }>(url, 8500);

    const rawContent = data?.chapter?.content;
    if (!Array.isArray(rawContent)) return buildFallback();

    const entries: StudyNoteEntry[] = [];
    for (const item of rawContent) {
      if (item && typeof item.number === 'number' && Array.isArray(item.content)) {
        const text = extractCommentaryText(item.content);
        if (text) entries.push({ verse: item.number, text });
      }
    }

    if (entries.length > 0) {
      commentaryMemoryCache.set(cacheKey, entries);
      writeIdbCommentary(cacheKey, entries);
      return entries;
    }
    return buildFallback();
  } catch {
    return buildFallback();
  }
}

/**
 * Downloads the curated Essentials offline pack (~68 key fellowship & classic chapters)
 * together with OpenBible cross-references and Tyndale study notes in IndexedDB.
 */
export async function downloadEssentialBiblePack(
  versionId: string,
  commentaryId: string,
  onProgress: (p: OfflineDownloadProgress) => void,
  signal?: AbortSignal
): Promise<OfflineDownloadProgress> {
  const version = getBibleVersion(versionId);
  const items = ESSENTIAL_OFFLINE_CHAPTERS.filter((item) => {
    const meta = getBookMeta(item.book);
    if (!meta) return false;
    if (version.testamentScope === 'OT' && meta.testament !== 'OT') return false;
    if (version.testamentScope === 'NT' && meta.testament !== 'NT') return false;
    return true;
  });
  const total = items.length;
  let completed = 0;
  let failed = 0;
  const BATCH_SIZE = 4;

  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    if (signal?.aborted) {
      const stopped: OfflineDownloadProgress = {
        pack: 'essentials',
        versionId: version.id,
        completed,
        total,
        currentLabel: 'Download paused',
        phase: 'cancelled',
        message: `Saved ${completed - failed} of ${total} ${version.shortName} chapters.`,
      };
      onProgress(stopped);
      notifyOfflineLibraryUpdated();
      return stopped;
    }

    const batch = items.slice(i, i + BATCH_SIZE);
    onProgress({
      pack: 'essentials',
      versionId: version.id,
      completed,
      total,
      currentLabel: `Saving ${version.shortName}: ${batch.map((b) => `${b.book} ${b.chapter}`).join(', ')}...`,
      phase: 'downloading',
    });

    await Promise.all(
      batch.map(async (item) => {
        try {
          await fetchBibleChapter(version.id, item.book, item.chapter);
          await Promise.allSettled([
            fetchChapterCrossReferences(item.book, item.chapter),
            fetchChapterCommentary(commentaryId, item.book, item.chapter),
          ]);
        } catch {
          failed += 1;
        } finally {
          completed += 1;
        }
      })
    );
  }

  notifyOfflineLibraryUpdated();

  const finalProgress: OfflineDownloadProgress = {
    pack: 'essentials',
    versionId: version.id,
    completed: total,
    total,
    currentLabel: `${version.shortName} Essentials & Notes`,
    phase: failed >= total ? 'error' : 'done',
    message:
      failed === 0
        ? `Saved all ${total} ${version.shortName} chapters with cross-references and study notes offline!`
        : failed < total
          ? `Saved ${total - failed} of ${total} chapters (${failed} skipped). Reconnect and tap again to finish.`
          : 'Could not download right now. Check your connection and try again.',
  };
  onProgress(finalProgress);
  return finalProgress;
}

/**
 * Downloads any chosen Bible translation (New Testament or Full Bible) for complete offline reading & search:
 * 1. Fast path for KJV via jsDelivr 66 book bundles.
 * 2. Fast single-file whole-Bible path via bolls.life static JSON when bollsCode exists.
 * 3. Resumable parallel chapter downloader using our multi-provider fallback chain (skipping already saved chapters).
 */
export async function downloadBibleVersionPack(
  versionId: string,
  pack: OfflinePackId,
  commentaryId: string,
  onProgress: (p: OfflineDownloadProgress) => void,
  signal?: AbortSignal
): Promise<OfflineDownloadProgress> {
  const version = getBibleVersion(versionId);

  if (pack === 'essentials') {
    return downloadEssentialBiblePack(version.id, commentaryId, onProgress, signal);
  }

  if (version.id === 'KJV') {
    return downloadKjvBooksPack(
      pack === 'new-testament' ? 'new-testament' : 'full',
      onProgress,
      signal
    );
  }

  const targetBooks = KJV_BOOKS.filter((book) => {
    if (pack === 'new-testament') {
      if (version.testamentScope === 'OT') return false;
      return book.testament === 'NT';
    }
    if (version.testamentScope === 'OT') return book.testament === 'OT';
    if (version.testamentScope === 'NT') return book.testament === 'NT';
    return true;
  });

  if (targetBooks.length === 0) {
    const emptyRes: OfflineDownloadProgress = {
      pack,
      versionId: version.id,
      completed: 0,
      total: 0,
      currentLabel: version.name,
      phase: 'error',
      message: `${version.shortName} is Old Testament only. Choose the full edition pack instead.`,
    };
    onProgress(emptyRes);
    return emptyRes;
  }

  const targetBookNums = new Set(targetBooks.map((b) => b.num));

  // Fast Path: 1-request whole translation static JSON for Bolls-backed versions
  if (version.bollsCode && !signal?.aborted) {
    try {
      onProgress({
        pack,
        versionId: version.id,
        completed: 1,
        total: 100,
        currentLabel: `Downloading ${version.shortName} offline bundle...`,
        phase: 'downloading',
      });

      const controller = new AbortController();
      const abortRelay = () => controller.abort();
      signal?.addEventListener('abort', abortRelay, { once: true });
      const timer = window.setTimeout(() => controller.abort(), 20_000);

      try {
        const res = await fetch(
          `https://bolls.life/static/translations/${encodeURIComponent(version.bollsCode)}.json`,
          { signal: controller.signal, headers: { Accept: 'application/json' } }
        );
        if (res.ok) {
          const rows = (await res.json()) as Array<{
            book?: number;
            chapter?: number;
            verse?: number;
            text?: string;
          }>;
          if (Array.isArray(rows) && rows.length > 5000) {
            const grouped = new Map<
              string,
              { book: KjvBookMeta; chapter: number; verses: BibleVerseItem[] }
            >();
            for (const row of rows) {
              if (
                typeof row.book !== 'number' ||
                !targetBookNums.has(row.book) ||
                typeof row.chapter !== 'number' ||
                typeof row.verse !== 'number' ||
                typeof row.text !== 'string'
              ) {
                continue;
              }
              const meta = getBookByNum(row.book);
              if (!meta) continue;
              const cleaned = stripScriptureMarkup(row.text);
              if (!cleaned) continue;
              const chKey = `${version.id}_${meta.usfm}_${row.chapter}`;
              let bucket = grouped.get(chKey);
              if (!bucket) {
                bucket = { book: meta, chapter: row.chapter, verses: [] };
                grouped.set(chKey, bucket);
              }
              bucket.verses.push({ verse: row.verse, text: cleaned });
            }

            const entries: Array<{ key: string; data: BibleChapterData }> = [];
            grouped.forEach((val, key) => {
              val.verses.sort((a, b) => a.verse - b.verse);
              entries.push({
                key,
                data: {
                  versionId: version.id,
                  book: val.book.name,
                  chapter: val.chapter,
                  verses: val.verses,
                  source: `${version.shortName} Offline Library`,
                },
              });
            });

            if (entries.length >= (pack === 'new-testament' ? 240 : targetBooks.length * 3)) {
              const CHUNK = 180;
              for (let i = 0; i < entries.length; i += CHUNK) {
                if (signal?.aborted) break;
                await idbPutChapterBatch(entries.slice(i, i + CHUNK));
                const savedCount = Math.min(entries.length, i + CHUNK);
                onProgress({
                  pack,
                  versionId: version.id,
                  completed: savedCount,
                  total: entries.length,
                  currentLabel: `Saving ${version.shortName} chapters (${savedCount}/${entries.length})...`,
                  phase: 'downloading',
                });
              }
              notifyOfflineLibraryUpdated();
              const doneFast: OfflineDownloadProgress = {
                pack,
                versionId: version.id,
                completed: entries.length,
                total: entries.length,
                currentLabel: `${version.name} (${entries.length} ch)`,
                phase: 'done',
                message: `${version.name} saved offline! Reading & whole-Bible search now work in ${version.shortName}.`,
              };
              onProgress(doneFast);
              return doneFast;
            }
          }
        }
      } finally {
        window.clearTimeout(timer);
        signal?.removeEventListener('abort', abortRelay);
      }
    } catch {
      // Fall through cleanly to resumable multi-provider chapter download
      if (signal?.aborted) {
        const stopped: OfflineDownloadProgress = {
          pack,
          versionId: version.id,
          completed: 0,
          total: 1,
          currentLabel: 'Download paused',
          phase: 'cancelled',
          message: 'Download stopped.',
        };
        onProgress(stopped);
        notifyOfflineLibraryUpdated();
        return stopped;
      }
    }
  }

  // Resumable Multi-Provider Chapter Downloader (works for EVERY translation, skipping chapters already saved)
  const existingKeys = await getCachedKeysForVersion(version.id);
  const allTargets: Array<{ book: KjvBookMeta; chapter: number; cacheKey: string }> = [];
  for (const book of targetBooks) {
    for (let ch = 1; ch <= book.chapters; ch += 1) {
      allTargets.push({
        book,
        chapter: ch,
        cacheKey: `${version.id}_${book.usfm}_${ch}`,
      });
    }
  }

  const total = allTargets.length;
  const missing = allTargets.filter((t) => !existingKeys.has(t.cacheKey));
  let completed = total - missing.length;
  let failed = 0;
  const BATCH_SIZE = 8;

  for (let i = 0; i < missing.length; i += BATCH_SIZE) {
    if (signal?.aborted) {
      const paused: OfflineDownloadProgress = {
        pack,
        versionId: version.id,
        completed,
        total,
        currentLabel: 'Download paused',
        phase: 'cancelled',
        message: `Saved ${completed - failed} of ${total} ${version.shortName} chapters. Tap again anytime to resume.`,
      };
      onProgress(paused);
      notifyOfflineLibraryUpdated();
      return paused;
    }

    const batch = missing.slice(i, i + BATCH_SIZE);
    const first = batch[0];
    onProgress({
      pack,
      versionId: version.id,
      completed,
      total,
      currentLabel: `Downloading ${version.shortName}: ${first.book.name} ${first.chapter}...`,
      phase: 'downloading',
    });

    await Promise.all(
      batch.map(async (item) => {
        try {
          await fetchBibleChapter(version.id, item.book.name, item.chapter);
        } catch {
          if (!signal?.aborted) failed += 1;
        } finally {
          completed += 1;
        }
      })
    );
  }

  notifyOfflineLibraryUpdated();

  const savedOk = total - failed;
  const finalProgress: OfflineDownloadProgress = {
    pack,
    versionId: version.id,
    completed: total,
    total,
    currentLabel: `${version.name}`,
    phase: failed >= missing.length && missing.length > 0 ? 'error' : 'done',
    message:
      failed === 0
        ? `${version.name} (${total} chapters) saved offline! Reading & search now work in ${version.shortName}.`
        : savedOk > 0
          ? `Saved ${savedOk} of ${total} ${version.shortName} chapters (${failed} skipped due to network). Tap again to resume.`
          : 'Could not download right now. Check your connection and try again.',
  };
  onProgress(finalProgress);
  return finalProgress;
}
