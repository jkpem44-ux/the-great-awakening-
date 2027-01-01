import { Capacitor } from '@capacitor/core';

export type DeviceOs = 'android' | 'ios' | 'desktop';
export type ShellTarget = 'native-android' | 'standalone-pwa' | 'web';

export interface DeviceContext {
  os: DeviceOs;
  isNativeApp: boolean;
  isNativeAndroid: boolean;
  isAndroidWebView: boolean;
  isDesktopBrowser: boolean;
  isStandalonePwa: boolean;
  isIosWebFallback: boolean;
  isAppMode: boolean;
  isMobile: boolean;
  shellTarget: ShellTarget;
  saveLabel: string;
  platformLabel: string;
}

const IOS_WEBAPP_FALLBACK_KEY = 'ga_ios_webapp_fallback_v1';
export const IOS_WEBAPP_MODE_EVENT = 'ga-ios-webapp-mode';

function detectNativePlatform(): { isNativeApp: boolean; nativePlatform: string } {
  try {
    const isNativeApp = Capacitor.isNativePlatform();
    const nativePlatform = isNativeApp ? Capacitor.getPlatform() : 'web';
    return { isNativeApp, nativePlatform };
  } catch {
    return { isNativeApp: false, nativePlatform: 'web' };
  }
}

function detectAndroidWebView(isNativeAndroid: boolean): boolean {
  if (isNativeAndroid) return true;
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Android/i.test(ua) && (/;\s*wv\)/i.test(ua) || /Version\/\d+\.\d+\s+Chrome\//i.test(ua));
}

function detectDeviceOs(isNativeAndroid: boolean): DeviceOs {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (isNativeAndroid) {
    return 'android';
  }
  // Explicitly recognize desktop operating systems (Windows, macOS desktop, Linux desktop, ChromeOS)
  if (/CrOS|Windows NT|Win64|WOW64/i.test(ua)) {
    return 'desktop';
  }
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return 'ios';
  }
  if (/Macintosh/i.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1) {
    return 'ios';
  }
  if (/Android/i.test(ua)) {
    return 'android';
  }
  if (/Macintosh|X11|Linux/i.test(ua)) {
    return 'desktop';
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
 * (native Capacitor Android / WebView vs OS standalone PWA vs standard browser).
 * Desktop/laptop browsers (Windows, macOS, Linux, ChromeOS) and regular mobile browsers
 * always stay on the web experience with zero Android-only walls or APK redirects.
 */
export function detectDeviceContext(): DeviceContext {
  const { isNativeApp, nativePlatform } = detectNativePlatform();
  const isNativeAndroid = isNativeApp && nativePlatform === 'android';
  const isAndroidWebView = detectAndroidWebView(isNativeAndroid);
  const os = detectDeviceOs(isNativeAndroid);
  const isStandalonePwa = !isNativeApp && isStandaloneAppDisplay();
  const isDesktopBrowser = !isNativeApp && !isAndroidWebView && os === 'desktop' && !isStandalonePwa;

  let isIosWebFallback = false;
  // Never allow regular browser visits (desktop/Android/iOS) to enter the App Shell via URL query params.
  // Clear any legacy browser fallback marker so public visitors stay strictly on the editorial website.
  if (typeof window !== 'undefined' && !isNativeApp && !isStandalonePwa) {
    try {
      window.localStorage.removeItem(IOS_WEBAPP_FALLBACK_KEY);
    } catch {
      // ignore storage errors
    }
    isIosWebFallback = false;
  }

  const isMobile =
    isNativeApp ||
    isAndroidWebView ||
    os !== 'desktop' ||
    (typeof window !== 'undefined' && navigator.maxTouchPoints > 1 && window.innerWidth < 1024);
  const isAppMode = isNativeApp || isStandalonePwa;
  const shellTarget: ShellTarget = isNativeAndroid
    ? 'native-android'
    : isStandalonePwa
      ? 'standalone-pwa'
      : 'web';

  const saveLabel = isMobile ? 'Save to Phone' : 'Save to Computer';
  const platformLabel = isNativeAndroid
    ? 'Android App'
    : os === 'ios'
      ? isStandalonePwa
        ? 'iPhone Web App'
        : 'iPhone / iPad'
      : os === 'android'
        ? isStandalonePwa
          ? 'Android Web App'
          : isAndroidWebView
            ? 'Android WebView'
            : 'Android Browser'
        : isStandalonePwa
          ? 'Desktop Web App'
          : 'Desktop / Laptop';

  return {
    os,
    isNativeApp,
    isNativeAndroid,
    isAndroidWebView,
    isDesktopBrowser,
    isStandalonePwa,
    isIosWebFallback,
    isAppMode,
    isMobile,
    shellTarget,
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
