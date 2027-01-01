/**
 * Enhanced Bible audio reader using the device's built-in text-to-speech engine
 * (window.speechSynthesis).
 *
 * - Requires ZERO microphone permission (playback only — never records audio).
 * - Selects the highest-quality natural/neural/enhanced English voice available,
 *   or honors the user's chosen voice from App Settings / narration bar.
 * - Supports verse-by-verse playback, play/pause/resume, prev/next verse, speed
 *   control, and automatic ducking of background instrumental music.
 */

import { setNarrationDuckingActive } from './backgroundMusic';
import { loadUserPreferences } from './userPreferences';

export function isBibleSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export interface BibleVoiceOption {
  voiceURI: string;
  name: string;
  label: string;
  lang: string;
  isNeural: boolean;
  score: number;
}

let cachedBestVoice: SpeechSynthesisVoice | null = null;
let voicesListenerAttached = false;
const voiceListListeners = new Set<() => void>();

const VOICE_PREFERENCE_PATTERNS: RegExp[] = [
  /natural/i,
  /neural/i,
  /wavenet/i,
  /premium/i,
  /enhanced/i,
  /aria/i,
  /jenny/i,
  /ava/i,
  /guy/i,
  /sonia/i,
  /libby/i,
  /ryan/i,
  /samantha/i,
  /daniel/i,
  /google uk english male/i,
  /google uk english female/i,
  /google us english/i,
  /serena/i,
  /karen/i,
  /moira/i,
  /tessa/i,
  /allison/i,
  /susan/i,
];

function scoreVoice(voice: SpeechSynthesisVoice): number {
  const lang = (voice.lang || '').toLowerCase();
  if (!lang.startsWith('en')) return -1000;

  let score = 0;
  const name = voice.name || '';
  if (lang === 'en-us' || lang === 'en-gb') score += 20;
  else if (lang.startsWith('en-')) score += 10;

  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  if (isOffline) {
    if (voice.localService) score += 35;
    else score -= 40;
  } else if (!voice.localService) {
    score += 18;
  }
  if (
    /compact|espeak|robot|fluff|albert|bad news|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|organ|superstar|trinoids|whisper|zarvox/i.test(
      name
    )
  ) {
    score -= 200;
  }

  for (let i = 0; i < VOICE_PREFERENCE_PATTERNS.length; i++) {
    if (VOICE_PREFERENCE_PATTERNS[i].test(name)) {
      score += 45 - i;
      break;
    }
  }

  if (voice.default) score += 4;
  return score;
}

export function cleanVoiceLabel(name: string): string {
  return (
    name
      .replace(/Microsoft |Google |Online \(Natural\) - |English \(.*\)/gi, '')
      .replace(/\s+/g, ' ')
      .trim() || name
  );
}

export function listEnglishVoices(): BibleVoiceOption[] {
  if (!isBibleSpeechSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  return voices
    .map((v) => ({ voice: v, score: scoreVoice(v) }))
    .filter((x) => x.score > -500)
    .sort((a, b) => b.score - a.score)
    .map(({ voice, score }) => ({
      voiceURI: voice.voiceURI,
      name: voice.name,
      label: cleanVoiceLabel(voice.name),
      lang: voice.lang,
      isNeural: /natural|neural|wavenet|premium|enhanced/i.test(voice.name),
      score,
    }));
}

function resolveVoice(preferredVoiceURI?: string): SpeechSynthesisVoice | null {
  if (!isBibleSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const targetUri = preferredVoiceURI ?? loadUserPreferences().preferredVoiceURI;
  if (targetUri) {
    const exact = voices.find((v) => v.voiceURI === targetUri);
    if (exact) return exact;
  }

  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  if (cachedBestVoice && !(isOffline && !cachedBestVoice.localService)) {
    const stillPresent = voices.find((v) => v.voiceURI === cachedBestVoice?.voiceURI);
    if (stillPresent) return stillPresent;
  }

  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -Infinity;
  for (const voice of voices) {
    const s = scoreVoice(voice);
    if (s > bestScore) {
      bestScore = s;
      best = voice;
    }
  }
  if (best && bestScore > -500) {
    cachedBestVoice = best;
    return best;
  }
  return null;
}

export function preloadBibleVoices(): void {
  if (!isBibleSpeechSupported()) return;
  resolveVoice('');
  if (!voicesListenerAttached) {
    voicesListenerAttached = true;
    const resetVoice = () => {
      cachedBestVoice = null;
      resolveVoice('');
      voiceListListeners.forEach((fn) => fn());
    };
    try {
      window.speechSynthesis.addEventListener('voiceschanged', resetVoice);
      window.addEventListener('offline', resetVoice);
      window.addEventListener('online', resetVoice);
    } catch {
      // older WebView fallback
    }
  }
}

export function subscribeVoicesChanged(cb: () => void): () => void {
  preloadBibleVoices();
  voiceListListeners.add(cb);
  return () => {
    voiceListListeners.delete(cb);
  };
}

export function getActiveVoiceLabel(preferredVoiceURI?: string): string | null {
  const voice = resolveVoice(preferredVoiceURI);
  if (!voice) return null;
  return cleanVoiceLabel(voice.name);
}

function humanizeScriptureText(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\bvv\.\s*/gi, 'verses ')
    .replace(/\bv\.\s*/gi, 'verse ')
    .replace(/\s*—\s*/g, ', ')
    .replace(/\s*;\s*/g, '; ')
    .trim();
}

function splitLongTextIntoChunks(text: string, maxLen = 220): string[] {
  const cleaned = humanizeScriptureText(text);
  if (cleaned.length <= maxLen) return cleaned ? [cleaned] : [];

  const sentences = cleaned.match(/[^.!?]+[.!?]*/g) || [cleaned];
  const chunks: string[] = [];
  let buffer = '';

  for (const rawSentence of sentences) {
    const s = rawSentence.trim();
    if (!s) continue;
    if (!buffer) {
      if (s.length <= maxLen) {
        buffer = s;
      } else {
        const clauses = s.split(/(?<=[,;:])\s+/);
        let sub = '';
        for (const c of clauses) {
          if ((sub + ' ' + c).trim().length <= maxLen) {
            sub = (sub + ' ' + c).trim();
          } else {
            if (sub) chunks.push(sub);
            sub = c;
          }
        }
        if (sub) buffer = sub;
      }
    } else if ((buffer + ' ' + s).length <= maxLen) {
      buffer = `${buffer} ${s}`;
    } else {
      chunks.push(buffer);
      buffer = s;
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks;
}

interface SpeechSegment {
  text: string;
  verseIndex: number; // -1 for heading, 0..N-1 for verse
  verseNumber?: number;
}

let activeRunId = 0;
let pauseTimerId: number | null = null;
let pausedFlag = false;
let activeSegments: SpeechSegment[] = [];
let activeSegIndex = 0;
let activeCallbacks: BibleSpeechCallbacks = {};
let activeOptions: BibleSpeechOptions = {};

export interface BibleSpeechCallbacks {
  onStart?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onVerseChange?: (verseIndex: number, verseNumber?: number) => void;
  onEnd?: () => void;
  onError?: () => void;
}

export interface BibleSpeechOptions {
  rate?: number;
  voiceURI?: string;
  startVerseIndex?: number;
}

function clearPauseTimer(): void {
  if (pauseTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(pauseTimerId);
    pauseTimerId = null;
  }
}

export function stopNaturalSpeech(): void {
  activeRunId += 1;
  pausedFlag = false;
  clearPauseTimer();
  setNarrationDuckingActive(false);
  if (isBibleSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function pauseNaturalSpeech(): void {
  if (!isBibleSpeechSupported()) return;
  pausedFlag = true;
  clearPauseTimer();
  setNarrationDuckingActive(false);
  try {
    window.speechSynthesis.pause();
  } catch {
    // Some Android WebViews don't implement pause; fallback stays paused via pausedFlag
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  activeCallbacks.onPause?.();
}

export function resumeNaturalSpeech(): void {
  if (!isBibleSpeechSupported()) return;
  if (!pausedFlag) return;
  pausedFlag = false;
  setNarrationDuckingActive(true);
  try {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      activeCallbacks.onResume?.();
      return;
    }
  } catch {
    // fallback: restart current segment cleanly
  }
  // Restart from the current segment if WebView canceled during pause
  const resumeIdx = Math.max(0, Math.min(activeSegments.length - 1, activeSegIndex - 1));
  if (activeSegments.length > 0) {
    activeCallbacks.onResume?.();
    runSegmentLoop(resumeIdx, activeRunId);
  }
}

function runSegmentLoop(startIndex: number, runId: number): void {
  activeSegIndex = startIndex;

  const speakNext = () => {
    if (runId !== activeRunId || pausedFlag) return;
    if (activeSegIndex >= activeSegments.length) {
      setNarrationDuckingActive(false);
      activeCallbacks.onEnd?.();
      return;
    }

    const segment = activeSegments[activeSegIndex++];
    if (segment.verseIndex >= 0) {
      activeCallbacks.onVerseChange?.(segment.verseIndex, segment.verseNumber);
    }

    const prefs = loadUserPreferences();
    const voice = resolveVoice(activeOptions.voiceURI ?? prefs.preferredVoiceURI);
    const rate = Math.max(0.75, Math.min(1.3, activeOptions.rate ?? prefs.speechRate));

    const utterance = new SpeechSynthesisUtterance(segment.text);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang || 'en-US';
    } else {
      utterance.lang = 'en-US';
    }
    utterance.rate = rate;
    utterance.pitch = 0.98;
    utterance.volume = 1;

    utterance.onend = () => {
      if (runId !== activeRunId || pausedFlag) return;
      if (activeSegIndex >= activeSegments.length) {
        setNarrationDuckingActive(false);
        activeCallbacks.onEnd?.();
        return;
      }
      // Subtle breathing pause between segments so narration sounds calm and unhurried
      const nextVerse = activeSegments[activeSegIndex]?.verseIndex;
      const delay = nextVerse !== segment.verseIndex ? 300 : 210;
      pauseTimerId = window.setTimeout(speakNext, delay);
    };

    utterance.onerror = (ev) => {
      if (runId !== activeRunId || pausedFlag) return;
      if (ev.error === 'canceled' || ev.error === 'interrupted') {
        setNarrationDuckingActive(false);
        activeCallbacks.onEnd?.();
        return;
      }
      setNarrationDuckingActive(false);
      activeCallbacks.onError?.();
      activeCallbacks.onEnd?.();
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      setNarrationDuckingActive(false);
      activeCallbacks.onError?.();
      activeCallbacks.onEnd?.();
    }
  };

  speakNext();
}

export function speakNaturalText(
  text: string,
  callbacks: BibleSpeechCallbacks = {},
  options: BibleSpeechOptions = {}
): void {
  const chunks = splitLongTextIntoChunks(text, 220);
  if (!isBibleSpeechSupported() || chunks.length === 0) {
    callbacks.onEnd?.();
    return;
  }
  stopNaturalSpeech();
  const runId = activeRunId;
  preloadBibleVoices();
  activeSegments = chunks.map((c) => ({ text: c, verseIndex: 0 }));
  activeCallbacks = callbacks;
  activeOptions = options;
  pausedFlag = false;
  setNarrationDuckingActive(true);
  callbacks.onStart?.();
  runSegmentLoop(0, runId);
}

export function speakNaturalVerses(
  heading: string,
  verses: Array<{ verse?: number; text: string }>,
  callbacks: BibleSpeechCallbacks = {},
  options: BibleSpeechOptions = {}
): void {
  if (!isBibleSpeechSupported() || verses.length === 0) {
    callbacks.onEnd?.();
    return;
  }

  const startIdx = Math.max(0, Math.min(verses.length - 1, options.startVerseIndex ?? 0));
  const segments: SpeechSegment[] = [];
  if (startIdx === 0) {
    const cleanHeading = humanizeScriptureText(heading);
    if (cleanHeading) segments.push({ text: cleanHeading, verseIndex: -1 });
  }

  for (let i = startIdx; i < verses.length; i++) {
    const v = verses[i];
    const parts = splitLongTextIntoChunks(v.text, 220);
    for (const p of parts) {
      segments.push({ text: p, verseIndex: i, verseNumber: v.verse ?? i + 1 });
    }
  }

  if (segments.length === 0) {
    callbacks.onEnd?.();
    return;
  }

  stopNaturalSpeech();
  const runId = activeRunId;
  preloadBibleVoices();
  activeSegments = segments;
  activeCallbacks = callbacks;
  activeOptions = options;
  pausedFlag = false;
  setNarrationDuckingActive(true);
  callbacks.onStart?.();
  runSegmentLoop(0, runId);
}
