import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Music2,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  listEnglishVoices,
  subscribeVoicesChanged,
  type BibleVoiceOption,
} from '../utils/bibleVoice';
import {
  setBackgroundMusicVolume,
  subscribeBackgroundMusic,
  toggleBackgroundMusic,
  type BackgroundMusicSnapshot,
} from '../utils/backgroundMusic';
import {
  loadUserPreferences,
  subscribeUserPreferences,
  updateUserPreferences,
  type UserPreferences,
} from '../utils/userPreferences';

const SPEED_OPTIONS = [0.75, 0.9, 1.0, 1.15, 1.3];

interface AudioNarrationBarProps {
  title: string;
  isPlaying: boolean;
  isPaused: boolean;
  isNight?: boolean;
  activeVerseLabel?: string | null;
  canStepVerses?: boolean;
  onPlayOrResume: () => void;
  onPause: () => void;
  onStop: () => void;
  onPrevVerse?: () => void;
  onNextVerse?: () => void;
  onVoiceOrRateChanged?: () => void;
}

export function AudioNarrationBar({
  title,
  isPlaying,
  isPaused,
  isNight = false,
  activeVerseLabel,
  canStepVerses = false,
  onPlayOrResume,
  onPause,
  onStop,
  onPrevVerse,
  onNextVerse,
  onVoiceOrRateChanged,
}: AudioNarrationBarProps) {
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadUserPreferences());
  const [voices, setVoices] = useState<BibleVoiceOption[]>(() => listEnglishVoices());
  const [music, setMusic] = useState<BackgroundMusicSnapshot>(() => ({
    isPlaying: false,
    isDucking: false,
    volume: prefs.musicVolume,
    enabled: prefs.musicEnabled,
    wifiOnlyBlocked: false,
    autoplayBlocked: false,
  }));

  useEffect(() => {
    const unsubPrefs = subscribeUserPreferences(setPrefs);
    const unsubVoices = subscribeVoicesChanged(() => setVoices(listEnglishVoices()));
    const unsubMusic = subscribeBackgroundMusic(setMusic);
    setVoices(listEnglishVoices());
    return () => {
      unsubPrefs();
      unsubVoices();
      unsubMusic();
    };
  }, []);

  const surface = isNight
    ? 'bg-[#12100B] border-[#D4AF37]/40 text-[#FAF5E9]'
    : 'bg-[#FFFDF8] border-[#D4AF37]/50 text-[#1C1917]';
  const muted = isNight ? 'text-[#B9B09E]' : 'text-[#6B6257]';
  const controlBtn = isNight
    ? 'border-[#332E26] bg-[#191610] text-[#EED486] hover:border-[#D4AF37]'
    : 'border-[#D9D1C2] bg-[#FAF8F3] text-[#1C1917] hover:border-[#7F5E10]';

  return (
    <div
      role="region"
      aria-label="Bible audio and background music controls"
      className={`rounded-xl border px-3.5 py-3 shadow-sm space-y-2.5 ${surface}`}
    >
      {/* Top Row: Transport & Speed */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={isPlaying && !isPaused ? onPause : onPlayOrResume}
            aria-label={isPlaying && !isPaused ? 'Pause narration' : 'Play narration'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer shrink-0"
          >
            {isPlaying && !isPaused ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          {canStepVerses && (
            <div className="inline-flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onPrevVerse}
                aria-label="Previous verse"
                className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors cursor-pointer ${controlBtn}`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onNextVerse}
                aria-label="Next verse"
                className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors cursor-pointer ${controlBtn}`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onStop}
            aria-label="Stop narration"
            className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors cursor-pointer shrink-0 ${controlBtn}`}
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>

          <div className="min-w-0 pl-1">
            <p className="text-xs font-medium truncate">
              {activeVerseLabel ? `${title} · ${activeVerseLabel}` : title}
            </p>
            <p className={`text-[10px] ${muted}`}>
              {isPaused ? 'Paused' : isPlaying ? 'Speaking aloud' : 'Ready to listen'}
              {music.isPlaying && music.isDucking ? ' · Music ducked' : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className={`inline-flex items-center gap-1 text-[11px] ${muted}`}>
            <span>Speed</span>
            <select
              aria-label="Narration speed"
              value={String(prefs.speechRate)}
              onChange={(e) => {
                const nextRate = Number(e.target.value);
                updateUserPreferences(() => ({ speechRate: nextRate }));
                onVoiceOrRateChanged?.();
              }}
              className={`rounded-md border px-1.5 py-1 text-[11px] font-medium tabular-nums cursor-pointer ${controlBtn}`}
            >
              {SPEED_OPTIONS.map((spd) => (
                <option key={spd} value={String(spd)}>
                  {spd.toFixed(spd === 1 ? 1 : 2).replace(/\.00$/, '.0')}×
                </option>
              ))}
            </select>
          </label>

          {voices.length > 1 && (
            <select
              aria-label="Preferred speech voice"
              value={prefs.preferredVoiceURI}
              onChange={(e) => {
                updateUserPreferences(() => ({ preferredVoiceURI: e.target.value }));
                onVoiceOrRateChanged?.();
              }}
              className={`max-w-[140px] rounded-md border px-2 py-1 text-[11px] truncate cursor-pointer ${controlBtn}`}
            >
              <option value="">Auto Best Voice</option>
              {voices.slice(0, 12).map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.label}
                  {v.isNeural ? ' ★' : ''}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Bottom Row: Gentle Instrumental Background Music Toggle & Volume */}
      <div
        className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2.5 ${
          isNight ? 'border-[#26221B]' : 'border-[#EAE2D3]'
        }`}
      >
        <button
          type="button"
          onClick={() => void toggleBackgroundMusic()}
          aria-pressed={prefs.musicEnabled}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
            prefs.musicEnabled
              ? 'bg-[#1C1917] border-[#D4AF37]/60 text-[#EED486]'
              : controlBtn
          }`}
        >
          <Music2 className="w-3.5 h-3.5" />
          <span>{prefs.musicEnabled ? 'Instrumental On' : 'Instrumental Off'}</span>
        </button>

        <label className={`flex items-center gap-2 text-[11px] flex-1 min-w-[140px] max-w-[240px] ${muted}`}>
          {prefs.musicEnabled && prefs.musicVolume > 0 ? (
            <Volume2 className="w-3.5 h-3.5 text-[#9A7418] shrink-0" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 shrink-0" />
          )}
          <input
            type="range"
            min={0}
            max={100}
            step={2}
            aria-label="Background music volume"
            value={Math.round(prefs.musicVolume * 100)}
            onChange={(e) => setBackgroundMusicVolume(Number(e.target.value) / 100)}
            className="w-full accent-[#D4AF37] cursor-pointer"
          />
          <span className="tabular-nums w-8 text-right">{Math.round(prefs.musicVolume * 100)}%</span>
        </label>

        {music.wifiOnlyBlocked && (
          <p className="text-[10px] text-[#9A3412] w-full">
            Paused by Wi-Fi-only audio preference in App Settings.
          </p>
        )}
      </div>
    </div>
  );
}
