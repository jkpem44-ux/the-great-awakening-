/**
 * Gentle, offline-ready instrumental worship background music engine.
 * - Plays the bundled original track (/instrumental_peace.wav) in a seamless loop.
 * - Auto-starts softly on the user's first tap/gesture inside the app (with safe
 *   fallback if Android 12+ or a browser blocks autoplay).
 * - Always mutable via the one-tap Mute pill and independent volume slider.
 * - Automatically ducks smoothly during Bible narration, alerts, or notifications.
 * - Automatically pauses when the page goes to background/call interruption.
 */

import {
  isMeteredCellularConnection,
  loadUserPreferences,
  subscribeUserPreferences,
  updateUserPreferences,
} from './userPreferences';

const INSTRUMENTAL_SRC = '/instrumental_peace.wav';

let audioEl: HTMLAudioElement | null = null;
let isPlayingState = false;
let narrationActive = false;
let alertDuckActive = false;
let alertDuckTimer: number | null = null;
let fadeFrameId: number | null = null;
let pausedByVisibility = false;
let initialized = false;
let autoStartAttached = false;
let autoplayBlocked = false;

const listeners = new Set<(state: BackgroundMusicSnapshot) => void>();

export interface BackgroundMusicSnapshot {
  isPlaying: boolean;
  isDucking: boolean;
  volume: number;
  enabled: boolean;
  wifiOnlyBlocked: boolean;
  autoplayBlocked: boolean;
}

function getTargetVolume(): number {
  const prefs = loadUserPreferences();
  const base = Math.max(0, Math.min(1, prefs.musicVolume));
  if (!prefs.autoDucking) return base;
  if (alertDuckActive) return base * 0.14;
  if (narrationActive) return base * 0.22;
  return base;
}

function emitState(): void {
  const snapshot = getBackgroundMusicSnapshot();
  listeners.forEach((fn) => fn(snapshot));
}

export function getBackgroundMusicSnapshot(): BackgroundMusicSnapshot {
  const prefs = loadUserPreferences();
  return {
    isPlaying: isPlayingState,
    isDucking: prefs.autoDucking && (narrationActive || alertDuckActive),
    volume: prefs.musicVolume,
    enabled: prefs.musicEnabled,
    wifiOnlyBlocked: prefs.wifiOnlyAudio && isMeteredCellularConnection(),
    autoplayBlocked,
  };
}

function ensureAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!audioEl) {
    const el = new Audio(INSTRUMENTAL_SRC);
    el.loop = true;
    el.preload = 'metadata';
    el.volume = getTargetVolume();
    el.addEventListener('play', () => {
      isPlayingState = true;
      autoplayBlocked = false;
      emitState();
    });
    el.addEventListener('pause', () => {
      isPlayingState = false;
      emitState();
    });
    audioEl = el;
  }
  return audioEl;
}

function rampVolumeTo(target: number, durationMs = 260): void {
  const el = audioEl;
  if (!el || typeof window === 'undefined') return;
  if (fadeFrameId !== null) {
    window.cancelAnimationFrame(fadeFrameId);
    fadeFrameId = null;
  }
  const clampedTarget = Math.max(0, Math.min(1, target));
  const startVol = el.volume;
  const delta = clampedTarget - startVol;
  if (Math.abs(delta) < 0.01) {
    el.volume = clampedTarget;
    return;
  }
  const startTime = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - startTime) / durationMs);
    el.volume = Math.max(0, Math.min(1, startVol + delta * t));
    if (t < 1) {
      fadeFrameId = window.requestAnimationFrame(step);
    } else {
      fadeFrameId = null;
    }
  };
  fadeFrameId = window.requestAnimationFrame(step);
}

function syncLifecycleListeners(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  subscribeUserPreferences((prefs) => {
    if (!prefs.musicEnabled && isPlayingState) {
      pauseBackgroundMusic(false);
    } else if (audioEl) {
      rampVolumeTo(getTargetVolume(), 180);
    }
    emitState();
  });

  // Automatically pause instrumental audio during phone calls / tab backgrounding
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (isPlayingState && audioEl && !audioEl.paused) {
        pausedByVisibility = true;
        audioEl.pause();
      }
    } else if (document.visibilityState === 'visible') {
      if (pausedByVisibility) {
        pausedByVisibility = false;
        const prefs = loadUserPreferences();
        if (prefs.musicEnabled) {
          void playBackgroundMusic();
        }
      }
    }
  });

  window.addEventListener('pagehide', () => {
    if (audioEl && !audioEl.paused) {
      audioEl.pause();
    }
  });
}

/**
 * Safely attempts to auto-start gentle background instrumental music when the
 * user first taps anywhere in the app. Respects the user's mute toggle and
 * Wi-Fi-only preference, and never throws if autoplay is restricted.
 */
export function initAutoStartBackgroundMusic(): () => void {
  syncLifecycleListeners();
  if (typeof window === 'undefined' || autoStartAttached) return () => {};
  autoStartAttached = true;
  let disposed = false;

  const tryStartOnGesture = () => {
    if (disposed) {
      cleanup();
      return;
    }
    const prefs = loadUserPreferences();
    if (!prefs.musicEnabled) {
      cleanup();
      return;
    }
    if (prefs.wifiOnlyAudio && isMeteredCellularConnection()) {
      emitState();
      return;
    }
    if (isPlayingState) {
      cleanup();
      return;
    }
    void playBackgroundMusic().then((started) => {
      if (started) cleanup();
    });
  };

  const cleanup = () => {
    disposed = true;
    window.removeEventListener('pointerdown', tryStartOnGesture, true);
    window.removeEventListener('touchend', tryStartOnGesture, true);
    window.removeEventListener('keydown', tryStartOnGesture, true);
    autoStartAttached = false;
  };

  // Attempt immediately (works inside some Capacitor WebViews) then attach gesture fallback
  if (loadUserPreferences().musicEnabled) {
    void playBackgroundMusic().then((started) => {
      if (disposed) return;
      if (!started) {
        window.addEventListener('pointerdown', tryStartOnGesture, { capture: true, passive: true });
        window.addEventListener('touchend', tryStartOnGesture, { capture: true, passive: true });
        window.addEventListener('keydown', tryStartOnGesture, { capture: true, passive: true });
      } else {
        autoStartAttached = false;
      }
    });
  } else {
    autoStartAttached = false;
  }

  return cleanup;
}

export async function playBackgroundMusic(): Promise<boolean> {
  syncLifecycleListeners();
  const prefs = loadUserPreferences();
  if (prefs.wifiOnlyAudio && isMeteredCellularConnection()) {
    emitState();
    return false;
  }
  const el = ensureAudioElement();
  if (!el) return false;
  el.volume = getTargetVolume();
  try {
    await el.play();
    isPlayingState = true;
    autoplayBlocked = false;
    emitState();
    return true;
  } catch {
    // Autoplay blocked until next user gesture
    isPlayingState = false;
    autoplayBlocked = true;
    emitState();
    return false;
  }
}

export function pauseBackgroundMusic(updatePref = false): void {
  pausedByVisibility = false;
  if (audioEl && !audioEl.paused) {
    audioEl.pause();
  }
  isPlayingState = false;
  if (updatePref) {
    updateUserPreferences(() => ({ musicEnabled: false }));
  } else {
    emitState();
  }
}

export async function toggleBackgroundMusic(): Promise<boolean> {
  syncLifecycleListeners();
  const prefs = loadUserPreferences();
  const nextEnabled = !prefs.musicEnabled;
  updateUserPreferences(() => ({ musicEnabled: nextEnabled }));
  if (nextEnabled) {
    return playBackgroundMusic();
  }
  pauseBackgroundMusic(false);
  return false;
}

export function setBackgroundMusicVolume(volume: number): void {
  const clamped = Math.max(0, Math.min(1, volume));
  updateUserPreferences(() => ({ musicVolume: clamped }));
  if (audioEl) {
    rampVolumeTo(getTargetVolume(), 120);
  }
}

export function setNarrationDuckingActive(active: boolean): void {
  syncLifecycleListeners();
  narrationActive = active;
  if (audioEl && isPlayingState) {
    rampVolumeTo(getTargetVolume(), active ? 220 : 420);
  }
  emitState();
}

export function duckBackgroundMusicTemporarily(durationMs = 2600): void {
  syncLifecycleListeners();
  alertDuckActive = true;
  if (audioEl && isPlayingState) {
    rampVolumeTo(getTargetVolume(), 150);
  }
  if (alertDuckTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(alertDuckTimer);
  }
  if (typeof window !== 'undefined') {
    alertDuckTimer = window.setTimeout(() => {
      alertDuckActive = false;
      alertDuckTimer = null;
      if (audioEl && isPlayingState) {
        rampVolumeTo(getTargetVolume(), 450);
      }
      emitState();
    }, durationMs);
  }
  emitState();
}

export function subscribeBackgroundMusic(
  cb: (state: BackgroundMusicSnapshot) => void
): () => void {
  syncLifecycleListeners();
  listeners.add(cb);
  cb(getBackgroundMusicSnapshot());
  return () => {
    listeners.delete(cb);
  };
}
