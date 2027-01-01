import type { DevotionInput, DevotionRecord } from '../lib/devotionsService';

export type ScreeningStatus = 'unique' | 'exact_duplicate' | 'same_theme_variant';

export interface ThemeVariantMatch {
  existing: DevotionRecord;
  matchReasons: string[];
  differences: string[];
  bodySimilarity: number;
}

export interface DevotionScreeningResult {
  status: ScreeningStatus;
  exactMatch: DevotionRecord | null;
  exactReason: string | null;
  bodySimilarity: number;
  variants: ThemeVariantMatch[];
}

export interface DevotionEditionInfo {
  groupSize: number;
  editionNumber: number;
  sharedBasis: 'title' | 'scripture' | 'title_and_scripture';
  peerIds: string[];
}

export interface DevotionMonthFolder {
  monthKey: string;
  monthLabel: string;
  items: DevotionRecord[];
  readyCount: number;
}

export interface DevotionYearCluster {
  yearKey: string;
  yearLabel: string;
  isDated: boolean;
  totalCount: number;
  readyCount: number;
  months: DevotionMonthFolder[];
}

const FULL_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

/**
 * Normalizes any text (titles, scriptures, preachers, bodies) for reliable
 * comparison regardless of fancy Unicode styling, quotes, dashes, or spacing.
 */
export function normalizeForMatch(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/[\u2018\u2019\u201C\u201D]/g, "'")
    .replace(/^#+\s*/gm, '')
    .replace(/[^a-z0-9\s:-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Compact alphanumeric key for strict theme/scripture matching
 * (e.g. "Ephesians 6:10–13" and "ephesians 6:10-13" produce the exact same key).
 */
export function normalizeKey(value: string): string {
  return normalizeForMatch(value).replace(/[^a-z0-9]/g, '');
}

/**
 * Parses common fellowship date formats into a canonical YYYY-MM-DD key.
 * Numeric slash/dash dates interpret DD/MM/YYYY first (East African / UK standard).
 */
export function normalizeDateKey(value: string): string {
  const cleaned = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^(?:mon|monday|tue|tues|tuesday|wed|wednesday|thu|thur|thurs|thursday|fri|friday|sat|saturday|sun|sunday)[\s,.-]+/i, '')
    .replace(/(\d)(st|nd|rd|th)\b/g, '$1')
    .replace(/\b(\d{1,2})\s+of\s+([a-z]+)/g, '$1 $2')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = cleaned.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmyMatch = cleaned.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmyMatch) {
    const [, first, second, y] = dmyMatch;
    const a = Number(first);
    const b = Number(second);
    // Default DD/MM/YYYY unless second > 12 (then MM/DD/YYYY)
    const day = b > 12 && a <= 12 ? b : a;
    const month = b > 12 && a <= 12 ? a : b;
    return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  // DD/MM/YY or DD-MM-YY or DD.MM.YY (2-digit year)
  const dmyShortMatch = cleaned.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2})$/);
  if (dmyShortMatch) {
    const [, first, second, yy] = dmyShortMatch;
    const yearNum = Number(yy);
    const fullYear = yearNum <= 79 ? 2000 + yearNum : 1900 + yearNum;
    const a = Number(first);
    const b = Number(second);
    const day = b > 12 && a <= 12 ? b : a;
    const month = b > 12 && a <= 12 ? a : b;
    return `${fullYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  // Normalize dotted month abbreviations like "27 Nov. 2026" or "Dec. 15 2026"
  const alphaDateClean = cleaned.replace(/([a-z])\./g, '$1 ').replace(/\s+/g, ' ').trim();

  // DD Month YYYY (e.g. "15 December 2026" or "15 dec 2026")
  const dMonthY = alphaDateClean.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);
  if (dMonthY) {
    const month = MONTH_MAP[dMonthY[2]];
    if (month) {
      return `${dMonthY[3]}-${String(month).padStart(2, '0')}-${dMonthY[1].padStart(2, '0')}`;
    }
  }

  // Month DD YYYY (e.g. "December 15 2026")
  const monthDY = alphaDateClean.match(/^([a-z]+)\s+(\d{1,2})\s+(\d{4})$/);
  if (monthDY) {
    const month = MONTH_MAP[monthDY[1]];
    if (month) {
      return `${monthDY[3]}-${String(month).padStart(2, '0')}-${monthDY[2].padStart(2, '0')}`;
    }
  }

  // Month YYYY (e.g. "June 2026" or "Oct 2026")
  const monthY = alphaDateClean.match(/^([a-z]+)\s+(\d{4})$/);
  if (monthY) {
    const month = MONTH_MAP[monthY[1]];
    if (month) {
      return `${monthY[2]}-${String(month).padStart(2, '0')}-00`;
    }
  }

  return normalizeKey(cleaned);
}

/**
 * Derives a chronological month folder key/label and sortable date key
 * from a devotion's date string (e.g. "15/12/2026" -> { monthKey: "2026-12", monthLabel: "December 2026" }).
 */
export function parseMonthFolderMeta(devotionDate: string): {
  dateKey: string;
  monthKey: string;
  monthLabel: string;
  isDated: boolean;
} {
  const key = normalizeDateKey(devotionDate);
  const match = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const year = match[1];
    const monthIndex = Number(match[2]) - 1;
    if (monthIndex >= 0 && monthIndex < 12) {
      return {
        dateKey: key,
        monthKey: `${year}-${match[2]}`,
        monthLabel: `${FULL_MONTH_NAMES[monthIndex]} ${year}`,
        isDated: true,
      };
    }
  }
  return {
    dateKey: '0000-00-00',
    monthKey: '0000-00',
    monthLabel: 'Undated / Other',
    isDated: false,
  };
}

/**
 * Guarantees every devotion resolves to a non-empty Year folder and Month subfolder.
 * Falls back to the devotion's createdAt timestamp when the typed date string cannot
 * be parsed, and only uses "Undated / Other" -> "General Devotions" as a last resort.
 */
export function resolveDevotionFolderLabels(
  devotionDate: string,
  fallbackTimestampMs?: number | null
): { yearLabel: string; monthLabel: string; isDated: boolean } {
  const meta = parseMonthFolderMeta(devotionDate);
  if (meta.isDated) {
    const year = meta.monthKey.slice(0, 4);
    return {
      yearLabel: `${year} Devotions`,
      monthLabel: meta.monthLabel,
      isDated: true,
    };
  }
  if (typeof fallbackTimestampMs === 'number' && Number.isFinite(fallbackTimestampMs) && fallbackTimestampMs > 0) {
    const dt = new Date(fallbackTimestampMs);
    if (!Number.isNaN(dt.getTime())) {
      const year = String(dt.getUTCFullYear());
      const monthName = FULL_MONTH_NAMES[dt.getUTCMonth()];
      return {
        yearLabel: `${year} Devotions`,
        monthLabel: `${monthName} ${year}`,
        isDated: true,
      };
    }
  }
  return {
    yearLabel: 'Undated / Other',
    monthLabel: 'General Devotions',
    isDated: false,
  };
}

/**
 * Formats a Month subfolder name with a zero-padded numeric prefix so Google Drive's
 * alphabetical folder listing is always strictly chronological
 * (e.g. "01. January 2026" .. "12. December 2026", "99. General Devotions").
 */
export function getChronologicalDriveMonthName(monthLabel: string): string {
  const trimmed = monthLabel.trim();
  if (!trimmed || trimmed === 'Undated / Other' || trimmed === 'General Devotions') {
    return '99. General Devotions';
  }
  const alreadyNumbered = trimmed.match(/^(\d{2})\.\s+(.+)$/);
  if (alreadyNumbered) {
    return trimmed;
  }
  const match = trimmed.match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (match) {
    const monthNum = MONTH_MAP[match[1].toLowerCase()];
    if (monthNum && monthNum >= 1 && monthNum <= 12) {
      return `${String(monthNum).padStart(2, '0')}. ${FULL_MONTH_NAMES[monthNum - 1]} ${match[2]}`;
    }
  }
  return trimmed;
}

/**
 * Comparator that orders devotions strictly chronologically (earliest devotionDate first
 * by default, matching Year/Month folders, with undated entries placed after dated ones).
 */
export function compareDevotionsChronologically(
  a: DevotionRecord,
  b: DevotionRecord,
  order: 'asc' | 'desc' = 'asc'
): number {
  const dir = order === 'asc' ? 1 : -1;
  const metaA = parseMonthFolderMeta(a.devotionDate);
  const metaB = parseMonthFolderMeta(b.devotionDate);

  if (metaA.isDated !== metaB.isDated) {
    return metaA.isDated ? -1 : 1;
  }
  if (metaA.dateKey !== metaB.dateKey) {
    return metaA.dateKey.localeCompare(metaB.dateKey) * dir;
  }

  const aMs = a.createdAt ? a.createdAt.toMillis() : 0;
  const bMs = b.createdAt ? b.createdAt.toMillis() : 0;
  if (aMs !== bMs) {
    return (aMs - bMs) * dir;
  }

  const titleCmp = a.title.localeCompare(b.title);
  if (titleCmp !== 0) {
    return titleCmp * dir;
  }
  return a.id.localeCompare(b.id) * dir;
}

export function sortDevotionsChronologically(
  items: DevotionRecord[],
  order: 'asc' | 'desc' = 'asc'
): DevotionRecord[] {
  return [...items].sort((a, b) => compareDevotionsChronologically(a, b, order));
}

/**
 * Automatically clusters devotions into month folders and orders both the
 * month folders and the devotions inside each folder chronologically.
 *
 * - `asc` (default): Earliest -> Latest (e.g. June 2026 appears before October 2026).
 * - `desc`: Latest -> Earliest (e.g. October 2026 appears before June 2026).
 * Any unparseable legacy dates stay neatly in an "Undated / Other" folder at the bottom.
 */
export function groupDevotionsByMonth(
  devotions: DevotionRecord[],
  order: 'asc' | 'desc' = 'asc'
): DevotionMonthFolder[] {
  const dir = order === 'asc' ? 1 : -1;
  const folderMap = new Map<string, { label: string; isDated: boolean; entries: { item: DevotionRecord; dateKey: string }[] }>();

  for (const item of devotions) {
    const meta = parseMonthFolderMeta(item.devotionDate);
    const existing = folderMap.get(meta.monthKey);
    if (existing) {
      existing.entries.push({ item, dateKey: meta.dateKey });
    } else {
      folderMap.set(meta.monthKey, {
        label: meta.monthLabel,
        isDated: meta.isDated,
        entries: [{ item, dateKey: meta.dateKey }],
      });
    }
  }

  const folders = Array.from(folderMap.entries()).map(([monthKey, group]) => {
    group.entries.sort((a, b) => {
      if (a.dateKey !== b.dateKey) {
        return a.dateKey.localeCompare(b.dateKey) * dir;
      }
      const aMs = a.item.createdAt ? a.item.createdAt.toMillis() : 0;
      const bMs = b.item.createdAt ? b.item.createdAt.toMillis() : 0;
      if (aMs !== bMs) return (aMs - bMs) * dir;
      return a.item.title.localeCompare(b.item.title);
    });

    const items = group.entries.map((entry) => entry.item);
    return {
      monthKey,
      monthLabel: group.label,
      isDated: group.isDated,
      items,
      readyCount: items.filter((d) => d.status === 'ready').length,
    };
  });

  folders.sort((a, b) => {
    if (a.isDated !== b.isDated) return a.isDated ? -1 : 1;
    return a.monthKey.localeCompare(b.monthKey) * dir;
  });

  return folders.map(({ monthKey, monthLabel, items, readyCount }) => ({
    monthKey,
    monthLabel,
    items,
    readyCount,
  }));
}

/**
 * Automatically clusters devotions into Year folders ("2026 Devotions",
 * "2027 Devotions", ...) with chronological Month subfolders inside each year.
 *
 * When a new year begins and its first devotion is added, a fresh Year folder
 * opens automatically while keeping previous years neatly separated.
 */
export function groupDevotionsByYearAndMonth(
  devotions: DevotionRecord[],
  order: 'asc' | 'desc' = 'asc'
): DevotionYearCluster[] {
  const dir = order === 'asc' ? 1 : -1;
  const monthFolders = groupDevotionsByMonth(devotions, order);
  const yearMap = new Map<
    string,
    { yearLabel: string; isDated: boolean; months: DevotionMonthFolder[]; totalCount: number; readyCount: number }
  >();

  for (const folder of monthFolders) {
    const yearMatch = folder.monthKey.match(/^(\d{4})-\d{2}$/);
    const isDated = Boolean(yearMatch && yearMatch[1] !== '0000');
    const yearKey = isDated && yearMatch ? yearMatch[1] : '0000';
    const yearLabel = isDated ? `${yearKey} Devotions` : 'Undated / Other';

    const existing = yearMap.get(yearKey);
    if (existing) {
      existing.months.push(folder);
      existing.totalCount += folder.items.length;
      existing.readyCount += folder.readyCount;
    } else {
      yearMap.set(yearKey, {
        yearLabel,
        isDated,
        months: [folder],
        totalCount: folder.items.length,
        readyCount: folder.readyCount,
      });
    }
  }

  return Array.from(yearMap.entries())
    .map(([yearKey, group]) => ({
      yearKey,
      yearLabel: group.yearLabel,
      isDated: group.isDated,
      totalCount: group.totalCount,
      readyCount: group.readyCount,
      months: group.months,
    }))
    .sort((a, b) => {
      if (a.isDated !== b.isDated) return a.isDated ? -1 : 1;
      return a.yearKey.localeCompare(b.yearKey) * dir;
    });
}

/**
 * Generates word-trigram shingles (falling back to single words for short text)
 * to measure teaching-content overlap accurately.
 */
function buildWordShingles(normalizedText: string): Set<string> {
  const words = normalizedText.split(/\s+/).filter(Boolean);
  const shingles = new Set<string>();
  if (words.length === 0) return shingles;
  if (words.length < 4) {
    for (const w of words) shingles.add(w);
    return shingles;
  }
  for (let i = 0; i <= words.length - 3; i++) {
    shingles.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  }
  return shingles;
}

/**
 * Computes Jaccard similarity (0..1) between two teaching bodies.
 */
export function computeBodySimilarity(a: string, b: string): number {
  const normA = normalizeForMatch(a);
  const normB = normalizeForMatch(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const compactA = normA.replace(/[^a-z0-9]/g, '');
  const compactB = normB.replace(/[^a-z0-9]/g, '');
  if (compactA.length > 0 && compactA === compactB) return 1;

  const setA = buildWordShingles(normA);
  const setB = buildWordShingles(normB);
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const shingle of setA) {
    if (setB.has(shingle)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function tokenJaccard(a: string, b: string): number {
  const setA = new Set(normalizeForMatch(a).split(/\s+/).filter((w) => w.length >= 3));
  const setB = new Set(normalizeForMatch(b).split(/\s+/).filter((w) => w.length >= 3));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const word of setA) {
    if (setB.has(word)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function formatDiffPercent(similarity: number): string {
  const pct = Math.round(similarity * 100);
  if (pct <= 15) return 'Different teaching content';
  return `Different teaching content (${pct}% overlap)`;
}

/**
 * Screens a candidate devotion against all already-uploaded devotions.
 *
 * - `exact_duplicate`: Same devotion was already uploaded — ignore it.
 * - `same_theme_variant`: Shares the same title or theme scripture, but has
 *   different teaching content, date, or preacher — allow & clearly distinguish.
 * - `unique`: No matching devotion found.
 */
export function screenDevotionCandidate(
  candidate: Pick<
    DevotionInput,
    'seriesLabel' | 'title' | 'devotionDate' | 'scriptureRef' | 'body' | 'author'
  >,
  existingDevotions: DevotionRecord[],
  excludeId?: string | null
): DevotionScreeningResult {
  const candTitleKey = normalizeKey(candidate.title);
  const candScriptureKey = normalizeKey(candidate.scriptureRef);
  const candDateKey = normalizeDateKey(candidate.devotionDate);
  const candAuthorKey = normalizeKey(candidate.author);
  const candSeriesKey = normalizeKey(candidate.seriesLabel);
  const candBodyNorm = normalizeForMatch(candidate.body);

  let bestExact: { existing: DevotionRecord; reason: string; similarity: number } | null = null;
  const variants: ThemeVariantMatch[] = [];

  for (const existing of existingDevotions) {
    if (excludeId && existing.id === excludeId) continue;

    const exTitleKey = normalizeKey(existing.title);
    const exScriptureKey = normalizeKey(existing.scriptureRef);
    const exDateKey = normalizeDateKey(existing.devotionDate);
    const exAuthorKey = normalizeKey(existing.author);
    const exSeriesKey = normalizeKey(existing.seriesLabel);
    const exBodyNorm = normalizeForMatch(existing.body);

    const sameTitleExact = Boolean(candTitleKey && exTitleKey && candTitleKey === exTitleKey);
    const sameScriptureExact = Boolean(
      candScriptureKey && exScriptureKey && candScriptureKey === exScriptureKey
    );
    const sameDate = Boolean(candDateKey && exDateKey && candDateKey === exDateKey);
    const sameAuthor = Boolean(candAuthorKey && exAuthorKey && candAuthorKey === exAuthorKey);
    const sameSeries = Boolean(candSeriesKey && exSeriesKey && candSeriesKey === exSeriesKey);

    const bodySim =
      candBodyNorm.length >= 20 && exBodyNorm.length >= 20
        ? computeBodySimilarity(candidate.body, existing.body)
        : 0;

    // 1. Exact duplicate checks (same devotion uploaded before)
    let exactReason: string | null = null;
    if (candBodyNorm.length >= 20 && exBodyNorm.length >= 20 && candBodyNorm === exBodyNorm) {
      exactReason = 'Identical teaching content already uploaded.';
    } else if (bodySim >= 0.92 && candBodyNorm.length >= 40) {
      exactReason = `Nearly identical teaching content (${Math.round(bodySim * 100)}% match) already uploaded.`;
    } else if (sameTitleExact && sameDate && sameAuthor && bodySim >= 0.8) {
      exactReason = 'Same title, date, preacher, and teaching content already uploaded.';
    } else if (sameTitleExact && sameDate && sameScriptureExact && bodySim >= 0.72) {
      exactReason = 'Same title, date, scripture, and teaching already uploaded.';
    }

    if (exactReason) {
      if (!bestExact || bodySim > bestExact.similarity) {
        bestExact = { existing, reason: exactReason, similarity: bodySim };
      }
      continue;
    }

    // 2. Same-theme variant checks (same theme/title/scripture, different content/date/preacher)
    const similarTitle =
      !sameTitleExact &&
      candTitleKey.length >= 8 &&
      exTitleKey.length >= 8 &&
      tokenJaccard(candidate.title, existing.title) >= 0.75;

    if (sameTitleExact || sameScriptureExact || similarTitle) {
      const matchReasons: string[] = [];
      if (sameTitleExact) matchReasons.push('Same title');
      else if (similarTitle) matchReasons.push('Similar title');
      if (sameScriptureExact) matchReasons.push('Same theme scripture');

      const differences: string[] = [];
      if (!sameDate && (candidate.devotionDate.trim() || existing.devotionDate.trim())) {
        differences.push(
          `Date: ${existing.devotionDate || 'none'} → ${candidate.devotionDate || 'none'}`
        );
      }
      if (!sameAuthor && (candidate.author.trim() || existing.author.trim())) {
        differences.push(`Preacher: ${existing.author || 'none'} → ${candidate.author || 'none'}`);
      }
      if (!sameSeries && (candidate.seriesLabel.trim() || existing.seriesLabel.trim())) {
        differences.push(
          `Series: ${existing.seriesLabel || 'Standard'} → ${candidate.seriesLabel || 'Standard'}`
        );
      }
      if (!sameTitleExact && (candidate.title.trim() || existing.title.trim())) {
        differences.push(`Different title`);
      }
      if (!sameScriptureExact && (candidate.scriptureRef.trim() || existing.scriptureRef.trim())) {
        differences.push(
          `Scripture: ${existing.scriptureRef || 'none'} → ${candidate.scriptureRef || 'none'}`
        );
      }
      if (bodySim < 0.92 && (candBodyNorm.length >= 20 || exBodyNorm.length >= 20)) {
        differences.push(formatDiffPercent(bodySim));
      }

      variants.push({
        existing,
        matchReasons,
        differences,
        bodySimilarity: bodySim,
      });
    }
  }

  if (bestExact) {
    return {
      status: 'exact_duplicate',
      exactMatch: bestExact.existing,
      exactReason: bestExact.reason,
      bodySimilarity: bestExact.similarity,
      variants,
    };
  }

  if (variants.length > 0) {
    variants.sort((a, b) => b.bodySimilarity - a.bodySimilarity);
    return {
      status: 'same_theme_variant',
      exactMatch: null,
      exactReason: null,
      bodySimilarity: variants[0].bodySimilarity,
      variants,
    };
  }

  return {
    status: 'unique',
    exactMatch: null,
    exactReason: null,
    bodySimilarity: 0,
    variants: [],
  };
}

/**
 * Builds a map of devotion ID -> edition numbering for any devotions that share
 * the same title or theme scripture, ordered chronologically (earliest = Edition 1).
 */
export function buildThemeEditionMap(
  devotions: DevotionRecord[]
): Record<string, DevotionEditionInfo> {
  const result: Record<string, DevotionEditionInfo> = {};
  const titleGroups = new Map<string, DevotionRecord[]>();
  const scriptureGroups = new Map<string, DevotionRecord[]>();

  for (const item of devotions) {
    const tKey = normalizeKey(item.title);
    if (tKey.length >= 3) {
      const list = titleGroups.get(tKey) ?? [];
      list.push(item);
      titleGroups.set(tKey, list);
    }
    const sKey = normalizeKey(item.scriptureRef);
    if (sKey.length >= 3) {
      const list = scriptureGroups.get(sKey) ?? [];
      list.push(item);
      scriptureGroups.set(sKey, list);
    }
  }

  const sortChrono = (list: DevotionRecord[]): DevotionRecord[] =>
    [...list].sort((a, b) => {
      const da = normalizeDateKey(a.devotionDate);
      const db = normalizeDateKey(b.devotionDate);
      if (da && db && da !== db) return da.localeCompare(db);
      const aMs = a.createdAt ? a.createdAt.toMillis() : 0;
      const bMs = b.createdAt ? b.createdAt.toMillis() : 0;
      if (aMs !== bMs) return aMs - bMs;
      return a.id.localeCompare(b.id);
    });

  for (const item of devotions) {
    const tPeers = titleGroups.get(normalizeKey(item.title)) ?? [];
    const sPeers = scriptureGroups.get(normalizeKey(item.scriptureRef)) ?? [];

    const hasTitleMatch = tPeers.length > 1;
    const hasScriptureMatch = sPeers.length > 1;
    if (!hasTitleMatch && !hasScriptureMatch) continue;

    // Union peers while preserving uniqueness
    const peerMap = new Map<string, DevotionRecord>();
    if (hasTitleMatch) {
      for (const p of tPeers) peerMap.set(p.id, p);
    }
    if (hasScriptureMatch) {
      for (const p of sPeers) peerMap.set(p.id, p);
    }

    const orderedPeers = sortChrono(Array.from(peerMap.values()));
    const idx = orderedPeers.findIndex((p) => p.id === item.id);

    result[item.id] = {
      groupSize: orderedPeers.length,
      editionNumber: idx >= 0 ? idx + 1 : 1,
      sharedBasis:
        hasTitleMatch && hasScriptureMatch
          ? 'title_and_scripture'
          : hasTitleMatch
            ? 'title'
            : 'scripture',
      peerIds: orderedPeers.filter((p) => p.id !== item.id).map((p) => p.id),
    };
  }

  return result;
}
