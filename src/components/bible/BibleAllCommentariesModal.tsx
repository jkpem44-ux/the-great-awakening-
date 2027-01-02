import { useEffect, useMemo, useState } from 'react';
import { BookText, Check, Loader2, ScrollText, Search, X } from 'lucide-react';
import {
  getCommentaryScopeLabel,
  getCommentaryTraditionBadge,
  isChurchFatherCommentary,
} from '../../data/bibleVersions';
import {
  fetchAllCommentariesForVerses,
  type VerseCommentaryResult,
} from '../../utils/bibleService';
import { useOverlayHistoryStep } from '../../utils/backNavigation';
import { acquireBodyScrollLock } from '../../utils/bodyScrollLock';

interface BibleAllCommentariesModalProps {
  open: boolean;
  book: string;
  chapter: number;
  verses: number[];
  verseTextPreview: string;
  preferredCommentaryId: string;
  isNight: boolean;
  onClose: () => void;
  onSelectDefaultCommentary: (commentaryId: string) => void;
}

type CommentaryFilterMode = 'with-notes' | 'fathers' | 'empty' | 'all';

function formatVerseSelectionLabel(book: string, chapter: number, verses: number[]): string {
  const sorted = Array.from(new Set(verses)).sort((a, b) => a - b);
  if (sorted.length === 0) return `${book} ${chapter}`;
  if (sorted.length === 1) return `${book} ${chapter}:${sorted[0]}`;

  // Group contiguous numbers into clean ranges (e.g. 1–3, 5)
  const ranges: string[] = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    const n = sorted[i];
    if (n === end + 1) {
      end = n;
    } else {
      ranges.push(start === end ? `${start}` : `${start}–${end}`);
      start = n;
      end = n;
    }
  }
  ranges.push(start === end ? `${start}` : `${start}–${end}`);
  return `${book} ${chapter}:${ranges.join(', ')}`;
}

export function BibleAllCommentariesModal({
  open,
  book,
  chapter,
  verses,
  verseTextPreview,
  preferredCommentaryId,
  isNight,
  onClose,
  onSelectDefaultCommentary,
}: BibleAllCommentariesModalProps) {
  const [results, setResults] = useState<VerseCommentaryResult[]>([]);
  const [filterMode, setFilterMode] = useState<CommentaryFilterMode>('with-notes');
  const [searchQuery, setSearchQuery] = useState('');

  useOverlayHistoryStep(open);

  useEffect(() => {
    if (!open) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [open, onClose]);

  const versesKey = useMemo(
    () => Array.from(new Set(verses)).sort((a, b) => a - b).join(','),
    [verses]
  );

  useEffect(() => {
    if (!open || !versesKey) return;
    const targetVerses = versesKey.split(',').map((n) => Number(n)).filter((n) => n > 0);
    if (targetVerses.length === 0) return;

    const controller = new AbortController();
    setFilterMode('with-notes');
    setSearchQuery('');
    setResults([]);

    void fetchAllCommentariesForVerses(
      book,
      chapter,
      targetVerses,
      (next) => {
        if (!controller.signal.aborted) {
          setResults(next);
        }
      },
      controller.signal
    );

    return () => {
      controller.abort();
    };
  }, [open, book, chapter, versesKey]);

  const stats = useMemo(() => {
    let checked = 0;
    let withNotes = 0;
    let fathersWithNotes = 0;
    let empty = 0;
    let offlineMiss = 0;
    for (const r of results) {
      if (r.status === 'loading') continue;
      checked++;
      if (r.status === 'has-notes') {
        withNotes++;
        if (isChurchFatherCommentary(r.commentary)) fathersWithNotes++;
      } else if (r.status === 'offline-miss') offlineMiss++;
      else empty++;
    }
    return {
      total: results.length,
      checked,
      withNotes,
      fathersWithNotes,
      empty,
      offlineMiss,
      done: results.length > 0 && checked === results.length,
    };
  }, [results]);

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = results.filter((r) => {
      // When specifically searching by name/topic, search ALL commentaries so the user
      // immediately finds the requested commentary and sees whether it has a note.
      if (!q) {
        if (filterMode === 'with-notes' && r.status !== 'has-notes') return false;
        if (
          filterMode === 'fathers' &&
          (r.status !== 'has-notes' || !isChurchFatherCommentary(r.commentary))
        ) {
          return false;
        }
        if (filterMode === 'empty' && r.status !== 'empty' && r.status !== 'offline-miss') {
          return false;
        }
        return true;
      }
      if (
        r.commentary.name.toLowerCase().includes(q) ||
        r.commentary.shortName.toLowerCase().includes(q) ||
        r.commentary.description.toLowerCase().includes(q) ||
        (r.commentary.traditionLabel?.toLowerCase().includes(q) ?? false) ||
        (r.commentary.era?.toLowerCase().includes(q) ?? false)
      ) {
        return true;
      }
      return r.entries.some((e) => e.text.toLowerCase().includes(q));
    });

    // Keep the user's preferred commentary pinned first within matches,
    // and order has-notes -> loading -> empty -> offline-miss in "all" mode.
    const statusOrder: Record<VerseCommentaryResult['status'], number> = {
      'has-notes': 0,
      loading: 1,
      empty: 2,
      'offline-miss': 3,
    };
    return [...list].sort((a, b) => {
      const sa = statusOrder[a.status];
      const sb = statusOrder[b.status];
      if (sa !== sb) return sa - sb;
      if (a.commentary.id === preferredCommentaryId && b.commentary.id !== preferredCommentaryId) {
        return -1;
      }
      if (b.commentary.id === preferredCommentaryId && a.commentary.id !== preferredCommentaryId) {
        return 1;
      }
      return 0;
    });
  }, [results, filterMode, searchQuery, preferredCommentaryId]);

  if (!open) return null;

  const refLabel = formatVerseSelectionLabel(book, chapter, verses);
  const multiVerse = verses.length > 1;
  const noNotesCount = stats.empty + stats.offlineMiss;

  const modalBg = isNight
    ? 'bg-[#12100C] border-[#D4AF37]/45 text-[#F1EAE0]'
    : 'bg-[#FAF8F3] border-[#D4AF37]/55 text-[#1C1917]';
  const cardBg = isNight ? 'bg-[#1A1711] border-[#2E2921]' : 'bg-white border-[#DFD7C8]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';
  const chipInactive = isNight
    ? 'bg-[#1A1711] border-[#2E2921] text-[#CFC7B6] hover:border-[#D4AF37]'
    : 'bg-white border-[#DFD7C8] text-[#4E463B] hover:border-[#D4AF37]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`All commentaries for ${refLabel}`}
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-2xl max-h-[90dvh] flex flex-col border shadow-2xl ${modalBg}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#D4AF37]/25 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-[#B08A24]">
              <BookText className="w-3.5 h-3.5" />
              All Commentaries
            </p>
            <h2 className="font-display text-lg tracking-[0.04em] truncate">{refLabel}</h2>
            {verseTextPreview && (
              <p className={`font-serif italic text-xs leading-relaxed line-clamp-2 ${muted}`}>
                “{verseTextPreview}”
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close all commentaries"
            className={`p-1.5 shrink-0 ${muted} hover:text-[#D4AF37] cursor-pointer`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress + Filters */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#D4AF37]/20 space-y-2.5">
          {!stats.done ? (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-2 text-[#B08A24]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Checking {stats.checked} of {stats.total || '…'} commentaries
              </span>
              <span className={muted}>{stats.withNotes} with notes</span>
            </div>
          ) : (
            <p className={`text-xs ${muted}`}>
              Checked all {stats.total} applicable commentaries ·{' '}
              <span className="text-[#B08A24] font-medium">{stats.withNotes} with notes</span>
              {noNotesCount > 0 ? ` · ${noNotesCount} without notes` : ''}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterMode('with-notes')}
                className={`px-2.5 py-1 text-xs border transition-colors cursor-pointer touch-manipulation ${
                  filterMode === 'with-notes'
                    ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                    : chipInactive
                }`}
              >
                With Notes ({stats.withNotes})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('fathers')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs border transition-colors cursor-pointer touch-manipulation ${
                  filterMode === 'fathers'
                    ? 'bg-[#8B5A20] border-[#8B5A20] text-[#FAF5E9] font-medium'
                    : isNight
                    ? 'bg-[#1E170D] border-[#C89648]/45 text-[#F3D299] hover:border-[#C89648]'
                    : 'bg-[#FAF2E1] border-[#9B6B2E]/45 text-[#6D4415] hover:border-[#8B5A20]'
                }`}
              >
                <ScrollText className="w-3 h-3 shrink-0" />
                Church Fathers ({stats.fathersWithNotes})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('empty')}
                className={`px-2.5 py-1 text-xs border transition-colors cursor-pointer touch-manipulation ${
                  filterMode === 'empty'
                    ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                    : chipInactive
                }`}
              >
                No Notes ({noNotesCount})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-2.5 py-1 text-xs border transition-colors cursor-pointer touch-manipulation ${
                  filterMode === 'all'
                    ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                    : chipInactive
                }`}
              >
                All ({stats.total})
              </button>
            </div>

            <div className="relative flex-1 min-w-[160px] max-w-[240px]">
              <Search className={`w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 ${muted}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter commentary or text..."
                className={`w-full pl-7 pr-2.5 py-1 text-xs border focus:outline-none focus:border-[#D4AF37] ${cardBg}`}
              />
            </div>
          </div>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {filteredResults.length === 0 ? (
            !stats.done && filterMode === 'with-notes' && !searchQuery.trim() ? (
              <div className={`py-12 flex flex-col items-center justify-center gap-2.5 text-xs ${muted}`}>
                <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" />
                <span>Searching commentaries for {refLabel}...</span>
              </div>
            ) : (
              <div className={`p-6 border text-center space-y-2 ${cardBg}`}>
                <p className={`text-xs sm:text-sm ${muted}`}>
                  {searchQuery.trim()
                    ? `No commentaries match “${searchQuery.trim()}”.`
                    : filterMode === 'with-notes'
                    ? `None of the checked commentaries have a specific note for ${refLabel}.`
                    : 'No commentaries in this category.'}
                </p>
                {filterMode === 'with-notes' && noNotesCount > 0 && !searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => setFilterMode('all')}
                    className="text-xs text-[#B08A24] hover:underline cursor-pointer"
                  >
                    View all {stats.total} checked commentaries
                  </button>
                )}
              </div>
            )
          ) : (
            filteredResults.map((item) => {
              const isDefault = item.commentary.id === preferredCommentaryId;
              const scopeLabel = getCommentaryScopeLabel(item.commentary.scope);
              const isHeritage = isChurchFatherCommentary(item.commentary);
              const traditionBadge = getCommentaryTraditionBadge(item.commentary);

              if (item.status === 'has-notes') {
                const heritageCard = isNight
                  ? 'bg-[#1D160C] border-[#C89648]/45 border-l-4 border-l-[#C89648]'
                  : 'bg-[#FAF2E1] border-[#9B6B2E]/45 border-l-4 border-l-[#8B5A20]';
                const standardCard = `border-l-2 border-l-[#D4AF37] ${cardBg}`;

                return (
                  <article
                    key={item.commentary.id}
                    className={`p-4 border space-y-2.5 ${isHeritage ? heritageCard : standardCard}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        {traditionBadge && (
                          <p
                            className={`mb-1 inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${
                              isNight
                                ? 'bg-[#C89648]/20 text-[#F3D299] border border-[#C89648]/45'
                                : 'bg-[#8B5A20] text-[#FAF5E9]'
                            }`}
                          >
                            <ScrollText className="w-3 h-3 shrink-0" />
                            {traditionBadge}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <h3
                            className={`text-xs sm:text-sm font-semibold tracking-[0.02em] ${
                              isHeritage ? 'font-display' : ''
                            }`}
                          >
                            {item.commentary.name}
                          </h3>
                          <span
                            className={`text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 border ${
                              isNight
                                ? 'border-[#332E26] text-[#A99F8D]'
                                : 'border-[#DFD7C8] text-[#6B6257]'
                            }`}
                          >
                            {scopeLabel}
                          </span>
                        </div>
                        <p className={`mt-0.5 text-[11px] ${muted}`}>
                          {item.commentary.description}
                        </p>
                      </div>

                      {isDefault ? (
                        <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.1em] text-[#B08A24] font-semibold shrink-0">
                          <Check className="w-3.5 h-3.5" />
                          Default
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectDefaultCommentary(item.commentary.id)}
                          className={`px-2.5 py-1 text-[10px] uppercase tracking-[0.08em] border shrink-0 transition-colors cursor-pointer touch-manipulation ${chipInactive}`}
                        >
                          Set Default
                        </button>
                      )}
                    </div>

                    <div className="space-y-2.5 pt-1 border-t border-[#D4AF37]/15">
                      {item.entries.map((entry) => {
                        const rangeLabel =
                          entry.coveredVerses && entry.coveredVerses.length > 1
                            ? `Verses ${entry.coveredVerses[0]}–${entry.coveredVerses[entry.coveredVerses.length - 1]}`
                            : multiVerse
                            ? `Verse ${entry.verse}`
                            : null;
                        return (
                          <div key={`${item.commentary.id}-${entry.verse}`} className="space-y-1">
                            {rangeLabel && (
                              <p className="text-[10px] uppercase tracking-[0.12em] font-semibold text-[#B08A24]">
                                {rangeLabel}
                              </p>
                            )}
                            <p className="text-xs sm:text-[13.5px] leading-[1.72] whitespace-pre-line">
                              {entry.text}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </article>
                );
              }

              return (
                <div
                  key={item.commentary.id}
                  className={`px-4 py-2.5 border flex flex-wrap items-center justify-between gap-2 opacity-80 ${cardBg}`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">
                      {item.commentary.name}{' '}
                      <span className={`font-normal text-[10px] ${muted}`}>· {scopeLabel}</span>
                    </p>
                  </div>
                  {item.status === 'loading' ? (
                    <span className={`inline-flex items-center gap-1.5 text-[11px] ${muted}`}>
                      <Loader2 className="w-3 h-3 animate-spin text-[#D4AF37]" />
                      Checking…
                    </span>
                  ) : (
                    <span className={`text-[11px] ${muted}`}>
                      {item.status === 'offline-miss'
                        ? 'Unavailable offline'
                        : 'No note for this verse'}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
