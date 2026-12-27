import { buildKjvBookUrl, getBookMeta } from '../data/kjvBooks';

export interface KjvVerse {
  verse: string;
  text: string;
}

export interface KjvChapter {
  chapter: string;
  verses: KjvVerse[];
}

export interface KjvBookData {
  book: string;
  chapters: KjvChapter[];
}

const BOOK_CACHE_PREFIX = 'ga_kjv_book_v1_';
const memoryCache = new Map<string, KjvBookData>();

function readCachedBook(fileKey: string): KjvBookData | null {
  if (memoryCache.has(fileKey)) {
    return memoryCache.get(fileKey) ?? null;
  }
  try {
    const raw = window.localStorage.getItem(`${BOOK_CACHE_PREFIX}${fileKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as KjvBookData;
    if (!parsed || !Array.isArray(parsed.chapters)) return null;
    memoryCache.set(fileKey, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedBook(fileKey: string, data: KjvBookData): void {
  memoryCache.set(fileKey, data);
  try {
    window.localStorage.setItem(`${BOOK_CACHE_PREFIX}${fileKey}`, JSON.stringify(data));
  } catch {
    // Graceful fallback when device storage is full (keeps in-memory cache active)
  }
}

export async function fetchKjvBook(bookName: string): Promise<KjvBookData> {
  const meta = getBookMeta(bookName);
  if (!meta) {
    throw new Error(`Unknown Bible book: ${bookName}`);
  }

  const cached = readCachedBook(meta.fileKey);
  if (cached) {
    return cached;
  }

  const response = await fetch(buildKjvBookUrl(meta.fileKey));
  if (!response.ok) {
    throw new Error('Could not load this Bible book right now. Please check your internet connection and try again.');
  }

  const data = (await response.json()) as KjvBookData;
  if (!data || !Array.isArray(data.chapters)) {
    throw new Error('The Bible text could not be read properly. Please try again.');
  }

  const normalized: KjvBookData = {
    book: meta.name,
    chapters: data.chapters,
  };
  writeCachedBook(meta.fileKey, normalized);
  return normalized;
}
