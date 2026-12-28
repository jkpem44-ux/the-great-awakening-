import { getBibleVersion, type BibleVersionConfig } from '../data/bibleVersions';
import {
  buildKjvBookUrl,
  getBookByNum,
  getBookByUsfm,
  getBookMeta,
  type KjvBookMeta,
} from '../data/kjvBooks';
import { matchBibleTopics, type BibleTopicEntry } from '../data/bibleTopics';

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
}

export interface CrossReferenceItem {
  book: string;
  chapter: number;
  verse: number;
  endVerse?: number;
  ref: string;
  score: number;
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
    // If quota is still tight, evict half the cached chapters and retry once silently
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
      // Keep in-memory cache working without interrupting reading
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

  const cached = readCachedChapter(cacheKey);
  if (cached) return cached;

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

  // Last resort: if a non-KJV version couldn't load at all, try KJV cache before failing
  if (version.id !== 'KJV') {
    const kjvFallbackKey = makeChapterCacheKey('KJV', book.usfm, safeChapter);
    const kjvCached = readCachedChapter(kjvFallbackKey);
    if (kjvCached) {
      return { ...kjvCached, source: 'KJV offline cache' };
    }
  }

  throw lastError instanceof Error
    ? new Error('Could not reach the Bible text right now. Please check your connection and tap Retry.')
    : new Error('Could not load this chapter right now. Please tap Retry.');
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
  try {
    const data = await fetchBibleChapter(versionId, bookName, chapter);
    const last = endVerse && endVerse > verse ? Math.min(endVerse, verse + 2) : verse;
    const matched = data.verses.filter((v) => v.verse >= verse && v.verse <= last);
    if (matched.length === 0) return '';
    return matched.map((v) => v.text).join(' ');
  } catch {
    return '';
  }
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

function rankSearchHits(
  hits: BibleSearchHit[],
  rawQuery: string,
  contentTerms: string[],
  topicRefs: Set<string>
): BibleSearchHit[] {
  const phraseLower = rawQuery.trim().toLowerCase();
  return [...hits].sort((a, b) => {
    const aLower = a.text.toLowerCase();
    const bLower = b.text.toLowerCase();
    let scoreA = 0;
    let scoreB = 0;

    if (phraseLower.length >= 3) {
      if (aLower.includes(phraseLower)) scoreA += 120;
      if (bLower.includes(phraseLower)) scoreB += 120;
    }

    for (const term of contentTerms) {
      if (aLower.includes(term)) scoreA += 20;
      if (bLower.includes(term)) scoreB += 20;
    }

    if (topicRefs.has(a.ref)) scoreA += 25;
    if (topicRefs.has(b.ref)) scoreB += 25;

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
    if (usedCode !== version.id) {
      result.usedFallbackTranslation = usedCode;
    }
  } catch {
    // Do NOT block the user if live search endpoint is offline — topical matches & direct refs still work!
    if (topics.length === 0 && !parsedRef) {
      result.searchError =
        'Live full-Bible search could not connect right now. Check your internet connection or browse topics below.';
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

  try {
    const url = `https://bible.helloao.org/api/d/open-cross-ref/${book.usfm}/${chapter}.json`;
    const data = await fetchJsonWithTimeout<HelloaoCrossRefResponse>(url, 7500);
    const map = new Map<number, CrossReferenceItem[]>();

    for (const entry of data?.chapter?.content ?? []) {
      if (typeof entry.verse !== 'number' || !Array.isArray(entry.references)) continue;
      const items: CrossReferenceItem[] = [];
      for (const ref of entry.references) {
        if (!ref.book || typeof ref.chapter !== 'number' || typeof ref.verse !== 'number') continue;
        const targetMeta = getBookByUsfm(ref.book);
        if (!targetMeta) continue;
        const refLabel =
          ref.endVerse && ref.endVerse > ref.verse
            ? `${targetMeta.name} ${ref.chapter}:${ref.verse}–${ref.endVerse}`
            : `${targetMeta.name} ${ref.chapter}:${ref.verse}`;
        items.push({
          book: targetMeta.name,
          chapter: ref.chapter,
          verse: ref.verse,
          endVerse: ref.endVerse,
          ref: refLabel,
          score: typeof ref.score === 'number' ? ref.score : 0,
        });
      }
      items.sort((a, b) => b.score - a.score);
      if (items.length > 0) {
        map.set(entry.verse, items.slice(0, 10));
      }
    }

    crossRefMemoryCache.set(cacheKey, map);
    return map;
  } catch {
    return empty;
  }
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

  try {
    const url = `https://bible.helloao.org/api/c/${encodeURIComponent(commentaryId)}/${book.usfm}/${chapter}.json`;
    const data = await fetchJsonWithTimeout<{
      chapter?: { content?: Array<{ type?: string; number?: number; content?: unknown[] }> };
    }>(url, 8500);

    const rawContent = data?.chapter?.content;
    if (!Array.isArray(rawContent)) return [];

    const entries: StudyNoteEntry[] = [];
    for (const item of rawContent) {
      if (item && typeof item.number === 'number' && Array.isArray(item.content)) {
        const text = extractCommentaryText(item.content);
        if (text) entries.push({ verse: item.number, text });
      }
    }

    commentaryMemoryCache.set(cacheKey, entries);
    return entries;
  } catch {
    return [];
  }
}
