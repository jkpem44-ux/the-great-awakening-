import { Capacitor } from '@capacitor/core';

export type DeviceOs = 'android' | 'ios' | 'desktop';

export interface DeviceContext {
  os: DeviceOs;
  isNativeApp: boolean;
  isStandalonePwa: boolean;
  isAppMode: boolean;
  isMobile: boolean;
  saveLabel: string;
  platformLabel: string;
}

/**
 * Detects OS (Android, iPhone/iOS, laptop/desktop) and runtime context
 * (Capacitor native APK vs installed PWA vs browser tab) across all views.
 */
export function detectDeviceContext(): DeviceContext {
  let isNativeApp = false;
  try {
    isNativeApp = Capacitor.isNativePlatform();
  } catch {
    isNativeApp = false;
  }

  let isStandalonePwa = false;
  if (typeof window !== 'undefined') {
    try {
      const standaloneMatch = window.matchMedia?.('(display-mode: standalone)').matches;
      const iosStandalone = Boolean((window.navigator as { standalone?: boolean }).standalone);
      const viewParam = new URLSearchParams(window.location.search).get('view');
      isStandalonePwa = Boolean(standaloneMatch || iosStandalone || viewParam === 'app');
    } catch {
      isStandalonePwa = false;
    }
  }

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  let os: DeviceOs = 'desktop';
  if (/iPhone|iPad|iPod/i.test(ua)) {
    os = 'ios';
  } else if (/Macintosh/i.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1) {
    os = 'ios';
  } else if (/Android/i.test(ua) || (isNativeApp && os === 'desktop')) {
    os = 'android';
  } else if (
    typeof window !== 'undefined' &&
    /Mobile|Opera Mini|IEMobile/i.test(ua)
  ) {
    os = 'android';
  }

  const isMobile = isNativeApp || os !== 'desktop' || (typeof window !== 'undefined' && navigator.maxTouchPoints > 1 && window.innerWidth < 1024);
  const isAppMode = isNativeApp || isStandalonePwa;

  const saveLabel = isMobile ? 'Save to Phone' : 'Save to Computer';
  const platformLabel = isNativeApp
    ? 'Android App'
    : os === 'ios'
      ? isStandalonePwa
        ? 'iPhone Web App'
        : 'iPhone / iPad'
      : os === 'android'
        ? isStandalonePwa
          ? 'Android Web App'
          : 'Android Browser'
        : isStandalonePwa
          ? 'Desktop Web App'
          : 'Desktop / Laptop';

  return {
    os,
    isNativeApp,
    isStandalonePwa,
    isAppMode,
    isMobile,
    saveLabel,
    platformLabel,
  };
}

/**
 * Returns true on native Capacitor builds (Android/iOS), phones/tablets,
 * or narrow touch-first screens. Used to show accurate device-aware labels
 * such as "Save to Phone" vs "Save to Computer".
 */
export function isMobileOrNativeDevice(): boolean {
  return detectDeviceContext().isMobile;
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
