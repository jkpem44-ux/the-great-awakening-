import { useEffect, useState } from 'react';
import { Lightbulb, X } from 'lucide-react';
import {
  loadUserPreferences,
  RESET_TIPS_EVENT,
  STUDY_TIPS_DISMISSED_KEY,
  subscribeUserPreferences,
} from '../utils/userPreferences';

function readDismissedMap(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STUDY_TIPS_DISMISSED_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

interface StudyTipBannerProps {
  tipId: string;
  title: string;
  text: string;
  isNight?: boolean;
}

export function StudyTipBanner({ tipId, title, text, isNight = false }: StudyTipBannerProps) {
  const [dismissed, setDismissed] = useState<boolean>(() => Boolean(readDismissedMap()[tipId]));
  const [lessPopups, setLessPopups] = useState<boolean>(() => loadUserPreferences().lessPopups);

  useEffect(() => {
    const unsub = subscribeUserPreferences((p) => setLessPopups(p.lessPopups));
    const onReset = () => setDismissed(false);
    window.addEventListener(RESET_TIPS_EVENT, onReset);
    return () => {
      unsub();
      window.removeEventListener(RESET_TIPS_EVENT, onReset);
    };
  }, []);

  if (dismissed || lessPopups) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      const next = { ...readDismissedMap(), [tipId]: true };
      window.localStorage.setItem(STUDY_TIPS_DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="note"
      className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs ${
        isNight
          ? 'bg-[#15120C] border-[#D4AF37]/35 text-[#E8DFCE]'
          : 'bg-[#F8F3E9] border-[#D4AF37]/45 text-[#3B352E]'
      }`}
    >
      <Lightbulb className="w-4 h-4 text-[#B08A24] shrink-0 mt-0.5" />
      <p className="flex-1 leading-relaxed">
        <strong className={isNight ? 'text-[#EED486]' : 'text-[#1C1917]'}>{title}:</strong> {text}
      </p>
      <button
        type="button"
        onClick={dismiss}
        aria-label={`Dismiss tip: ${title}`}
        className={`p-0.5 cursor-pointer shrink-0 ${
          isNight ? 'text-[#A99F8D] hover:text-white' : 'text-[#6B6257] hover:text-[#1C1917]'
        }`}
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
