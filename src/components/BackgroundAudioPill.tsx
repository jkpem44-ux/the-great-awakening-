import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import {
  getBackgroundMusicSnapshot,
  subscribeBackgroundMusic,
  toggleBackgroundMusic,
  type BackgroundMusicSnapshot,
} from '../utils/backgroundMusic';

interface BackgroundAudioPillProps {
  compact?: boolean;
  tone?: 'dark' | 'light';
}

/**
 * Always-accessible one-tap mute/unmute control for gentle background
 * instrumental music so users are never trapped in audio.
 */
export function BackgroundAudioPill({
  compact = false,
  tone = 'dark',
}: BackgroundAudioPillProps) {
  const [snap, setSnap] = useState<BackgroundMusicSnapshot>(() => getBackgroundMusicSnapshot());

  useEffect(() => {
    return subscribeBackgroundMusic(setSnap);
  }, []);

  const active = snap.enabled;
  const label = !active
    ? 'Music Off'
    : snap.wifiOnlyBlocked
      ? 'Wi-Fi Only'
      : snap.isDucking
        ? 'Music Ducked'
        : snap.isPlaying
          ? 'Music On'
          : 'Tap for Music';

  const base =
    tone === 'dark'
      ? active
        ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#EED486] hover:bg-[#D4AF37]/25'
        : 'border-white/25 bg-white/5 text-[#CFC7B6] hover:border-[#D4AF37]/50 hover:text-white'
      : active
        ? 'border-[#D4AF37]/60 bg-[#1C1917] text-[#EED486] hover:bg-[#322D28]'
        : 'border-[#D9D1C2] bg-white text-[#575049] hover:border-[#7F5E10]';

  return (
    <button
      type="button"
      onClick={() => void toggleBackgroundMusic()}
      aria-pressed={active}
      aria-label={active ? 'Mute background music' : 'Play background instrumental music'}
      title={active ? 'Tap to mute background music' : 'Tap to play gentle instrumental music'}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full border transition-colors cursor-pointer shrink-0 ${
        compact ? 'w-10 h-10' : 'min-h-[36px] px-3 text-[11px] font-medium'
      } ${base}`}
    >
      {active ? <Volume2 className="w-4 h-4 shrink-0" /> : <VolumeX className="w-4 h-4 shrink-0" />}
      {!compact && <span className="whitespace-nowrap">{label}</span>}
    </button>
  );
}
