package org.greatawakeningfellowship.app;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "DndBypass")
public class DndBypassPlugin extends Plugin {

    private NotificationManager getNotificationManager() {
        return (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
    }

    private boolean hasDndAccess(NotificationManager nm) {
        if (nm == null) {
            return false;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            return nm.isNotificationPolicyAccessGranted();
        }
        return true;
    }

    private void launchSettingsIntent(Intent primary, Intent fallback) {
        Context ctx = getActivity() != null ? getActivity() : getContext();
        try {
            if (!(ctx instanceof Activity)) {
                primary.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            }
            ctx.startActivity(primary);
            return;
        } catch (Exception ignored) {
            // Try fallback below
        }
        if (fallback != null) {
            try {
                if (!(ctx instanceof Activity)) {
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                }
                ctx.startActivity(fallback);
                return;
            } catch (Exception ignored) {
                // Try final app details fallback below
            }
        }
        Intent details = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        details.setData(Uri.fromParts("package", getContext().getPackageName(), null));
        if (!(ctx instanceof Activity)) {
            details.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        }
        ctx.startActivity(details);
    }

    private Intent buildAppNotificationSettingsIntent() {
        Intent intent;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        } else {
            intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", getContext().getPackageName(), null));
        }
        return intent;
    }

    private Uri resolveChannelSoundUri(String soundName, boolean ringInSilentMode) {
        if (soundName != null && !soundName.trim().isEmpty()) {
            String clean = soundName.trim();
            int dot = clean.lastIndexOf('.');
            if (dot > 0) {
                clean = clean.substring(0, dot);
            }
            clean = clean.toLowerCase().replaceAll("[^a-z0-9_]", "_");
            int resId = getContext().getResources().getIdentifier(clean, "raw", getContext().getPackageName());
            if (resId != 0) {
                return Uri.parse(
                    ContentResolver.SCHEME_ANDROID_RESOURCE +
                    "://" +
                    getContext().getPackageName() +
                    "/raw/" +
                    clean
                );
            }
        }
        return RingtoneManager.getDefaultUri(
            ringInSilentMode ? RingtoneManager.TYPE_ALARM : RingtoneManager.TYPE_NOTIFICATION
        );
    }

    @PluginMethod
    public void isDndAccessGranted(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasDndAccess(getNotificationManager()));
        call.resolve(ret);
    }

    @PluginMethod
    public void getDndStatus(PluginCall call) {
        NotificationManager nm = getNotificationManager();
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        boolean granted = hasDndAccess(nm);
        int interruptionFilter = NotificationManager.INTERRUPTION_FILTER_UNKNOWN;
        if (nm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            interruptionFilter = nm.getCurrentInterruptionFilter();
        }
        int ringerMode = am != null ? am.getRingerMode() : AudioManager.RINGER_MODE_NORMAL;

        String channelId = call.getString("channelId", null);
        boolean channelExists = false;
        boolean channelBypassDnd = false;
        int channelImportance = -1;
        if (nm != null && channelId != null && !channelId.trim().isEmpty() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = nm.getNotificationChannel(channelId);
            if (ch != null) {
                channelExists = true;
                channelBypassDnd = ch.canBypassDnd();
                channelImportance = ch.getImportance();
            }
        }

        JSObject ret = new JSObject();
        ret.put("granted", granted);
        ret.put("interruptionFilter", interruptionFilter);
        ret.put("ringerMode", ringerMode);
        ret.put("channelExists", channelExists);
        ret.put("channelBypassDnd", channelBypassDnd);
        ret.put("channelImportance", channelImportance);
        call.resolve(ret);
    }

    @PluginMethod
    public void openDndAccessSettings(PluginCall call) {
        try {
            Intent fallback = buildAppNotificationSettingsIntent();
            Intent primary = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
                : fallback;
            launchSettingsIntent(primary, fallback);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Could not open Do Not Disturb settings: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void openChannelSettings(PluginCall call) {
        try {
            String channelId = call.getString("channelId", null);
            Intent fallback = buildAppNotificationSettingsIntent();
            Intent primary;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && channelId != null && !channelId.trim().isEmpty()) {
                primary = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS);
                primary.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
                primary.putExtra(Settings.EXTRA_CHANNEL_ID, channelId);
            } else {
                primary = fallback;
            }
            launchSettingsIntent(primary, fallback);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Could not open notification channel settings: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void ensurePriorityChannel(PluginCall call) {
        String channelId = call.getString("channelId", null);
        String name = call.getString("name", "Priority Alerts");
        String description = call.getString("description", "High-priority heads-up alerts");
        String sound = call.getString("sound", null);
        Boolean ringInSilentObj = call.getBoolean("ringInSilentMode", false);
        boolean ringInSilentMode = Boolean.TRUE.equals(ringInSilentObj);
        Boolean bypassDndObj = call.getBoolean("bypassDnd", true);
        boolean bypassDnd = Boolean.TRUE.equals(bypassDndObj);

        if (channelId == null || channelId.trim().isEmpty()) {
            call.reject("Missing channelId");
            return;
        }

        NotificationManager nm = getNotificationManager();
        if (nm == null) {
            call.reject("NotificationManager unavailable");
            return;
        }

        boolean dndGranted = hasDndAccess(nm);
        boolean channelBypassDnd = false;
        int channelImportance = NotificationManager.IMPORTANCE_HIGH;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel existing = nm.getNotificationChannel(channelId);
            if (existing == null) {
                NotificationChannel channel = new NotificationChannel(
                    channelId,
                    name,
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription(description);
                channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                channel.enableVibration(true);
                channel.setVibrationPattern(new long[] { 0, 280, 140, 280 });
                channel.enableLights(true);
                channel.setLightColor(Color.parseColor("#D4AF37"));
                channel.setShowBadge(true);
                if (bypassDnd && dndGranted) {
                    channel.setBypassDnd(true);
                }

                Uri soundUri = resolveChannelSoundUri(sound, ringInSilentMode);
                if (soundUri != null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .setUsage(
                            ringInSilentMode
                                ? AudioAttributes.USAGE_ALARM
                                : AudioAttributes.USAGE_NOTIFICATION
                        )
                        .build();
                    channel.setSound(soundUri, attrs);
                }
                nm.createNotificationChannel(channel);
                existing = nm.getNotificationChannel(channelId);
            }
            if (existing != null) {
                channelBypassDnd = existing.canBypassDnd();
                channelImportance = existing.getImportance();
            }
        }

        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("channelId", channelId);
        ret.put("bypassDndGranted", dndGranted);
        ret.put("channelBypassDnd", channelBypassDnd);
        ret.put("channelImportance", channelImportance);
        call.resolve(ret);
    }
}
