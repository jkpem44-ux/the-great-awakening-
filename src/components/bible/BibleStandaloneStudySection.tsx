import { useEffect, useMemo, useState } from 'react';
import { acquireBodyScrollLock } from '../../utils/bodyScrollLock';
import {
  BookOpen,
  BookText,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Loader2,
  NotebookPen,
  X,
} from 'lucide-react';
import {
  STUDY_COMMENTARIES,
  getStudyCommentary,
  type BibleVersionConfig,
} from '../../data/bibleVersions';
import type { KjvBookMeta } from '../../data/kjvBooks';
import {
  selectDiverseRelatedRefs,
  type BibleChapterData,
  type CrossReferenceItem,
  type StudyNoteEntry,
} from '../../utils/bibleService';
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
}: BibleStandaloneStudySectionProps) {
  const [editionModalOpen, setEditionModalOpen] = useState(false);
  const [selectedVerseFilter, setSelectedVerseFilter] = useState<number | null>(null);
  const [expandedRelatedVerses, setExpandedRelatedVerses] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (!editionModalOpen) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditionModalOpen(false);
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      setEditionModalOpen(false);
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
            onClick={() => setEditionModalOpen(true)}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs border transition-colors cursor-pointer touch-manipulation ${
              isNight
                ? 'bg-[#19150E] border-[#D4AF37]/55 text-[#EED486] hover:border-[#D4AF37]'
                : 'bg-white border-[#D4AF37]/65 text-[#1C1917] hover:border-[#7F5E10]'
            }`}
          >
            <BookText className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="font-medium">{activeCommentary.name}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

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
              onClick={() => setEditionModalOpen(true)}
              className="px-5 py-2 text-xs uppercase tracking-[0.08em] bg-[#D4AF37] text-[#0A0907] font-medium cursor-pointer"
            >
              Choose Another Study Bible
            </button>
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
                  <div className="inline-flex items-center gap-3">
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

                {/* Study Bible commentary text */}
                {block.studyTexts.map((txt, idx) => (
                  <div key={idx} className="space-y-1">
                    {idx === 0 && (
                      <p className={`text-[10px] uppercase tracking-[0.12em] ${muted}`}>
                        {activeCommentary.name}
                      </p>
                    )}
                    <p className="text-sm sm:text-[15px] leading-[1.78] whitespace-pre-line">
                      {txt}
                    </p>
                  </div>
                ))}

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

      {/* Study Bible Edition Picker Modal (mirrors Bible Translations modal!) */}
      {editionModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose Study Bible edition"
          className="fixed inset-0 z-50 bg-[#050504]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditionModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg max-h-[85dvh] flex flex-col bg-[#FAF8F3] text-[#1C1917] border border-[#D4AF37]/50">
            <div className="bg-[#070705] text-[#FAF5E9] px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm tracking-[0.12em] uppercase text-[#EED486]">
                  Study Bible Editions ({STUDY_COMMENTARIES.length})
                </h2>
                <p className="text-[11px] text-[#A99F8D]">
                  Applies to Study page, inline verse notes &amp; side panel
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditionModalOpen(false)}
                aria-label="Close Study Bible editions"
                className="text-[#CFC7B6] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#E4DDD0]">
              {STUDY_COMMENTARIES.map((c) => {
                const active = c.id === activeCommentary.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onCommentaryChange(c.id);
                      setEditionModalOpen(false);
                    }}
                    className={`w-full text-left px-5 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer touch-manipulation ${
                      active ? 'bg-[#F3EFE6]' : 'bg-white hover:bg-[#FAF8F3]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1C1917]">{c.name}</p>
                      <p className="mt-0.5 text-xs text-[#6B6257]">{c.description}</p>
                    </div>
                    {active && <Check className="w-4 h-4 text-[#7F5E10] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
