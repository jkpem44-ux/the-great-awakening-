import { mirrorSetStorageItem } from './persistentStorage';

export type HighlightColor =
  | 'yellow'
  | 'gold'
  | 'amber'
  | 'orange'
  | 'peach'
  | 'coral'
  | 'red'
  | 'rose'
  | 'pink'
  | 'magenta'
  | 'lavender'
  | 'purple'
  | 'indigo'
  | 'navy'
  | 'blue'
  | 'sky'
  | 'aqua'
  | 'teal'
  | 'mint'
  | 'green'
  | 'lime'
  | 'sage'
  | 'olive'
  | 'brown'
  | 'stone'
  | 'gray';
export type BibleFontSize = 'sm' | 'md' | 'lg' | 'xl';
export type BibleReadingTheme = 'parchment' | 'night';

export interface BibleNoteEntry {
  key: string;
  book: string;
  chapter: number;
  verse: number;
  ref: string;
  textPreview: string;
  note: string;
  updatedAt: string;
}

export interface BibleHighlightEntry {
  key: string;
  book: string;
  chapter: number;
  verse: number;
  ref: string;
  textPreview: string;
  color: HighlightColor;
  updatedAt: string;
}

export interface BibleLastRead {
  book: string;
  chapter: number;
}

export interface BibleRecentEntry {
  book: string;
  chapter: number;
  verse?: number;
  versionId: string;
  visitedAt: string;
}

export interface BibleStudyStore {
  highlights: Record<string, BibleHighlightEntry>;
  notes: Record<string, BibleNoteEntry>;
  lastRead: BibleLastRead;
  fontSize: BibleFontSize;
  theme: BibleReadingTheme;
  preferredVersion?: string;
  showHighlights?: boolean;
  recents?: BibleRecentEntry[];
}

const STORAGE_KEY = 'ga_kjv_study_store_v1';
const LOCAL_PREFS_KEY = 'ga_bible_ui_prefs_v2';

export interface BibleLocalUiPrefs {
  preferredVersion: string;
  preferredCommentary?: string;
  showHighlights: boolean;
  recents: BibleRecentEntry[];
  recentSearches?: string[];
  highlightLabels?: Partial<Record<HighlightColor, string>>;
}

export const DEFAULT_LOCAL_UI_PREFS: BibleLocalUiPrefs = {
  preferredVersion: 'KJV',
  preferredCommentary: 'tyndale',
  showHighlights: false, // Highlights stay hidden until user taps the Highlights toggle button
  recents: [],
  recentSearches: [],
  highlightLabels: {},
};

const MAX_RECENT_SEARCHES = 8;

function sanitizeRecentSearches(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 80);
    if (trimmed.length < 2) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(trimmed);
    if (cleaned.length >= MAX_RECENT_SEARCHES) break;
  }
  return cleaned;
}

export function loadBibleLocalUiPrefs(): BibleLocalUiPrefs {
  try {
    const raw = window.localStorage.getItem(LOCAL_PREFS_KEY);
    if (!raw) return DEFAULT_LOCAL_UI_PREFS;
    const parsed = JSON.parse(raw) as Partial<BibleLocalUiPrefs>;
    const cleanLabels: Partial<Record<HighlightColor, string>> = {};
    if (parsed.highlightLabels && typeof parsed.highlightLabels === 'object') {
      for (const [k, v] of Object.entries(parsed.highlightLabels)) {
        if (typeof v === 'string' && v.trim()) {
          cleanLabels[k as HighlightColor] = v.trim().slice(0, 28);
        }
      }
    }
    return {
      preferredVersion:
        typeof parsed.preferredVersion === 'string' && parsed.preferredVersion.trim()
          ? parsed.preferredVersion.trim().toUpperCase()
          : 'KJV',
      preferredCommentary:
        typeof parsed.preferredCommentary === 'string' && parsed.preferredCommentary.trim()
          ? parsed.preferredCommentary.trim().toLowerCase()
          : 'tyndale',
      showHighlights: parsed.showHighlights === true,
      recents: Array.isArray(parsed.recents)
        ? parsed.recents
            .filter(
              (r) =>
                r &&
                typeof r.book === 'string' &&
                typeof r.chapter === 'number' &&
                typeof r.versionId === 'string'
            )
            .slice(0, 8)
        : [],
      recentSearches: sanitizeRecentSearches(parsed.recentSearches),
      highlightLabels: cleanLabels,
    };
  } catch {
    return DEFAULT_LOCAL_UI_PREFS;
  }
}

export function saveBibleLocalUiPrefs(prefs: BibleLocalUiPrefs): void {
  try {
    const serialized = JSON.stringify(prefs);
    window.localStorage.setItem(LOCAL_PREFS_KEY, serialized);
    mirrorSetStorageItem(LOCAL_PREFS_KEY, serialized);
  } catch {
    // ignore storage quota errors
  }
}

export function recordRecentBibleSearch(query: string): string[] {
  const cleaned = query.trim().slice(0, 80);
  const current = loadBibleLocalUiPrefs();
  const existing = current.recentSearches ?? [];
  if (cleaned.length < 2) return existing;
  const lowered = cleaned.toLowerCase();
  const next = [cleaned, ...existing.filter((q) => q.toLowerCase() !== lowered)].slice(
    0,
    MAX_RECENT_SEARCHES
  );
  saveBibleLocalUiPrefs({ ...current, recentSearches: next });
  return next;
}

export const DEFAULT_STUDY_STORE: BibleStudyStore = {
  highlights: {},
  notes: {},
  lastRead: { book: '1 Chronicles', chapter: 4 },
  fontSize: 'md',
  theme: 'parchment',
};

export function makeVerseKey(book: string, chapter: number, verse: number): string {
  return `${book}|${chapter}|${verse}`;
}

export function loadBibleStudyStore(): BibleStudyStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STUDY_STORE;
    const parsed = JSON.parse(raw) as Partial<BibleStudyStore>;
    return {
      highlights: parsed.highlights && typeof parsed.highlights === 'object' ? parsed.highlights : {},
      notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
      lastRead:
        parsed.lastRead && typeof parsed.lastRead.book === 'string' && typeof parsed.lastRead.chapter === 'number'
          ? parsed.lastRead
          : DEFAULT_STUDY_STORE.lastRead,
      fontSize:
        parsed.fontSize === 'sm' || parsed.fontSize === 'md' || parsed.fontSize === 'lg' || parsed.fontSize === 'xl'
          ? parsed.fontSize
          : 'md',
      theme: parsed.theme === 'night' ? 'night' : 'parchment',
    };
  } catch {
    return DEFAULT_STUDY_STORE;
  }
}

export function saveBibleStudyStore(store: BibleStudyStore): boolean {
  try {
    const serialized = JSON.stringify(store);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    mirrorSetStorageItem(STORAGE_KEY, serialized);
    return true;
  } catch {
    return false;
  }
}

export function exportBibleStudyJson(store: BibleStudyStore): void {
  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      source: 'The Great Awakening Fellowship — Bible Study Notes',
      highlights: store.highlights,
      notes: store.notes,
    },
    null,
    2
  );
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `great-awakening-bible-notes-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function mergeImportedStudyJson(
  current: BibleStudyStore,
  rawJson: string
): { store: BibleStudyStore; importedHighlights: number; importedNotes: number } {
  const parsed = JSON.parse(rawJson) as Partial<BibleStudyStore>;
  if (!parsed || (typeof parsed.highlights !== 'object' && typeof parsed.notes !== 'object')) {
    throw new Error('This file does not look like a valid Bible notes backup.');
  }
  const incomingHighlights =
    parsed.highlights && typeof parsed.highlights === 'object' ? parsed.highlights : {};
  const incomingNotes = parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {};

  let importedHighlights = 0;
  let importedNotes = 0;
  const nextHighlights = { ...current.highlights };
  const nextNotes = { ...current.notes };

  for (const [k, entry] of Object.entries(incomingHighlights)) {
    if (entry && typeof entry.book === 'string' && typeof entry.chapter === 'number' && typeof entry.verse === 'number') {
      nextHighlights[k] = entry;
      importedHighlights += 1;
    }
  }
  for (const [k, entry] of Object.entries(incomingNotes)) {
    if (entry && typeof entry.book === 'string' && typeof entry.note === 'string' && entry.note.trim()) {
      nextNotes[k] = entry;
      importedNotes += 1;
    }
  }

  return {
    store: {
      ...current,
      highlights: nextHighlights,
      notes: nextNotes,
    },
    importedHighlights,
    importedNotes,
  };
}
