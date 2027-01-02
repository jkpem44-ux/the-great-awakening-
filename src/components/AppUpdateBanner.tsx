import { useState } from 'react';
import { Download, Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import {
  forceApplyWebUpdate,
  installNativeApkUpdate,
  type ApkInstallProgress,
  type AppUpdateInfo,
} from '../utils/appUpdates';

interface AppUpdateBannerProps {
  updateInfo: AppUpdateInfo;
  onDismiss: () => void;
}

export function AppUpdateBanner({ updateInfo, onDismiss }: AppUpdateBannerProps) {
  const [applying, setApplying] = useState(false);
  const [progress, setProgress] = useState<ApkInstallProgress | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!updateInfo.hasUpdate) return null;

  const isApkUpdate =
    Boolean(updateInfo.downloadUrl) &&
    (updateInfo.mode === 'native-apk' ||
      updateInfo.mode === 'native-required' ||
      Boolean(updateInfo.nativeRequired));

  const handleApplyWebUpdate = async () => {
    if (applying) return;
    setApplying(true);
    await forceApplyWebUpdate();
  };

  const handleInstallApkUpdate = async () => {
    if (applying) return;
    setApplying(true);
    setStatusMsg(null);
    setProgress({ phase: 'connecting', percent: 0, version: updateInfo.latestVersion ?? '' });

    const res = await installNativeApkUpdate(
      updateInfo.downloadUrl,
      updateInfo.latestVersion,
      (ev) => setProgress(ev)
    );

    setApplying(false);
    setStatusMsg(res.message);

    if (res.fallbackToBrowser && updateInfo.downloadUrl) {
      const a = document.createElement('a');
      a.href = updateInfo.downloadUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.download = 'GA-Fellowship.apk';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  };

  const buttonLabel = applying
    ? isApkUpdate
      ? progress?.phase === 'installing'
        ? 'Opening Installer...'
        : progress && progress.percent > 0
          ? `Downloading ${progress.percent}%`
          : 'Starting...'
      : 'Updating...'
    : isApkUpdate
      ? 'Install Update'
      : 'Apply Now';

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl border border-[#D4AF37]/60 text-[#FAF5E9] p-4 shadow-[0_10px_28px_rgba(7,7,5,0.22)] space-y-3"
      style={{
        background: 'linear-gradient(135deg, #1E170A 0%, #0E0B06 100%)',
      }}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-10 h-10 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[#EED486]" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-sm tracking-[0.04em] text-[#FAF5E9]">
              {isApkUpdate ? 'New App Update Available' : 'Fresh Update Ready'}
              {updateInfo.latestVersion ? ` · v${updateInfo.latestVersion}` : ''}
            </p>
            <p className="mt-0.5 text-xs text-[#D2C9B8] leading-relaxed">
              {isApkUpdate ? (
                <>
                  Install the signed update for <strong>{FELLOWSHIP_META.appShortName}</strong>{' '}
                  directly <strong>over your existing app</strong>—do not uninstall first, so your
                  downloaded Bibles, notes, and highlights stay intact.
                </>
              ) : (
                <>
                  New updates for <strong>{FELLOWSHIP_META.appShortName}</strong> are ready to load
                  right inside the app.
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isApkUpdate ? (
            <button
              type="button"
              disabled={applying}
              onClick={() => void handleInstallApkUpdate()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] text-xs font-semibold tracking-[0.03em] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-75 tabular-nums"
            >
              {applying ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{buttonLabel}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={applying}
              onClick={() => void handleApplyWebUpdate()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] text-xs font-semibold tracking-[0.03em] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-65"
            >
              {applying ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>{buttonLabel}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss update notice"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-white/20 text-[#CFC7B6] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {isApkUpdate && applying && progress && (
        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-[#D4AF37] transition-all duration-200"
              style={{ width: `${Math.max(4, Math.min(100, progress.percent || 0))}%` }}
            />
          </div>
          <p className="text-[11px] text-[#EED486] tabular-nums">
            {progress.phase === 'installing'
              ? 'Launching Android installer—tap Update when prompted...'
              : progress.phase === 'connecting'
                ? 'Connecting to update server...'
                : `Downloading update inside app (${progress.percent}%)...`}
          </p>
        </div>
      )}

      {statusMsg && (
        <p className="text-[11px] text-[#EED486] leading-relaxed border-t border-white/10 pt-2">
          {statusMsg}
        </p>
      )}
    </div>
  );
}
