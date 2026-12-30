import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  Circle,
  Compass,
  Headphones,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UserRound,
  X,
} from 'lucide-react';
import { TOUR_CHECKLIST_KEY, TOUR_DISMISSED_KEY } from '../utils/userPreferences';
import { acquireBodyScrollLock } from '../utils/bodyScrollLock';

interface TourStep {
  id: string;
  eyebrow: string;
  title: string;
  benefit: string;
  howTo: string;
  icon: typeof BookOpen;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'offline-bible',
    eyebrow: 'Step 1 of 8',
    title: 'Offline Bible, Notes & Highlights',
    benefit: 'Read Scripture anywhere — even with zero internet — while keeping your highlights, bookmarks, and personal study notes saved safely.',
    howTo: 'Open any chapter from the Bible tab. Chapters cache automatically for offline reading, and safe cache refreshes never erase them.',
    icon: BookOpen,
  },
  {
    id: 'alerts',
    eyebrow: 'Step 2 of 8',
    title: 'Daily Alerts & Local 5-Day Schedule',
    benefit: 'Receive morning Daily Scripture alerts and 30-minute chimes before all 5 weekly fellowship nights — right inside the Android app without jumping to the Calendar app.',
    howTo: 'Open App Settings → Alerts to pick chimes and test alerts, or tap "Add All 5 Nights" in Schedule to arm all 5 local reminders at once.',
    icon: Bell,
  },
  {
    id: 'audio-music',
    eyebrow: 'Step 3 of 8',
    title: 'Verse Voice & One-Tap Music Pill',
    benefit: 'Listen hands-free with your device’s best English voice, speed controls, and gentle looping instrumental music that auto-ducks during spoken verses.',
    howTo: 'Music starts softly on your first tap into the app. Use the Music pill in the top header anytime to mute or unmute in one tap, or adjust volume in Settings → Audio.',
    icon: Headphones,
  },
  {
    id: 'sign-in-sync',
    eyebrow: 'Step 4 of 8',
    title: 'Auto-Backup & Sync Queue Status',
    benefit: 'Your notes, highlights, preferences, tokens, and cards back up automatically when signed in — with full offline persistence while disconnected.',
    howTo: 'Check App Settings → Sync (or the quiet bottom badge) to see if any items are waiting to sync. Signing out warns you if unsynced items remain.',
    icon: UserRound,
  },
  {
    id: 'faith-growth',
    eyebrow: 'Step 5 of 8',
    title: 'Bible-Only Quiz & Milestone Badges',
    benefit: 'Practice Scripture knowledge and memory with a randomized Bible-only quiz, non-monetary tokens, collectible cards, and progressive badges starting from your 1st note, 1st highlight, and 1st completed plan.',
    howTo: 'Open Bible → Grow → Quiz & Badges. Prefer quiet study? Toggle Bible Quiz & Study Rewards off anytime in App Settings → Reading.',
    icon: Compass,
  },
  {
    id: 'live-updates',
    eyebrow: 'Step 6 of 8',
    title: 'Seamless Live Updates',
    benefit: 'New content and improvements arrive directly inside the app — no browser APK re-downloads or repeated security scans.',
    howTo: 'Keep Background Sync enabled in App Settings → Sync. A quiet toast appears only when a fresh version actually applies.',
    icon: RefreshCw,
  },
  {
    id: 'navigation-saving',
    eyebrow: 'Step 7 of 8',
    title: 'Smart Back History & Device-Aware Saving',
    benefit: 'The Android Back button steps naturally through overlays and visited pages, exiting only from the Home screen.',
    howTo: 'Buttons adapt automatically to your device — showing "Save to Phone" or "Save to Computer" and tailored Share App options.',
    icon: Smartphone,
  },
  {
    id: 'privacy-roles',
    eyebrow: 'Step 8 of 8',
    title: 'Clean, Role-Safe Experience',
    benefit: 'Private prayer requests, Admin Desk tools, and leadership-only quotes stay protected exclusively for authorized fellowship admins.',
    howTo: 'Use App Settings → Reading to adjust font size, line spacing, reduced motion, less popups, or replay this tour anytime.',
    icon: ShieldCheck,
  },
];

function readChecklist(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(TOUR_CHECKLIST_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

interface AppTourModalProps {
  open: boolean;
  onClose: () => void;
  onOpenSettings?: () => void;
}

export function AppTourModal({ open, onClose, onOpenSettings }: AppTourModalProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [checklist, setChecklist] = useState<Record<string, boolean>>(() => readChecklist());

  useEffect(() => {
    if (!open) return;
    setStepIdx(0);
    setChecklist(readChecklist());
    const releaseLock = acquireBodyScrollLock();
    const dismiss = () => {
      try {
        window.localStorage.setItem(TOUR_DISMISSED_KEY, '1');
      } catch {
        // ignore
      }
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      dismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [open, onClose]);

  if (!open) return null;

  const step = TOUR_STEPS[stepIdx] ?? TOUR_STEPS[0];
  const Icon = step.icon;
  const completedCount = TOUR_STEPS.filter((s) => checklist[s.id]).length;
  const isChecked = Boolean(checklist[step.id]);

  const toggleCheck = (id: string) => {
    setChecklist((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem(TOUR_CHECKLIST_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(TOUR_DISMISSED_KEY, '1');
    } catch {
      // ignore
    }
    onClose();
  };

  const isLast = stepIdx === TOUR_STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Guided App Tour"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleDismiss();
      }}
      className="fixed inset-0 z-50 bg-[#050504]/78 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl overflow-hidden bg-[#FAF8F3] border border-[#D4AF37]/50 shadow-2xl flex flex-col max-h-[88dvh]">
        {/* Header */}
        <div className="bg-[#0B0A08] text-[#FAF5E9] px-5 pt-3.5 pb-4 border-b border-[#D4AF37]/25 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/45 flex items-center justify-center shrink-0">
                <Compass className="w-4 h-4 text-[#EED486]" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] tracking-[0.14em] uppercase text-[#D4AF37]">
                  {step.eyebrow} · Guided Tour
                </p>
                <p className="text-[11px] text-[#B9B09E] tabular-nums">
                  {completedCount}/{TOUR_STEPS.length} explored
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Skip app tour"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/20 text-[11px] text-[#E8DFCE] hover:border-[#D4AF37] hover:text-white cursor-pointer"
            >
              <span>Skip</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Progress Dots */}
          <div className="mt-3.5 flex items-center gap-1.5">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to step ${idx + 1}: ${s.title}`}
                onClick={() => setStepIdx(idx)}
                className={`h-1.5 flex-1 rounded-full transition-colors cursor-pointer ${
                  idx === stepIdx
                    ? 'bg-[#D4AF37]'
                    : checklist[s.id]
                      ? 'bg-[#D4AF37]/50'
                      : 'bg-white/15'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          <div className="flex items-start gap-3">
            <span className="w-11 h-11 rounded-2xl bg-[#1C1917] border border-[#D4AF37]/45 text-[#EED486] flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-[clamp(1.05rem,2.4vw,1.25rem)] tracking-[0.03em] text-[#1C1917] leading-snug">
                {step.title}
              </h2>
              <p className="mt-1 text-sm text-[#4A443D] leading-relaxed">{step.benefit}</p>
            </div>
          </div>

          <div className="rounded-xl bg-[#F3EFE6] border border-[#E4DAC6] p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#7F5E10]">
              How to use it
            </p>
            <p className="mt-1 text-xs text-[#3B352E] leading-relaxed">{step.howTo}</p>
          </div>

          <button
            type="button"
            onClick={() => toggleCheck(step.id)}
            className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E4DAC6] bg-white hover:border-[#9A7418] flex items-center gap-2.5 text-left text-xs text-[#1C1917] transition-colors cursor-pointer"
          >
            {isChecked ? (
              <CheckCircle2 className="w-4 h-4 text-[#166534] shrink-0" />
            ) : (
              <Circle className="w-4 h-4 text-[#A99F8D] shrink-0" />
            )}
            <span>
              {isChecked ? 'Marked as explored (optional checklist)' : 'Mark this feature as explored'}
            </span>
          </button>
        </div>

        {/* Footer Controls */}
        <div className="px-4 sm:px-5 pt-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-[#E4DAC6] bg-[#F8F3E9] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            disabled={stepIdx === 0}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[#D9D1C2] bg-white text-xs font-medium text-[#1C1917] hover:border-[#9A7418] disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {isLast && onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  handleDismiss();
                  onOpenSettings();
                }}
                className="min-h-[44px] px-3.5 rounded-xl border border-[#D4AF37]/60 bg-white text-xs font-medium text-[#7F5E10] hover:border-[#7F5E10] cursor-pointer whitespace-nowrap"
              >
                Open Settings
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  toggleCheck(step.id);
                  handleDismiss();
                } else {
                  setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
                }
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <span>{isLast ? 'Finish Tour' : 'Next'}</span>
              {!isLast && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
