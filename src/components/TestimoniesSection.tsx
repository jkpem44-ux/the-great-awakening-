import { useMemo, useState } from 'react';
import { ArrowRight, Loader2, PenLine, ShieldCheck } from 'lucide-react';
import { TESTIMONIES, type TestimonyItem } from '../data/fellowshipData';
import {
  deriveExcerpt,
  splitTestimonyParagraphs,
  type TestimonyRecord,
} from '../lib/testimoniesService';

interface TestimoniesSectionProps {
  approvedTestimonies: TestimonyRecord[];
  loadingCommunity: boolean;
  isAdmin: boolean;
  onOpenSubmit: () => void;
  onOpenAdmin: () => void;
}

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
  const [activeId, setActiveId] = useState<string>('all');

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

  const allTestimonies: TestimonyItem[] = useMemo(
    () => [...TESTIMONIES, ...communityTestimonies],
    [communityTestimonies]
  );

  const effectiveActiveId =
    activeId === 'all' ||
    activeId === 'group-founding' ||
    (activeId === 'group-impact' && communityTestimonies.length > 0) ||
    allTestimonies.some((t) => t.id === activeId)
      ? activeId
      : 'all';

  const renderTestimonyArticle = (item: TestimonyItem) => (
    <article
      key={item.id}
      className="py-12 md:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start"
    >
      <div className="lg:col-span-4 lg:sticky lg:top-24">
        <p className="text-xs tracking-[0.12em] text-[#7F5E10] tabular-nums">
          {item.isCommunity ? `Impact Story ${item.number}` : `Testimony ${item.number}`}
          {item.isCommunity && (
            <span className="text-[#6B6257] tracking-[0.06em]"> · Beyond the Beginning</span>
          )}
        </p>

        <div className="mt-3 flex items-center gap-4">
          {item.photoUrl && (
            <img
              src={item.photoUrl}
              alt={item.name}
              className="w-16 h-16 object-cover border border-[#D4AF37]/45 shrink-0"
            />
          )}
          <div className="min-w-0">
            <h3 className="font-display text-2xl tracking-[0.03em] text-[#1C1917] break-words">
              {item.name}
            </h3>
            <p className="mt-1 text-xs tracking-[0.06em] text-[#6B6257]">{item.role}</p>
            {item.recordedDate && (
              <p className="mt-1 text-[11px] tracking-[0.05em] text-[#7F5E10] tabular-nums">
                Recorded {item.recordedDate}
              </p>
            )}
          </div>
        </div>

        {item.excerpt && (
          <blockquote className="mt-6 pt-5 border-t border-[#D9D1C2] text-sm italic leading-relaxed text-[#4A443D]">
            “{item.excerpt}”
          </blockquote>
        )}
      </div>

      <div className="lg:col-span-8 max-w-2xl space-y-5 text-[15.5px] md:text-base leading-[1.82] text-[#2B2621]">
        {item.paragraphs.map((paragraph, idx) => (
          <p key={idx} className={idx === 0 ? 'editorial-dropcap' : ''}>
            {paragraph}
          </p>
        ))}
      </div>
    </article>
  );

  const renderImpactGroup = (items: TestimonyItem[]) => (
    <div className="mt-14 bg-[#FAF8F3] border border-[#D4AF37]/35 px-6 sm:px-10 md:px-12 py-12 md:py-14">
      <div className="max-w-2xl pb-8 border-b border-[#D9D1C2]">
        <p className="text-xs tracking-[0.16em] uppercase text-[#7F5E10]">
          Beyond the Beginning · Ongoing Impact
        </p>
        <h3 className="mt-3 font-display text-2xl md:text-3xl tracking-[0.03em] text-[#1C1917] text-balance">
          Lives Impacted Through the Fellowship
        </h3>
        <p className="mt-3 text-[15px] leading-relaxed text-[#575049]">
          Separate from our six founding testimonies, these accounts come from brothers and
          sisters touched by The Great Awakening Fellowship as the ministry has grown — reviewed
          and approved by our leadership before appearing here.
        </p>
      </div>

      <div className="divide-y divide-[#E4DDD0]">
        {items.map((item) => renderTestimonyArticle(item))}
      </div>
    </div>
  );

  const showFoundingGroup = effectiveActiveId === 'all' || effectiveActiveId === 'group-founding';
  const showImpactGroup =
    communityTestimonies.length > 0 &&
    (effectiveActiveId === 'all' || effectiveActiveId === 'group-impact');
  const selectedSingle = allTestimonies.find((t) => t.id === effectiveActiveId) ?? null;

  return (
    <section
      id="testimonies"
      className="bg-[#F3EFE6] text-[#1C1917] py-20 md:py-28 border-t border-[#E4DDD0] scroll-mt-16"
    >
      <div className="max-w-6xl mx-auto px-6 md:px-10">
        <div className="max-w-2xl">
          <p className="text-xs tracking-[0.14em] text-[#7F5E10]">
            Chapter Five · Living Witnesses
          </p>
          <h2 className="mt-4 font-display text-3xl md:text-4xl tracking-[0.03em] text-[#1C1917] leading-tight text-balance">
            Testimonies and Impact Made So Far
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-[#575049]">
            Unabridged accounts from our leader and founding fellowship members — followed by a
            separate collection of stories from lives impacted as the fellowship continues to grow.
          </p>
        </div>

        {/* Interactive testimony selector */}
        <div
          role="tablist"
          aria-label="Select testimony"
          className="mt-10 flex flex-wrap items-center gap-2 pb-6 border-b border-[#D9D1C2]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={effectiveActiveId === 'all'}
            onClick={() => setActiveId('all')}
            className={`px-3.5 py-2 text-xs tracking-[0.04em] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              effectiveActiveId === 'all'
                ? 'bg-[#1C1917] text-[#FAF8F3] font-medium'
                : 'text-[#575049] hover:text-[#1C1917] border border-[#D9D1C2] hover:border-[#7F5E10]/50'
            }`}
          >
            All ({allTestimonies.length})
          </button>

          {communityTestimonies.length > 0 && (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveActiveId === 'group-founding'}
                onClick={() => setActiveId('group-founding')}
                className={`px-3.5 py-2 text-xs tracking-[0.04em] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveActiveId === 'group-founding'
                    ? 'bg-[#1C1917] text-[#FAF8F3] font-medium'
                    : 'text-[#575049] hover:text-[#1C1917] border border-[#D9D1C2] hover:border-[#7F5E10]/50'
                }`}
              >
                Founding Six ({TESTIMONIES.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveActiveId === 'group-impact'}
                onClick={() => setActiveId('group-impact')}
                className={`px-3.5 py-2 text-xs tracking-[0.04em] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  effectiveActiveId === 'group-impact'
                    ? 'bg-[#7F5E10] text-[#FAF8F3] font-medium'
                    : 'text-[#7F5E10] hover:text-[#1C1917] border border-[#D4AF37]/50 hover:border-[#7F5E10]'
                }`}
              >
                Lives Impacted ({communityTestimonies.length})
              </button>
              <span aria-hidden="true" className="hidden sm:inline-block h-5 w-px bg-[#D9D1C2] mx-1" />
            </>
          )}

          {TESTIMONIES.map((t) => {
            const active = effectiveActiveId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveId(t.id)}
                className={`px-3.5 py-2 text-xs tracking-[0.04em] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1C1917] text-[#FAF8F3] font-medium'
                    : 'text-[#575049] hover:text-[#1C1917] border border-[#D9D1C2] hover:border-[#7F5E10]/50'
                }`}
              >
                {t.number}. {t.name}
              </button>
            );
          })}

          {loadingCommunity && (
            <span className="inline-flex items-center gap-1.5 px-2 text-xs text-[#7A7063]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Loading more...
            </span>
          )}
        </div>

        {/* Anthology list */}
        {selectedSingle ? (
          selectedSingle.isCommunity ? (
            renderImpactGroup([selectedSingle])
          ) : (
            <div className="divide-y divide-[#D9D1C2]">
              {renderTestimonyArticle(selectedSingle)}
            </div>
          )
        ) : (
          <>
            {showFoundingGroup && (
              <div>
                <div className="pt-8 pb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs tracking-[0.14em] uppercase text-[#6B6257]">
                    From the Beginning · Founding Witnesses
                  </p>
                  <span className="text-xs text-[#7A7063] tabular-nums">
                    Testimonies 01 – {String(TESTIMONIES.length).padStart(2, '0')}
                  </span>
                </div>
                <div className="divide-y divide-[#D9D1C2]">
                  {TESTIMONIES.map((item) => renderTestimonyArticle(item))}
                </div>
              </div>
            )}

            {showImpactGroup && renderImpactGroup(communityTestimonies)}
          </>
        )}

        {/* Dedicated invitation card below testimonies — takes visitors to the separate Record Testimony page */}
        <div className="mt-12 bg-[#FAF8F3] border border-[#D4AF37]/45 p-7 sm:p-10 md:p-12">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div className="max-w-xl">
              <p className="text-xs tracking-[0.14em] uppercase text-[#7F5E10]">
                Add Your Voice · Lives Impacted
              </p>
              <h3 className="mt-3 font-display text-2xl sm:text-3xl tracking-[0.03em] text-[#1C1917] leading-snug text-balance">
                Record Your Own Testimony
              </h3>
              <p className="mt-3 text-[15px] leading-relaxed text-[#575049]">
                Has the Lord touched your life through The Great Awakening Fellowship? Share your
                story with the family and appear in our separate{' '}
                <span className="text-[#1C1917]">Lives Impacted</span> collection.
              </p>
            </div>

            <div className="flex flex-col items-start lg:items-end gap-3 shrink-0">
              <button
                type="button"
                onClick={onOpenSubmit}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 text-sm font-medium tracking-[0.05em] bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors whitespace-nowrap cursor-pointer"
              >
                <PenLine className="w-4 h-4 text-[#D4AF37]" />
                Record Your Testimony
                <ArrowRight className="w-4 h-4 text-[#D4AF37]" />
              </button>
            </div>
          </div>

          {isAdmin && (
            <div className="mt-8 pt-5 border-t border-[#E4DDD0] flex items-center justify-end text-xs">
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 text-[#575049] hover:text-[#1C1917] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#7F5E10]" />
                Admin Desk
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
