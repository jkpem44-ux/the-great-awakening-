export type Testament = 'OT' | 'NT';

export interface KjvBookMeta {
  num: number; // Canonical Protestant book number (1–66)
  name: string;
  fileKey: string;
  usfm: string; // Standard USFM 3-letter code for HelloAO / OpenBible
  slug: string; // URL slug for Midvash API
  testament: Testament;
  chapters: number;
  aliases: string[];
}

export const KJV_BOOKS: KjvBookMeta[] = [
  // Old Testament (39 books)
  { num: 1, name: 'Genesis', fileKey: 'Genesis', usfm: 'GEN', slug: 'genesis', testament: 'OT', chapters: 50, aliases: ['gen', 'ge', 'gn'] },
  { num: 2, name: 'Exodus', fileKey: 'Exodus', usfm: 'EXO', slug: 'exodus', testament: 'OT', chapters: 40, aliases: ['exod', 'ex', 'exo'] },
  { num: 3, name: 'Leviticus', fileKey: 'Leviticus', usfm: 'LEV', slug: 'leviticus', testament: 'OT', chapters: 27, aliases: ['lev', 'le', 'lv'] },
  { num: 4, name: 'Numbers', fileKey: 'Numbers', usfm: 'NUM', slug: 'numbers', testament: 'OT', chapters: 36, aliases: ['num', 'nu', 'nm', 'nb'] },
  { num: 5, name: 'Deuteronomy', fileKey: 'Deuteronomy', usfm: 'DEU', slug: 'deuteronomy', testament: 'OT', chapters: 34, aliases: ['deut', 'de', 'dt'] },
  { num: 6, name: 'Joshua', fileKey: 'Joshua', usfm: 'JOS', slug: 'joshua', testament: 'OT', chapters: 24, aliases: ['josh', 'jos', 'jsh'] },
  { num: 7, name: 'Judges', fileKey: 'Judges', usfm: 'JDG', slug: 'judges', testament: 'OT', chapters: 21, aliases: ['judg', 'jdg', 'jg', 'jdgs'] },
  { num: 8, name: 'Ruth', fileKey: 'Ruth', usfm: 'RUT', slug: 'ruth', testament: 'OT', chapters: 4, aliases: ['rth', 'ru'] },
  { num: 9, name: '1 Samuel', fileKey: '1Samuel', usfm: '1SA', slug: '1-samuel', testament: 'OT', chapters: 31, aliases: ['1sam', '1sa', '1s', 'isam'] },
  { num: 10, name: '2 Samuel', fileKey: '2Samuel', usfm: '2SA', slug: '2-samuel', testament: 'OT', chapters: 24, aliases: ['2sam', '2sa', '2s', 'iisam'] },
  { num: 11, name: '1 Kings', fileKey: '1Kings', usfm: '1KI', slug: '1-kings', testament: 'OT', chapters: 22, aliases: ['1kgs', '1ki', '1k', 'ikgs'] },
  { num: 12, name: '2 Kings', fileKey: '2Kings', usfm: '2KI', slug: '2-kings', testament: 'OT', chapters: 25, aliases: ['2kgs', '2ki', '2k', 'iikgs'] },
  { num: 13, name: '1 Chronicles', fileKey: '1Chronicles', usfm: '1CH', slug: '1-chronicles', testament: 'OT', chapters: 29, aliases: ['1chron', '1chr', '1ch', '1chrons'] },
  { num: 14, name: '2 Chronicles', fileKey: '2Chronicles', usfm: '2CH', slug: '2-chronicles', testament: 'OT', chapters: 36, aliases: ['2chron', '2chr', '2ch', '2chrons'] },
  { num: 15, name: 'Ezra', fileKey: 'Ezra', usfm: 'EZR', slug: 'ezra', testament: 'OT', chapters: 10, aliases: ['ezr'] },
  { num: 16, name: 'Nehemiah', fileKey: 'Nehemiah', usfm: 'NEH', slug: 'nehemiah', testament: 'OT', chapters: 13, aliases: ['neh', 'ne'] },
  { num: 17, name: 'Esther', fileKey: 'Esther', usfm: 'EST', slug: 'esther', testament: 'OT', chapters: 10, aliases: ['est', 'esth', 'es'] },
  { num: 18, name: 'Job', fileKey: 'Job', usfm: 'JOB', slug: 'job', testament: 'OT', chapters: 42, aliases: ['jb'] },
  { num: 19, name: 'Psalms', fileKey: 'Psalms', usfm: 'PSA', slug: 'psalms', testament: 'OT', chapters: 150, aliases: ['psalm', 'psa', 'ps', 'psm', 'pss'] },
  { num: 20, name: 'Proverbs', fileKey: 'Proverbs', usfm: 'PRO', slug: 'proverbs', testament: 'OT', chapters: 31, aliases: ['prov', 'pro', 'prv', 'pr'] },
  { num: 21, name: 'Ecclesiastes', fileKey: 'Ecclesiastes', usfm: 'ECC', slug: 'ecclesiastes', testament: 'OT', chapters: 12, aliases: ['eccl', 'ecc', 'eccles', 'ec'] },
  { num: 22, name: 'Song of Solomon', fileKey: 'SongofSolomon', usfm: 'SNG', slug: 'song-of-solomon', testament: 'OT', chapters: 8, aliases: ['song', 'sos', 'so', 'cant', 'songofsongs'] },
  { num: 23, name: 'Isaiah', fileKey: 'Isaiah', usfm: 'ISA', slug: 'isaiah', testament: 'OT', chapters: 66, aliases: ['isa', 'is'] },
  { num: 24, name: 'Jeremiah', fileKey: 'Jeremiah', usfm: 'JER', slug: 'jeremiah', testament: 'OT', chapters: 52, aliases: ['jer', 'je', 'jr'] },
  { num: 25, name: 'Lamentations', fileKey: 'Lamentations', usfm: 'LAM', slug: 'lamentations', testament: 'OT', chapters: 5, aliases: ['lam', 'la'] },
  { num: 26, name: 'Ezekiel', fileKey: 'Ezekiel', usfm: 'EZK', slug: 'ezekiel', testament: 'OT', chapters: 48, aliases: ['ezek', 'eze', 'ezk'] },
  { num: 27, name: 'Daniel', fileKey: 'Daniel', usfm: 'DAN', slug: 'daniel', testament: 'OT', chapters: 12, aliases: ['dan', 'da', 'dn'] },
  { num: 28, name: 'Hosea', fileKey: 'Hosea', usfm: 'HOS', slug: 'hosea', testament: 'OT', chapters: 14, aliases: ['hos', 'ho'] },
  { num: 29, name: 'Joel', fileKey: 'Joel', usfm: 'JOL', slug: 'joel', testament: 'OT', chapters: 3, aliases: ['jl'] },
  { num: 30, name: 'Amos', fileKey: 'Amos', usfm: 'AMO', slug: 'amos', testament: 'OT', chapters: 9, aliases: ['am'] },
  { num: 31, name: 'Obadiah', fileKey: 'Obadiah', usfm: 'OBA', slug: 'obadiah', testament: 'OT', chapters: 1, aliases: ['obad', 'ob'] },
  { num: 32, name: 'Jonah', fileKey: 'Jonah', usfm: 'JON', slug: 'jonah', testament: 'OT', chapters: 4, aliases: ['jon', 'jnh'] },
  { num: 33, name: 'Micah', fileKey: 'Micah', usfm: 'MIC', slug: 'micah', testament: 'OT', chapters: 7, aliases: ['mic', 'mc'] },
  { num: 34, name: 'Nahum', fileKey: 'Nahum', usfm: 'NAM', slug: 'nahum', testament: 'OT', chapters: 3, aliases: ['nah', 'na'] },
  { num: 35, name: 'Habakkuk', fileKey: 'Habakkuk', usfm: 'HAB', slug: 'habakkuk', testament: 'OT', chapters: 3, aliases: ['hab', 'hb'] },
  { num: 36, name: 'Zephaniah', fileKey: 'Zephaniah', usfm: 'ZEP', slug: 'zephaniah', testament: 'OT', chapters: 3, aliases: ['zeph', 'zep', 'zp'] },
  { num: 37, name: 'Haggai', fileKey: 'Haggai', usfm: 'HAG', slug: 'haggai', testament: 'OT', chapters: 2, aliases: ['hag', 'hg'] },
  { num: 38, name: 'Zechariah', fileKey: 'Zechariah', usfm: 'ZEC', slug: 'zechariah', testament: 'OT', chapters: 14, aliases: ['zech', 'zec', 'zc'] },
  { num: 39, name: 'Malachi', fileKey: 'Malachi', usfm: 'MAL', slug: 'malachi', testament: 'OT', chapters: 4, aliases: ['mal', 'ml'] },

  // New Testament (27 books)
  { num: 40, name: 'Matthew', fileKey: 'Matthew', usfm: 'MAT', slug: 'matthew', testament: 'NT', chapters: 28, aliases: ['matt', 'mt', 'mat'] },
  { num: 41, name: 'Mark', fileKey: 'Mark', usfm: 'MRK', slug: 'mark', testament: 'NT', chapters: 16, aliases: ['mk', 'mrk', 'mr'] },
  { num: 42, name: 'Luke', fileKey: 'Luke', usfm: 'LUK', slug: 'luke', testament: 'NT', chapters: 24, aliases: ['lk', 'luk', 'lu'] },
  { num: 43, name: 'John', fileKey: 'John', usfm: 'JHN', slug: 'john', testament: 'NT', chapters: 21, aliases: ['jn', 'jhn', 'joh'] },
  { num: 44, name: 'Acts', fileKey: 'Acts', usfm: 'ACT', slug: 'acts', testament: 'NT', chapters: 28, aliases: ['act', 'ac'] },
  { num: 45, name: 'Romans', fileKey: 'Romans', usfm: 'ROM', slug: 'romans', testament: 'NT', chapters: 16, aliases: ['rom', 'ro', 'rm'] },
  { num: 46, name: '1 Corinthians', fileKey: '1Corinthians', usfm: '1CO', slug: '1-corinthians', testament: 'NT', chapters: 16, aliases: ['1cor', '1co', 'icor'] },
  { num: 47, name: '2 Corinthians', fileKey: '2Corinthians', usfm: '2CO', slug: '2-corinthians', testament: 'NT', chapters: 13, aliases: ['2cor', '2co', 'iicor'] },
  { num: 48, name: 'Galatians', fileKey: 'Galatians', usfm: 'GAL', slug: 'galatians', testament: 'NT', chapters: 6, aliases: ['gal', 'ga'] },
  { num: 49, name: 'Ephesians', fileKey: 'Ephesians', usfm: 'EPH', slug: 'ephesians', testament: 'NT', chapters: 6, aliases: ['eph', 'ephes', 'ep'] },
  { num: 50, name: 'Philippians', fileKey: 'Philippians', usfm: 'PHP', slug: 'philippians', testament: 'NT', chapters: 4, aliases: ['phil', 'php', 'pp'] },
  { num: 51, name: 'Colossians', fileKey: 'Colossians', usfm: 'COL', slug: 'colossians', testament: 'NT', chapters: 4, aliases: ['col', 'co'] },
  { num: 52, name: '1 Thessalonians', fileKey: '1Thessalonians', usfm: '1TH', slug: '1-thessalonians', testament: 'NT', chapters: 5, aliases: ['1thess', '1thes', '1th'] },
  { num: 53, name: '2 Thessalonians', fileKey: '2Thessalonians', usfm: '2TH', slug: '2-thessalonians', testament: 'NT', chapters: 3, aliases: ['2thess', '2thes', '2th'] },
  { num: 54, name: '1 Timothy', fileKey: '1Timothy', usfm: '1TI', slug: '1-timothy', testament: 'NT', chapters: 6, aliases: ['1tim', '1ti', '1tm'] },
  { num: 55, name: '2 Timothy', fileKey: '2Timothy', usfm: '2TI', slug: '2-timothy', testament: 'NT', chapters: 4, aliases: ['2tim', '2ti', '2tm'] },
  { num: 56, name: 'Titus', fileKey: 'Titus', usfm: 'TIT', slug: 'titus', testament: 'NT', chapters: 3, aliases: ['tit', 'ti'] },
  { num: 57, name: 'Philemon', fileKey: 'Philemon', usfm: 'PHM', slug: 'philemon', testament: 'NT', chapters: 1, aliases: ['phlm', 'phm', 'pm'] },
  { num: 58, name: 'Hebrews', fileKey: 'Hebrews', usfm: 'HEB', slug: 'hebrews', testament: 'NT', chapters: 13, aliases: ['heb', 'he'] },
  { num: 59, name: 'James', fileKey: 'James', usfm: 'JAS', slug: 'james', testament: 'NT', chapters: 5, aliases: ['jas', 'jm', 'jam'] },
  { num: 60, name: '1 Peter', fileKey: '1Peter', usfm: '1PE', slug: '1-peter', testament: 'NT', chapters: 5, aliases: ['1pet', '1pe', '1pt', '1p'] },
  { num: 61, name: '2 Peter', fileKey: '2Peter', usfm: '2PE', slug: '2-peter', testament: 'NT', chapters: 3, aliases: ['2pet', '2pe', '2pt', '2p'] },
  { num: 62, name: '1 John', fileKey: '1John', usfm: '1JN', slug: '1-john', testament: 'NT', chapters: 5, aliases: ['1jn', '1jhn', '1jo', '1j'] },
  { num: 63, name: '2 John', fileKey: '2John', usfm: '2JN', slug: '2-john', testament: 'NT', chapters: 1, aliases: ['2jn', '2jhn', '2jo', '2j'] },
  { num: 64, name: '3 John', fileKey: '3John', usfm: '3JN', slug: '3-john', testament: 'NT', chapters: 1, aliases: ['3jn', '3jhn', '3jo', '3j'] },
  { num: 65, name: 'Jude', fileKey: 'Jude', usfm: 'JUD', slug: 'jude', testament: 'NT', chapters: 1, aliases: ['jud', 'jd'] },
  { num: 66, name: 'Revelation', fileKey: 'Revelation', usfm: 'REV', slug: 'revelation', testament: 'NT', chapters: 22, aliases: ['rev', 're', 'rv'] },
];

export const KJV_BOOK_MAP = new Map<string, KjvBookMeta>(
  KJV_BOOKS.map((book) => [book.name.toLowerCase(), book])
);

const KJV_BOOK_BY_NUM = new Map<number, KjvBookMeta>(KJV_BOOKS.map((book) => [book.num, book]));
const KJV_BOOK_BY_USFM = new Map<string, KjvBookMeta>(KJV_BOOKS.map((book) => [book.usfm, book]));

export function getBookMeta(bookName: string): KjvBookMeta | undefined {
  return KJV_BOOK_MAP.get(bookName.trim().toLowerCase());
}

export function getBookByNum(num: number): KjvBookMeta | undefined {
  return KJV_BOOK_BY_NUM.get(num);
}

export function getBookByUsfm(usfm: string): KjvBookMeta | undefined {
  return KJV_BOOK_BY_USFM.get(usfm.trim().toUpperCase());
}

export function buildKjvBookUrl(fileKey: string): string {
  return `https://cdn.jsdelivr.net/gh/aruljohn/Bible-kjv@master/${fileKey}.json`;
}

export interface ParsedScriptureLocation {
  book: string;
  chapter: number;
  verse?: number;
  endVerse?: number;
}

/**
 * Parses human scripture references like "1 Chronicles 4:10", "Joel 2:28",
 * "Ephesians 6:10–13", "Ps 23", or "John 3:16 (KJV)" into a canonical location.
 */
export function parseScriptureReference(raw: string): ParsedScriptureLocation | null {
  const cleaned = raw
    .replace(/\([^)]*\)/g, '')
    .replace(/[–—]/g, '-')
    .trim();
  if (!cleaned) return null;

  const match = cleaned.match(
    /^([1-3]?\s*[A-Za-z][A-Za-z\s.]*?)(?:\s+(\d+)(?:\s*:\s*(\d+))?(?:\s*-\s*(\d+))?)?$/
  );
  if (!match) return null;

  const rawBook = match[1].replace(/\./g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const compactBook = rawBook.replace(/\s+/g, '');

  const found = KJV_BOOKS.find(
    (b) =>
      b.name.toLowerCase() === rawBook ||
      b.name.toLowerCase().replace(/\s+/g, '') === compactBook ||
      b.aliases.includes(compactBook) ||
      b.aliases.includes(rawBook)
  );
  if (!found) return null;

  const parsedChapter = match[2] ? Number.parseInt(match[2], 10) : 1;
  const chapter =
    Number.isFinite(parsedChapter) && parsedChapter >= 1
      ? Math.min(parsedChapter, found.chapters)
      : 1;

  const parsedVerse = match[3] ? Number.parseInt(match[3], 10) : undefined;
  const verse =
    parsedVerse !== undefined && Number.isFinite(parsedVerse) && parsedVerse >= 1
      ? parsedVerse
      : undefined;

  const parsedEnd = match[4] ? Number.parseInt(match[4], 10) : undefined;
  const endVerse =
    verse !== undefined && parsedEnd !== undefined && Number.isFinite(parsedEnd) && parsedEnd > verse
      ? parsedEnd
      : undefined;

  return { book: found.name, chapter, verse, endVerse };
}

/**
 * Formats an array of selected verse numbers into compact human notation,
 * e.g. [16] -> "John 3:16", [16, 17, 18] -> "John 3:16–18", [16, 18, 19] -> "John 3:16, 18–19".
 */
export function formatVerseSelectionRef(book: string, chapter: number, verses: number[]): string {
  const unique = Array.from(new Set(verses.filter((n) => Number.isFinite(n) && n >= 1))).sort(
    (a, b) => a - b
  );
  if (unique.length === 0) return `${book} ${chapter}`;

  const parts: string[] = [];
  let start = unique[0];
  let end = unique[0];

  for (let i = 1; i < unique.length; i += 1) {
    if (unique[i] === end + 1) {
      end = unique[i];
    } else {
      parts.push(start === end ? `${start}` : `${start}–${end}`);
      start = unique[i];
      end = unique[i];
    }
  }
  parts.push(start === end ? `${start}` : `${start}–${end}`);
  return `${book} ${chapter}:${parts.join(', ')}`;
}

export function buildBibleHash(book: string, chapter: number, verse?: number): string {
  const ref = verse ? `${book} ${chapter}:${verse}` : `${book} ${chapter}`;
  return `#bible?ref=${encodeURIComponent(ref)}`;
}
