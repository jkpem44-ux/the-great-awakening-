import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Highlighter,
  ImageDown,
  Loader2,
  MessageCircle,
  Moon,
  NotebookPen,
  Search,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import {
  getBookMeta,
  KJV_BOOKS,
  parseScriptureReference,
} from '../data/kjvBooks';
import {
  ALL_SCRIPTURE_DESIGNS,
  buildVerseDeepLinkUrl,
  formatDisplayVerseUrl,
  getPublicSiteBaseUrl,
} from '../data/scriptureDesigns';
import {
  downloadScriptureImage,
  shareOrDownloadScriptureImage,
} from '../utils/renderScriptureImage';
import { fetchKjvBook, type KjvBookData } from '../utils/kjvService';
import type { User } from 'firebase/auth';
import {
  exportBibleStudyJson,
  loadBibleStudyStore,
  makeVerseKey,
  mergeImportedStudyJson,
  saveBibleStudyStore,
  type BibleFontSize,
  type BibleStudyStore,
  type HighlightColor,
} from '../utils/bibleStudyStorage';
import {
  deleteCloudHighlight,
  deleteCloudNote,
  hasChosenGuestMode,
  loadAndMergeCloudBibleStudy,
  saveCloudHighlight,
  saveCloudNote,
  saveCloudStudyState,
  uploadMergedStudyEntries,
} from '../lib/memberSyncService';
import { MemberAccountButton, MemberChoiceBanner } from './MemberAuthPanel';

interface BibleReaderPageProps {
  initialRef?: string | null;
  authUser?: User | null;
  onBack: () => void;
}

const HIGHLIGHT_OPTIONS: Array<{
  id: HighlightColor;
  label: string;
  swatch: string;
  parchmentBg: string;
  nightBg: string;
  border: string;
}> = [
  {
    id: 'gold',
    label: 'Gold',
    swatch: 'bg-[#E9C963]',
    parchmentBg: 'bg-[#F8EBC0]/85',
    nightBg: 'bg-[#D4AF37]/24',
    border: 'border-[#D4AF37]/65',
  },
  {
    id: 'amber',
    label: 'Amber',
    swatch: 'bg-[#E8A85C]',
    parchmentBg: 'bg-[#F9E3C6]/90',
    nightBg: 'bg-[#D9822B]/24',
    border: 'border-[#D9822B]/60',
  },
  {
    id: 'sage',
    label: 'Sage',
    swatch: 'bg-[#94B89B]',
    parchmentBg: 'bg-[#DFEFE2]/90',
    nightBg: 'bg-[#6F9F78]/24',
    border: 'border-[#6F9F78]/60',
  },
  {
    id: 'teal',
    label: 'Teal',
    swatch: 'bg-[#6EB3B0]',
    parchmentBg: 'bg-[#D7EFEE]/90',
    nightBg: 'bg-[#3D918D]/24',
    border: 'border-[#3D918D]/60',
  },
  {
    id: 'sky',
    label: 'Sky',
    swatch: 'bg-[#8FB5D1]',
    parchmentBg: 'bg-[#DDECF6]/90',
    nightBg: 'bg-[#5A92BD]/24',
    border: 'border-[#5A92BD]/60',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    swatch: 'bg-[#8C9BD4]',
    parchmentBg: 'bg-[#DFE4F6]/90',
    nightBg: 'bg-[#5C6EB5]/25',
    border: 'border-[#5C6EB5]/60',
  },
  {
    id: 'lavender',
    label: 'Lavender',
    swatch: 'bg-[#B79AD1]',
    parchmentBg: 'bg-[#ECE2F5]/90',
    nightBg: 'bg-[#8D68AE]/25',
    border: 'border-[#8D68AE]/60',
  },
  {
    id: 'rose',
    label: 'Rose',
    swatch: 'bg-[#D5A1A8]',
    parchmentBg: 'bg-[#F4E1E4]/90',
    nightBg: 'bg-[#C47C87]/25',
    border: 'border-[#C47C87]/60',
  },
  {
    id: 'peach',
    label: 'Peach',
    swatch: 'bg-[#E5AD98]',
    parchmentBg: 'bg-[#F8E2D8]/90',
    nightBg: 'bg-[#C97B5D]/25',
    border: 'border-[#C97B5D]/60',
  },
  {
    id: 'stone',
    label: 'Stone',
    swatch: 'bg-[#B3ACA1]',
    parchmentBg: 'bg-[#E8E4DC]/95',
    nightBg: 'bg-[#8D8579]/28',
    border: 'border-[#8D8579]/65',
  },
];

const FONT_SIZE_ORDER: BibleFontSize[] = ['sm', 'md', 'lg', 'xl'];

const FONT_SIZE_CLASSES: Record<BibleFontSize, string> = {
  sm: 'text-[15.5px] leading-[1.82]',
  md: 'text-[17px] leading-[1.88]',
  lg: 'text-[19px] leading-[1.9]',
  xl: 'text-[21.5px] leading-[1.92]',
};

function getHighlightMeta(color: HighlightColor | undefined) {
  return HIGHLIGHT_OPTIONS.find((item) => item.id === color) ?? null;
}

export function BibleReaderPage({ initialRef, authUser = null, onBack }: BibleReaderPageProps) {
  const [store, setStore] = useState<BibleStudyStore>(() => loadBibleStudyStore());
  const [guestMode, setGuestMode] = useState<boolean>(() => hasChosenGuestMode());
  const [showAuthPanel, setShowAuthPanel] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const syncedUidRef = useRef<string | null>(null);
  const lastSavedStateKeyRef = useRef<string>('');
  const [location, setLocation] = useState<{ book: string; chapter: number }>(() => {
    if (initialRef) {
      const parsed = parseScriptureReference(initialRef);
      if (parsed) return { book: parsed.book, chapter: parsed.chapter };
    }
    const saved = loadBibleStudyStore().lastRead;
    return getBookMeta(saved.book) ? saved : { book: '1 Chronicles', chapter: 4 };
  });
  const [targetVerse, setTargetVerse] = useState<number | null>(() => {
    if (!initialRef) return null;
    return parseScriptureReference(initialRef)?.verse ?? null;
  });

  const [bookData, setBookData] = useState<KjvBookData | null>(null);
  const [loadingBook, setLoadingBook] = useState(true);
  const [bookError, setBookError] = useState<string | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<'books' | 'chapters'>('books');
  const [pickerTestament, setPickerTestament] = useState<'OT' | 'NT'>('OT');
  const [bookFilter, setBookFilter] = useState('');

  const [notesDrawerOpen, setNotesDrawerOpen] = useState(false);
  const [notesFilter, setNotesFilter] = useState<'all' | 'notes' | HighlightColor>('all');
  const [notesQuery, setNotesQuery] = useState('');

  const [jumpInput, setJumpInput] = useState('');
  const [chapterSearch, setChapterSearch] = useState('');
  const [showChapterSearch, setShowChapterSearch] = useState(false);

  const [selectedVerse, setSelectedVerse] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [shareModalVerse, setShareModalVerse] = useState<{
    verseNum: number;
    ref: string;
    text: string;
  } | null>(null);
  const [selectedShareDesignId, setSelectedShareDesignId] = useState<string>('horizon');
  const [shareImageBusy, setShareImageBusy] = useState(false);
  const [shareSaveBusy, setShareSaveBusy] = useState(false);
  const [shareImageFeedback, setShareImageFeedback] = useState<string | null>(null);
  const [iosPreview, setIosPreview] = useState<{ url: string; filename: string } | null>(null);

  const importFileRef = useRef<HTMLInputElement | null>(null);
  const verseRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const homeUrl = useMemo(() => getPublicSiteBaseUrl(), []);
  const selectedShareDesign = useMemo(
    () =>
      ALL_SCRIPTURE_DESIGNS.find((d) => d.id === selectedShareDesignId) ??
      ALL_SCRIPTURE_DESIGNS[0],
    [selectedShareDesignId]
  );

  useEffect(() => {
    return () => {
      if (iosPreview?.url) URL.revokeObjectURL(iosPreview.url);
    };
  }, [iosPreview]);

  const isNight = store.theme === 'night';
  const bookMeta = useMemo(() => getBookMeta(location.book) ?? KJV_BOOKS[12], [location.book]);

  const updateStore = useCallback((updater: (prev: BibleStudyStore) => BibleStudyStore) => {
    setStore((prev) => {
      const next = updater(prev);
      saveBibleStudyStore(next);
      return next;
    });
  }, []);

  // Respond when parent hash jumps to a specific reference
  useEffect(() => {
    if (!initialRef) return;
    const parsed = parseScriptureReference(initialRef);
    if (parsed) {
      setLocation({ book: parsed.book, chapter: parsed.chapter });
      setTargetVerse(parsed.verse ?? null);
      setSelectedVerse(parsed.verse ?? null);
    }
  }, [initialRef]);

  // Load & merge cloud study state when a user signs in with Google
  useEffect(() => {
    if (!authUser) {
      syncedUidRef.current = null;
      lastSavedStateKeyRef.current = '';
      return;
    }
    if (syncedUidRef.current === authUser.uid) return;
    syncedUidRef.current = authUser.uid;
    let active = true;
    setCloudSyncing(true);
    setShowAuthPanel(false);
    setGuestMode(false);

    const localSnapshot = loadBibleStudyStore();
    loadAndMergeCloudBibleStudy(authUser.uid, localSnapshot)
      .then(({ store: merged, mergedLocalCount }) => {
        if (!active) return;
        setStore(merged);
        saveBibleStudyStore(merged);
        lastSavedStateKeyRef.current = `${merged.lastRead.book}|${merged.lastRead.chapter}|${merged.fontSize}|${merged.theme}`;
        if (!initialRef && getBookMeta(merged.lastRead.book)) {
          setLocation({ book: merged.lastRead.book, chapter: merged.lastRead.chapter });
        }
        if (mergedLocalCount > 0) {
          showToast(`Synced ${mergedLocalCount} saved item(s) to your Google account`);
        }
      })
      .catch(() => {
        if (active) {
          showToast('Could not sync your cloud notes right now. Showing local copy.');
        }
      })
      .finally(() => {
        if (active) setCloudSyncing(false);
      });

    return () => {
      active = false;
    };
  }, [authUser, initialRef]);

  // Persist last read position locally & debounced to cloud when signed in
  useEffect(() => {
    updateStore((prev) => {
      if (prev.lastRead.book === location.book && prev.lastRead.chapter === location.chapter) {
        return prev;
      }
      return { ...prev, lastRead: { book: location.book, chapter: location.chapter } };
    });
  }, [location.book, location.chapter, updateStore]);

  useEffect(() => {
    if (!authUser || syncedUidRef.current !== authUser.uid) return;
    const stateKey = `${location.book}|${location.chapter}|${store.fontSize}|${store.theme}`;
    if (lastSavedStateKeyRef.current === stateKey) return;
    const timer = window.setTimeout(() => {
      lastSavedStateKeyRef.current = stateKey;
      void saveCloudStudyState(authUser.uid, location, store.fontSize, store.theme).catch(() => {
        // silent background sync failure; local copy remains safe
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [authUser, location, store.fontSize, store.theme]);

  // Load current book from cache or jsDelivr public-domain KJV JSON
  const loadBook = useCallback(async (bookName: string) => {
    setLoadingBook(true);
    setBookError(null);
    try {
      const data = await fetchKjvBook(bookName);
      setBookData(data);
    } catch (err) {
      setBookError(
        err instanceof Error
          ? err.message
          : 'Could not load this book right now. Please try again.'
      );
      setBookData(null);
    } finally {
      setLoadingBook(false);
    }
  }, []);

  useEffect(() => {
    void loadBook(location.book);
  }, [location.book, loadBook]);

  const currentChapter = useMemo(() => {
    if (!bookData) return null;
    return (
      bookData.chapters.find((c) => Number.parseInt(c.chapter, 10) === location.chapter) ??
      bookData.chapters[0] ??
      null
    );
  }, [bookData, location.chapter]);

  // Scroll to target verse after chapter loads
  useEffect(() => {
    if (!currentChapter || targetVerse === null) return;
    const timer = window.setTimeout(() => {
      const el = verseRefs.current[targetVerse];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [currentChapter, targetVerse]);

  // Sync note draft when a verse is selected
  useEffect(() => {
    if (selectedVerse === null) {
      setNoteDraft('');
      return;
    }
    const key = makeVerseKey(location.book, location.chapter, selectedVerse);
    setNoteDraft(store.notes[key]?.note ?? '');
  }, [selectedVerse, location.book, location.chapter, store.notes]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  const navigateTo = (book: string, chapter: number, verse?: number) => {
    const meta = getBookMeta(book);
    if (!meta) return;
    const safeChapter = Math.max(1, Math.min(meta.chapters, chapter));
    setLocation({ book: meta.name, chapter: safeChapter });
    setTargetVerse(verse ?? null);
    setSelectedVerse(verse ?? null);
    setPickerOpen(false);
    setNotesDrawerOpen(false);
    setChapterSearch('');
    if (!verse) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const goPrevChapter = () => {
    if (location.chapter > 1) {
      navigateTo(location.book, location.chapter - 1);
      return;
    }
    const idx = KJV_BOOKS.findIndex((b) => b.name === location.book);
    if (idx > 0) {
      const prevBook = KJV_BOOKS[idx - 1];
      navigateTo(prevBook.name, prevBook.chapters);
    }
  };

  const goNextChapter = () => {
    if (location.chapter < bookMeta.chapters) {
      navigateTo(location.book, location.chapter + 1);
      return;
    }
    const idx = KJV_BOOKS.findIndex((b) => b.name === location.book);
    if (idx >= 0 && idx < KJV_BOOKS.length - 1) {
      const nextBook = KJV_BOOKS[idx + 1];
      navigateTo(nextBook.name, 1);
    }
  };

  const handleJumpSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = jumpInput.trim();
    if (!trimmed) return;
    const parsed = parseScriptureReference(trimmed);
    if (parsed) {
      navigateTo(parsed.book, parsed.chapter, parsed.verse);
      setJumpInput('');
      return;
    }
    // Otherwise search words within the current chapter/book
    setChapterSearch(trimmed);
    setShowChapterSearch(true);
    setJumpInput('');
  };

  const handleToggleHighlight = (verseNum: number, verseText: string, color: HighlightColor) => {
    const key = makeVerseKey(location.book, location.chapter, verseNum);
    const ref = `${location.book} ${location.chapter}:${verseNum}`;
    const existing = store.highlights[key];
    const removing = existing?.color === color;
    const nextEntry = removing
      ? null
      : {
          key,
          book: location.book,
          chapter: location.chapter,
          verse: verseNum,
          ref,
          textPreview: verseText.slice(0, 180),
          color,
          updatedAt: new Date().toISOString(),
        };

    updateStore((prev) => {
      const nextHighlights = { ...prev.highlights };
      if (!nextEntry) {
        delete nextHighlights[key];
        showToast(`Highlight removed from ${ref}`);
      } else {
        nextHighlights[key] = nextEntry;
        showToast(`Highlighted ${ref}`);
      }
      return { ...prev, highlights: nextHighlights };
    });

    if (authUser) {
      if (!nextEntry) {
        void deleteCloudHighlight(authUser.uid, key).catch(() => {});
      } else {
        void saveCloudHighlight(authUser.uid, nextEntry).catch(() => {});
      }
    }
  };

  const handleSaveNote = (verseNum: number, verseText: string) => {
    const trimmed = noteDraft.trim();
    const key = makeVerseKey(location.book, location.chapter, verseNum);
    const ref = `${location.book} ${location.chapter}:${verseNum}`;
    const nextEntry = trimmed
      ? {
          key,
          book: location.book,
          chapter: location.chapter,
          verse: verseNum,
          ref,
          textPreview: verseText.slice(0, 180),
          note: trimmed,
          updatedAt: new Date().toISOString(),
        }
      : null;

    updateStore((prev) => {
      const nextNotes = { ...prev.notes };
      if (!nextEntry) {
        delete nextNotes[key];
        showToast(`Note removed from ${ref}`);
      } else {
        nextNotes[key] = nextEntry;
        showToast(`Personal note saved for ${ref}`);
      }
      return { ...prev, notes: nextNotes };
    });

    if (authUser) {
      if (!nextEntry) {
        void deleteCloudNote(authUser.uid, key).catch(() => {});
      } else {
        void saveCloudNote(authUser.uid, nextEntry).catch(() => {});
      }
    }
  };

  const handleDeleteNote = (key: string, ref: string) => {
    updateStore((prev) => {
      const nextNotes = { ...prev.notes };
      delete nextNotes[key];
      return { ...prev, notes: nextNotes };
    });
    if (selectedVerse !== null && makeVerseKey(location.book, location.chapter, selectedVerse) === key) {
      setNoteDraft('');
    }
    if (authUser) {
      void deleteCloudNote(authUser.uid, key).catch(() => {});
    }
    showToast(`Deleted note for ${ref}`);
  };

  const handleClearHighlight = (key: string, ref: string) => {
    updateStore((prev) => {
      const nextHighlights = { ...prev.highlights };
      delete nextHighlights[key];
      return { ...prev, highlights: nextHighlights };
    });
    if (authUser) {
      void deleteCloudHighlight(authUser.uid, key).catch(() => {});
    }
    showToast(`Removed highlight from ${ref}`);
  };

  const buildVerseSharePayload = (verseNum: number, verseText: string) => {
    const ref = `${location.book} ${location.chapter}:${verseNum}`;
    const url = buildVerseDeepLinkUrl(homeUrl, ref);
    const text = `"${verseText}"\n— ${ref} (KJV)\n\nRead this verse directly:\n${url}\n${FELLOWSHIP_META.fullTitle}`;
    return { ref, url, text };
  };

  const handleCopyVerse = async (verseNum: number, verseText: string) => {
    const key = makeVerseKey(location.book, location.chapter, verseNum);
    const { ref, text } = buildVerseSharePayload(verseNum, verseText);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast(`Copied ${ref} with direct link`);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 2000);
    } catch {
      showToast('Could not copy to clipboard.');
    }
  };

  const handleShareVerseImage = async () => {
    if (!shareModalVerse || shareImageBusy) return;
    setShareImageBusy(true);
    setShareImageFeedback(null);
    try {
      const verseUrl = buildVerseDeepLinkUrl(homeUrl, shareModalVerse.ref);
      const outcome = await shareOrDownloadScriptureImage({
        verse: {
          id: shareModalVerse.verseNum,
          ref: shareModalVerse.ref,
          text: shareModalVerse.text,
          theme: location.book,
        },
        formattedDate: 'King James Version',
        dayName: selectedShareDesign.dayName,
        siteUrl: homeUrl,
        shareUrl: verseUrl,
        headerMeta: `${location.book.toUpperCase()}  ·  KJV BIBLE`,
        editionLabel: 'KJV BIBLE  ·  ARISE  ·  REVIVE  ·  IMPACT',
        backgroundImageUrl: selectedShareDesign.image,
        isEmblemSanctuary: selectedShareDesign.isEmblemSanctuary,
      });
      setShareImageFeedback(
        outcome === 'downloaded' ? 'Image saved to your device' : 'Image ready to share'
      );
      window.setTimeout(() => setShareImageFeedback(null), 3000);
    } catch {
      setShareImageFeedback('Could not prepare image. Please try again.');
      window.setTimeout(() => setShareImageFeedback(null), 3500);
    } finally {
      setShareImageBusy(false);
    }
  };

  const handleSaveVerseImage = async () => {
    if (!shareModalVerse || shareSaveBusy || shareImageBusy) return;
    setShareSaveBusy(true);
    setShareImageFeedback(null);
    try {
      const verseUrl = buildVerseDeepLinkUrl(homeUrl, shareModalVerse.ref);
      const result = await downloadScriptureImage({
        verse: {
          id: shareModalVerse.verseNum,
          ref: shareModalVerse.ref,
          text: shareModalVerse.text,
          theme: location.book,
        },
        formattedDate: 'King James Version',
        dayName: selectedShareDesign.dayName,
        siteUrl: homeUrl,
        shareUrl: verseUrl,
        headerMeta: `${location.book.toUpperCase()}  ·  KJV BIBLE`,
        editionLabel: 'KJV BIBLE  ·  ARISE  ·  REVIVE  ·  IMPACT',
        backgroundImageUrl: selectedShareDesign.image,
        isEmblemSanctuary: selectedShareDesign.isEmblemSanctuary,
      });
      if (result.mode === 'preview' && result.url) {
        setIosPreview((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return { url: result.url!, filename: result.filename };
        });
      } else {
        setShareImageFeedback('Saved to your phone Gallery / Downloads');
        window.setTimeout(() => setShareImageFeedback(null), 3200);
      }
    } catch {
      setShareImageFeedback('Could not save image. Please try again.');
      window.setTimeout(() => setShareImageFeedback(null), 3500);
    } finally {
      setShareSaveBusy(false);
    }
  };

  const closeIosPreview = () => {
    setIosPreview((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  const handleFontStep = (delta: -1 | 1) => {
    const idx = FONT_SIZE_ORDER.indexOf(store.fontSize);
    const nextIdx = Math.max(0, Math.min(FONT_SIZE_ORDER.length - 1, idx + delta));
    updateStore((prev) => ({ ...prev, fontSize: FONT_SIZE_ORDER[nextIdx] }));
  };

  const handleImportBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = mergeImportedStudyJson(store, text);
      updateStore(() => result.store);
      if (authUser) {
        void uploadMergedStudyEntries(
          authUser.uid,
          Object.values(result.store.highlights),
          Object.values(result.store.notes)
        ).catch(() => {});
      }
      showToast(
        `Restored ${result.importedHighlights} highlight(s) and ${result.importedNotes} note(s).`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not import that backup file.');
    } finally {
      if (importFileRef.current) importFileRef.current.value = '';
    }
  };

  const filteredBooks = useMemo(() => {
    const q = bookFilter.trim().toLowerCase();
    return KJV_BOOKS.filter((b) => {
      if (!q && b.testament !== pickerTestament) return false;
      if (!q) return true;
      return b.name.toLowerCase().includes(q) || b.aliases.some((a) => a.includes(q));
    });
  }, [bookFilter, pickerTestament]);

  const savedEntries = useMemo(() => {
    const keys = new Set<string>([
      ...Object.keys(store.highlights),
      ...Object.keys(store.notes),
    ]);
    const list = Array.from(keys).map((key) => {
      const highlight = store.highlights[key];
      const note = store.notes[key];
      const base = note ?? highlight;
      return {
        key,
        book: base.book,
        chapter: base.chapter,
        verse: base.verse,
        ref: base.ref,
        textPreview: base.textPreview,
        highlight,
        note,
        updatedAt:
          note && highlight
            ? note.updatedAt > highlight.updatedAt
              ? note.updatedAt
              : highlight.updatedAt
            : base.updatedAt,
      };
    });

    const q = notesQuery.trim().toLowerCase();
    return list
      .filter((item) => {
        if (notesFilter === 'notes' && !item.note) return false;
        if (
          notesFilter !== 'all' &&
          notesFilter !== 'notes' &&
          item.highlight?.color !== notesFilter
        ) {
          return false;
        }
        if (!q) return true;
        return [item.ref, item.textPreview, item.note?.note ?? '']
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }, [store.highlights, store.notes, notesFilter, notesQuery]);

  const totalHighlights = Object.keys(store.highlights).length;
  const totalNotes = Object.keys(store.notes).length;

  const bookMatches = useMemo(() => {
    const q = chapterSearch.trim().toLowerCase();
    if (!q || !bookData || q.length < 2) return [];
    const results: Array<{ chapter: number; verse: number; text: string }> = [];
    for (const ch of bookData.chapters) {
      const chNum = Number.parseInt(ch.chapter, 10);
      for (const v of ch.verses) {
        if (v.text.toLowerCase().includes(q)) {
          results.push({ chapter: chNum, verse: Number.parseInt(v.verse, 10), text: v.text });
          if (results.length >= 60) return results;
        }
      }
    }
    return results;
  }, [chapterSearch, bookData]);

  const canGoPrev = location.chapter > 1 || location.book !== KJV_BOOKS[0].name;
  const canGoNext =
    location.chapter < bookMeta.chapters ||
    location.book !== KJV_BOOKS[KJV_BOOKS.length - 1].name;

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-200 ${
        isNight ? 'bg-[#0A0907] text-[#F1EAE0]' : 'bg-[#FAF8F3] text-[#1C1917]'
      }`}
    >
      {/* Top sanctuary bar */}
      <header className="sticky top-0 z-30 bg-[#070705] text-[#FAF5E9] border-b border-[#D4AF37]/25">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-10 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs sm:text-sm tracking-[0.04em] text-[#EED486] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Back to Home</span>
            <span className="sm:hidden">Home</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPickerTestament(bookMeta.testament);
              setPickerTab('books');
              setPickerOpen(true);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 border border-[#D4AF37]/45 hover:border-[#EED486] text-[#FAF5E9] transition-colors cursor-pointer min-w-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            <span className="font-display text-xs sm:text-sm tracking-[0.08em] truncate">
              {location.book} {location.chapter}
            </span>
          </button>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <MemberAccountButton
              authUser={authUser}
              syncing={cloudSyncing}
              onOpenSignIn={() => setShowAuthPanel(true)}
            />
            <button
              type="button"
              onClick={() => setNotesDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm tracking-[0.04em] text-[#E8DFCE] hover:text-[#EED486] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <NotebookPen className="w-4 h-4 text-[#D4AF37]" />
              <span className="hidden sm:inline">My Notes</span>
              {(totalHighlights > 0 || totalNotes > 0) && (
                <span className="tabular-nums text-[11px] text-[#EED486]">
                  ({totalHighlights + totalNotes})
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Secondary reading toolbar */}
      <div
        className={`border-b transition-colors ${
          isNight ? 'bg-[#11100C] border-[#D4AF37]/15' : 'bg-[#F3EFE6] border-[#E4DDD0]'
        }`}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-10 py-3 flex flex-wrap items-center justify-between gap-3">
          <form onSubmit={handleJumpSubmit} className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#8B8174] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              placeholder="Jump (e.g. John 3:16) or search book..."
              aria-label="Jump to scripture reference or search current book"
              className={`w-full pl-8 pr-3 py-2 text-xs border focus:outline-none focus:border-[#D4AF37] ${
                isNight
                  ? 'bg-[#070705] border-[#332E26] text-[#F1EAE0] placeholder:text-[#8E8474]'
                  : 'bg-white border-[#D9D1C2] text-[#1C1917] placeholder:text-[#8B8174]'
              }`}
            />
          </form>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('1 Chronicles', 4, 10)}
              className={`hidden md:inline-flex items-center px-3 py-2 text-[11px] tracking-[0.06em] uppercase border transition-colors cursor-pointer whitespace-nowrap ${
                isNight
                  ? 'border-[#D4AF37]/35 text-[#EED486] hover:bg-[#D4AF37]/10'
                  : 'border-[#D4AF37]/50 text-[#7F5E10] bg-white hover:bg-[#FAF8F3]'
              }`}
            >
              2027 Theme · 1 Chron 4:10
            </button>

            <div
              className={`inline-flex items-center border ${
                isNight ? 'border-[#332E26] bg-[#070705]' : 'border-[#D9D1C2] bg-white'
              }`}
            >
              <button
                type="button"
                onClick={() => handleFontStep(-1)}
                disabled={store.fontSize === 'sm'}
                aria-label="Decrease reading font size"
                className="px-2.5 py-1.5 text-xs font-serif hover:text-[#D4AF37] disabled:opacity-40 cursor-pointer"
              >
                A−
              </button>
              <span
                aria-hidden="true"
                className={`h-4 w-px ${isNight ? 'bg-[#332E26]' : 'bg-[#E4DDD0]'}`}
              />
              <button
                type="button"
                onClick={() => handleFontStep(1)}
                disabled={store.fontSize === 'xl'}
                aria-label="Increase reading font size"
                className="px-2.5 py-1.5 text-xs font-serif hover:text-[#D4AF37] disabled:opacity-40 cursor-pointer"
              >
                A+
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                updateStore((prev) => ({
                  ...prev,
                  theme: prev.theme === 'night' ? 'parchment' : 'night',
                }))
              }
              aria-label={isNight ? 'Switch to warm parchment reading mode' : 'Switch to night reading mode'}
              className={`inline-flex items-center justify-center w-9 h-8 border transition-colors cursor-pointer ${
                isNight
                  ? 'border-[#332E26] bg-[#070705] text-[#EED486] hover:border-[#D4AF37]'
                  : 'border-[#D9D1C2] bg-white text-[#4A443D] hover:border-[#7F5E10]'
              }`}
            >
              {isNight ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Main reading canvas */}
      <main className="flex-1 py-10 sm:py-14 px-5 sm:px-8">
        <div className="max-w-2xl mx-auto">
          {!authUser && (!guestMode || showAuthPanel) && (
            <div className="mb-8">
              <MemberChoiceBanner
                contextLabel="Keep Your Bible Study Across Devices"
                description="Sign in with Google to save your highlights, personal notes, and reading place across your phone and laptop — or continue as a guest on this device."
                isNight={isNight}
                onSignedIn={() => setShowAuthPanel(false)}
                onContinueGuest={() => {
                  setGuestMode(true);
                  setShowAuthPanel(false);
                }}
                onClose={guestMode ? () => setShowAuthPanel(false) : undefined}
              />
            </div>
          )}

          {/* Chapter header */}
          <div className="text-center pb-8 border-b border-[#D4AF37]/30">
            <p className="text-xs tracking-[0.16em] uppercase text-[#B08A24]">
              King James Version · Public Domain
            </p>
            <h1 className="mt-3 font-display text-3xl sm:text-4xl tracking-[0.04em] text-balance">
              {location.book} {location.chapter}
            </h1>
            <p
              className={`mt-3 text-xs leading-relaxed ${
                isNight ? 'text-[#B9B09E]' : 'text-[#6B6257]'
              }`}
            >
              {authUser
                ? 'Tap any verse to highlight it, add a personal note, copy, or share. Synced privately to your Google account.'
                : 'Tap any verse to highlight it, add a personal note, copy, or share. Your highlights and notes stay privately on this device.'}
            </p>
          </div>

          {/* Live feedback toast */}
          {feedback && (
            <div
              role="status"
              className={`mt-5 px-4 py-2.5 text-xs text-center border ${
                isNight
                  ? 'bg-[#17140E] border-[#D4AF37]/45 text-[#EED486]'
                  : 'bg-[#F3EFE6] border-[#D4AF37]/60 text-[#5C440C]'
              }`}
            >
              {feedback}
            </div>
          )}

          {/* Optional search results within current book */}
          {showChapterSearch && chapterSearch.trim().length >= 2 && (
            <section
              className={`mt-6 p-4 border space-y-3 ${
                isNight ? 'bg-[#14120D] border-[#332E26]' : 'bg-white border-[#D9D1C2]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs tracking-[0.08em] uppercase text-[#B08A24]">
                  Matches for “{chapterSearch}” in {location.book} ({bookMatches.length})
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowChapterSearch(false);
                    setChapterSearch('');
                  }}
                  aria-label="Close book search results"
                  className="text-xs hover:text-[#D4AF37] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {bookMatches.length === 0 ? (
                <p className={`text-xs ${isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]'}`}>
                  No verses matched in {location.book}. Try another word or switch books above.
                </p>
              ) : (
                <div className="max-h-56 overflow-y-auto divide-y divide-[#D4AF37]/15">
                  {bookMatches.map((m) => (
                    <button
                      key={`${m.chapter}-${m.verse}`}
                      type="button"
                      onClick={() => navigateTo(location.book, m.chapter, m.verse)}
                      className="w-full text-left py-2.5 hover:opacity-80 transition-opacity cursor-pointer"
                    >
                      <span className="text-xs font-medium text-[#B08A24] tabular-nums">
                        {location.book} {m.chapter}:{m.verse}
                      </span>
                      <p className="mt-0.5 text-xs leading-relaxed line-clamp-2">{m.text}</p>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Chapter verses */}
          <div className="mt-8">
            {loadingBook ? (
              <div className="py-20 flex flex-col items-center justify-center gap-3 text-sm opacity-75">
                <Loader2 className="w-5 h-5 animate-spin text-[#B08A24]" />
                <span>Loading {location.book} {location.chapter}...</span>
              </div>
            ) : bookError ? (
              <div
                role="alert"
                className={`p-6 border text-center space-y-4 ${
                  isNight ? 'bg-[#17120E] border-[#9A3412]/50' : 'bg-white border-[#9A3412]/40'
                }`}
              >
                <p className="text-sm">{bookError}</p>
                <button
                  type="button"
                  onClick={() => void loadBook(location.book)}
                  className="px-5 py-2 text-xs uppercase tracking-[0.08em] bg-[#D4AF37] text-[#0A0907] font-medium cursor-pointer"
                >
                  Try Again
                </button>
              </div>
            ) : currentChapter ? (
              <div className="space-y-1">
                {currentChapter.verses.map((v) => {
                  const verseNum = Number.parseInt(v.verse, 10);
                  const key = makeVerseKey(location.book, location.chapter, verseNum);
                  const hl = store.highlights[key];
                  const hlMeta = getHighlightMeta(hl?.color);
                  const note = store.notes[key];
                  const isSelected = selectedVerse === verseNum;
                  const isTarget = targetVerse === verseNum;

                  const bgClass = hlMeta
                    ? isNight
                      ? hlMeta.nightBg
                      : hlMeta.parchmentBg
                    : isSelected
                      ? isNight
                        ? 'bg-[#191610]'
                        : 'bg-[#F3EFE6]'
                      : '';

                  return (
                    <div
                      key={v.verse}
                      ref={(el) => {
                        verseRefs.current[verseNum] = el;
                      }}
                      className={`transition-colors duration-150 ${
                        isTarget && !hlMeta
                          ? isNight
                            ? 'ring-1 ring-[#D4AF37]/50'
                            : 'ring-1 ring-[#D4AF37]/65'
                          : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedVerse((prev) => (prev === verseNum ? null : verseNum))}
                        className={`w-full text-left px-3 py-2 font-serif transition-colors cursor-pointer ${
                          FONT_SIZE_CLASSES[store.fontSize]
                        } ${bgClass} ${
                          !hlMeta && !isSelected
                            ? isNight
                              ? 'hover:bg-[#14120D]'
                              : 'hover:bg-[#F3EFE6]/75'
                            : ''
                        }`}
                      >
                        <sup
                          className={`mr-2 text-[11px] font-sans font-medium tabular-nums select-none ${
                            isNight ? 'text-[#D4AF37]' : 'text-[#7F5E10]'
                          }`}
                        >
                          {v.verse}
                        </sup>
                        <span>{v.text}</span>
                        {note && (
                          <NotebookPen
                            aria-label="Has personal note"
                            className={`inline-block ml-2 w-3.5 h-3.5 -mt-0.5 ${
                              isNight ? 'text-[#EED486]' : 'text-[#7F5E10]'
                            }`}
                          />
                        )}
                      </button>

                      {/* Saved note quiet preview when collapsed */}
                      {note && !isSelected && (
                        <div
                          className={`mx-3 mb-2 px-3 py-1.5 text-xs italic border ${
                            isNight
                              ? 'bg-[#13110C] border-[#D4AF37]/25 text-[#D2C9B8]'
                              : 'bg-white border-[#E4DDD0] text-[#575049]'
                          }`}
                        >
                          {note.note}
                        </div>
                      )}

                      {/* Inline study tray when verse is tapped */}
                      {isSelected && (
                        <div
                          className={`mx-2 mb-4 p-4 border space-y-4 ${
                            isNight
                              ? 'bg-[#12100C] border-[#D4AF37]/40 text-[#F1EAE0]'
                              : 'bg-white border-[#D4AF37]/60 text-[#1C1917]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-display text-xs tracking-[0.12em] uppercase text-[#B08A24]">
                              {location.book} {location.chapter}:{verseNum}
                            </span>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleCopyVerse(verseNum, v.text)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border cursor-pointer ${
                                  isNight
                                    ? 'border-[#332E26] hover:border-[#D4AF37]'
                                    : 'border-[#D9D1C2] hover:border-[#7F5E10]'
                                }`}
                              >
                                {copiedKey === key ? (
                                  <Check className="w-3 h-3 text-[#B08A24]" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                {copiedKey === key ? 'Copied' : 'Copy'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setShareImageFeedback(null);
                                  setShareModalVerse({
                                    verseNum,
                                    ref: `${location.book} ${location.chapter}:${verseNum}`,
                                    text: v.text,
                                  });
                                }}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border font-medium cursor-pointer ${
                                  isNight
                                    ? 'border-[#D4AF37]/55 text-[#EED486] hover:bg-[#D4AF37]/15'
                                    : 'border-[#D4AF37]/75 bg-[#FAF8F3] text-[#7F5E10] hover:bg-[#F3EFE6]'
                                }`}
                              >
                                <ImageDown className="w-3 h-3" />
                                Share Image
                              </button>
                              <a
                                href={`https://wa.me/?text=${encodeURIComponent(
                                  buildVerseSharePayload(verseNum, v.text).text
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border ${
                                  isNight
                                    ? 'border-[#332E26] hover:border-[#D4AF37]'
                                    : 'border-[#D9D1C2] hover:border-[#7F5E10]'
                                }`}
                              >
                                <MessageCircle className="w-3 h-3" />
                                WhatsApp
                              </a>
                              <button
                                type="button"
                                onClick={() => setSelectedVerse(null)}
                                aria-label="Close verse options"
                                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Highlight swatches */}
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.08em] opacity-75">
                              <Highlighter className="w-3.5 h-3.5 text-[#B08A24]" />
                              Highlight
                            </span>
                            {HIGHLIGHT_OPTIONS.map((opt) => {
                              const active = hl?.color === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => handleToggleHighlight(verseNum, v.text, opt.id)}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border transition-colors cursor-pointer ${
                                    active
                                      ? `${opt.border} font-medium ${isNight ? 'bg-white/10' : 'bg-[#FAF8F3]'}`
                                      : isNight
                                        ? 'border-[#332E26] hover:border-[#D4AF37]/50'
                                        : 'border-[#E4DDD0] hover:border-[#7F5E10]/50'
                                  }`}
                                >
                                  <span className={`w-3 h-3 rounded-full ${opt.swatch}`} />
                                  {opt.label}
                                </button>
                              );
                            })}
                            {hl && (
                              <button
                                type="button"
                                onClick={() => handleClearHighlight(key, `${location.book} ${location.chapter}:${verseNum}`)}
                                className="text-[11px] underline opacity-75 hover:opacity-100 cursor-pointer"
                              >
                                Clear
                              </button>
                            )}
                          </div>

                          {/* Personal note editor */}
                          <div className="space-y-2">
                            <label
                              htmlFor={`verse-note-${verseNum}`}
                              className="block text-[11px] uppercase tracking-[0.08em] opacity-75"
                            >
                              Personal Note
                            </label>
                            <textarea
                              id={`verse-note-${verseNum}`}
                              rows={3}
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              placeholder="Write a personal reflection, prayer point, or sermon takeaway..."
                              className={`w-full px-3 py-2 text-xs leading-relaxed border focus:outline-none focus:border-[#D4AF37] resize-y ${
                                isNight
                                  ? 'bg-[#070705] border-[#332E26] text-[#F1EAE0] placeholder:text-[#7E7466]'
                                  : 'bg-[#FAF8F3] border-[#CFC7B7] text-[#1C1917] placeholder:text-[#9A9184]'
                              }`}
                            />
                            <div className="flex items-center justify-between gap-2">
                              {note ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteNote(key, `${location.book} ${location.chapter}:${verseNum}`)}
                                  className="inline-flex items-center gap-1 text-[11px] text-[#9A3412] hover:underline cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  Delete Note
                                </button>
                              ) : (
                                <span />
                              )}
                              <button
                                type="button"
                                onClick={() => handleSaveNote(verseNum, v.text)}
                                className="px-4 py-1.5 text-xs uppercase tracking-[0.06em] font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer"
                              >
                                Save Note
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Prev / Next Chapter navigation */}
          <nav
            aria-label="Chapter navigation"
            className="mt-12 pt-8 border-t border-[#D4AF37]/25 flex items-center justify-between gap-4"
          >
            <button
              type="button"
              disabled={!canGoPrev}
              onClick={goPrevChapter}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs tracking-[0.06em] uppercase border transition-colors cursor-pointer disabled:opacity-35 ${
                isNight
                  ? 'border-[#332E26] hover:border-[#D4AF37]'
                  : 'border-[#D9D1C2] bg-white hover:border-[#7F5E10]'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>

            <button
              type="button"
              onClick={() => {
                setPickerTab('chapters');
                setPickerOpen(true);
              }}
              className="text-xs tracking-[0.08em] uppercase text-[#B08A24] hover:underline cursor-pointer"
            >
              {location.chapter} / {bookMeta.chapters}
            </button>

            <button
              type="button"
              disabled={!canGoNext}
              onClick={goNextChapter}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs tracking-[0.06em] uppercase border transition-colors cursor-pointer disabled:opacity-35 ${
                isNight
                  ? 'border-[#332E26] hover:border-[#D4AF37]'
                  : 'border-[#D9D1C2] bg-white hover:border-[#7F5E10]'
              }`}
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          </nav>
        </div>
      </main>

      {/* Quiet footer */}
      <footer className="bg-[#070705] text-[#9E9484] border-t border-white/10 py-8 px-6 text-center text-xs">
        <p className="font-display tracking-[0.12em] text-[#E8DFCE]">
          {FELLOWSHIP_META.fullTitle} @{FELLOWSHIP_META.year}
        </p>
        <p className="mt-1">
          {authUser
            ? 'King James Version (Public Domain) · Synced privately to your Google account'
            : 'King James Version (Public Domain) · Highlights & notes are saved privately on this device'}
        </p>
      </footer>

      {/* Book & Chapter Picker Modal */}
      {pickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose Bible book and chapter"
          className="fixed inset-0 z-50 bg-[#050504]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPickerOpen(false);
          }}
        >
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col bg-[#FAF8F3] text-[#1C1917] border border-[#D4AF37]/50">
            <div className="bg-[#070705] text-[#FAF5E9] px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setPickerTab('books')}
                  className={`text-xs uppercase tracking-[0.1em] pb-1 border-b cursor-pointer ${
                    pickerTab === 'books'
                      ? 'border-[#D4AF37] text-[#EED486]'
                      : 'border-transparent text-[#A99F8D] hover:text-white'
                  }`}
                >
                  Books (66)
                </button>
                <button
                  type="button"
                  onClick={() => setPickerTab('chapters')}
                  className={`text-xs uppercase tracking-[0.1em] pb-1 border-b cursor-pointer ${
                    pickerTab === 'chapters'
                      ? 'border-[#D4AF37] text-[#EED486]'
                      : 'border-transparent text-[#A99F8D] hover:text-white'
                  }`}
                >
                  {location.book} Chapters
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Close book picker"
                className="text-[#CFC7B6] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {pickerTab === 'books' ? (
              <div className="p-5 overflow-y-auto space-y-4">
                {/* Fellowship quick jumps */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => navigateTo('1 Chronicles', 4, 10)}
                    className="px-3 py-1.5 bg-[#F3EFE6] border border-[#D4AF37]/55 text-[#7F5E10] hover:bg-[#EAE2D1] cursor-pointer"
                  >
                    1 Chronicles 4:10 (2027 Theme)
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('Joel', 2, 28)}
                    className="px-3 py-1.5 bg-[#F3EFE6] border border-[#D9D1C2] text-[#3B352E] hover:border-[#7F5E10] cursor-pointer"
                  >
                    Joel 2:28 (Fellowship Anchor)
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex border border-[#D9D1C2] bg-white">
                    <button
                      type="button"
                      onClick={() => setPickerTestament('OT')}
                      className={`px-3.5 py-1.5 text-xs cursor-pointer ${
                        pickerTestament === 'OT'
                          ? 'bg-[#1C1917] text-[#FAF8F3]'
                          : 'text-[#575049] hover:text-[#1C1917]'
                      }`}
                    >
                      Old Testament (39)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickerTestament('NT')}
                      className={`px-3.5 py-1.5 text-xs cursor-pointer ${
                        pickerTestament === 'NT'
                          ? 'bg-[#1C1917] text-[#FAF8F3]'
                          : 'text-[#575049] hover:text-[#1C1917]'
                      }`}
                    >
                      New Testament (27)
                    </button>
                  </div>

                  <input
                    type="text"
                    value={bookFilter}
                    onChange={(e) => setBookFilter(e.target.value)}
                    placeholder="Filter books..."
                    aria-label="Filter Bible books"
                    className="bg-white border border-[#D9D1C2] px-3 py-1.5 text-xs text-[#1C1917] focus:outline-none focus:border-[#7F5E10] w-48"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {filteredBooks.map((book) => {
                    const active = book.name === location.book;
                    return (
                      <button
                        key={book.name}
                        type="button"
                        onClick={() => {
                          setLocation({ book: book.name, chapter: 1 });
                          setTargetVerse(null);
                          setSelectedVerse(null);
                          setPickerTab('chapters');
                        }}
                        className={`text-left px-3 py-2 text-xs border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1C1917] text-[#FAF8F3] border-[#1C1917]'
                            : 'bg-white text-[#1C1917] border-[#E4DDD0] hover:border-[#7F5E10]'
                        }`}
                      >
                        <span className="block truncate font-medium">{book.name}</span>
                        <span
                          className={`text-[10px] tabular-nums ${
                            active ? 'text-[#EED486]' : 'text-[#7A7063]'
                          }`}
                        >
                          {book.chapters} {book.chapters === 1 ? 'chapter' : 'chapters'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="p-5 overflow-y-auto space-y-4">
                <p className="text-xs text-[#575049]">
                  Select a chapter in <span className="font-semibold text-[#1C1917]">{location.book}</span>:
                </p>
                <div className="grid grid-cols-5 sm:grid-cols-8 gap-2">
                  {Array.from({ length: bookMeta.chapters }, (_, i) => i + 1).map((ch) => {
                    const active = ch === location.chapter;
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => navigateTo(location.book, ch)}
                        className={`h-10 text-xs tabular-nums border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-semibold'
                            : 'bg-white border-[#E4DDD0] text-[#1C1917] hover:border-[#7F5E10]'
                        }`}
                      >
                        {ch}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Personal Highlights & Notes Drawer */}
      {notesDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="My Highlights and Personal Notes"
          className="fixed inset-0 z-50 bg-[#050504]/80 backdrop-blur-xs flex justify-end"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setNotesDrawerOpen(false);
          }}
        >
          <div className="w-full max-w-md h-full bg-[#FAF8F3] text-[#1C1917] border-l border-[#D4AF37]/40 flex flex-col">
            <div className="bg-[#070705] text-[#FAF5E9] px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm tracking-[0.12em] uppercase text-[#EED486]">
                  My Highlights &amp; Notes
                </h2>
                <p className="text-[11px] text-[#A99F8D] tabular-nums">
                  {totalHighlights} highlighted · {totalNotes}{' '}
                  {authUser ? 'synced to your Google account' : 'notes saved on this device'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNotesDrawerOpen(false)}
                aria-label="Close highlights and notes"
                className="text-[#CFC7B6] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-[#E4DDD0] space-y-3 bg-[#F3EFE6]">
              <input
                type="text"
                value={notesQuery}
                onChange={(e) => setNotesQuery(e.target.value)}
                placeholder="Search saved verses or notes..."
                aria-label="Search highlights and notes"
                className="w-full bg-white border border-[#D9D1C2] px-3 py-2 text-xs focus:outline-none focus:border-[#7F5E10]"
              />

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {(['all', 'notes'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setNotesFilter(tab)}
                    className={`px-2.5 py-1 border capitalize cursor-pointer ${
                      notesFilter === tab
                        ? 'bg-[#1C1917] text-[#FAF8F3] border-[#1C1917]'
                        : 'bg-white text-[#575049] border-[#D9D1C2] hover:border-[#7F5E10]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
                {HIGHLIGHT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNotesFilter(opt.id)}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 border cursor-pointer ${
                      notesFilter === opt.id
                        ? 'bg-[#1C1917] text-[#FAF8F3] border-[#1C1917]'
                        : 'bg-white text-[#575049] border-[#D9D1C2] hover:border-[#7F5E10]'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${opt.swatch}`} />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#E4DDD0]">
              {savedEntries.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#6B6257] leading-relaxed">
                  No highlights or notes match yet. Tap any verse while reading to highlight it or
                  record a personal reflection.
                </div>
              ) : (
                savedEntries.map((item) => {
                  const hlMeta = getHighlightMeta(item.highlight?.color);
                  return (
                    <div key={item.key} className="p-4 bg-[#FAF8F3] hover:bg-white transition-colors space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => navigateTo(item.book, item.chapter, item.verse)}
                          className="inline-flex items-center gap-2 font-display text-xs tracking-[0.08em] text-[#7F5E10] hover:underline cursor-pointer"
                        >
                          {hlMeta && <span className={`w-2.5 h-2.5 rounded-full ${hlMeta.swatch}`} />}
                          {item.ref}
                        </button>
                        <div className="flex items-center gap-2 text-[11px]">
                          {item.highlight && (
                            <button
                              type="button"
                              onClick={() => handleClearHighlight(item.key, item.ref)}
                              className="text-[#6B6257] hover:text-[#1C1917] cursor-pointer"
                            >
                              Unhighlight
                            </button>
                          )}
                          {item.note && (
                            <button
                              type="button"
                              onClick={() => handleDeleteNote(item.key, item.ref)}
                              className="text-[#9A3412] hover:underline cursor-pointer"
                            >
                              Delete Note
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs font-serif italic text-[#4A443D] line-clamp-2">
                        “{item.textPreview}”
                      </p>
                      {item.note && (
                        <p className="text-xs text-[#1C1917] leading-relaxed bg-white border border-[#E4DDD0] p-2.5">
                          {item.note.note}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Device backup / restore controls */}
            <div className="p-4 border-t border-[#E4DDD0] bg-[#F3EFE6] flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={totalHighlights === 0 && totalNotes === 0}
                onClick={() => exportBibleStudyJson(store)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-[11px] uppercase tracking-[0.06em] border border-[#1C1917] bg-white text-[#1C1917] hover:bg-[#FAF8F3] cursor-pointer disabled:opacity-45"
              >
                <Download className="w-3.5 h-3.5" />
                Export Backup
              </button>
              <button
                type="button"
                onClick={() => importFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-[11px] uppercase tracking-[0.06em] border border-[#D4AF37]/70 bg-white text-[#7F5E10] hover:bg-[#FAF8F3] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Backup
              </button>
              <input
                ref={importFileRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleImportBackup(e)}
                className="hidden"
              />
            </div>
          </div>
        </div>
      )}
      {/* Share Bible Verse as Image Modal (with all 12 selectable designs) */}
      {shareModalVerse && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Share ${shareModalVerse.ref} as an image`}
          className="fixed inset-0 z-50 bg-[#050504]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShareModalVerse(null);
          }}
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#FAF8F3] text-[#1C1917] border border-[#D4AF37]/50">
            <div className="sticky top-0 z-10 bg-[#070705] text-[#FAF5E9] px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xs sm:text-sm tracking-[0.12em] uppercase text-[#EED486]">
                  Share Verse as Image · {shareModalVerse.ref}
                </h2>
                <p className="text-[11px] text-[#A99F8D]">
                  Choose any of the {ALL_SCRIPTURE_DESIGNS.length} backdrops — includes direct link to this verse
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareModalVerse(null)}
                aria-label="Close share image dialog"
                className="text-[#CFC7B6] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Live card preview */}
              <div className="relative overflow-hidden border border-[#D4AF37]/45 bg-[#070705] text-[#FAF5E9] min-h-[260px] sm:min-h-[300px] flex flex-col justify-between p-6 text-center">
                {selectedShareDesign.isEmblemSanctuary ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[#050504] flex items-center justify-center overflow-hidden"
                  >
                    <div
                      className="absolute inset-0 opacity-75"
                      style={{
                        background:
                          'radial-gradient(circle at 50% 48%, rgba(212,175,55,0.28) 0%, rgba(127,94,16,0.12) 32%, rgba(7,7,5,0.92) 68%, #050504 100%)',
                      }}
                    />
                    <img
                      src={FELLOWSHIP_META.emblemImage}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-56 h-auto object-contain opacity-[0.2] mix-blend-lighten"
                    />
                  </div>
                ) : (
                  <img
                    src={selectedShareDesign.image}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center"
                  />
                )}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 ${selectedShareDesign.scrimClass}`}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-2.5 border border-[#D4AF37]/25"
                />

                <div className="relative z-10 flex flex-col items-center">
                  <p className="text-[10px] tracking-[0.18em] uppercase text-[#EED486]">
                    {FELLOWSHIP_META.fullTitle}
                  </p>
                  <p className="mt-1 text-[10px] tracking-[0.12em] uppercase text-[#CFC7B6]/90">
                    {location.book} · KJV Bible
                  </p>
                </div>

                <div className="relative z-10 py-4 px-2 sm:px-6">
                  <p className="font-serif italic text-base sm:text-lg leading-relaxed text-[#FAF5E9] [text-shadow:0_2px_14px_rgba(0,0,0,0.75)]">
                    “{shareModalVerse.text}”
                  </p>
                  <p className="mt-3 font-display text-xs tracking-[0.16em] uppercase text-[#EED486]">
                    {shareModalVerse.ref}
                  </p>
                </div>

                <div className="relative z-10 text-[10px] text-[#E8DFCE]/85 truncate">
                  {formatDisplayVerseUrl(homeUrl, shareModalVerse.ref)}
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleShareVerseImage()}
                  disabled={shareImageBusy || shareSaveBusy}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs uppercase tracking-[0.06em] font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer disabled:opacity-65"
                >
                  {shareImageBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImageDown className="w-3.5 h-3.5" />
                  )}
                  {shareImageBusy ? 'Creating Image...' : 'Share as Image'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveVerseImage()}
                  disabled={shareSaveBusy || shareImageBusy}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs uppercase tracking-[0.06em] font-medium bg-[#1C1917] text-[#FAF5E9] hover:bg-[#322D28] transition-colors cursor-pointer disabled:opacity-65"
                >
                  {shareSaveBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  {shareSaveBusy ? 'Saving...' : 'Save to Phone'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyVerse(shareModalVerse.verseNum, shareModalVerse.text)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs uppercase tracking-[0.06em] border border-[#D9D1C2] bg-white text-[#1C1917] hover:border-[#7F5E10] transition-colors cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Verse &amp; Link
                </button>
              </div>

              {shareImageFeedback && (
                <p role="status" className="text-center text-xs font-medium text-[#7F5E10]">
                  {shareImageFeedback}
                </p>
              )}

              {/* 12 selectable designs (Bible reader only) */}
              <div className="space-y-2.5 pt-2 border-t border-[#E4DDD0]">
                <p className="text-xs tracking-[0.12em] uppercase text-[#7F5E10]">
                  Choose Background Design ({ALL_SCRIPTURE_DESIGNS.length} Styles)
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                  {ALL_SCRIPTURE_DESIGNS.map((design) => {
                    const active = selectedShareDesign.id === design.id;
                    return (
                      <button
                        key={design.id}
                        type="button"
                        onClick={() => setSelectedShareDesignId(design.id)}
                        aria-pressed={active}
                        className={`group text-left transition-all cursor-pointer focus-visible:outline-none ${
                          active
                            ? 'ring-2 ring-[#D4AF37] ring-offset-2 ring-offset-[#FAF8F3]'
                            : 'opacity-85 hover:opacity-100'
                        }`}
                      >
                        <div className="aspect-[16/10] w-full bg-[#070705] overflow-hidden border border-[#D4AF37]/35 flex items-center justify-center">
                          {design.isEmblemSanctuary ? (
                            <img
                              src={FELLOWSHIP_META.emblemImage}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 object-contain opacity-90"
                            />
                          ) : (
                            <img
                              src={design.image}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                            />
                          )}
                        </div>
                        <span
                          className={`block mt-1 text-[10px] tracking-[0.02em] truncate ${
                            active ? 'font-semibold text-[#7F5E10]' : 'text-[#575049]'
                          }`}
                        >
                          {design.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* iPhone / iPad Save-to-Photos preview modal */}
      {iosPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Save scripture image to Photos"
          className="fixed inset-0 z-[60] bg-[#050504]/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-[#0D0B07] border border-[#D4AF37]/40 p-5 text-center space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-xs tracking-[0.12em] uppercase text-[#EED486]">
                Save to Photos
              </p>
              <button
                type="button"
                onClick={closeIosPreview}
                aria-label="Close image preview"
                className="p-1 text-[#CFC7B6] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={iosPreview.url}
              alt="Bible scripture card preview"
              className="w-full h-auto border border-[#D4AF37]/30"
            />
            <p className="text-xs leading-relaxed text-[#CFC7B6]">
              Press and hold the image above, then tap{' '}
              <span className="text-[#FAF5E9] font-medium">Save to Photos</span> to add it directly
              to your gallery.
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <a
                href={iosPreview.url}
                download={iosPreview.filename}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-[0.06em] border border-[#D4AF37]/55 text-[#EED486] hover:text-white"
              >
                <Download className="w-3.5 h-3.5" />
                Save File
              </a>
              <button
                type="button"
                onClick={closeIosPreview}
                className="px-4 py-2 text-xs uppercase tracking-[0.06em] bg-[#D4AF37] text-[#0A0907] font-medium cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
