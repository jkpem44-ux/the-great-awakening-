import { Capacitor, registerPlugin } from '@capacitor/core';

export interface DndStatus {
  pluginAvailable: boolean;
  granted: boolean;
  /** Android NotificationManager interruption filter (1=ALL, 2=PRIORITY, 3=NONE, 4=ALARMS, 0=UNKNOWN) */
  interruptionFilter: number;
  /** Android AudioManager ringer mode (0=SILENT, 1=VIBRATE, 2=NORMAL) */
  ringerMode: number;
  channelExists: boolean;
  channelBypassDnd: boolean;
  channelImportance: number;
}

export interface EnsurePriorityChannelOptions {
  channelId: string;
  name: string;
  description: string;
  sound?: string;
  bypassDnd: boolean;
  ringInSilentMode: boolean;
}

export interface EnsurePriorityChannelResult {
  ok: boolean;
  channelId: string;
  bypassDndGranted: boolean;
  channelBypassDnd: boolean;
  channelImportance: number;
}

interface NativeDndBypassPlugin {
  isDndAccessGranted(): Promise<{ granted: boolean }>;
  getDndStatus(options?: { channelId?: string }): Promise<{
    granted: boolean;
    interruptionFilter: number;
    ringerMode: number;
    channelExists: boolean;
    channelBypassDnd: boolean;
    channelImportance: number;
  }>;
  openDndAccessSettings(): Promise<{ opened: boolean }>;
  openChannelSettings(options?: { channelId?: string }): Promise<{ opened: boolean }>;
  ensurePriorityChannel(options: EnsurePriorityChannelOptions): Promise<EnsurePriorityChannelResult>;
}

const NativeDndBypass = registerPlugin<NativeDndBypassPlugin>('DndBypass');

export function isDndBypassSupportedPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function isDndPluginAvailable(): boolean {
  if (!isDndBypassSupportedPlatform()) return false;
  try {
    return Capacitor.isPluginAvailable('DndBypass');
  } catch {
    return false;
  }
}

const FALLBACK_STATUS: DndStatus = {
  pluginAvailable: false,
  granted: false,
  interruptionFilter: 0,
  ringerMode: 2,
  channelExists: false,
  channelBypassDnd: false,
  channelImportance: -1,
};

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`DND plugin timeout: ${label}`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function isDndAccessGranted(): Promise<boolean> {
  if (!isDndPluginAvailable()) return false;
  try {
    const res = await withTimeout(NativeDndBypass.isDndAccessGranted(), 3500, 'isDndAccessGranted');
    return Boolean(res?.granted);
  } catch (err) {
    console.warn('Could not check Android DND access:', err);
    return false;
  }
}

export async function getDndStatus(channelId?: string): Promise<DndStatus> {
  if (!isDndPluginAvailable()) return FALLBACK_STATUS;
  try {
    const res = await withTimeout(
      NativeDndBypass.getDndStatus(channelId ? { channelId } : undefined),
      3500,
      'getDndStatus'
    );
    return {
      pluginAvailable: true,
      granted: Boolean(res?.granted),
      interruptionFilter: typeof res?.interruptionFilter === 'number' ? res.interruptionFilter : 0,
      ringerMode: typeof res?.ringerMode === 'number' ? res.ringerMode : 2,
      channelExists: Boolean(res?.channelExists),
      channelBypassDnd: Boolean(res?.channelBypassDnd),
      channelImportance: typeof res?.channelImportance === 'number' ? res.channelImportance : -1,
    };
  } catch (err) {
    console.warn('Could not read Android DND status:', err);
    return { ...FALLBACK_STATUS, pluginAvailable: true };
  }
}

export async function openDndAccessSettings(): Promise<{ ok: boolean; message?: string }> {
  if (!isDndPluginAvailable()) {
    return {
      ok: false,
      message: 'Install the latest Android app build to open Do Not Disturb Access settings directly.',
    };
  }
  try {
    await withTimeout(NativeDndBypass.openDndAccessSettings(), 4000, 'openDndAccessSettings');
    return { ok: true };
  } catch (err) {
    console.warn('Could not open DND access settings:', err);
    return {
      ok: false,
      message: 'Open phone Settings → Apps → Special app access → Do Not Disturb access → GA Fellowship.',
    };
  }
}

export async function openNotificationChannelSettings(
  channelId?: string
): Promise<{ ok: boolean; message?: string }> {
  if (!isDndPluginAvailable()) {
    return {
      ok: false,
      message: 'Open phone Settings → Apps → GA Fellowship → Notifications to manage pop-up alerts.',
    };
  }
  try {
    await withTimeout(
      NativeDndBypass.openChannelSettings(channelId ? { channelId } : undefined),
      4000,
      'openChannelSettings'
    );
    return { ok: true };
  } catch (err) {
    console.warn('Could not open notification channel settings:', err);
    return {
      ok: false,
      message: 'Open phone Settings → Apps → GA Fellowship → Notifications to check "Override Do Not Disturb".',
    };
  }
}

export async function ensureNativePriorityChannel(
  options: EnsurePriorityChannelOptions
): Promise<EnsurePriorityChannelResult | null> {
  if (!isDndPluginAvailable()) return null;
  try {
    return await withTimeout(
      NativeDndBypass.ensurePriorityChannel(options),
      4500,
      `ensurePriorityChannel:${options.channelId}`
    );
  } catch (err) {
    console.warn(`Priority channel "${options.channelId}" creation failed:`, err);
    return null;
  }
}
