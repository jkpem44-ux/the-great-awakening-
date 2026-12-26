import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  HeartHandshake,
  ImageDown,
  Loader2,
  Lock,
  MessageCircle,
  Share2,
  X,
} from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import {
  BIBLE_VERSIONS,
  buildBibleGatewayUrl,
  getDailyScriptureForOffset,
} from '../data/dailyVerses';
import {
  downloadScriptureImage,
  shareOrDownloadScriptureImage,
} from '../utils/renderScriptureImage';
import bgMon from '../assets/images/scripture_bg_mon_1798319704344.jpg';
import bgTue from '../assets/images/scripture_bg_tue_1798319705030.jpg';
import bgWed from '../assets/images/scripture_bg_wed_1798319705492.jpg';
import bgThu from '../assets/images/scripture_bg_thu_1798319706900.jpg';
import bgFri from '../assets/images/scripture_bg_fri_1798319706708.jpg';
import bgSat from '../assets/images/scripture_bg_sat_1798319706491.jpg';

const OFFICIAL_SITE_URL = 'https://the-great-awakening.fellowship-c.workers.dev';

interface DailyScripturePageProps {
  isAdmin: boolean;
  onBack: () => void;
  onOpenPrayerRequest: () => void;
}

interface DailyBackdropConfig {
  dayName: string;
  image?: string;
  isEmblemSanctuary?: boolean;
  scrimClass: string;
}

// 7 distinct weekly backdrops keyed by Sunday(0) – Saturday(6) so every backdrop is used once per week.
const WEEKLY_BACKDROPS: Record<number, DailyBackdropConfig> = {
  0: {
    dayName: 'Sunday',
    isEmblemSanctuary: true,
    scrimClass:
      'bg-[radial-gradient(circle_at_center,rgba(212,175,55,0.12)_0%,rgba(7,7,5,0.72)_58%,rgba(5,5,4,0.92)_100%)]',
  },
  1: {
    dayName: 'Monday',
    image: bgMon,
    scrimClass: 'bg-gradient-to-b from-[#070705]/70 via-[#070705]/52 to-[#070705]/82',
  },
  2: {
    dayName: 'Tuesday',
    image: bgTue,
    scrimClass: 'bg-gradient-to-b from-[#07090F]/72 via-[#07090F]/56 to-[#070705]/84',
  },
  3: {
    dayName: 'Wednesday',
    image: bgWed,
    scrimClass: 'bg-gradient-to-b from-[#0A0806]/68 via-[#0A0806]/58 to-[#070705]/84',
  },
  4: {
    dayName: 'Thursday',
    image: bgThu,
    scrimClass: 'bg-gradient-to-b from-[#070705]/72 via-[#070705]/52 to-[#070705]/78',
  },
  5: {
    dayName: 'Friday',
    image: bgFri,
    scrimClass: 'bg-gradient-to-b from-[#080A0A]/72 via-[#080A0A]/58 to-[#070705]/84',
  },
  6: {
    dayName: 'Saturday',
    image: bgSat,
    scrimClass: 'bg-gradient-to-b from-[#080807]/72 via-[#080807]/58 to-[#070705]/84',
  },
};

export function DailyScripturePage({
  isAdmin,
  onBack,
  onOpenPrayerRequest,
}: DailyScripturePageProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [adminOffset, setAdminOffset] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [imageFeedback, setImageFeedback] = useState<string | null>(null);
  const [iosPreview, setIosPreview] = useState<{ url: string; filename: string } | null>(null);

  useEffect(() => {
    return () => {
      if (iosPreview?.url) {
        URL.revokeObjectURL(iosPreview.url);
      }
    };
  }, [iosPreview]);

  // Automatically refresh if the page stays open past midnight (Africa/Kampala)
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  // Immediately reset to today if user is not an admin (e.g. signs out)
  useEffect(() => {
    if (!isAdmin && adminOffset !== 0) {
      setAdminOffset(0);
    }
  }, [isAdmin, adminOffset]);

  const effectiveOffset = isAdmin ? Math.min(0, adminOffset) : 0;

  const { verse, formattedDate, weekday } = useMemo(
    () => getDailyScriptureForOffset(now, effectiveOffset),
    [now, effectiveOffset]
  );

  const backdrop = WEEKLY_BACKDROPS[weekday] ?? WEEKLY_BACKDROPS[0];

  // Always advertise our official public website link
  const homeUrl = useMemo(() => {
    if (
      typeof window !== 'undefined' &&
      !window.location.origin.startsWith('http://localhost') &&
      !window.location.origin.startsWith('http://127.') &&
      !window.location.hostname.endsWith('.run.app')
    ) {
      return `${window.location.origin}${window.location.pathname}`;
    }
    return `${OFFICIAL_SITE_URL}/`;
  }, []);

  const shareUrl = `${homeUrl}#daily-scripture`;

  const shareText = useMemo(
    () =>
      `Daily Scripture (${formattedDate}) — ${FELLOWSHIP_META.fullTitle}\n\n"${verse.text}"\n— ${verse.ref} (KJV)\n\nRead daily Scripture & join our fellowship:\n${shareUrl}\nWebsite: ${homeUrl}`,
    [formattedDate, verse, shareUrl, homeUrl]
  );

  const whatsappHref = useMemo(
    () => `https://wa.me/?text=${encodeURIComponent(shareText)}`,
    [shareText]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Daily Scripture — ${verse.ref} | ${FELLOWSHIP_META.shortTitle}`,
          text: `"${verse.text}" — ${verse.ref} (KJV)\n\n${FELLOWSHIP_META.fullTitle} — ${homeUrl}`,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled or unavailable, fall through to copy
      }
    }
    await handleCopy();
  };

  const handleShareAsImage = async () => {
    if (imageBusy) return;
    setImageBusy(true);
    setImageFeedback(null);
    try {
      const outcome = await shareOrDownloadScriptureImage({
        verse,
        formattedDate,
        dayName: backdrop.dayName,
        siteUrl: homeUrl,
        backgroundImageUrl: backdrop.image,
        isEmblemSanctuary: backdrop.isEmblemSanctuary,
      });
      if (outcome === 'downloaded') {
        setImageFeedback('Image saved to your device');
      } else {
        setImageFeedback('Image ready to share');
      }
      window.setTimeout(() => setImageFeedback(null), 3000);
    } catch {
      setImageFeedback('Could not prepare image. Please try again.');
      window.setTimeout(() => setImageFeedback(null), 3500);
    } finally {
      setImageBusy(false);
    }
  };

  const handleSaveToPhone = async () => {
    if (saveBusy || imageBusy) return;
    setSaveBusy(true);
    setImageFeedback(null);
    try {
      const result = await downloadScriptureImage({
        verse,
        formattedDate,
        dayName: backdrop.dayName,
        siteUrl: homeUrl,
        backgroundImageUrl: backdrop.image,
        isEmblemSanctuary: backdrop.isEmblemSanctuary,
      });
      if (result.mode === 'preview' && result.url) {
        setIosPreview((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return { url: result.url!, filename: result.filename };
        });
      } else {
        setImageFeedback('Saved to your phone Gallery / Downloads');
        window.setTimeout(() => setImageFeedback(null), 3200);
      }
    } catch {
      setImageFeedback('Could not save image. Please try again.');
      window.setTimeout(() => setImageFeedback(null), 3500);
    } finally {
      setSaveBusy(false);
    }
  };

  const closeIosPreview = () => {
    setIosPreview((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#1C1917] flex flex-col">
      {/* Sanctuary top navigation bar */}
      <header className="sticky top-0 z-30 bg-[#070705] text-[#FAF5E9] border-b border-[#D4AF37]/25">
        <div className="max-w-5xl mx-auto px-6 md:px-10 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs sm:text-sm tracking-[0.04em] text-[#EED486] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </button>

          <span className="font-display text-xs sm:text-sm tracking-[0.14em] text-[#FAF5E9] uppercase truncate">
            {FELLOWSHIP_META.shortTitle}
          </span>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 py-10 sm:py-14 md:py-16 px-4 sm:px-6 md:px-10">
        <div className="max-w-4xl mx-auto space-y-10">
          {/* Today-only header label (+ admin-only past-day viewer, never future) */}
          <div className="text-center space-y-1.5">
            <p className="text-xs tracking-[0.16em] uppercase text-[#7F5E10]">
              {effectiveOffset === 0 ? 'Today’s Word' : 'Past Reading (Admin Only)'} · {formattedDate}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl md:text-4xl tracking-[0.04em] text-[#1C1917]">
              Daily Scripture
            </h1>
            <p className="text-xs sm:text-sm text-[#6B6257]">
              A new Scripture is revealed each morning at midnight (EAT).
            </p>

            {isAdmin && (
              <div className="pt-3 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setAdminOffset((prev) => Math.min(0, prev - 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs tracking-[0.04em] border border-[#D9D1C2] bg-white text-[#4A443D] hover:text-[#1C1917] hover:border-[#7F5E10] transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Previous Day
                </button>

                <span className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.1em] text-[#7F5E10] px-2">
                  <Lock className="w-3 h-3" />
                  Admin Past View
                </span>

                {effectiveOffset < 0 && (
                  <button
                    type="button"
                    onClick={() => setAdminOffset((prev) => Math.min(0, prev + 1))}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs tracking-[0.04em] border border-[#D9D1C2] bg-white text-[#4A443D] hover:text-[#1C1917] hover:border-[#7F5E10] transition-colors cursor-pointer"
                  >
                    {effectiveOffset === -1 ? 'Back to Today' : 'Newer Day'}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}

                {effectiveOffset < -1 && (
                  <button
                    type="button"
                    onClick={() => setAdminOffset(0)}
                    className="text-xs underline text-[#7F5E10] hover:text-[#1C1917] px-1 cursor-pointer"
                  >
                    Today
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Logo-designed Daily Scripture artwork card (strictly today's verse) */}
          <article className="relative overflow-hidden border border-[#D4AF37]/45 bg-[#070705] text-[#FAF5E9] shadow-[0_24px_60px_rgba(7,7,5,0.28)] min-h-[430px] sm:min-h-[470px] flex flex-col justify-between">
            {/* Rotating weekly background layer (all 7 days have their own unique design) */}
            {backdrop.isEmblemSanctuary ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[#050504] flex items-center justify-center overflow-hidden"
              >
                <div
                  className="absolute inset-0 opacity-75"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 48%, rgba(212,175,55,0.28) 0%, rgba(127,94,16,0.12) 32%, rgba(7,7,5,0.92) 68%, #050504 100%)',
                  }}
                />
                <img
                  src={FELLOWSHIP_META.emblemImage}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-[72%] max-w-[460px] h-auto object-contain opacity-[0.18] select-none mix-blend-lighten"
                />
              </div>
            ) : (
              <img
                src={backdrop.image}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center select-none"
              />
            )}

            {/* Readability scrim */}
            <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${backdrop.scrimClass}`} />

            {/* Subtle inner gold hairline frame */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-3 sm:inset-4 border border-[#D4AF37]/25"
            />

            {/* Top brand emblem crest */}
            <div className="relative z-10 pt-8 sm:pt-10 px-6 flex flex-col items-center text-center">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full border border-[#D4AF37]/50 bg-[#050504]/85 p-1 overflow-hidden flex items-center justify-center shadow-lg">
                <img
                  src={FELLOWSHIP_META.emblemImage}
                  alt="The Great Awakening Fellowship crest"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
              <p className="mt-3 text-[11px] tracking-[0.2em] uppercase text-[#EED486]">
                {FELLOWSHIP_META.fullTitle}
              </p>
              <p className="mt-1 text-[11px] tracking-[0.14em] uppercase text-[#CFC7B6]/90">
                {verse.theme} · KJV
              </p>
            </div>

            {/* Center Scripture quote */}
            <div className="relative z-10 px-7 sm:px-14 md:px-20 py-8 sm:py-10 text-center">
              <blockquote className="font-serif text-[1.35rem] sm:text-[1.75rem] md:text-[2rem] italic leading-[1.58] text-[#FAF5E9] max-w-2xl mx-auto [text-shadow:0_2px_18px_rgba(0,0,0,0.72)]">
                “{verse.text}”
              </blockquote>

              <div className="mt-7 flex items-center justify-center gap-3">
                <span aria-hidden="true" className="h-px w-8 bg-[#D4AF37]/55" />
                <p className="font-display text-sm sm:text-base tracking-[0.16em] uppercase text-[#EED486]">
                  {verse.ref}
                </p>
                <span aria-hidden="true" className="h-px w-8 bg-[#D4AF37]/55" />
              </div>
            </div>

            {/* Bottom share & copy bar inside card footer */}
            <div className="relative z-10 pb-8 sm:pb-10 px-6 flex flex-col items-center gap-4">
              <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 text-[11px] sm:text-xs tracking-[0.08em] uppercase border border-[#D4AF37]/55 bg-[#070705]/60 text-[#FAF5E9] hover:border-[#EED486] hover:text-[#EED486] transition-colors cursor-pointer backdrop-blur-xs"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Verse'}
                </button>

                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 text-[11px] sm:text-xs tracking-[0.08em] uppercase bg-[#D4AF37] text-[#0A0907] font-medium hover:bg-[#EED486] transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Share on WhatsApp
                </a>

                <button
                  type="button"
                  onClick={() => void handleShareAsImage()}
                  disabled={imageBusy || saveBusy}
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 text-[11px] sm:text-xs tracking-[0.08em] uppercase border border-[#D4AF37]/70 bg-[#070705]/65 text-[#EED486] hover:border-[#EED486] hover:text-white transition-colors cursor-pointer backdrop-blur-xs disabled:opacity-65"
                >
                  {imageBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImageDown className="w-3.5 h-3.5" />
                  )}
                  {imageBusy ? 'Creating Image...' : 'Share as Image'}
                </button>

                <button
                  type="button"
                  onClick={() => void handleSaveToPhone()}
                  disabled={saveBusy || imageBusy}
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 text-[11px] sm:text-xs tracking-[0.08em] uppercase border border-[#D4AF37]/55 bg-[#070705]/65 text-[#FAF5E9] hover:border-[#EED486] hover:text-[#EED486] transition-colors cursor-pointer backdrop-blur-xs disabled:opacity-65"
                >
                  {saveBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  {saveBusy ? 'Saving...' : 'Save to Phone'}
                </button>

                <button
                  type="button"
                  onClick={() => void handleNativeShare()}
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 text-[11px] sm:text-xs tracking-[0.08em] uppercase border border-white/30 bg-[#070705]/50 text-[#E8DFCE] hover:border-[#D4AF37]/70 hover:text-white transition-colors cursor-pointer backdrop-blur-xs"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </button>
              </div>

              {imageFeedback && (
                <p role="status" className="text-[11px] tracking-[0.06em] text-[#EED486]">
                  {imageFeedback}
                </p>
              )}

              <p className="text-[11px] tracking-[0.12em] uppercase text-[#CFC7B6]/70">
                {backdrop.dayName} Edition · Arise · Revive · Impact
              </p>
            </div>
          </article>

          {/* Read in another Bible translation */}
          <section className="bg-[#F3EFE6] border border-[#D9D1C2] p-6 sm:p-8">
            <div className="text-center max-w-xl mx-auto">
              <p className="text-xs tracking-[0.14em] uppercase text-[#7F5E10]">
                Compare Translations
              </p>
              <h2 className="mt-2 font-display text-xl sm:text-2xl tracking-[0.03em] text-[#1C1917]">
                Read {verse.ref} in Your Preferred Version
              </h2>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#575049]">
                Tap any translation below to open {verse.ref} directly on Bible Gateway.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3">
              {BIBLE_VERSIONS.map((version) => (
                <a
                  key={version.code}
                  href={buildBibleGatewayUrl(verse.ref, version.code)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group bg-white border border-[#D9D1C2] hover:border-[#7F5E10] px-4 py-3.5 flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <span className="block font-display text-sm tracking-[0.08em] text-[#1C1917] group-hover:text-[#7F5E10] transition-colors">
                      {version.code}
                    </span>
                    <span className="block mt-0.5 text-[11px] text-[#6B6257] truncate">
                      {version.name}
                    </span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-[#8B8174] group-hover:text-[#7F5E10] shrink-0 transition-colors" />
                </a>
              ))}
            </div>
          </section>

          {/* Quiet invitation to share a private prayer request */}
          <section className="bg-[#0B0A08] text-[#FAF5E9] border border-[#D4AF37]/30 p-7 sm:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 text-xs tracking-[0.14em] uppercase text-[#D4AF37]">
                <HeartHandshake className="w-4 h-4" />
                <span>Need Prayer?</span>
              </div>
              <p className="mt-2 text-sm sm:text-[15px] leading-relaxed text-[#CFC7B6] max-w-lg">
                If you are carrying a burden today, share a confidential prayer request. Only our
                fellowship admins can see and read it.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenPrayerRequest}
              className="px-6 py-3 text-xs sm:text-sm font-medium tracking-[0.05em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Submit Prayer Request
            </button>
          </section>
        </div>
      </main>

      {/* Quiet footer */}
      <footer className="bg-[#070705] text-[#9E9484] border-t border-white/10 py-8 px-6 text-center text-xs">
        <p className="font-display tracking-[0.12em] text-[#E8DFCE]">
          {FELLOWSHIP_META.fullTitle} @{FELLOWSHIP_META.year}
        </p>
        <p className="mt-1">
          {FELLOWSHIP_META.leader} · {FELLOWSHIP_META.leaderPhone}
        </p>
      </footer>

      {/* iPhone / iPad Save-to-Photos preview modal */}
      {iosPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Save scripture image to Photos"
          className="fixed inset-0 z-50 bg-[#050504]/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-[#0D0B07] border border-[#D4AF37]/40 p-5 text-center space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-xs tracking-[0.12em] uppercase text-[#EED486]">
                Save to Photos
              </p>
              <button
                type="button"
                onClick={closeIosPreview}
                aria-label="Close image preview"
                className="p-1 text-[#CFC7B6] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <img
              src={iosPreview.url}
              alt={`${verse.ref} daily scripture card`}
              className="w-full h-auto border border-[#D4AF37]/30"
            />

            <p className="text-xs leading-relaxed text-[#CFC7B6]">
              Press and hold the image above, then tap{' '}
              <span className="text-[#FAF5E9] font-medium">Save to Photos</span> to add it directly
              to your gallery.
            </p>

            <div className="flex items-center justify-center gap-2.5 pt-1">
              <a
                href={iosPreview.url}
                download={iosPreview.filename}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-[0.06em] border border-[#D4AF37]/55 text-[#EED486] hover:text-white"
              >
                <Download className="w-3.5 h-3.5" />
                Save File
              </a>
              <button
                type="button"
                onClick={closeIosPreview}
                className="px-4 py-2 text-xs uppercase tracking-[0.06em] bg-[#D4AF37] text-[#0A0907] font-medium cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
