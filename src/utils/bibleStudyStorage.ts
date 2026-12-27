export type HighlightColor =
  | 'gold'
  | 'amber'
  | 'sage'
  | 'teal'
  | 'sky'
  | 'indigo'
  | 'lavender'
  | 'rose'
  | 'peach'
  | 'stone';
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

export interface BibleStudyStore {
  highlights: Record<string, BibleHighlightEntry>;
  notes: Record<string, BibleNoteEntry>;
  lastRead: BibleLastRead;
  fontSize: BibleFontSize;
  theme: BibleReadingTheme;
}

const STORAGE_KEY = 'ga_kjv_study_store_v1';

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
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export function exportBibleStudyJson(store: BibleStudyStore): void {
  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      source: 'The Great Awakening Fellowship — KJV Bible Study Notes',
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
