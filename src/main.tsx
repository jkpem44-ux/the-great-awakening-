import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { hydratePersistentStorage } from './utils/persistentStorage.ts';
import { markCurrentBundleHealthy } from './utils/appUpdates.ts';
import './index.css';

// Only register the web service worker in browsers / iPhone Safari home-screen mode.
// Inside the standalone Capacitor Android APK, all app files are bundled locally.
if (
  typeof window !== 'undefined' &&
  !Capacitor.isNativePlatform() &&
  'serviceWorker' in navigator &&
  (!import.meta.env.DEV || Boolean(import.meta.hot))
) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    window.location.reload();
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
          void registration.update();
        }
      };
      // Check immediately and whenever user returns or reconnects
      checkNow();
      window.addEventListener('online', checkNow);
      window.addEventListener('focus', checkNow);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkNow();
        }
      });
      window.setInterval(checkNow, 5 * 60 * 1000);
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
