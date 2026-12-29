/**
 * Natural human-sounding Bible audio reader using the device's built-in
 * text-to-speech engine (window.speechSynthesis).
 *
 * - Requires ZERO microphone permission (playback only — never records audio).
 * - Selects the most natural / neural / enhanced English voice available.
 * - Splits long chapters into verse-sized segments so Android WebView never
 *   cuts off playback mid-chapter and adds gentle breathing pauses between verses.
 */

export function isBibleSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

let cachedBestVoice: SpeechSynthesisVoice | null = null;
let voicesListenerAttached = false;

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

  // Prefer high-quality online/neural voices over robotic legacy local synths
  if (!voice.localService) score += 18;
  if (/compact|espeak|robot|fluff|albert|bad news|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|organ|superstar|trinoids|whisper|zarvox/i.test(name)) {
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

function pickBestEnglishVoice(): SpeechSynthesisVoice | null {
  if (!isBibleSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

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
  pickBestEnglishVoice();
  if (!voicesListenerAttached) {
    voicesListenerAttached = true;
    try {
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        cachedBestVoice = null;
        pickBestEnglishVoice();
      });
    } catch {
      // older WebView fallback
    }
  }
}

export function getActiveVoiceLabel(): string | null {
  const voice = cachedBestVoice ?? pickBestEnglishVoice();
  if (!voice) return null;
  return voice.name.replace(/Microsoft |Google |Online \(Natural\) - |English \(.*\)/gi, '').trim() || voice.name;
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
        // Split extra-long verse at commas/semicolons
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

let activeRunId = 0;
let pauseTimerId: number | null = null;

export interface BibleSpeechCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export function stopNaturalSpeech(): void {
  activeRunId += 1;
  if (pauseTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(pauseTimerId);
    pauseTimerId = null;
  }
  if (isBibleSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function speakSequence(segments: string[], callbacks: BibleSpeechCallbacks = {}): void {
  if (!isBibleSpeechSupported() || segments.length === 0) {
    callbacks.onEnd?.();
    return;
  }

  stopNaturalSpeech();
  const runId = activeRunId;
  preloadBibleVoices();
  const voice = cachedBestVoice ?? pickBestEnglishVoice();

  let index = 0;
  callbacks.onStart?.();

  const speakNext = () => {
    if (runId !== activeRunId) return;
    if (index >= segments.length) {
      callbacks.onEnd?.();
      return;
    }

    const segment = segments[index++];
    const utterance = new SpeechSynthesisUtterance(segment);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang || 'en-US';
    } else {
      utterance.lang = 'en-US';
    }
    // Calm, warm, human devotional cadence
    utterance.rate = 0.9;
    utterance.pitch = 0.98;
    utterance.volume = 1;

    utterance.onend = () => {
      if (runId !== activeRunId) return;
      if (index >= segments.length) {
        callbacks.onEnd?.();
        return;
      }
      // Subtle breathing pause between segments so it sounds natural & unhurried
      pauseTimerId = window.setTimeout(speakNext, 240);
    };

    utterance.onerror = (ev) => {
      if (runId !== activeRunId) return;
      // Ignore cancel events triggered intentionally
      if (ev.error === 'canceled' || ev.error === 'interrupted') {
        callbacks.onEnd?.();
        return;
      }
      callbacks.onError?.();
      callbacks.onEnd?.();
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      callbacks.onError?.();
      callbacks.onEnd?.();
    }
  };

  speakNext();
}

export function speakNaturalText(text: string, callbacks: BibleSpeechCallbacks = {}): void {
  const chunks = splitLongTextIntoChunks(text, 220);
  speakSequence(chunks, callbacks);
}

export function speakNaturalVerses(
  heading: string,
  verses: Array<{ text: string }>,
  callbacks: BibleSpeechCallbacks = {}
): void {
  const segments: string[] = [];
  const cleanHeading = humanizeScriptureText(heading);
  if (cleanHeading) segments.push(cleanHeading);

  for (const v of verses) {
    const parts = splitLongTextIntoChunks(v.text, 220);
    segments.push(...parts);
  }
  speakSequence(segments, callbacks);
}
