import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { hydratePersistentStorage } from './utils/persistentStorage.ts';
import {
  autoCheckAndApplyWebUpdate,
  cleanupUpdateQueryParams,
  markCurrentBundleHealthy,
} from './utils/appUpdates.ts';
import './index.css';

// Only register the web service worker in browsers / iPhone Safari home-screen mode.
// Inside the standalone Capacitor Android APK, all app files are bundled locally.
if (typeof window !== 'undefined') {
  cleanupUpdateQueryParams();
}

if (
  typeof window !== 'undefined' &&
  !Capacitor.isNativePlatform() &&
  'serviceWorker' in navigator &&
  (!import.meta.env.DEV || Boolean(import.meta.hot))
) {
  let refreshing = false;
  const SW_RELOAD_GUARD_KEY = 'ga_sw_ctrl_reload_at_v1';
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    try {
      const last = Number(window.sessionStorage.getItem(SW_RELOAD_GUARD_KEY) || '0');
      if (Number.isFinite(last) && Date.now() - last < 20_000) return;
      window.sessionStorage.setItem(SW_RELOAD_GUARD_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
    refreshing = true;
    const url = new URL(window.location.href);
    url.searchParams.set('_r', String(Date.now()));
    window.location.replace(url.toString());
  });

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      void updateSW(true);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const checkNow = () => {
        if (navigator.onLine) {
          void registration.update().catch(() => undefined);
          void autoCheckAndApplyWebUpdate();
        }
      };
      // Check shortly after boot and whenever user returns or reconnects
      window.setTimeout(checkNow, 1800);
      window.addEventListener('online', checkNow);
      window.addEventListener('focus', checkNow);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkNow();
        }
      });
      window.setInterval(checkNow, 3 * 60 * 1000);
    },
  });
}

async function bootstrapApp() {
  await hydratePersistentStorage(220);

  createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );

  // Record this bundle as last-known-good once initial render stays stable
  if (typeof window !== 'undefined') {
    window.setTimeout(() => {
      markCurrentBundleHealthy();
    }, 4000);
  }
}

void bootstrapApp();
