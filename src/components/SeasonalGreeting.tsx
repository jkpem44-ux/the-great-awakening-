import { useEffect, useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Download, ImageDown, Loader2, X } from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import type { ActiveSeason, SeasonMotif } from '../utils/seasonalTheme';
import {
  downloadNewYearCard,
  shareOrDownloadNewYearCard,
} from '../utils/renderNewYearCard';

function isMobileOrNativeDevice(): boolean {
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {
    // ignore
  }
  if (typeof navigator === 'undefined') return true;
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua)) return true;
  if (
    typeof window !== 'undefined' &&
    navigator.maxTouchPoints > 1 &&
    window.innerWidth < 1024
  ) {
    return true;
  }
  return false;
}

const OFFICIAL_SITE_URL = 'https://the-great-awakening.fellowship-c.workers.dev/';

interface SeasonalGreetingStripProps {
  season: ActiveSeason;
  onOpenCard: () => void;
}

interface SeasonalGreetingModalProps {
  season: ActiveSeason;
  open: boolean;
  onClose: () => void;
}

function SeasonEmblem({ motif, size = 'md' }: { motif: SeasonMotif; size?: 'sm' | 'md' }) {
  const cls = size === 'sm' ? 'w-4 h-4 text-[#EED486] shrink-0' : 'w-8 h-8 sm:w-9 sm:h-9 text-[#D4AF37]';

  if (motif === 'star') {
    return (
      <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={cls}>
        <path
          d="M24 2L27.5 18.5L44 22L27.5 25.5L24 46L20.5 25.5L4 22L20.5 18.5L24 2Z"
          stroke="currentColor"
          strokeWidth="1.35"
          fill="rgba(212,175,55,0.14)"
        />
        <path
          d="M15 13L24 22L33 13M15 31L24 22L33 31"
          stroke="currentColor"
          strokeWidth="0.9"
          strokeOpacity="0.65"
        />
        <circle cx="24" cy="22" r="2.2" fill="currentColor" />
      </svg>
    );
  }

  if (motif === 'cross') {
    return (
      <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={cls}>
        <circle cx="24" cy="24" r="19" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.35" />
        <path d="M24 7V41M13 18H35" stroke="currentColor" strokeWidth="1.6" />
        <path d="M24 14L28 18L24 22L20 18L24 14Z" fill="rgba(212,175,55,0.2)" />
      </svg>
    );
  }

  if (motif === 'flame') {
    return (
      <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={cls}>
        <path
          d="M24 5C29 14 36 18.5 36 28C36 35.2 30.6 41 24 41C17.4 41 12 35.2 12 28C12 21.5 16.5 16.5 20.5 12.5C21.2 17 24.5 18.5 24 5Z"
          stroke="currentColor"
          strokeWidth="1.35"
          fill="rgba(212,175,55,0.14)"
        />
        <path
          d="M24 21C26.5 25 29 27.5 29 31.2C29 34.1 26.8 36.4 24 36.4C21.2 36.4 19 34.1 19 31.2C19 28 21.6 25.4 24 21Z"
          stroke="currentColor"
          strokeWidth="1"
          fill="rgba(238,212,134,0.25)"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={cls}>
      <circle cx="24" cy="24" r="6" stroke="currentColor" strokeWidth="1.35" fill="rgba(212,175,55,0.18)" />
      <path
        d="M24 4V13M24 35V44M4 24H13M35 24H44M10 10L16 16M32 32L38 38M38 10L32 16M16 32L10 38"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

const STAR_PARTICLES = [
  { left: '7%', top: '8%', size: 2.5, delay: '0s', duration: '9s' },
  { left: '16%', top: '18%', size: 1.8, delay: '1.8s', duration: '11s' },
  { left: '28%', top: '5%', size: 2, delay: '3.2s', duration: '10s' },
  { left: '42%', top: '14%', size: 1.6, delay: '0.7s', duration: '12s' },
  { left: '58%', top: '6%', size: 2.4, delay: '2.4s', duration: '9.5s' },
  { left: '71%', top: '15%', size: 1.7, delay: '4.1s', duration: '11.5s' },
  { left: '84%', top: '9%', size: 2.2, delay: '1.1s', duration: '10.5s' },
  { left: '93%', top: '20%', size: 1.8, delay: '2.9s', duration: '12.5s' },
];

export function SeasonalGreetingStrip({ season, onOpenCard }: SeasonalGreetingStripProps) {
  return (
    <div className="mb-7 md:mb-9 flex justify-center lg:justify-start">
      <button
        type="button"
        onClick={onOpenCard}
        className="group inline-flex items-center gap-3 px-4 py-2.5 bg-[#12100B]/90 border border-[#D4AF37]/40 hover:border-[#EED486] transition-colors duration-200 text-left cursor-pointer"
      >
        <SeasonEmblem motif={season.motif} size="sm" />
        <span className="text-xs tracking-[0.06em] text-[#F4EFE6]">
          <span className="text-[#EED486] font-medium">{season.label}</span>
          <span className="hidden sm:inline text-[#B9B09E]"> · Open our seasonal message</span>
        </span>
      </button>
    </div>
  );
}

export function SeasonalGreetingModal({ season, open, onClose }: SeasonalGreetingModalProps) {
  const [visible, setVisible] = useState(open);
  const [shareBusy, setShareBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [iosPreview, setIosPreview] = useState<{ url: string; filename: string } | null>(null);
  const isMobileDevice = useMemo(() => isMobileOrNativeDevice(), []);
  const saveButtonLabel = isMobileDevice ? 'Save to Phone' : 'Save to Computer';

  const siteUrl = useMemo(() => {
    if (
      typeof window !== 'undefined' &&
      !window.location.origin.startsWith('http://localhost') &&
      !window.location.origin.startsWith('http://127.') &&
      !window.location.hostname.endsWith('.run.app')
    ) {
      return `${window.location.origin}${window.location.pathname}`;
    }
    return OFFICIAL_SITE_URL;
  }, []);

  useEffect(() => {
    return () => {
      if (iosPreview?.url) URL.revokeObjectURL(iosPreview.url);
    };
  }, [iosPreview]);

  useEffect(() => {
    setVisible(open);
  }, [open]);

  useEffect(() => {
    if (!visible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (iosPreview) {
          setIosPreview((prev) => {
            if (prev?.url) URL.revokeObjectURL(prev.url);
            return null;
          });
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, onClose, iosPreview]);

  const handleShareCard = async () => {
    if (shareBusy || saveBusy) return;
    setShareBusy(true);
    setFeedback(null);
    try {
      const outcome = await shareOrDownloadNewYearCard(season, siteUrl);
      setFeedback(outcome === 'downloaded' ? 'Image saved to your device' : 'Image ready to share');
      window.setTimeout(() => setFeedback(null), 3000);
    } catch {
      setFeedback('Could not create image. Please try again.');
      window.setTimeout(() => setFeedback(null), 3500);
    } finally {
      setShareBusy(false);
    }
  };

  const handleSaveCard = async () => {
    if (saveBusy || shareBusy) return;
    setSaveBusy(true);
    setFeedback(null);
    try {
      const result = await downloadNewYearCard(season, siteUrl);
      if (result.mode === 'preview' && result.url) {
        setIosPreview({ url: result.url, filename: result.filename });
      } else {
        setFeedback(
          isMobileDevice ? 'Saved to your Gallery / Downloads' : 'Saved to your Downloads'
        );
        window.setTimeout(() => setFeedback(null), 3000);
      }
    } catch {
      setFeedback('Could not save image. Please try again.');
      window.setTimeout(() => setFeedback(null), 3500);
    } finally {
      setSaveBusy(false);
    }
  };

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#070705]/85 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="seasonal-greeting-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl max-h-[94dvh] overflow-y-auto bg-[#0B0A08] text-[#FAF5E9] border border-[#D4AF37]/50 shadow-2xl">
        {/* Redesigned sacred background artwork for the 2027 theme */}
        {season.artworkImage && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <img
              src={season.artworkImage}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-80"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#050504]/82 via-[#050504]/58 to-[#050504]/88" />
          </div>
        )}

        {/* Inner heirloom double-frame border */}
        <div className="m-1.5 sm:m-2.5 border border-[#D4AF37]/30 relative px-4 sm:px-8 py-5 sm:py-6 text-center overflow-hidden">
          {/* Gentle gold starlight glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[420px] h-[280px] rounded-full opacity-25 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(238,212,134,0.6) 0%, rgba(212,175,55,0.12) 50%, rgba(11,10,8,0) 78%)',
            }}
          />

          {/* Subtle falling starlight particles during Christmas / New Year */}
          {season.showStarlight && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              {STAR_PARTICLES.map((p, idx) => (
                <span
                  key={idx}
                  className="seasonal-star-particle absolute rounded-full bg-[#EED486]"
                  style={{
                    left: p.left,
                    top: p.top,
                    width: `${p.size}px`,
                    height: `${p.size}px`,
                    animationDelay: p.delay,
                    animationDuration: p.duration,
                  }}
                />
              ))}
            </div>
          )}

          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close seasonal greeting"
            className="absolute top-3 right-3 sm:top-4 sm:right-4 p-2 text-[#B9B09E] hover:text-[#FAF5E9] transition-colors cursor-pointer z-10"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="relative z-10">
            <div className="flex justify-center">
              <SeasonEmblem motif={season.motif} />
            </div>

            <p className="mt-2.5 text-[10px] tracking-[0.18em] uppercase text-[#D4AF37]">
              {season.eyebrow}
            </p>

            {season.displayYear && (
              <p className="mt-1 font-display text-3xl sm:text-5xl font-semibold tracking-[0.1em] text-[#EED486] tabular-nums drop-shadow-[0_4px_20px_rgba(212,175,55,0.3)] leading-none">
                {season.displayYear}
              </p>
            )}

            <h2
              id="seasonal-greeting-title"
              className="mt-1.5 font-display text-xl sm:text-[1.7rem] tracking-[0.04em] text-[#FAF5E9] leading-snug text-balance"
            >
              {season.headline}
            </h2>

            <p className="mt-1.5 text-[13px] sm:text-sm italic text-[#EED486] max-w-lg mx-auto leading-snug">
              {season.greetingLine}
            </p>

            <div className="my-3.5 flex items-center justify-center gap-3" aria-hidden="true">
              <span className="h-px w-10 bg-[#D4AF37]/40" />
              <span className="w-1.5 h-1.5 rotate-45 border border-[#D4AF37]/75" />
              <span className="h-px w-10 bg-[#D4AF37]/40" />
            </div>

            <div className="space-y-2 text-[13px] sm:text-[14px] leading-[1.52] text-[#F1EAE0] max-w-xl mx-auto">
              {season.message.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>

            <blockquote className="mt-3.5 pt-3 border-t border-[#D4AF37]/30 max-w-lg mx-auto">
              <p className="text-[13.5px] sm:text-[15px] italic leading-snug text-[#EED486]">
                “{season.scripture}”
              </p>
              <footer className="mt-1 text-[10px] tracking-[0.16em] uppercase text-[#CFC7B6]">
                {season.scriptureRef}
              </footer>
            </blockquote>

            <div className="mt-3 text-[11px] text-[#CFC7B6]">
              <p className="font-display tracking-[0.12em] text-[#FAF5E9] uppercase">
                With Love · {FELLOWSHIP_META.leader}
              </p>
              <p className="mt-0.5 tracking-[0.08em] text-[#B9B09E]">
                {FELLOWSHIP_META.fullTitle}
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {season.artworkImage && (
                <>
                  <button
                    type="button"
                    disabled={shareBusy || saveBusy}
                    onClick={() => void handleShareCard()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px] uppercase tracking-[0.06em] border border-[#D4AF37]/70 bg-[#070705]/70 text-[#EED486] hover:border-[#EED486] hover:text-white transition-colors cursor-pointer disabled:opacity-65"
                  >
                    {shareBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImageDown className="w-3.5 h-3.5" />
                    )}
                    {shareBusy ? 'Creating...' : 'Share as Image'}
                  </button>
                  <button
                    type="button"
                    disabled={saveBusy || shareBusy}
                    onClick={() => void handleSaveCard()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px] uppercase tracking-[0.06em] border border-white/30 bg-[#070705]/60 text-[#FAF5E9] hover:border-[#D4AF37] hover:text-[#EED486] transition-colors cursor-pointer disabled:opacity-65"
                  >
                    {saveBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    {saveBusy ? 'Saving...' : saveButtonLabel}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center px-6 py-2 text-xs sm:text-sm font-medium tracking-[0.06em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer"
              >
                Continue to Fellowship
              </button>
            </div>

            {feedback && (
              <p role="status" className="mt-3 text-[11px] tracking-[0.06em] text-[#EED486]">
                {feedback}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* iPhone / iPad Save-to-Photos preview modal for the New Year card */}
      {iosPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Save New Year card to Photos"
          className="fixed inset-0 z-[60] bg-[#050504]/92 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-[#0D0B07] border border-[#D4AF37]/45 p-5 text-center space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-xs tracking-[0.12em] uppercase text-[#EED486]">
                Save to Photos
              </p>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(iosPreview.url);
                  setIosPreview(null);
                }}
                aria-label="Close image preview"
                className="p-1 text-[#CFC7B6] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={iosPreview.url}
              alt={`${season.displayYear || '2027'} ${season.headline} card`}
              className="w-full h-auto border border-[#D4AF37]/30"
            />
            <p className="text-xs leading-relaxed text-[#CFC7B6]">
              Press and hold the image above, then tap{' '}
              <span className="text-[#FAF5E9] font-medium">Save to Photos</span>.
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
                onClick={() => {
                  URL.revokeObjectURL(iosPreview.url);
                  setIosPreview(null);
                }}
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
