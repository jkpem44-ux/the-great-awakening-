package org.greatawakeningfellowship.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final int MAX_REDIRECTS = 8;
    private static final long MIN_VALID_APK_BYTES = 1_000_000L;
    private static final String UPDATE_FILE_NAME = "GA-Fellowship-update.apk";
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloadInFlight = new AtomicBoolean(false);

    private boolean canInstallPackages() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                return getContext().getPackageManager().canRequestPackageInstalls();
            } catch (Exception ignored) {
                return false;
            }
        }
        return true;
    }

    private void openUnknownSourcesSettings() {
        Context ctx = getActivity() != null ? getActivity() : getContext();
        Intent intent;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
            intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        } else {
            intent = new Intent(Settings.ACTION_SECURITY_SETTINGS);
        }
        if (!(ctx instanceof Activity)) {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        }
        try {
            ctx.startActivity(intent);
        } catch (Exception ignored) {
            Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            fallback.setData(Uri.parse("package:" + getContext().getPackageName()));
            if (!(ctx instanceof Activity)) {
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            }
            ctx.startActivity(fallback);
        }
    }

    private HttpURLConnection openFollowingRedirects(String initialUrl, int connectTimeoutMs, int readTimeoutMs) throws Exception {
        String currentUrl = initialUrl;
        for (int i = 0; i < MAX_REDIRECTS; i++) {
            if (!currentUrl.toLowerCase().startsWith("https://")) {
                throw new SecurityException("Only HTTPS update URLs are allowed.");
            }
            URL url = new URL(currentUrl);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(connectTimeoutMs);
            conn.setReadTimeout(readTimeoutMs);
            conn.setUseCaches(false);
            conn.setRequestProperty("Cache-Control", "no-cache");
            conn.setRequestProperty("User-Agent", "GAFellowship-Android-Updater/1.0");
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM ||
                code == HttpURLConnection.HTTP_MOVED_TEMP ||
                code == HttpURLConnection.HTTP_SEE_OTHER ||
                code == 307 ||
                code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.trim().isEmpty()) {
                    throw new Exception("Redirect missing Location header (HTTP " + code + ").");
                }
                currentUrl = new URL(url, location.trim()).toString();
                continue;
            }
            return conn;
        }
        throw new Exception("Too many redirects while checking for update.");
    }

    private boolean launchApkInstaller(File apkFile) throws Exception {
        Context ctx = getActivity() != null ? getActivity() : getContext();
        String authority = getContext().getPackageName() + ".updater.fileprovider";
        Uri contentUri = FileProvider.getUriForFile(ctx, authority, apkFile);
        Intent installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        installIntent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);
        ctx.startActivity(installIntent);
        return true;
    }

    @PluginMethod
    public void getInstalledAppInfo(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageManager pm = ctx.getPackageManager();
            PackageInfo info = pm.getPackageInfo(ctx.getPackageName(), 0);
            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            JSObject ret = new JSObject();
            ret.put("packageName", ctx.getPackageName());
            ret.put("versionName", info.versionName != null ? info.versionName : "1.0");
            ret.put("versionCode", versionCode);
            ret.put("canInstallPackages", canInstallPackages());
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Could not read installed app info: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void openInstallUnknownAppsSettings(PluginCall call) {
        try {
            openUnknownSourcesSettings();
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Could not open install permission settings: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void fetchJson(PluginCall call) {
        String rawUrl = call.getString("url", null);
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            call.reject("Missing url parameter.");
            return;
        }
        final String targetUrl = rawUrl.trim();
        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                conn = openFollowingRedirects(targetUrl, 7000, 8000);
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    call.reject("HTTP " + code + " from update server.");
                    return;
                }
                InputStream in = new BufferedInputStream(conn.getInputStream());
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[4096];
                int n;
                int total = 0;
                while ((n = in.read(buf)) != -1) {
                    total += n;
                    if (total > 512 * 1024) {
                        throw new Exception("Update manifest too large.");
                    }
                    out.write(buf, 0, n);
                }
                in.close();
                String body = out.toString(StandardCharsets.UTF_8.name());
                JSObject ret = new JSObject();
                ret.put("status", code);
                ret.put("body", body);
                call.resolve(ret);
            } catch (Exception ex) {
                call.reject("Update manifest fetch failed: " + ex.getMessage(), ex);
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        String rawUrl = call.getString("url", null);
        String version = call.getString("version", "");
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            call.reject("Missing APK download url.");
            return;
        }
        if (!canInstallPackages()) {
            openUnknownSourcesSettings();
            JSObject ret = new JSObject();
            ret.put("started", false);
            ret.put("needsPermission", true);
            ret.put("message", "Enable \"Allow from this source\" for GA Fellowship, then tap Install Update again.");
            call.resolve(ret);
            return;
        }
        if (!downloadInFlight.compareAndSet(false, true)) {
            JSObject ret = new JSObject();
            ret.put("started", false);
            ret.put("alreadyDownloading", true);
            ret.put("message", "An update download is already in progress.");
            call.resolve(ret);
            return;
        }

        final String targetUrl = rawUrl.trim();
        executor.execute(() -> {
            HttpURLConnection conn = null;
            File partFile = null;
            try {
                File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) {
                    dir = getContext().getFilesDir();
                }
                if (!dir.exists() && !dir.mkdirs()) {
                    throw new Exception("Could not prepare update folder.");
                }
                partFile = new File(dir, UPDATE_FILE_NAME + ".part");
                File finalFile = new File(dir, UPDATE_FILE_NAME);
                if (partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }

                JSObject startEvent = new JSObject();
                startEvent.put("phase", "connecting");
                startEvent.put("percent", 0);
                startEvent.put("version", version);
                notifyListeners("downloadProgress", startEvent);

                conn = openFollowingRedirects(targetUrl, 12000, 30000);
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    throw new Exception("Server returned HTTP " + code + " while downloading update.");
                }

                long totalBytes = Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                    ? conn.getContentLengthLong()
                    : conn.getContentLength();

                InputStream in = new BufferedInputStream(conn.getInputStream());
                FileOutputStream fos = new FileOutputStream(partFile);
                byte[] buffer = new byte[16 * 1024];
                long downloaded = 0;
                int lastPercent = -1;
                long lastEmitMs = 0L;
                int read;
                while ((read = in.read(buffer)) != -1) {
                    fos.write(buffer, 0, read);
                    downloaded += read;
                    int percent = totalBytes > 0
                        ? (int) Math.min(99L, Math.round((downloaded * 100.0) / totalBytes))
                        : -1;
                    long nowMs = System.currentTimeMillis();
                    if (percent != lastPercent || nowMs - lastEmitMs > 450L) {
                        lastPercent = percent;
                        lastEmitMs = nowMs;
                        JSObject prog = new JSObject();
                        prog.put("phase", "downloading");
                        prog.put("percent", Math.max(0, percent));
                        prog.put("downloadedBytes", downloaded);
                        prog.put("totalBytes", Math.max(0L, totalBytes));
                        prog.put("version", version);
                        notifyListeners("downloadProgress", prog);
                    }
                }
                fos.flush();
                fos.close();
                in.close();

                if (downloaded < MIN_VALID_APK_BYTES) {
                    throw new Exception("Downloaded update file was incomplete (" + downloaded + " bytes).");
                }

                if (finalFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    finalFile.delete();
                }
                if (!partFile.renameTo(finalFile)) {
                    throw new Exception("Could not finalize downloaded update file.");
                }

                JSObject doneEvent = new JSObject();
                doneEvent.put("phase", "installing");
                doneEvent.put("percent", 100);
                doneEvent.put("downloadedBytes", downloaded);
                doneEvent.put("totalBytes", downloaded);
                doneEvent.put("version", version);
                notifyListeners("downloadProgress", doneEvent);

                launchApkInstaller(finalFile);

                JSObject ret = new JSObject();
                ret.put("started", true);
                ret.put("installedPromptShown", true);
                ret.put("bytes", downloaded);
                call.resolve(ret);
            } catch (Exception ex) {
                if (partFile != null && partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                JSObject errEvent = new JSObject();
                errEvent.put("phase", "error");
                errEvent.put("percent", 0);
                errEvent.put("message", ex.getMessage());
                notifyListeners("downloadProgress", errEvent);
                call.reject("In-app update failed: " + ex.getMessage(), ex);
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
                downloadInFlight.set(false);
            }
        });
    }
}
