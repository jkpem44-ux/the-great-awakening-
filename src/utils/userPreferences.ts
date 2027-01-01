import { mirrorSetStorageItem } from './persistentStorage';

export type NotificationSoundFile =
  | 'daily_scripture.wav'
  | 'fellowship_schedule.wav'
  | 'gentle_bell.wav';

export type BibleLineSpacing = 'compact' | 'comfortable' | 'relaxed';

export interface NotificationSoundOption {
  file: NotificationSoundFile;
  label: string;
  description: string;
}

export const NOTIFICATION_SOUND_OPTIONS: NotificationSoundOption[] = [
  {
    file: 'daily_scripture.wav',
    label: 'Morning Chime',
    description: 'Soft sunrise chime for Daily Scripture',
  },
  {
    file: 'fellowship_schedule.wav',
    label: 'Fellowship Tone',
    description: 'Warm chord chime for gathering alerts',
  },
  {
    file: 'gentle_bell.wav',
    label: 'Gentle Bell',
    description: 'Calm three-note harmonic bell',
  },
];

export interface UserPreferences {
  // Audio & Music
  narrationEnabled: boolean;
  preferredVoiceURI: string; // '' = auto-select best neural/natural English voice
  speechRate: number; // 0.75 to 1.3
  musicEnabled: boolean; // gentle auto-start on first user tap; always mutable via 1-tap pill
  musicVolume: number; // 0 to 1
  autoDucking: boolean;
  dailySound: NotificationSoundFile;
  fellowshipSound: NotificationSoundFile;
  bypassDndEnabled: boolean; // opt-in Android DND override priority channel
  ringInSilentMode: boolean; // opt-in alarm-stream chime so alerts sound in silent/vibrate mode

  // Reading & UI
  lineSpacing: BibleLineSpacing;
  reducedMotion: boolean;
  lessPopups: boolean;
  gamesEnabled: boolean; // toggle for tokens, cards, quizzes & mini-games

  // Sync & Cache
  backgroundSync: boolean;
  autoBackgroundUpdates: boolean;
  autoUpdatePrompted: boolean;
  wifiOnlyAudio: boolean;

  updatedAt?: string;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  narrationEnabled: true,
  preferredVoiceURI: '',
  speechRate: 0.9,
  musicEnabled: true,
  musicVolume: 0.16,
  autoDucking: true,
  dailySound: 'daily_scripture.wav',
  fellowshipSound: 'fellowship_schedule.wav',
  bypassDndEnabled: false,
  ringInSilentMode: false,
  lineSpacing: 'comfortable',
  reducedMotion: false,
  lessPopups: false,
  gamesEnabled: true,
  backgroundSync: true,
  autoBackgroundUpdates: false,
  autoUpdatePrompted: false,
  wifiOnlyAudio: false,
};

const STORAGE_KEY = 'ga_user_preferences_v1';
const EVENT_NAME = 'ga-user-prefs-updated';
const VALID_SOUNDS = new Set<string>(NOTIFICATION_SOUND_OPTIONS.map((o) => o.file));

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizePreferences(raw: Partial<UserPreferences>): UserPreferences {
  const dailySound = VALID_SOUNDS.has(String(raw.dailySound))
    ? (raw.dailySound as NotificationSoundFile)
    : DEFAULT_USER_PREFERENCES.dailySound;
  const fellowshipSound = VALID_SOUNDS.has(String(raw.fellowshipSound))
    ? (raw.fellowshipSound as NotificationSoundFile)
    : DEFAULT_USER_PREFERENCES.fellowshipSound;
  const lineSpacing: BibleLineSpacing =
    raw.lineSpacing === 'compact' || raw.lineSpacing === 'comfortable' || raw.lineSpacing === 'relaxed'
      ? raw.lineSpacing
      : DEFAULT_USER_PREFERENCES.lineSpacing;

  return {
    narrationEnabled:
      typeof raw.narrationEnabled === 'boolean'
        ? raw.narrationEnabled
        : DEFAULT_USER_PREFERENCES.narrationEnabled,
    preferredVoiceURI: typeof raw.preferredVoiceURI === 'string' ? raw.preferredVoiceURI.slice(0, 180) : '',
    speechRate: clampNumber(raw.speechRate, 0.75, 1.3, DEFAULT_USER_PREFERENCES.speechRate),
    musicEnabled:
      typeof raw.musicEnabled === 'boolean' ? raw.musicEnabled : DEFAULT_USER_PREFERENCES.musicEnabled,
    musicVolume: clampNumber(raw.musicVolume, 0, 1, DEFAULT_USER_PREFERENCES.musicVolume),
    autoDucking:
      typeof raw.autoDucking === 'boolean' ? raw.autoDucking : DEFAULT_USER_PREFERENCES.autoDucking,
    dailySound,
    fellowshipSound,
    bypassDndEnabled:
      typeof raw.bypassDndEnabled === 'boolean'
        ? raw.bypassDndEnabled
        : DEFAULT_USER_PREFERENCES.bypassDndEnabled,
    ringInSilentMode:
      typeof raw.ringInSilentMode === 'boolean'
        ? raw.ringInSilentMode
        : DEFAULT_USER_PREFERENCES.ringInSilentMode,
    lineSpacing,
    reducedMotion:
      typeof raw.reducedMotion === 'boolean'
        ? raw.reducedMotion
        : DEFAULT_USER_PREFERENCES.reducedMotion,
    lessPopups:
      typeof raw.lessPopups === 'boolean' ? raw.lessPopups : DEFAULT_USER_PREFERENCES.lessPopups,
    gamesEnabled:
      typeof raw.gamesEnabled === 'boolean' ? raw.gamesEnabled : DEFAULT_USER_PREFERENCES.gamesEnabled,
    backgroundSync:
      typeof raw.backgroundSync === 'boolean'
        ? raw.backgroundSync
        : DEFAULT_USER_PREFERENCES.backgroundSync,
    autoBackgroundUpdates:
      typeof raw.autoBackgroundUpdates === 'boolean'
        ? raw.autoBackgroundUpdates
        : DEFAULT_USER_PREFERENCES.autoBackgroundUpdates,
    autoUpdatePrompted:
      typeof raw.autoUpdatePrompted === 'boolean'
        ? raw.autoUpdatePrompted
        : DEFAULT_USER_PREFERENCES.autoUpdatePrompted,
    wifiOnlyAudio:
      typeof raw.wifiOnlyAudio === 'boolean'
        ? raw.wifiOnlyAudio
        : DEFAULT_USER_PREFERENCES.wifiOnlyAudio,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function loadUserPreferences(): UserPreferences {
  if (typeof window === 'undefined') return DEFAULT_USER_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_USER_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return sanitizePreferences(parsed);
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

export function applyReducedMotionPreference(reducedMotion: boolean): void {
  if (typeof document === 'undefined') return;
  if (reducedMotion) {
    document.documentElement.setAttribute('data-reduced-motion', 'true');
  } else {
    document.documentElement.removeAttribute('data-reduced-motion');
  }
}

export function saveUserPreferences(next: UserPreferences, emitLocal = true): void {
  const clean = sanitizePreferences({
    ...next,
    updatedAt: next.updatedAt ?? new Date().toISOString(),
  });
  applyReducedMotionPreference(clean.reducedMotion);
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(clean);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    mirrorSetStorageItem(STORAGE_KEY, serialized);
    if (emitLocal) {
      window.dispatchEvent(new CustomEvent<UserPreferences>(EVENT_NAME, { detail: clean }));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function updateUserPreferences(
  updater: (prev: UserPreferences) => Partial<UserPreferences>
): UserPreferences {
  const current = loadUserPreferences();
  const next = sanitizePreferences({
    ...current,
    ...updater(current),
    updatedAt: new Date().toISOString(),
  });
  saveUserPreferences(next);
  return next;
}

export function subscribeUserPreferences(cb: (prefs: UserPreferences) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<UserPreferences>;
    cb(custom.detail ?? loadUserPreferences());
  };
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === STORAGE_KEY) cb(loadUserPreferences());
  };
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener('storage', onStorage);
  };
}

export function isMeteredCellularConnection(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & {
    connection?: { type?: string; saveData?: boolean; effectiveType?: string };
  }).connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  if (conn.type === 'cellular') return true;
  return false;
}

/**
 * Safely clears only non-Bible runtime caches (shell/images/sounds) without touching
 * offline Bible scripture data, user notes/highlights, streaks, tokens, cards, or Firebase sign-in.
 */
export async function safeRefreshAppCache(): Promise<{ cleared: number; message: string }> {
  if (typeof window === 'undefined') {
    return { cleared: 0, message: 'Cache refresh unavailable in this environment.' };
  }
  let cleared = 0;
  if ('caches' in window) {
    try {
      const names = await window.caches.keys();
      for (const name of names) {
        // NEVER wipe offline Bible scripture cache!
        if (name.includes('bible-scripture')) continue;
        if (
          name.includes('pages-network-first') ||
          name.includes('fellowship-images') ||
          name.includes('fellowship-sounds') ||
          name.includes('workbox-precache')
        ) {
          const ok = await window.caches.delete(name);
          if (ok) cleared += 1;
        }
      }
    } catch {
      // non-fatal
    }
  }
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.update();
      if (reg.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    }
  } catch {
    // non-fatal
  }
  return {
    cleared,
    message:
      cleared > 0
        ? `Refreshed ${cleared} app cache${cleared === 1 ? '' : 's'}. Offline Bible, notes, rewards & sign-in were preserved.`
        : 'Checked for fresh assets. Offline Bible, notes, rewards & sign-in were preserved.',
  };
}

export const SEASON_LAST_SHOWN_KEY = 'ga_season_last_shown_date_v1';
export const TOUR_DISMISSED_KEY = 'ga_app_tour_dismissed_v1';
export const TOUR_CHECKLIST_KEY = 'ga_app_tour_checklist_v1';
export const STUDY_TIPS_DISMISSED_KEY = 'ga_study_tips_dismissed_v1';
export const OPEN_TOUR_EVENT = 'ga-open-app-tour';
export const RESET_TIPS_EVENT = 'ga-reset-welcome-and-tips';

export function requestOpenAppTour(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_TOUR_EVENT));
}

export function resetWelcomeAndTourTips(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SEASON_LAST_SHOWN_KEY);
    window.localStorage.removeItem(TOUR_DISMISSED_KEY);
    window.localStorage.removeItem(STUDY_TIPS_DISMISSED_KEY);
    window.sessionStorage.removeItem('ga_notif_prompt_dismissed');
    window.dispatchEvent(new CustomEvent(RESET_TIPS_EVENT));
  } catch {
    // ignore storage errors
  }
}
