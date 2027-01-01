import { Capacitor } from '@capacitor/core';
import { FELLOWSHIP_META, FELLOWSHIP_SCHEDULE } from '../data/fellowshipData';
import { getTodaysDailyScripture } from '../data/dailyVerses';
import { getLastActivityTimestamp, getStreakSnapshot } from './fellowshipStreak';
import { getNextFellowshipOccurrence } from './timezone';
import { duckBackgroundMusicTemporarily } from './backgroundMusic';
import { loadUserPreferences, type NotificationSoundFile } from './userPreferences';
import { mirrorSetStorageItem } from './persistentStorage';
import {
  ensureNativePriorityChannel,
  isDndAccessGranted,
  isDndPluginAvailable,
} from './dndBypass';

const PREFS_KEY = 'ga_notification_prefs_v1';
const AUTO_PROMPTED_KEY = 'ga_notif_auto_prompted_v1';
const PREFS_EVENT = 'ga-notification-prefs-updated';
export const DAILY_SCRIPTURE_CHANNEL_ID = 'daily_scripture';
export const FELLOWSHIP_SCHEDULE_CHANNEL_ID = 'fellowship_schedule';
export const DAILY_SCRIPTURE_SOUND = 'daily_scripture.wav';
export const FELLOWSHIP_SCHEDULE_SOUND = 'fellowship_schedule.wav';
const DAILY_IDS = [1001, 1002, 1003, 1004, 1005, 1006, 1007];
const GATHERING_IDS = [
  2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015,
];
const STREAK_ID = 3001;
const UPDATE_READY_ID = 8001;
const TEST_ID_BASE = 9001;
const TEST_ID_SLOTS = 9;
const TWENTY_HOURS_MS = 20 * 60 * 60 * 1000;
const NATIVE_IPC_TIMEOUT_MS = 4500;
const NATIVE_SCHEDULE_TIMEOUT_MS = 6000;
const NATIVE_PERMISSION_TIMEOUT_MS = 90_000;
const TEST_ALERT_COOLDOWN_MS = 900;

let testIdCursor = 0;
let lastTestAlertAtMs = 0;
let testAlertInFlight = false;
let lastFullSyncAtMs = 0;
let nativeQueue: Promise<unknown> = Promise.resolve();
const initializedChannelIds = new Set<string>();
const pendingChannelPromises = new Map<string, Promise<void>>();
let startupInitPromise: Promise<void> | null = null;
const UPDATE_NOTIFIED_VERSION_KEY = 'ga_update_notified_ver_v1';

function nextTestNotificationId(): number {
  const id = TEST_ID_BASE + (testIdCursor % TEST_ID_SLOTS);
  testIdCursor = (testIdCursor + 1) % TEST_ID_SLOTS;
  return id;
}

function withNativeTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(`Notification timeout: ${label}`));
    }, ms);
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function runSerializedNative<T>(task: () => Promise<T>): Promise<T> {
  // Never let a stalled earlier plugin call wedge the queue permanently.
  const previous = withNativeTimeout(nativeQueue, NATIVE_SCHEDULE_TIMEOUT_MS + 2000, 'nativeQueue')
    .catch(() => undefined);
  const run = previous.then(task);
  nativeQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function resolveSelectedSound(kind: 'daily' | 'fellowship'): NotificationSoundFile {
  const userPrefs = loadUserPreferences();
  return kind === 'fellowship' ? userPrefs.fellowshipSound : userPrefs.dailySound;
}

export type NotificationPriorityMode = 'none' | 'priority' | 'alarm' | 'dnd' | 'dnd_alarm';

export function resolveNotificationChannelId(
  kind: 'daily' | 'fellowship',
  soundFile?: NotificationSoundFile,
  priorityMode: NotificationPriorityMode = 'none'
): string {
  const sound = soundFile ?? resolveSelectedSound(kind);
  const soundBase = sound.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const base =
    kind === 'fellowship'
      ? `${FELLOWSHIP_SCHEDULE_CHANNEL_ID}_${soundBase}`
      : `${DAILY_SCRIPTURE_CHANNEL_ID}_${soundBase}`;
  if (priorityMode === 'dnd_alarm') return `${base}_dnd_on_alarm`;
  if (priorityMode === 'dnd') return `${base}_dnd_on`;
  if (priorityMode === 'alarm') return `${base}_alarm`;
  if (priorityMode === 'priority') return `${base}_priority`;
  return base;
}

export interface PreparedChannelInfo {
  channelId: string;
  dndAccessGranted: boolean;
  bypassDndActive: boolean;
  ringInSilentMode: boolean;
}

export function playNotificationChime(
  kind: 'daily' | 'fellowship' = 'daily',
  explicitSound?: NotificationSoundFile
): void {
  if (typeof window === 'undefined') return;
  duckBackgroundMusicTemporarily(2600);
  if (isNativeNotificationPlatform() && !explicitSound) return;
  try {
    const file = explicitSound ?? resolveSelectedSound(kind);
    const audio = new Audio(`/${file}`);
    audio.volume = 0.65;
    void audio.play().catch(() => {
      // Autoplay may be restricted before user gesture
    });
  } catch {
    // Non-fatal
  }
}

export interface NotificationPrefs {
  dailyVerseEnabled: boolean;
  dailyVerseTime: string; // "HH:MM" in 24h local phone time
  gatheringReminderEnabled: boolean;
  streakReminderEnabled: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  dailyVerseEnabled: false,
  dailyVerseTime: '07:00',
  gatheringReminderEnabled: false,
  streakReminderEnabled: false,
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
      streakReminderEnabled:
        typeof parsed.streakReminderEnabled === 'boolean'
          ? parsed.streakReminderEnabled
          : Boolean(parsed.dailyVerseEnabled || parsed.gatheringReminderEnabled),
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFS;
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(prefs);
    window.localStorage.setItem(PREFS_KEY, serialized);
    mirrorSetStorageItem(PREFS_KEY, serialized);
    window.dispatchEvent(new CustomEvent<NotificationPrefs>(PREFS_EVENT, { detail: prefs }));
  } catch {
    // ignore storage errors
  }
}

export function subscribeNotificationPrefsChange(
  cb: (prefs: NotificationPrefs) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<NotificationPrefs>;
    cb(custom.detail ?? loadNotificationPrefs());
  };
  window.addEventListener(PREFS_EVENT, handler);
  return () => window.removeEventListener(PREFS_EVENT, handler);
}

export function formatTime12Hour(hhmm: string): string {
  const { hour, minute } = parseTime(hhmm);
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, '0')} ${period}`;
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

export async function getNotificationPermissionState(): Promise<
  'granted' | 'denied' | 'default' | 'unsupported'
> {
  if (isNativeNotificationPlatform()) {
    try {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      const perm = await withNativeTimeout(
        LocalNotifications.checkPermissions(),
        NATIVE_IPC_TIMEOUT_MS,
        'checkPermissions'
      );
      if (perm.display === 'granted') return 'granted';
      if (perm.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'unsupported';
    }
  }
  if (!isWebNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

async function ensureSingleChannel(
  LocalNotifications: typeof import('@capacitor/local-notifications').LocalNotifications,
  ch: {
    id: string;
    name: string;
    description: string;
    importance: 4;
    visibility: 1;
    sound: string;
    vibration: boolean;
    lights: boolean;
    lightColor: string;
  }
): Promise<void> {
  if (initializedChannelIds.has(ch.id)) return;
  const inflight = pendingChannelPromises.get(ch.id);
  if (inflight) {
    await inflight;
    return;
  }
  const creation = (async () => {
    try {
      await withNativeTimeout(
        LocalNotifications.createChannel(ch),
        NATIVE_IPC_TIMEOUT_MS,
        `createChannel:${ch.id}`
      );
      initializedChannelIds.add(ch.id);
    } catch (err) {
      // Do NOT poison initializedChannelIds on failure so future calls (like Test) can retry cleanly.
      console.warn(`Notification channel "${ch.id}" setup skipped:`, err);
    } finally {
      pendingChannelPromises.delete(ch.id);
    }
  })();
  pendingChannelPromises.set(ch.id, creation);
  await creation;
}

function formatNotificationError(err: unknown): string {
  if (!err) return 'Unknown notification error';
  if (typeof err === 'string') return err;
  const rec = typeof err === 'object' ? (err as Record<string, unknown>) : null;
  const code = typeof rec?.code === 'string' && rec.code.trim() ? rec.code.trim() : '';
  const msg =
    err instanceof Error && err.message
      ? err.message
      : typeof rec?.message === 'string' && rec.message.trim()
        ? rec.message.trim()
        : '';
  if (code && msg && !msg.includes(code)) return `${msg} (${code})`;
  return msg || code || 'Unknown notification error';
}

async function ensureChannelForNotification(
  LocalNotifications: Awaited<typeof import('@capacitor/local-notifications')>['LocalNotifications'],
  kind: 'daily' | 'fellowship',
  soundFile: NotificationSoundFile
): Promise<string> {
  const channelId = resolveNotificationChannelId(kind, soundFile);
  const channelDef =
    kind === 'fellowship'
      ? {
          id: channelId,
          name: 'Fellowship Schedule',
          description: '30-minute reminders before fellowship gatherings',
          importance: 4 as const,
          visibility: 1 as const,
          sound: soundFile,
          vibration: true,
          lights: true,
          lightColor: '#D4AF37',
        }
      : {
          id: channelId,
          name: 'Daily Scripture',
          description: 'Gentle morning Daily Scripture alerts',
          importance: 4 as const,
          visibility: 1 as const,
          sound: soundFile,
          vibration: true,
          lights: true,
          lightColor: '#D4AF37',
        };
  // Always call createChannel (idempotent on Android 8+) right before scheduling a test alert.
  try {
    await withNativeTimeout(
      LocalNotifications.createChannel(channelDef),
      NATIVE_IPC_TIMEOUT_MS,
      `createChannel:${channelId}`
    );
    initializedChannelIds.add(channelId);
    return channelId;
  } catch (err) {
    // Some Android OEM ROMs reject a channel referencing a custom raw sound; retry with system default chime.
    console.warn('Custom sound channel failed; retrying with default sound:', err);
    const fallbackId = `${channelId}_default`;
    await withNativeTimeout(
      LocalNotifications.createChannel({
        id: fallbackId,
        name: channelDef.name,
        description: channelDef.description,
        importance: 4,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#D4AF37',
      }),
      NATIVE_IPC_TIMEOUT_MS,
      `createChannel:${fallbackId}`
    );
    initializedChannelIds.add(fallbackId);
    return fallbackId;
  }
}

export async function prepareNotificationChannel(
  LocalNotifications: Awaited<typeof import('@capacitor/local-notifications')>['LocalNotifications'],
  kind: 'daily' | 'fellowship',
  soundFile?: NotificationSoundFile
): Promise<PreparedChannelInfo> {
  const resolvedSound = soundFile ?? resolveSelectedSound(kind);
  const userPrefs = loadUserPreferences();
  const wantsBypassDnd = Boolean(userPrefs.bypassDndEnabled);
  const wantsSilentRing = Boolean(userPrefs.ringInSilentMode);

  if (!wantsBypassDnd && !wantsSilentRing) {
    const channelId = await ensureChannelForNotification(LocalNotifications, kind, resolvedSound);
    return {
      channelId,
      dndAccessGranted: false,
      bypassDndActive: false,
      ringInSilentMode: false,
    };
  }

  if (isDndPluginAvailable()) {
    const dndGranted = wantsBypassDnd ? await isDndAccessGranted() : false;
    const mode: NotificationPriorityMode =
      wantsBypassDnd && dndGranted && wantsSilentRing
        ? 'dnd_alarm'
        : wantsBypassDnd && dndGranted
          ? 'dnd'
          : wantsSilentRing
            ? 'alarm'
            : 'priority';
    const channelId = resolveNotificationChannelId(kind, resolvedSound, mode);
    const labelSuffix =
      mode === 'dnd_alarm'
        ? ' (DND & Silent Override)'
        : mode === 'dnd'
          ? ' (DND Override)'
          : mode === 'alarm'
            ? ' (Silent Override)'
            : ' (Priority Pop-up)';
    const res = await ensureNativePriorityChannel({
      channelId,
      name:
        (kind === 'fellowship' ? 'Fellowship Schedule' : 'Daily Scripture') + labelSuffix,
      description:
        kind === 'fellowship'
          ? 'High-priority fellowship gathering reminders'
          : 'High-priority Daily Scripture reminders',
      sound: resolvedSound,
      bypassDnd: wantsBypassDnd && dndGranted,
      ringInSilentMode: wantsSilentRing,
    });
    if (res?.ok) {
      initializedChannelIds.add(channelId);
      return {
        channelId: res.channelId || channelId,
        dndAccessGranted: res.bypassDndGranted,
        bypassDndActive: res.channelBypassDnd,
        ringInSilentMode: wantsSilentRing,
      };
    }
  }

  const fallbackChannelId = await ensureChannelForNotification(
    LocalNotifications,
    kind,
    resolvedSound
  );
  return {
    channelId: fallbackChannelId,
    dndAccessGranted: false,
    bypassDndActive: false,
    ringInSilentMode: wantsSilentRing,
  };
}

/**
 * Returns the active channel ID that should be inspected or opened in Android Channel Settings
 * for the given reminder category based on current user preferences and DND permission.
 */
export async function getActiveNotificationChannelId(
  kind: 'daily' | 'fellowship'
): Promise<string> {
  const resolvedSound = resolveSelectedSound(kind);
  const userPrefs = loadUserPreferences();
  const wantsBypassDnd = Boolean(userPrefs.bypassDndEnabled);
  const wantsSilentRing = Boolean(userPrefs.ringInSilentMode);
  if (!wantsBypassDnd && !wantsSilentRing) {
    return resolveNotificationChannelId(kind, resolvedSound, 'none');
  }
  const dndGranted = wantsBypassDnd && isDndPluginAvailable() ? await isDndAccessGranted() : false;
  const mode: NotificationPriorityMode =
    wantsBypassDnd && dndGranted && wantsSilentRing
      ? 'dnd_alarm'
      : wantsBypassDnd && dndGranted
        ? 'dnd'
        : wantsSilentRing
          ? 'alarm'
          : 'priority';
  return resolveNotificationChannelId(kind, resolvedSound, mode);
}

async function ensureNativeChannels() {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const dailySound = resolveSelectedSound('daily');
  const fellowshipSound = resolveSelectedSound('fellowship');
  const channels = [
    {
      id: resolveNotificationChannelId('daily', dailySound),
      name: 'Daily Scripture',
      description: 'Gentle morning Daily Scripture alerts',
      importance: 4 as const,
      visibility: 1 as const,
      sound: dailySound,
      vibration: true,
      lights: true,
      lightColor: '#D4AF37',
    },
    {
      id: resolveNotificationChannelId('fellowship', fellowshipSound),
      name: 'Fellowship Schedule',
      description: '30-minute reminders before fellowship gatherings',
      importance: 4 as const,
      visibility: 1 as const,
      sound: fellowshipSound,
      vibration: true,
      lights: true,
      lightColor: '#D4AF37',
    },
  ];
  for (const ch of channels) {
    await ensureSingleChannel(LocalNotifications, ch);
  }
  const userPrefs = loadUserPreferences();
  if (userPrefs.bypassDndEnabled || userPrefs.ringInSilentMode) {
    await prepareNotificationChannel(LocalNotifications, 'daily', dailySound);
    await prepareNotificationChannel(LocalNotifications, 'fellowship', fellowshipSound);
  }
  return LocalNotifications;
}



async function cancelManagedNativeNotifications() {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const ids = [...DAILY_IDS, ...GATHERING_IDS, STREAK_ID].map((id) => ({ id }));
  try {
    await withNativeTimeout(
      LocalNotifications.cancel({ notifications: ids }),
      NATIVE_IPC_TIMEOUT_MS,
      'cancelManaged'
    );
  } catch {
    // ignore if none pending or bridge timed out
  }
}

function buildStreakReminderMessage() {
  const snap = getStreakSnapshot();
  if (snap.currentStreak > 0) {
    return {
      title: `Keep your ${snap.currentStreak}-day streak glowing!`,
      body: `Take 1 quiet minute to read today's Scripture and keep your flame alive.`,
    };
  }
  return {
    title: 'A fresh word is waiting for you',
    body: `Take a quiet moment in ${FELLOWSHIP_META.appShortName} today to read Scripture, pray, and begin a new streak!`,
  };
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
 * - A 20-hour inactivity reminder to protect the user's streak
 */
export async function applyNotificationPrefs(
  prefs: NotificationPrefs,
  requestPermission = true
): Promise<SyncNotificationsResult> {
  const anyEnabled =
    prefs.dailyVerseEnabled || prefs.gatheringReminderEnabled || prefs.streakReminderEnabled;

  // ---------- Native Android APK (@capacitor/local-notifications) ----------
  if (isNativeNotificationPlatform()) {
    return runSerializedNative(async () => {
      try {
        const LocalNotifications = await ensureNativeChannels();

        if (!anyEnabled) {
          saveNotificationPrefs(prefs);
          await cancelManagedNativeNotifications();
          return {
            ok: true,
            permission: 'granted' as const,
            scheduledCount: 0,
            message: 'All reminders turned off.',
          };
        }

        let perm = await withNativeTimeout(
          LocalNotifications.checkPermissions(),
          NATIVE_IPC_TIMEOUT_MS,
          'checkPermissions'
        );
        if (
          (perm.display === 'prompt' || perm.display === 'prompt-with-rationale') &&
          requestPermission
        ) {
          perm = await withNativeTimeout(
            LocalNotifications.requestPermissions(),
            NATIVE_PERMISSION_TIMEOUT_MS,
            'requestPermissions'
          );
        }
        if (perm.display !== 'granted') {
          return {
            ok: false,
            permission: 'denied' as const,
            scheduledCount: 0,
            message:
              'Notifications are blocked. Open phone Settings → Apps → GA Fellowship → Notifications to allow them.',
          };
        }

        try {
          window.localStorage.setItem(AUTO_PROMPTED_KEY, '1');
        } catch {
          // ignore storage errors
        }
        saveNotificationPrefs(prefs);
        await cancelManagedNativeNotifications();

      const dailySound = resolveSelectedSound('daily');
      const dailyChannelInfo = await prepareNotificationChannel(
        LocalNotifications,
        'daily',
        dailySound
      );
      const dailyChannelId = dailyChannelInfo.channelId;
      const fellowshipSound = resolveSelectedSound('fellowship');
      const fellowshipChannelInfo = await prepareNotificationChannel(
        LocalNotifications,
        'fellowship',
        fellowshipSound
      );
      const fellowshipChannelId = fellowshipChannelInfo.channelId;
      const userPrefs = loadUserPreferences();
      const priorityForeground = Boolean(userPrefs.bypassDndEnabled || userPrefs.ringInSilentMode);

      const now = new Date();
      const notifications: Array<{
        id: number;
        title: string;
        body: string;
        sound: string;
        channelId: string;
        foreground?: boolean;
        isExactNotification: boolean;
        schedule: { at: Date; allowWhileIdle: boolean };
        extra: { targetHash: string; channel: string };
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
          if (target.getTime() <= now.getTime() + 10_000) continue;
          const scripture = getTodaysDailyScripture(target);
          notifications.push({
            id: DAILY_IDS[offset],
            title: `Today's Scripture · ${scripture.verse.ref}`,
            body: truncateText(scripture.verse.text, 140),
            sound: dailySound,
            channelId: dailyChannelId,
            foreground: priorityForeground,
            isExactNotification: false,
            schedule: { at: target, allowWhileIdle: true },
            extra: { targetHash: '#daily-scripture', channel: dailyChannelId },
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
            if (remindAt.getTime() <= now.getTime() + 10_000) continue;
            if (
              notifications.some(
                (n) => Math.abs(n.schedule.at.getTime() - remindAt.getTime()) < 60_000
              )
            ) {
              continue;
            }
            notifications.push({
              id: GATHERING_IDS[idx++],
              title: `${item.title} in 30 Minutes`,
              body: `Join ${FELLOWSHIP_META.appShortName} at ${start.toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              })} for prayer and the Word.`,
              sound: fellowshipSound,
              channelId: fellowshipChannelId,
              foreground: priorityForeground,
              isExactNotification: false,
              schedule: { at: remindAt, allowWhileIdle: true },
              extra: { targetHash: '#schedule', channel: fellowshipChannelId },
            });
          }
        }
      }

      if (prefs.streakReminderEnabled) {
        const lastAt = getLastActivityTimestamp() || now.getTime();
        const remindAt = new Date(Math.max(lastAt + TWENTY_HOURS_MS, now.getTime() + 60_000));
        const copy = buildStreakReminderMessage();
        notifications.push({
          id: STREAK_ID,
          title: copy.title,
          body: copy.body,
          sound: dailySound,
          channelId: dailyChannelId,
          foreground: priorityForeground,
          isExactNotification: false,
          schedule: { at: remindAt, allowWhileIdle: true },
          extra: { targetHash: '#daily-scripture', channel: dailyChannelId },
        });
      }

      if (notifications.length > 0) {
        await withNativeTimeout(
          LocalNotifications.schedule({ notifications }),
          NATIVE_SCHEDULE_TIMEOUT_MS,
          'scheduleManaged'
        );
      }
      lastFullSyncAtMs = Date.now();

      return {
        ok: true,
        permission: 'granted' as const,
        scheduledCount: notifications.length,
        message: prefs.dailyVerseEnabled
          ? `Saved! Daily Scripture set for ${formatTime12Hour(prefs.dailyVerseTime)} (${notifications.length} alerts scheduled).`
          : `Saved! ${notifications.length} phone reminders scheduled.`,
      };
      } catch (err) {
        console.warn('applyNotificationPrefs failed:', err);
        return {
          ok: false,
          permission: 'denied' as const,
          scheduledCount: 0,
          message: `Could not update phone reminders: ${formatNotificationError(err)}`,
        };
      }
    });
  }

  // ---------- Web Browser Fallback ----------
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
        'This browser cannot show system alerts. Page reminders will appear while this page is open.',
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
      message: 'Notifications are blocked in your browser settings. Please allow them to receive alerts.',
    };
  }

  try {
    window.localStorage.setItem(AUTO_PROMPTED_KEY, '1');
  } catch {
    // ignore storage errors
  }
  saveNotificationPrefs(prefs);
  return {
    ok: true,
    permission: 'granted',
    scheduledCount: 1,
    message: prefs.dailyVerseEnabled
      ? `Saved! Daily Scripture set for ${formatTime12Hour(prefs.dailyVerseTime)}.`
      : 'Saved! Browser reminders are turned on.',
  };
}

/**
 * Immediately triggers the phone's own OS notification permission dialog right inside
 * a user tap — bypassing nativeQueue and pre-grant channel creation so there is zero lag,
 * and giving the user up to 90 seconds to answer without aborting mid-dialog.
 */
export async function requestOsNotificationPermissionNow(): Promise<
  'granted' | 'denied' | 'unsupported'
> {
  if (typeof window === 'undefined') return 'unsupported';

  if (isNativeNotificationPlatform()) {
    try {
      const { LocalNotifications } = await withNativeTimeout(
        import('@capacitor/local-notifications'),
        NATIVE_IPC_TIMEOUT_MS,
        'import:local-notifications:perm'
      );
      const perm = await withNativeTimeout(
        LocalNotifications.requestPermissions(),
        NATIVE_PERMISSION_TIMEOUT_MS,
        'requestPermissions:direct'
      );
      try {
        window.localStorage.setItem(AUTO_PROMPTED_KEY, '1');
      } catch {
        // ignore storage errors
      }
      return perm.display === 'granted' ? 'granted' : 'denied';
    } catch (err) {
      console.warn('Direct OS notification permission request failed:', err);
      return 'denied';
    }
  }

  if (!isWebNotificationSupported()) return 'unsupported';
  try {
    const status =
      Notification.permission === 'default'
        ? await Notification.requestPermission()
        : Notification.permission;
    try {
      window.localStorage.setItem(AUTO_PROMPTED_KEY, '1');
    } catch {
      // ignore storage errors
    }
    return status === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/**
 * Quietly saves default reminder preferences, creates Android channels, and schedules
 * reminders AFTER the OS notification permission has already been granted.
 * Never re-prompts the user and never blocks onboarding transitions.
 */
export async function enableDefaultRemindersAfterGrant(): Promise<SyncNotificationsResult> {
  const current = loadNotificationPrefs();
  const nextPrefs: NotificationPrefs = {
    dailyVerseEnabled: true,
    dailyVerseTime: current.dailyVerseTime || '07:00',
    gatheringReminderEnabled: true,
    streakReminderEnabled: true,
  };
  saveNotificationPrefs(nextPrefs);
  return applyNotificationPrefs(nextPrefs, false);
}

/**
 * Called by the one-tap permission bar or App Settings to grant permission
 * and automatically turn on Daily Scripture, 30-min Fellowship, and 20-hour Streak reminders.
 */
export async function enableAllRemindersWithPermission(): Promise<SyncNotificationsResult> {
  const perm = await requestOsNotificationPermissionNow();
  if (perm === 'unsupported') {
    return {
      ok: false,
      permission: 'unsupported',
      scheduledCount: 0,
      message:
        'This browser cannot show system alerts. Page reminders will appear while this page is open.',
    };
  }
  if (perm !== 'granted') {
    return {
      ok: false,
      permission: 'denied',
      scheduledCount: 0,
      message:
        'Notifications are blocked. Open phone Settings → Apps → GA Fellowship → Notifications to allow them.',
    };
  }
  return enableDefaultRemindersAfterGrant();
}

/**
 * On Android APK, immediately prompts the user for notification permission right on first launch
 * so they don't have to scroll down looking for a switch. On web, returns 'prompt-banner' if
 * permission hasn't been decided yet (browsers require a user tap for the native prompt).
 */
export async function autoPromptNotificationPermissionOnFirstLaunch(): Promise<
  'granted' | 'denied' | 'prompt-banner' | 'skip'
> {
  if (typeof window === 'undefined') return 'skip';

  // Skip automatic first-launch prompt if App Shell onboarding Step 1 already handled it
  try {
    const onboardingNotif = window.localStorage.getItem('ga_app_onboarding_notif_v1');
    if (onboardingNotif === 'allowed' || onboardingNotif === 'declined') {
      return 'skip';
    }
  } catch {
    // continue
  }

  const state = await getNotificationPermissionState();
  if (state === 'granted') {
    try {
      if (!window.localStorage.getItem(AUTO_PROMPTED_KEY)) {
        window.localStorage.setItem(AUTO_PROMPTED_KEY, '1');
        const current = loadNotificationPrefs();
        if (!current.dailyVerseEnabled && !current.gatheringReminderEnabled) {
          await enableAllRemindersWithPermission();
        }
      }
    } catch {
      // ignore
    }
    return 'granted';
  }
  if (state === 'denied' || state === 'unsupported') {
    try {
      window.localStorage.setItem(AUTO_PROMPTED_KEY, '1');
    } catch {
      // ignore
    }
    return 'skip';
  }

  // Only ask once automatically on first open; never fight or keep nagging once answered!
  let alreadyPrompted = false;
  try {
    alreadyPrompted = window.localStorage.getItem(AUTO_PROMPTED_KEY) === '1';
  } catch {
    alreadyPrompted = false;
  }
  if (alreadyPrompted) return 'skip';

  // On Android APK, ask OS permission immediately right when opened
  if (isNativeNotificationPlatform()) {
    try {
      window.localStorage.setItem(AUTO_PROMPTED_KEY, '1');
    } catch {
      // continue
    }
    const res = await enableAllRemindersWithPermission();
    return res.permission === 'granted' ? 'granted' : 'denied';
  }

  // On web / Safari, surface the clean first-open condition card once
  return 'prompt-banner';
}

/**
 * Silently resets only the 20-hour streak inactivity alert whenever the user visits
 * or reads inside the app (so active readers are never nudged prematurely).
 */
export async function rescheduleStreakReminder(): Promise<void> {
  if (!isNativeNotificationPlatform()) return;
  const prefs = loadNotificationPrefs();
  if (!prefs.streakReminderEnabled) return;
  return runSerializedNative(async () => {
    try {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      const perm = await withNativeTimeout(
        LocalNotifications.checkPermissions(),
        NATIVE_IPC_TIMEOUT_MS,
        'checkPermissions:streak'
      );
      if (perm.display !== 'granted') return;
      await ensureNativeChannels();
      await withNativeTimeout(
        LocalNotifications.cancel({ notifications: [{ id: STREAK_ID }] }),
        NATIVE_IPC_TIMEOUT_MS,
        'cancel:streak'
      ).catch((err) => {
        console.warn('Streak notification cancel skipped:', err);
      });
      const remindAt = new Date(Date.now() + TWENTY_HOURS_MS);
      const copy = buildStreakReminderMessage();
      const dailySound = resolveSelectedSound('daily');
      const dailyChannelInfo = await prepareNotificationChannel(
        LocalNotifications,
        'daily',
        dailySound
      );
      const dailyChannelId = dailyChannelInfo.channelId;
      const userPrefs = loadUserPreferences();
      await withNativeTimeout(
        LocalNotifications.schedule({
          notifications: [
            {
              id: STREAK_ID,
              title: copy.title,
              body: copy.body,
              sound: dailySound,
              channelId: dailyChannelId,
              foreground: Boolean(userPrefs.bypassDndEnabled || userPrefs.ringInSilentMode),
              isExactNotification: false,
              schedule: { at: remindAt, allowWhileIdle: true },
              extra: { targetHash: '#daily-scripture', channel: dailyChannelId },
            },
          ],
        }),
        NATIVE_SCHEDULE_TIMEOUT_MS,
        'schedule:streak'
      );
    } catch (err) {
      console.warn('Streak reminder reschedule skipped:', err);
    }
  });
}

/**
 * Quietly refreshes upcoming 7-day verse, 14-day gathering, 20-hour streak, and active 5-day
 * local schedules on launch or chime change if permissions are already granted.
 */
export async function syncNotificationsIfEnabled(): Promise<void> {
  if (!isNativeNotificationPlatform()) return;
  // Avoid duplicate back-to-back scheduling right after onboarding grant
  if (Date.now() - lastFullSyncAtMs < 5000) return;
  const prefs = loadNotificationPrefs();
  if (prefs.dailyVerseEnabled || prefs.gatheringReminderEnabled || prefs.streakReminderEnabled) {
    await applyNotificationPrefs(prefs, false);
  }
  const fiveDay = getFiveDayScheduleStatus();
  if (fiveDay.active) {
    await rescheduleFiveDayRemindersSilently();
  }
}

export interface TestNotificationResult {
  ok: boolean;
  message: string;
  mode?: 'native' | 'web' | 'toast';
  previewTitle?: string;
  previewBody?: string;
}

/**
 * Fires an immediate test notification so the user can confirm alerts and custom sounds work.
 * On Android, delivers immediately with foreground banner & custom chime (no AlarmManager delay).
 * On web, tries Notification API / Service Worker and falls back gracefully to an in-app toast.
 */
export async function sendTestNotification(
  kind: 'daily' | 'fellowship' = 'daily'
): Promise<TestNotificationResult> {
  const scripture = getTodaysDailyScripture(new Date());
  const isFellowship = kind === 'fellowship';
  const title = isFellowship
    ? `${FELLOWSHIP_META.appShortName} · Fellowship Alert`
    : `${FELLOWSHIP_META.appShortName} · Test Alert`;
  const body = isFellowship
    ? 'Gentle fellowship chime ready! Reminders fire 30 minutes before gathering.'
    : `Alerts are working! Today's verse: ${scripture.verse.ref}`;
  const soundFile = resolveSelectedSound(kind);
  const targetHash = isFellowship ? '#schedule' : '#daily-scripture';

  if (isNativeNotificationPlatform()) {
    const nowMs = Date.now();
    if (testAlertInFlight || nowMs - lastTestAlertAtMs < TEST_ALERT_COOLDOWN_MS) {
      return {
        ok: true,
        mode: 'toast',
        previewTitle: title,
        previewBody: body,
        message: 'Test alert already scheduled — wait a moment before tapping again.',
      };
    }
    testAlertInFlight = true;
    lastTestAlertAtMs = nowMs;
    try {
      // Run directly with strict per-step timeouts (never blocked behind a stalled nativeQueue)
      const mod = await withNativeTimeout(
        import('@capacitor/local-notifications'),
        NATIVE_IPC_TIMEOUT_MS,
        'import:local-notifications'
      );
      const LocalNotifications = mod?.LocalNotifications;
      if (!LocalNotifications) {
        return {
          ok: false,
          mode: 'toast',
          previewTitle: title,
          previewBody: body,
          message: 'Native notification plugin is unavailable on this build.',
        };
      }

      // 1. Confirm POST_NOTIFICATIONS permission before scheduling
      let perm = await withNativeTimeout(
        LocalNotifications.checkPermissions(),
        NATIVE_IPC_TIMEOUT_MS,
        'checkPermissions:test'
      );
      if (perm.display === 'prompt' || perm.display === 'prompt-with-rationale') {
        perm = await withNativeTimeout(
          LocalNotifications.requestPermissions(),
          NATIVE_PERMISSION_TIMEOUT_MS,
          'requestPermissions:test'
        );
      }
      if (perm.display !== 'granted') {
        return {
          ok: false,
          mode: 'toast',
          previewTitle: title,
          previewBody: body,
          message: `Notifications permission is "${perm.display}". Allow them in Android Settings → Apps → GA Fellowship → Notifications.`,
        };
      }

      // 2. Guarantee the Android 8+ channel exists right before scheduling (using priority/DND/alarm channel if opted in)
      const channelInfo = await prepareNotificationChannel(LocalNotifications, kind, soundFile);
      const channelId = channelInfo.channelId;

      // 3. Schedule 1.5s ahead with allowWhileIdle and isExactNotification: false so Android
      //    never drops a past/immediate timestamp or hangs on the exact-alarm settings prompt.
      const testId = nextTestNotificationId();
      const scheduleAt = new Date(Date.now() + 1500);
      const schedResult = await withNativeTimeout(
        LocalNotifications.schedule({
          notifications: [
            {
              id: testId,
              title,
              body,
              sound: soundFile,
              channelId,
              foreground: true,
              autoCancel: true,
              isExactNotification: false,
              schedule: {
                at: scheduleAt,
                allowWhileIdle: true,
              },
              extra: {
                targetHash,
                channel: channelId,
              },
            },
          ],
        }),
        NATIVE_SCHEDULE_TIMEOUT_MS,
        'schedule:test'
      );

      const warningText = schedResult?.warning?.message
        ? ` (${schedResult.warning.message})`
        : '';
      const userPrefs = loadUserPreferences();
      const dndTip =
        userPrefs.bypassDndEnabled && !channelInfo.dndAccessGranted
          ? ' Grant Do Not Disturb Access in Alerts to break through DND.'
          : channelInfo.bypassDndActive
            ? ' Priority DND bypass channel active.'
            : '';

      return {
        ok: true,
        mode: 'native',
        previewTitle: title,
        previewBody: body,
        message: `Test alert scheduled${warningText}. It will appear in a moment.${dndTip}`,
      };
    } catch (err) {
      lastTestAlertAtMs = 0; // Allow immediate retry after a failure
      const detail = formatNotificationError(err);
      console.error('Native test notification failed:', err);
      return {
        ok: false,
        mode: 'toast',
        previewTitle: title,
        previewBody: body,
        message: `Test alert failed: ${detail}`,
      };
    } finally {
      testAlertInFlight = false;
    }
  }

  // Web / PWA: play gentle preview chime immediately from the tap gesture
  playNotificationChime(kind);

  if (!isWebNotificationSupported()) {
    return {
      ok: true,
      mode: 'toast',
      previewTitle: title,
      previewBody: body,
      message: 'Preview shown here (system pop-ups are not supported in this browser).',
    };
  }

  let perm = Notification.permission;
  if (perm === 'default') {
    try {
      perm = await Notification.requestPermission();
    } catch {
      perm = 'denied';
    }
  }
  if (perm !== 'granted') {
    return {
      ok: true,
      mode: 'toast',
      previewTitle: title,
      previewBody: body,
      message: 'Preview shown here — allow notifications in browser settings for system alerts.',
    };
  }

  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration && 'showNotification' in registration) {
      await registration.showNotification(title, {
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
      });
    } else {
      new Notification(title, {
        body,
        icon: '/pwa-192x192.png',
      });
    }
    return {
      ok: true,
      mode: 'web',
      previewTitle: title,
      previewBody: body,
      message: 'Test alert sent with chime!',
    };
  } catch {
    return {
      ok: true,
      mode: 'toast',
      previewTitle: title,
      previewBody: body,
      message: 'Preview shown here — system pop-ups are restricted in this browser window.',
    };
  }
}

/**
 * Fires web/PWA notifications while the app tab is open so web users also receive
 * Daily Scripture, 30-minute fellowship alerts, and 20-hour streak-saver reminders.
 */
export function startWebForegroundReminderLoop(): () => void {
  if (isNativeNotificationPlatform() || !isWebNotificationSupported()) return () => {};

  const LAST_VERSE_KEY = 'ga_last_web_verse_alert';
  const LAST_GATHERING_KEY = 'ga_last_web_gathering_alert';
  const LAST_STREAK_KEY = 'ga_last_web_streak_alert';

  const fire = async (title: string, body: string, kind: 'daily' | 'fellowship' = 'daily') => {
    playNotificationChime(kind);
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
            truncateText(scripture.verse.text, 140),
            'daily'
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
              })} for prayer and the Word.`,
              'fellowship'
            );
          }
          break;
        }
      }
    }

    if (prefs.streakReminderEnabled) {
      const lastAt = getLastActivityTimestamp();
      if (lastAt > 0 && now.getTime() - lastAt >= TWENTY_HOURS_MS) {
        const todayKey = now.toISOString().slice(0, 10);
        if (window.localStorage.getItem(LAST_STREAK_KEY) !== todayKey) {
          window.localStorage.setItem(LAST_STREAK_KEY, todayKey);
          const copy = buildStreakReminderMessage();
          void fire(copy.title, copy.body);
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

const FIVE_DAY_IDS = [4001, 4002, 4003, 4004, 4005];
const FIVE_DAY_STORAGE_KEY = 'ga_five_day_local_alerts_v1';
const WEB_REMINDERS_KEY = 'ga_web_fellowship_reminders_v1';
export const WEB_REMINDER_EVENT = 'ga-web-fellowship-reminder-fired';

interface WebFellowshipReminder {
  id: string;
  title: string;
  dayIndex: number;
  remindAt: number;
  meetingAt: number;
}

function loadWebFellowshipReminders(): WebFellowshipReminder[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(WEB_REMINDERS_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is WebFellowshipReminder =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        Number.isInteger(item.dayIndex) &&
        Number.isFinite(item.remindAt) &&
        Number.isFinite(item.meetingAt)
    );
  } catch {
    return [];
  }
}

function saveWebFellowshipReminders(reminders: WebFellowshipReminder[]): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(reminders);
    window.localStorage.setItem(WEB_REMINDERS_KEY, serialized);
    mirrorSetStorageItem(WEB_REMINDERS_KEY, serialized);
  } catch {
    // Page-only reminders remain available for this session when storage is blocked.
  }
}

function buildNextWebReminder(
  id: string,
  title: string,
  dayIndex: number,
  after: Date
): WebFellowshipReminder {
  let { start } = getNextFellowshipOccurrence(dayIndex, after);
  let remindAt = new Date(start.getTime() - 30 * 60 * 1000);
  if (remindAt.getTime() <= after.getTime() + 10_000) {
    ({ start } = getNextFellowshipOccurrence(dayIndex, new Date(start.getTime() + 60 * 60 * 1000)));
    remindAt = new Date(start.getTime() - 30 * 60 * 1000);
  }
  return {
    id,
    title,
    dayIndex,
    remindAt: remindAt.getTime(),
    meetingAt: start.getTime(),
  };
}

async function showWebFellowshipReminder(reminder: WebFellowshipReminder): Promise<void> {
  const meetingTime = new Date(reminder.meetingAt).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  const message = `${reminder.title} begins in 30 minutes, at ${meetingTime}.`;
  playNotificationChime('fellowship');
  window.dispatchEvent(
    new CustomEvent(WEB_REMINDER_EVENT, {
      detail: { title: 'Fellowship reminder', message },
    })
  );
  if (!isWebNotificationSupported() || Notification.permission !== 'granted') return;
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration && 'showNotification' in registration) {
      await registration.showNotification('Fellowship reminder', {
        body: message,
        icon: '/pwa-192x192.png',
        tag: `fellowship-${reminder.id}`,
      });
    } else {
      new Notification('Fellowship reminder', { body: message, icon: '/pwa-192x192.png' });
    }
  } catch {
    // The in-page alert remains available if the browser blocks a system notification.
  }
}

let webReminderMonitorStarted = false;

function startWebReminderMonitor(): void {
  if (typeof window === 'undefined' || webReminderMonitorStarted) return;
  webReminderMonitorStarted = true;
  const checkDueReminders = async () => {
    const now = Date.now();
    const reminders = loadWebFellowshipReminders();
    if (reminders.length === 0) return;
    const next: WebFellowshipReminder[] = [];
    for (const reminder of reminders) {
      if (reminder.remindAt > now) {
        next.push(reminder);
        continue;
      }
      if (now - reminder.remindAt <= 2 * 60 * 60 * 1000) {
        await showWebFellowshipReminder(reminder);
      }
      next.push(
        buildNextWebReminder(
          reminder.id,
          reminder.title,
          reminder.dayIndex,
          new Date(Math.max(now, reminder.meetingAt) + 60_000)
        )
      );
    }
    saveWebFellowshipReminders(next);
  };
  window.setInterval(() => void checkDueReminders(), 30_000);
  window.addEventListener('focus', () => void checkDueReminders());
  window.addEventListener('online', () => void checkDueReminders());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void checkDueReminders();
  });
  void checkDueReminders();
}

/**
 * Call once on startup: creates Android 8+ notification channels safely (memoized, serialized)
 * or starts the lightweight web reminder monitor on browsers.
 */
export async function initializeFellowshipNotifications(): Promise<void> {
  if (isNativeNotificationPlatform()) {
    if (!startupInitPromise) {
      startupInitPromise = runSerializedNative(async () => {
        try {
          await ensureNativeChannels();
        } catch {
          // Non-fatal
        }
      });
    }
    await startupInitPromise;
    return;
  }
  startWebReminderMonitor();
}

export interface FiveDayScheduleStatus {
  active: boolean;
  scheduledCount: number;
  updatedAt?: string;
}

export function getFiveDayScheduleStatus(): FiveDayScheduleStatus {
  if (typeof window === 'undefined') return { active: false, scheduledCount: 0 };
  try {
    const raw = window.localStorage.getItem(FIVE_DAY_STORAGE_KEY);
    if (!raw) return { active: false, scheduledCount: 0 };
    const parsed = JSON.parse(raw) as FiveDayScheduleStatus;
    return {
      active: Boolean(parsed.active),
      scheduledCount: typeof parsed.scheduledCount === 'number' ? parsed.scheduledCount : 0,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
  } catch {
    return { active: false, scheduledCount: 0 };
  }
}

function saveFiveDayScheduleStatus(status: FiveDayScheduleStatus): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(status);
    window.localStorage.setItem(FIVE_DAY_STORAGE_KEY, serialized);
    mirrorSetStorageItem(FIVE_DAY_STORAGE_KEY, serialized);
  } catch {
    // ignore storage errors
  }
}

function buildFiveDayNotifications(channelIdOverride?: string) {
  const fellowshipSound = resolveSelectedSound('fellowship');
  const fellowshipChannelId =
    channelIdOverride ?? resolveNotificationChannelId('fellowship', fellowshipSound);
  const userPrefs = loadUserPreferences();
  const priorityForeground = Boolean(userPrefs.bypassDndEnabled || userPrefs.ringInSilentMode);
  const now = new Date();
  return FELLOWSHIP_SCHEDULE.slice(0, FIVE_DAY_IDS.length).map((item, idx) => {
    const { start } = getNextFellowshipOccurrence(item.dayIndex, now);
    let remindAt = new Date(start.getTime() - 30 * 60 * 1000);
    if (remindAt.getTime() <= now.getTime() + 10_000) {
      remindAt = new Date(start.getTime() + 7 * 86_400_000 - 30 * 60 * 1000);
    }
    return {
      id: FIVE_DAY_IDS[idx],
      title: `${item.title} · Tonight in 30 min`,
      body: `Join ${FELLOWSHIP_META.appShortName} at ${start.toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      })} for prayer and the Word.`,
      sound: fellowshipSound,
      channelId: fellowshipChannelId,
      foreground: priorityForeground,
      isExactNotification: false,
      schedule: {
        at: remindAt,
        allowWhileIdle: true,
        every: 'week' as const,
      },
      extra: {
        targetHash: '#schedule',
        channel: fellowshipChannelId,
      },
    };
  });
}

async function rescheduleFiveDayRemindersSilently(): Promise<void> {
  if (!isNativeNotificationPlatform()) return;
  try {
    const LocalNotifications = await ensureNativeChannels();
    const perm = await withNativeTimeout(
      LocalNotifications.checkPermissions(),
      NATIVE_IPC_TIMEOUT_MS,
      'checkPermissions:5day-silent'
    );
    if (perm.display !== 'granted') return;
    await withNativeTimeout(
      LocalNotifications.cancel({
        notifications: FIVE_DAY_IDS.map((id) => ({ id })),
      }),
      NATIVE_IPC_TIMEOUT_MS,
      'cancel:5day-silent'
    ).catch((err) => {
      console.warn('Silent 5-day cancel skipped:', err);
    });
    const fellowshipChannelInfo = await prepareNotificationChannel(
      LocalNotifications,
      'fellowship'
    );
    const notifications = buildFiveDayNotifications(fellowshipChannelInfo.channelId);
    await withNativeTimeout(
      LocalNotifications.schedule({ notifications }),
      NATIVE_SCHEDULE_TIMEOUT_MS,
      'schedule:5day-silent'
    );
  } catch (err) {
    console.warn('Silent 5-day reschedule skipped:', err);
  }
}

/**
 * Schedules five weekly reminders in Android notifications or in the active browser.
 */
export async function scheduleAllFiveDaysLocally(): Promise<SyncNotificationsResult> {
  if (!isNativeNotificationPlatform()) {
    let permission: SyncNotificationsResult['permission'] = 'unsupported';
    if (isWebNotificationSupported()) {
      let browserPermission: NotificationPermission = Notification.permission;
      if (browserPermission === 'denied') {
        return {
          ok: false,
          permission: 'denied',
          scheduledCount: 0,
          message: 'Browser notification permission is blocked. Allow notifications in your browser settings and try again.',
        };
      }
      if (browserPermission === 'default') {
        try {
          browserPermission = await Notification.requestPermission();
        } catch {
          browserPermission = 'denied';
        }
      }
      if (browserPermission !== 'granted') {
        return {
          ok: false,
          permission: 'denied',
          scheduledCount: 0,
          message: 'Please allow browser notifications to schedule all five weekly reminders.',
        };
      }
      permission = 'granted';
    }

    const now = new Date();
    const reminders = FELLOWSHIP_SCHEDULE.slice(0, FIVE_DAY_IDS.length).map((item) =>
      buildNextWebReminder(`all:${item.id}`, item.title, item.dayIndex, now)
    );
    saveWebFellowshipReminders([
      ...loadWebFellowshipReminders().filter((item) => !item.id.startsWith('all:')),
      ...reminders,
    ]);
    saveFiveDayScheduleStatus({
      active: true,
      scheduledCount: reminders.length,
      updatedAt: now.toISOString(),
    });
    startWebReminderMonitor();
    return {
      ok: true,
      permission,
      scheduledCount: reminders.length,
      message:
        permission === 'granted'
          ? 'All 5 weekly browser reminders are set for 30 minutes before each gathering.'
          : 'All 5 reminders are set while this page is open. This browser does not support notifications.',
    };
  }
  return runSerializedNative(async () => {
    try {
      const LocalNotifications = await ensureNativeChannels();
      let perm = await withNativeTimeout(
        LocalNotifications.checkPermissions(),
        NATIVE_IPC_TIMEOUT_MS,
        'checkPermissions:5day'
      );
      if (perm.display === 'prompt' || perm.display === 'prompt-with-rationale') {
        perm = await withNativeTimeout(
          LocalNotifications.requestPermissions(),
          NATIVE_PERMISSION_TIMEOUT_MS,
          'requestPermissions:5day'
        );
      }
      if (perm.display !== 'granted') {
        return {
          ok: false,
          permission: 'denied' as const,
          scheduledCount: 0,
          message:
            'Notification permission is required. Open Settings → Apps → GA Fellowship → Notifications to allow alerts.',
        };
      }

      await withNativeTimeout(
        LocalNotifications.cancel({
          notifications: FIVE_DAY_IDS.map((id) => ({ id })),
        }),
        NATIVE_IPC_TIMEOUT_MS,
        'cancel:5day'
      ).catch((err) => {
        console.warn('5-day cancel skipped:', err);
      });

      const fellowshipChannelInfo = await prepareNotificationChannel(
        LocalNotifications,
        'fellowship'
      );
      const notifications = buildFiveDayNotifications(fellowshipChannelInfo.channelId);
      await withNativeTimeout(
        LocalNotifications.schedule({ notifications }),
        NATIVE_SCHEDULE_TIMEOUT_MS,
        'schedule:5day'
      );
      saveFiveDayScheduleStatus({
        active: true,
        scheduledCount: notifications.length,
        updatedAt: new Date().toISOString(),
      });
      const currentPrefs = loadNotificationPrefs();
      saveNotificationPrefs({
        ...currentPrefs,
        gatheringReminderEnabled: true,
      });

      return {
        ok: true,
        permission: 'granted' as const,
        scheduledCount: notifications.length,
        message: `All ${notifications.length} weekly reminders are set on this device for 30 minutes before each gathering.`,
      };
    } catch (err) {
      console.warn('scheduleAllFiveDaysLocally failed:', err);
      return {
        ok: false,
        permission: 'denied' as const,
        scheduledCount: 0,
        message: `Could not schedule local 5-day alerts: ${formatNotificationError(err)}`,
      };
    }
  });
}

export async function cancelAllFiveDaysReminders(): Promise<void> {
  saveFiveDayScheduleStatus({ active: false, scheduledCount: 0 });
  saveWebFellowshipReminders(
    loadWebFellowshipReminders().filter((reminder) => !reminder.id.startsWith('all:'))
  );
  if (!isNativeNotificationPlatform()) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.cancel({
      notifications: FIVE_DAY_IDS.map((id) => ({ id })),
    });
  } catch {
    // non-fatal
  }
}

const SINGLE_NIGHT_BASE_ID = 5000;
const SINGLE_NIGHT_STORAGE_KEY = 'ga_single_night_reminders_v1';

function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

function getSingleNightNotificationId(id: string): number {
  return SINGLE_NIGHT_BASE_ID + (Math.abs(hashCode(id)) % 500);
}

function loadScheduledSingleNightIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SINGLE_NIGHT_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function saveScheduledSingleNightIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify([...new Set(ids)]);
    window.localStorage.setItem(SINGLE_NIGHT_STORAGE_KEY, serialized);
    mirrorSetStorageItem(SINGLE_NIGHT_STORAGE_KEY, serialized);
  } catch {
    // Local reminders still work for the current session if storage is blocked.
  }
}

export function isSingleNightReminderScheduled(id: string): boolean {
  return (
    loadScheduledSingleNightIds().includes(id) ||
    loadWebFellowshipReminders().some((reminder) => reminder.id === `single:${id}`)
  );
}

export async function cancelSingleNightLocally(id: string): Promise<void> {
  saveScheduledSingleNightIds(loadScheduledSingleNightIds().filter((storedId) => storedId !== id));
  saveWebFellowshipReminders(
    loadWebFellowshipReminders().filter((reminder) => reminder.id !== `single:${id}`)
  );
  if (!isNativeNotificationPlatform()) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.cancel({ notifications: [{ id: getSingleNightNotificationId(id) }] });
  } catch {
    // non-fatal
  }
}

export async function scheduleSingleNightLocally(item: {
  id: string;
  title: string;
  dayIndex: number;
  time: string;
}): Promise<SyncNotificationsResult> {
  if (!isNativeNotificationPlatform()) {
    let permission: SyncNotificationsResult['permission'] = 'unsupported';
    if (isWebNotificationSupported()) {
      let browserPermission: NotificationPermission = Notification.permission;
      if (browserPermission === 'default') {
        try {
          browserPermission = await Notification.requestPermission();
        } catch {
          browserPermission = 'denied';
        }
      }
      if (browserPermission !== 'granted') {
        return {
          ok: false,
          permission: 'denied',
          scheduledCount: 0,
          message: 'Please allow browser notifications to set this reminder.',
        };
      }
      permission = 'granted';
    }

    const reminder = buildNextWebReminder(`single:${item.id}`, item.title, item.dayIndex, new Date());
    saveWebFellowshipReminders([
      ...loadWebFellowshipReminders().filter((stored) => stored.id !== reminder.id),
      reminder,
    ]);
    startWebReminderMonitor();
    return {
      ok: true,
      permission,
      scheduledCount: 1,
      message:
        permission === 'granted'
          ? `Browser reminder set for ${item.title}, 30 minutes before the gathering.`
          : `Page reminder set for ${item.title}. Keep this page open for the alert.`,
    };
  }

  return runSerializedNative(async () => {
    try {
      const LocalNotifications = await ensureNativeChannels();
      let perm = await withNativeTimeout(
        LocalNotifications.checkPermissions(),
        NATIVE_IPC_TIMEOUT_MS,
        'checkPermissions:single'
      );
      if (perm.display === 'prompt' || perm.display === 'prompt-with-rationale') {
        perm = await withNativeTimeout(
          LocalNotifications.requestPermissions(),
          NATIVE_PERMISSION_TIMEOUT_MS,
          'requestPermissions:single'
        );
      }
      if (perm.display !== 'granted') {
        return {
          ok: false,
          permission: 'denied' as const,
          scheduledCount: 0,
          message: 'Notification permission is required to set reminders. Please allow alerts in phone settings.',
        };
      }

      const now = new Date();
      const { start } = getNextFellowshipOccurrence(item.dayIndex, now);
      let remindAt = new Date(start.getTime() - 30 * 60 * 1000);
      if (remindAt.getTime() <= now.getTime() + 10_000) {
        remindAt = new Date(start.getTime() + 7 * 86_400_000 - 30 * 60 * 1000);
      }
      const notifId = getSingleNightNotificationId(item.id);
      const fellowshipSound = resolveSelectedSound('fellowship');
      const fellowshipChannelInfo = await prepareNotificationChannel(
        LocalNotifications,
        'fellowship',
        fellowshipSound
      );
      const fellowshipChannelId = fellowshipChannelInfo.channelId;
      const userPrefs = loadUserPreferences();

      await withNativeTimeout(
        LocalNotifications.schedule({
          notifications: [
            {
              id: notifId,
              title: `${item.title} · In 30 min`,
              body: `Join at ${start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} for prayer and the Word.`,
              sound: fellowshipSound,
              channelId: fellowshipChannelId,
              foreground: Boolean(userPrefs.bypassDndEnabled || userPrefs.ringInSilentMode),
              isExactNotification: false,
              schedule: {
                at: remindAt,
                allowWhileIdle: true,
              },
              extra: {
                targetHash: '#schedule',
                channel: fellowshipChannelId,
              },
            },
          ],
        }),
        NATIVE_SCHEDULE_TIMEOUT_MS,
        'schedule:single'
      );

      saveScheduledSingleNightIds([...loadScheduledSingleNightIds(), item.id]);

      return {
        ok: true,
        permission: 'granted' as const,
        scheduledCount: 1,
        message: `Reminder scheduled for ${item.title}! (Rings 30 min before gathering)`,
      };
    } catch (err) {
      console.warn('scheduleSingleFellowshipReminder failed:', err);
      return {
        ok: false,
        permission: 'denied' as const,
        scheduledCount: 0,
        message: `Could not schedule reminder: ${formatNotificationError(err)}`,
      };
    }
  });
}

/**
 * Fires a single lightweight local notification when a background update is staged and ready.
 * Never prompts for permission if undecided or denied, and notifies at most once per version.
 */
export async function sendUpdateReadyLocalNotification(
  version: string,
  nativeRequired = false
): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage.getItem(UPDATE_NOTIFIED_VERSION_KEY) === version) return;
  } catch {
    // proceed
  }

  const title = nativeRequired
    ? `${FELLOWSHIP_META.appShortName} Update Ready`
    : `${FELLOWSHIP_META.appShortName} v${version} Ready`;
  const body = nativeRequired
    ? 'A new app update is available. Open the app to install over your current version (do not uninstall).'
    : 'A refreshed experience has been staged silently in the background. Open the app to apply.';

  try {
    window.localStorage.setItem(UPDATE_NOTIFIED_VERSION_KEY, version);
  } catch {
    // non-fatal
  }

  if (isNativeNotificationPlatform()) {
    await runSerializedNative(async () => {
      try {
        const LocalNotifications = await ensureNativeChannels();
        const perm = await withNativeTimeout(
          LocalNotifications.checkPermissions(),
          NATIVE_IPC_TIMEOUT_MS,
          'checkPermissions:update'
        );
        if (perm.display !== 'granted') return;
        const dailySound = resolveSelectedSound('daily');
        const dailyChannelInfo = await prepareNotificationChannel(
          LocalNotifications,
          'daily',
          dailySound
        );
        const dailyChannelId = dailyChannelInfo.channelId;
        await withNativeTimeout(
          LocalNotifications.schedule({
            notifications: [
              {
                id: UPDATE_READY_ID,
                title,
                body,
                sound: dailySound,
                channelId: dailyChannelId,
                foreground: true,
                autoCancel: true,
                isExactNotification: false,
                schedule: {
                  at: new Date(Date.now() + 1500),
                  allowWhileIdle: true,
                },
                extra: {
                  targetHash: '#top',
                  channel: dailyChannelId,
                },
              },
            ],
          }),
          NATIVE_SCHEDULE_TIMEOUT_MS,
          'schedule:update'
        );
      } catch (err) {
        console.warn('Update-ready local notification failed:', err);
      }
    });
    return;
  }

  if (!isWebNotificationSupported() || Notification.permission !== 'granted') return;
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
    // Non-fatal
  }
}


