import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Loader2,
  PenLine,
  ShieldCheck,
  X,
} from 'lucide-react';
import { TESTIMONIES, type TestimonyItem } from '../data/fellowshipData';
import {
  deriveExcerpt,
  splitTestimonyParagraphs,
  type TestimonyRecord,
} from '../lib/testimoniesService';
import { acquireBodyScrollLock } from '../utils/bodyScrollLock';
import { useOverlayHistoryStep } from '../utils/backNavigation';

interface TestimoniesSectionProps {
  approvedTestimonies: TestimonyRecord[];
  loadingCommunity: boolean;
  isAdmin: boolean;
  onOpenSubmit: () => void;
  onOpenAdmin: () => void;
}

type TestimonyFilter = 'all' | 'founding' | 'impact';

function formatRecordedDate(ts: { toDate: () => Date } | null | undefined): string | undefined {
  if (!ts) return undefined;
  try {
    return ts.toDate().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return undefined;
  }
}

export function TestimoniesSection({
  approvedTestimonies,
  loadingCommunity,
  isAdmin,
  onOpenSubmit,
  onOpenAdmin,
}: TestimoniesSectionProps) {
  const [filter, setFilter] = useState<TestimonyFilter>('all');
  const [openId, setOpenId] = useState<string | null>(null);

  const communityTestimonies: TestimonyItem[] = useMemo(
    () =>
      approvedTestimonies.map((record, index) => ({
        id: `community-${record.id}`,
        number: String(index + 1).padStart(2, '0'),
        name: record.name,
        role: record.role || 'Fellowship Member',
        excerpt: deriveExcerpt(record.body, record.excerpt),
        paragraphs: splitTestimonyParagraphs(record.body),
        photoUrl: record.photoUrl || undefined,
        isCommunity: true,
        recordedDate: formatRecordedDate(record.createdAt),
      })),
    [approvedTestimonies]
  );

  const visibleItems: TestimonyItem[] = useMemo(() => {
    if (filter === 'founding') return TESTIMONIES;
    if (filter === 'impact') return communityTestimonies;
    return [...TESTIMONIES, ...communityTestimonies];
  }, [filter, communityTestimonies]);

  const activeIndex = openId ? visibleItems.findIndex((t) => t.id === openId) : -1;
  const activeItem = activeIndex >= 0 ? visibleItems[activeIndex] : null;

  useOverlayHistoryStep(Boolean(activeItem));

  useEffect(() => {
    if (!activeItem) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenId(null);
      else if (e.key === 'ArrowRight' && visibleItems.length > 1) {
        setOpenId(visibleItems[(activeIndex + 1) % visibleItems.length].id);
      } else if (e.key === 'ArrowLeft' && visibleItems.length > 1) {
        setOpenId(visibleItems[(activeIndex - 1 + visibleItems.length) % visibleItems.length].id);
      }
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      setOpenId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [activeItem, activeIndex, visibleItems]);

  return (
    <section
      id="testimonies"
      className="bg-[#F3EFE6] text-[#1C1917] py-10 md:py-12 border-t border-[#E4DDD0] scroll-mt-16"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-10">
        {/* Compact header + filter tabs */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#D9D1C2]">
          <div className="max-w-xl">
            <p className="text-xs tracking-[0.14em] text-[#7F5E10]">
              Living Witnesses · Tap Any Story to Read
            </p>
            <h2 className="mt-2 font-display text-2xl md:text-3xl tracking-[0.03em] text-[#1C1917] text-balance">
              Testimonies &amp; Lives Impacted
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Filter testimonies"
            className="flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              onClick={() => setFilter('all')}
              className={`px-3.5 py-2 text-xs tracking-[0.04em] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === 'all'
                  ? 'bg-[#1C1917] text-[#FAF8F3] font-medium'
                  : 'bg-[#FAF8F3] text-[#575049] border border-[#D9D1C2] hover:border-[#7F5E10]'
              }`}
            >
              All ({TESTIMONIES.length + communityTestimonies.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'founding'}
              onClick={() => setFilter('founding')}
              className={`px-3.5 py-2 text-xs tracking-[0.04em] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === 'founding'
                  ? 'bg-[#1C1917] text-[#FAF8F3] font-medium'
                  : 'bg-[#FAF8F3] text-[#575049] border border-[#D9D1C2] hover:border-[#7F5E10]'
              }`}
            >
              Founding ({TESTIMONIES.length})
            </button>
            {communityTestimonies.length > 0 && (
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'impact'}
                onClick={() => setFilter('impact')}
                className={`px-3.5 py-2 text-xs tracking-[0.04em] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === 'impact'
                    ? 'bg-[#7F5E10] text-[#FAF8F3] font-medium'
                    : 'bg-[#FAF8F3] text-[#7F5E10] border border-[#D4AF37]/50 hover:border-[#7F5E10]'
                }`}
              >
                Lives Impacted ({communityTestimonies.length})
              </button>
            )}
            {loadingCommunity && (
              <span className="inline-flex items-center gap-1.5 px-2 text-xs text-[#7A7063]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Loading...
              </span>
            )}
          </div>
        </div>

        {/* Interactive compact card grid */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {visibleItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setOpenId(item.id)}
              className="group text-left bg-[#FAF8F3] border border-[#D9D1C2] hover:border-[#7F5E10] p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  {item.photoUrl && (
                    <img
                      src={item.photoUrl}
                      alt={item.name}
                      className="w-11 h-11 object-cover border border-[#D4AF37]/45 shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <h3 className="font-display text-lg tracking-[0.03em] text-[#1C1917] group-hover:text-[#7F5E10] transition-colors truncate">
                      {item.name}
                    </h3>
                    <p className="text-[11px] tracking-[0.05em] text-[#6B6257] truncate">
                      {item.role}
                      {item.isCommunity ? ' · Lives Impacted' : ` · Story ${item.number}`}
                    </p>
                  </div>
                </div>

                <p className="text-sm italic leading-relaxed text-[#3F3A34] line-clamp-3">
                  “{item.excerpt}”
                </p>
              </div>

              <span className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.04em] text-[#7F5E10] group-hover:text-[#1C1917] transition-colors">
                <span>Read Full Story</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </span>
            </button>
          ))}
        </div>

        {/* Compact Record Your Testimony bar */}
        <div className="mt-5 bg-[#FAF8F3] border border-[#D4AF37]/45 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-lg tracking-[0.03em] text-[#1C1917]">
              Has God touched your life in the fellowship?
            </h3>
            <p className="mt-0.5 text-sm text-[#575049]">
              Share your story for our <span className="text-[#1C1917]">Lives Impacted</span>{' '}
              collection.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenSubmit}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium tracking-[0.04em] bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors whitespace-nowrap cursor-pointer"
            >
              <PenLine className="w-4 h-4 text-[#D4AF37]" />
              <span>Record Testimony</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-[#575049] hover:text-[#1C1917] cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#7F5E10]" />
                <span>Admin Desk</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Full Unabridged Testimony Reader Modal */}
      {activeItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Testimony from ${activeItem.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpenId(null);
          }}
          className="fixed inset-0 z-50 bg-[#050504]/85 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col bg-[#FAF8F3] text-[#1C1917] border border-[#D4AF37]/50 shadow-2xl overflow-hidden">
            <div className="bg-[#0B0A08] text-[#FAF5E9] px-6 py-4 flex items-center justify-between gap-4 border-b border-[#D4AF37]/25">
              <div className="flex items-center gap-3 min-w-0">
                {activeItem.photoUrl && (
                  <img
                    src={activeItem.photoUrl}
                    alt={activeItem.name}
                    className="w-11 h-11 object-cover border border-[#D4AF37]/50 shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <p className="text-[11px] tracking-[0.14em] text-[#D4AF37] tabular-nums">
                    {activeItem.isCommunity
                      ? `Lives Impacted · ${activeItem.number}`
                      : `Founding Testimony · ${activeItem.number}`}
                  </p>
                  <h3 className="font-display text-lg sm:text-xl tracking-[0.04em] truncate">
                    {activeItem.name}
                  </h3>
                  <p className="text-xs text-[#CFC7B6] truncate">
                    {activeItem.role}
                    {activeItem.recordedDate ? ` · ${activeItem.recordedDate}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpenId(null)}
                aria-label="Close testimony"
                className="p-1.5 text-[#CFC7B6] hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 space-y-4">
              {activeItem.excerpt && (
                <blockquote className="pb-4 border-b border-[#D9D1C2] font-serif text-lg italic leading-relaxed text-[#4A443D]">
                  “{activeItem.excerpt}”
                </blockquote>
              )}
              <div className="space-y-4 text-[15.5px] leading-[1.82] text-[#2B2621]">
                {activeItem.paragraphs.map((p, idx) => (
                  <p key={idx} className={idx === 0 ? 'editorial-dropcap' : ''}>
                    {p}
                  </p>
                ))}
              </div>
            </div>

            {visibleItems.length > 1 && (
              <div className="px-6 py-3.5 bg-[#F3EFE6] border-t border-[#D9D1C2] flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setOpenId(
                      visibleItems[(activeIndex - 1 + visibleItems.length) % visibleItems.length].id
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1C1917] hover:text-[#7F5E10] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous Story</span>
                </button>
                <span className="text-xs text-[#6B6257] tabular-nums">
                  {activeIndex + 1} / {visibleItems.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setOpenId(visibleItems[(activeIndex + 1) % visibleItems.length].id)
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1C1917] hover:text-[#7F5E10] cursor-pointer"
                >
                  <span>Next Story</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
