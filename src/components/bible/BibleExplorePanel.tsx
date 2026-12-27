import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Highlighter,
  Info,
  Loader2,
  NotebookPen,
  Search,
  X,
} from 'lucide-react';
import type { BibleVersionConfig } from '../../data/bibleVersions';
import type { KjvBookMeta } from '../../data/kjvBooks';
import { fetchVerseSnippet, type CrossReferenceItem } from '../../utils/bibleService';
import type { BibleStudyStore } from '../../utils/bibleStudyStorage';
import { getHighlightMeta } from './BibleConstants';

interface BibleExplorePanelProps {
  bookMeta: KjvBookMeta;
  chapter: number;
  version: BibleVersionConfig;
  selectedVerses: number[];
  crossRefs: Map<number, CrossReferenceItem[]>;
  loadingCrossRefs: boolean;
  store: BibleStudyStore;
  activeTab: 'explore' | 'notes';
  isNight: boolean;
  onTabChange: (tab: 'explore' | 'notes') => void;
  onQuickSearch: (query: string) => void;
  onNavigate: (book: string, chapter: number, verse?: number) => void;
  onOpenSection: (section: 'books' | 'highlights' | 'notes') => void;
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
  isNight,
  onTabChange,
  onQuickSearch,
  onNavigate,
  onOpenSection,
  onClose,
}: BibleExplorePanelProps) {
  const [searchInput, setSearchInput] = useState('');
  const [snippets, setSnippets] = useState<Record<string, string>>({});

  // Gather related passages: focus on selected verse(s), otherwise pick the richest chapter verses
  const focusedVerseNums =
    selectedVerses.length > 0
      ? selectedVerses.slice(0, 3)
      : Array.from(crossRefs.entries())
          .sort((a, b) => b[1].length - a[1].length)
          .slice(0, 3)
          .map(([v]) => v)
          .sort((a, b) => a - b);

  const displayRefs = focusedVerseNums.flatMap((v) =>
    (crossRefs.get(v) ?? []).slice(0, selectedVerses.length > 0 ? 6 : 3).map((item) => ({
      sourceVerse: v,
      item,
    }))
  );

  // Lazy-fetch short preview texts for top 6 visible related passages
  useEffect(() => {
    let active = true;
    const targets = displayRefs.slice(0, 6);
    for (const { item } of targets) {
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
  }, [bookMeta.name, chapter, version.id, selectedVerses.join(','), crossRefs.size]);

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

  const panelBg = isNight ? 'bg-[#12100C] border-[#2E2921] text-[#F1EAE0]' : 'bg-white border-[#DFD7C8] text-[#1C1917]';
  const cardBg = isNight ? 'bg-[#18150F] border-[#2E2921]' : 'bg-[#FAF8F3] border-[#E4DDD0]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';

  return (
    <aside className={`h-full flex flex-col border-l ${panelBg}`}>
      {/* Header tabs (Explore | Notes) matching reference screenshot */}
      <div className={`px-4 pt-3 border-b ${isNight ? 'border-[#2E2921]' : 'border-[#E4DDD0]'} flex items-center justify-between gap-2`}>
        <div className="flex items-center gap-5">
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
            onClick={() => onTabChange('notes')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              activeTab === 'notes'
                ? 'border-[#D4AF37] text-[#D4AF37]'
                : `border-transparent ${muted} hover:opacity-100`
            }`}
          >
            Notes
            {(chapterNotes.length > 0 || chapterHighlights.length > 0) && (
              <span className="ml-1.5 text-[11px] opacity-75 tabular-nums">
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
        {activeTab === 'explore' ? (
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
                {version.name} ({version.license})
              </div>
            </div>

            {/* Related Passages / Cross-References */}
            <div className="space-y-2.5">
              <p className={`text-[10px] uppercase tracking-[0.14em] ${muted}`}>
                {selectedVerses.length > 0
                  ? `Related to ${bookMeta.name} ${chapter}:${selectedVerses.slice(0, 3).join(', ')}`
                  : 'Related Passages'}
              </p>

              {loadingCrossRefs ? (
                <div className={`py-6 flex items-center justify-center gap-2 text-xs ${muted}`}>
                  <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                  <span>Finding connected verses...</span>
                </div>
              ) : displayRefs.length === 0 ? (
                <p className={`text-xs leading-relaxed ${muted}`}>
                  Tap any verse while reading to see connected scriptures for deeper study.
                </p>
              ) : (
                <div className="space-y-2">
                  {displayRefs.slice(0, 10).map(({ sourceVerse, item }) => {
                    const snippet = snippets[`${version.id}|${item.ref}`];
                    return (
                      <button
                        key={`${sourceVerse}-${item.ref}`}
                        type="button"
                        onClick={() => onNavigate(item.book, item.chapter, item.verse)}
                        className={`w-full text-left p-3 border ${cardBg} hover:border-[#D4AF37] transition-colors space-y-1 cursor-pointer`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#D4AF37]">
                            {item.ref}
                          </span>
                          <span className={`text-[10px] ${muted}`}>from v.{sourceVerse}</span>
                        </div>
                        {snippet && (
                          <p className={`text-[11px] leading-relaxed line-clamp-2 font-serif italic ${muted}`}>
                            {snippet}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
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
