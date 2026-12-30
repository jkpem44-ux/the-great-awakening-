import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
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

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
