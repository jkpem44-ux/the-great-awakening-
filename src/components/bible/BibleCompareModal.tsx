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
}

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
}: BibleCompareModalProps) {
  const defaultCompareId = primaryVersion.id === 'KJV' ? 'BSB' : 'KJV';
  const [compareVersionId, setCompareVersionId] = useState(defaultCompareId);
  const [versionSearch, setVersionSearch] = useState('');
  const [compareText, setCompareText] = useState('');
  const [compareSourceLabel, setCompareSourceLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCompareVersionId((curr) =>
      curr === primaryVersion.id ? (primaryVersion.id === 'KJV' ? 'BSB' : 'KJV') : curr
    );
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
  }, [open, primaryVersion.id, onClose]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setCompareText('');
    setCompareSourceLabel(null);
    void fetchVerseSnippetWithMeta(compareVersionId, book, chapter, startVerse, endVerse)
      .then((res) => {
        if (!active) return;
        setCompareText(
          res.text ||
            (typeof navigator !== 'undefined' && !navigator.onLine
              ? 'Not saved offline yet. Open Books → Offline Bible Library to save the Bible offline.'
              : 'This passage is not available in the selected version.')
        );
        setCompareSourceLabel(res.isOfflineFallback ? res.sourceLabel : null);
      })
      .catch(() => {
        if (!active) return;
        setCompareText('Could not load this version right now. Check your connection or try another.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, compareVersionId, book, chapter, startVerse, endVerse]);

  const filteredVersions = useMemo(() => {
    const q = versionSearch.trim().toLowerCase();
    return BIBLE_VERSIONS.filter(
      (v) =>
        !q ||
        v.shortName.toLowerCase().includes(q) ||
        v.name.toLowerCase().includes(q)
    );
  }, [versionSearch]);

  if (!open) return null;

  const compareMeta = getBibleVersion(compareVersionId);
  const refLabel =
    endVerse && endVerse > startVerse
      ? `${book} ${chapter}:${startVerse}–${endVerse}`
      : `${book} ${chapter}:${startVerse}`;

  const modalBg = isNight
    ? 'bg-[#12100C] border-[#D4AF37]/45 text-[#F1EAE0]'
    : 'bg-[#FAF8F3] border-[#D4AF37]/55 text-[#1C1917]';
  const cardBg = isNight ? 'bg-[#1A1711] border-[#2E2921]' : 'bg-white border-[#DFD7C8]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Compare versions for ${refLabel}`}
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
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

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Side-by-side cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 border space-y-2 ${cardBg}`}>
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#B08A24]">
                {primaryVersion.shortName} · Current
              </p>
              <p className="font-serif text-[15px] leading-[1.8]">{primaryText}</p>
            </div>

            <div className={`p-4 border border-l-2 border-l-[#D4AF37] space-y-2 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#B08A24]">
                  {compareMeta.shortName} · Compare
                </p>
                {compareSourceLabel && (
                  <span className={`text-[10px] ${muted}`}>Showing {compareSourceLabel}</span>
                )}
              </div>
              {loading ? (
                <div className={`py-4 flex items-center gap-2 text-xs ${muted}`}>
                  <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                  <span>Loading {compareMeta.shortName}...</span>
                </div>
              ) : (
                <p className="font-serif text-[15px] leading-[1.8]">{compareText}</p>
              )}
            </div>
          </div>

          {/* Quick switcher across all 32 free translations */}
          <div className="space-y-2 pt-2 border-t border-[#D4AF37]/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={`text-[10px] uppercase tracking-[0.14em] ${muted}`}>
                Pick Version to Compare ({BIBLE_VERSIONS.length})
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
            <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
              {filteredVersions.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setCompareVersionId(v.id)}
                  title={v.name}
                  className={`px-2.5 py-1 text-xs border transition-colors cursor-pointer ${
                    compareVersionId === v.id
                      ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                      : `${cardBg} hover:border-[#D4AF37]`
                  }`}
                >
                  {v.shortName}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
