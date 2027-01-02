import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Loader2, Search, X } from 'lucide-react';
import {
  BIBLE_VERSIONS,
  getBibleVersion,
  type BibleVersionConfig,
} from '../../data/bibleVersions';
import { fetchVerseSnippetWithMeta } from '../../utils/bibleService';
import { acquireBodyScrollLock } from '../../utils/bodyScrollLock';

interface BibleCompareModalProps {
  open: boolean;
  book: string;
  chapter: number;
  startVerse: number;
  endVerse?: number;
  primaryVersion: BibleVersionConfig;
  primaryText: string;
  isNight: boolean;
  onClose: () => void;
  onSelectVersionChapter?: (versionId: string) => void;
}

interface CompareEntryState {
  loading: boolean;
  text: string;
  sourceLabel: string | null;
}

const DEFAULT_COMPARE_ORDER = ['BSB', 'KJV', 'WEB', 'ASV', 'NET', 'LEB', 'YLT'];

export function BibleCompareModal({
  open,
  book,
  chapter,
  startVerse,
  endVerse,
  primaryVersion,
  primaryText,
  isNight,
  onClose,
  onSelectVersionChapter,
}: BibleCompareModalProps) {
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
  const [versionSearch, setVersionSearch] = useState('');
  const [entries, setEntries] = useState<Record<string, CompareEntryState>>({});

  // Seed default set of popular alternate translations whenever modal opens
  useEffect(() => {
    if (!open) return;
    const defaults = DEFAULT_COMPARE_ORDER.filter((id) => id !== primaryVersion.id).slice(0, 4);
    setSelectedCompareIds(defaults);
    setVersionSearch('');
    setEntries({});
  }, [open, primaryVersion.id, book, chapter, startVerse, endVerse]);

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

  // Fetch any requested compare versions that aren't loaded yet
  useEffect(() => {
    if (!open || selectedCompareIds.length === 0) return;
    let active = true;

    const toFetch = selectedCompareIds.filter((id) => !entries[id]);
    if (toFetch.length === 0) return;

    setEntries((prev) => {
      const next = { ...prev };
      for (const id of toFetch) {
        next[id] = { loading: true, text: '', sourceLabel: null };
      }
      return next;
    });

    for (const id of toFetch) {
      void fetchVerseSnippetWithMeta(id, book, chapter, startVerse, endVerse)
        .then((res) => {
          if (!active) return;
          setEntries((prev) => ({
            ...prev,
            [id]: {
              loading: false,
              text:
                res.text ||
                (typeof navigator !== 'undefined' && !navigator.onLine
                  ? 'Not saved offline yet.'
                  : 'Not available in this version.'),
              sourceLabel: res.isOfflineFallback ? res.sourceLabel : null,
            },
          }));
        })
        .catch(() => {
          if (!active) return;
          setEntries((prev) => ({
            ...prev,
            [id]: {
              loading: false,
              text: 'Could not load this version right now.',
              sourceLabel: null,
            },
          }));
        });
    }

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selectedCompareIds, book, chapter, startVerse, endVerse]);

  const filteredVersions = useMemo(() => {
    const q = versionSearch.trim().toLowerCase();
    return BIBLE_VERSIONS.filter(
      (v) =>
        v.id !== primaryVersion.id &&
        (!q ||
          v.shortName.toLowerCase().includes(q) ||
          v.name.toLowerCase().includes(q))
    );
  }, [versionSearch, primaryVersion.id]);

  if (!open) return null;

  const refLabel =
    endVerse && endVerse > startVerse
      ? `${book} ${chapter}:${startVerse}–${endVerse}`
      : `${book} ${chapter}:${startVerse}`;

  const modalBg = isNight
    ? 'bg-[#12100C] border-[#D4AF37]/45 text-[#F1EAE0]'
    : 'bg-[#FAF8F3] border-[#D4AF37]/55 text-[#1C1917]';
  const cardBg = isNight ? 'bg-[#1A1711] border-[#2E2921]' : 'bg-white border-[#DFD7C8]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';

  const handleToggleChip = (verId: string) => {
    setSelectedCompareIds((prev) => {
      if (prev.includes(verId)) {
        // Keep at least one comparison visible if possible
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== verId);
      }
      return [verId, ...prev];
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Compare versions for ${refLabel}`}
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-2xl max-h-[90dvh] flex flex-col border shadow-2xl ${modalBg}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#D4AF37]/25 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-[#B08A24]">
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Compare Translations
            </p>
            <h2 className="mt-0.5 font-display text-lg tracking-[0.04em] truncate">{refLabel}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close compare modal"
            className={`p-1.5 ${muted} hover:text-[#D4AF37] cursor-pointer`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Quick switcher across all 32 free translations */}
          <div className="space-y-2 pb-3 border-b border-[#D4AF37]/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={`text-[10px] uppercase tracking-[0.14em] ${muted}`}>
                Versions ({BIBLE_VERSIONS.length - 1})
              </p>
              <div className="relative">
                <Search className={`w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 ${muted}`} />
                <input
                  type="text"
                  value={versionSearch}
                  onChange={(e) => setVersionSearch(e.target.value)}
                  placeholder="Filter version..."
                  className={`pl-7 pr-2.5 py-1 text-xs border focus:outline-none focus:border-[#D4AF37] ${cardBg}`}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              {filteredVersions.map((v) => {
                const picked = selectedCompareIds.includes(v.id);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handleToggleChip(v.id)}
                    title={v.name}
                    className={`px-2.5 py-1 text-xs border transition-colors cursor-pointer touch-manipulation ${
                      picked
                        ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                        : `${cardBg} hover:border-[#D4AF37]`
                    }`}
                  >
                    {v.shortName}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Current version card */}
          <div className={`p-4 border space-y-1.5 ${cardBg}`}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#B08A24]">
              {primaryVersion.shortName} · Current
            </p>
            <p className="font-serif text-[15px] leading-[1.75]">{primaryText}</p>
          </div>

          {/* Tappable comparison readings */}
          <div className="space-y-3">
            {selectedCompareIds.map((verId) => {
              const meta = getBibleVersion(verId);
              const entry = entries[verId];
              const isLoading = !entry || entry.loading;
              const isSelectable = Boolean(onSelectVersionChapter) && !isLoading;

              return (
                <button
                  key={verId}
                  type="button"
                  disabled={!isSelectable}
                  onClick={() => {
                    if (onSelectVersionChapter) onSelectVersionChapter(meta.id);
                  }}
                  className={`w-full text-left p-4 border border-l-2 border-l-[#D4AF37] space-y-1.5 transition-colors touch-manipulation ${cardBg} ${
                    isSelectable
                      ? 'cursor-pointer hover:border-[#D4AF37] focus:outline-none focus:border-[#D4AF37]'
                      : 'cursor-default'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#B08A24]">
                      {meta.shortName} <span className={`font-normal normal-case tracking-normal ${muted}`}>· {meta.name}</span>
                    </p>
                    {entry?.sourceLabel && (
                      <span className={`text-[10px] ${muted}`}>{entry.sourceLabel}</span>
                    )}
                  </div>
                  {isLoading ? (
                    <div className={`py-2 flex items-center gap-2 text-xs ${muted}`}>
                      <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                      <span>Loading {meta.shortName}...</span>
                    </div>
                  ) : (
                    <p className="font-serif text-[15px] leading-[1.75]">{entry.text}</p>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
