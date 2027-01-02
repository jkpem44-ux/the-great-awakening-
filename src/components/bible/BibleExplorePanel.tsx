import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  BookText,
  Highlighter,
  Info,
  Loader2,
  NotebookPen,
  ScrollText,
  Search,
  X,
} from 'lucide-react';
import {
  STUDY_COMMENTARIES,
  getCommentaryScopeLabel,
  getCommentaryTraditionBadge,
  getStudyCommentary,
  isChurchFatherCommentary,
  type BibleVersionConfig,
} from '../../data/bibleVersions';
import type { KjvBookMeta } from '../../data/kjvBooks';
import {
  fetchChapterCommentary,
  fetchVerseSnippet,
  RELATED_FILTER_OPTIONS,
  selectDiverseRelatedRefs,
  studyEntryCoversVerse,
  type CrossReferenceItem,
  type RelatedFilterMode,
  type StudyNoteEntry,
} from '../../utils/bibleService';
import type { BibleStudyStore } from '../../utils/bibleStudyStorage';
import { getHighlightMeta } from './BibleConstants';

export type ExplorePanelTab = 'explore' | 'study' | 'notes';

interface BibleExplorePanelProps {
  bookMeta: KjvBookMeta;
  chapter: number;
  version: BibleVersionConfig;
  selectedVerses: number[];
  crossRefs: Map<number, CrossReferenceItem[]>;
  loadingCrossRefs: boolean;
  store: BibleStudyStore;
  activeTab: ExplorePanelTab;
  commentaryId: string;
  isNight: boolean;
  onTabChange: (tab: ExplorePanelTab) => void;
  onCommentaryChange: (commentaryId: string) => void;
  onQuickSearch: (query: string) => void;
  onNavigate: (book: string, chapter: number, verse?: number) => void;
  onOpenSection: (section: 'books' | 'highlights' | 'notes') => void;
  onOpenAllCommentaries?: () => void;
  onClose: () => void;
}

export function BibleExplorePanel({
  bookMeta,
  chapter,
  version,
  selectedVerses,
  crossRefs,
  loadingCrossRefs,
  store,
  activeTab,
  commentaryId,
  isNight,
  onTabChange,
  onCommentaryChange,
  onQuickSearch,
  onNavigate,
  onOpenSection,
  onOpenAllCommentaries,
  onClose,
}: BibleExplorePanelProps) {
  const [searchInput, setSearchInput] = useState('');
  const [commentarySearch, setCommentarySearch] = useState('');
  const [snippets, setSnippets] = useState<Record<string, string>>({});
  const [studyNotes, setStudyNotes] = useState<StudyNoteEntry[]>([]);
  const [loadingStudy, setLoadingStudy] = useState(false);
  const [loadedStudyKey, setLoadedStudyKey] = useState('');
  const [relatedMode, setRelatedMode] = useState<RelatedFilterMode>('balanced');
  const [showAllRelated, setShowAllRelated] = useState(false);

  const activeCommentary = getStudyCommentary(commentaryId);
  const studyKey = `${activeCommentary.id}|${bookMeta.name}|${chapter}`;

  // Lazy-fetch Study Bible commentary whenever Study tab is active
  useEffect(() => {
    if (activeTab !== 'study') return;
    if (loadedStudyKey === studyKey) return;

    let cancelled = false;
    setLoadingStudy(true);
    void fetchChapterCommentary(activeCommentary.id, bookMeta.name, chapter)
      .then((entries) => {
        if (cancelled) return;
        setStudyNotes(entries);
        setLoadedStudyKey(studyKey);
      })
      .finally(() => {
        if (!cancelled) setLoadingStudy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab, activeCommentary.id, bookMeta.name, chapter, studyKey, loadedStudyKey]);

  // Gather related passages: focus on selected verse(s), otherwise pick the highest-precision chapter verses
  const focusedVerseNums =
    selectedVerses.length > 0
      ? selectedVerses.slice(0, 4)
      : Array.from(crossRefs.entries())
          .sort((a, b) => {
            const maxA = a[1][0]?.score ?? 0;
            const maxB = b[1][0]?.score ?? 0;
            return maxB + b[1].length * 14 - (maxA + a[1].length * 14);
          })
          .slice(0, 4)
          .map(([v]) => v)
          .sort((a, b) => a - b);

  // Merge unique related refs across focused verses while remembering the strongest source link
  const mergedRelatedMap = new Map<string, { sourceVerse: number; item: CrossReferenceItem }>();
  for (const v of focusedVerseNums) {
    for (const item of crossRefs.get(v) ?? []) {
      const k = `${item.book}|${item.chapter}|${item.verse}`;
      const existing = mergedRelatedMap.get(k);
      if (!existing || item.score > existing.item.score) {
        mergedRelatedMap.set(k, { sourceVerse: v, item });
      }
    }
  }
  const allMergedItems = Array.from(mergedRelatedMap.values()).map((entry) => entry.item);
  const filteredRelatedItems = selectDiverseRelatedRefs(allMergedItems, relatedMode);
  const distinctBooksCount = new Set(filteredRelatedItems.map((i) => i.book)).size;
  const visibleRelatedItems = showAllRelated
    ? filteredRelatedItems
    : filteredRelatedItems.slice(0, 12);

  const displayRefs = visibleRelatedItems.map((item) => {
    const k = `${item.book}|${item.chapter}|${item.verse}`;
    return {
      sourceVerse: mergedRelatedMap.get(k)?.sourceVerse ?? focusedVerseNums[0] ?? 1,
      item,
    };
  });

  // Reset expansion when changing chapter, verse selection, or filter
  useEffect(() => {
    setShowAllRelated(false);
  }, [bookMeta.name, chapter, selectedVerses.join(','), relatedMode]);

  // Lazy-fetch short preview texts for ALL currently visible related passages
  useEffect(() => {
    let active = true;
    for (const { item } of displayRefs) {
      const k = `${version.id}|${item.ref}`;
      if (snippets[k] !== undefined) continue;
      void fetchVerseSnippet(version.id, item.book, item.chapter, item.verse, item.endVerse).then(
        (text) => {
          if (!active) return;
          setSnippets((prev) => (prev[k] !== undefined ? prev : { ...prev, [k]: text }));
        }
      );
    }
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookMeta.name, chapter, version.id, selectedVerses.join(','), crossRefs.size, relatedMode, showAllRelated]);

  const chapterNotes = Object.values(store.notes)
    .filter((n) => n.book === bookMeta.name && n.chapter === chapter)
    .sort((a, b) => a.verse - b.verse);

  const chapterHighlights = Object.values(store.highlights)
    .filter((h) => h.book === bookMeta.name && h.chapter === chapter)
    .sort((a, b) => a.verse - b.verse);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    onQuickSearch(searchInput.trim());
    setSearchInput('');
  };

  // Show selected verses' study notes first when verses are tapped
  const orderedStudyNotes =
    selectedVerses.length > 0
      ? [
          ...studyNotes.filter((n) =>
            selectedVerses.some((v) => studyEntryCoversVerse(n, v))
          ),
          ...studyNotes.filter(
            (n) => !selectedVerses.some((v) => studyEntryCoversVerse(n, v))
          ),
        ]
      : studyNotes;

  const activeIsHeritage = isChurchFatherCommentary(activeCommentary);
  const activeTraditionBadge = getCommentaryTraditionBadge(activeCommentary);

  const heritageCommentaries = STUDY_COMMENTARIES.filter(isChurchFatherCommentary);
  const standardCommentaries = STUDY_COMMENTARIES.filter((c) => !isChurchFatherCommentary(c));

  const filteredCommentaries = STUDY_COMMENTARIES.filter((c) => {
    const q = commentarySearch.trim().toLowerCase();
    if (!q) return true;
    const tradition = `${c.traditionLabel ?? ''} ${c.era ?? ''}`.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.shortName.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q) ||
      getCommentaryScopeLabel(c.scope).toLowerCase().includes(q) ||
      tradition.includes(q)
    );
  });

  const panelBg = isNight ? 'bg-[#12100C] border-[#2E2921] text-[#F1EAE0]' : 'bg-white border-[#DFD7C8] text-[#1C1917]';
  const cardBg = isNight ? 'bg-[#18150F] border-[#2E2921]' : 'bg-[#FAF8F3] border-[#E4DDD0]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';

  return (
    <aside className={`h-full flex flex-col border-l ${panelBg}`}>
      {/* Header tabs (Explore | Study | Notes) */}
      <div className={`px-4 pt-3 border-b ${isNight ? 'border-[#2E2921]' : 'border-[#E4DDD0]'} flex items-center justify-between gap-2`}>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => onTabChange('explore')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              activeTab === 'explore'
                ? 'border-[#D4AF37] text-[#D4AF37]'
                : `border-transparent ${muted} hover:opacity-100`
            }`}
          >
            Explore
          </button>
          <button
            type="button"
            onClick={() => onTabChange('study')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              activeTab === 'study'
                ? 'border-[#D4AF37] text-[#D4AF37]'
                : `border-transparent ${muted} hover:opacity-100`
            }`}
          >
            Study
          </button>
          <button
            type="button"
            onClick={() => onTabChange('notes')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              activeTab === 'notes'
                ? 'border-[#D4AF37] text-[#D4AF37]'
                : `border-transparent ${muted} hover:opacity-100`
            }`}
          >
            Notes
            {(chapterNotes.length > 0 || chapterHighlights.length > 0) && (
              <span className="ml-1 text-[11px] opacity-75 tabular-nums">
                ({chapterNotes.length + chapterHighlights.length})
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close study panel"
          className={`p-1.5 mb-2 rounded-sm ${muted} hover:text-[#D4AF37] cursor-pointer`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {activeTab === 'explore' && (
          <>
            <form onSubmit={handleSubmit} className="relative">
              <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${muted}`} />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Find verses containing..."
                aria-label="Search the entire Bible"
                className={`w-full pl-8 pr-3 py-2 text-base sm:text-xs border rounded-sm focus:outline-none focus:border-[#D4AF37] ${cardBg}`}
              />
            </form>

            {/* Quick Study Bible shortcut */}
            <button
              type="button"
              onClick={() => onTabChange('study')}
              className={`w-full text-left p-3 border ${cardBg} hover:border-[#D4AF37] transition-colors flex items-center justify-between gap-2 cursor-pointer`}
            >
              <span className="inline-flex items-center gap-2 text-xs font-medium">
                <BookText className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span>Open Study Bible Notes</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            </button>

            {/* About this Book & Version */}
            <div className="space-y-2">
              <p className={`text-[10px] uppercase tracking-[0.14em] ${muted}`}>About This Reading</p>
              <button
                type="button"
                onClick={() => onOpenSection('books')}
                className={`w-full text-left p-3 border ${cardBg} hover:border-[#D4AF37] transition-colors flex items-center justify-between gap-2 cursor-pointer`}
              >
                <span className="inline-flex items-center gap-2 text-xs">
                  <Info className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>
                    {bookMeta.name} · {bookMeta.testament === 'OT' ? 'Old' : 'New'} Testament
                  </span>
                </span>
                <span className={`text-[11px] tabular-nums ${muted}`}>{bookMeta.chapters} ch</span>
              </button>
              <div className={`px-3 py-2 border ${cardBg} text-[11px] ${muted}`}>
                <strong className={isNight ? 'text-[#EED486]' : 'text-[#7F5E10]'}>
                  {version.shortName}:
                </strong>{' '}
                {version.name}
              </div>
            </div>

            {/* Related Passages / Cross-References */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className={`text-[10px] uppercase tracking-[0.14em] ${muted}`}>
                  {selectedVerses.length > 0
                    ? `Related to ${bookMeta.name} ${chapter}:${selectedVerses.slice(0, 3).join(', ')}`
                    : 'Related Passages'}
                </p>
                {filteredRelatedItems.length > 0 && (
                  <span className={`text-[10px] tabular-nums ${muted}`}>
                    {filteredRelatedItems.length} · {distinctBooksCount}{' '}
                    {distinctBooksCount === 1 ? 'book' : 'books'}
                  </span>
                )}
              </div>

              {allMergedItems.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {RELATED_FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRelatedMode(opt.id)}
                      className={`px-2 py-1 text-[10px] border transition-colors cursor-pointer touch-manipulation ${
                        relatedMode === opt.id
                          ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                          : `${cardBg} hover:border-[#D4AF37]`
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              {loadingCrossRefs ? (
                <div className={`py-6 flex items-center justify-center gap-2 text-xs ${muted}`}>
                  <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                  <span>Finding connected verses...</span>
                </div>
              ) : displayRefs.length === 0 ? (
                <p className={`text-xs leading-relaxed ${muted}`}>
                  {allMergedItems.length > 0
                    ? 'No connected verses in this filter yet. Switch back to Best Mix to view all.'
                    : 'Tap any verse while reading to see connected scriptures for deeper study.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {displayRefs.map(({ sourceVerse, item }) => {
                    const snippet = snippets[`${version.id}|${item.ref}`];
                    return (
                      <button
                        key={`${sourceVerse}-${item.ref}`}
                        type="button"
                        onClick={() => onNavigate(item.book, item.chapter, item.verse)}
                        className={`w-full text-left p-3 border ${cardBg} hover:border-[#D4AF37] transition-colors space-y-1 cursor-pointer`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#D4AF37]">
                            <span
                              title={item.strength === 'strong' ? 'Strong direct connection' : 'Connected passage'}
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
                            {item.testament} · v.{sourceVerse}
                          </span>
                        </div>
                        <p className={`text-[10px] ${muted}`}>
                          {item.strength === 'strong' ? 'Strong match' : item.strength === 'moderate' ? 'Connected' : 'Broader link'} · {item.section}
                        </p>
                        {snippet && (
                          <p className={`text-[11px] leading-relaxed line-clamp-3 font-serif italic ${muted}`}>
                            {snippet}
                          </p>
                        )}
                      </button>
                    );
                  })}

                  {filteredRelatedItems.length > visibleRelatedItems.length && (
                    <button
                      type="button"
                      onClick={() => setShowAllRelated(true)}
                      className={`w-full py-2 text-[11px] font-medium border border-[#D4AF37]/45 text-[#B08A24] hover:bg-[#D4AF37]/10 transition-colors cursor-pointer`}
                    >
                      Show all {filteredRelatedItems.length} related scriptures
                    </button>
                  )}
                  {showAllRelated && filteredRelatedItems.length > 12 && (
                    <button
                      type="button"
                      onClick={() => setShowAllRelated(false)}
                      className={`w-full py-1.5 text-[11px] border ${cardBg} ${muted} hover:text-[#D4AF37] cursor-pointer`}
                    >
                      Show fewer
                    </button>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'study' && (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="study-commentary-select"
                  className={`block text-[10px] uppercase tracking-[0.14em] ${muted}`}
                >
                  Study Bible Edition
                </label>
                {onOpenAllCommentaries && (
                  <button
                    type="button"
                    onClick={onOpenAllCommentaries}
                    className="text-[10px] font-medium uppercase tracking-[0.08em] text-[#B08A24] hover:underline cursor-pointer"
                  >
                    All Commentaries
                  </button>
                )}
              </div>
              <div className="relative">
                <Search className={`w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 ${muted}`} />
                <input
                  type="text"
                  value={commentarySearch}
                  onChange={(e) => setCommentarySearch(e.target.value)}
                  placeholder="Find commentary..."
                  className={`w-full pl-7 pr-6 py-1.5 text-xs border rounded-sm focus:outline-none focus:border-[#D4AF37] ${cardBg}`}
                />
                {commentarySearch && (
                  <button
                    type="button"
                    onClick={() => setCommentarySearch('')}
                    aria-label="Clear commentary search"
                    className={`absolute right-2 top-1/2 -translate-y-1/2 ${muted} hover:text-[#D4AF37] cursor-pointer`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              {commentarySearch.trim() ? (
                <div className={`max-h-40 overflow-y-auto border divide-y divide-[#D4AF37]/15 ${cardBg}`}>
                  {filteredCommentaries.length === 0 ? (
                    <p className={`px-3 py-2 text-[11px] ${muted}`}>No matching commentary.</p>
                  ) : (
                    filteredCommentaries.map((c) => {
                      const isHeritage = isChurchFatherCommentary(c);
                      const badge = getCommentaryTraditionBadge(c);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            onCommentaryChange(c.id);
                            setCommentarySearch('');
                          }}
                          className={`w-full text-left px-3 py-2 text-xs hover:bg-[#D4AF37]/15 cursor-pointer ${
                            isHeritage
                              ? isNight
                                ? 'bg-[#1D160C] border-l-2 border-l-[#C89648]'
                                : 'bg-[#FAF2E1] border-l-2 border-l-[#8B5A20]'
                              : ''
                          } ${c.id === activeCommentary.id ? 'text-[#B08A24] font-medium' : ''}`}
                        >
                          {isHeritage && badge && (
                            <span
                              className={`mb-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.08em] font-medium ${
                                isNight
                                  ? 'bg-[#C89648]/20 text-[#F3D299]'
                                  : 'bg-[#8B5A20] text-[#FAF5E9]'
                              }`}
                            >
                              <ScrollText className="w-2.5 h-2.5" />
                              {badge}
                            </span>
                          )}
                          <span className={isHeritage && badge ? 'block' : undefined}>
                            {c.name}
                            {c.scope && c.scope !== 'ALL' && (
                              <span className={`ml-1.5 text-[10px] ${muted}`}>
                                ({getCommentaryScopeLabel(c.scope)})
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              ) : (
                <select
                  id="study-commentary-select"
                  value={activeCommentary.id}
                  onChange={(e) => onCommentaryChange(e.target.value)}
                  className={`w-full px-3 py-2 text-xs border rounded-sm focus:outline-none focus:border-[#D4AF37] cursor-pointer ${
                    activeIsHeritage
                      ? isNight
                        ? 'bg-[#1D160C] border-[#C89648]/55 text-[#F3D299]'
                        : 'bg-[#FAF2E1] border-[#8B5A20]/55 text-[#472C0D]'
                      : cardBg
                  }`}
                >
                  <optgroup label="Early Church Fathers & Historic Doctors">
                    {heritageCommentaries.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.scope && c.scope !== 'ALL'
                          ? `${c.name} (${getCommentaryScopeLabel(c.scope)})`
                          : c.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Study Commentaries">
                    {standardCommentaries.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.scope && c.scope !== 'ALL'
                          ? `${c.name} (${getCommentaryScopeLabel(c.scope)})`
                          : c.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              )}
              {activeIsHeritage && activeTraditionBadge && (
                <div className="pt-0.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] uppercase tracking-[0.09em] font-medium ${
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
              <p className={`text-[11px] leading-relaxed ${muted}`}>
                {activeCommentary.description}
              </p>
            </div>

            <div className="space-y-2.5">
              <p className={`text-[10px] uppercase tracking-[0.14em] ${muted}`}>
                {bookMeta.name} {chapter} · {activeCommentary.shortName} Notes
              </p>

              {loadingStudy ? (
                <div className={`py-10 flex items-center justify-center gap-2 text-xs ${muted}`}>
                  <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                  <span>Loading study notes...</span>
                </div>
              ) : orderedStudyNotes.length === 0 ? (
                <div className={`p-4 border text-xs leading-relaxed space-y-2.5 ${cardBg} ${muted}`}>
                  <p>
                    No {activeCommentary.shortName} notes found for this chapter. Try choosing
                    another Study Bible edition above.
                  </p>
                  {onOpenAllCommentaries && (
                    <button
                      type="button"
                      onClick={onOpenAllCommentaries}
                      className="text-xs font-medium text-[#B08A24] hover:underline cursor-pointer"
                    >
                      Check all commentaries for this verse →
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {orderedStudyNotes.map((entry) => {
                    const isFocused = selectedVerses.some((v) => studyEntryCoversVerse(entry, v));
                    return (
                      <div
                        key={`${activeCommentary.id}-${entry.verse}`}
                        className={`p-3.5 border space-y-1.5 transition-colors ${
                          activeIsHeritage
                            ? isNight
                              ? 'bg-[#1D160C] border-[#C89648]/45 border-l-4 border-l-[#C89648]'
                              : 'bg-[#FAF2E1] border-[#9B6B2E]/45 border-l-4 border-l-[#8B5A20]'
                            : isFocused
                              ? isNight
                                ? 'bg-[#211C13] border-[#D4AF37]'
                                : 'bg-[#FFF9E8] border-[#D4AF37]'
                              : cardBg
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onNavigate(bookMeta.name, chapter, entry.verse)}
                          className={`inline-flex items-center gap-1.5 text-[11px] font-medium hover:underline cursor-pointer ${
                            activeIsHeritage
                              ? isNight
                                ? 'text-[#F3D299]'
                                : 'text-[#8B5A20]'
                              : 'text-[#D4AF37]'
                          }`}
                        >
                          {activeIsHeritage ? (
                            <ScrollText className="w-3 h-3 shrink-0" />
                          ) : (
                            <BookText className="w-3 h-3 shrink-0" />
                          )}
                          {bookMeta.name} {chapter}:{entry.verse}
                          {isFocused && (
                            <span className={`ml-1 text-[10px] uppercase tracking-[0.08em] ${muted}`}>
                              Selected
                            </span>
                          )}
                        </button>
                        <p className="text-xs leading-relaxed whitespace-pre-line">
                          {entry.text}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'notes' && (
          <>
            <div className="space-y-2">
              <p className={`text-[10px] uppercase tracking-[0.14em] ${muted}`}>
                This Chapter · {bookMeta.name} {chapter}
              </p>
              {chapterNotes.length === 0 && chapterHighlights.length === 0 ? (
                <div className={`p-4 border text-xs leading-relaxed ${cardBg} ${muted}`}>
                  No notes or highlights in this chapter yet. Tap any verse to save one.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {chapterNotes.map((n) => (
                    <button
                      key={n.key}
                      type="button"
                      onClick={() => onNavigate(n.book, n.chapter, n.verse)}
                      className={`w-full text-left p-3 border ${cardBg} hover:border-[#D4AF37] space-y-1 cursor-pointer`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#D4AF37]">
                        <NotebookPen className="w-3 h-3" />
                        {n.ref}
                      </span>
                      <p className="text-xs leading-relaxed line-clamp-3">{n.note}</p>
                    </button>
                  ))}
                  {chapterHighlights.map((h) => {
                    const meta = getHighlightMeta(h.color);
                    return (
                      <button
                        key={h.key}
                        type="button"
                        onClick={() => onNavigate(h.book, h.chapter, h.verse)}
                        className={`w-full text-left p-3 border ${cardBg} hover:border-[#D4AF37] space-y-1 cursor-pointer`}
                      >
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#D4AF37]">
                          {meta && <span className={`w-2 h-2 rounded-full ${meta.swatch}`} />}
                          {h.ref}
                        </span>
                        <p className={`text-[11px] font-serif italic line-clamp-2 ${muted}`}>
                          “{h.textPreview}”
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={() => onOpenSection('notes')}
                className={`w-full px-3 py-2.5 border ${cardBg} hover:border-[#D4AF37] text-xs flex items-center justify-between cursor-pointer`}
              >
                <span className="inline-flex items-center gap-2">
                  <NotebookPen className="w-3.5 h-3.5 text-[#D4AF37]" />
                  All Saved Notes
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37]" />
              </button>
              <button
                type="button"
                onClick={() => onOpenSection('highlights')}
                className={`w-full px-3 py-2.5 border ${cardBg} hover:border-[#D4AF37] text-xs flex items-center justify-between cursor-pointer`}
              >
                <span className="inline-flex items-center gap-2">
                  <Highlighter className="w-3.5 h-3.5 text-[#D4AF37]" />
                  All Saved Highlights
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37]" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Subtle footer shortcut */}
      <div className={`px-4 py-2.5 border-t ${isNight ? 'border-[#2E2921]' : 'border-[#E4DDD0]'}`}>
        <button
          type="button"
          onClick={() => onOpenSection('books')}
          className={`inline-flex items-center gap-1.5 text-[11px] ${muted} hover:text-[#D4AF37] cursor-pointer`}
        >
          <BookOpen className="w-3 h-3" />
          Browse all 66 books
        </button>
      </div>
    </aside>
  );
}
