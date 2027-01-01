import { Capacitor } from '@capacitor/core';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const firebaseApp = initializeApp(firebaseConfig);

// CRITICAL: Explicit Enterprise database ID from firebase-applet-config.json.
// experimentalAutoDetectLongPolling lets Firestore use fast WebChannel streaming
// when supported and automatically fall back to long-polling in restricted iframes,
// mobile carriers, or proxies (avoiding 10s forced long-poll handshake stalls).
// Native Capacitor runs a single WebView, so persistentSingleTabManager avoids
// multi-tab IndexedDB lease contention; browsers keep persistentMultipleTabManager.
function createDbInstance(): Firestore {
  const isNative = Capacitor.isNativePlatform();
  try {
    return initializeFirestore(
      firebaseApp,
      {
        localCache: persistentLocalCache({
          tabManager: isNative
            ? persistentSingleTabManager({ forceOwnership: true })
            : persistentMultipleTabManager(),
        }),
        experimentalAutoDetectLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return initializeFirestore(
      firebaseApp,
      {
        localCache: memoryLocalCache(),
        experimentalAutoDetectLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  }
}

export const db = createDbInstance();

// Capacitor WebViews use IndexedDB persistence for Firebase JS auth. This keeps the
// native Google credential exchange on the same web-layer Firebase Auth instance.
function createAuthInstance() {
  if (!Capacitor.isNativePlatform()) {
    return getAuth(firebaseApp);
  }
  try {
    return initializeAuth(firebaseApp, { persistence: indexedDBLocalPersistence });
  } catch {
    return getAuth(firebaseApp);
  }
}

export const auth = createAuthInstance();
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Least-privilege Google Drive scope — allows creating/managing only folders & files created by this app.
export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;
export const TARGET_DEVOTION_DRIVE_EMAIL = 'greatawakeningfellowship@gmail.com';

export const driveGoogleProvider = new GoogleAuthProvider();
for (const scope of DRIVE_SCOPES) {
  driveGoogleProvider.addScope(scope);
}
driveGoogleProvider.setCustomParameters({
  prompt: 'select_account',
  login_hint: TARGET_DEVOTION_DRIVE_EMAIL,
});

// In-memory Drive access token cache ONLY (never stored in localStorage or sessionStorage).
// Google OAuth access tokens typically live 60 minutes; we treat them as stale after 55 minutes
// so admins get a clean prompt before an upload starts instead of failing mid-batch.
const DRIVE_TOKEN_LIFETIME_MS = 55 * 60 * 1000;
let cachedDriveAccessToken: string | null = null;
let cachedDriveEmail: string | null = null;
let cachedDriveExpiresAt = 0;

export function setDriveAccessToken(token: string | null, email: string | null): void {
  cachedDriveAccessToken = token;
  cachedDriveEmail = email ? email.trim().toLowerCase() : null;
  cachedDriveExpiresAt = token ? Date.now() + DRIVE_TOKEN_LIFETIME_MS : 0;
}

export function getDriveAccessToken(): string | null {
  if (!cachedDriveAccessToken) return null;
  if (cachedDriveExpiresAt > 0 && Date.now() >= cachedDriveExpiresAt) {
    cachedDriveAccessToken = null;
    cachedDriveEmail = null;
    cachedDriveExpiresAt = 0;
    return null;
  }
  return cachedDriveAccessToken;
}

export function getDriveTokenEmail(): string | null {
  if (!getDriveAccessToken()) return null;
  return cachedDriveEmail;
}

export function getDriveTokenExpiresAt(): number {
  return cachedDriveAccessToken ? cachedDriveExpiresAt : 0;
}

export function isDriveTokenConnected(): boolean {
  return Boolean(getDriveAccessToken());
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
  cachedDriveEmail = null;
  cachedDriveExpiresAt = 0;
}

onAuthStateChanged(auth, (currentUser) => {
  if (!currentUser) {
    clearDriveAccessToken();
  }
});

export const PRIMARY_OWNER_EMAIL = 'jkpem44@gmail.com';
export const FIREBASE_CONSOLE_DB_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;

async function testConnection() {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const message = error instanceof Error ? error.message.toLowerCase() : '';

    // Permission-denied proves the Firestore backend responded normally (default-deny rules).
    if (code === 'permission-denied' || message.includes('missing or insufficient permissions')) {
      return;
    }

    if (
      code === 'unavailable' ||
      code === 'failed-precondition' ||
      message.includes('the client is offline') ||
      message.includes('client is offline') ||
      message.includes('could not reach cloud firestore') ||
      message.includes("didn't respond") ||
      message.includes('unavailable')
    ) {
      console.warn(
        'Firestore is temporarily unreachable from this browser network. Community testimonies will appear once reconnected.'
      );
      return;
    }

    console.error('Please check your Firebase configuration.', error);
  }
}

void testConnection();
if (typeof window !== 'undefined') {
  window.addEventListener(
    'online',
    () => {
      void testConnection();
    },
    { once: true }
  );
}

