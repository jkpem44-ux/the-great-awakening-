import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, initializeFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// CRITICAL: Explicit Enterprise database ID from firebase-applet-config.json.
// experimentalAutoDetectLongPolling prevents 10s WebChannel backend timeouts
// inside sandboxed iframes, mobile carriers, and strict proxies/firewalls.
export const db = initializeFirestore(
  app,
  {
    experimentalAutoDetectLongPolling: true,
  },
  firebaseConfig.firestoreDatabaseId
);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const PRIMARY_OWNER_EMAIL = 'jkpem44@gmail.com';
export const FIREBASE_CONSOLE_DB_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;

async function testConnection() {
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

    if (code === 'unavailable' || message.includes('the client is offline')) {
      console.warn(
        'Firestore is temporarily unreachable from this browser network. Community testimonies will appear once reconnected.'
      );
      return;
    }

    console.error('Please check your Firebase configuration.', error);
  }
}

void testConnection();
