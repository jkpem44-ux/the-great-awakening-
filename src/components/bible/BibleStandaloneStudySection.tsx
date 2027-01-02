import { useEffect, useMemo, useState } from 'react';
import { acquireBodyScrollLock } from '../../utils/bodyScrollLock';
import { useOverlayHistoryStep } from '../../utils/backNavigation';
import {
  ArrowLeftRight,
  BookOpen,
  BookText,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  Loader2,
  NotebookPen,
  RotateCcw,
  Search,
  ScrollText,
  Square,
  X,
} from 'lucide-react';
import {
  STUDY_COMMENTARIES,
  getCommentaryScopeLabel,
  getCommentaryTraditionBadge,
  getStudyCommentary,
  isChurchFatherCommentary,
  isCommentaryApplicableToBook,
  type BibleVersionConfig,
} from '../../data/bibleVersions';
import type { KjvBookMeta } from '../../data/kjvBooks';
import {
  fetchVerseCommentaryExact,
  selectDiverseRelatedRefs,
  studyEntryCoversVerse,
  type BibleChapterData,
  type CrossReferenceItem,
  type StudyNoteEntry,
} from '../../utils/bibleService';
import {
  getCanonicalOfflineKey,
  getCommentarySavedCount,
  isCommentaryFullySaved,
  startCommentaryDownload,
  startDownloadAllCommentaries,
  stopAllCommentaryDownloads,
  stopCommentaryDownload,
  subscribeCommentaryDownloads,
  type CommentaryDownloadSnapshot,
} from '../../utils/commentaryDownloadManager';
import {
  makeVerseKey,
  type BibleFontSize,
  type BibleStudyStore,
  type HighlightColor,
} from '../../utils/bibleStudyStorage';
import { FONT_SIZE_CLASSES, getHighlightMeta } from './BibleConstants';

interface BibleStandaloneStudySectionProps {
  bookMeta: KjvBookMeta;
  chapter: number;
  version: BibleVersionConfig;
  chapterData: BibleChapterData | null;
  loadingChapter: boolean;
  commentaryId: string;
  commentaryEntries: StudyNoteEntry[];
  loadingCommentary: boolean;
  crossRefs?: Map<number, CrossReferenceItem[]>;
  highlightLabels?: Partial<Record<HighlightColor, string>>;
  store: BibleStudyStore;
  fontSize: BibleFontSize;
  isNight: boolean;
  canGoPrev: boolean;
  canGoNext: boolean;
  onPrevChapter: () => void;
  onNextChapter: () => void;
  onFontStep: (dir: -1 | 1) => void;
  onCommentaryChange: (id: string) => void;
  onOpenBooks: () => void;
  onOpenInBible: (verse?: number) => void;
  onNavigateVerse?: (book: string, chapter: number, verse?: number) => void;
  onOpenAllCommentaries?: (verses?: number[]) => void;
  onCompareVerse?: (verse: number) => void;
}

export function BibleStandaloneStudySection({
  bookMeta,
  chapter,
  version,
  chapterData,
  loadingChapter,
  commentaryId,
  commentaryEntries,
  loadingCommentary,
  crossRefs,
  highlightLabels,
  store,
  fontSize,
  isNight,
  canGoPrev,
  canGoNext,
  onPrevChapter,
  onNextChapter,
  onFontStep,
  onCommentaryChange,
  onOpenBooks,
  onOpenInBible,
  onNavigateVerse,
  onOpenAllCommentaries,
  onCompareVerse,
}: BibleStandaloneStudySectionProps) {
  const [editionModalOpen, setEditionModalOpen] = useState(false);
  const [pickerTargetVerse, setPickerTargetVerse] = useState<number | null>(null);
  const [editionSearch, setEditionSearch] = useState('');
  const [selectedVerseFilter, setSelectedVerseFilter] = useState<number | null>(null);
  const [expandedRelatedVerses, setExpandedRelatedVerses] = useState<Record<number, boolean>>({});
  const [cSnap, setCSnap] = useState<CommentaryDownloadSnapshot>({
    activeCommentaryIds: [],
    progressByCommentary: {},
    savedChaptersByCommentary: {},
    completedCommentaryIds: [],
    catenaSavedVerses: 0,
    queueingAll: false,
  });

  useEffect(() => subscribeCommentaryDownloads(setCSnap), []);
  const [verseCommentaryOverrides, setVerseCommentaryOverrides] = useState<
    Record<
      number,
      {
        commentaryId: string;
        loading: boolean;
        status: 'has-notes' | 'empty' | 'offline-miss';
        entries: StudyNoteEntry[];
      }
    >
  >({});

  // Clear per-verse overrides whenever the reader moves to another book/chapter
  useEffect(() => {
    setVerseCommentaryOverrides({});
    setPickerTargetVerse(null);
    setSelectedVerseFilter(null);
  }, [bookMeta.name, chapter]);

  const openChapterEditionPicker = () => {
    setPickerTargetVerse(null);
    setEditionSearch('');
    setEditionModalOpen(true);
  };

  const openVerseEditionPicker = (verseNum: number) => {
    setPickerTargetVerse(verseNum);
    setEditionSearch('');
    setEditionModalOpen(true);
  };

  const handleSelectVerseCommentary = (verseNum: number, commentaryIdToLoad: string) => {
    if (commentaryIdToLoad === commentaryId) {
      setVerseCommentaryOverrides((prev) => {
        if (!prev[verseNum]) return prev;
        const next = { ...prev };
        delete next[verseNum];
        return next;
      });
      return;
    }

    setVerseCommentaryOverrides((prev) => ({
      ...prev,
      [verseNum]: {
        commentaryId: commentaryIdToLoad,
        loading: true,
        status: 'empty',
        entries: [],
      },
    }));

    const reqBook = bookMeta.name;
    const reqChapter = chapter;
    void fetchVerseCommentaryExact(commentaryIdToLoad, reqBook, reqChapter, [verseNum]).then(
      (res) => {
        const matching = res.entries.filter((entry) => studyEntryCoversVerse(entry, verseNum));
        setVerseCommentaryOverrides((prev) => {
          const current = prev[verseNum];
          if (!current || current.commentaryId !== commentaryIdToLoad) return prev;
          return {
            ...prev,
            [verseNum]: {
              commentaryId: commentaryIdToLoad,
              loading: false,
              status:
                matching.length > 0
                  ? 'has-notes'
                  : res.status === 'offline-miss'
                  ? 'offline-miss'
                  : 'empty',
              entries: matching,
            },
          };
        });
      }
    );
  };

  useOverlayHistoryStep(editionModalOpen);

  useEffect(() => {
    if (!editionModalOpen) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditionModalOpen(false);
        setPickerTargetVerse(null);
      }
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      setEditionModalOpen(false);
      setPickerTargetVerse(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [editionModalOpen]);

  const activeCommentary = getStudyCommentary(commentaryId);
  const activeIsHeritage = isChurchFatherCommentary(activeCommentary);
  const activeTraditionBadge = getCommentaryTraditionBadge(activeCommentary);

  const filteredEditions = useMemo(() => {
    const q = editionSearch.trim().toLowerCase();
    const matches = STUDY_COMMENTARIES.filter((c) => {
      if (!q) return true;
      const scopeLabel = getCommentaryScopeLabel(c.scope).toLowerCase();
      const tradition = `${c.traditionLabel ?? ''} ${c.era ?? ''}`.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        scopeLabel.includes(q) ||
        tradition.includes(q)
      );
    });
    // Sort applicable editions for this book first so the user finds working commentaries right away
    return [...matches].sort((a, b) => {
      const aApp = isCommentaryApplicableToBook(a, bookMeta.num) ? 0 : 1;
      const bApp = isCommentaryApplicableToBook(b, bookMeta.num) ? 0 : 1;
      return aApp - bApp;
    });
  }, [editionSearch, bookMeta.num]);

  const { heritageEditions, standardEditions } = useMemo(() => {
    const heritage: typeof filteredEditions = [];
    const standard: typeof filteredEditions = [];
    for (const c of filteredEditions) {
      if (isChurchFatherCommentary(c)) heritage.push(c);
      else standard.push(c);
    }
    return { heritageEditions: heritage, standardEditions: standard };
  }, [filteredEditions]);

  const verseTextMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const v of chapterData?.verses ?? []) {
      map.set(v.verse, v.text);
    }
    return map;
  }, [chapterData]);

  // Combine study notes + any personal notes in this chapter cleanly by verse number
  const combinedBlocks = useMemo(() => {
    const byVerse = new Map<number, { verse: number; studyTexts: string[]; personalNote?: string }>();
    for (const entry of commentaryEntries) {
      const existing = byVerse.get(entry.verse);
      if (existing) {
        existing.studyTexts.push(entry.text);
      } else {
        byVerse.set(entry.verse, { verse: entry.verse, studyTexts: [entry.text] });
      }
    }
    for (const note of Object.values(store.notes)) {
      if (note.book === bookMeta.name && note.chapter === chapter) {
        const existing = byVerse.get(note.verse);
        if (existing) {
          existing.personalNote = note.note;
        } else {
          byVerse.set(note.verse, {
            verse: note.verse,
            studyTexts: [],
            personalNote: note.note,
          });
        }
      }
    }
    const list = Array.from(byVerse.values()).sort((a, b) => a.verse - b.verse);
    if (selectedVerseFilter !== null) {
      return list.filter((item) => item.verse === selectedVerseFilter);
    }
    return list;
  }, [commentaryEntries, store.notes, bookMeta.name, chapter, selectedVerseFilter]);

  const verseNumbers = useMemo(() => {
    const nums = new Set<number>();
    for (const e of commentaryEntries) nums.add(e.verse);
    for (const n of Object.values(store.notes)) {
      if (n.book === bookMeta.name && n.chapter === chapter) nums.add(n.verse);
    }
    return Array.from(nums).sort((a, b) => a - b);
  }, [commentaryEntries, store.notes, bookMeta.name, chapter]);

  const surface = isNight
    ? 'bg-[#14120D] border-[#2E2921] text-[#F1EAE0]'
    : 'bg-white border-[#DFD7C8] text-[#1C1917]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';
  const quoteSurface = isNight
    ? 'bg-[#1A1610] border-[#D4AF37]/40 text-[#E8DFCE]'
    : 'bg-[#FAF8F3] border-[#D4AF37]/50 text-[#3B352E]';

  return (
    <div className="space-y-6">
      {/* Study Bible Header (mirrors Bible chapter header rhythm!) */}
      <div className="text-center pb-6 border-b border-[#D4AF37]/25 space-y-2.5">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#B08A24]">
          Study Bible &amp; Commentary
        </p>
        <h1 className="font-display text-3xl sm:text-4xl tracking-[0.04em]">
          {bookMeta.name} {chapter}
        </h1>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={openChapterEditionPicker}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs border transition-colors cursor-pointer touch-manipulation ${
              activeIsHeritage
                ? isNight
                  ? 'bg-[#1D160C] border-[#C89648]/60 text-[#F3D299] hover:border-[#C89648]'
                  : 'bg-[#FAF2E1] border-[#8B5A20]/60 text-[#5C3A12] hover:border-[#8B5A20]'
                : isNight
                  ? 'bg-[#19150E] border-[#D4AF37]/55 text-[#EED486] hover:border-[#D4AF37]'
                  : 'bg-white border-[#D4AF37]/65 text-[#1C1917] hover:border-[#7F5E10]'
            }`}
          >
            {activeIsHeritage ? (
              <ScrollText className={`w-3.5 h-3.5 ${isNight ? 'text-[#C89648]' : 'text-[#8B5A20]'}`} />
            ) : (
              <BookText className="w-3.5 h-3.5 text-[#D4AF37]" />
            )}
            <span className={activeIsHeritage ? 'font-display font-medium tracking-[0.02em]' : 'font-medium'}>
              {activeCommentary.name}
            </span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {onOpenAllCommentaries && (
            <button
              type="button"
              onClick={() => {
                const target =
                  selectedVerseFilter !== null
                    ? [selectedVerseFilter]
                    : verseNumbers.length > 0
                    ? [verseNumbers[0]]
                    : chapterData?.verses?.[0]
                    ? [chapterData.verses[0].verse]
                    : [1];
                onOpenAllCommentaries(target);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs border transition-colors cursor-pointer touch-manipulation ${
                isNight
                  ? 'bg-[#19150E] border-[#D4AF37]/45 text-[#EED486] hover:border-[#D4AF37]'
                  : 'bg-[#FAF8F3] border-[#D4AF37]/55 text-[#7F5E10] hover:border-[#7F5E10]'
              }`}
            >
              <BookText className="w-3.5 h-3.5" />
              All Commentaries
            </button>
          )}

          <button
            type="button"
            onClick={onOpenBooks}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs border transition-colors cursor-pointer touch-manipulation ${surface} hover:border-[#D4AF37]`}
          >
            <BookOpen className="w-3.5 h-3.5 text-[#B08A24]" />
            Change Chapter
          </button>

          <div
            className={`hidden sm:inline-flex items-center border ${
              isNight ? 'border-[#2E2921]' : 'border-[#D9D1C2]'
            }`}
          >
            <button
              type="button"
              onClick={() => onFontStep(-1)}
              disabled={fontSize === 'sm'}
              aria-label="Smaller text"
              className="px-2 py-1.5 text-xs hover:text-[#D4AF37] disabled:opacity-35 cursor-pointer"
            >
              A−
            </button>
            <button
              type="button"
              onClick={() => onFontStep(1)}
              disabled={fontSize === 'xl'}
              aria-label="Larger text"
              className={`px-2 py-1.5 text-xs border-l ${
                isNight ? 'border-[#2E2921]' : 'border-[#D9D1C2]'
              } hover:text-[#D4AF37] disabled:opacity-35 cursor-pointer`}
            >
              A+
            </button>
          </div>
        </div>

        {activeIsHeritage && activeTraditionBadge && (
          <div className="flex justify-center pt-0.5">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] uppercase tracking-[0.1em] font-medium ${
                isNight
                  ? 'bg-[#C89648]/20 text-[#F3D299] border border-[#C89648]/45'
                  : 'bg-[#8B5A20] text-[#FAF5E9]'
              }`}
            >
              <ScrollText className="w-3 h-3" />
              {activeTraditionBadge}
            </span>
          </div>
        )}

        <p className={`text-[11px] max-w-lg mx-auto ${muted}`}>
          {activeCommentary.description} · Scripture quotes in {version.shortName}
        </p>
      </div>

      {/* Verse Filter Strip */}
      {verseNumbers.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedVerseFilter(null)}
            className={`px-3 py-1.5 text-[11px] border whitespace-nowrap shrink-0 cursor-pointer touch-manipulation ${
              selectedVerseFilter === null
                ? isNight
                  ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                  : 'bg-[#1C1917] border-[#1C1917] text-[#FAF8F3]'
                : `${surface} hover:border-[#D4AF37]`
            }`}
          >
            All ({verseNumbers.length})
          </button>
          {verseNumbers.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() =>
                setSelectedVerseFilter((prev) => (prev === num ? null : num))
              }
              className={`px-2.5 py-1.5 text-[11px] tabular-nums border whitespace-nowrap shrink-0 cursor-pointer touch-manipulation ${
                selectedVerseFilter === num
                  ? isNight
                    ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                    : 'bg-[#1C1917] border-[#1C1917] text-[#FAF8F3]'
                  : `${surface} hover:border-[#D4AF37]`
              }`}
            >
              v.{num}
            </button>
          ))}
        </div>
      )}

      {/* Study Content */}
      {loadingCommentary || (loadingChapter && !chapterData) ? (
        <div className={`py-16 flex flex-col items-center justify-center gap-3 text-xs ${muted}`}>
          <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" />
          <span>
            Loading {activeCommentary.shortName} study notes for {bookMeta.name} {chapter}...
          </span>
        </div>
      ) : combinedBlocks.length === 0 ? (
        <div className={`p-8 border text-center space-y-4 ${surface}`}>
          <p className={`text-sm ${muted}`}>
            No {activeCommentary.shortName} notes were found for {bookMeta.name} {chapter}.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={openChapterEditionPicker}
              className="px-5 py-2 text-xs uppercase tracking-[0.08em] bg-[#D4AF37] text-[#0A0907] font-medium cursor-pointer"
            >
              Choose Another Study Bible
            </button>
            {onOpenAllCommentaries && (
              <button
                type="button"
                onClick={() =>
                  onOpenAllCommentaries(
                    chapterData?.verses?.[0] ? [chapterData.verses[0].verse] : [1]
                  )
                }
                className={`px-4 py-2 text-xs border cursor-pointer ${surface} hover:border-[#D4AF37]`}
              >
                Check All Commentaries
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenInBible()}
              className={`px-4 py-2 text-xs border cursor-pointer ${surface}`}
            >
              Read Chapter in Bible
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {combinedBlocks.map((block) => {
            const verseText = verseTextMap.get(block.verse);
            const hlKey = makeVerseKey(bookMeta.name, chapter, block.verse);
            const hlColor = store.highlights[hlKey]?.color;
            const hlMeta = getHighlightMeta(hlColor);
            const hlLabel = hlColor && highlightLabels?.[hlColor];
            const verseRelatedRaw = crossRefs?.get(block.verse) ?? [];
            const isRelExpanded = Boolean(expandedRelatedVerses[block.verse]);
            return (
              <article key={block.verse} className={`p-4 sm:p-6 border space-y-3.5 ${surface}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2">
                    <span className="font-display text-sm tracking-[0.08em] text-[#B08A24]">
                      {bookMeta.name} {chapter}:{block.verse}
                    </span>
                    {hlMeta && (
                      <span
                        title={hlLabel ? `${hlMeta.label}: ${hlLabel}` : `Highlighted ${hlMeta.label}`}
                        className="inline-flex items-center gap-1"
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${hlMeta.swatch}`} />
                        {hlLabel && (
                          <span className={`text-[10px] ${muted}`}>{hlLabel}</span>
                        )}
                      </span>
                    )}
                  </div>
                  <div className="inline-flex flex-wrap items-center gap-3">
                    {onCompareVerse && (
                      <button
                        type="button"
                        onClick={() => onCompareVerse(block.verse)}
                        className={`inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.06em] cursor-pointer ${muted} hover:text-[#B08A24]`}
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        Compare
                      </button>
                    )}
                    {onOpenAllCommentaries && (
                      <button
                        type="button"
                        onClick={() => onOpenAllCommentaries([block.verse])}
                        className={`inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.06em] cursor-pointer ${muted} hover:text-[#B08A24]`}
                      >
                        <BookText className="w-3.5 h-3.5" />
                        All
                      </button>
                    )}
                    {verseRelatedRaw.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedRelatedVerses((prev) => ({
                            ...prev,
                            [block.verse]: !prev[block.verse],
                          }))
                        }
                        className={`inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.06em] cursor-pointer ${
                          isRelExpanded ? 'text-[#B08A24] font-medium' : `${muted} hover:text-[#B08A24]`
                        }`}
                      >
                        <Compass className="w-3.5 h-3.5" />
                        Related ({verseRelatedRaw.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenInBible(block.verse)}
                      className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] text-[#B08A24] hover:underline cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Read in Bible
                    </button>
                  </div>
                </div>

                {/* Quoted Scripture verse directly above its commentary */}
                {verseText && (
                  <blockquote
                    className={`border-l-2 pl-3.5 py-2 pr-3 font-serif italic leading-relaxed ${
                      FONT_SIZE_CLASSES[fontSize]
                    } ${quoteSurface}`}
                  >
                    “{verseText}”
                    <span className={`ml-2 not-italic font-sans text-[11px] ${muted}`}>
                      ({version.shortName})
                    </span>
                  </blockquote>
                )}

                {/* User's own personal note if saved on this verse */}
                {block.personalNote && (
                  <div
                    className={`p-3 border space-y-1 ${
                      isNight
                        ? 'bg-[#201A10] border-[#D4AF37]/45'
                        : 'bg-[#FFF9E8] border-[#D4AF37]/60'
                    }`}
                  >
                    <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] font-semibold text-[#B08A24]">
                      <NotebookPen className="w-3 h-3" />
                      My Personal Note
                    </p>
                    <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-line">
                      {block.personalNote}
                    </p>
                  </div>
                )}

                {/* Study Bible commentary text (with per-verse commentary switcher) */}
                {(() => {
                  const override = verseCommentaryOverrides[block.verse];
                  const cardMeta = override
                    ? getStudyCommentary(override.commentaryId)
                    : activeCommentary;
                  const isOverridden = Boolean(override);
                  const cardIsHeritage = isChurchFatherCommentary(cardMeta);
                  const cardTraditionBadge = getCommentaryTraditionBadge(cardMeta);

                  return (
                    <div
                      className={`space-y-2 ${
                        cardIsHeritage
                          ? isNight
                            ? 'bg-[#1D160C] border border-[#C89648]/40 border-l-4 border-l-[#C89648] p-3.5'
                            : 'bg-[#FAF2E1] border border-[#9B6B2E]/40 border-l-4 border-l-[#8B5A20] p-3.5'
                          : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {cardIsHeritage && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] uppercase tracking-[0.09em] font-medium ${
                                isNight
                                  ? 'bg-[#C89648]/20 text-[#F3D299] border border-[#C89648]/45'
                                  : 'bg-[#8B5A20] text-[#FAF5E9]'
                              }`}
                            >
                              <ScrollText className="w-3 h-3" />
                              {cardTraditionBadge}
                            </span>
                          )}
                          <p
                            className={
                              cardIsHeritage
                                ? `font-display text-xs tracking-[0.06em] font-medium ${
                                    isNight ? 'text-[#F3D299]' : 'text-[#5C3A12]'
                                  }`
                                : `text-[10px] uppercase tracking-[0.12em] ${muted}`
                            }
                          >
                            {cardMeta.name}
                          </p>
                          {isOverridden && (
                            <span className="text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 border border-[#D4AF37]/50 text-[#B08A24]">
                              This verse
                            </span>
                          )}
                        </div>
                        <div className="inline-flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => openVerseEditionPicker(block.verse)}
                            className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.08em] font-medium text-[#B08A24] hover:underline cursor-pointer touch-manipulation"
                          >
                            Switch Commentary
                            <ChevronDown className="w-3 h-3" />
                          </button>
                          {isOverridden && (
                            <button
                              type="button"
                              onClick={() => handleSelectVerseCommentary(block.verse, commentaryId)}
                              className={`inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.08em] hover:text-[#D4AF37] cursor-pointer touch-manipulation ${muted}`}
                            >
                              <RotateCcw className="w-3 h-3" />
                              Reset
                            </button>
                          )}
                        </div>
                      </div>

                      {override ? (
                        override.loading ? (
                          <div className={`py-3 flex items-center gap-2 text-xs ${muted}`}>
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
                            <span>
                              Loading {cardMeta.shortName} note for {bookMeta.name} {chapter}:
                              {block.verse}...
                            </span>
                          </div>
                        ) : override.entries.length > 0 ? (
                          <div className="space-y-2.5">
                            {override.entries.map((entry, idx) => {
                              const rangeLabel =
                                entry.coveredVerses && entry.coveredVerses.length > 1
                                  ? `Verses ${entry.coveredVerses[0]}–${entry.coveredVerses[entry.coveredVerses.length - 1]}`
                                  : null;
                              return (
                                <div key={`${cardMeta.id}-${entry.verse}-${idx}`} className="space-y-1">
                                  {rangeLabel && (
                                    <p className="text-[10px] uppercase tracking-[0.1em] text-[#B08A24]">
                                      {rangeLabel}
                                    </p>
                                  )}
                                  <p className="text-sm sm:text-[15px] leading-[1.78] whitespace-pre-line">
                                    {entry.text}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className={`py-2.5 px-3 border text-xs space-y-1.5 ${quoteSurface}`}>
                            <p className={muted}>
                              {override.status === 'offline-miss'
                                ? `${cardMeta.shortName} isn't available offline for ${bookMeta.name} ${chapter}:${block.verse}.`
                                : `No ${cardMeta.shortName} note specifically for ${bookMeta.name} ${chapter}:${block.verse}.`}
                            </p>
                            <div className="flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                onClick={() => openVerseEditionPicker(block.verse)}
                                className="font-medium text-[#B08A24] hover:underline cursor-pointer"
                              >
                                Try another commentary
                              </button>
                              {onOpenAllCommentaries && (
                                <button
                                  type="button"
                                  onClick={() => onOpenAllCommentaries([block.verse])}
                                  className="font-medium text-[#B08A24] hover:underline cursor-pointer"
                                >
                                  Check all commentaries →
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      ) : (
                        block.studyTexts.map((txt, idx) => (
                          <p
                            key={idx}
                            className="text-sm sm:text-[15px] leading-[1.78] whitespace-pre-line"
                          >
                            {txt}
                          </p>
                        ))
                      )}
                    </div>
                  );
                })()}

                {/* Expandable Related Scriptures for deeper cross-study */}
                {isRelExpanded && verseRelatedRaw.length > 0 && (
                  <div className="pt-3 border-t border-[#D4AF37]/20 space-y-2">
                    <p className="text-[10px] uppercase tracking-[0.12em] text-[#B08A24]">
                      Connected Scriptures · Best Mix
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectDiverseRelatedRefs(verseRelatedRaw, 'balanced', 10).map((item) => (
                        <button
                          key={item.ref}
                          type="button"
                          onClick={() =>
                            (onNavigateVerse ?? ((_b, _c, v) => onOpenInBible(v)))(
                              item.book,
                              item.chapter,
                              item.verse
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border transition-colors cursor-pointer ${
                            isNight
                              ? 'bg-[#1A160E] border-[#332E26] hover:border-[#D4AF37] text-[#EED486]'
                              : 'bg-[#FAF8F3] border-[#D9D1C2] hover:border-[#D4AF37] text-[#7F5E10]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              item.strength === 'strong'
                                ? 'bg-[#D4AF37]'
                                : 'bg-[#A99F8D]/65'
                            }`}
                          />
                          <span>{item.ref}</span>
                          <span className={`text-[10px] ${muted}`}>{item.testament}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Prev / Next Chapter Navigation */}
      <nav
        aria-label="Study chapter navigation"
        className="mt-8 pt-6 border-t border-[#D4AF37]/25 flex items-center justify-between gap-3"
      >
        <button
          type="button"
          disabled={!canGoPrev}
          onClick={() => {
            setSelectedVerseFilter(null);
            onPrevChapter();
          }}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs border cursor-pointer disabled:opacity-30 touch-manipulation ${surface} hover:border-[#D4AF37]`}
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </button>

        <button
          type="button"
          onClick={() => onOpenInBible()}
          className="text-xs text-[#B08A24] hover:underline cursor-pointer"
        >
          Back to Bible Chapter
        </button>

        <button
          type="button"
          disabled={!canGoNext}
          onClick={() => {
            setSelectedVerseFilter(null);
            onNextChapter();
          }}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs border cursor-pointer disabled:opacity-30 touch-manipulation ${surface} hover:border-[#D4AF37]`}
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </nav>

      {/* Searchable Study Bible Edition Picker Modal (Chapter Default or Single-Verse Switch) */}
      {editionModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            pickerTargetVerse !== null
              ? `Switch commentary for ${bookMeta.name} ${chapter}:${pickerTargetVerse}`
              : 'Choose Study Bible edition'
          }
          className="fixed inset-0 z-50 bg-[#050504]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setEditionModalOpen(false);
              setPickerTargetVerse(null);
            }
          }}
        >
          <div className="w-full max-w-lg max-h-[85dvh] flex flex-col bg-[#FAF8F3] text-[#1C1917] border border-[#D4AF37]/50">
            <div className="bg-[#070705] text-[#FAF5E9] px-5 py-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-sm tracking-[0.12em] uppercase text-[#EED486] truncate">
                  {pickerTargetVerse !== null
                    ? `Commentary for ${bookMeta.name} ${chapter}:${pickerTargetVerse}`
                    : `Study Bible Editions (${STUDY_COMMENTARIES.length})`}
                </h2>
                <p className="text-[11px] text-[#A99F8D]">
                  {pickerTargetVerse !== null
                    ? 'Switches only this verse without changing the rest of the chapter'
                    : 'Applies to Study page, inline verse notes & side panel'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditionModalOpen(false);
                  setPickerTargetVerse(null);
                }}
                aria-label="Close Study Bible editions"
                className="text-[#CFC7B6] hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Live commentary search bar */}
            <div className="px-4 py-3 border-b border-[#E4DDD0] bg-[#FAF8F3]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6B6257] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={editionSearch}
                  onChange={(e) => setEditionSearch(e.target.value)}
                  placeholder="Search commentary by name, author, or topic..."
                  autoFocus
                  className="w-full pl-9 pr-8 py-2 text-xs bg-white text-[#1C1917] border border-[#D9D1C2] focus:outline-none focus:border-[#D4AF37]"
                />
                {editionSearch && (
                  <button
                    type="button"
                    onClick={() => setEditionSearch('')}
                    aria-label="Clear commentary search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B6257] hover:text-[#1C1917] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <p className="text-[10px] uppercase tracking-[0.1em] text-[#6B6257]">
                  Showing {filteredEditions.length} of {STUDY_COMMENTARIES.length} commentaries
                </p>
                {cSnap.queueingAll || cSnap.activeCommentaryIds.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => stopAllCommentaryDownloads()}
                    className="text-[10px] uppercase tracking-[0.08em] font-medium text-[#7F5E10] hover:underline cursor-pointer"
                  >
                    Pause All ({cSnap.activeCommentaryIds.length})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startDownloadAllCommentaries()}
                    className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.08em] font-medium text-[#7F5E10] hover:underline cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Save All Offline
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {filteredEditions.length === 0 ? (
                <div className="px-5 py-10 text-center space-y-2">
                  <p className="text-xs text-[#6B6257]">
                    No commentary matched “{editionSearch.trim()}”.
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditionSearch('')}
                    className="text-xs font-medium text-[#7F5E10] hover:underline cursor-pointer"
                  >
                    Show all {STUDY_COMMENTARIES.length} commentaries
                  </button>
                </div>
              ) : (
                <>
                  {(() => {
                    const renderEditionRow = (c: (typeof STUDY_COMMENTARIES)[number]) => {
                      const targetActiveId =
                        pickerTargetVerse !== null
                          ? verseCommentaryOverrides[pickerTargetVerse]?.commentaryId ??
                            activeCommentary.id
                          : activeCommentary.id;
                      const active = c.id === targetActiveId;
                      const applicable = isCommentaryApplicableToBook(c, bookMeta.num);
                      const isHeritage = isChurchFatherCommentary(c);
                      const badge = getCommentaryTraditionBadge(c);
                      const offlineKey = getCanonicalOfflineKey(c.id);
                      const isSaved = isCommentaryFullySaved(cSnap, c.id);
                      const isDownloading = cSnap.activeCommentaryIds.includes(offlineKey);
                      const savedCount = getCommentarySavedCount(cSnap, c.id);
                      const prog = cSnap.progressByCommentary[offlineKey];
                      const activePct =
                        isDownloading && prog && prog.total > 0
                          ? Math.min(100, Math.round((prog.completed / prog.total) * 100))
                          : 0;
                      return (
                        <div
                          key={c.id}
                          className={`px-4 py-3 flex items-center justify-between gap-2.5 transition-colors ${
                            isHeritage
                              ? active
                                ? 'bg-[#F4E6C8] border-l-4 border-l-[#8B5A20]'
                                : 'bg-[#FAF2E1] hover:bg-[#F5E9CE] border-l-4 border-l-[#8B5A20]'
                              : active
                                ? 'bg-[#F3EFE6]'
                                : 'bg-white hover:bg-[#FAF8F3]'
                          } ${!applicable ? 'opacity-65' : ''}`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (pickerTargetVerse !== null) {
                                handleSelectVerseCommentary(pickerTargetVerse, c.id);
                              } else {
                                onCommentaryChange(c.id);
                              }
                              setEditionModalOpen(false);
                              setPickerTargetVerse(null);
                            }}
                            className="flex-1 min-w-0 text-left cursor-pointer touch-manipulation"
                          >
                            {isHeritage && badge && (
                              <div className="mb-1 flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] uppercase tracking-[0.08em] font-medium bg-[#8B5A20] text-[#FAF5E9]">
                                  <ScrollText className="w-2.5 h-2.5" />
                                  {badge}
                                </span>
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p
                                className={
                                  isHeritage
                                    ? 'font-display text-sm font-medium text-[#472C0D]'
                                    : 'text-sm font-medium text-[#1C1917]'
                                }
                              >
                                {c.name}
                              </p>
                              <span
                                className={`text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 border ${
                                  isHeritage
                                    ? 'border-[#9B6B2E]/40 text-[#704919]'
                                    : 'border-[#DFD7C8] text-[#6B6257]'
                                }`}
                              >
                                {getCommentaryScopeLabel(c.scope)}
                              </span>
                              {!applicable && (
                                <span className="text-[10px] text-[#9A4A2E]">
                                  Not in {bookMeta.name}
                                </span>
                              )}
                              {active && <Check className="w-3.5 h-3.5 text-[#7F5E10] shrink-0" />}
                            </div>
                            <p
                              className={`mt-0.5 text-xs ${
                                isHeritage ? 'text-[#5C462A]' : 'text-[#6B6257]'
                              }`}
                            >
                              {c.description}
                            </p>
                          </button>

                          {isSaved ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 text-[10px] uppercase tracking-[0.06em] font-medium bg-[#2E6B47]/15 text-[#2E6B47] shrink-0">
                              <Check className="w-3 h-3" />
                              Saved
                            </span>
                          ) : isDownloading ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                stopCommentaryDownload(offlineKey);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium border border-[#D4AF37] bg-[#D4AF37]/15 text-[#7F5E10] tabular-nums shrink-0 cursor-pointer"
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
                                void startCommentaryDownload(offlineKey);
                              }}
                              aria-label={`Download ${c.name} offline`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors shrink-0 cursor-pointer touch-manipulation"
                            >
                              <Download className="w-3 h-3" />
                              <span>{savedCount > 0 ? 'Resume' : 'Save'}</span>
                            </button>
                          )}
                        </div>
                      );
                    };

                    return (
                      <>
                        {heritageEditions.length > 0 && (
                          <section aria-label="Early Church Fathers and Historic Doctors">
                            <div className="px-4 py-2.5 bg-[#EFE0C2] border-y border-[#9B6B2E]/40 flex items-center gap-2">
                              <ScrollText className="w-4 h-4 text-[#8B5A20] shrink-0" />
                              <div className="min-w-0">
                                <h3 className="font-display text-xs uppercase tracking-[0.12em] font-semibold text-[#5C3A12]">
                                  Early Church Fathers &amp; Historic Doctors ({heritageEditions.length})
                                </h3>
                                <p className="text-[11px] text-[#704919]">
                                  Timeless voices from the first centuries of the Church
                                </p>
                              </div>
                            </div>
                            <div className="divide-y divide-[#9B6B2E]/25">
                              {heritageEditions.map(renderEditionRow)}
                            </div>
                          </section>
                        )}

                        {standardEditions.length > 0 && (
                          <section aria-label="Study Bible and Classic Commentaries">
                            {heritageEditions.length > 0 && (
                              <div className="px-4 py-2 bg-[#F3EFE6] border-y border-[#DFD7C8]">
                                <h3 className="text-[10px] uppercase tracking-[0.12em] font-semibold text-[#6B6257]">
                                  Study Bible &amp; Classic Commentaries ({standardEditions.length})
                                </h3>
                              </div>
                            )}
                            <div className="divide-y divide-[#E4DDD0]">
                              {standardEditions.map(renderEditionRow)}
                            </div>
                          </section>
                        )}
                      </>
                    );
                  })()}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
