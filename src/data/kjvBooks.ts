export type Testament = 'OT' | 'NT';

export interface KjvBookMeta {
  name: string;
  fileKey: string;
  testament: Testament;
  chapters: number;
  aliases: string[];
}

export const KJV_BOOKS: KjvBookMeta[] = [
  // Old Testament (39 books)
  { name: 'Genesis', fileKey: 'Genesis', testament: 'OT', chapters: 50, aliases: ['gen', 'ge', 'gn'] },
  { name: 'Exodus', fileKey: 'Exodus', testament: 'OT', chapters: 40, aliases: ['exod', 'ex', 'exo'] },
  { name: 'Leviticus', fileKey: 'Leviticus', testament: 'OT', chapters: 27, aliases: ['lev', 'le', 'lv'] },
  { name: 'Numbers', fileKey: 'Numbers', testament: 'OT', chapters: 36, aliases: ['num', 'nu', 'nm', 'nb'] },
  { name: 'Deuteronomy', fileKey: 'Deuteronomy', testament: 'OT', chapters: 34, aliases: ['deut', 'de', 'dt'] },
  { name: 'Joshua', fileKey: 'Joshua', testament: 'OT', chapters: 24, aliases: ['josh', 'jos', 'jsh'] },
  { name: 'Judges', fileKey: 'Judges', testament: 'OT', chapters: 21, aliases: ['judg', 'jdg', 'jg', 'jdgs'] },
  { name: 'Ruth', fileKey: 'Ruth', testament: 'OT', chapters: 4, aliases: ['rth', 'ru'] },
  { name: '1 Samuel', fileKey: '1Samuel', testament: 'OT', chapters: 31, aliases: ['1sam', '1sa', '1s', 'isam'] },
  { name: '2 Samuel', fileKey: '2Samuel', testament: 'OT', chapters: 24, aliases: ['2sam', '2sa', '2s', 'iisam'] },
  { name: '1 Kings', fileKey: '1Kings', testament: 'OT', chapters: 22, aliases: ['1kgs', '1ki', '1k', 'ikgs'] },
  { name: '2 Kings', fileKey: '2Kings', testament: 'OT', chapters: 25, aliases: ['2kgs', '2ki', '2k', 'iikgs'] },
  { name: '1 Chronicles', fileKey: '1Chronicles', testament: 'OT', chapters: 29, aliases: ['1chron', '1chr', '1ch', '1chrons'] },
  { name: '2 Chronicles', fileKey: '2Chronicles', testament: 'OT', chapters: 36, aliases: ['2chron', '2chr', '2ch', '2chrons'] },
  { name: 'Ezra', fileKey: 'Ezra', testament: 'OT', chapters: 10, aliases: ['ezr'] },
  { name: 'Nehemiah', fileKey: 'Nehemiah', testament: 'OT', chapters: 13, aliases: ['neh', 'ne'] },
  { name: 'Esther', fileKey: 'Esther', testament: 'OT', chapters: 10, aliases: ['est', 'esth', 'es'] },
  { name: 'Job', fileKey: 'Job', testament: 'OT', chapters: 42, aliases: ['jb'] },
  { name: 'Psalms', fileKey: 'Psalms', testament: 'OT', chapters: 150, aliases: ['psalm', 'psa', 'ps', 'psm', 'pss'] },
  { name: 'Proverbs', fileKey: 'Proverbs', testament: 'OT', chapters: 31, aliases: ['prov', 'pro', 'prv', 'pr'] },
  { name: 'Ecclesiastes', fileKey: 'Ecclesiastes', testament: 'OT', chapters: 12, aliases: ['eccl', 'ecc', 'eccles', 'ec'] },
  { name: 'Song of Solomon', fileKey: 'SongofSolomon', testament: 'OT', chapters: 8, aliases: ['song', 'sos', 'so', 'cant'] },
  { name: 'Isaiah', fileKey: 'Isaiah', testament: 'OT', chapters: 66, aliases: ['isa', 'is'] },
  { name: 'Jeremiah', fileKey: 'Jeremiah', testament: 'OT', chapters: 52, aliases: ['jer', 'je', 'jr'] },
  { name: 'Lamentations', fileKey: 'Lamentations', testament: 'OT', chapters: 5, aliases: ['lam', 'la'] },
  { name: 'Ezekiel', fileKey: 'Ezekiel', testament: 'OT', chapters: 48, aliases: ['ezek', 'eze', 'ezk'] },
  { name: 'Daniel', fileKey: 'Daniel', testament: 'OT', chapters: 12, aliases: ['dan', 'da', 'dn'] },
  { name: 'Hosea', fileKey: 'Hosea', testament: 'OT', chapters: 14, aliases: ['hos', 'ho'] },
  { name: 'Joel', fileKey: 'Joel', testament: 'OT', chapters: 3, aliases: ['jl'] },
  { name: 'Amos', fileKey: 'Amos', testament: 'OT', chapters: 9, aliases: ['am'] },
  { name: 'Obadiah', fileKey: 'Obadiah', testament: 'OT', chapters: 1, aliases: ['obad', 'ob'] },
  { name: 'Jonah', fileKey: 'Jonah', testament: 'OT', chapters: 4, aliases: ['jon', 'jnh'] },
  { name: 'Micah', fileKey: 'Micah', testament: 'OT', chapters: 7, aliases: ['mic', 'mc'] },
  { name: 'Nahum', fileKey: 'Nahum', testament: 'OT', chapters: 3, aliases: ['nah', 'na'] },
  { name: 'Habakkuk', fileKey: 'Habakkuk', testament: 'OT', chapters: 3, aliases: ['hab', 'hb'] },
  { name: 'Zephaniah', fileKey: 'Zephaniah', testament: 'OT', chapters: 3, aliases: ['zeph', 'zep', 'zp'] },
  { name: 'Haggai', fileKey: 'Haggai', testament: 'OT', chapters: 2, aliases: ['hag', 'hg'] },
  { name: 'Zechariah', fileKey: 'Zechariah', testament: 'OT', chapters: 14, aliases: ['zech', 'zec', 'zc'] },
  { name: 'Malachi', fileKey: 'Malachi', testament: 'OT', chapters: 4, aliases: ['mal', 'ml'] },

  // New Testament (27 books)
  { name: 'Matthew', fileKey: 'Matthew', testament: 'NT', chapters: 28, aliases: ['matt', 'mt', 'mat'] },
  { name: 'Mark', fileKey: 'Mark', testament: 'NT', chapters: 16, aliases: ['mk', 'mrk', 'mr'] },
  { name: 'Luke', fileKey: 'Luke', testament: 'NT', chapters: 24, aliases: ['lk', 'luk', 'lu'] },
  { name: 'John', fileKey: 'John', testament: 'NT', chapters: 21, aliases: ['jn', 'jhn', 'joh'] },
  { name: 'Acts', fileKey: 'Acts', testament: 'NT', chapters: 28, aliases: ['act', 'ac'] },
  { name: 'Romans', fileKey: 'Romans', testament: 'NT', chapters: 16, aliases: ['rom', 'ro', 'rm'] },
  { name: '1 Corinthians', fileKey: '1Corinthians', testament: 'NT', chapters: 16, aliases: ['1cor', '1co', 'icor'] },
  { name: '2 Corinthians', fileKey: '2Corinthians', testament: 'NT', chapters: 13, aliases: ['2cor', '2co', 'iicor'] },
  { name: 'Galatians', fileKey: 'Galatians', testament: 'NT', chapters: 6, aliases: ['gal', 'ga'] },
  { name: 'Ephesians', fileKey: 'Ephesians', testament: 'NT', chapters: 6, aliases: ['eph', 'ephes', 'ep'] },
  { name: 'Philippians', fileKey: 'Philippians', testament: 'NT', chapters: 4, aliases: ['phil', 'php', 'pp'] },
  { name: 'Colossians', fileKey: 'Colossians', testament: 'NT', chapters: 4, aliases: ['col', 'co'] },
  { name: '1 Thessalonians', fileKey: '1Thessalonians', testament: 'NT', chapters: 5, aliases: ['1thess', '1thes', '1th'] },
  { name: '2 Thessalonians', fileKey: '2Thessalonians', testament: 'NT', chapters: 3, aliases: ['2thess', '2thes', '2th'] },
  { name: '1 Timothy', fileKey: '1Timothy', testament: 'NT', chapters: 6, aliases: ['1tim', '1ti', '1tm'] },
  { name: '2 Timothy', fileKey: '2Timothy', testament: 'NT', chapters: 4, aliases: ['2tim', '2ti', '2tm'] },
  { name: 'Titus', fileKey: 'Titus', testament: 'NT', chapters: 3, aliases: ['tit', 'ti'] },
  { name: 'Philemon', fileKey: 'Philemon', testament: 'NT', chapters: 1, aliases: ['phlm', 'phm', 'pm'] },
  { name: 'Hebrews', fileKey: 'Hebrews', testament: 'NT', chapters: 13, aliases: ['heb', 'he'] },
  { name: 'James', fileKey: 'James', testament: 'NT', chapters: 5, aliases: ['jas', 'jm', 'jam'] },
  { name: '1 Peter', fileKey: '1Peter', testament: 'NT', chapters: 5, aliases: ['1pet', '1pe', '1pt', '1p'] },
  { name: '2 Peter', fileKey: '2Peter', testament: 'NT', chapters: 3, aliases: ['2pet', '2pe', '2pt', '2p'] },
  { name: '1 John', fileKey: '1John', testament: 'NT', chapters: 5, aliases: ['1jn', '1jhn', '1jo', '1j'] },
  { name: '2 John', fileKey: '2John', testament: 'NT', chapters: 1, aliases: ['2jn', '2jhn', '2jo', '2j'] },
  { name: '3 John', fileKey: '3John', testament: 'NT', chapters: 1, aliases: ['3jn', '3jhn', '3jo', '3j'] },
  { name: 'Jude', fileKey: 'Jude', testament: 'NT', chapters: 1, aliases: ['jud', 'jd'] },
  { name: 'Revelation', fileKey: 'Revelation', testament: 'NT', chapters: 22, aliases: ['rev', 're', 'rv'] },
];

export const KJV_BOOK_MAP = new Map<string, KjvBookMeta>(
  KJV_BOOKS.map((book) => [book.name.toLowerCase(), book])
);

export function getBookMeta(bookName: string): KjvBookMeta | undefined {
  return KJV_BOOK_MAP.get(bookName.trim().toLowerCase());
}

export function buildKjvBookUrl(fileKey: string): string {
  return `https://cdn.jsdelivr.net/gh/aruljohn/Bible-kjv@master/${fileKey}.json`;
}

export interface ParsedScriptureLocation {
  book: string;
  chapter: number;
  verse?: number;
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

  const match = cleaned.match(/^([1-3]?\s*[A-Za-z][A-Za-z\s.]*?)(?:\s+(\d+)(?:\s*:\s*(\d+))?(?:-\d+)?)?$/);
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

  return { book: found.name, chapter, verse };
}

export function buildBibleHash(book: string, chapter: number, verse?: number): string {
  const ref = verse ? `${book} ${chapter}:${verse}` : `${book} ${chapter}`;
  return `#bible?ref=${encodeURIComponent(ref)}`;
}
