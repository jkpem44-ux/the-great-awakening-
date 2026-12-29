import { Capacitor } from '@capacitor/core';
import { FELLOWSHIP_META, FELLOWSHIP_SCHEDULE } from '../data/fellowshipData';
import { getTodaysDailyScripture } from '../data/dailyVerses';
import { getNextFellowshipOccurrence } from './timezone';

const PREFS_KEY = 'ga_notification_prefs_v1';
const CHANNEL_ID = 'ga_fellowship_reminders';
const DAILY_IDS = [1001, 1002, 1003, 1004, 1005, 1006, 1007];
const GATHERING_IDS = [
  2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015,
];
const TEST_ID = 9001;

export interface NotificationPrefs {
  dailyVerseEnabled: boolean;
  dailyVerseTime: string; // "HH:MM" in 24h local phone time
  gatheringReminderEnabled: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  dailyVerseEnabled: false,
  dailyVerseTime: '07:00',
  gatheringReminderEnabled: false,
};

export function isNativeNotificationPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isWebNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function loadNotificationPrefs(): NotificationPrefs {
  if (typeof window === 'undefined') return DEFAULT_NOTIFICATION_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    const time =
      typeof parsed.dailyVerseTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.dailyVerseTime)
        ? parsed.dailyVerseTime
        : '07:00';
    return {
      dailyVerseEnabled: Boolean(parsed.dailyVerseEnabled),
      dailyVerseTime: time,
      gatheringReminderEnabled: Boolean(parsed.gatheringReminderEnabled),
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFS;
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

function parseTime(hhmm: string): { hour: number; minute: number } {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  return {
    hour: Number.isFinite(h) && h >= 0 && h <= 23 ? h : 7,
    minute: Number.isFinite(m) && m >= 0 && m <= 59 ? m : 0,
  };
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

async function ensureNativeChannel() {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'GA Fellowship Reminders',
      description: 'Daily Scripture uploads and 30-minute fellowship gathering alerts',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
  } catch {
    // Non-fatal on older Android / iOS
  }
  return LocalNotifications;
}

async function cancelManagedNativeNotifications() {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const ids = [...DAILY_IDS, ...GATHERING_IDS].map((id) => ({ id }));
  try {
    await LocalNotifications.cancel({ notifications: ids });
  } catch {
    // ignore if none pending
  }
}

export interface SyncNotificationsResult {
  ok: boolean;
  permission: 'granted' | 'denied' | 'unsupported';
  scheduledCount: number;
  message: string;
}

/**
 * Requests permission if needed, saves preferences, and schedules:
 * - Next 7 mornings of Daily Scripture notifications at the user's chosen time
 * - Next 14 days of 30-minute reminders before every fellowship gathering
 */
export async function applyNotificationPrefs(
  prefs: NotificationPrefs,
  requestPermission = true
): Promise<SyncNotificationsResult> {
  const anyEnabled = prefs.dailyVerseEnabled || prefs.gatheringReminderEnabled;

  // ---------- Native Android APK (@capacitor/local-notifications) ----------
  if (isNativeNotificationPlatform()) {
    try {
      const LocalNotifications = await ensureNativeChannel();

      if (!anyEnabled) {
        saveNotificationPrefs(prefs);
        await cancelManagedNativeNotifications();
        return {
          ok: true,
          permission: 'granted',
          scheduledCount: 0,
          message: 'Phone reminders turned off.',
        };
      }

      let perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted' && requestPermission) {
        perm = await LocalNotifications.requestPermissions();
      }
      if (perm.display !== 'granted') {
        return {
          ok: false,
          permission: 'denied',
          scheduledCount: 0,
          message:
            'Notifications are blocked. Open your phone Settings → Apps → GA Fellowship → Notifications to allow them.',
        };
      }

      saveNotificationPrefs(prefs);
      await cancelManagedNativeNotifications();

      const now = new Date();
      const notifications: Array<{
        id: number;
        title: string;
        body: string;
        channelId: string;
        schedule: { at: Date; allowWhileIdle: boolean };
        extra: { targetHash: string };
      }> = [];

      if (prefs.dailyVerseEnabled) {
        const { hour, minute } = parseTime(prefs.dailyVerseTime);
        for (let offset = 0; offset < DAILY_IDS.length; offset++) {
          const target = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate() + offset,
            hour,
            minute,
            0,
            0
          );
          if (target.getTime() <= now.getTime() + 15_000) continue;
          const scripture = getTodaysDailyScripture(target);
          notifications.push({
            id: DAILY_IDS[offset],
            title: `Today's Scripture · ${scripture.verse.ref}`,
            body: truncateText(scripture.verse.text, 140),
            channelId: CHANNEL_ID,
            schedule: { at: target, allowWhileIdle: true },
            extra: { targetHash: '#daily-scripture' },
          });
        }
      }

      if (prefs.gatheringReminderEnabled) {
        let idx = 0;
        for (const weekOffset of [0, 7]) {
          for (const item of FELLOWSHIP_SCHEDULE) {
            if (idx >= GATHERING_IDS.length) break;
            const probeNow = new Date(now.getTime() + weekOffset * 86_400_000);
            const { start } = getNextFellowshipOccurrence(item.dayIndex, probeNow);
            const remindAt = new Date(start.getTime() - 30 * 60 * 1000);
            if (remindAt.getTime() <= now.getTime() + 15_000) continue;
            // Avoid duplicates if week loop collides
            if (notifications.some((n) => Math.abs(n.schedule.at.getTime() - remindAt.getTime()) < 60_000)) {
              continue;
            }
            notifications.push({
              id: GATHERING_IDS[idx++],
              title: `${item.title} in 30 Minutes`,
              body: `Join ${FELLOWSHIP_META.appShortName} at ${start.toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              })} for prayer and the Word.`,
              channelId: CHANNEL_ID,
              schedule: { at: remindAt, allowWhileIdle: true },
              extra: { targetHash: '#schedule' },
            });
          }
        }
      }

      if (notifications.length > 0) {
        await LocalNotifications.schedule({ notifications });
      }

      return {
        ok: true,
        permission: 'granted',
        scheduledCount: notifications.length,
        message:
          notifications.length > 0
            ? `${notifications.length} phone reminders scheduled automatically.`
            : 'Reminders enabled.',
      };
    } catch {
      return {
        ok: false,
        permission: 'denied',
        scheduledCount: 0,
        message: 'Could not schedule phone notifications right now. Please try again.',
      };
    }
  }

  // ---------- Web Browser / iPhone Safari PWA Fallback ----------
  if (!anyEnabled) {
    saveNotificationPrefs(prefs);
    return {
      ok: true,
      permission: isWebNotificationSupported()
        ? Notification.permission === 'granted'
          ? 'granted'
          : 'denied'
        : 'unsupported',
      scheduledCount: 0,
      message: 'Reminders turned off.',
    };
  }

  if (!isWebNotificationSupported()) {
    return {
      ok: false,
      permission: 'unsupported',
      scheduledCount: 0,
      message:
        'This browser cannot send system alerts. Download GA Fellowship on Android for full background phone notifications.',
    };
  }

  let status = Notification.permission;
  if (status === 'default' && requestPermission) {
    status = await Notification.requestPermission();
  }

  if (status !== 'granted') {
    return {
      ok: false,
      permission: 'denied',
      scheduledCount: 0,
      message: 'Notifications are blocked in your browser settings. Please allow notifications to receive alerts.',
    };
  }

  saveNotificationPrefs(prefs);
  return {
    ok: true,
    permission: 'granted',
    scheduledCount: 1,
    message:
      'Browser alerts turned on! For guaranteed background reminders when the app is closed, use the Android app.',
  };
}

/**
 * Quietly refreshes upcoming 7-day verse & 14-day gathering schedules on app launch
 * if the user has previously enabled reminders.
 */
export async function syncNotificationsIfEnabled(): Promise<void> {
  const prefs = loadNotificationPrefs();
  if (!prefs.dailyVerseEnabled && !prefs.gatheringReminderEnabled) return;
  if (!isNativeNotificationPlatform()) return;
  await applyNotificationPrefs(prefs, false);
}

/**
 * Fires an immediate test notification so the user can confirm alerts work on their phone/browser.
 */
export async function sendTestNotification(): Promise<{ ok: boolean; message: string }> {
  const scripture = getTodaysDailyScripture(new Date());

  if (isNativeNotificationPlatform()) {
    try {
      const LocalNotifications = await ensureNativeChannel();
      let perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') {
        perm = await LocalNotifications.requestPermissions();
      }
      if (perm.display !== 'granted') {
        return {
          ok: false,
          message:
            'Notifications are currently blocked. Allow them in Android Settings → Apps → GA Fellowship → Notifications.',
        };
      }
      await LocalNotifications.schedule({
        notifications: [
          {
            id: TEST_ID,
            title: `${FELLOWSHIP_META.appShortName} · Test Alert`,
            body: `Alerts are working! Today's verse: ${scripture.verse.ref}`,
            channelId: CHANNEL_ID,
            schedule: { at: new Date(Date.now() + 1500), allowWhileIdle: true },
            extra: { targetHash: '#daily-scripture' },
          },
        ],
      });
      return {
        ok: true,
        message: 'Test alert sent! Watch your notification bar in a second.',
      };
    } catch {
      return {
        ok: false,
        message: 'Could not send test notification right now.',
      };
    }
  }

  if (!isWebNotificationSupported()) {
    return {
      ok: false,
      message: 'This browser does not support notifications.',
    };
  }

  let perm = Notification.permission;
  if (perm === 'default') {
    perm = await Notification.requestPermission();
  }
  if (perm !== 'granted') {
    return {
      ok: false,
      message: 'Please allow notifications in your browser settings to test alerts.',
    };
  }

  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration && 'showNotification' in registration) {
      await registration.showNotification(`${FELLOWSHIP_META.appShortName} · Test Alert`, {
        body: `Alerts are working! Today's verse: ${scripture.verse.ref}`,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
      });
    } else {
      new Notification(`${FELLOWSHIP_META.appShortName} · Test Alert`, {
        body: `Alerts are working! Today's verse: ${scripture.verse.ref}`,
        icon: '/pwa-192x192.png',
      });
    }
    return { ok: true, message: 'Test alert sent!' };
  } catch {
    return { ok: false, message: 'Could not show notification in this browser window.' };
  }
}

/**
 * Fires web/PWA notifications while the app tab is open so web users also receive
 * Daily Scripture and 30-minute fellowship reminders (deduplicated per day/session).
 */
export function startWebForegroundReminderLoop(): () => void {
  if (isNativeNotificationPlatform() || !isWebNotificationSupported()) return () => {};

  const LAST_VERSE_KEY = 'ga_last_web_verse_alert';
  const LAST_GATHERING_KEY = 'ga_last_web_gathering_alert';

  const fire = async (title: string, body: string) => {
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      if (registration && 'showNotification' in registration) {
        await registration.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
        });
      } else {
        new Notification(title, { body, icon: '/pwa-192x192.png' });
      }
    } catch {
      // non-fatal
    }
  };

  const check = () => {
    if (Notification.permission !== 'granted') return;
    const prefs = loadNotificationPrefs();
    const now = new Date();

    if (prefs.dailyVerseEnabled) {
      const { hour, minute } = parseTime(prefs.dailyVerseTime);
      const scripture = getTodaysDailyScripture(now);
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const targetMins = hour * 60 + minute;
      if (nowMins >= targetMins && nowMins < targetMins + 15) {
        const lastKey = window.localStorage.getItem(LAST_VERSE_KEY);
        if (lastKey !== scripture.dayKey) {
          window.localStorage.setItem(LAST_VERSE_KEY, scripture.dayKey);
          void fire(
            `Today's Scripture · ${scripture.verse.ref}`,
            truncateText(scripture.verse.text, 140)
          );
        }
      }
    }

    if (prefs.gatheringReminderEnabled) {
      for (const item of FELLOWSHIP_SCHEDULE) {
        const { start } = getNextFellowshipOccurrence(item.dayIndex, now);
        const minsUntil = (start.getTime() - now.getTime()) / 60_000;
        if (minsUntil > 0 && minsUntil <= 31) {
          const eventKey = `${item.id}_${start.toISOString().slice(0, 10)}`;
          const lastKey = window.localStorage.getItem(LAST_GATHERING_KEY);
          if (lastKey !== eventKey) {
            window.localStorage.setItem(LAST_GATHERING_KEY, eventKey);
            const minsRounded = Math.max(1, Math.round(minsUntil));
            void fire(
              `${item.title} in ${minsRounded} Minutes`,
              `Join ${FELLOWSHIP_META.appShortName} at ${start.toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              })} for prayer and the Word.`
            );
          }
          break;
        }
      }
    }
  };

  check();
  const id = window.setInterval(check, 60_000);
  return () => window.clearInterval(id);
}

/**
 * Listens for taps on native notifications and navigates to the matching section (#daily-scripture / #schedule).
 */
export async function attachNotificationTapListener(
  onNavigateHash: (hash: string) => void
): Promise<() => void> {
  if (!isNativeNotificationPlatform()) return () => {};
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const handle = await LocalNotifications.addListener(
      'localNotificationActionPerformed',
      (action) => {
        const targetHash = action.notification.extra?.targetHash;
        if (typeof targetHash === 'string' && targetHash.startsWith('#')) {
          onNavigateHash(targetHash);
        }
      }
    );
    return () => {
      void handle.remove();
    };
  } catch {
    return () => {};
  }
}
