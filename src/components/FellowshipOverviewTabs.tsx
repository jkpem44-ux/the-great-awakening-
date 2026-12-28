import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  Film,
  Heart,
  History,
  Loader2,
  Users,
} from 'lucide-react';
import {
  FELLOWSHIP_META,
  LEADERSHIP,
  ORIGIN_SECTIONS,
  OUR_IMPACT,
  OUR_VISION,
  WHO_WE_ARE,
} from '../data/fellowshipData';

export type OverviewTabId = 'about' | 'story' | 'leadership' | 'video';

interface FellowshipOverviewTabsProps {
  activeTab: OverviewTabId;
  onTabChange: (tab: OverviewTabId) => void;
  isAdmin: boolean;
  videoStatus: 'idle' | 'loading' | 'done' | 'error';
  videoProgress: number | null;
  videoError: string | null;
  onDownloadVideo: () => void;
}

const OVERVIEW_TABS: Array<{ id: OverviewTabId; label: string; icon: typeof Users }> = [
  { id: 'about', label: 'Who We Are', icon: Users },
  { id: 'story', label: 'Our Story', icon: History },
  { id: 'leadership', label: 'Impact & Leader', icon: Heart },
  { id: 'video', label: 'Welcome Film', icon: Film },
];

export function FellowshipOverviewTabs({
  activeTab,
  onTabChange,
  isAdmin,
  videoStatus,
  videoProgress,
  videoError,
  onDownloadVideo,
}: FellowshipOverviewTabsProps) {
  const [showFullAbout, setShowFullAbout] = useState(false);
  const [expandedStoryIdx, setExpandedStoryIdx] = useState<number>(0);
  const [crestFailed, setCrestFailed] = useState(false);

  // Also switch cleanly if user navigates straight to #about / #story / #leadership / #video
  useEffect(() => {
    const syncFromHash = () => {
      const h = window.location.hash;
      if (h === '#story') onTabChange('story');
      else if (h === '#leadership') onTabChange('leadership');
      else if (h === '#video') onTabChange('video');
      else if (h === '#about') onTabChange('about');
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [onTabChange]);

  return (
    <section
      id="about"
      aria-labelledby="fellowship-hub-title"
      className="bg-[#FAF8F3] text-[#1C1917] py-16 md:py-20 border-t border-[#E4DDD0] scroll-mt-16"
    >
      {/* Hidden anchor markers so every existing section link (#story, #leadership, #video) lands here smoothly */}
      <span id="story" className="block -mt-20 pt-20 pointer-events-none" aria-hidden="true" />
      <span id="leadership" className="block -mt-20 pt-20 pointer-events-none" aria-hidden="true" />
      <span id="video" className="block -mt-20 pt-20 pointer-events-none" aria-hidden="true" />

      <div className="max-w-6xl mx-auto px-6 md:px-10">
        {/* Heading + interactive tab bar */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-7 border-b border-[#D9D1C2]">
          <div>
            <p className="text-xs tracking-[0.14em] text-[#7F5E10]">
              Inside the Fellowship · Explore Our Heart
            </p>
            <h2
              id="fellowship-hub-title"
              className="mt-2 font-display text-2xl md:text-3xl tracking-[0.03em] text-[#1C1917] text-balance"
            >
              Who We Are, Our Story &amp; Welcome Film
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Fellowship sections"
            className="flex flex-wrap gap-1.5"
          >
            {OVERVIEW_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onTabChange(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs tracking-[0.04em] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#1C1917] text-[#FAF5E9] font-medium'
                      : 'bg-[#F3EFE6] text-[#4E463B] border border-[#D9D1C2] hover:border-[#7F5E10] hover:text-[#1C1917]'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#EED486]' : 'text-[#7F5E10]'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab 1: Who We Are & Vision */}
        {activeTab === 'about' && (
          <div className="pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-7 space-y-5">
              <h3 className="font-display text-xl md:text-2xl tracking-[0.03em] text-[#1C1917]">
                {WHO_WE_ARE.heading}
              </h3>
              <p className="text-[15.5px] leading-[1.8] text-[#2B2621]">
                {WHO_WE_ARE.leadParagraph}
              </p>

              {showFullAbout && (
                <div className="space-y-4 text-[15px] leading-[1.8] text-[#2B2621] pt-1">
                  {WHO_WE_ARE.bodyParagraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                  <div className="pt-4 border-t border-[#E4DDD0] space-y-3">
                    <p className="text-xs tracking-[0.12em] text-[#7F5E10]">
                      Our Mandate · {OUR_VISION.reference}
                    </p>
                    <h4 className="font-display text-lg tracking-[0.03em] text-[#1C1917]">
                      {OUR_VISION.heading}
                    </h4>
                    {OUR_VISION.paragraphs.map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => setShowFullAbout((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#7F5E10] hover:text-[#1C1917] underline underline-offset-4 decoration-[#D4AF37]/60 cursor-pointer"
                >
                  <span>{showFullAbout ? 'Show Summary' : 'Read Full Identity & Vision'}</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-150 ${
                      showFullAbout ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => onTabChange('video')}
                  className="inline-flex items-center gap-1.5 text-sm text-[#4E463B] hover:text-[#7F5E10] cursor-pointer"
                >
                  <Film className="w-4 h-4 text-[#7F5E10]" />
                  <span>Watch 4-Min Welcome Film</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#F3EFE6] border border-[#D9D1C2] p-6 sm:p-7 space-y-4">
              <blockquote className="font-serif text-lg md:text-xl italic leading-relaxed text-[#1C1917]">
                “{WHO_WE_ARE.pullQuote}”
              </blockquote>
              <div className="pt-4 border-t border-[#D9D1C2] grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="block text-[#7F5E10] tracking-[0.08em]">Founded</span>
                  <span className="mt-1 block font-medium text-[#1C1917] tabular-nums">
                    {FELLOWSHIP_META.foundedDate}
                  </span>
                </div>
                <div>
                  <span className="block text-[#7F5E10] tracking-[0.08em]">Core Scripture</span>
                  <span className="mt-1 block font-medium text-[#1C1917]">
                    {FELLOWSHIP_META.scriptureRef}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Our Story (Interactive 01 / 02 / 03 Accordion) */}
        {activeTab === 'story' && (
          <div className="pt-8 divide-y divide-[#D9D1C2] border-b border-[#D9D1C2]">
            {ORIGIN_SECTIONS.map((item, idx) => {
              const isOpen = expandedStoryIdx === idx;
              return (
                <div key={item.number} className="py-4">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedStoryIdx(isOpen ? -1 : idx)}
                    className="w-full text-left flex items-center justify-between gap-4 py-2 cursor-pointer group"
                  >
                    <div className="min-w-0">
                      <span className="block text-xs tracking-[0.12em] text-[#7F5E10] tabular-nums">
                        {item.number} · {item.meta}
                      </span>
                      <h3 className="mt-1 font-display text-lg md:text-xl tracking-[0.03em] text-[#1C1917] group-hover:text-[#7F5E10] transition-colors">
                        {item.heading}
                      </h3>
                    </div>
                    <ChevronDown
                      className={`w-5 h-5 text-[#7F5E10] shrink-0 transition-transform duration-150 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="pt-2 pb-3 text-[15px] leading-[1.8] text-[#2B2621] max-w-3xl">
                      {item.body}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Tab 3: Impact & Leadership */}
        {activeTab === 'leadership' && (
          <div className="pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div>
                <p className="text-xs tracking-[0.12em] text-[#7F5E10]">Fruit &amp; Awakening</p>
                <h3 className="mt-1.5 font-display text-xl md:text-2xl tracking-[0.03em] text-[#1C1917]">
                  {OUR_IMPACT.heading}
                </h3>
                <div className="mt-3 space-y-3 text-[15px] leading-[1.78] text-[#2B2621]">
                  {OUR_IMPACT.paragraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                </div>
              </div>

              <div className="pt-5 border-t border-[#D9D1C2]">
                <p className="text-xs tracking-[0.12em] text-[#7F5E10]">{LEADERSHIP.role}</p>
                <h4 className="mt-1 font-display text-xl tracking-[0.03em] text-[#1C1917]">
                  {LEADERSHIP.heading}
                </h4>
                <p className="mt-2.5 text-[15px] leading-[1.78] text-[#2B2621]">{LEADERSHIP.body}</p>
              </div>
            </div>

            <figure className="lg:col-span-5">
              <div className="bg-[#070705] p-5 border border-[#D4AF37]/35 flex items-center justify-center">
                {crestFailed ? (
                  <div className="aspect-square w-full max-w-[300px] flex flex-col items-center justify-center text-center">
                    <span className="font-display text-5xl text-[#D4AF37]">GA</span>
                    <span className="mt-3 text-xs tracking-[0.14em] text-[#EED486]">
                      {FELLOWSHIP_META.leader}
                    </span>
                  </div>
                ) : (
                  <img
                    src={FELLOWSHIP_META.crestImage}
                    alt="The Great Awakening Fellowship official emblem"
                    referrerPolicy="no-referrer"
                    onError={() => setCrestFailed(true)}
                    className="w-full max-w-[320px] h-auto object-contain"
                  />
                )}
              </div>
              <figcaption className="mt-2.5 text-xs italic text-[#6B6257] text-center">
                {FELLOWSHIP_META.fullTitle} · {LEADERSHIP.name}
              </figcaption>
            </figure>
          </div>
        )}

        {/* Tab 4: Welcome Film */}
        {activeTab === 'video' && (
          <div className="pt-8 max-w-4xl mx-auto">
            <div className="bg-[#070705] p-2 sm:p-3 border border-[#D4AF37]/35">
              <video
                src={FELLOWSHIP_META.introVideoUrl}
                poster={FELLOWSHIP_META.introVideoPoster}
                controls
                controlsList={isAdmin ? undefined : 'nodownload'}
                playsInline
                preload="metadata"
                className="w-full aspect-video bg-black block"
              >
                Your browser does not support embedded video playback.
              </video>
            </div>
            <p className="mt-3 text-center text-xs text-[#575049]">
              A 4-minute introduction to our fellowship, vision, weekly gatherings, and testimonies.
            </p>

            {isAdmin && (
              <div className="mt-4 pt-4 border-t border-[#D9D1C2] flex flex-col sm:flex-row items-center justify-between gap-3">
                <span className="text-xs text-[#6B6257]">
                  Admin Only · HD 720p · 4 min 10 sec · 11.5 MB MP4
                </span>
                <button
                  type="button"
                  onClick={onDownloadVideo}
                  disabled={videoStatus === 'loading'}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#1C1917] text-[#FAF5E9] hover:bg-[#322D28] disabled:opacity-70 cursor-pointer"
                >
                  {videoStatus === 'loading' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      {videoProgress !== null
                        ? `Downloading (${videoProgress}%)...`
                        : 'Downloading...'}
                    </>
                  ) : videoStatus === 'done' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#EED486]" />
                      Video Downloaded
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5 text-[#EED486]" />
                      Download Welcome Video (MP4)
                    </>
                  )}
                </button>
              </div>
            )}

            {isAdmin && videoStatus === 'error' && videoError && (
              <p role="alert" className="mt-2 text-xs text-[#9A3412] text-center">
                {videoError}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
