import { buildKjvBookUrl, KJV_BOOKS } from '../data/kjvBooks';
import type {
  BibleChapterData,
  CrossReferenceItem,
  StudyNoteEntry,
} from './bibleService';

export const CHAPTER_IDB_NAME = 'ga_bible_offline_db_v1';
export const CHAPTER_IDB_VERSION = 2;
export const CHAPTER_IDB_STORE = 'chapters';
export const CROSSREF_IDB_STORE = 'crossRefs';
export const COMMENTARY_IDB_STORE = 'commentaries';
export const BIBLE_OFFLINE_UPDATED_EVENT = 'ga-bible-offline-updated';

let idbPromise: Promise<IDBDatabase | null> | null = null;

export function notifyOfflineLibraryUpdated(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(BIBLE_OFFLINE_UPDATED_EVENT));
  } catch {
    // non-fatal
  }
}

export function openBibleIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (idbPromise) return idbPromise;
  idbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(CHAPTER_IDB_NAME, CHAPTER_IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(CHAPTER_IDB_STORE)) {
          db.createObjectStore(CHAPTER_IDB_STORE);
        }
        if (!db.objectStoreNames.contains(CROSSREF_IDB_STORE)) {
          db.createObjectStore(CROSSREF_IDB_STORE);
        }
        if (!db.objectStoreNames.contains(COMMENTARY_IDB_STORE)) {
          db.createObjectStore(COMMENTARY_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        idbPromise = null;
        resolve(null);
      };
    } catch {
      idbPromise = null;
      resolve(null);
    }
  });
  return idbPromise;
}

export async function idbGetValue<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openBibleIdb();
  if (!db) return null;
  if (!db.objectStoreNames.contains(storeName)) return null;
  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => {
        const val = req.result as T | undefined;
        resolve(val !== undefined ? val : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function idbPutValue(storeName: string, key: string, value: unknown): void {
  void openBibleIdb().then((db) => {
    if (!db || !db.objectStoreNames.contains(storeName)) return;
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value, key);
    } catch {
      // Non-fatal (quota or private browsing restriction)
    }
  });
}

export async function idbPutChapterBatch(
  entries: Array<{ key: string; data: BibleChapterData }>
): Promise<void> {
  if (entries.length === 0) return;
  const db = await openBibleIdb();
  if (!db || !db.objectStoreNames.contains(CHAPTER_IDB_STORE)) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(CHAPTER_IDB_STORE, 'readwrite');
      const store = tx.objectStore(CHAPTER_IDB_STORE);
      for (const entry of entries) {
        store.put(entry.data, entry.key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export type StoredCrossRefRecord = Array<[number, CrossReferenceItem[]]>;

export async function readIdbCrossRefs(
  cacheKey: string
): Promise<Map<number, CrossReferenceItem[]> | null> {
  const rec = await idbGetValue<StoredCrossRefRecord>(CROSSREF_IDB_STORE, cacheKey);
  if (!rec || !Array.isArray(rec) || rec.length === 0) return null;
  const map = new Map<number, CrossReferenceItem[]>();
  for (const pair of rec) {
    if (Array.isArray(pair) && typeof pair[0] === 'number' && Array.isArray(pair[1])) {
      map.set(pair[0], pair[1]);
    }
  }
  return map.size > 0 ? map : null;
}

export function writeIdbCrossRefs(
  cacheKey: string,
  map: Map<number, CrossReferenceItem[]>
): void {
  if (map.size === 0) return;
  const serializable: StoredCrossRefRecord = Array.from(map.entries());
  idbPutValue(CROSSREF_IDB_STORE, cacheKey, serializable);
}

export async function readIdbCommentary(cacheKey: string): Promise<StudyNoteEntry[] | null> {
  const entries = await idbGetValue<StudyNoteEntry[]>(COMMENTARY_IDB_STORE, cacheKey);
  if (!entries || !Array.isArray(entries) || entries.length === 0) return null;
  return entries;
}

export function writeIdbCommentary(cacheKey: string, entries: StudyNoteEntry[]): void {
  if (entries.length === 0) return;
  idbPutValue(COMMENTARY_IDB_STORE, cacheKey, entries);
}

export async function idbPutCommentaryBatch(
  entries: Array<{ key: string; value: unknown }>
): Promise<void> {
  if (entries.length === 0) return;
  const db = await openBibleIdb();
  if (!db || !db.objectStoreNames.contains(COMMENTARY_IDB_STORE)) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(COMMENTARY_IDB_STORE, 'readwrite');
      const store = tx.objectStore(COMMENTARY_IDB_STORE);
      for (const entry of entries) {
        store.put(entry.value, entry.key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function readIdbCatenaVerse<T>(key: string): Promise<T | null> {
  return idbGetValue<T>(COMMENTARY_IDB_STORE, key);
}

export function writeIdbCatenaVerse(key: string, value: unknown): void {
  idbPutValue(COMMENTARY_IDB_STORE, key, value);
}

export interface OfflineCommentarySummary {
  savedChaptersByCommentary: Record<string, number>;
  cachedKeys: Set<string>;
  catenaSavedVerses: number;
}

export async function getOfflineCommentarySummary(): Promise<OfflineCommentarySummary> {
  const savedChaptersByCommentary: Record<string, number> = {};
  const cachedKeys = new Set<string>();
  let catenaSavedVerses = 0;

  const db = await openBibleIdb();
  if (!db || !db.objectStoreNames.contains(COMMENTARY_IDB_STORE)) {
    return { savedChaptersByCommentary, cachedKeys, catenaSavedVerses };
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(COMMENTARY_IDB_STORE, 'readonly');
      const req = tx.objectStore(COMMENTARY_IDB_STORE).openKeyCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve();
          return;
        }
        const key = String(cursor.key);
        cachedKeys.add(key);
        if (key.startsWith('catena|')) {
          catenaSavedVerses++;
        } else {
          const pipeIdx = key.indexOf('|');
          if (pipeIdx > 0) {
            const cid = key.slice(0, pipeIdx);
            savedChaptersByCommentary[cid] = (savedChaptersByCommentary[cid] ?? 0) + 1;
          }
        }
        cursor.continue();
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });

  return { savedChaptersByCommentary, cachedKeys, catenaSavedVerses };
}

export async function findAnyCachedCommentaryForChapter(
  usfm: string,
  chapter: number,
  excludeCommentaryId: string
): Promise<{ commentaryId: string; entries: StudyNoteEntry[] } | null> {
  const db = await openBibleIdb();
  if (!db || !db.objectStoreNames.contains(COMMENTARY_IDB_STORE)) return null;
  const suffix = `|${usfm}|${chapter}`;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(COMMENTARY_IDB_STORE, 'readonly');
      const req = tx.objectStore(COMMENTARY_IDB_STORE).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve(null);
          return;
        }
        const key = String(cursor.key);
        if (key.endsWith(suffix)) {
          const cid = key.split('|')[0];
          const val = cursor.value as StudyNoteEntry[] | undefined;
          if (cid && cid !== excludeCommentaryId && Array.isArray(val) && val.length > 0) {
            resolve({ commentaryId: cid, entries: val });
            return;
          }
        }
        cursor.continue();
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function findAnyCachedChapter(
  usfm: string,
  chapter: number,
  preferredOrder: string[] = ['KJV', 'BSB', 'WEB', 'ASV']
): Promise<BibleChapterData | null> {
  const db = await openBibleIdb();
  if (!db || !db.objectStoreNames.contains(CHAPTER_IDB_STORE)) return null;
  const suffix = `_${usfm}_${chapter}`;
  const matches: BibleChapterData[] = [];
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(CHAPTER_IDB_STORE, 'readonly');
      const req = tx.objectStore(CHAPTER_IDB_STORE).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve();
          return;
        }
        const key = String(cursor.key);
        if (key.endsWith(suffix)) {
          const val = cursor.value as BibleChapterData | undefined;
          if (val && Array.isArray(val.verses) && val.verses.length > 0) {
            matches.push(val);
          }
        }
        cursor.continue();
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  if (matches.length === 0) return null;
  for (const pref of preferredOrder) {
    const found = matches.find((m) => m.versionId === pref);
    if (found) return found;
  }
  return matches[0];
}

export interface OfflineLibraryStats {
  totalChapters: number;
  kjvChapters: number;
  totalKjvChapters: number;
  crossRefChapters: number;
  commentaryChapters: number;
  hasFullKjv: boolean;
  chaptersByVersion: Record<string, number>;
  downloadedVersionIds: string[];
  estimatedPrecisionPercent: number;
  isOnline: boolean;
}

export const TOTAL_CANONICAL_CHAPTERS = KJV_BOOKS.reduce((sum, b) => sum + b.chapters, 0); // 1189
export const TOTAL_OT_CHAPTERS = KJV_BOOKS.filter((b) => b.testament === 'OT').reduce(
  (sum, b) => sum + b.chapters,
  0
); // 929
export const TOTAL_NT_CHAPTERS = KJV_BOOKS.filter((b) => b.testament === 'NT').reduce(
  (sum, b) => sum + b.chapters,
  0
); // 260

export function getExpectedVersionChapters(testamentScope?: 'ALL' | 'OT' | 'NT'): number {
  if (testamentScope === 'OT') return TOTAL_OT_CHAPTERS;
  if (testamentScope === 'NT') return TOTAL_NT_CHAPTERS;
  return TOTAL_CANONICAL_CHAPTERS;
}

export async function getCachedKeysForVersion(versionId: string): Promise<Set<string>> {
  const keys = new Set<string>();
  const prefix = `${versionId.toUpperCase()}_`;
  const db = await openBibleIdb();
  if (!db || !db.objectStoreNames.contains(CHAPTER_IDB_STORE)) return keys;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(CHAPTER_IDB_STORE, 'readonly');
      const req = tx.objectStore(CHAPTER_IDB_STORE).openKeyCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve();
          return;
        }
        const key = String(cursor.key);
        if (key.startsWith(prefix)) keys.add(key);
        cursor.continue();
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  return keys;
}

export async function removeOfflineVersionPack(versionId: string): Promise<number> {
  const prefix = `${versionId.toUpperCase()}_`;
  let removed = 0;
  const db = await openBibleIdb();
  if (db && db.objectStoreNames.contains(CHAPTER_IDB_STORE)) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(CHAPTER_IDB_STORE, 'readwrite');
        const store = tx.objectStore(CHAPTER_IDB_STORE);
        const req = store.openKeyCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return;
          const key = String(cursor.key);
          if (key.startsWith(prefix)) {
            store.delete(cursor.key);
            removed += 1;
          }
          cursor.continue();
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  try {
    const lsPrefix = `ga_bible_ch_v2_${prefix}`;
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(lsPrefix)) toRemove.push(k);
    }
    for (const k of toRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // non-fatal
  }
  notifyOfflineLibraryUpdated();
  return removed;
}

export async function getOfflineLibraryStats(): Promise<OfflineLibraryStats> {
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  const db = await openBibleIdb();
  let totalChapters = 0;
  let crossRefChapters = 0;
  let commentaryChapters = 0;
  const chaptersByVersion: Record<string, number> = {};

  if (db) {
    if (db.objectStoreNames.contains(CHAPTER_IDB_STORE)) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(CHAPTER_IDB_STORE, 'readonly');
          const req = tx.objectStore(CHAPTER_IDB_STORE).openKeyCursor();
          req.onsuccess = () => {
            const cursor = req.result;
            if (!cursor) {
              resolve();
              return;
            }
            totalChapters += 1;
            const key = String(cursor.key);
            const sep = key.indexOf('_');
            if (sep > 0) {
              const ver = key.slice(0, sep);
              chaptersByVersion[ver] = (chaptersByVersion[ver] ?? 0) + 1;
            }
            cursor.continue();
          };
          req.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }

    const countStore = (name: string): Promise<number> => {
      if (!db.objectStoreNames.contains(name)) return Promise.resolve(0);
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(name, 'readonly');
          const req = tx.objectStore(name).count();
          req.onsuccess = () => resolve(Number(req.result || 0));
          req.onerror = () => resolve(0);
        } catch {
          resolve(0);
        }
      });
    };

    [crossRefChapters, commentaryChapters] = await Promise.all([
      countStore(CROSSREF_IDB_STORE),
      countStore(COMMENTARY_IDB_STORE),
    ]);
  }

  const kjvChapters = chaptersByVersion['KJV'] ?? 0;
  const downloadedVersionIds = Object.keys(chaptersByVersion).sort(
    (a, b) => (chaptersByVersion[b] ?? 0) - (chaptersByVersion[a] ?? 0)
  );
  const maxVersionChapters = Math.max(0, ...Object.values(chaptersByVersion));
  const hasFullKjv = kjvChapters >= TOTAL_CANONICAL_CHAPTERS - 10;

  let estimatedPrecisionPercent = 70;
  if (isOnline) {
    estimatedPrecisionPercent = 100;
  } else {
    const chBonus = Math.min(20, Math.round((maxVersionChapters / TOTAL_CANONICAL_CHAPTERS) * 20));
    const studyBonus = Math.min(5, Math.round((commentaryChapters / 40) * 5));
    const refBonus = Math.min(5, Math.round((crossRefChapters / 40) * 5));
    estimatedPrecisionPercent = Math.min(100, 70 + chBonus + studyBonus + refBonus);
  }

  return {
    totalChapters,
    kjvChapters,
    totalKjvChapters: TOTAL_CANONICAL_CHAPTERS,
    crossRefChapters,
    commentaryChapters,
    hasFullKjv,
    chaptersByVersion,
    downloadedVersionIds,
    estimatedPrecisionPercent,
    isOnline,
  };
}

export async function clearOfflineBiblePacks(): Promise<void> {
  const db = await openBibleIdb();
  if (!db) return;
  const stores = [CHAPTER_IDB_STORE, CROSSREF_IDB_STORE, COMMENTARY_IDB_STORE].filter((s) =>
    db.objectStoreNames.contains(s)
  );
  await Promise.all(
    stores.map(
      (name) =>
        new Promise<void>((resolve) => {
          try {
            const tx = db.transaction(name, 'readwrite');
            tx.objectStore(name).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
          } catch {
            resolve();
          }
        })
    )
  );
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && (k.startsWith('ga_bible_ch_v2_') || k === 'ga_bible_ch_idx_v2')) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // non-fatal
  }
  notifyOfflineLibraryUpdated();
}

export type OfflinePackId = 'essentials' | 'new-testament' | 'full' | 'full-kjv';

export interface OfflineDownloadProgress {
  pack: OfflinePackId;
  versionId?: string;
  completed: number;
  total: number;
  currentLabel: string;
  phase: 'downloading' | 'done' | 'cancelled' | 'error';
  message?: string;
}

export const ESSENTIAL_OFFLINE_CHAPTERS: Array<{ book: string; chapter: number }> = [
  { book: '1 Chronicles', chapter: 4 },
  { book: '2 Chronicles', chapter: 7 },
  { book: 'Joel', chapter: 2 },
  { book: 'Genesis', chapter: 1 },
  { book: 'Exodus', chapter: 14 },
  { book: 'Deuteronomy', chapter: 28 },
  { book: 'Joshua', chapter: 1 },
  { book: 'Psalms', chapter: 1 },
  { book: 'Psalms', chapter: 16 },
  { book: 'Psalms', chapter: 23 },
  { book: 'Psalms', chapter: 27 },
  { book: 'Psalms', chapter: 34 },
  { book: 'Psalms', chapter: 37 },
  { book: 'Psalms', chapter: 46 },
  { book: 'Psalms', chapter: 51 },
  { book: 'Psalms', chapter: 55 },
  { book: 'Psalms', chapter: 91 },
  { book: 'Psalms', chapter: 100 },
  { book: 'Psalms', chapter: 103 },
  { book: 'Psalms', chapter: 118 },
  { book: 'Psalms', chapter: 119 },
  { book: 'Psalms', chapter: 121 },
  { book: 'Psalms', chapter: 133 },
  { book: 'Psalms', chapter: 139 },
  { book: 'Psalms', chapter: 150 },
  { book: 'Proverbs', chapter: 3 },
  { book: 'Proverbs', chapter: 16 },
  { book: 'Isaiah', chapter: 26 },
  { book: 'Isaiah', chapter: 40 },
  { book: 'Isaiah', chapter: 41 },
  { book: 'Isaiah', chapter: 53 },
  { book: 'Isaiah', chapter: 54 },
  { book: 'Isaiah', chapter: 60 },
  { book: 'Jeremiah', chapter: 29 },
  { book: 'Jeremiah', chapter: 33 },
  { book: 'Lamentations', chapter: 3 },
  { book: 'Habakkuk', chapter: 3 },
  { book: 'Zechariah', chapter: 4 },
  { book: 'Matthew', chapter: 5 },
  { book: 'Matthew', chapter: 6 },
  { book: 'Matthew', chapter: 7 },
  { book: 'Matthew', chapter: 11 },
  { book: 'Matthew', chapter: 28 },
  { book: 'John', chapter: 1 },
  { book: 'John', chapter: 3 },
  { book: 'John', chapter: 14 },
  { book: 'John', chapter: 15 },
  { book: 'Acts', chapter: 1 },
  { book: 'Acts', chapter: 2 },
  { book: 'Romans', chapter: 8 },
  { book: 'Romans', chapter: 10 },
  { book: 'Romans', chapter: 12 },
  { book: '1 Corinthians', chapter: 13 },
  { book: '1 Corinthians', chapter: 15 },
  { book: '2 Corinthians', chapter: 5 },
  { book: 'Galatians', chapter: 5 },
  { book: 'Ephesians', chapter: 2 },
  { book: 'Ephesians', chapter: 3 },
  { book: 'Ephesians', chapter: 6 },
  { book: 'Philippians', chapter: 4 },
  { book: 'Colossians', chapter: 3 },
  { book: '1 Thessalonians', chapter: 5 },
  { book: '2 Timothy', chapter: 1 },
  { book: 'Hebrews', chapter: 11 },
  { book: 'James', chapter: 1 },
  { book: '1 Peter', chapter: 5 },
  { book: '1 John', chapter: 1 },
  { book: 'Revelation', chapter: 21 },
];

function stripSimpleMarkup(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Downloads full KJV book JSON files via jsDelivr and saves every chapter into IndexedDB.
 * Uses only 27 requests for New Testament or 66 requests for the ENTIRE Bible.
 */
export async function downloadKjvBooksPack(
  pack: 'new-testament' | 'full' | 'full-kjv',
  onProgress: (p: OfflineDownloadProgress) => void,
  signal?: AbortSignal
): Promise<OfflineDownloadProgress> {
  const books =
    pack === 'new-testament'
      ? KJV_BOOKS.filter((b) => b.testament === 'NT')
      : KJV_BOOKS;

  let completed = 0;
  let failedBooks = 0;
  const total = books.length;
  const BATCH_SIZE = 4;

  for (let i = 0; i < books.length; i += BATCH_SIZE) {
    if (signal?.aborted) {
      const done: OfflineDownloadProgress = {
        pack,
        versionId: 'KJV',
        completed,
        total,
        currentLabel: 'Download paused',
        phase: 'cancelled',
        message: `Saved ${completed} of ${total} books before stopping.`,
      };
      onProgress(done);
      notifyOfflineLibraryUpdated();
      return done;
    }
    const batch = books.slice(i, i + BATCH_SIZE);
    onProgress({
      pack,
      versionId: 'KJV',
      completed,
      total,
      currentLabel: `Downloading KJV: ${batch.map((b) => b.name).join(', ')}...`,
      phase: 'downloading',
    });

    await Promise.all(
      batch.map(async (book) => {
        try {
          const res = await fetch(buildKjvBookUrl(book.fileKey), {
            signal,
            headers: { Accept: 'application/json' },
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = (await res.json()) as {
            chapters?: Array<{ chapter: string; verses: Array<{ verse: string; text: string }> }>;
          };
          if (!Array.isArray(data?.chapters)) throw new Error('Invalid book JSON');
          const entries: Array<{ key: string; data: BibleChapterData }> = [];
          for (const chObj of data.chapters) {
            const chNum = Number.parseInt(chObj.chapter, 10);
            if (!Number.isFinite(chNum) || !Array.isArray(chObj.verses)) continue;
            const verses = chObj.verses
              .map((v) => ({
                verse: Number.parseInt(v.verse, 10),
                text: stripSimpleMarkup(String(v.text ?? '')),
              }))
              .filter((v) => Number.isFinite(v.verse) && v.text.length > 0);
            if (verses.length === 0) continue;
            entries.push({
              key: `KJV_${book.usfm}_${chNum}`,
              data: {
                versionId: 'KJV',
                book: book.name,
                chapter: chNum,
                verses,
                source: 'KJV Offline Pack',
              },
            });
          }
          await idbPutChapterBatch(entries);
        } catch (err) {
          if (signal?.aborted) return;
          failedBooks += 1;
          console.warn(`Offline pack book "${book.name}" failed:`, err);
        } finally {
          completed += 1;
        }
      })
    );
  }

  notifyOfflineLibraryUpdated();

  if (signal?.aborted) {
    const cancelled: OfflineDownloadProgress = {
      pack,
      versionId: 'KJV',
      completed,
      total,
      currentLabel: 'Download stopped',
      phase: 'cancelled',
      message: `Saved ${completed - failedBooks} of ${total} books.`,
    };
    onProgress(cancelled);
    return cancelled;
  }

  const label = pack === 'new-testament' ? 'KJV New Testament (27 books)' : 'Full KJV Bible (66 books)';
  const finalProgress: OfflineDownloadProgress = {
    pack,
    versionId: 'KJV',
    completed: total,
    total,
    currentLabel: label,
    phase: failedBooks >= total ? 'error' : 'done',
    message:
      failedBooks === 0
        ? `${label} saved offline! Reading & search now work offline with full KJV precision.`
        : failedBooks < total
          ? `Saved ${total - failedBooks} of ${total} books offline (${failedBooks} skipped due to network). Tap again to finish.`
          : 'Could not download right now. Check your connection and try again.',
  };
  onProgress(finalProgress);
  return finalProgress;
}
