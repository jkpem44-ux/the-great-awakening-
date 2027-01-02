import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowLeftRight,
  BookMarked,
  BookOpen,
  BookText,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  Flame,
  Highlighter,
  Home,
  ImageDown,
  Loader2,
  Menu,
  Moon,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  ScrollText,
  Search,
  Share2,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import {
  BIBLE_VERSIONS,
  DEFAULT_BIBLE_VERSION_ID,
  DEFAULT_STUDY_COMMENTARY_ID,
  getBibleVersion,
  getCommentaryTraditionBadge,
  getStudyCommentary,
  isChurchFatherCommentary,
  STUDY_COMMENTARIES,
} from '../data/bibleVersions';
import {
  formatVerseSelectionRef,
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
import { copyTextWithFallback, isMobileOrNativeDevice } from '../utils/deviceAndClipboard';
import {
  pauseNaturalSpeech,
  preloadBibleVoices,
  resumeNaturalSpeech,
  speakNaturalVerses,
  stopNaturalSpeech,
} from '../utils/bibleVoice';
import {
  loadUserPreferences,
  subscribeUserPreferences,
  type UserPreferences,
} from '../utils/userPreferences';
import { AudioNarrationBar } from './AudioNarrationBar';
import { BackgroundAudioPill } from './BackgroundAudioPill';
import { StudyTipBanner } from './StudyTipBanner';
import { recordFellowshipActivity } from '../utils/fellowshipStreak';
import { rescheduleStreakReminder } from '../utils/fellowshipNotifications';
import {
  fetchBibleChapter,
  fetchChapterCommentary,
  fetchChapterCrossReferences,
  fetchVerseSnippet,
  RELATED_FILTER_OPTIONS,
  selectDiverseRelatedRefs,
  studyEntryCoversVerse,
  type BibleChapterData,
  type CrossReferenceItem,
  type RelatedFilterMode,
  type StudyNoteEntry,
} from '../utils/bibleService';
import {
  exportBibleStudyJson,
  loadBibleLocalUiPrefs,
  loadBibleStudyStore,
  makeVerseKey,
  mergeImportedStudyJson,
  saveBibleLocalUiPrefs,
  saveBibleStudyStore,
  type BibleRecentEntry,
  type BibleStudyStore,
  type HighlightColor,
} from '../utils/bibleStudyStorage';
import {
  BIBLE_OFFLINE_UPDATED_EVENT,
  getExpectedVersionChapters,
  getOfflineLibraryStats,
} from '../utils/bibleOfflineDb';
import {
  getVersionSavedPercent,
  isVersionFullySaved,
  startFullVersionDownload,
  stopVersionDownload,
  subscribeBibleDownloads,
  type BibleDownloadSnapshot,
} from '../utils/bibleDownloadManager';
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
import {
  FONT_SIZE_CLASSES,
  FONT_SIZE_ONLY_CLASSES,
  FONT_SIZE_ORDER,
  getHighlightMeta,
  HIGHLIGHT_OPTIONS,
  LINE_SPACING_CLASSES,
  OFFICIAL_LOGO_URL,
} from './bible/BibleConstants';
import {
  BibleBooksSection,
  BibleHighlightsSection,
  BibleNotesSection,
  BibleSearchSection,
} from './bible/BibleStudySections';
import { BibleExplorePanel, type ExplorePanelTab } from './bible/BibleExplorePanel';
import { BibleStandaloneStudySection } from './bible/BibleStandaloneStudySection';
import { BibleGrowSection } from './bible/BibleGrowSection';
import { BibleCompareModal } from './bible/BibleCompareModal';
import { BibleAllCommentariesModal } from './bible/BibleAllCommentariesModal';
import { acquireBodyScrollLock } from '../utils/bodyScrollLock';
import {
  adoptOverlayHistoryStep,
  consumeHistoryStepEvent,
  pushHistoryStepEvent,
  useOverlayHistoryStep,
} from '../utils/backNavigation';

interface BibleReaderPageProps {
  initialRef?: string | null;
  authUser?: User | null;
  onBack: () => void;
  onShareAsTestimony?: (prefill: { body: string }) => void;
}

type ReaderSection = 'read' | 'study' | 'grow' | 'books' | 'search' | 'highlights' | 'notes';

export function BibleReaderPage({
  initialRef,
  authUser = null,
  onBack,
  onShareAsTestimony,
}: BibleReaderPageProps) {
  const [store, setStore] = useState<BibleStudyStore>(() => loadBibleStudyStore());
  const [uiPrefs, setUiPrefs] = useState(() => loadBibleLocalUiPrefs());
  const [guestMode, setGuestMode] = useState<boolean>(() => hasChosenGuestMode());
  const [showAuthPanel, setShowAuthPanel] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const syncedUidRef = useRef<string | null>(null);
  const lastSavedStateKeyRef = useRef<string>('');

  const [section, setSection] = useState<ReaderSection>('read');
  const [returnToStudyOnBookPick, setReturnToStudyOnBookPick] = useState(false);
  const [booksSelectedBookName, setBooksSelectedBookName] = useState<string | null>(null);
  const [searchSeed, setSearchSeed] = useState('');
  const [searchNonce, setSearchNonce] = useState(0);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [exploreOpen, setExploreOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : false
  );
  const [exploreTab, setExploreTab] = useState<ExplorePanelTab>('explore');
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [versionFilter, setVersionFilter] = useState('');
  const [offlineVersionIds, setOfflineVersionIds] = useState<Set<string>>(() => new Set());
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);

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
  const [downloadSnap, setDownloadSnap] = useState<BibleDownloadSnapshot>({
    activeVersionIds: [],
    progressByVersion: {},
    stats: null,
  });
  const [spotlightVerses, setSpotlightVerses] = useState<number[]>([]);

  interface BibleNavSnapshot {
    section: ReaderSection;
    book: string;
    chapter: number;
    versionId: string;
    targetVerse: number | null;
    spotlightVerses: number[];
    booksSelectedBookName: string | null;
  }
  const bibleNavHistoryRef = useRef<BibleNavSnapshot[]>([]);
  const searchScrollYRef = useRef<number>(0);

  // Multi-verse selection (array of verse numbers in current chapter)
  const [selectedVerses, setSelectedVerses] = useState<number[]>([]);

  const [chapterData, setChapterData] = useState<BibleChapterData | null>(null);
  const [loadingChapter, setLoadingChapter] = useState(true);
  const [chapterError, setChapterError] = useState<string | null>(null);
  const chapterRequestIdRef = useRef(0);
  const isMobileDevice = useMemo(() => isMobileOrNativeDevice(), []);

  const [crossRefs, setCrossRefs] = useState<Map<number, CrossReferenceItem[]>>(() => new Map());
  const [loadingCrossRefs, setLoadingCrossRefs] = useState(false);
  const [chapterCommentary, setChapterCommentary] = useState<StudyNoteEntry[]>([]);
  const [loadingCommentary, setLoadingCommentary] = useState(false);
  const [inlineStudyOpen, setInlineStudyOpen] = useState(true);
  const [inlineCardTab, setInlineCardTab] = useState<'study' | 'related'>('study');
  const [relatedFilter, setRelatedFilter] = useState<RelatedFilterMode>('balanced');
  const [inlineShowAllRelated, setInlineShowAllRelated] = useState(false);
  const [footerSnippets, setFooterSnippets] = useState<Record<string, string>>({});
  const [onlineRefreshNonce, setOnlineRefreshNonce] = useState(0);

  useEffect(() => {
    const handleOnline = () => {
      setOnlineRefreshNonce((n) => n + 1);
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [copiedState, setCopiedState] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [shareModalData, setShareModalData] = useState<{
    ref: string;
    firstVerseNum: number;
    text: string;
  } | null>(null);
  const [selectedShareDesignId, setSelectedShareDesignId] = useState<string>('horizon');
  const [shareImageBusy, setShareImageBusy] = useState(false);
  const [shareSaveBusy, setShareSaveBusy] = useState(false);
  const [shareImageFeedback, setShareImageFeedback] = useState<string | null>(null);
  const [iosPreview, setIosPreview] = useState<{ url: string; filename: string } | null>(null);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [compareVersesOverride, setCompareVersesOverride] = useState<number[] | null>(null);
  const [allCommentariesVerses, setAllCommentariesVerses] = useState<number[] | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [audioBarOpen, setAudioBarOpen] = useState(false);
  const [activeSpokenVerseIdx, setActiveSpokenVerseIdx] = useState<number | null>(null);
  const [userPrefs, setUserPrefs] = useState<UserPreferences>(() => loadUserPreferences());
  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

  const verseRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const homeUrl = useMemo(() => getPublicSiteBaseUrl(), []);
  const version = useMemo(
    () => getBibleVersion(uiPrefs.preferredVersion || DEFAULT_BIBLE_VERSION_ID),
    [uiPrefs.preferredVersion]
  );
  const showHighlights = uiPrefs.showHighlights;
  const commentaryId = uiPrefs.preferredCommentary || DEFAULT_STUDY_COMMENTARY_ID;
  const isNight = store.theme === 'night';
  const bookMeta = useMemo(() => getBookMeta(location.book) ?? KJV_BOOKS[12], [location.book]);

  const selectedShareDesign = useMemo(
    () =>
      ALL_SCRIPTURE_DESIGNS.find((d) => d.id === selectedShareDesignId) ??
      ALL_SCRIPTURE_DESIGNS[0],
    [selectedShareDesignId]
  );

  const showToast = useCallback((msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const updateStore = useCallback((updater: (prev: BibleStudyStore) => BibleStudyStore) => {
    setStore((prev) => {
      const next = updater(prev);
      saveBibleStudyStore(next);
      return next;
    });
  }, []);

  const updateUiPrefs = useCallback(
    (updater: (prev: typeof uiPrefs) => typeof uiPrefs) => {
      setUiPrefs((prev) => {
        const next = updater(prev);
        saveBibleLocalUiPrefs(next);
        return next;
      });
    },
    []
  );

  useEffect(() => {
    return () => {
      if (iosPreview?.url) URL.revokeObjectURL(iosPreview.url);
    };
  }, [iosPreview]);

  useEffect(() => {
    return subscribeBibleDownloads(setDownloadSnap);
  }, []);

  useEffect(() => {
    const refreshOffline = () => {
      void getOfflineLibraryStats()
        .then((stats) => setOfflineVersionIds(new Set(stats.downloadedVersionIds)))
        .catch(() => {
          // non-fatal
        });
    };
    refreshOffline();
    window.addEventListener(BIBLE_OFFLINE_UPDATED_EVENT, refreshOffline);
    return () => window.removeEventListener(BIBLE_OFFLINE_UPDATED_EVENT, refreshOffline);
  }, [versionModalOpen]);

  const pushBibleHistory = useCallback((opts?: { skipBrowserPush?: boolean }) => {
    const snap: BibleNavSnapshot = {
      section,
      book: location.book,
      chapter: location.chapter,
      versionId: version.id,
      targetVerse,
      spotlightVerses,
      booksSelectedBookName,
    };
    if (section === 'search') {
      searchScrollYRef.current = window.scrollY;
    }
    bibleNavHistoryRef.current.push(snap);
    if (bibleNavHistoryRef.current.length > 35) bibleNavHistoryRef.current.shift();
    if (!opts?.skipBrowserPush) {
      pushHistoryStepEvent();
    }
  }, [section, location.book, location.chapter, version.id, targetVerse, spotlightVerses, booksSelectedBookName]);

  const goBackOneBibleStep = useCallback(
    (opts?: { fromUiButton?: boolean }): boolean => {
      const prev = bibleNavHistoryRef.current.pop();
      if (prev) {
        if (opts?.fromUiButton) {
          consumeHistoryStepEvent();
        }
        setSection(prev.section);
        setLocation({ book: prev.book, chapter: prev.chapter });
        if (prev.versionId && prev.versionId !== version.id) {
          updateUiPrefs((curr) => ({ ...curr, preferredVersion: prev.versionId }));
        }
        setTargetVerse(prev.targetVerse);
        setSpotlightVerses(prev.spotlightVerses);
        setSelectedVerses([]);
        setBooksSelectedBookName(prev.booksSelectedBookName);
        if (prev.section === 'search') {
          window.requestAnimationFrame(() => {
            window.scrollTo({ top: searchScrollYRef.current, behavior: 'auto' });
          });
        }
        return true;
      }
      if (booksSelectedBookName) {
        setBooksSelectedBookName(null);
        return true;
      }
      if (section !== 'read') {
        setSection('read');
        setSpotlightVerses([]);
        return true;
      }
      return false;
    },
    [booksSelectedBookName, section, version.id, updateUiPrefs]
  );

  // Track internal modal/drawer overlays in browser history so phone Back always closes them first
  const isMobileExploreOpen =
    exploreOpen && typeof window !== 'undefined' && window.innerWidth < 1280;
  useOverlayHistoryStep(Boolean(iosPreview));
  useOverlayHistoryStep(compareModalOpen);
  useOverlayHistoryStep(noteModalOpen);
  useOverlayHistoryStep(Boolean(shareModalData));
  useOverlayHistoryStep(versionModalOpen);
  useOverlayHistoryStep(mobileToolsOpen);
  useOverlayHistoryStep(mobileNavOpen);
  useOverlayHistoryStep(isMobileExploreOpen);

  useEffect(() => {
    const hasModalOpen =
      versionModalOpen ||
      noteModalOpen ||
      Boolean(shareModalData) ||
      Boolean(iosPreview) ||
      compareModalOpen ||
      mobileNavOpen;
    if (!hasModalOpen) return;
    return acquireBodyScrollLock();
  }, [versionModalOpen, noteModalOpen, shareModalData, iosPreview, compareModalOpen, mobileNavOpen]);

  useEffect(() => {
    const closeTopmost = (): boolean => {
      if (iosPreview) {
        setIosPreview((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return null;
        });
        return true;
      }
      if (allCommentariesVerses) {
        setAllCommentariesVerses(null);
        return true;
      }
      if (compareModalOpen) {
        setCompareModalOpen(false);
        setCompareVersesOverride(null);
        return true;
      }
      if (noteModalOpen) {
        setNoteModalOpen(false);
        return true;
      }
      if (shareModalData) {
        setShareModalData(null);
        return true;
      }
      if (versionModalOpen) {
        setVersionModalOpen(false);
        setVersionFilter('');
        return true;
      }
      if (showAuthPanel) {
        setShowAuthPanel(false);
        return true;
      }
      if (mobileToolsOpen) {
        setMobileToolsOpen(false);
        return true;
      }
      if (mobileNavOpen) {
        setMobileNavOpen(false);
        return true;
      }
      if (exploreOpen && typeof window !== 'undefined' && window.innerWidth < 1280) {
        setExploreOpen(false);
        return true;
      }
      return goBackOneBibleStep();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTopmost();
    };
    const onBackOverlay = (e: Event) => {
      if (closeTopmost()) e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [
    iosPreview,
    allCommentariesVerses,
    compareModalOpen,
    noteModalOpen,
    shareModalData,
    versionModalOpen,
    showAuthPanel,
    mobileToolsOpen,
    mobileNavOpen,
    exploreOpen,
    goBackOneBibleStep,
  ]);

  useEffect(() => {
    preloadBibleVoices();
    recordFellowshipActivity('bible');
    void rescheduleStreakReminder();
  }, [location.book, location.chapter]);

  // Stay synced with App Settings (audio, line spacing, font size, translation)
  useEffect(() => {
    const unsub = subscribeUserPreferences((p) => {
      setUserPrefs(p);
      if (!p.narrationEnabled) {
        stopNaturalSpeech();
        setIsSpeaking(false);
        setIsPaused(false);
        setActiveSpokenVerseIdx(null);
        setAudioBarOpen(false);
      }
    });
    const syncBiblePrefs = () => {
      setStore(loadBibleStudyStore());
      setUiPrefs(loadBibleLocalUiPrefs());
    };
    window.addEventListener('ga-bible-prefs-sync', syncBiblePrefs);
    return () => {
      unsub();
      window.removeEventListener('ga-bible-prefs-sync', syncBiblePrefs);
    };
  }, []);

  // Cancel any ongoing Audio Bible narration when chapter, version, or page changes
  useEffect(() => {
    if (!speechSupported) return;
    stopNaturalSpeech();
    setIsSpeaking(false);
    setIsPaused(false);
    setActiveSpokenVerseIdx(null);
    return () => {
      stopNaturalSpeech();
    };
  }, [speechSupported, location.book, location.chapter, version.id, section]);

  // Deep-link updates from parent hash changes
  useEffect(() => {
    if (!initialRef) return;
    const parsed = parseScriptureReference(initialRef);
    if (parsed) {
      setSection('read');
      setLocation({ book: parsed.book, chapter: parsed.chapter });
      setTargetVerse(parsed.verse ?? null);
      if (parsed.verse) {
        if (parsed.endVerse && parsed.endVerse > parsed.verse) {
          const range: number[] = [];
          for (let v = parsed.verse; v <= Math.min(parsed.endVerse, parsed.verse + 20); v += 1) {
            range.push(v);
          }
          setSelectedVerses(range);
        } else {
          setSelectedVerses([parsed.verse]);
        }
      }
    }
  }, [initialRef]);

  // Google account cloud sync (non-blocking — Bible ALWAYS works even if sync fails!)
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
          showToast(`Synced ${mergedLocalCount} saved item(s) to Google`);
        }
      })
      .catch((err) => {
        console.warn('[bibleSync] Failed to load cloud study data:', err);
      })
      .finally(() => {
        if (active) setCloudSyncing(false);
      });

    return () => {
      active = false;
    };
  }, [authUser, initialRef, showToast]);

  // Track last-read & recents locally
  useEffect(() => {
    updateStore((prev) => {
      if (prev.lastRead.book === location.book && prev.lastRead.chapter === location.chapter) {
        return prev;
      }
      return { ...prev, lastRead: { book: location.book, chapter: location.chapter } };
    });

    updateUiPrefs((prev) => {
      const entry: BibleRecentEntry = {
        book: location.book,
        chapter: location.chapter,
        versionId: version.id,
        visitedAt: new Date().toISOString(),
      };
      const filtered = prev.recents.filter(
        (r) => !(r.book === entry.book && r.chapter === entry.chapter && r.versionId === entry.versionId)
      );
      return { ...prev, recents: [entry, ...filtered].slice(0, 6) };
    });
  }, [location.book, location.chapter, version.id, updateStore, updateUiPrefs]);

  // Debounced cloud study state sync
  useEffect(() => {
    if (!authUser || syncedUidRef.current !== authUser.uid) return;
    const stateKey = `${location.book}|${location.chapter}|${store.fontSize}|${store.theme}`;
    if (lastSavedStateKeyRef.current === stateKey) return;
    const timer = window.setTimeout(() => {
      lastSavedStateKeyRef.current = stateKey;
      void saveCloudStudyState(authUser.uid, location, store.fontSize, store.theme).catch((err) =>
        console.warn('[bibleSync] Failed to save study state:', err)
      );
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [authUser, location, store.fontSize, store.theme]);

  // Resilient multi-provider chapter loader (guards against out-of-order responses)
  const loadChapter = useCallback(async (verId: string, bookName: string, chNum: number) => {
    const requestId = ++chapterRequestIdRef.current;
    setLoadingChapter(true);
    setChapterError(null);
    try {
      const data = await fetchBibleChapter(verId, bookName, chNum);
      if (chapterRequestIdRef.current !== requestId) return;
      setChapterData(data);
    } catch (err) {
      if (chapterRequestIdRef.current !== requestId) return;
      setChapterError(
        err instanceof Error
          ? err.message
          : 'Could not load this chapter right now. Please tap Retry.'
      );
      setChapterData(null);
    } finally {
      if (chapterRequestIdRef.current === requestId) {
        setLoadingChapter(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadChapter(version.id, location.book, location.chapter);
  }, [version.id, location.book, location.chapter, loadChapter]);

  // Load OpenBible cross-references silently in background (auto-upgrades when back online)
  useEffect(() => {
    let active = true;
    setLoadingCrossRefs(true);
    fetchChapterCrossReferences(location.book, location.chapter)
      .then((map) => {
        if (active) setCrossRefs(map);
      })
      .finally(() => {
        if (active) setLoadingCrossRefs(false);
      });
    return () => {
      active = false;
    };
  }, [location.book, location.chapter, onlineRefreshNonce]);

  // Load Study Bible commentary when user opens Study page or taps a verse inline
  const shouldLoadCommentary =
    section === 'study' || (section === 'read' && selectedVerses.length > 0 && inlineStudyOpen);
  useEffect(() => {
    if (!shouldLoadCommentary) return;
    let active = true;
    setLoadingCommentary(true);
    fetchChapterCommentary(commentaryId, location.book, location.chapter)
      .then((entries) => {
        if (active) setChapterCommentary(entries);
      })
      .finally(() => {
        if (active) setLoadingCommentary(false);
      });
    return () => {
      active = false;
    };
  }, [shouldLoadCommentary, commentaryId, location.book, location.chapter, onlineRefreshNonce]);

  // Reset inline related expansion when verse selection, chapter, or filter changes
  useEffect(() => {
    setInlineShowAllRelated(false);
  }, [location.book, location.chapter, selectedVerses.join(','), relatedFilter]);

  // Compute merged, unique related scriptures for the currently tapped verse(s)
  const inlineRelatedAll = useMemo(() => {
    if (selectedVerses.length === 0) return [];
    const dedupe = new Map<string, CrossReferenceItem>();
    for (const v of selectedVerses) {
      for (const item of crossRefs.get(v) ?? []) {
        const k = `${item.book}|${item.chapter}|${item.verse}`;
        const existing = dedupe.get(k);
        if (!existing || item.score > existing.score) {
          dedupe.set(k, item);
        }
      }
    }
    return Array.from(dedupe.values());
  }, [crossRefs, selectedVerses]);

  const inlineRelatedFiltered = useMemo(
    () => selectDiverseRelatedRefs(inlineRelatedAll, relatedFilter),
    [inlineRelatedAll, relatedFilter]
  );

  // Compute bottom-of-chapter "Further Study / Connected Scriptures" with precision + diversity
  const chapterRelatedGroups = useMemo(() => {
    const groups: Array<{ sourceVerse: number; refs: CrossReferenceItem[]; totalForVerse: number }> = [];
    const sorted = Array.from(crossRefs.entries())
      .map(([v, refs]) => {
        const filtered = selectDiverseRelatedRefs(refs, relatedFilter, 4);
        const peakScore = filtered[0]?.score ?? 0;
        const rank = peakScore + filtered.length * 18;
        return { v, refs: filtered, totalForVerse: refs.length, rank };
      })
      .filter((entry) => entry.refs.length > 0)
      .sort((a, b) => b.rank - a.rank)
      .slice(0, 6)
      .sort((a, b) => a.v - b.v);

    for (const entry of sorted) {
      groups.push({
        sourceVerse: entry.v,
        refs: entry.refs,
        totalForVerse: entry.totalForVerse,
      });
    }
    return groups;
  }, [crossRefs, relatedFilter]);

  // Lazy-fetch scripture preview snippets for ALL visible footer cards AND inline related cards
  useEffect(() => {
    let active = true;
    const footerFlat = chapterRelatedGroups.flatMap((g) => g.refs);
    const inlineFlat =
      inlineCardTab === 'related'
        ? inlineRelatedFiltered.slice(0, inlineShowAllRelated ? 30 : 8)
        : [];
    const seen = new Set<string>();
    const combined: CrossReferenceItem[] = [];
    for (const refItem of [...inlineFlat, ...footerFlat]) {
      const k = `${version.id}|${refItem.ref}`;
      if (seen.has(k) || footerSnippets[k] !== undefined) continue;
      seen.add(k);
      combined.push(refItem);
    }

    for (const refItem of combined) {
      const k = `${version.id}|${refItem.ref}`;
      void fetchVerseSnippet(
        version.id,
        refItem.book,
        refItem.chapter,
        refItem.verse,
        refItem.endVerse
      ).then((text) => {
        if (!active) return;
        setFooterSnippets((prev) => (prev[k] !== undefined ? prev : { ...prev, [k]: text }));
      });
    }
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterRelatedGroups, inlineRelatedFiltered, inlineCardTab, inlineShowAllRelated, version.id]);

  // Scroll to target verse when jumping from search/deep-link/cross-ref
  useEffect(() => {
    if (section !== 'read' || !chapterData || targetVerse === null) return;
    const timer = window.setTimeout(() => {
      const el = verseRefs.current[targetVerse];
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 140);
    return () => window.clearTimeout(timer);
  }, [section, chapterData, targetVerse]);

  const navigateTo = (
    book: string,
    chapter: number,
    verse?: number,
    opts?: {
      switchVersion?: string;
      spotlight?: boolean;
      spotlightList?: number[];
      skipBrowserPush?: boolean;
    }
  ) => {
    const meta = getBookMeta(book);
    if (!meta) return;
    const safeCh = Math.max(1, Math.min(meta.chapters, chapter));
    const nextTarget = verse ?? null;
    const moved =
      Boolean(opts?.switchVersion && opts.switchVersion !== version.id) ||
      section !== 'read' ||
      meta.name !== location.book ||
      safeCh !== location.chapter ||
      nextTarget !== targetVerse;
    if (moved) {
      pushBibleHistory({ skipBrowserPush: opts?.skipBrowserPush });
    }
    if (opts?.switchVersion) {
      updateUiPrefs((prev) => ({ ...prev, preferredVersion: opts.switchVersion! }));
    }
    setSection('read');
    setLocation({ book: meta.name, chapter: safeCh });
    setTargetVerse(nextTarget);
    if (opts?.spotlightList && opts.spotlightList.length > 0) {
      setSpotlightVerses(opts.spotlightList);
      setSelectedVerses([]);
    } else if (opts?.spotlight && verse) {
      setSpotlightVerses([verse]);
      setSelectedVerses([]);
    } else {
      setSpotlightVerses([]);
      setSelectedVerses(verse ? [verse] : []);
    }
    setMobileNavOpen(false);
    setMobileToolsOpen(false);
    if (!verse) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const openSection = (next: ReaderSection, opts?: { returnToStudy?: boolean }) => {
    if (next !== section) {
      pushBibleHistory();
    }
    setSpotlightVerses([]);
    if (next !== 'books') {
      setBooksSelectedBookName(null);
    }
    setReturnToStudyOnBookPick(next === 'books' && Boolean(opts?.returnToStudy));
    setSection(next);
    setMobileNavOpen(false);
    setMobileToolsOpen(false);
    if (next === 'search') {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: searchScrollYRef.current, behavior: 'auto' });
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleBooksSelectName = useCallback(
    (nextBookName: string | null) => {
      if (nextBookName && !booksSelectedBookName) {
        pushBibleHistory();
      }
      setBooksSelectedBookName(nextBookName);
    },
    [booksSelectedBookName, pushBibleHistory]
  );

  const handleSaveHighlightLabel = (color: HighlightColor, label: string) => {
    updateUiPrefs((prev) => {
      const nextLabels = { ...(prev.highlightLabels ?? {}) };
      const cleaned = label.trim().slice(0, 28);
      if (cleaned) nextLabels[color] = cleaned;
      else delete nextLabels[color];
      return { ...prev, highlightLabels: nextLabels };
    });
    showToast(label.trim() ? `Saved label for ${color}` : `Cleared label for ${color}`);
  };

  const handleQuickSearch = (queryText: string) => {
    if (section !== 'search') {
      pushBibleHistory();
    }
    setSpotlightVerses([]);
    setSearchSeed(queryText);
    setSearchNonce((n) => n + 1);
    setSection('search');
    setMobileNavOpen(false);
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      setExploreOpen(false);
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

  // Multi-verse toggle selection
  const toggleVerseSelection = (verseNum: number) => {
    setSelectedVerses((prev) =>
      prev.includes(verseNum)
        ? prev.filter((v) => v !== verseNum)
        : [...prev, verseNum].sort((a, b) => a - b)
    );
  };

  const hasGapInSelection = useMemo(() => {
    if (selectedVerses.length < 2) return false;
    const min = selectedVerses[0];
    const max = selectedVerses[selectedVerses.length - 1];
    return max - min + 1 > selectedVerses.length && max - min <= 30;
  }, [selectedVerses]);

  const fillSelectionRange = () => {
    if (selectedVerses.length < 2) return;
    const min = selectedVerses[0];
    const max = selectedVerses[selectedVerses.length - 1];
    const filled: number[] = [];
    for (let v = min; v <= max; v += 1) filled.push(v);
    setSelectedVerses(filled);
  };

  const selectedVerseObjects = useMemo(() => {
    if (!chapterData || selectedVerses.length === 0) return [];
    const set = new Set(selectedVerses);
    return chapterData.verses.filter((v) => set.has(v.verse));
  }, [chapterData, selectedVerses]);

  const selectedRefLabel = useMemo(
    () => formatVerseSelectionRef(location.book, location.chapter, selectedVerses),
    [location.book, location.chapter, selectedVerses]
  );

  const selectedCombinedText = useMemo(() => {
    if (selectedVerseObjects.length === 0) return '';
    if (selectedVerseObjects.length === 1) return selectedVerseObjects[0].text;
    return selectedVerseObjects.map((v) => `${v.verse} ${v.text}`).join(' ');
  }, [selectedVerseObjects]);

  // Apply highlight across ALL selected verses
  const handleApplyHighlight = (color: HighlightColor) => {
    if (selectedVerseObjects.length === 0) return;
    const allHaveColor = selectedVerseObjects.every(
      (v) => store.highlights[makeVerseKey(location.book, location.chapter, v.verse)]?.color === color
    );

    const updatedEntries: Array<{ key: string; entry: BibleStudyStore['highlights'][string] | null }> = [];
    const nowIso = new Date().toISOString();

    updateStore((prev) => {
      const nextHighlights = { ...prev.highlights };
      for (const v of selectedVerseObjects) {
        const key = makeVerseKey(location.book, location.chapter, v.verse);
        if (allHaveColor) {
          delete nextHighlights[key];
          updatedEntries.push({ key, entry: null });
        } else {
          const entry = {
            key,
            book: location.book,
            chapter: location.chapter,
            verse: v.verse,
            ref: `${location.book} ${location.chapter}:${v.verse}`,
            textPreview: v.text.slice(0, 180),
            color,
            updatedAt: nowIso,
          };
          nextHighlights[key] = entry;
          updatedEntries.push({ key, entry });
        }
      }
      return { ...prev, highlights: nextHighlights };
    });

    if (!allHaveColor && !showHighlights) {
      updateUiPrefs((prev) => ({ ...prev, showHighlights: true }));
      showToast(`Highlighted ${selectedRefLabel} — highlights turned on`);
    } else {
      showToast(
        allHaveColor
          ? `Removed highlight from ${selectedRefLabel}`
          : `Highlighted ${selectedRefLabel}`
      );
    }

    if (authUser) {
      for (const item of updatedEntries) {
        if (!item.entry) {
          void deleteCloudHighlight(authUser.uid, item.key).catch((err) =>
            console.warn('[bibleSync] Failed to delete highlight:', err)
          );
        } else {
          void saveCloudHighlight(authUser.uid, item.entry).catch((err) =>
            console.warn('[bibleSync] Failed to save highlight:', err)
          );
        }
      }
    }
  };

  const handleClearSelectedHighlights = () => {
    if (selectedVerseObjects.length === 0) return;
    const keys: string[] = [];
    updateStore((prev) => {
      const nextHighlights = { ...prev.highlights };
      for (const v of selectedVerseObjects) {
        const k = makeVerseKey(location.book, location.chapter, v.verse);
        if (nextHighlights[k]) {
          delete nextHighlights[k];
          keys.push(k);
        }
      }
      return { ...prev, highlights: nextHighlights };
    });
    if (authUser) {
      for (const k of keys) {
        void deleteCloudHighlight(authUser.uid, k).catch((err) =>
          console.warn('[bibleSync] Failed to delete highlight:', err)
        );
      }
    }
    showToast(`Cleared highlights on ${selectedRefLabel}`);
  };

  const handleClearHighlight = (key: string, ref: string) => {
    updateStore((prev) => {
      const nextHighlights = { ...prev.highlights };
      delete nextHighlights[key];
      return { ...prev, highlights: nextHighlights };
    });
    if (authUser) {
      void deleteCloudHighlight(authUser.uid, key).catch((err) =>
        console.warn('[bibleSync] Failed to delete highlight:', err)
      );
    }
    showToast(`Removed highlight from ${ref}`);
  };

  const openNoteEditor = () => {
    if (selectedVerseObjects.length === 0) return;
    const primaryKey = makeVerseKey(location.book, location.chapter, selectedVerseObjects[0].verse);
    setNoteDraft(store.notes[primaryKey]?.note ?? '');
    setNoteModalOpen(true);
  };

  const handleSaveNote = () => {
    if (selectedVerseObjects.length === 0) return;
    const primary = selectedVerseObjects[0];
    const key = makeVerseKey(location.book, location.chapter, primary.verse);
    const trimmed = noteDraft.trim();
    const refLabel = selectedRefLabel;
    const nextEntry = trimmed
      ? {
          key,
          book: location.book,
          chapter: location.chapter,
          verse: primary.verse,
          ref: refLabel,
          textPreview: selectedCombinedText.slice(0, 180),
          note: trimmed,
          updatedAt: new Date().toISOString(),
        }
      : null;

    updateStore((prev) => {
      const nextNotes = { ...prev.notes };
      if (!nextEntry) {
        delete nextNotes[key];
      } else {
        nextNotes[key] = nextEntry;
      }
      return { ...prev, notes: nextNotes };
    });

    if (authUser) {
      if (!nextEntry) {
        void deleteCloudNote(authUser.uid, key).catch((err) =>
          console.warn('[bibleSync] Failed to delete note:', err)
        );
      } else {
        void saveCloudNote(authUser.uid, nextEntry).catch((err) =>
          console.warn('[bibleSync] Failed to save note:', err)
        );
      }
    }

    setNoteModalOpen(false);
    showToast(nextEntry ? `Note saved for ${refLabel}` : `Note removed from ${refLabel}`);
  };

  const handleDeleteNote = (key: string, ref: string) => {
    updateStore((prev) => {
      const nextNotes = { ...prev.notes };
      delete nextNotes[key];
      return { ...prev, notes: nextNotes };
    });
    if (authUser) {
      void deleteCloudNote(authUser.uid, key).catch((err) =>
        console.warn('[bibleSync] Failed to delete note:', err)
      );
    }
    showToast(`Deleted note for ${ref}`);
  };

  const buildSharePayload = () => {
    const firstVerse = selectedVerseObjects[0]?.verse;
    const url = buildVerseDeepLinkUrl(
      homeUrl,
      firstVerse ? `${location.book} ${location.chapter}:${firstVerse}` : `${location.book} ${location.chapter}`
    );
    const text = `"${selectedCombinedText}"\n— ${selectedRefLabel} (${version.shortName})\n\nRead directly:\n${url}\n${FELLOWSHIP_META.fullTitle}`;
    return { ref: selectedRefLabel, url, text };
  };

  const handleCopySelection = async () => {
    if (selectedVerseObjects.length === 0) return;
    const { ref, text } = buildSharePayload();
    const ok = await copyTextWithFallback(text);
    if (ok) {
      setCopiedState(true);
      showToast(`Copied ${ref} (${version.shortName}) with link`);
      window.setTimeout(() => setCopiedState(false), 1800);
    } else {
      showToast('Could not copy right now.');
    }
  };

  const handleShareSelection = async () => {
    if (selectedVerseObjects.length === 0) return;
    const { ref, url, text } = buildSharePayload();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${ref} (${version.shortName}) — ${FELLOWSHIP_META.shortTitle}`,
          text,
          url,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    const ok = await copyTextWithFallback(text);
    if (ok) {
      showToast(`Copied ${ref} — paste into any app to share`);
    } else {
      showToast('Use Image or Copy to share on any app.');
    }
  };

  const handleOpenShareImage = () => {
    if (selectedVerseObjects.length === 0) return;
    setShareImageFeedback(null);
    setShareModalData({
      ref: selectedRefLabel,
      firstVerseNum: selectedVerseObjects[0].verse,
      text: selectedCombinedText,
    });
  };

  const handleShareVerseImage = async () => {
    if (!shareModalData || shareImageBusy) return;
    setShareImageBusy(true);
    setShareImageFeedback(null);
    try {
      const verseUrl = buildVerseDeepLinkUrl(
        homeUrl,
        `${location.book} ${location.chapter}:${shareModalData.firstVerseNum}`
      );
      const outcome = await shareOrDownloadScriptureImage({
        verse: {
          id: shareModalData.firstVerseNum,
          ref: shareModalData.ref,
          text: shareModalData.text,
          theme: location.book,
        },
        formattedDate: version.name,
        dayName: selectedShareDesign.dayName,
        siteUrl: homeUrl,
        shareUrl: verseUrl,
        headerMeta: `${location.book.toUpperCase()}  ·  ${version.shortName}`,
        editionLabel: `${version.shortName} BIBLE  ·  ARISE  ·  REVIVE  ·  IMPACT`,
        versionLabel: version.shortName,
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
    if (!shareModalData || shareSaveBusy || shareImageBusy) return;
    setShareSaveBusy(true);
    setShareImageFeedback(null);
    try {
      const verseUrl = buildVerseDeepLinkUrl(
        homeUrl,
        `${location.book} ${location.chapter}:${shareModalData.firstVerseNum}`
      );
      const result = await downloadScriptureImage({
        verse: {
          id: shareModalData.firstVerseNum,
          ref: shareModalData.ref,
          text: shareModalData.text,
          theme: location.book,
        },
        formattedDate: version.name,
        dayName: selectedShareDesign.dayName,
        siteUrl: homeUrl,
        shareUrl: verseUrl,
        headerMeta: `${location.book.toUpperCase()}  ·  ${version.shortName}`,
        editionLabel: `${version.shortName} BIBLE  ·  ARISE  ·  REVIVE  ·  IMPACT`,
        versionLabel: version.shortName,
        backgroundImageUrl: selectedShareDesign.image,
        isEmblemSanctuary: selectedShareDesign.isEmblemSanctuary,
      });
      if (result.mode === 'preview' && result.url) {
        setIosPreview((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return { url: result.url!, filename: result.filename };
        });
      } else {
        setShareImageFeedback(
          isMobileDevice ? 'Saved to your phone Gallery / Downloads' : 'Saved to your Downloads folder'
        );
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
        ).catch((err) =>
          console.warn('[bibleSync] Failed to upload imported study entries:', err)
        );
      }
      showToast(`Restored ${result.importedHighlights} highlight(s) & ${result.importedNotes} note(s).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not import that backup file.');
    } finally {
      e.target.value = '';
    }
  };

  const toggleShowHighlights = () => {
    updateUiPrefs((prev) => ({ ...prev, showHighlights: !prev.showHighlights }));
    showToast(!showHighlights ? 'Highlights visible in chapter' : 'Highlights hidden for clean reading');
  };

  const startChapterNarration = (startIndex = 0) => {
    if (!speechSupported) {
      showToast('Audio reading is not supported in this browser.');
      return;
    }
    if (!chapterData || chapterData.verses.length === 0) return;
    const clampedIdx = Math.max(0, Math.min(chapterData.verses.length - 1, startIndex));
    setAudioBarOpen(true);
    speakNaturalVerses(
      `${location.book}, chapter ${location.chapter}.`,
      chapterData.verses,
      {
        onStart: () => {
          setIsSpeaking(true);
          setIsPaused(false);
          setActiveSpokenVerseIdx(clampedIdx);
        },
        onPause: () => setIsPaused(true),
        onResume: () => setIsPaused(false),
        onVerseChange: (idx, verseNumber) => {
          setActiveSpokenVerseIdx(idx);
          if (verseNumber) {
            const el = verseRefs.current[verseNumber];
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        },
        onEnd: () => {
          setIsSpeaking(false);
          setIsPaused(false);
          setActiveSpokenVerseIdx(null);
        },
        onError: () => {
          setIsSpeaking(false);
          setIsPaused(false);
          setActiveSpokenVerseIdx(null);
          showToast('Could not play audio reading on this device right now.');
        },
      },
      { startVerseIndex: clampedIdx }
    );
  };

  const toggleListenChapter = () => {
    if (!speechSupported) {
      showToast('Audio reading is not supported in this browser.');
      return;
    }
    if (isSpeaking) {
      stopNaturalSpeech();
      setIsSpeaking(false);
      setIsPaused(false);
      setActiveSpokenVerseIdx(null);
      return;
    }
    const startIdx =
      selectedVerses.length > 0 && chapterData
        ? Math.max(
            0,
            chapterData.verses.findIndex((v) => v.verse === selectedVerses[0])
          )
        : 0;
    startChapterNarration(startIdx);
  };

  const totalHighlights = Object.keys(store.highlights).length;
  const totalNotes = Object.keys(store.notes).length;
  const canGoPrev = location.chapter > 1 || location.book !== KJV_BOOKS[0].name;
  const canGoNext =
    location.chapter < bookMeta.chapters || location.book !== KJV_BOOKS[KJV_BOOKS.length - 1].name;

  const sidebarBg = isNight
    ? 'bg-[#0D0C09] border-[#26221B] text-[#E8DFCE]'
    : 'bg-[#F3EFE6] border-[#DFD7C8] text-[#1C1917]';
  const topBarBg = isNight
    ? 'bg-[#070705] border-[#26221B] text-[#FAF5E9]'
    : 'bg-[#070705] border-[#D4AF37]/25 text-[#FAF5E9]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';

  const navItems: Array<{
    id: ReaderSection;
    label: string;
    icon: typeof BookOpen;
    badge?: number;
  }> = [
    { id: 'read', label: 'Bible', icon: BookOpen },
    { id: 'study', label: 'Study', icon: BookText },
    { id: 'grow', label: 'Grow', icon: Flame },
    { id: 'books', label: 'Books', icon: BookMarked },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'highlights', label: 'Highlights', icon: Highlighter, badge: totalHighlights },
    { id: 'notes', label: 'Notes', icon: NotebookPen, badge: totalNotes },
  ];

  const renderSidebarContent = (collapsed = false) => (
    <div className="flex flex-col h-full">
      <div className={`px-3.5 h-16 flex items-center ${collapsed ? 'justify-center' : 'justify-between'} border-b ${isNight ? 'border-[#26221B]' : 'border-[#DFD7C8]'}`}>
        {!collapsed && (
          <button
            type="button"
            onClick={() => openSection('read')}
            title="Go to Bible"
            className="inline-flex items-center gap-2.5 min-w-0 cursor-pointer"
          >
            <span className="w-8 h-8 rounded-full overflow-hidden border border-[#D4AF37]/55 bg-[#070705] shrink-0 block">
              <img
                src={OFFICIAL_LOGO_URL}
                alt={`${FELLOWSHIP_META.fullTitle} logo`}
                className="w-full h-full object-cover object-top scale-[1.36] origin-[50%_4%]"
              />
            </span>
            <span className="font-display text-sm tracking-[0.06em] truncate">Bible</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            if (mobileNavOpen) setMobileNavOpen(false);
            else setLeftCollapsed((p) => !p);
          }}
          aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          className={`p-1.5 rounded-sm ${muted} hover:text-[#D4AF37] cursor-pointer`}
        >
          {mobileNavOpen ? (
            <X className="w-4 h-4" />
          ) : collapsed ? (
            <PanelLeftOpen className="w-4 h-4" />
          ) : (
            <PanelLeftClose className="w-4 h-4" />
          )}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1">
        <button
          type="button"
          onClick={onBack}
          title="Back to Home"
          className={`w-full flex items-center ${collapsed ? 'justify-center' : 'gap-3'} px-3 py-2.5 text-sm transition-colors rounded-sm cursor-pointer ${muted} hover:text-[#D4AF37]`}
        >
          <Home className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Home</span>}
        </button>

        <div className={`my-2 border-t ${isNight ? 'border-[#26221B]' : 'border-[#DFD7C8]'}`} />

        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => openSection(item.id)}
              title={item.label}
              className={`w-full flex items-center ${collapsed ? 'justify-center' : 'justify-between gap-2'} px-3 py-2.5 text-sm rounded-sm transition-colors cursor-pointer touch-manipulation ${
                active
                  ? isNight
                    ? 'bg-[#26221B] text-[#FAF5E9] font-medium'
                    : 'bg-[#1C1917] text-[#FAF8F3] font-medium'
                  : `${isNight ? 'text-[#CFC7B6] hover:bg-[#191611]' : 'text-[#4A443D] hover:bg-[#E9E2D4]'}`
              }`}
            >
              <span className="inline-flex items-center gap-3 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#D4AF37]' : ''}`} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </span>
              {!collapsed && item.badge !== undefined && item.badge > 0 && (
                <span className={`text-[11px] tabular-nums ${active ? 'text-[#EED486]' : muted}`}>
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        <a
          href="#daily-scripture"
          title="Daily Scripture"
          className={`w-full flex items-center ${collapsed ? 'justify-center' : 'gap-3'} px-3 py-2.5 text-sm rounded-sm transition-colors ${muted} hover:text-[#D4AF37]`}
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Daily Scripture</span>}
        </a>

        {/* RECENTS section matching screenshot */}
        {!collapsed && uiPrefs.recents.length > 0 && (
          <div className={`mt-5 pt-4 border-t ${isNight ? 'border-[#26221B]' : 'border-[#DFD7C8]'} space-y-1.5`}>
            <p className={`px-3 text-[10px] uppercase tracking-[0.14em] ${muted} flex items-center gap-1.5`}>
              <Clock className="w-3 h-3" />
              Recents
            </p>
            {uiPrefs.recents.slice(0, 5).map((rec) => (
              <button
                key={`${rec.book}-${rec.chapter}-${rec.versionId}`}
                type="button"
                onClick={() =>
                  navigateTo(rec.book, rec.chapter, undefined, { switchVersion: rec.versionId })
                }
                className={`w-full px-3 py-2 text-xs flex items-center justify-between gap-2 rounded-sm transition-colors cursor-pointer ${
                  isNight ? 'text-[#CFC7B6] hover:bg-[#191611]' : 'text-[#4A443D] hover:bg-[#E9E2D4]'
                }`}
              >
                <span className="truncate">
                  {rec.book} {rec.chapter}
                </span>
                <span className={`text-[10px] font-medium shrink-0 ${muted}`}>{rec.versionId}</span>
              </button>
            ))}
          </div>
        )}
      </nav>
    </div>
  );

  return (
    <div
      onClickCapture={(e) => {
        if (section === 'read' && spotlightVerses.length > 0) {
          const target = e.target as HTMLElement | null;
          if (
            target &&
            !target.closest('header, aside, nav, [role="dialog"], [role="toolbar"]')
          ) {
            e.preventDefault();
            e.stopPropagation();
            setSpotlightVerses([]);
            setTargetVerse(null);
          }
        }
      }}
      className={`min-h-[100dvh] flex overflow-x-clip transition-colors duration-200 ${
        isNight ? 'bg-[#0A0907] text-[#F1EAE0]' : 'bg-[#FAF8F3] text-[#1C1917]'
      }`}
    >
      {/* Desktop Left Navigation Rail */}
      <aside
        className={`hidden lg:block sticky top-0 h-[100dvh] shrink-0 border-r transition-[width] duration-200 z-20 ${sidebarBg} ${
          leftCollapsed ? 'w-16' : 'w-60'
        }`}
      >
        {renderSidebarContent(leftCollapsed)}
      </aside>

      {/* Mobile / Tablet Left Navigation Drawer */}
      {mobileNavOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bible sections menu"
          className="lg:hidden fixed inset-0 z-50 bg-[#050504]/80 flex"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <div className={`w-72 max-w-[85vw] h-full border-r ${sidebarBg}`}>
            {renderSidebarContent(false)}
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Sanctuary Bar */}
        <header className={`sticky top-0 z-30 pt-[env(safe-area-inset-top)] border-b ${topBarBg}`}>
          <div className="h-16 px-2.5 sm:px-5 flex items-center justify-between gap-1.5 sm:gap-2">
            {/* Left: mobile menu + smart back arrow (walks Bible history stack step-by-step!) */}
            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open Bible menu"
                className="lg:hidden inline-flex items-center justify-center w-9 h-9 text-[#EED486] hover:text-white cursor-pointer touch-manipulation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!goBackOneBibleStep({ fromUiButton: true })) {
                    onBack();
                  }
                }}
                title="Back"
                aria-label="Go back"
                className="lg:hidden inline-flex items-center justify-center w-8 h-9 sm:w-9 text-[#CFC7B6] hover:text-[#EED486] cursor-pointer touch-manipulation"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>

            {/* Center: Prominent Bible App Icon + Search/Passage pill + Books icon */}
            <div className="flex items-center gap-1.5 min-w-0 flex-1 max-w-md mx-0.5 sm:mx-1">
              <button
                type="button"
                onClick={() => openSection('read')}
                title="Open Bible"
                aria-label="Open current Bible chapter"
                className={`inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full border shrink-0 transition-colors cursor-pointer touch-manipulation ${
                  section === 'read'
                    ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] shadow-sm'
                    : 'bg-[#1C1A15] border-[#D4AF37]/60 text-[#EED486] hover:bg-[#D4AF37]/15'
                }`}
              >
                <BookOpen className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => openSection('search')}
                className="flex-1 min-w-0 h-9 sm:h-10 px-2.5 sm:px-4 rounded-full bg-[#1C1A15] border border-[#3A3429] hover:border-[#D4AF37]/60 flex items-center gap-1.5 sm:gap-2 text-left transition-colors cursor-pointer touch-manipulation"
              >
                <Search className="w-3.5 h-3.5 text-[#CFC7B6] shrink-0" />
                <span className="text-xs sm:text-sm text-[#F5EFE2] truncate">
                  {section === 'read' ? `${location.book} ${location.chapter}` : 'Search Bible...'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => openSection('books')}
                title="Browse all 66 books"
                aria-label="Browse all Bible books"
                className={`hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full border shrink-0 transition-colors cursor-pointer touch-manipulation ${
                  section === 'books'
                    ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907]'
                    : 'bg-[#1C1A15] border-[#3A3429] text-[#EED486] hover:border-[#D4AF37]/60'
                }`}
              >
                <BookMarked className="w-4 h-4" />
              </button>
            </div>

            {/* Right: Audio pill, Version pill, Highlights toggle, Explore toggle, Theme/Font, Account */}
            <div className="flex items-center gap-1.5 shrink-0">
              <BackgroundAudioPill compact tone="dark" />
              <button
                type="button"
                onClick={() => setVersionModalOpen(true)}
                aria-label="Choose Bible translation"
                className="inline-flex items-center gap-1 h-9 px-2.5 sm:px-3 rounded-full bg-[#1C1A15] border border-[#D4AF37]/45 hover:border-[#EED486] text-[#EED486] text-xs font-medium tracking-[0.04em] cursor-pointer touch-manipulation shrink-0"
              >
                <span>{version.shortName}</span>
                <ChevronDown className="w-3 h-3" />
              </button>

              {/* Show / Hide Highlights button (requested explicitly by user!) */}
              <button
                type="button"
                onClick={toggleShowHighlights}
                aria-pressed={showHighlights}
                title={showHighlights ? 'Hide highlights in text' : 'Show highlights in text'}
                className={`hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-full border text-xs transition-colors cursor-pointer touch-manipulation shrink-0 ${
                  showHighlights
                    ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                    : 'bg-[#1C1A15] border-[#3A3429] text-[#CFC7B6] hover:border-[#D4AF37]/60'
                }`}
              >
                {showHighlights ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span className="hidden xl:inline">Highlights</span>
              </button>

              {/* Study Bible Notes quick button */}
              <button
                type="button"
                onClick={() => {
                  if (exploreOpen && exploreTab === 'study') setExploreOpen(false);
                  else {
                    setExploreTab('study');
                    setExploreOpen(true);
                  }
                }}
                aria-pressed={exploreOpen && exploreTab === 'study'}
                title="Open Study Bible commentary"
                className={`hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-full border text-xs transition-colors cursor-pointer touch-manipulation shrink-0 ${
                  exploreOpen && exploreTab === 'study'
                    ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                    : 'bg-[#1C1A15] border-[#3A3429] text-[#E8DFCE] hover:border-[#D4AF37]/60'
                }`}
              >
                <BookText className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Study</span>
              </button>

              {/* Explore / Related Passages side panel toggle */}
              <button
                type="button"
                onClick={() => {
                  if (exploreOpen && exploreTab === 'explore') setExploreOpen(false);
                  else {
                    setExploreTab('explore');
                    setExploreOpen(true);
                  }
                }}
                aria-pressed={exploreOpen && exploreTab === 'explore'}
                title="Explore related passages & notes"
                className={`hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-full border transition-colors cursor-pointer touch-manipulation shrink-0 ${
                  exploreOpen && exploreTab === 'explore'
                    ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907]'
                    : 'bg-[#1C1A15] border-[#3A3429] text-[#E8DFCE] hover:border-[#D4AF37]/60'
                }`}
              >
                <Compass className="w-4 h-4" />
              </button>

              {/* Desktop Theme toggle */}
              <button
                type="button"
                onClick={() =>
                  updateStore((prev) => ({
                    ...prev,
                    theme: prev.theme === 'night' ? 'parchment' : 'night',
                  }))
                }
                aria-label={isNight ? 'Switch to warm light mode' : 'Switch to dark night mode'}
                className="hidden md:inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#1C1A15] border border-[#3A3429] text-[#EED486] hover:border-[#D4AF37]/60 cursor-pointer shrink-0"
              >
                {isNight ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Compact Mobile Reader Tools Toggle */}
              <button
                type="button"
                onClick={() => setMobileToolsOpen((p) => !p)}
                aria-label="Reading display options"
                className="sm:hidden inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#1C1A15] border border-[#3A3429] text-[#EED486] cursor-pointer touch-manipulation shrink-0"
              >
                {showHighlights ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>

              <div className="hidden sm:block shrink-0">
                <MemberAccountButton
                  authUser={authUser}
                  syncing={cloudSyncing}
                  onOpenSignIn={() => setShowAuthPanel(true)}
                />
              </div>
            </div>
          </div>

          {/* Mobile quick tools drop-strip */}
          {mobileToolsOpen && (
            <div className="sm:hidden px-3 py-2.5 border-t border-[#26221B] bg-[#0D0C09] flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={toggleShowHighlights}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 border cursor-pointer touch-manipulation ${
                  showHighlights
                    ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                    : 'border-[#3A3429] text-[#E8DFCE]'
                }`}
              >
                {showHighlights ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                {showHighlights ? 'Highlights On' : 'Show Highlights'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileToolsOpen(false);
                  setExploreTab('study');
                  setExploreOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#3A3429] text-[#E8DFCE] cursor-pointer touch-manipulation"
              >
                <BookText className="w-3.5 h-3.5 text-[#D4AF37]" />
                Study Bible
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileToolsOpen(false);
                  setExploreTab('explore');
                  setExploreOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#3A3429] text-[#E8DFCE] cursor-pointer touch-manipulation"
              >
                <Compass className="w-3.5 h-3.5 text-[#D4AF37]" />
                Related
              </button>
              <div className="inline-flex items-center border border-[#3A3429]">
                <button
                  type="button"
                  onClick={() => handleFontStep(-1)}
                  className="px-2.5 py-1.5 text-[#E8DFCE] cursor-pointer"
                >
                  A−
                </button>
                <button
                  type="button"
                  onClick={() => handleFontStep(1)}
                  className="px-2.5 py-1.5 text-[#E8DFCE] border-l border-[#3A3429] cursor-pointer"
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#3A3429] text-[#EED486] cursor-pointer"
              >
                {isNight ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {isNight ? 'Light' : 'Dark'}
              </button>
              <MemberAccountButton
                authUser={authUser}
                syncing={cloudSyncing}
                onOpenSignIn={() => {
                  setMobileToolsOpen(false);
                  setShowAuthPanel(true);
                }}
              />
            </div>
          )}
        </header>

        {/* Main Workspace Row (Center Canvas + Optional Right Explore Panel) */}
        <div className="flex-1 flex min-h-0 relative">
          <main
            className={`flex-1 min-w-0 relative px-4 sm:px-6 lg:px-8 py-6 sm:py-10 ${
              selectedVerses.length > 0 ? 'pb-48 sm:pb-40' : 'pb-24 lg:pb-16'
            }`}
          >
            <div className={section === 'read' ? 'max-w-4xl mx-auto md:flex md:items-start md:gap-4 lg:gap-8' : 'max-w-2xl mx-auto'}>
              {/* Left Sticky Chapter Chevron (Desktop/Tablet) */}
              {section === 'read' && (
                <div className="hidden md:flex shrink-0 sticky top-[45dvh] z-10">
                  <button
                    type="button"
                    disabled={!canGoPrev}
                    onClick={goPrevChapter}
                    aria-label="Previous chapter"
                    className={`w-10 h-10 inline-flex items-center justify-center rounded-sm border transition-colors cursor-pointer disabled:opacity-20 ${
                      isNight
                        ? 'bg-[#1D1A14]/90 border-[#332E26] text-[#E8DFCE] hover:border-[#D4AF37]'
                        : 'bg-white/90 border-[#D9D1C2] text-[#4A443D] hover:border-[#7F5E10]'
                    }`}
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                </div>
              )}

              <div className={section === 'read' ? 'flex-1 min-w-0 max-w-2xl mx-auto' : 'w-full'}>
              {/* Google Sign-In / Continue as Guest Banner */}
              {!authUser && (!guestMode || showAuthPanel) && (
                <div className="mb-7">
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

              {/* Toast Feedback */}
              {feedback && (
                <div
                  role="status"
                  className={`mb-5 px-4 py-2 text-xs text-center border ${
                    isNight
                      ? 'bg-[#17140E] border-[#D4AF37]/45 text-[#EED486]'
                      : 'bg-[#F3EFE6] border-[#D4AF37]/60 text-[#5C440C]'
                  }`}
                >
                  {feedback}
                </div>
              )}

              {/* Section Switcher */}
              {section === 'books' && (
                <BibleBooksSection
                  currentBook={location.book}
                  currentChapter={location.chapter}
                  versionId={version.id}
                  commentaryId={commentaryId}
                  isNight={isNight}
                  selectedBookName={booksSelectedBookName}
                  onSelectBookName={handleBooksSelectName}
                  onSelectLocation={(b, c, v) => {
                    const stayInStudy = returnToStudyOnBookPick;
                    setReturnToStudyOnBookPick(false);
                    setBooksSelectedBookName(null);
                    navigateTo(b, c, v);
                    if (stayInStudy) setSection('study');
                  }}
                />
              )}

              {section === 'study' && (
                <BibleStandaloneStudySection
                  bookMeta={bookMeta}
                  chapter={location.chapter}
                  version={version}
                  chapterData={chapterData}
                  loadingChapter={loadingChapter}
                  commentaryId={commentaryId}
                  commentaryEntries={chapterCommentary}
                  loadingCommentary={loadingCommentary}
                  crossRefs={crossRefs}
                  highlightLabels={uiPrefs.highlightLabels}
                  store={store}
                  fontSize={store.fontSize}
                  isNight={isNight}
                  canGoPrev={canGoPrev}
                  canGoNext={canGoNext}
                  onPrevChapter={() => {
                    goPrevChapter();
                    setSection('study');
                  }}
                  onNextChapter={() => {
                    goNextChapter();
                    setSection('study');
                  }}
                  onFontStep={handleFontStep}
                  onCommentaryChange={(id) =>
                    updateUiPrefs((prev) => ({ ...prev, preferredCommentary: id }))
                  }
                  onOpenBooks={() => openSection('books', { returnToStudy: true })}
                  onOpenInBible={(v) => navigateTo(location.book, location.chapter, v)}
                  onNavigateVerse={(b, c, v) => navigateTo(b, c, v)}
                  onOpenAllCommentaries={(targetVerses) => {
                    const fallback = chapterData?.verses?.[0]?.verse ?? 1;
                    setAllCommentariesVerses(
                      targetVerses && targetVerses.length > 0 ? targetVerses : [fallback]
                    );
                  }}
                  onCompareVerse={(v) => {
                    setCompareVersesOverride([v]);
                    setCompareModalOpen(true);
                  }}
                />
              )}

              {/* Keep Search mounted so queries, results, filters, and scroll position stay intact on Back */}
              <div className={section === 'search' ? '' : 'hidden'} aria-hidden={section !== 'search'}>
                <BibleSearchSection
                  initialQuery={searchSeed}
                  searchNonce={searchNonce}
                  versionId={version.id}
                  isNight={isNight}
                  onSelectLocation={(b, c, v) => navigateTo(b, c, v, { spotlight: Boolean(v) })}
                />
              </div>

              {section === 'highlights' && (
                <BibleHighlightsSection
                  store={store}
                  isNight={isNight}
                  highlightLabels={uiPrefs.highlightLabels}
                  onSaveHighlightLabel={handleSaveHighlightLabel}
                  showHighlightsInReader={showHighlights}
                  onToggleShowHighlights={toggleShowHighlights}
                  onSelectLocation={(b, c, v) => navigateTo(b, c, v)}
                  onClearHighlight={handleClearHighlight}
                />
              )}

              {section === 'notes' && (
                <BibleNotesSection
                  store={store}
                  isNight={isNight}
                  isSignedIn={Boolean(authUser)}
                  onSelectLocation={(b, c, v) => navigateTo(b, c, v)}
                  onDeleteNote={handleDeleteNote}
                  onExportBackup={() => exportBibleStudyJson(store)}
                  onImportBackup={(e) => void handleImportBackup(e)}
                />
              )}

              {section === 'grow' && (
                <BibleGrowSection
                  studyStore={store}
                  isNight={isNight}
                  onOpenScripture={(b, c, v) => navigateTo(b, c, v)}
                  onShareAsTestimony={
                    onShareAsTestimony
                      ? (prefill) => onShareAsTestimony({ body: prefill.body })
                      : undefined
                  }
                />
              )}

              {section === 'read' && (
                <>
                  {/* Clean Chapter Header */}
                  <div className="text-center pb-6 border-b border-[#D4AF37]/25">
                    <div className="flex items-center justify-center gap-2 text-[11px] tracking-[0.14em] uppercase text-[#B08A24]">
                      <span>{version.name}</span>
                    </div>
                    <h1 className="mt-2 font-display text-3xl sm:text-4xl tracking-[0.04em]">
                      {location.book} {location.chapter}
                    </h1>
                    {chapterData && chapterData.versionId !== version.id && (
                      <p className="mt-2 text-[11px] text-[#B08A24]">
                        Showing {chapterData.source}
                      </p>
                    )}
                    <div className={`mt-3 flex flex-wrap items-center justify-center gap-3 text-[11px] ${muted}`}>
                      <span>Tap one or more verses to highlight, note, or share</span>
                      {speechSupported && userPrefs.narrationEnabled && chapterData && chapterData.verses.length > 0 && (
                        <button
                          type="button"
                          onClick={toggleListenChapter}
                          aria-pressed={isSpeaking}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 border text-[11px] font-medium transition-colors cursor-pointer touch-manipulation ${
                            isSpeaking
                              ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907]'
                              : isNight
                                ? 'border-[#2E2921] text-[#EED486] hover:border-[#D4AF37]'
                                : 'bg-white border-[#D9D1C2] text-[#7F5E10] hover:border-[#7F5E10]'
                          }`}
                        >
                          {isSpeaking ? (
                            <>
                              <Square className="w-3 h-3 fill-current" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>Listen</span>
                            </>
                          )}
                        </button>
                      )}
                      <div className={`hidden sm:inline-flex items-center border ${isNight ? 'border-[#2E2921]' : 'border-[#D9D1C2]'}`}>
                        <button
                          type="button"
                          onClick={() => handleFontStep(-1)}
                          disabled={store.fontSize === 'sm'}
                          aria-label="Smaller text"
                          className="px-2 py-0.5 hover:text-[#D4AF37] disabled:opacity-35 cursor-pointer"
                        >
                          A−
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFontStep(1)}
                          disabled={store.fontSize === 'xl'}
                          aria-label="Larger text"
                          className={`px-2 py-0.5 border-l ${isNight ? 'border-[#2E2921]' : 'border-[#D9D1C2]'} hover:text-[#D4AF37] disabled:opacity-35 cursor-pointer`}
                        >
                          A+
                        </button>
                      </div>
                    </div>

                    {speechSupported && userPrefs.narrationEnabled && audioBarOpen && chapterData && chapterData.verses.length > 0 && (
                      <div className="mt-4 max-w-2xl mx-auto text-left">
                        <AudioNarrationBar
                          title={`${location.book} ${location.chapter}`}
                          isPlaying={isSpeaking}
                          isPaused={isPaused}
                          isNight={isNight}
                          canStepVerses
                          activeVerseLabel={
                            activeSpokenVerseIdx !== null && chapterData.verses[activeSpokenVerseIdx]
                              ? `Verse ${chapterData.verses[activeSpokenVerseIdx].verse}`
                              : null
                          }
                          onPlayOrResume={() => {
                            if (isSpeaking && isPaused) {
                              resumeNaturalSpeech();
                              return;
                            }
                            startChapterNarration(activeSpokenVerseIdx ?? 0);
                          }}
                          onPause={() => pauseNaturalSpeech()}
                          onStop={() => {
                            stopNaturalSpeech();
                            setIsSpeaking(false);
                            setIsPaused(false);
                            setActiveSpokenVerseIdx(null);
                          }}
                          onPrevVerse={() => {
                            const nextIdx = Math.max(0, (activeSpokenVerseIdx ?? 0) - 1);
                            startChapterNarration(nextIdx);
                          }}
                          onNextVerse={() => {
                            const nextIdx = Math.min(
                              chapterData.verses.length - 1,
                              (activeSpokenVerseIdx ?? 0) + 1
                            );
                            startChapterNarration(nextIdx);
                          }}
                          onVoiceOrRateChanged={() => {
                            if (isSpeaking && !isPaused) {
                              startChapterNarration(activeSpokenVerseIdx ?? 0);
                            }
                          }}
                        />
                      </div>
                    )}

                    <div className="mt-4 max-w-2xl mx-auto text-left">
                      <StudyTipBanner
                        tipId="bible_reader_audio"
                        title="Reading Tip"
                        text="Chapters cache automatically for offline reading. Tap Listen for verse-by-verse narration with optional background instrumental music, and adjust spacing anytime in App Settings."
                        isNight={isNight}
                      />
                    </div>
                  </div>

                  {/* Verses */}
                  <div className="mt-7">
                    {loadingChapter ? (
                      <div className="py-20 flex flex-col items-center justify-center gap-3 text-sm opacity-75">
                        <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" />
                        <span>
                          Loading {location.book} {location.chapter} ({version.shortName})...
                        </span>
                      </div>
                    ) : chapterError ? (
                      <div
                        role="alert"
                        className={`p-6 border text-center space-y-4 ${
                          isNight ? 'bg-[#17120E] border-[#9A3412]/50' : 'bg-white border-[#9A3412]/40'
                        }`}
                      >
                        <p className="text-sm leading-relaxed">{chapterError}</p>
                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => void loadChapter(version.id, location.book, location.chapter)}
                            className="px-5 py-2 text-xs uppercase tracking-[0.08em] bg-[#D4AF37] text-[#0A0907] font-medium cursor-pointer"
                          >
                            Retry
                          </button>
                          {version.id !== 'KJV' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateUiPrefs((prev) => ({ ...prev, preferredVersion: 'KJV' }))
                              }
                              className="px-4 py-2 text-xs border border-[#D4AF37]/50 cursor-pointer"
                            >
                              Switch to KJV
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openSection('books')}
                            className="px-4 py-2 text-xs border border-[#D4AF37]/50 cursor-pointer"
                          >
                            Offline Bible Library
                          </button>
                        </div>
                      </div>
                    ) : chapterData ? (
                      <div className="space-y-0.5">
                        {chapterData.verses.map((v, verseIdx) => {
                          const key = makeVerseKey(location.book, location.chapter, v.verse);
                          const hl = store.highlights[key];
                          const hlMeta = showHighlights ? getHighlightMeta(hl?.color) : null;
                          const note = store.notes[key];
                          const isSelected = selectedVerses.includes(v.verse);
                          const isSpokenVerse = isSpeaking && activeSpokenVerseIdx === verseIdx;
                          const isLastSelected =
                            isSelected &&
                            selectedVerses[selectedVerses.length - 1] === v.verse;
                          const isTarget = targetVerse === v.verse;
                          const isSpotlight = spotlightVerses.includes(v.verse);
                          const isDimmedBySpotlight = spotlightVerses.length > 0 && !isSpotlight;

                          const bgClass = isSpokenVerse
                            ? isNight
                              ? 'bg-[#2C2412] ring-1 ring-[#D4AF37]/70'
                              : 'bg-[#F8ECC8] ring-1 ring-[#D4AF37]/70'
                            : isSpotlight
                              ? isNight
                                ? 'bg-[#1D180F] ring-1 ring-[#D4AF37]/75'
                                : 'bg-[#F8F1DF] ring-1 ring-[#D4AF37]/75'
                              : hlMeta
                                ? isNight
                                  ? hlMeta.nightBg
                                  : hlMeta.parchmentBg
                                : isSelected
                                  ? isNight
                                    ? 'bg-[#262016]'
                                    : 'bg-[#F0E8D5]'
                                  : '';

                          const inlineNotes = isLastSelected
                            ? selectedVerses
                                .map((num) => store.notes[makeVerseKey(location.book, location.chapter, num)])
                                .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
                            : [];
                          const inlineStudyEntries = isLastSelected
                            ? chapterCommentary.filter((entry) =>
                                selectedVerses.some((num) => studyEntryCoversVerse(entry, num))
                              )
                            : [];
                          const activeStudyMeta = getStudyCommentary(commentaryId);

                          return (
                            <div key={v.verse}>
                              <button
                                ref={(el) => {
                                  verseRefs.current[v.verse] = el;
                                }}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => toggleVerseSelection(v.verse)}
                                className={`w-full text-left px-2.5 sm:px-3 py-1.5 rounded-xs font-serif transition-[colors,opacity] duration-200 cursor-pointer touch-manipulation ${
                                  FONT_SIZE_ONLY_CLASSES[store.fontSize]
                                } ${LINE_SPACING_CLASSES[userPrefs.lineSpacing]} ${bgClass} ${
                                  isDimmedBySpotlight ? 'opacity-30 sm:opacity-35' : 'opacity-100'
                                } ${
                                  isSelected
                                    ? 'underline decoration-[#D4AF37] decoration-dotted underline-offset-[5px]'
                                    : ''
                                } ${
                                  isTarget && !isSelected && !hlMeta && !isSpotlight
                                    ? 'ring-1 ring-[#D4AF37]/55'
                                    : ''
                                } ${
                                  !hlMeta && !isSelected && !isSpokenVerse && !isSpotlight
                                    ? isNight
                                      ? 'hover:bg-[#14120D]'
                                      : 'hover:bg-[#F3EFE6]/70'
                                    : ''
                                }`}
                              >
                                <sup
                                  className={`mr-1.5 text-[11px] font-sans font-semibold tabular-nums select-none ${
                                    isNight ? 'text-[#D4AF37]' : 'text-[#7F5E10]'
                                  }`}
                                >
                                  {v.verse}
                                </sup>
                                <span>{v.text}</span>
                                {showHighlights && note && (
                                  <NotebookPen
                                    aria-label="Has personal note"
                                    className={`inline-block ml-1.5 w-3.5 h-3.5 -mt-0.5 ${
                                      isNight ? 'text-[#EED486]' : 'text-[#7F5E10]'
                                    }`}
                                  />
                                )}
                              </button>

                              {/* Inline Study Bible Commentary & Personal Notes right below tapped verse(s) */}
                              {isLastSelected && (
                                <div className="my-2 ml-2 sm:ml-4">
                                  {!inlineStudyOpen ? (
                                    <button
                                      type="button"
                                      onClick={() => setInlineStudyOpen(true)}
                                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] border transition-colors cursor-pointer ${
                                        isNight
                                          ? 'bg-[#17140E] border-[#D4AF37]/40 text-[#EED486]'
                                          : 'bg-[#FAF8F3] border-[#D4AF37]/55 text-[#7F5E10]'
                                      }`}
                                    >
                                      <BookText className="w-3.5 h-3.5" />
                                      Show Study &amp; Notes below {selectedRefLabel}
                                    </button>
                                  ) : (
                                    <div
                                      className={`p-3.5 sm:p-4 border border-l-2 space-y-3 text-xs sm:text-[13px] ${
                                        isNight
                                          ? 'bg-[#14120C] border-[#2E2921] border-l-[#D4AF37] text-[#F1EAE0]'
                                          : 'bg-[#FAF8F3] border-[#E4DDD0] border-l-[#D4AF37] text-[#1C1917]'
                                      }`}
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#D4AF37]/20">
                                        <div className="flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => setInlineCardTab('study')}
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium border transition-colors cursor-pointer touch-manipulation ${
                                              inlineCardTab === 'study'
                                                ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907]'
                                                : isNight
                                                ? 'border-[#332E26] text-[#CFC7B6] hover:border-[#D4AF37]'
                                                : 'bg-white border-[#D9D1C2] text-[#4E463B] hover:border-[#D4AF37]'
                                            }`}
                                          >
                                            <BookText className="w-3 h-3" />
                                            <span>Notes &amp; Study</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setInlineCardTab('related')}
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium border transition-colors cursor-pointer touch-manipulation ${
                                              inlineCardTab === 'related'
                                                ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907]'
                                                : isNight
                                                ? 'border-[#332E26] text-[#CFC7B6] hover:border-[#D4AF37]'
                                                : 'bg-white border-[#D9D1C2] text-[#4E463B] hover:border-[#D4AF37]'
                                            }`}
                                          >
                                            <Compass className="w-3 h-3" />
                                            <span>
                                              Related
                                              {inlineRelatedAll.length > 0
                                                ? ` (${inlineRelatedAll.length})`
                                                : ''}
                                            </span>
                                          </button>
                                        </div>
                                        <div className="flex items-center gap-2">
                                          {inlineCardTab === 'study' && (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setAllCommentariesVerses(
                                                    selectedVerses.length > 0
                                                      ? [...selectedVerses].sort((a, b) => a - b)
                                                      : [chapterData?.verses?.[0]?.verse ?? 1]
                                                  )
                                                }
                                                className={`px-2 py-1 text-[11px] font-medium border transition-colors cursor-pointer touch-manipulation ${
                                                  isNight
                                                    ? 'bg-[#1F1A11] border-[#D4AF37]/45 text-[#EED486] hover:border-[#D4AF37]'
                                                    : 'bg-[#FAF8F3] border-[#D4AF37]/55 text-[#7F5E10] hover:border-[#7F5E10]'
                                                }`}
                                              >
                                                All
                                              </button>
                                              <select
                                                aria-label="Study Bible edition"
                                                value={commentaryId}
                                                onChange={(e) =>
                                                  updateUiPrefs((prev) => ({
                                                    ...prev,
                                                    preferredCommentary: e.target.value,
                                                  }))
                                                }
                                                className={`px-2 py-1 text-[11px] border focus:outline-none focus:border-[#D4AF37] cursor-pointer ${
                                                  isNight
                                                    ? 'bg-[#1C1912] border-[#332E26] text-[#EED486]'
                                                    : 'bg-white border-[#D9D1C2] text-[#1C1917]'
                                                }`}
                                              >
                                                <optgroup label="Early Church Fathers">
                                                  {STUDY_COMMENTARIES.filter(isChurchFatherCommentary).map((c) => (
                                                    <option key={c.id} value={c.id}>
                                                      {c.shortName}
                                                    </option>
                                                  ))}
                                                </optgroup>
                                                <optgroup label="Study Commentaries">
                                                  {STUDY_COMMENTARIES.filter((c) => !isChurchFatherCommentary(c)).map((c) => (
                                                    <option key={c.id} value={c.id}>
                                                      {c.shortName}
                                                    </option>
                                                  ))}
                                                </optgroup>
                                              </select>
                                            </>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => setInlineStudyOpen(false)}
                                            aria-label="Hide inline study and related verses"
                                            className={`text-[11px] hover:text-[#D4AF37] cursor-pointer ${muted}`}
                                          >
                                            Hide
                                          </button>
                                        </div>
                                      </div>

                                      {inlineCardTab === 'study' ? (
                                        <>
                                          {/* Personal Note(s) saved by the reader */}
                                          {inlineNotes.length > 0 && (
                                            <div className="space-y-2">
                                              {inlineNotes.map((pn) => (
                                                <div
                                                  key={pn.key}
                                                  className={`p-2.5 border space-y-1 ${
                                                    isNight
                                                      ? 'bg-[#201A10] border-[#D4AF37]/40'
                                                      : 'bg-[#FFF9E8] border-[#D4AF37]/55'
                                                  }`}
                                                >
                                                  <div className="flex items-center justify-between gap-2">
                                                    <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] font-semibold text-[#B08A24]">
                                                      <NotebookPen className="w-3 h-3" />
                                                      My Note ({pn.ref})
                                                    </span>
                                                    <button
                                                      type="button"
                                                      onClick={openNoteEditor}
                                                      className="text-[10px] text-[#B08A24] hover:underline cursor-pointer"
                                                    >
                                                      Edit
                                                    </button>
                                                  </div>
                                                  <p className="text-xs leading-relaxed whitespace-pre-line">
                                                    {pn.note}
                                                  </p>
                                                </div>
                                              ))}
                                            </div>
                                          )}

                                          {/* Study Bible Commentary directly beneath tapped verse */}
                                          {loadingCommentary ? (
                                            <div className={`py-2 flex items-center gap-2 text-xs ${muted}`}>
                                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
                                              <span>Loading {activeStudyMeta.shortName} commentary...</span>
                                            </div>
                                          ) : inlineStudyEntries.length > 0 ? (
                                            <div className="space-y-2.5">
                                              {inlineStudyEntries.map((entry) => {
                                                const isHeritage = isChurchFatherCommentary(activeStudyMeta);
                                                const badge = getCommentaryTraditionBadge(activeStudyMeta);
                                                return (
                                                  <div
                                                    key={`${commentaryId}-${entry.verse}`}
                                                    className={`space-y-1.5 ${
                                                      isHeritage
                                                        ? isNight
                                                          ? 'bg-[#1D160C] border border-[#C89648]/40 border-l-4 border-l-[#C89648] p-3'
                                                          : 'bg-[#FAF2E1] border border-[#9B6B2E]/40 border-l-4 border-l-[#8B5A20] p-3'
                                                        : ''
                                                    }`}
                                                  >
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                      {isHeritage && badge && (
                                                        <span
                                                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] uppercase tracking-[0.08em] font-medium ${
                                                            isNight
                                                              ? 'bg-[#C89648]/20 text-[#F3D299] border border-[#C89648]/45'
                                                              : 'bg-[#8B5A20] text-[#FAF5E9]'
                                                          }`}
                                                        >
                                                          <ScrollText className="w-3 h-3" />
                                                          {badge}
                                                        </span>
                                                      )}
                                                      <p
                                                        className={
                                                          isHeritage
                                                            ? `font-display text-[11px] tracking-[0.05em] font-medium ${
                                                                isNight ? 'text-[#F3D299]' : 'text-[#5C3A12]'
                                                              }`
                                                            : `text-[10px] uppercase tracking-[0.1em] ${muted}`
                                                        }
                                                      >
                                                        {activeStudyMeta.name} · v.{entry.verse}
                                                      </p>
                                                    </div>
                                                    <p className="text-xs sm:text-[13px] leading-[1.7] whitespace-pre-line">
                                                      {entry.text}
                                                    </p>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          ) : (
                                            <div className="space-y-1.5">
                                              <p className={`text-xs ${muted}`}>
                                                No {activeStudyMeta.shortName} commentary specifically for{' '}
                                                {selectedRefLabel}.
                                              </p>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setAllCommentariesVerses(
                                                    selectedVerses.length > 0
                                                      ? [...selectedVerses].sort((a, b) => a - b)
                                                      : [chapterData?.verses?.[0]?.verse ?? 1]
                                                  )
                                                }
                                                className="text-xs font-medium text-[#B08A24] hover:underline cursor-pointer"
                                              >
                                                View what all commentaries say →
                                              </button>
                                            </div>
                                          )}

                                          <div className="pt-1 flex items-center justify-between gap-2 border-t border-[#D4AF37]/20">
                                            <button
                                              type="button"
                                              onClick={openNoteEditor}
                                              className="text-[11px] text-[#B08A24] hover:underline cursor-pointer"
                                            >
                                              {inlineNotes.length > 0 ? 'Edit Personal Note' : '+ Add Personal Note'}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => openSection('study')}
                                              className="text-[11px] font-medium text-[#B08A24] hover:underline cursor-pointer"
                                            >
                                              Open Full Study →
                                            </button>
                                          </div>
                                        </>
                                      ) : (
                                        <div className="space-y-2.5">
                                          <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap gap-1 pb-0.5">
                                              {RELATED_FILTER_OPTIONS.map((opt) => (
                                                <button
                                                  key={opt.id}
                                                  type="button"
                                                  onClick={() => setRelatedFilter(opt.id)}
                                                  className={`shrink-0 px-2 py-1 text-[10px] border transition-colors cursor-pointer touch-manipulation ${
                                                    relatedFilter === opt.id
                                                      ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                                                      : isNight
                                                      ? 'bg-[#1C1912] border-[#332E26] text-[#CFC7B6] hover:border-[#D4AF37]'
                                                      : 'bg-white border-[#D9D1C2] text-[#4E463B] hover:border-[#D4AF37]'
                                                  }`}
                                                >
                                                  {opt.label}
                                                </button>
                                              ))}
                                            </div>
                                            {inlineRelatedFiltered.length > 0 && (
                                              <span className={`text-[10px] tabular-nums shrink-0 ${muted}`}>
                                                {new Set(inlineRelatedFiltered.map((r) => r.book)).size} books
                                              </span>
                                            )}
                                          </div>

                                          {loadingCrossRefs ? (
                                            <div className={`py-2 flex items-center gap-2 text-xs ${muted}`}>
                                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
                                              <span>Finding related scriptures...</span>
                                            </div>
                                          ) : inlineRelatedFiltered.length === 0 ? (
                                            <p className={`text-xs ${muted}`}>
                                              {inlineRelatedAll.length > 0
                                                ? 'No matches under this filter. Tap Best Mix to see every connected scripture.'
                                                : `No direct cross-references loaded for ${selectedRefLabel} yet.`}
                                            </p>
                                          ) : (
                                            <div className="space-y-2">
                                              {inlineRelatedFiltered
                                                .slice(0, inlineShowAllRelated ? 30 : 8)
                                                .map((item) => {
                                                  const snip = footerSnippets[`${version.id}|${item.ref}`];
                                                  return (
                                                    <button
                                                      key={item.ref}
                                                      type="button"
                                                      onClick={() =>
                                                        navigateTo(item.book, item.chapter, item.verse)
                                                      }
                                                      className={`w-full text-left p-2.5 border transition-colors space-y-1 cursor-pointer ${
                                                        isNight
                                                          ? 'bg-[#18150F] border-[#2E2921] hover:border-[#D4AF37]'
                                                          : 'bg-white border-[#E4DDD0] hover:border-[#D4AF37]'
                                                      }`}
                                                    >
                                                      <div className="flex items-center justify-between gap-2">
                                                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#B08A24]">
                                                          <span
                                                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                                              item.strength === 'strong'
                                                                ? 'bg-[#D4AF37]'
                                                                : item.strength === 'moderate'
                                                                ? 'bg-[#D4AF37]/60'
                                                                : 'bg-[#A99F8D]/50'
                                                            }`}
                                                          />
                                                          {item.ref}
                                                        </span>
                                                        <span className={`text-[10px] whitespace-nowrap ${muted}`}>
                                                          {item.section} · {item.testament}
                                                        </span>
                                                      </div>
                                                      {snip && (
                                                        <p className={`text-xs font-serif italic leading-relaxed line-clamp-2 ${muted}`}>
                                                          {snip}
                                                        </p>
                                                      )}
                                                    </button>
                                                  );
                                                })}

                                              <div className="pt-1 flex items-center justify-between gap-2 border-t border-[#D4AF37]/20">
                                                {inlineRelatedFiltered.length > 8 ? (
                                                  <button
                                                    type="button"
                                                    onClick={() => setInlineShowAllRelated((v) => !v)}
                                                    className="text-[11px] font-medium text-[#B08A24] hover:underline cursor-pointer"
                                                  >
                                                    {inlineShowAllRelated
                                                      ? 'Show fewer'
                                                      : `Show all ${inlineRelatedFiltered.length} related`}
                                                  </button>
                                                ) : (
                                                  <span className={`text-[10px] ${muted}`}>
                                                    {inlineRelatedFiltered.length} connected{' '}
                                                    {inlineRelatedFiltered.length === 1 ? 'verse' : 'verses'}
                                                  </span>
                                                )}
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setExploreTab('explore');
                                                    setExploreOpen(true);
                                                  }}
                                                  className="text-[11px] text-[#B08A24] hover:underline cursor-pointer"
                                                >
                                                  Open Explore →
                                                </button>
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>

                  {/* Mobile / Bottom Prev-Next Controls */}
                  <nav
                    aria-label="Chapter navigation"
                    className="mt-10 pt-6 border-t border-[#D4AF37]/25 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      disabled={!canGoPrev}
                      onClick={goPrevChapter}
                      className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs tracking-[0.06em] uppercase border cursor-pointer disabled:opacity-35 touch-manipulation ${
                        isNight ? 'border-[#2E2921] hover:border-[#D4AF37]' : 'border-[#D9D1C2] bg-white hover:border-[#7F5E10]'
                      }`}
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Prev
                    </button>

                    <button
                      type="button"
                      onClick={() => openSection('books')}
                      className="text-xs tracking-[0.08em] uppercase text-[#B08A24] hover:underline cursor-pointer tabular-nums"
                    >
                      {location.chapter} / {bookMeta.chapters}
                    </button>

                    <button
                      type="button"
                      disabled={!canGoNext}
                      onClick={goNextChapter}
                      className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs tracking-[0.06em] uppercase border cursor-pointer disabled:opacity-35 touch-manipulation ${
                        isNight ? 'border-[#2E2921] hover:border-[#D4AF37]' : 'border-[#D9D1C2] bg-white hover:border-[#7F5E10]'
                      }`}
                    >
                      Next
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </nav>

                  {/* Related Passages / Further Study BELOW chapter */}
                  {crossRefs.size > 0 && (
                    <section className="mt-12 pt-8 border-t border-[#D4AF37]/25 space-y-4">
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                          <p className="text-[10px] uppercase tracking-[0.16em] text-[#B08A24]">
                            Further Study · Precision &amp; Variety
                          </p>
                          <h2 className="mt-1 font-display text-xl tracking-[0.04em]">
                            Connected Scriptures
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setExploreTab('explore');
                            setExploreOpen(true);
                          }}
                          className="text-xs text-[#B08A24] hover:underline cursor-pointer"
                        >
                          Explore All →
                        </button>
                      </div>

                      <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap gap-1.5 pb-1">
                        {RELATED_FILTER_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setRelatedFilter(opt.id)}
                            className={`shrink-0 px-2.5 py-1.5 text-[11px] border transition-colors cursor-pointer touch-manipulation ${
                              relatedFilter === opt.id
                                ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                                : isNight
                                ? 'bg-[#14120C] border-[#2E2921] text-[#CFC7B6] hover:border-[#D4AF37]'
                                : 'bg-white border-[#DFD7C8] text-[#4E463B] hover:border-[#D4AF37]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {chapterRelatedGroups.length === 0 ? (
                        <p className={`text-xs py-4 ${muted}`}>
                          No connected verses in this filter for this chapter. Tap Best Mix to see
                          connections across all books.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {chapterRelatedGroups.map((group) => (
                            <div
                              key={group.sourceVerse}
                              className={`p-4 border space-y-2.5 ${
                                isNight ? 'bg-[#12100C] border-[#26221B]' : 'bg-white border-[#DFD7C8]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className={`text-[11px] font-medium ${muted}`}>
                                  From {location.book} {location.chapter}:{group.sourceVerse}
                                </p>
                                <span className={`text-[10px] tabular-nums ${muted}`}>
                                  {group.totalForVerse} total
                                </span>
                              </div>
                              <div className="space-y-2.5">
                                {group.refs.map((refItem) => {
                                  const snip = footerSnippets[`${version.id}|${refItem.ref}`];
                                  return (
                                    <button
                                      key={refItem.ref}
                                      type="button"
                                      onClick={() =>
                                        navigateTo(refItem.book, refItem.chapter, refItem.verse)
                                      }
                                      className="w-full text-left group cursor-pointer"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B08A24] group-hover:underline">
                                          <span
                                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                              refItem.strength === 'strong'
                                                ? 'bg-[#D4AF37]'
                                                : refItem.strength === 'moderate'
                                                ? 'bg-[#D4AF37]/60'
                                                : 'bg-[#A99F8D]/50'
                                            }`}
                                          />
                                          {refItem.ref}
                                        </span>
                                        <span className={`text-[10px] whitespace-nowrap ${muted}`}>
                                          {refItem.section} · {refItem.testament}
                                        </span>
                                      </div>
                                      {snip && (
                                        <p className={`mt-0.5 text-xs font-serif italic line-clamp-2 ${muted}`}>
                                          {snip}
                                        </p>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  )}
                </>
              )}
              </div>

              {/* Right Sticky Chapter Chevron (Desktop/Tablet) */}
              {section === 'read' && (
                <div className="hidden md:flex shrink-0 sticky top-[45dvh] z-10">
                  <button
                    type="button"
                    disabled={!canGoNext}
                    onClick={goNextChapter}
                    aria-label="Next chapter"
                    className={`w-10 h-10 inline-flex items-center justify-center rounded-sm border transition-colors cursor-pointer disabled:opacity-20 ${
                      isNight
                        ? 'bg-[#1D1A14]/90 border-[#332E26] text-[#E8DFCE] hover:border-[#D4AF37]'
                        : 'bg-white/90 border-[#D9D1C2] text-[#4A443D] hover:border-[#7F5E10]'
                    }`}
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>
          </main>

          {/* Desktop Right Explore | Notes Study Panel */}
          {exploreOpen && (
            <div className="hidden xl:block w-80 shrink-0 sticky top-16 h-[calc(100dvh-4rem)]">
              <BibleExplorePanel
                bookMeta={bookMeta}
                chapter={location.chapter}
                version={version}
                selectedVerses={selectedVerses}
                crossRefs={crossRefs}
                loadingCrossRefs={loadingCrossRefs}
                store={store}
                activeTab={exploreTab}
                commentaryId={commentaryId}
                isNight={isNight}
                onTabChange={setExploreTab}
                onCommentaryChange={(id) =>
                  updateUiPrefs((prev) => ({ ...prev, preferredCommentary: id }))
                }
                onQuickSearch={handleQuickSearch}
                onNavigate={(b, c, v) => navigateTo(b, c, v)}
                onOpenSection={(s) => openSection(s)}
                onOpenAllCommentaries={() =>
                  setAllCommentariesVerses(
                    selectedVerses.length > 0
                      ? [...selectedVerses].sort((a, b) => a - b)
                      : [chapterData?.verses?.[0]?.verse ?? 1]
                  )
                }
                onClose={() => setExploreOpen(false)}
              />
            </div>
          )}

          {/* Mobile / Tablet Slide-Over Explore Panel */}
          {exploreOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Explore related scriptures and notes"
              className="xl:hidden fixed inset-0 z-50 bg-[#050504]/80 flex justify-end"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setExploreOpen(false);
              }}
            >
              <div className="w-80 max-w-[90vw] h-full">
                <BibleExplorePanel
                  bookMeta={bookMeta}
                  chapter={location.chapter}
                  version={version}
                  selectedVerses={selectedVerses}
                  crossRefs={crossRefs}
                  loadingCrossRefs={loadingCrossRefs}
                  store={store}
                  activeTab={exploreTab}
                  commentaryId={commentaryId}
                  isNight={isNight}
                  onTabChange={setExploreTab}
                  onCommentaryChange={(id) =>
                    updateUiPrefs((prev) => ({ ...prev, preferredCommentary: id }))
                  }
                  onQuickSearch={handleQuickSearch}
                  onNavigate={(b, c, v) => {
                    setExploreOpen(false);
                    navigateTo(b, c, v);
                  }}
                  onOpenSection={(s) => {
                    setExploreOpen(false);
                    openSection(s);
                  }}
                  onOpenAllCommentaries={() => {
                    setExploreOpen(false);
                    setAllCommentariesVerses(
                      selectedVerses.length > 0
                        ? [...selectedVerses].sort((a, b) => a - b)
                        : [chapterData?.verses?.[0]?.verse ?? 1]
                    );
                  }}
                  onClose={() => setExploreOpen(false)}
                />
              </div>
            </div>
          )}
        </div>

        {/* Quiet footer */}
        <footer className="bg-[#070705] text-[#9E9484] border-t border-white/10 pt-7 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-7 px-6 text-center text-xs">
          <p className="font-display tracking-[0.12em] text-[#E8DFCE]">
            {FELLOWSHIP_META.fullTitle} @{FELLOWSHIP_META.year}
          </p>
          <p className="mt-1">
            {version.name} ·{' '}
            {authUser
              ? 'Synced privately to your Google account'
              : 'Highlights & notes saved privately on this device'}
          </p>
        </footer>
      </div>

      {/* Dedicated Mobile / Tablet Bottom Bible-App Navigation Bar */}
      {!(section === 'read' && selectedVerses.length > 0) && (
        <nav
          aria-label="Bible navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#070705]/98 border-t border-[#D4AF37]/30 backdrop-blur-md pb-[max(0.35rem,env(safe-area-inset-bottom))]"
        >
          <div className="grid grid-cols-6 h-14 max-w-lg mx-auto">
            <button
              type="button"
              onClick={() => openSection('read')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] transition-colors cursor-pointer touch-manipulation ${
                section === 'read' && !exploreOpen ? 'text-[#EED486] font-medium' : 'text-[#9E9484]'
              }`}
            >
              <BookOpen className={`w-4 h-4 ${section === 'read' && !exploreOpen ? 'text-[#D4AF37]' : ''}`} />
              <span>Bible</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setExploreOpen(false);
                openSection('books');
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] transition-colors cursor-pointer touch-manipulation ${
                section === 'books' ? 'text-[#EED486] font-medium' : 'text-[#9E9484]'
              }`}
            >
              <BookMarked className={`w-4 h-4 ${section === 'books' ? 'text-[#D4AF37]' : ''}`} />
              <span>Books</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setExploreOpen(false);
                openSection('search');
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] transition-colors cursor-pointer touch-manipulation ${
                section === 'search' ? 'text-[#EED486] font-medium' : 'text-[#9E9484]'
              }`}
            >
              <Search className={`w-4 h-4 ${section === 'search' ? 'text-[#D4AF37]' : ''}`} />
              <span>Search</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setExploreOpen(false);
                openSection('study');
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] transition-colors cursor-pointer touch-manipulation ${
                section === 'study' ? 'text-[#EED486] font-medium' : 'text-[#9E9484]'
              }`}
            >
              <BookText className={`w-4 h-4 ${section === 'study' ? 'text-[#D4AF37]' : ''}`} />
              <span>Study</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setExploreOpen(false);
                openSection('grow');
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] transition-colors cursor-pointer touch-manipulation ${
                section === 'grow' ? 'text-[#EED486] font-medium' : 'text-[#9E9484]'
              }`}
            >
              <Flame className={`w-4 h-4 ${section === 'grow' ? 'text-[#D4AF37]' : ''}`} />
              <span>Grow</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setExploreOpen(false);
                openSection('notes');
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] transition-colors cursor-pointer touch-manipulation ${
                section === 'notes' ? 'text-[#EED486] font-medium' : 'text-[#9E9484]'
              }`}
            >
              <NotebookPen className={`w-4 h-4 ${section === 'notes' ? 'text-[#D4AF37]' : ''}`} />
              <span>Notes</span>
            </button>
          </div>
        </nav>
      )}

      {/* COMPACT FLOATING MULTI-VERSE ACTION BAR (replaces giant inline tray!) */}
      {section === 'read' && selectedVerses.length > 0 && (
        <div
          role="toolbar"
          aria-label={`Actions for ${selectedRefLabel}`}
          className="fixed bottom-0 left-0 right-0 z-40 px-2.5 sm:px-4 pb-[max(0.65rem,env(safe-area-inset-bottom))] pointer-events-none"
        >
          <div
            className={`pointer-events-auto max-w-xl mx-auto border shadow-2xl px-3.5 py-2.5 space-y-2 ${
              isNight
                ? 'bg-[#12100C]/98 border-[#D4AF37]/50 text-[#FAF5E9]'
                : 'bg-[#0C0B08]/96 border-[#D4AF37]/60 text-[#FAF5E9]'
            } backdrop-blur-md`}
          >
            {/* Row 1: Compact reference label + Fill range + Close */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-display text-xs tracking-[0.06em] text-[#EED486] truncate">
                  {selectedRefLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setCompareModalOpen(true)}
                  className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.06em] px-2 py-0.5 border border-[#D4AF37]/45 text-[#EED486] hover:bg-[#D4AF37]/15 cursor-pointer shrink-0 touch-manipulation"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  <span>Compare</span>
                </button>
                {hasGapInSelection && (
                  <button
                    type="button"
                    onClick={fillSelectionRange}
                    className="text-[10px] uppercase tracking-[0.06em] px-2 py-0.5 border border-[#D4AF37]/45 text-[#EED486] hover:bg-[#D4AF37]/15 cursor-pointer shrink-0"
                  >
                    Fill Range
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedVerses([])}
                aria-label="Clear selected verses"
                className="p-1 text-[#CFC7B6] hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Row 2: Scrollable on mobile, wrapped cleanly on tablet/laptop, Clear pinned right */}
            <div className="flex items-center gap-2">
              <div className="flex flex-1 min-w-0 items-center gap-1.5 sm:flex-wrap overflow-x-auto py-1 px-0.5">
                {HIGHLIGHT_OPTIONS.map((opt) => {
                  const isActive =
                    selectedVerseObjects.length > 0 &&
                    selectedVerseObjects.every(
                      (v) =>
                        store.highlights[makeVerseKey(location.book, location.chapter, v.verse)]
                          ?.color === opt.id
                    );
                  const customLabel = uiPrefs.highlightLabels?.[opt.id];
                  const tooltip = customLabel ? `${opt.label} · ${customLabel}` : opt.label;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      title={tooltip}
                      aria-label={`Highlight ${tooltip}`}
                      aria-pressed={isActive}
                      onClick={() => handleApplyHighlight(opt.id)}
                      className={`w-6 h-6 rounded-full shrink-0 transition-transform hover:scale-110 cursor-pointer touch-manipulation ${
                        opt.swatch
                      } ${
                        isActive
                          ? 'ring-2 ring-white ring-offset-1 ring-offset-[#0C0B08] scale-110'
                          : 'border border-white/25'
                      }`}
                    />
                  );
                })}
              </div>
              <button
                type="button"
                onClick={handleClearSelectedHighlights}
                title="Remove highlight"
                className="text-[11px] text-[#CFC7B6] hover:text-white underline whitespace-nowrap shrink-0 pl-1 cursor-pointer touch-manipulation"
              >
                Clear
              </button>
            </div>

            {/* Row 3: 6 crisp compact action buttons */}
            <div className="grid grid-cols-6 gap-1 pt-1 border-t border-white/10 text-[10px] sm:text-[11px]">
              <button
                type="button"
                onClick={openNoteEditor}
                className="flex flex-col sm:flex-row items-center justify-center gap-1 py-1.5 hover:bg-white/10 rounded-xs transition-colors cursor-pointer touch-manipulation"
              >
                <NotebookPen className="w-3.5 h-3.5 text-[#EED486]" />
                <span>Note</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopySelection()}
                className="flex flex-col sm:flex-row items-center justify-center gap-1 py-1.5 hover:bg-white/10 rounded-xs transition-colors cursor-pointer touch-manipulation"
              >
                {copiedState ? (
                  <Check className="w-3.5 h-3.5 text-[#EED486]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#EED486]" />
                )}
                <span>{copiedState ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handleOpenShareImage}
                className="flex flex-col sm:flex-row items-center justify-center gap-1 py-1.5 hover:bg-white/10 rounded-xs transition-colors cursor-pointer touch-manipulation"
              >
                <ImageDown className="w-3.5 h-3.5 text-[#EED486]" />
                <span>Image</span>
              </button>
              <button
                type="button"
                onClick={() => void handleShareSelection()}
                className="flex flex-col sm:flex-row items-center justify-center gap-1 py-1.5 hover:bg-white/10 rounded-xs transition-colors cursor-pointer touch-manipulation"
              >
                <Share2 className="w-3.5 h-3.5 text-[#EED486]" />
                <span>Share</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExploreTab('study');
                  setExploreOpen(true);
                }}
                className="flex flex-col sm:flex-row items-center justify-center gap-1 py-1.5 hover:bg-white/10 rounded-xs transition-colors cursor-pointer touch-manipulation"
              >
                <BookText className="w-3.5 h-3.5 text-[#EED486]" />
                <span>Study</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExploreTab('explore');
                  setExploreOpen(true);
                }}
                className="flex flex-col sm:flex-row items-center justify-center gap-1 py-1.5 hover:bg-white/10 rounded-xs transition-colors cursor-pointer touch-manipulation"
              >
                <PanelRightOpen className="w-3.5 h-3.5 text-[#EED486]" />
                <span>Links</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Side-by-Side Version Compare Modal */}
      {(() => {
        const targetObjs =
          compareVersesOverride && compareVersesOverride.length > 0 && chapterData
            ? chapterData.verses.filter((v) => compareVersesOverride.includes(v.verse))
            : selectedVerseObjects;
        if (targetObjs.length === 0) return null;
        const primaryTextForCompare =
          targetObjs.length === 1
            ? targetObjs[0].text
            : targetObjs.map((v) => `${v.verse} ${v.text}`).join(' ');
        return (
          <BibleCompareModal
            open={compareModalOpen}
            book={location.book}
            chapter={location.chapter}
            startVerse={targetObjs[0].verse}
            endVerse={targetObjs.length > 1 ? targetObjs[targetObjs.length - 1].verse : undefined}
            primaryVersion={version}
            primaryText={primaryTextForCompare}
            isNight={isNight}
            onClose={() => {
              setCompareModalOpen(false);
              setCompareVersesOverride(null);
            }}
            onSelectVersionChapter={(targetVerId) => {
              const nums = targetObjs.map((v) => v.verse);
              const firstVerse = nums[0];
              adoptOverlayHistoryStep();
              setCompareModalOpen(false);
              setCompareVersesOverride(null);
              navigateTo(location.book, location.chapter, firstVerse, {
                switchVersion: targetVerId,
                spotlight: true,
                spotlightList: nums,
                skipBrowserPush: true,
              });
            }}
          />
        );
      })()}

      {/* All Study Commentaries Modal */}
      <BibleAllCommentariesModal
        open={Boolean(allCommentariesVerses && allCommentariesVerses.length > 0)}
        book={location.book}
        chapter={location.chapter}
        verses={allCommentariesVerses ?? []}
        verseTextPreview={(() => {
          if (!allCommentariesVerses || allCommentariesVerses.length === 0 || !chapterData) {
            return '';
          }
          const targetSet = new Set(allCommentariesVerses);
          return chapterData.verses
            .filter((v) => targetSet.has(v.verse))
            .map((v) => v.text)
            .join(' ');
        })()}
        preferredCommentaryId={commentaryId}
        isNight={isNight}
        onClose={() => setAllCommentariesVerses(null)}
        onSelectDefaultCommentary={(id) =>
          updateUiPrefs((prev) => ({ ...prev, preferredCommentary: id }))
        }
      />

      {/* Bible Version Picker Modal (All Free Translations + Side-by-Side Full Offline Download) */}
      {versionModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose Bible translation"
          className="fixed inset-0 z-50 bg-[#050504]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setVersionModalOpen(false);
              setVersionFilter('');
            }
          }}
        >
          <div className="w-full max-w-lg max-h-[85dvh] flex flex-col bg-[#FAF8F3] text-[#1C1917] border border-[#D4AF37]/50">
            <div className="bg-[#070705] text-[#FAF5E9] px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm tracking-[0.12em] uppercase text-[#EED486]">
                  Bible Translations ({BIBLE_VERSIONS.length})
                </h2>
                <p className="text-[11px] text-[#A99F8D]">
                  Choose a translation or save full versions offline
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setVersionModalOpen(false);
                  setVersionFilter('');
                }}
                aria-label="Close translations"
                className="text-[#CFC7B6] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-4 py-2.5 bg-white border-b border-[#E4DDD0] space-y-2">
              <input
                type="text"
                value={versionFilter}
                onChange={(e) => setVersionFilter(e.target.value)}
                placeholder="Filter translations (e.g. KJV, BSB, NET, Webster, Darby)..."
                aria-label="Filter Bible translations"
                className="w-full px-3 py-2 text-base sm:text-xs bg-[#FAF8F3] border border-[#D9D1C2] focus:outline-none focus:border-[#7F5E10]"
              />
              {downloadSnap.activeVersionIds.length > 0 && (
                <div className="px-3 py-2 text-[11px] bg-[#FAF6E8] border border-[#D4AF37]/50 text-[#7F5E10] space-y-1.5">
                  <div className="flex items-center justify-between gap-2 font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                      <span>
                        Downloading {downloadSnap.activeVersionIds.length}{' '}
                        {downloadSnap.activeVersionIds.length === 1 ? 'version' : 'versions'}...
                      </span>
                    </span>
                    <span className="tabular-nums text-[10px] opacity-80">
                      {downloadSnap.activeVersionIds
                        .map((id) => {
                          const p = downloadSnap.progressByVersion[id];
                          const pct =
                            p && p.total > 0
                              ? Math.min(100, Math.round((p.completed / p.total) * 100))
                              : 0;
                          return `${id} ${pct}%`;
                        })
                        .join(' · ')}
                    </span>
                  </div>
                </div>
              )}
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#E4DDD0]">
              {BIBLE_VERSIONS.filter((v) => {
                const q = versionFilter.trim().toLowerCase();
                if (!q) return true;
                return `${v.shortName} ${v.name} ${v.styleNote}`.toLowerCase().includes(q);
              }).map((v) => {
                const active = v.id === version.id;
                const isSavedFull =
                  isVersionFullySaved(downloadSnap.stats, v.id) ||
                  (!downloadSnap.stats && offlineVersionIds.has(v.id));
                const savedCount = downloadSnap.stats?.chaptersByVersion?.[v.id] ?? 0;
                const expectedCount = getExpectedVersionChapters(v.testamentScope);
                const savedPct = getVersionSavedPercent(downloadSnap.stats, v.id);
                const isThisDownloading = downloadSnap.activeVersionIds.includes(v.id);
                const itemProgress = downloadSnap.progressByVersion[v.id];
                const activePct =
                  isThisDownloading && itemProgress && itemProgress.total > 0
                    ? Math.min(
                        100,
                        Math.round((itemProgress.completed / itemProgress.total) * 100)
                      )
                    : savedPct;

                return (
                  <div
                    key={v.id}
                    className={`w-full px-4 sm:px-5 py-3 flex items-center justify-between gap-2.5 transition-colors ${
                      active ? 'bg-[#F3EFE6]' : 'bg-white hover:bg-[#FAF8F3]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        updateUiPrefs((prev) => ({ ...prev, preferredVersion: v.id }));
                        setVersionModalOpen(false);
                        setVersionFilter('');
                        showToast(`Switched to ${v.name}`);
                      }}
                      className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer touch-manipulation"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[#1C1917] flex items-center gap-1.5 flex-wrap">
                          <span className="font-display text-[#7F5E10]">{v.shortName}</span>
                          <span className="truncate">{v.name}</span>
                          {active && <Check className="w-3.5 h-3.5 text-[#7F5E10] shrink-0" />}
                        </p>
                        <p className="mt-0.5 text-xs text-[#6B6257] truncate">
                          {v.styleNote}
                          {savedCount > 0 && !isSavedFull
                            ? ` · ${savedCount}/${expectedCount} ch`
                            : ''}
                        </p>
                      </div>
                    </button>

                    {/* Side-by-side concurrent full-version download control (no delete, no testament-only) */}
                    {isSavedFull ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] uppercase tracking-[0.06em] font-medium bg-[#EAE2D1] text-[#5C4410] shrink-0">
                        <Check className="w-3 h-3" />
                        Offline
                      </span>
                    ) : isThisDownloading ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          stopVersionDownload(v.id);
                        }}
                        aria-label={`Pause downloading ${v.shortName}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-[#D4AF37] bg-[#FAF6E8] text-[#7F5E10] tabular-nums shrink-0 cursor-pointer touch-manipulation"
                      >
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>{activePct}%</span>
                        <Square className="w-2.5 h-2.5 fill-current" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void startFullVersionDownload(v.id, commentaryId);
                        }}
                        aria-label={`Download ${v.name} for offline reading`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-[#D4AF37]/70 bg-[#FAF6E8] text-[#7F5E10] hover:bg-[#D4AF37] hover:text-[#0A0907] transition-colors shrink-0 cursor-pointer touch-manipulation"
                      >
                        <Download className="w-3 h-3" />
                        <span>{savedCount > 0 ? `${savedPct}%` : 'Download'}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Compact Note Editor Modal */}
      {noteModalOpen && selectedVerseObjects.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Personal note for ${selectedRefLabel}`}
          className="fixed inset-0 z-50 bg-[#050504]/80 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setNoteModalOpen(false);
          }}
        >
          <div className="w-full max-w-md bg-[#FAF8F3] text-[#1C1917] border border-[#D4AF37]/50">
            <div className="bg-[#070705] text-[#FAF5E9] px-5 py-3.5 flex items-center justify-between gap-3">
              <h2 className="font-display text-xs sm:text-sm tracking-[0.1em] uppercase text-[#EED486] truncate">
                Note · {selectedRefLabel}
              </h2>
              <button
                type="button"
                onClick={() => setNoteModalOpen(false)}
                aria-label="Close note editor"
                className="text-[#CFC7B6] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="font-serif italic text-xs text-[#575049] line-clamp-3">
                “{selectedCombinedText}”
              </p>
              <textarea
                rows={4}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Write a personal reflection, revelation, or prayer point..."
                autoFocus
                className="w-full px-3 py-2.5 text-base sm:text-sm bg-white border border-[#CFC7B7] text-[#1C1917] focus:outline-none focus:border-[#D4AF37] resize-y"
              />
              <div className="flex items-center justify-between gap-3">
                {store.notes[
                  makeVerseKey(location.book, location.chapter, selectedVerseObjects[0].verse)
                ] ? (
                  <button
                    type="button"
                    onClick={() => {
                      handleDeleteNote(
                        makeVerseKey(location.book, location.chapter, selectedVerseObjects[0].verse),
                        selectedRefLabel
                      );
                      setNoteModalOpen(false);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-[#9A3412] hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={handleSaveNote}
                  className="px-5 py-2 text-xs uppercase tracking-[0.08em] font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] cursor-pointer"
                >
                  Save Note
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Share Verse(s) as Image Modal (all 12 selectable designs!) */}
      {shareModalData && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Share ${shareModalData.ref} as an image`}
          className="fixed inset-0 z-50 bg-[#050504]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShareModalData(null);
          }}
        >
          <div className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto bg-[#FAF8F3] text-[#1C1917] border border-[#D4AF37]/50">
            <div className="sticky top-0 z-10 bg-[#070705] text-[#FAF5E9] px-5 py-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-xs sm:text-sm tracking-[0.12em] uppercase text-[#EED486] truncate">
                  Share as Image · {shareModalData.ref}
                </h2>
                <p className="text-[11px] text-[#A99F8D]">
                  {ALL_SCRIPTURE_DESIGNS.length} backdrops · includes direct link to this scripture
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareModalData(null)}
                aria-label="Close share image dialog"
                className="text-[#CFC7B6] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div className="relative overflow-hidden border border-[#D4AF37]/45 bg-[#070705] text-[#FAF5E9] min-h-[250px] sm:min-h-[290px] flex flex-col justify-between p-6 text-center">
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
                <div className="relative z-10">
                  <p className="text-[10px] tracking-[0.18em] uppercase text-[#EED486]">
                    {FELLOWSHIP_META.fullTitle}
                  </p>
                  <p className="mt-1 text-[10px] tracking-[0.12em] uppercase text-[#CFC7B6]/90">
                    {location.book} · {version.shortName}
                  </p>
                </div>
                <div className="relative z-10 py-4 px-2">
                  <p className="font-serif italic text-base sm:text-lg leading-relaxed text-[#FAF5E9] line-clamp-6">
                    “{shareModalData.text}”
                  </p>
                  <p className="mt-3 font-display text-xs tracking-[0.16em] uppercase text-[#EED486]">
                    {shareModalData.ref}
                  </p>
                </div>
                <div className="relative z-10 text-[10px] text-[#E8DFCE]/85 truncate">
                  {formatDisplayVerseUrl(
                    homeUrl,
                    `${location.book} ${location.chapter}:${shareModalData.firstVerseNum}`
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleShareVerseImage()}
                  disabled={shareImageBusy || shareSaveBusy}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs uppercase tracking-[0.06em] font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] cursor-pointer disabled:opacity-65"
                >
                  {shareImageBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageDown className="w-3.5 h-3.5" />}
                  {shareImageBusy ? 'Creating...' : 'Share Image'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveVerseImage()}
                  disabled={shareSaveBusy || shareImageBusy}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs uppercase tracking-[0.06em] font-medium bg-[#1C1917] text-[#FAF5E9] hover:bg-[#322D28] cursor-pointer disabled:opacity-65"
                >
                  {shareSaveBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  {shareSaveBusy ? 'Saving...' : isMobileDevice ? 'Save to Phone' : 'Save to Computer'}
                </button>
              </div>

              {shareImageFeedback && (
                <p role="status" className="text-center text-xs font-medium text-[#7F5E10]">
                  {shareImageFeedback}
                </p>
              )}

              <div className="space-y-2.5 pt-2 border-t border-[#E4DDD0]">
                <p className="text-xs tracking-[0.12em] uppercase text-[#7F5E10]">
                  Choose Design ({ALL_SCRIPTURE_DESIGNS.length} Styles)
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                  {ALL_SCRIPTURE_DESIGNS.map((design) => {
                    const active = selectedShareDesign.id === design.id;
                    return (
                      <button
                        key={design.id}
                        type="button"
                        onClick={() => setSelectedShareDesignId(design.id)}
                        className={`text-left cursor-pointer ${
                          active ? 'ring-2 ring-[#D4AF37] ring-offset-2 ring-offset-[#FAF8F3]' : 'opacity-85 hover:opacity-100'
                        }`}
                      >
                        <div className="aspect-[16/10] w-full bg-[#070705] overflow-hidden border border-[#D4AF37]/35 flex items-center justify-center">
                          {design.isEmblemSanctuary ? (
                            <img src={FELLOWSHIP_META.emblemImage} alt="" className="w-7 h-7 object-contain" />
                          ) : (
                            <img src={design.image} alt="" className="w-full h-full object-cover" />
                          )}
                        </div>
                        <span className="block mt-1 text-[10px] truncate text-[#575049]">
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

      {/* iPhone / iPad Save-to-Photos Preview Modal */}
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
            <img src={iosPreview.url} alt="Bible scripture card" className="w-full border border-[#D4AF37]/30" />
            <p className="text-xs text-[#E8DFCE] leading-relaxed">
              Press and hold the image above, then tap <strong>Save to Photos</strong>.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
