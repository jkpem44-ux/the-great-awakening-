import { Capacitor } from '@capacitor/core';

/**
 * Returns true on native Capacitor builds (Android/iOS), phones/tablets,
 * or narrow touch-first screens. Used to show accurate device-aware labels
 * such as "Save to Phone" vs "Save to Computer".
 */
export function isMobileOrNativeDevice(): boolean {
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

/**
 * Copies plain text using the async Clipboard API when available, and falls
 * back to a temporary hidden textarea + execCommand('copy') for Android
 * WebView and restricted browser contexts.
 */
export async function copyTextWithFallback(value: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // fall through to textarea fallback
    }
  }
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}
