import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Download,
  Highlighter,
  Loader2,
  NotebookPen,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BIBLE_TOPICS } from '../../data/bibleTopics';
import { getBookMeta, KJV_BOOKS, parseScriptureReference } from '../../data/kjvBooks';
import {
  extractHighlightTerms,
  getBookSection,
  loadMoreBibleSearchHits,
  searchWholeBible,
  type BibleBookSection,
  type BibleSearchHit,
  type BibleSearchResult,
} from '../../utils/bibleService';
import {
  loadBibleLocalUiPrefs,
  recordRecentBibleSearch,
  type BibleStudyStore,
  type HighlightColor,
} from '../../utils/bibleStudyStorage';
import { DEFAULT_BIBLE_VERSION_ID, DEFAULT_STUDY_COMMENTARY_ID } from '../../data/bibleVersions';
import { getHighlightMeta, HIGHLIGHT_OPTIONS } from './BibleConstants';
import { BibleOfflineLibraryCard } from './BibleOfflineLibraryCard';

// ---------------- BOOKS & CHAPTERS SECTION ----------------
interface BooksSectionProps {
  currentBook: string;
  currentChapter: number;
  versionId?: string;
  commentaryId?: string;
  isNight: boolean;
  selectedBookName?: string | null;
  onSelectBookName?: (bookName: string | null) => void;
  onSelectLocation: (book: string, chapter: number, verse?: number) => void;
}

export function BibleBooksSection({
  currentBook,
  currentChapter,
  versionId = DEFAULT_BIBLE_VERSION_ID,
  commentaryId = DEFAULT_STUDY_COMMENTARY_ID,
  isNight,
  selectedBookName: controlledBookName,
  onSelectBookName,
  onSelectLocation,
}: BooksSectionProps) {
  const [testament, setTestament] = useState<'OT' | 'NT'>(
    () => KJV_BOOKS.find((b) => b.name === currentBook)?.testament ?? 'OT'
  );
  const [internalSelectedBookName, setInternalSelectedBookName] = useState<string | null>(null);
  const selectedBookName =
    controlledBookName !== undefined ? controlledBookName : internalSelectedBookName;
  const setSelectedBookName = (name: string | null) => {
    if (onSelectBookName) onSelectBookName(name);
    else setInternalSelectedBookName(name);
  };
  const [filter, setFilter] = useState('');

  const filteredBooks = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return KJV_BOOKS.filter((b) => {
      if (!q && b.testament !== testament) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.aliases.some((a) => a.includes(q)) ||
        b.usfm.toLowerCase().includes(q)
      );
    });
  }, [filter, testament]);

  const activeBookMeta = selectedBookName
    ? KJV_BOOKS.find((b) => b.name === selectedBookName) ?? null
    : null;

  const surface = isNight ? 'bg-[#14120D] border-[#2E2921] text-[#F1EAE0]' : 'bg-white border-[#DFD7C8] text-[#1C1917]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';

  return (
    <div className="space-y-6">
      <div className="border-b border-[#D4AF37]/25 pb-5">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#B08A24]">
          66 Books · Old &amp; New Testament
        </p>
        <h1 className="mt-1.5 font-display text-2xl sm:text-3xl tracking-[0.04em]">
          {activeBookMeta ? `${activeBookMeta.name} — Chapters` : 'Choose a Book'}
        </h1>
      </div>

      {/* Fellowship Anchor Quick Jumps */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onSelectLocation('1 Chronicles', 4, 10)}
          className={`px-3.5 py-2 text-xs border transition-colors cursor-pointer touch-manipulation ${
            isNight
              ? 'bg-[#19150E] border-[#D4AF37]/45 text-[#EED486] hover:bg-[#D4AF37]/15'
              : 'bg-[#F3EFE6] border-[#D4AF37]/60 text-[#7F5E10] hover:bg-[#EAE2D1]'
          }`}
        >
          1 Chronicles 4:10 · 2027 Theme
        </button>
        <button
          type="button"
          onClick={() => onSelectLocation('Joel', 2, 28)}
          className={`px-3.5 py-2 text-xs border transition-colors cursor-pointer touch-manipulation ${surface} hover:border-[#D4AF37]`}
        >
          Joel 2:28 · Fellowship Anchor
        </button>
      </div>

      {activeBookMeta ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className={`text-xs ${muted}`}>
              {activeBookMeta.chapters} {activeBookMeta.chapters === 1 ? 'chapter' : 'chapters'} in{' '}
              <span className={isNight ? 'text-[#FAF5E9]' : 'text-[#1C1917]'}>
                {activeBookMeta.name}
              </span>
            </p>
            <button
              type="button"
              onClick={() => setSelectedBookName(null)}
              className="text-xs text-[#B08A24] hover:underline cursor-pointer"
            >
              ← All Books
            </button>
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2">
            {Array.from({ length: activeBookMeta.chapters }, (_, i) => i + 1).map((ch) => {
              const isCurrent = activeBookMeta.name === currentBook && ch === currentChapter;
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => onSelectLocation(activeBookMeta.name, ch)}
                  className={`h-11 text-sm sm:text-xs tabular-nums border transition-colors cursor-pointer touch-manipulation ${
                    isCurrent
                      ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-semibold'
                      : `${surface} hover:border-[#D4AF37]`
                  }`}
                >
                  {ch}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className={`inline-flex border ${isNight ? 'border-[#2E2921]' : 'border-[#D9D1C2]'}`}>
              <button
                type="button"
                onClick={() => setTestament('OT')}
                className={`flex-1 sm:flex-none px-4 py-2 text-xs transition-colors cursor-pointer touch-manipulation ${
                  testament === 'OT'
                    ? isNight
                      ? 'bg-[#D4AF37] text-[#0A0907] font-medium'
                      : 'bg-[#1C1917] text-[#FAF8F3]'
                    : `${muted} hover:text-[#D4AF37]`
                }`}
              >
                Old Testament (39)
              </button>
              <button
                type="button"
                onClick={() => setTestament('NT')}
                className={`flex-1 sm:flex-none px-4 py-2 text-xs transition-colors cursor-pointer touch-manipulation ${
                  testament === 'NT'
                    ? isNight
                      ? 'bg-[#D4AF37] text-[#0A0907] font-medium'
                      : 'bg-[#1C1917] text-[#FAF8F3]'
                    : `${muted} hover:text-[#D4AF37]`
                }`}
              >
                New Testament (27)
              </button>
            </div>

            <div className="relative sm:w-56">
              <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${muted}`} />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter books..."
                aria-label="Filter Bible books"
                className={`w-full pl-8 pr-3 py-2 text-base sm:text-xs border focus:outline-none focus:border-[#D4AF37] ${surface}`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {filteredBooks.map((book) => {
              const active = book.name === currentBook;
              return (
                <button
                  key={book.name}
                  type="button"
                  onClick={() => {
                    if (book.chapters === 1) {
                      onSelectLocation(book.name, 1);
                    } else {
                      setSelectedBookName(book.name);
                    }
                  }}
                  className={`text-left px-3 py-2.5 border transition-colors cursor-pointer touch-manipulation ${
                    active
                      ? isNight
                        ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#FAF5E9]'
                        : 'bg-[#1C1917] border-[#1C1917] text-[#FAF8F3]'
                      : `${surface} hover:border-[#D4AF37]`
                  }`}
                >
                  <span className="block truncate text-xs sm:text-[13px] font-medium">
                    {book.name}
                  </span>
                  <span
                    className={`text-[10px] tabular-nums ${
                      active ? 'text-[#EED486]' : muted
                    }`}
                  >
                    {book.chapters} {book.chapters === 1 ? 'ch' : 'chs'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Offline Bible Library — download any translation for offline reading & search */}
      {!activeBookMeta && (
        <BibleOfflineLibraryCard
          versionId={versionId}
          commentaryId={commentaryId}
          isNight={isNight}
        />
      )}
    </div>
  );
}

// ---------------- WHOLE-BIBLE SEARCH SECTION ----------------
interface SearchSectionProps {
  initialQuery?: string;
  searchNonce?: number;
  versionId: string;
  isNight: boolean;
  onSelectLocation: (book: string, chapter: number, verse?: number) => void;
}

const SUGGESTED_SEARCHES = [
  'John 3:16',
  'for god so loved',
  'I am worried and anxious',
  'forgiveness',
  'healing',
  'pour out my spirit',
  'I feel tired and weak',
  'protection',
  'peace storm',
  'guidance and wisdom',
];

function renderHighlightedText(text: string, terms: string[], isNight: boolean) {
  if (terms.length === 0) return text;
  const escaped = terms
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (escaped.length === 0) return text;
  const regex = new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    const isMatch = idx % 2 === 1;
    if (!isMatch) return part;
    return (
      <mark
        key={idx}
        className={
          isNight
            ? 'bg-[#D4AF37]/30 text-[#FAF5E9] px-0.5 rounded-[2px]'
            : 'bg-[#F5E4A8] text-[#1C1917] px-0.5 rounded-[2px]'
        }
      >
        {part}
      </mark>
    );
  });
}

export function BibleSearchSection({
  initialQuery = '',
  searchNonce = 0,
  versionId,
  isNight,
  onSelectLocation,
}: SearchSectionProps) {
  const [input, setInput] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [testamentFilter, setTestamentFilter] = useState<'ALL' | 'OT' | 'NT'>('ALL');
  const [sectionFilter, setSectionFilter] = useState<'ALL' | BibleBookSection>('ALL');
  const [result, setResult] = useState<BibleSearchResult | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>(
    () => loadBibleLocalUiPrefs().recentSearches ?? []
  );
  const runIdRef = useRef(0);
  const prevVersionRef = useRef(versionId);
  const lastHandledNonceRef = useRef(0);

  const surface = isNight ? 'bg-[#14120D] border-[#2E2921] text-[#F1EAE0]' : 'bg-white border-[#DFD7C8] text-[#1C1917]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';

  useEffect(() => {
    const syncRecents = () => {
      setRecentSearches(loadBibleLocalUiPrefs().recentSearches ?? []);
    };
    window.addEventListener('ga-bible-prefs-sync', syncRecents);
    return () => window.removeEventListener('ga-bible-prefs-sync', syncRecents);
  }, []);

  const runSearch = async (queryText: string) => {
    const trimmed = queryText.trim();
    setActiveQuery(trimmed);
    setTestamentFilter('ALL');
    setSectionFilter('ALL');
    if (trimmed.length < 2) {
      setResult(null);
      return;
    }
    setRecentSearches(recordRecentBibleSearch(trimmed));
    const currentRun = ++runIdRef.current;
    setSearching(true);
    const parsedRef = parseScriptureReference(trimmed);
    const res = await searchWholeBible(trimmed, versionId, parsedRef);
    if (runIdRef.current !== currentRun) return;
    setResult(res);
    setSearching(false);
  };

  // Run only when an explicit quick search is dispatched via searchNonce
  useEffect(() => {
    if (searchNonce > 0 && searchNonce !== lastHandledNonceRef.current) {
      lastHandledNonceRef.current = searchNonce;
      if (initialQuery.trim().length >= 2) {
        setInput(initialQuery);
        void runSearch(initialQuery);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery, searchNonce]);

  // Automatically refresh existing results whenever user switches Bible translation
  useEffect(() => {
    if (prevVersionRef.current !== versionId) {
      prevVersionRef.current = versionId;
      if (activeQuery.trim().length >= 2) {
        void runSearch(activeQuery);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [versionId]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch(input);
  };

  const handleClear = () => {
    setInput('');
    setActiveQuery('');
    setResult(null);
    setTestamentFilter('ALL');
  };

  const handleLoadMore = async () => {
    if (!result || !result.hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const nextPage = result.page + 1;
      const more = await loadMoreBibleSearchHits(
        result.effectiveQuery,
        result.translation,
        nextPage
      );
      setResult((prev) => {
        if (!prev || prev.query !== result.query) return prev;
        const seen = new Set(prev.verses.map((v) => `${v.book}|${v.chapter}|${v.verse}`));
        const appended: BibleSearchHit[] = [];
        for (const h of more.hits) {
          const k = `${h.book}|${h.chapter}|${h.verse}`;
          if (seen.has(k)) continue;
          seen.add(k);
          appended.push(h);
        }
        return {
          ...prev,
          verses: [...prev.verses, ...appended],
          totalMatches: Math.max(prev.totalMatches, more.total),
          page: nextPage,
          hasMore: more.hasMore,
        };
      });
    } catch {
      // keep existing results intact
    } finally {
      setLoadingMore(false);
    }
  };

  const highlightTerms = useMemo(
    () => (result ? extractHighlightTerms(result.effectiveQuery || result.query) : []),
    [result]
  );

  const availableSections = useMemo(() => {
    if (!result) return [] as Array<{ section: BibleBookSection; count: number }>;
    const counts = new Map<BibleBookSection, number>();
    for (const hit of result.verses) {
      const meta = getBookMeta(hit.book);
      if (!meta) continue;
      if (testamentFilter !== 'ALL' && meta.testament !== testamentFilter) continue;
      const sec = getBookSection(meta.num);
      counts.set(sec, (counts.get(sec) ?? 0) + 1);
    }
    const order: BibleBookSection[] = [
      'Law',
      'History',
      'Wisdom & Poetry',
      'Prophets',
      'Gospels & Acts',
      'Epistles',
      'Revelation',
    ];
    return order
      .filter((sec) => (counts.get(sec) ?? 0) > 0)
      .map((sec) => ({ section: sec, count: counts.get(sec) ?? 0 }));
  }, [result, testamentFilter]);

  const visibleVerses = useMemo(() => {
    if (!result) return [];
    return result.verses.filter((hit) => {
      const meta = getBookMeta(hit.book);
      if (testamentFilter !== 'ALL' && meta?.testament !== testamentFilter) return false;
      if (sectionFilter !== 'ALL' && (!meta || getBookSection(meta.num) !== sectionFilter)) return false;
      return true;
    });
  }, [result, testamentFilter, sectionFilter]);

  return (
    <div className="space-y-6">
      <div className="border-b border-[#D4AF37]/25 pb-5">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#B08A24]">
          Whole Bible Search · All 66 Books
        </p>
        <h1 className="mt-1.5 font-display text-2xl sm:text-3xl tracking-[0.04em]">
          Search Scripture &amp; Topics
        </h1>
        <p className={`mt-2 text-xs leading-relaxed ${muted}`}>
          Search any verse reference (like <em>John 3:16</em>), phrase, or everyday feeling in your
          own words (like <em>“I am worried”</em> or <em>“healing”</em>) to see all connected
          scriptures across all 66 books.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${muted}`} />
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search any verse, phrase, or topic..."
            aria-label="Search the entire Bible"
            autoComplete="off"
            className={`w-full pl-10 pr-9 py-2.5 text-base sm:text-sm border focus:outline-none focus:border-[#D4AF37] ${surface}`}
          />
          {input && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 hover:text-[#D4AF37] cursor-pointer ${muted}`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={searching}
          className="px-6 py-2.5 text-xs uppercase tracking-[0.1em] font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 touch-manipulation"
        >
          {searching ? 'Searching...' : 'Search Bible'}
        </button>
      </form>

      {/* Starter suggestions + ALL 28 curated topics */}
      {!result && !searching && (
        <div className="space-y-5">
          {recentSearches.length > 0 && (
            <div className="space-y-2">
              <p className={`inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] ${muted}`}>
                <Clock className="w-3 h-3" />
                <span>Recent</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setInput(q);
                      void runSearch(q);
                    }}
                    className={`px-3 py-1.5 text-xs border transition-colors cursor-pointer touch-manipulation ${surface} hover:border-[#D4AF37]`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <p className={`text-[11px] uppercase tracking-[0.12em] ${muted}`}>Try Searching</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_SEARCHES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setInput(s);
                    void runSearch(s);
                  }}
                  className={`px-3 py-1.5 text-xs border transition-colors cursor-pointer touch-manipulation ${surface} hover:border-[#D4AF37]`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 space-y-3">
            <p className={`text-[11px] uppercase tracking-[0.12em] ${muted}`}>
              Browse All Topics ({BIBLE_TOPICS.length})
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {BIBLE_TOPICS.map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => {
                    const q = topic.keywords[0] || topic.searchTerm;
                    setInput(q);
                    void runSearch(q);
                  }}
                  className={`text-left p-3.5 border transition-colors cursor-pointer flex items-center justify-between gap-3 touch-manipulation ${surface} hover:border-[#D4AF37]`}
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-[13px] font-medium truncate">{topic.title}</p>
                    <p className={`mt-0.5 text-[11px] ${muted}`}>
                      {topic.passages.length} key passages
                    </p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#B08A24] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {searching && (
        <div className={`py-14 flex flex-col items-center justify-center gap-3 text-xs ${muted}`}>
          <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" />
          <span>Searching all 66 books for “{activeQuery}”...</span>
        </div>
      )}

      {!searching && result && (
        <div className="space-y-7">
          {/* Direct reference jump */}
          {result.directRef && (
            <section className={`p-4 sm:p-5 border ${surface} border-[#D4AF37]/55`}>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#B08A24]">
                Direct Passage Match
              </p>
              <button
                type="button"
                onClick={() =>
                  onSelectLocation(
                    result.directRef!.book,
                    result.directRef!.chapter,
                    result.directRef!.verse
                  )
                }
                className="mt-2 inline-flex items-center gap-2 font-display text-lg tracking-[0.04em] hover:text-[#D4AF37] transition-colors cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-[#D4AF37]" />
                <span>
                  {result.directRef.book} {result.directRef.chapter}
                  {result.directRef.verse ? `:${result.directRef.verse}` : ''}
                  {result.directRef.endVerse ? `–${result.directRef.endVerse}` : ''}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </section>
          )}

          {/* Topic / Alternate Phrasing Matches */}
          {result.topics.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                <h2 className="text-xs uppercase tracking-[0.12em] text-[#B08A24]">
                  Scriptures That Speak to This ({result.topics.length}{' '}
                  {result.topics.length === 1 ? 'Topic' : 'Topics'})
                </h2>
              </div>
              {result.topics.map((topic) => (
                <div key={topic.id} className={`p-4 border space-y-3 ${surface}`}>
                  <p className="font-display text-sm tracking-[0.04em]">{topic.title}</p>
                  <div className="divide-y divide-[#D4AF37]/15">
                    {topic.passages.map((p) => {
                      const label = p.endVerse
                        ? `${p.book} ${p.chapter}:${p.verse}–${p.endVerse}`
                        : `${p.book} ${p.chapter}:${p.verse}`;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => onSelectLocation(p.book, p.chapter, p.verse)}
                          className="w-full text-left py-2.5 flex items-start justify-between gap-3 hover:opacity-80 transition-opacity cursor-pointer"
                        >
                          <div className="min-w-0">
                            <span className="text-xs font-semibold text-[#B08A24]">{label}</span>
                            <p className={`mt-0.5 text-xs leading-relaxed ${muted}`}>{p.summary}</p>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 mt-1 text-[#B08A24] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Exact & Connected Whole-Bible Verse Results */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-xs uppercase tracking-[0.12em] text-[#B08A24]">
                  Verse Matches ({visibleVerses.length}
                  {testamentFilter === 'ALL' && result.totalMatches > result.verses.length
                    ? ` of ${result.totalMatches}`
                    : ''}
                  )
                </h2>
                {result.usedFallbackTranslation && (
                  <p className={`text-[11px] ${muted}`}>
                    Searched full Bible in {result.usedFallbackTranslation}
                  </p>
                )}
                {result.sourceMode === 'offline-full' && (
                  <p className={`text-[11px] ${muted}`}>
                    Offline · Full {result.modeVersionLabel || result.translation} Bible Library (
                    {result.precisionPercent ?? 95}% precision)
                  </p>
                )}
                {result.sourceMode === 'offline-partial' && (
                  <p className={`text-[11px] ${muted}`}>
                    Offline · Saved chapters &amp; bundled study core ({result.precisionPercent ?? 70}% precision)
                  </p>
                )}
                {result.sourceMode === 'online' && (
                  <p className={`text-[11px] ${muted}`}>
                    Online · All 66 books (100% precision)
                  </p>
                )}
              </div>

              {result.verses.length > 0 && (
                <div className={`inline-flex border text-[11px] ${isNight ? 'border-[#2E2921]' : 'border-[#D9D1C2]'}`}>
                  {(['ALL', 'OT', 'NT'] as const).map((scope) => (
                    <button
                      key={scope}
                      type="button"
                      onClick={() => {
                        setTestamentFilter(scope);
                        setSectionFilter('ALL');
                      }}
                      className={`px-2.5 py-1 transition-colors cursor-pointer ${
                        testamentFilter === scope
                          ? isNight
                            ? 'bg-[#D4AF37] text-[#0A0907] font-medium'
                            : 'bg-[#1C1917] text-[#FAF8F3]'
                          : `${muted} hover:text-[#D4AF37]`
                      }`}
                    >
                      {scope === 'ALL' ? 'All' : scope === 'OT' ? 'Old T.' : 'New T.'}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {availableSections.length > 1 && (
              <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap gap-1.5 pb-1">
                <button
                  type="button"
                  onClick={() => setSectionFilter('ALL')}
                  className={`shrink-0 px-2.5 py-1 text-[11px] border cursor-pointer touch-manipulation ${
                    sectionFilter === 'ALL'
                      ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                      : `${surface} hover:border-[#D4AF37]`
                  }`}
                >
                  All Sections
                </button>
                {availableSections.map(({ section, count }) => (
                  <button
                    key={section}
                    type="button"
                    onClick={() => setSectionFilter(section)}
                    className={`shrink-0 px-2.5 py-1 text-[11px] border cursor-pointer touch-manipulation whitespace-nowrap ${
                      sectionFilter === section
                        ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                        : `${surface} hover:border-[#D4AF37]`
                    }`}
                  >
                    {section} <span className="opacity-75 tabular-nums">({count})</span>
                  </button>
                ))}
              </div>
            )}

            {result.searchError && (
              <div className={`p-4 border text-xs ${surface} border-[#9A3412]/45`}>
                {result.searchError}
              </div>
            )}

            {visibleVerses.length === 0 && !result.searchError ? (
              <div className={`p-6 border text-center text-xs ${surface} ${muted}`}>
                {testamentFilter !== 'ALL' || sectionFilter !== 'ALL'
                  ? 'No matches under this filter in the current batch. Switch back to "All" or load more verses.'
                  : `No exact verse wording matched “${result.query}”. Try shorter keywords or one of the topics above.`}
              </div>
            ) : (
              <div className={`border divide-y divide-[#D4AF37]/15 ${surface}`}>
                {visibleVerses.map((hit) => (
                  <button
                    key={`${hit.book}|${hit.chapter}|${hit.verse}`}
                    type="button"
                    onClick={() => onSelectLocation(hit.book, hit.chapter, hit.verse)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isNight ? 'hover:bg-[#1D1A13]' : 'hover:bg-[#FAF8F3]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs tracking-[0.08em] text-[#B08A24]">
                        {hit.ref}
                      </span>
                      <span className={`text-[10px] uppercase tracking-[0.08em] ${muted}`}>
                        {hit.translation}
                      </span>
                    </div>
                    <p className="mt-1.5 font-serif text-sm leading-relaxed">
                      {renderHighlightedText(hit.text, highlightTerms, isNight)}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {result.hasMore && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => void handleLoadMore()}
                  disabled={loadingMore}
                  className={`inline-flex items-center gap-2 px-6 py-2.5 text-xs uppercase tracking-[0.08em] border border-[#D4AF37]/65 transition-colors cursor-pointer disabled:opacity-60 ${surface} hover:border-[#D4AF37]`}
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
                      Loading More...
                    </>
                  ) : (
                    <>
                      Load More Verses ({result.verses.length} of {result.totalMatches})
                    </>
                  )}
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

const HIGHLIGHT_LABEL_PRESETS = [
  'Promises',
  'Prayer',
  'Faith',
  'Strength',
  'Wisdom',
  'Salvation',
  'Prophecy',
  'Love',
  'Peace',
  'Comfort',
];

// ---------------- HIGHLIGHTS SECTION ----------------
interface HighlightsSectionProps {
  store: BibleStudyStore;
  isNight: boolean;
  highlightLabels?: Partial<Record<HighlightColor, string>>;
  onSaveHighlightLabel?: (color: HighlightColor, label: string) => void;
  onSelectLocation: (book: string, chapter: number, verse?: number) => void;
  onClearHighlight: (key: string, ref: string) => void;
  showHighlightsInReader: boolean;
  onToggleShowHighlights: () => void;
}

export function BibleHighlightsSection({
  store,
  isNight,
  highlightLabels = {},
  onSaveHighlightLabel,
  onSelectLocation,
  onClearHighlight,
  showHighlightsInReader,
  onToggleShowHighlights,
}: HighlightsSectionProps) {
  const [colorFilter, setColorFilter] = useState<'all' | HighlightColor>('all');
  const [query, setQuery] = useState('');
  const [labelEditorOpen, setLabelEditorOpen] = useState(false);
  const [editingColor, setEditingColor] = useState<HighlightColor>('yellow');
  const [labelDraft, setLabelDraft] = useState('');

  const surface = isNight ? 'bg-[#14120D] border-[#2E2921] text-[#F1EAE0]' : 'bg-white border-[#DFD7C8] text-[#1C1917]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';

  const openColorLabelEditor = (color: HighlightColor) => {
    setEditingColor(color);
    setLabelDraft(highlightLabels[color] ?? '');
    setLabelEditorOpen(true);
  };

  const entries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(store.highlights)
      .filter((item) => {
        if (colorFilter !== 'all' && item.color !== colorFilter) return false;
        if (!q) return true;
        const customLabel = (highlightLabels[item.color] ?? '').toLowerCase();
        return `${item.ref} ${item.textPreview} ${customLabel}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }, [store.highlights, colorFilter, query, highlightLabels]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#D4AF37]/25 pb-5">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#B08A24]">
            Saved Scriptures · {Object.keys(store.highlights).length}
          </p>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl tracking-[0.04em]">
            My Highlights
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSaveHighlightLabel && (
            <button
              type="button"
              onClick={() => {
                if (!labelEditorOpen) {
                  openColorLabelEditor(colorFilter === 'all' ? 'yellow' : colorFilter);
                } else {
                  setLabelEditorOpen(false);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs border transition-colors cursor-pointer touch-manipulation ${
                labelEditorOpen
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#B08A24] font-medium'
                  : `${surface} hover:border-[#D4AF37]`
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Label Colors</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleShowHighlights}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs border transition-colors cursor-pointer touch-manipulation ${
              showHighlightsInReader
                ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                : `${surface} hover:border-[#D4AF37]`
            }`}
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span>{showHighlightsInReader ? 'Shown in Reader' : 'Hidden in Reader'}</span>
          </button>
        </div>
      </div>

      {/* Optional custom meaning labels for highlight colors (saved privately on device) */}
      {labelEditorOpen && onSaveHighlightLabel && (
        <div className={`p-4 border space-y-3 ${surface}`}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] uppercase tracking-[0.12em] text-[#B08A24] font-medium">
              Give a Color Its Meaning
            </p>
            <button
              type="button"
              onClick={() => setLabelEditorOpen(false)}
              aria-label="Close color labels"
              className={`p-1 ${muted} hover:text-[#D4AF37] cursor-pointer`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {HIGHLIGHT_OPTIONS.map((opt) => {
              const hasLabel = Boolean(highlightLabels[opt.id]);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => openColorLabelEditor(opt.id)}
                  title={hasLabel ? `${opt.label}: ${highlightLabels[opt.id]}` : opt.label}
                  className={`w-6 h-6 rounded-full transition-transform cursor-pointer touch-manipulation ${
                    opt.swatch
                  } ${
                    editingColor === opt.id
                      ? 'ring-2 ring-[#D4AF37] ring-offset-2 scale-110'
                      : hasLabel
                      ? 'ring-1 ring-[#D4AF37]/70'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                />
              );
            })}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              maxLength={28}
              value={labelDraft}
              onChange={(e) => setLabelDraft(e.target.value)}
              placeholder={`Label for ${HIGHLIGHT_OPTIONS.find((o) => o.id === editingColor)?.label ?? editingColor} (e.g. Promises)`}
              className={`flex-1 px-3 py-2 text-base sm:text-xs border focus:outline-none focus:border-[#D4AF37] ${surface}`}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onSaveHighlightLabel(editingColor, labelDraft.trim());
                  setLabelEditorOpen(false);
                }}
                className="px-4 py-2 text-xs font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] cursor-pointer"
              >
                Save Label
              </button>
              {highlightLabels[editingColor] && (
                <button
                  type="button"
                  onClick={() => {
                    onSaveHighlightLabel(editingColor, '');
                    setLabelDraft('');
                  }}
                  className={`px-3 py-2 text-xs border ${surface} ${muted} hover:text-[#9A3412] cursor-pointer`}
                >
                  Clear
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {HIGHLIGHT_LABEL_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setLabelDraft(preset)}
                className={`px-2 py-1 text-[10px] border cursor-pointer hover:border-[#D4AF37] ${surface} ${muted}`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      )}

      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter highlighted verses or label..."
        aria-label="Filter highlighted verses"
        className={`w-full px-3.5 py-2.5 text-base sm:text-xs border focus:outline-none focus:border-[#D4AF37] ${surface}`}
      />

      <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap gap-1.5 pb-1">
        <button
          type="button"
          onClick={() => setColorFilter('all')}
          className={`shrink-0 px-3 py-1.5 text-xs border cursor-pointer touch-manipulation ${
            colorFilter === 'all'
              ? isNight
                ? 'bg-[#D4AF37] text-[#0A0907] border-[#D4AF37] font-medium'
                : 'bg-[#1C1917] text-[#FAF8F3] border-[#1C1917]'
              : `${surface} hover:border-[#D4AF37]`
          }`}
        >
          All
        </button>
        {HIGHLIGHT_OPTIONS.map((opt) => {
          const customLabel = highlightLabels[opt.id];
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setColorFilter(opt.id)}
              title={customLabel ? `${opt.label}: ${customLabel}` : opt.label}
              className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border cursor-pointer touch-manipulation whitespace-nowrap ${
                colorFilter === opt.id
                  ? isNight
                    ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#FAF5E9]'
                    : 'bg-[#1C1917] text-[#FAF8F3] border-[#1C1917]'
                  : `${surface} hover:border-[#D4AF37]`
              }`}
            >
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${opt.swatch}`} />
              <span>{customLabel ? `${opt.label} · ${customLabel}` : opt.label}</span>
            </button>
          );
        })}
      </div>

      {entries.length === 0 ? (
        <div className={`p-10 border text-center text-xs leading-relaxed ${surface} ${muted}`}>
          No highlights yet. While reading any chapter, tap one or more verses and pick a colour
          dot on the compact action bar.
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((item) => {
            const hlMeta = getHighlightMeta(item.color);
            const customLabel = highlightLabels[item.color];
            return (
              <article key={item.key} className={`p-4 border space-y-2 ${surface}`}>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectLocation(item.book, item.chapter, item.verse)}
                    className="inline-flex items-center gap-2 font-display text-xs tracking-[0.08em] text-[#B08A24] hover:underline cursor-pointer"
                  >
                    {hlMeta && <span className={`w-2.5 h-2.5 rounded-full ${hlMeta.swatch}`} />}
                    <span>{item.ref}</span>
                    {customLabel && (
                      <span className={`font-sans text-[10px] tracking-normal ${muted}`}>
                        · {customLabel}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onClearHighlight(item.key, item.ref)}
                    className={`text-[11px] hover:text-[#9A3412] cursor-pointer ${muted}`}
                  >
                    Remove
                  </button>
                </div>
                <p
                  className={`font-serif text-sm italic leading-relaxed px-2.5 py-1.5 ${
                    hlMeta ? (isNight ? hlMeta.nightBg : hlMeta.parchmentBg) : ''
                  }`}
                >
                  “{item.textPreview}”
                </p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------- NOTES SECTION ----------------
interface NotesSectionProps {
  store: BibleStudyStore;
  isNight: boolean;
  isSignedIn: boolean;
  onSelectLocation: (book: string, chapter: number, verse?: number) => void;
  onDeleteNote: (key: string, ref: string) => void;
  onExportBackup: () => void;
  onImportBackup: (e: ChangeEvent<HTMLInputElement>) => void;
}

export function BibleNotesSection({
  store,
  isNight,
  isSignedIn,
  onSelectLocation,
  onDeleteNote,
  onExportBackup,
  onImportBackup,
}: NotesSectionProps) {
  const [query, setQuery] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const surface = isNight ? 'bg-[#14120D] border-[#2E2921] text-[#F1EAE0]' : 'bg-white border-[#DFD7C8] text-[#1C1917]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';

  const entries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(store.notes)
      .filter((item) => {
        if (!q) return true;
        return `${item.ref} ${item.textPreview} ${item.note}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }, [store.notes, query]);

  const totalItems = Object.keys(store.highlights).length + Object.keys(store.notes).length;

  return (
    <div className="space-y-6">
      <div className="border-b border-[#D4AF37]/25 pb-5">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#B08A24]">
          Personal Study · {Object.keys(store.notes).length}{' '}
          {isSignedIn ? 'Synced to Google' : 'Saved on Device'}
        </p>
        <h1 className="mt-1.5 font-display text-2xl sm:text-3xl tracking-[0.04em]">My Notes</h1>
      </div>

      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search your personal notes..."
        aria-label="Search personal notes"
        className={`w-full px-3.5 py-2.5 text-base sm:text-xs border focus:outline-none focus:border-[#D4AF37] ${surface}`}
      />

      {entries.length === 0 ? (
        <div className={`p-10 border text-center text-xs leading-relaxed ${surface} ${muted}`}>
          <NotebookPen className="w-5 h-5 mx-auto mb-2 text-[#B08A24]" />
          No personal notes yet. Select one or more verses while reading and tap <strong>Note</strong>{' '}
          to record reflections or prayer points.
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((item) => (
            <article key={item.key} className={`p-4 border space-y-2 ${surface}`}>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectLocation(item.book, item.chapter, item.verse)}
                  className="font-display text-xs tracking-[0.08em] text-[#B08A24] hover:underline cursor-pointer"
                >
                  {item.ref}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteNote(item.key, item.ref)}
                  className="inline-flex items-center gap-1 text-[11px] text-[#9A3412] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Delete
                </button>
              </div>
              <p className={`font-serif text-xs italic line-clamp-2 ${muted}`}>
                “{item.textPreview}”
              </p>
              <p className="text-sm leading-relaxed whitespace-pre-line">{item.note}</p>
            </article>
          ))}
        </div>
      )}

      {/* Backup / Restore */}
      <div className={`pt-4 border-t ${isNight ? 'border-[#2E2921]' : 'border-[#E4DDD0]'} flex flex-wrap gap-2.5`}>
        <button
          type="button"
          disabled={totalItems === 0}
          onClick={onExportBackup}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs border cursor-pointer disabled:opacity-45 touch-manipulation ${surface} hover:border-[#D4AF37]`}
        >
          <Download className="w-3.5 h-3.5" />
          Export Backup
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs border border-[#D4AF37]/60 cursor-pointer touch-manipulation ${
            isNight ? 'text-[#EED486] bg-[#19150E]' : 'text-[#7F5E10] bg-[#FAF8F3]'
          }`}
        >
          <Upload className="w-3.5 h-3.5" />
          Import Backup
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          onChange={onImportBackup}
          className="hidden"
        />
      </div>
    </div>
  );
}
