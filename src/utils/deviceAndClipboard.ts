import { Capacitor } from '@capacitor/core';

export type DeviceOs = 'android' | 'ios' | 'desktop';

export interface DeviceContext {
  os: DeviceOs;
  isNativeApp: boolean;
  isStandalonePwa: boolean;
  isIosWebFallback: boolean;
  isAppMode: boolean;
  isMobile: boolean;
  saveLabel: string;
  platformLabel: string;
}

const IOS_WEBAPP_FALLBACK_KEY = 'ga_ios_webapp_fallback_v1';
export const IOS_WEBAPP_MODE_EVENT = 'ga-ios-webapp-mode';

function detectDeviceOs(isNativeApp: boolean): DeviceOs {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return 'ios';
  }
  if (/Macintosh/i.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1) {
    return 'ios';
  }
  if (/Android/i.test(ua) || isNativeApp) {
    return 'android';
  }
  if (typeof window !== 'undefined' && /Mobile|Opera Mini|IEMobile/i.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

export function isStandaloneAppDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const standaloneMatch = window.matchMedia?.('(display-mode: standalone)').matches;
    const iosStandalone = Boolean((window.navigator as { standalone?: boolean }).standalone);
    return Boolean(standaloneMatch || iosStandalone);
  } catch {
    return false;
  }
}

export function setIosWebAppFallback(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (enabled) {
      window.localStorage.setItem(IOS_WEBAPP_FALLBACK_KEY, '1');
    } else {
      window.localStorage.removeItem(IOS_WEBAPP_FALLBACK_KEY);
    }
    const url = new URL(window.location.href);
    url.searchParams.delete('view');
    if (enabled) {
      url.searchParams.set('view', 'app');
    }
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    window.dispatchEvent(new CustomEvent(IOS_WEBAPP_MODE_EVENT, { detail: enabled }));
  } catch {
    // ignore storage/history errors
  }
}

/**
 * Detects OS (Android, iPhone/iOS, laptop/desktop) and runtime context
 * (Capacitor native APK vs OS standalone PWA vs iPhone web-app fallback vs website).
 * Desktop/laptop and Android mobile browsers stay on the website experience by default,
 * ignoring ?view=app unless running inside Capacitor or an installed OS standalone PWA.
 */
export function detectDeviceContext(): DeviceContext {
  let isNativeApp = false;
  try {
    isNativeApp = Capacitor.isNativePlatform();
  } catch {
    isNativeApp = false;
  }

  const os = detectDeviceOs(isNativeApp);
  const isStandalonePwa = isStandaloneAppDisplay();

  let isIosWebFallback = false;
  if (typeof window !== 'undefined' && os === 'ios' && !isNativeApp && !isStandalonePwa) {
    try {
      const viewParam = new URLSearchParams(window.location.search).get('view');
      if (viewParam === 'app') {
        window.localStorage.setItem(IOS_WEBAPP_FALLBACK_KEY, '1');
        isIosWebFallback = true;
      } else if (viewParam === 'web') {
        window.localStorage.removeItem(IOS_WEBAPP_FALLBACK_KEY);
        isIosWebFallback = false;
      } else {
        isIosWebFallback = window.localStorage.getItem(IOS_WEBAPP_FALLBACK_KEY) === '1';
      }
    } catch {
      isIosWebFallback = false;
    }
  }

  const isMobile =
    isNativeApp ||
    os !== 'desktop' ||
    (typeof window !== 'undefined' && navigator.maxTouchPoints > 1 && window.innerWidth < 1024);
  const isAppMode = isNativeApp || isStandalonePwa || isIosWebFallback;

  const saveLabel = isMobile ? 'Save to Phone' : 'Save to Computer';
  const platformLabel = isNativeApp
    ? 'Android App'
    : os === 'ios'
      ? isStandalonePwa || isIosWebFallback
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
    isIosWebFallback,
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
