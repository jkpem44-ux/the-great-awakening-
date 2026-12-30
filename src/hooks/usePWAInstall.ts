import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Module-level store so every Install/Download button and the floating prompt bar
// receive the beforeinstallprompt event even if they mount after it fires.
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedInstalled = false;
let listenersAttached = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((cb) => cb());
}

function detectNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    detectNativeApp() ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function ensureGlobalListeners() {
  if (typeof window === 'undefined' || listenersAttached) return;
  listenersAttached = true;
  sharedInstalled = detectStandalone();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    sharedInstalled = true;
    sharedDeferredPrompt = null;
    notifySubscribers();
  });
}

export function usePWAInstall() {
  const [, forceUpdate] = useState(0);
  const [isIOS] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const ua = window.navigator.userAgent || '';
    return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  });
  const [isAndroid] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return /Android/i.test(window.navigator.userAgent || '') || detectNativeApp();
  });
  const [isInAppBrowser] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const ua = (window.navigator.userAgent || '').toLowerCase();
    return /whatsapp|fban|fbav|instagram|tiktok|bytedancewebview|snapchat|line\//.test(ua);
  });
  const [isNativeApp] = useState<boolean>(() => detectNativeApp());

  useEffect(() => {
    ensureGlobalListeners();
    sharedInstalled = detectStandalone();

    const onStoreChange = () => forceUpdate((n) => n + 1);
    subscribers.add(onStoreChange);

    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayModeChange = () => {
      sharedInstalled = detectStandalone();
      onStoreChange();
    };
    mq?.addEventListener?.('change', onDisplayModeChange);

    // Sync immediately in case the prompt fired right before mount
    onStoreChange();

    return () => {
      subscribers.delete(onStoreChange);
      mq?.removeEventListener?.('change', onDisplayModeChange);
    };
  }, []);

  const install = async () => {
    if (!sharedDeferredPrompt) return false;
    await sharedDeferredPrompt.prompt();
    const { outcome } = await sharedDeferredPrompt.userChoice;
    if (outcome === 'accepted') {
      sharedInstalled = true;
      sharedDeferredPrompt = null;
      notifySubscribers();
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(sharedDeferredPrompt),
    isInstalled: sharedInstalled,
    isNativeApp,
    isIOS,
    isAndroid,
    isInAppBrowser,
    install,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
