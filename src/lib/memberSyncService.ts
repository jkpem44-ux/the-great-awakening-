import { Capacitor } from '@capacitor/core';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreErrors';
import type {
  BibleFontSize,
  BibleHighlightEntry,
  BibleNoteEntry,
  BibleReadingTheme,
  BibleStudyStore,
  HighlightColor,
} from '../utils/bibleStudyStorage';
import {
  isValidTrackerIdFormat,
  PRAYER_CATEGORIES,
  PRAYER_REQUEST_LIMITS,
  type PrayerCategory,
  type PrayerStatus,
  type SavedPrayerReceipt,
} from './prayerRequestsService';
import {
  sanitizePreferences,
  type UserPreferences,
} from '../utils/userPreferences';
import {
  mergeCloudFaithGrowth,
  sanitizeFaithGrowth,
  type FaithGrowthState,
} from '../utils/faithGrowthStorage';
import {
  clearSyncItem,
  enqueueSyncItem,
  loadSyncQueue,
} from '../utils/syncQueue';
import { flushQueuedLeaderQuote } from './leaderQuotesService';

const GUEST_PREF_KEY = 'ga_member_guest_mode_v1';

const VALID_HIGHLIGHT_COLORS: readonly HighlightColor[] = [
  'yellow',
  'gold',
  'amber',
  'orange',
  'peach',
  'coral',
  'red',
  'rose',
  'pink',
  'magenta',
  'lavender',
  'purple',
  'indigo',
  'navy',
  'blue',
  'sky',
  'aqua',
  'teal',
  'mint',
  'green',
  'lime',
  'sage',
  'olive',
  'brown',
  'stone',
  'gray',
];

const VALID_FONT_SIZES: readonly BibleFontSize[] = ['sm', 'md', 'lg', 'xl'];

// ---------- Native App Detection ----------
export function isNativeAndroidApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export const NATIVE_GOOGLE_SIGN_IN_MESSAGE =
  'Google sign-in is still finishing setup for the Android app. Please use Email & Password above to create your account or sign in right inside the app, or continue as a guest.';

export const EMAIL_REGEX = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;
export const PHONE_REGEX = /^\+?[0-9\s()\-]{7,30}$/;

export interface MemberProfileRecord {
  displayName: string;
  email: string;
  phone: string;
}

// ---------- Guest Mode Preference ----------
export function hasChosenGuestMode(): boolean {
  try {
    return window.localStorage.getItem(GUEST_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

export const GUEST_MODE_CHANGED_EVENT = 'ga-guest-mode-changed';

export function setGuestModePreference(enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(GUEST_PREF_KEY, '1');
    } else {
      window.localStorage.removeItem(GUEST_PREF_KEY);
    }
    window.dispatchEvent(new CustomEvent(GUEST_MODE_CHANGED_EVENT, { detail: { enabled } }));
  } catch {
    // ignore storage errors
  }
}

// ---------- Auth Error Formatting ----------
function formatMemberAuthErrorFriendly(
  error: unknown,
  method: 'google' | 'email' | 'reset' = 'google'
): string {
  const errorRecord = typeof error === 'object' && error !== null ? (error as Record<string, unknown>) : null;
  const code = typeof errorRecord?.code === 'string' ? errorRecord.code : '';
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : typeof errorRecord?.message === 'string'
          ? errorRecord.message
          : '';
  const message = rawMessage.toLowerCase();
  const normalizedCode = code.toLowerCase().replace(/_/g, '-');
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  if (code === 'auth/native-webview-unsupported') {
    return NATIVE_GOOGLE_SIGN_IN_MESSAGE;
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    normalizedCode === 'sign-in-canceled' ||
    message.includes('canceled by user') ||
    message.includes('cancelled by user')
  ) {
    return 'Google sign-in window was closed before finishing. Please try again whenever you are ready.';
  }
  if (normalizedCode === 'credential-not-available') {
    return 'Android returned from Google, but could not provide a sign-in credential. Please update Google Play services and try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'The sign-in popup was blocked by your browser or preview frame. Open the app in a full browser tab, allow popups, or use Email & Password / Guest mode here.';
  }
  if (code === 'auth/operation-not-allowed') {
    if (method === 'google') {
      return 'Google Sign-In is not enabled in Firebase Authentication yet. Turn on the Google provider in Firebase Console, or use Email & Password / Continue as Guest in the meantime.';
    }
    return 'Email & Password sign-in is not turned on yet in Firebase Authentication. Try Sign in with Google or Continue as Guest.';
  }
  if (code === 'auth/unauthorized-domain') {
    return host
      ? `Google Sign-In is not authorized for "${host}" yet. Add this domain under Firebase Console → Authentication → Settings → Authorized domains, or continue with Email & Password / Guest mode.`
      : 'Google Sign-In is not yet authorized for this web address. Add this domain in Firebase Authentication → Authorized domains, or try Email & Password / Continue as Guest.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Switch to Sign In to connect that account — your saved notes and progress on this device will merge safely.';
  }
  if (code === 'auth/credential-already-in-use') {
    return 'That Google account or email is already linked to another Fellowship account. Try signing in directly to that account instead.';
  }
  if (code === 'auth/provider-already-linked') {
    return 'This sign-in method is already linked to your account.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account with this email already exists using a different sign-in method. Please sign in with your original method.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/weak-password') {
    return 'Please choose a stronger password (at least 6 characters).';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    if (method === 'google' && code === 'auth/invalid-credential') {
      return 'Google approved the account, but Firebase rejected the sign-in credential. Please contact fellowship support with error code auth/invalid-credential.';
    }
    return 'Incorrect email or password. Please check your details or tap Forgot Password.';
  }
  if (code === 'auth/user-disabled') {
    return 'This account has been disabled. Please contact fellowship leadership.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a few minutes and try again.';
  }
  if (
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported' ||
    code === 'auth/internal-error' ||
    message.includes('third-party') ||
    message.includes('cross-origin') ||
    message.includes('web storage')
  ) {
    return isNativeAndroidApp()
      ? NATIVE_GOOGLE_SIGN_IN_MESSAGE
      : 'Google sign-in could not run inside this embedded preview frame (popups or storage cookies may be restricted). Open the live published URL in a new tab, or use Email & Password / Guest mode here.';
  }
  if (
    code === 'auth/invalid-action-code' ||
    message.includes('requested action is invalid') ||
    message.includes('developer_error') ||
    message.includes('no credential available') ||
    message.includes('cannot find a matching credential') ||
    message.includes('10:') ||
    message.includes('not configured')
  ) {
    return NATIVE_GOOGLE_SIGN_IN_MESSAGE;
  }
  if (code === 'auth/network-request-failed') {
    return 'Network connection interrupted. Please check your internet and try again.';
  }
  if (
    normalizedCode === 'auth/permission-denied-on-the-service' ||
    normalizedCode === 'permission-denied-on-the-service' ||
    message.includes('permission-denied-on-the-service') ||
    message.includes('permission denied on the service')
  ) {
    const actionLabel =
      method === 'google'
        ? 'Google approved your account, but Firebase Authentication rejected the request'
        : method === 'reset'
          ? 'Firebase Authentication rejected the password reset request'
          : 'Firebase Authentication rejected the email sign-in request';
    if (isNativeAndroidApp()) {
      return `${actionLabel} (auth/permission-denied-on-the-service). This app's origin (https://localhost) is currently blocked by the Firebase project's API key referrer restriction, so Google and Email sign-in are both paused inside the Android app until https://localhost/* is allowed in Google Cloud Console. You can continue as a guest offline here, or sign in on the web app at the-great-awakening.fellowship-c.workers.dev.`;
    }
    return `${actionLabel} (auth/permission-denied-on-the-service). This website origin is currently blocked by the Firebase project's API key referrer restriction. Please continue as a guest while project access is updated.`;
  }
  if (message.includes('access_denied') || message.includes('verification')) {
    return 'Google sign-in is temporarily limited while app verification completes. You can use Email & Password or Continue as Guest right away.';
  }
  if (isNativeAndroidApp() && method === 'google') {
    const safeMessage = rawMessage
      .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[hidden token]')
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email]')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
    const detail = code || safeMessage;
    return detail
      ? `Google returned from account approval, but Firebase could not finish sign-in. Error: ${detail}`
      : 'Google returned from account approval, but Firebase could not finish sign-in. Please share this error screen with support.';
  }
  return 'Could not complete sign-in right now. Please try Email & Password or Continue as Guest, or retry in a full browser tab.';
}

export function getMemberAuthErrorDetails(error: unknown): { code: string; message: string } {
  const errorRecord = typeof error === 'object' && error !== null ? (error as Record<string, unknown>) : null;
  const code = typeof errorRecord?.code === 'string' ? errorRecord.code : '';
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : typeof errorRecord?.message === 'string'
          ? errorRecord.message
          : '';
  return { code, message };
}

export function logMemberAuthError(error: unknown, context = 'Google sign-in'): void {
  const details = getMemberAuthErrorDetails(error);
  console.error(`${context} failed`, {
    code: details.code || '(no error code)',
    message: details.message || '(no error message)',
  });
}

export function formatMemberAuthError(
  error: unknown,
  method: 'google' | 'email' | 'reset' = 'google'
): string {
  const friendlyMessage = formatMemberAuthErrorFriendly(error, method);
  if (method !== 'google') return friendlyMessage;
  const { code } = getMemberAuthErrorDetails(error);
  const normalizedCode = code.toLowerCase().replace(/_/g, '-');
  if (
    normalizedCode === 'auth/popup-closed-by-user' ||
    normalizedCode === 'auth/cancelled-popup-request' ||
    normalizedCode === 'sign-in-canceled'
  ) {
    return friendlyMessage;
  }
  return code && !friendlyMessage.includes(code)
    ? `${friendlyMessage}\n\nCode: ${code}`
    : friendlyMessage;
}

// ---------- Google Sign-In (Web Popup + Native Android Credential Manager) ----------
export async function signInMemberWithGoogle(): Promise<User> {
  if (isNativeAndroidApp()) {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
    console.info('[Google sign-in] Requesting the Android Google credential.');
    const result = await FirebaseAuthentication.signInWithGoogle({
      skipNativeAuth: true,
    });
    const idToken = result.credential?.idToken;
    if (!idToken) {
      const err = new Error(NATIVE_GOOGLE_SIGN_IN_MESSAGE) as Error & { code?: string };
      err.code = 'auth/native-webview-unsupported';
      throw err;
    }
    const credential = GoogleAuthProvider.credential(idToken);
    console.info('[Google sign-in] Exchanging the credential with Firebase Authentication.');
    const userCredential = await signInWithCredential(auth, credential);
    setGuestModePreference(false);
    return userCredential.user;
  }
  const credential = await signInWithPopup(auth, googleProvider);
  setGuestModePreference(false);
  return credential.user;
}

// ---------- Email & Password Accounts (Works Everywhere: Web, Safari, Android APK) ----------
export async function signInMemberWithEmail(email: string, password: string): Promise<User> {
  const cleanEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(cleanEmail)) {
    const err = new Error('Please enter a valid email address.') as Error & { code?: string };
    err.code = 'auth/invalid-email';
    throw err;
  }
  const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
  setGuestModePreference(false);
  return userCredential.user;
}

export async function createMemberAccountWithEmail(
  displayName: string,
  email: string,
  password: string,
  phone = ''
): Promise<User> {
  const cleanName = clip(displayName, 80);
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = clip(phone, 30);

  if (cleanName.length < 2) {
    throw new Error('Please enter your name (at least 2 characters).');
  }
  if (!EMAIL_REGEX.test(cleanEmail)) {
    const err = new Error('Please enter a valid email address.') as Error & { code?: string };
    err.code = 'auth/invalid-email';
    throw err;
  }
  if (password.length < 6) {
    const err = new Error('Please choose a password with at least 6 characters.') as Error & {
      code?: string;
    };
    err.code = 'auth/weak-password';
    throw err;
  }
  if (cleanPhone.length > 0 && !PHONE_REGEX.test(cleanPhone)) {
    throw new Error('Please enter a valid phone number, or leave it blank.');
  }

  const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  const user = userCredential.user;

  await updateProfile(user, { displayName: cleanName }).catch(() => {
    // Non-blocking: profile doc also stores displayName
  });

  await saveMemberProfile(user.uid, {
    displayName: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
  }).catch(() => {
    // Non-blocking during signup
  });

  await sendEmailVerification(user).catch(() => {
    // User can resend verification inside their account screen
  });

  setGuestModePreference(false);
  return user;
}

export async function sendMemberPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(cleanEmail)) {
    const err = new Error('Please enter a valid email address.') as Error & { code?: string };
    err.code = 'auth/invalid-email';
    throw err;
  }
  await sendPasswordResetEmail(auth, cleanEmail);
}

export async function resendMemberVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

// ---------- Guest Account Linking (Google & Email/Password — Preserves Local User Data) ----------
export function getUserAuthProvidersSummary(user: User | null): {
  isGuestSession: boolean;
  hasGoogle: boolean;
  hasEmailPassword: boolean;
} {
  if (!user) {
    return { isGuestSession: true, hasGoogle: false, hasEmailPassword: false };
  }
  const providerIds = new Set((user.providerData || []).map((p) => p.providerId));
  return {
    isGuestSession: Boolean(user.isAnonymous) || providerIds.size === 0,
    hasGoogle: providerIds.has('google.com'),
    hasEmailPassword: providerIds.has('password'),
  };
}

/**
 * Links a guest session (either Firebase anonymous user or local guest mode) to a Google account
 * while keeping all saved local notes, highlights, streaks, rewards, and preferences intact.
 */
export async function linkGuestAccountWithGoogle(): Promise<User> {
  const current = auth.currentUser;
  if (current && current.isAnonymous) {
    if (isNativeAndroidApp()) {
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
      const result = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
      const idToken = result.credential?.idToken;
      if (!idToken) {
        const err = new Error(NATIVE_GOOGLE_SIGN_IN_MESSAGE) as Error & { code?: string };
        err.code = 'auth/native-webview-unsupported';
        throw err;
      }
      const cred = GoogleAuthProvider.credential(idToken);
      const linked = await linkWithCredential(current, cred);
      setGuestModePreference(false);
      await saveMemberProfile(linked.user.uid, {
        displayName: linked.user.displayName || 'Fellowship Member',
        email: linked.user.email || '',
        phone: '',
      }).catch(() => undefined);
      return linked.user;
    }
    const linked = await linkWithPopup(current, googleProvider);
    setGuestModePreference(false);
    await saveMemberProfile(linked.user.uid, {
      displayName: linked.user.displayName || 'Fellowship Member',
      email: linked.user.email || '',
      phone: '',
    }).catch(() => undefined);
    return linked.user;
  }

  // Local guest mode (no Firebase UID yet): sign in with Google so App's auth listener
  // automatically merges all local preferences, streaks, rewards, and queued items to the cloud.
  return signInMemberWithGoogle();
}

/**
 * Links a guest session (either Firebase anonymous user or local guest mode) to an email/password
 * login while keeping all saved local notes, highlights, streaks, rewards, and preferences intact.
 */
export async function linkGuestAccountWithEmail(
  displayName: string,
  email: string,
  password: string,
  phone = ''
): Promise<User> {
  const cleanName = clip(displayName, 80);
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = clip(phone, 30);

  if (cleanName.length < 2) {
    throw new Error('Please enter your name (at least 2 characters).');
  }
  if (!EMAIL_REGEX.test(cleanEmail)) {
    const err = new Error('Please enter a valid email address.') as Error & { code?: string };
    err.code = 'auth/invalid-email';
    throw err;
  }
  if (password.length < 6) {
    const err = new Error('Please choose a password with at least 6 characters.') as Error & {
      code?: string;
    };
    err.code = 'auth/weak-password';
    throw err;
  }
  if (cleanPhone.length > 0 && !PHONE_REGEX.test(cleanPhone)) {
    throw new Error('Please enter a valid phone number, or leave it blank.');
  }

  const current = auth.currentUser;
  if (current && current.isAnonymous) {
    const cred = EmailAuthProvider.credential(cleanEmail, password);
    const linked = await linkWithCredential(current, cred);
    await updateProfile(linked.user, { displayName: cleanName }).catch(() => undefined);
    await saveMemberProfile(linked.user.uid, {
      displayName: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
    }).catch(() => undefined);
    await sendEmailVerification(linked.user).catch(() => undefined);
    setGuestModePreference(false);
    return linked.user;
  }

  // Local guest mode: create permanent email/password account so App merges local data seamlessly.
  return createMemberAccountWithEmail(cleanName, cleanEmail, password, cleanPhone);
}

export async function signOutMember(): Promise<void> {
  if (isNativeAndroidApp()) {
    try {
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
      await FirebaseAuthentication.signOut();
    } catch {
      // Ignore native signOut cleanup failures
    }
  }
  await signOut(auth);
  setGuestModePreference(false);
}

// ---------- Helpers ----------
export function makeSafeVerseDocId(key: string): string {
  const cleaned = key
    .toLowerCase()
    .replace(/\|/g, '__')
    .replace(/[^a-z0-9_\-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return cleaned.slice(0, 120) || 'verse';
}

function clip(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate?: unknown }).toDate === 'function') {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      // fall through
    }
  }
  if (typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value))) {
    return value;
  }
  return '1970-01-01T00:00:00.000Z';
}

function isValidHighlightColor(val: unknown): val is HighlightColor {
  return typeof val === 'string' && (VALID_HIGHLIGHT_COLORS as readonly string[]).includes(val);
}

function isValidFontSize(val: unknown): val is BibleFontSize {
  return typeof val === 'string' && (VALID_FONT_SIZES as readonly string[]).includes(val);
}

function isValidCategory(val: unknown): val is PrayerCategory {
  return typeof val === 'string' && (PRAYER_CATEGORIES as readonly string[]).includes(val);
}

function toHighlightPayload(entry: BibleHighlightEntry) {
  return {
    key: clip(entry.key, 80),
    book: clip(entry.book, 40),
    chapter: clampInt(entry.chapter, 1, 150),
    verse: clampInt(entry.verse, 1, 200),
    ref: clip(entry.ref, 60),
    textPreview: clip(entry.textPreview ?? '', 240),
    color: isValidHighlightColor(entry.color) ? entry.color : 'gold',
    updatedAt: serverTimestamp(),
  };
}

function toNotePayload(entry: BibleNoteEntry) {
  return {
    key: clip(entry.key, 80),
    book: clip(entry.book, 40),
    chapter: clampInt(entry.chapter, 1, 150),
    verse: clampInt(entry.verse, 1, 200),
    ref: clip(entry.ref, 60),
    textPreview: clip(entry.textPreview ?? '', 240),
    note: clip(entry.note, 5000),
    updatedAt: serverTimestamp(),
  };
}

function toStudyStatePayload(
  lastBook: string,
  lastChapter: number,
  fontSize: BibleFontSize,
  theme: BibleReadingTheme
) {
  return {
    lastBook: clip(lastBook, 40),
    lastChapter: clampInt(lastChapter, 1, 150),
    fontSize: isValidFontSize(fontSize) ? fontSize : 'md',
    theme: theme === 'night' ? 'night' : 'parchment',
    updatedAt: serverTimestamp(),
  };
}

function toReceiptPayload(receipt: SavedPrayerReceipt) {
  const payload: Record<string, unknown> = {
    trackerId: receipt.trackerId,
    requestId: clip(receipt.requestId ?? '', 128),
    name: clip(receipt.name ?? '', PRAYER_REQUEST_LIMITS.NAME_MAX),
    phone: clip(receipt.phone ?? '', PRAYER_REQUEST_LIMITS.PHONE_MAX),
    category: isValidCategory(receipt.category) ? receipt.category : 'Other',
    body: clip(receipt.body ?? '', PRAYER_REQUEST_LIMITS.BODY_MAX),
    snippet: clip(receipt.snippet ?? '', PRAYER_REQUEST_LIMITS.SNIPPET_MAX),
    status: receipt.status === 'praying' || receipt.status === 'answered' ? receipt.status : 'new',
    removalRequested: Boolean(receipt.removalRequested),
    shareAnsweredPrayer: Boolean(receipt.shareAnsweredPrayer),
    removedByAdmin: Boolean(receipt.removedByAdmin),
    createdAtIso: clip(receipt.createdAtIso || new Date().toISOString(), 40),
    updatedAt: serverTimestamp(),
  };
  if (receipt.removalReason && receipt.removalReason.trim().length > 0) {
    payload.removalReason = clip(receipt.removalReason, PRAYER_REQUEST_LIMITS.REMOVAL_REASON_MAX);
  }
  if (receipt.answeredNote && receipt.answeredNote.trim().length > 0) {
    payload.answeredNote = clip(receipt.answeredNote, PRAYER_REQUEST_LIMITS.ANSWERED_NOTE_MAX);
  }
  return payload;
}

// ---------- Bible Study Cloud Sync ----------
export async function loadAndMergeCloudBibleStudy(
  uid: string,
  localStore: BibleStudyStore
): Promise<{ store: BibleStudyStore; mergedLocalCount: number }> {
  const statePath = `users/${uid}/studyState/main`;
  try {
    const [stateSnap, hlSnap, noteSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid, 'studyState', 'main')),
      getDocs(query(collection(db, 'users', uid, 'bibleHighlights'), limit(1000))),
      getDocs(query(collection(db, 'users', uid, 'bibleNotes'), limit(1000))),
    ]);

    const cloudHighlights: Record<string, BibleHighlightEntry> = {};
    for (const d of hlSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const key = typeof data.key === 'string' ? data.key : '';
      if (!key || typeof data.book !== 'string') continue;
      cloudHighlights[key] = {
        key,
        book: data.book,
        chapter: typeof data.chapter === 'number' ? data.chapter : 1,
        verse: typeof data.verse === 'number' ? data.verse : 1,
        ref: typeof data.ref === 'string' ? data.ref : '',
        textPreview: typeof data.textPreview === 'string' ? data.textPreview : '',
        color: isValidHighlightColor(data.color) ? data.color : 'gold',
        updatedAt: timestampToIso(data.updatedAt),
      };
    }

    const cloudNotes: Record<string, BibleNoteEntry> = {};
    for (const d of noteSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const key = typeof data.key === 'string' ? data.key : '';
      if (!key || typeof data.book !== 'string' || typeof data.note !== 'string') continue;
      cloudNotes[key] = {
        key,
        book: data.book,
        chapter: typeof data.chapter === 'number' ? data.chapter : 1,
        verse: typeof data.verse === 'number' ? data.verse : 1,
        ref: typeof data.ref === 'string' ? data.ref : '',
        textPreview: typeof data.textPreview === 'string' ? data.textPreview : '',
        note: data.note,
        updatedAt: timestampToIso(data.updatedAt),
      };
    }

    // Merge local guest highlights & notes with cloud (prefer newer updatedAt)
    const mergedHighlights: Record<string, BibleHighlightEntry> = { ...cloudHighlights };
    const highlightsToUpload: BibleHighlightEntry[] = [];
    for (const [k, localEntry] of Object.entries(localStore.highlights)) {
      const cloudEntry = cloudHighlights[k];
      if (!cloudEntry || localEntry.updatedAt > cloudEntry.updatedAt) {
        mergedHighlights[k] = localEntry;
        highlightsToUpload.push(localEntry);
      }
    }

    const mergedNotes: Record<string, BibleNoteEntry> = { ...cloudNotes };
    const notesToUpload: BibleNoteEntry[] = [];
    for (const [k, localEntry] of Object.entries(localStore.notes)) {
      if (!localEntry.note.trim()) continue;
      const cloudEntry = cloudNotes[k];
      if (!cloudEntry || localEntry.updatedAt > cloudEntry.updatedAt) {
        mergedNotes[k] = localEntry;
        notesToUpload.push(localEntry);
      }
    }

    let lastRead = localStore.lastRead;
    let fontSize = localStore.fontSize;
    let theme = localStore.theme;
    let shouldUploadState = false;

    if (stateSnap.exists()) {
      const data = stateSnap.data() as Record<string, unknown>;
      if (typeof data.lastBook === 'string' && typeof data.lastChapter === 'number') {
        lastRead = { book: data.lastBook, chapter: data.lastChapter };
      }
      if (isValidFontSize(data.fontSize)) {
        fontSize = data.fontSize;
      }
      if (data.theme === 'night' || data.theme === 'parchment') {
        theme = data.theme;
      }
    } else {
      shouldUploadState = true;
    }

    // Upload any new local entries in batches (cap 400 ops/batch)
    const ops: Array<{ refPath: [string, ...string[]]; data: Record<string, unknown> }> = [];
    if (shouldUploadState) {
      ops.push({
        refPath: ['users', uid, 'studyState', 'main'],
        data: toStudyStatePayload(lastRead.book, lastRead.chapter, fontSize, theme),
      });
    }
    for (const hl of highlightsToUpload) {
      ops.push({
        refPath: ['users', uid, 'bibleHighlights', makeSafeVerseDocId(hl.key)],
        data: toHighlightPayload(hl),
      });
    }
    for (const note of notesToUpload) {
      ops.push({
        refPath: ['users', uid, 'bibleNotes', makeSafeVerseDocId(note.key)],
        data: toNotePayload(note),
      });
    }

    for (let i = 0; i < ops.length; i += 400) {
      const chunk = ops.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const op of chunk) {
        const [first, ...rest] = op.refPath;
        batch.set(doc(db, first, ...rest), op.data);
      }
      await batch.commit();
    }

    return {
      store: {
        highlights: mergedHighlights,
        notes: mergedNotes,
        lastRead,
        fontSize,
        theme,
      },
      mergedLocalCount: highlightsToUpload.length + notesToUpload.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, statePath);
  }
}

export async function saveCloudStudyState(
  uid: string,
  lastRead: { book: string; chapter: number },
  fontSize: BibleFontSize,
  theme: BibleReadingTheme
): Promise<void> {
  const path = `users/${uid}/studyState/main`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'studyState', 'main'),
      toStudyStatePayload(lastRead.book, lastRead.chapter, fontSize, theme)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudHighlight(uid: string, entry: BibleHighlightEntry): Promise<void> {
  const docId = makeSafeVerseDocId(entry.key);
  const path = `users/${uid}/bibleHighlights/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'bibleHighlights', docId), toHighlightPayload(entry));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudHighlight(uid: string, key: string): Promise<void> {
  const docId = makeSafeVerseDocId(key);
  const path = `users/${uid}/bibleHighlights/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bibleHighlights', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudNote(uid: string, entry: BibleNoteEntry): Promise<void> {
  const trimmed = entry.note.trim();
  if (!trimmed) {
    await deleteCloudNote(uid, entry.key);
    return;
  }
  const docId = makeSafeVerseDocId(entry.key);
  const path = `users/${uid}/bibleNotes/${docId}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'bibleNotes', docId),
      toNotePayload({ ...entry, note: trimmed })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudNote(uid: string, key: string): Promise<void> {
  const docId = makeSafeVerseDocId(key);
  const path = `users/${uid}/bibleNotes/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bibleNotes', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function uploadMergedStudyEntries(
  uid: string,
  highlights: BibleHighlightEntry[],
  notes: BibleNoteEntry[]
): Promise<void> {
  const ops: Array<{ col: 'bibleHighlights' | 'bibleNotes'; id: string; data: Record<string, unknown> }> = [];
  for (const hl of highlights) {
    ops.push({ col: 'bibleHighlights', id: makeSafeVerseDocId(hl.key), data: toHighlightPayload(hl) });
  }
  for (const note of notes) {
    if (!note.note.trim()) continue;
    ops.push({ col: 'bibleNotes', id: makeSafeVerseDocId(note.key), data: toNotePayload(note) });
  }
  try {
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        batch.set(doc(db, 'users', uid, op.col, op.id), op.data);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/bibleNotes`);
  }
}

// ---------- Prayer Receipts Cloud Sync ----------
export async function loadAndMergeCloudPrayerReceipts(
  uid: string,
  localReceipts: SavedPrayerReceipt[]
): Promise<SavedPrayerReceipt[]> {
  const path = `users/${uid}/prayerReceipts`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'prayerReceipts'), limit(100)));
    const byId = new Map<string, SavedPrayerReceipt>();

    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      const trackerId = typeof data.trackerId === 'string' ? data.trackerId : d.id;
      if (!isValidTrackerIdFormat(trackerId)) continue;
      const status: PrayerStatus =
        data.status === 'praying' || data.status === 'answered' ? data.status : 'new';
      byId.set(trackerId, {
        trackerId,
        requestId: typeof data.requestId === 'string' ? data.requestId : '',
        name: typeof data.name === 'string' ? data.name : '',
        phone: typeof data.phone === 'string' ? data.phone : '',
        category: isValidCategory(data.category) ? data.category : 'Other',
        body: typeof data.body === 'string' ? data.body : '',
        snippet: typeof data.snippet === 'string' ? data.snippet : '',
        status,
        removalRequested: Boolean(data.removalRequested),
        removalReason: typeof data.removalReason === 'string' ? data.removalReason : undefined,
        answeredNote: typeof data.answeredNote === 'string' ? data.answeredNote : undefined,
        shareAnsweredPrayer: Boolean(data.shareAnsweredPrayer),
        removedByAdmin: Boolean(data.removedByAdmin),
        createdAtIso: typeof data.createdAtIso === 'string' ? data.createdAtIso : new Date().toISOString(),
      });
    }

    const statusRank = (s: SavedPrayerReceipt['status']) =>
      s === 'answered' ? 2 : s === 'praying' ? 1 : 0;

    const toUpload: SavedPrayerReceipt[] = [];
    for (const local of localReceipts) {
      if (!isValidTrackerIdFormat(local.trackerId)) continue;
      const existing = byId.get(local.trackerId);
      if (!existing) {
        byId.set(local.trackerId, local);
        toUpload.push(local);
        continue;
      }
      const nextStatus =
        statusRank(local.status) > statusRank(existing.status) ? local.status : existing.status;
      const nextRemovalRequested = Boolean(existing.removalRequested || local.removalRequested);
      const nextRemovedByAdmin = Boolean(existing.removedByAdmin || local.removedByAdmin);
      const nextShareAnswered = Boolean(
        existing.shareAnsweredPrayer || local.shareAnsweredPrayer
      );
      const nextName = existing.name || local.name;
      const nextPhone = existing.phone || local.phone;
      const nextBody = existing.body || local.body;
      const nextAnsweredNote = existing.answeredNote || local.answeredNote;
      const nextRemovalReason = existing.removalReason || local.removalReason;

      const changedCloud =
        nextStatus !== existing.status ||
        nextRemovalRequested !== Boolean(existing.removalRequested) ||
        nextRemovedByAdmin !== Boolean(existing.removedByAdmin) ||
        nextShareAnswered !== Boolean(existing.shareAnsweredPrayer) ||
        nextName !== existing.name ||
        nextPhone !== existing.phone ||
        nextBody !== existing.body ||
        nextAnsweredNote !== existing.answeredNote ||
        nextRemovalReason !== existing.removalReason;

      const merged: SavedPrayerReceipt = {
        ...existing,
        status: nextStatus,
        removalRequested: nextRemovalRequested,
        removedByAdmin: nextRemovedByAdmin,
        shareAnsweredPrayer: nextShareAnswered,
        name: nextName,
        phone: nextPhone,
        body: nextBody,
        answeredNote: nextAnsweredNote,
        removalReason: nextRemovalReason,
      };
      byId.set(local.trackerId, merged);
      if (changedCloud) {
        toUpload.push(merged);
      }
    }

    if (toUpload.length > 0) {
      const batch = writeBatch(db);
      for (const item of toUpload.slice(0, 100)) {
        batch.set(doc(db, 'users', uid, 'prayerReceipts', item.trackerId), toReceiptPayload(item));
      }
      await batch.commit();
    }

    return Array.from(byId.values()).sort((a, b) => (a.createdAtIso < b.createdAtIso ? 1 : -1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudPrayerReceipt(
  uid: string,
  receipt: SavedPrayerReceipt
): Promise<void> {
  if (!isValidTrackerIdFormat(receipt.trackerId)) return;
  const path = `users/${uid}/prayerReceipts/${receipt.trackerId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'prayerReceipts', receipt.trackerId), toReceiptPayload(receipt));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudPrayerReceipt(uid: string, trackerId: string): Promise<void> {
  if (!isValidTrackerIdFormat(trackerId)) return;
  const path = `users/${uid}/prayerReceipts/${trackerId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'prayerReceipts', trackerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Member Profile Cloud Persistence (/users/{uid}/profile/main) ----------
export async function loadMemberProfile(uid: string): Promise<MemberProfileRecord | null> {
  const path = `users/${uid}/profile/main`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'profile', 'main'));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      displayName: typeof data.displayName === 'string' ? data.displayName : '',
      email: typeof data.email === 'string' ? data.email : '',
      phone: typeof data.phone === 'string' ? data.phone : '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveMemberProfile(
  uid: string,
  input: MemberProfileRecord
): Promise<MemberProfileRecord> {
  const displayName = clip(input.displayName, 80);
  const email = input.email.trim().toLowerCase().slice(0, 254);
  const phone = clip(input.phone, 30);

  if (displayName.length < 2) {
    throw new Error('Please enter your name (at least 2 characters).');
  }
  if (!EMAIL_REGEX.test(email)) {
    throw new Error('Please enter a valid email address.');
  }
  if (phone.length > 0 && !PHONE_REGEX.test(phone)) {
    throw new Error('Please enter a valid phone number, or leave it blank.');
  }

  const path = `users/${uid}/profile/main`;
  try {
    await setDoc(doc(db, 'users', uid, 'profile', 'main'), {
      displayName,
      email,
      phone,
      updatedAt: serverTimestamp(),
    });
    if (auth.currentUser && auth.currentUser.uid === uid && auth.currentUser.displayName !== displayName) {
      await updateProfile(auth.currentUser, { displayName }).catch(() => {
        // Non-blocking
      });
    }
    return { displayName, email, phone };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- App Preferences Cloud Sync (/users/{uid}/appPrefs/main) ----------
function toAppPrefsPayload(prefs: UserPreferences) {
  const clean = sanitizePreferences(prefs);
  return {
    narrationEnabled: clean.narrationEnabled,
    preferredVoiceURI: clean.preferredVoiceURI.slice(0, 180),
    speechRate: Number(clean.speechRate.toFixed(2)),
    musicEnabled: clean.musicEnabled,
    musicVolume: Number(clean.musicVolume.toFixed(2)),
    autoDucking: clean.autoDucking,
    dailySound: clean.dailySound,
    fellowshipSound: clean.fellowshipSound,
    lineSpacing: clean.lineSpacing,
    reducedMotion: clean.reducedMotion,
    lessPopups: clean.lessPopups,
    gamesEnabled: clean.gamesEnabled,
    backgroundSync: clean.backgroundSync,
    wifiOnlyAudio: clean.wifiOnlyAudio,
    updatedAt: serverTimestamp(),
  };
}

export async function loadAndMergeCloudAppPrefs(
  uid: string,
  localPrefs: UserPreferences
): Promise<UserPreferences> {
  const path = `users/${uid}/appPrefs/main`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'appPrefs', 'main'));
    if (!snap.exists()) {
      await saveCloudAppPrefs(uid, localPrefs);
      return localPrefs;
    }
    const data = snap.data() as Record<string, unknown>;
    const cloudUpdatedAt = timestampToIso(data.updatedAt);
    const cloudPrefs = sanitizePreferences({
      ...(data as Partial<UserPreferences>),
      updatedAt: cloudUpdatedAt,
    });
    const localTs = localPrefs.updatedAt ? Date.parse(localPrefs.updatedAt) : 0;
    const cloudTs = Date.parse(cloudUpdatedAt) || 0;
    if (localTs > cloudTs + 1500) {
      await saveCloudAppPrefs(uid, localPrefs);
      return localPrefs;
    }
    clearSyncItem('appPrefs:main');
    return cloudPrefs;
  } catch (error) {
    console.warn('Could not load cloud app preferences; using local copy.', error);
    return localPrefs;
  }
}

export async function saveCloudAppPrefs(
  uid: string,
  prefs: UserPreferences
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueSyncItem('appPrefs', 'appPrefs:main');
    return false;
  }
  const path = `users/${uid}/appPrefs/main`;
  try {
    await setDoc(doc(db, 'users', uid, 'appPrefs', 'main'), toAppPrefsPayload(prefs));
    clearSyncItem('appPrefs:main');
    return true;
  } catch (error) {
    enqueueSyncItem('appPrefs', 'appPrefs:main');
    console.warn(`Queued ${path} for sync when reconnected.`, error);
    return false;
  }
}

// ---------- Faith Growth Cloud Sync (/users/{uid}/faithGrowth/main) ----------
function toFaithGrowthPayload(state: FaithGrowthState) {
  const clean = sanitizeFaithGrowth(state);
  return {
    tokens: clean.tokens,
    unlockedCardIds: clean.unlockedCardIds.slice(0, 100),
    quizBestScore: clean.quizBestScore,
    quizCompletedIds: clean.quizCompletedIds.slice(0, 200),
    completedPlansCount: clean.completedPlansCount,
    unlockedBadgeIds: clean.unlockedBadgeIds.slice(0, 100),
    notesMilestoneMax: clean.notesMilestoneMax,
    highlightsMilestoneMax: clean.highlightsMilestoneMax,
    verseOrderCompletedIds: clean.verseOrderCompletedIds.slice(0, 100),
    memoryBestMoves: clean.memoryBestMoves,
    memoryWins: clean.memoryWins,
    updatedAt: serverTimestamp(),
  };
}

export async function loadAndMergeCloudFaithGrowth(
  uid: string,
  localState: FaithGrowthState
): Promise<FaithGrowthState> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'faithGrowth', 'main'));
    if (!snap.exists()) {
      await saveCloudFaithGrowth(uid, localState);
      return localState;
    }
    const data = snap.data() as Record<string, unknown>;
    const cloudState = sanitizeFaithGrowth({
      ...(data as Partial<FaithGrowthState>),
      updatedAt: timestampToIso(data.updatedAt),
    });
    const merged = mergeCloudFaithGrowth(localState, cloudState);
    const shouldUpload =
      merged.tokens !== cloudState.tokens ||
      merged.unlockedCardIds.length !== cloudState.unlockedCardIds.length ||
      merged.quizBestScore !== cloudState.quizBestScore ||
      merged.quizCompletedIds.length !== cloudState.quizCompletedIds.length ||
      merged.completedPlansCount !== cloudState.completedPlansCount ||
      merged.unlockedBadgeIds.length !== cloudState.unlockedBadgeIds.length ||
      merged.notesMilestoneMax !== cloudState.notesMilestoneMax ||
      merged.highlightsMilestoneMax !== cloudState.highlightsMilestoneMax;
    if (shouldUpload) {
      await saveCloudFaithGrowth(uid, merged);
    } else {
      clearSyncItem('faithGrowth:main');
    }
    return merged;
  } catch (error) {
    console.warn('Could not load cloud faith-growth progress; using local copy.', error);
    return localState;
  }
}

export async function saveCloudFaithGrowth(
  uid: string,
  state: FaithGrowthState
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueSyncItem('faithGrowth', 'faithGrowth:main');
    return false;
  }
  const path = `users/${uid}/faithGrowth/main`;
  try {
    await setDoc(doc(db, 'users', uid, 'faithGrowth', 'main'), toFaithGrowthPayload(state));
    clearSyncItem('faithGrowth:main');
    return true;
  } catch (error) {
    enqueueSyncItem('faithGrowth', 'faithGrowth:main');
    console.warn(`Queued ${path} for sync when reconnected.`, error);
    return false;
  }
}

// ---------- Offline Sync Queue Flush ----------
export async function flushPendingSyncQueue(
  uid: string,
  localPrefs: UserPreferences,
  localGrowth: FaithGrowthState
): Promise<{ flushed: number; remaining: number }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { flushed: 0, remaining: loadSyncQueue().length };
  }
  const items = loadSyncQueue();
  let flushed = 0;
  for (const item of items) {
    if (item.kind === 'appPrefs') {
      const ok = await saveCloudAppPrefs(uid, localPrefs);
      if (ok) flushed += 1;
    } else if (item.kind === 'faithGrowth') {
      const ok = await saveCloudFaithGrowth(uid, localGrowth);
      if (ok) flushed += 1;
    } else if (item.kind === 'leaderQuote') {
      const quoteId = item.id.replace(/^leaderQuote:/, '');
      const ok = await flushQueuedLeaderQuote(quoteId);
      if (ok) flushed += 1;
    } else {
      // Bible study entries are persisted via Firestore's built-in persistentLocalCache queue;
      // clear marker once online handshake succeeds.
      clearSyncItem(item.id);
      flushed += 1;
    }
  }
  return { flushed, remaining: loadSyncQueue().length };
}
