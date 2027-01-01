import { RefreshCw, Sparkles, X } from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import type { AppUpdateInfo } from '../utils/appUpdates';

interface AppUpdateBannerProps {
  updateInfo: AppUpdateInfo;
  onDismiss: () => void;
}

export function AppUpdateBanner({ updateInfo, onDismiss }: AppUpdateBannerProps) {
  if (!updateInfo.hasUpdate) return null;

  const isNativeRequired = updateInfo.mode === 'native-required' || Boolean(updateInfo.nativeRequired);

  const handleApplyUpdate = () => {
    try {
      void navigator.serviceWorker?.getRegistration().then((reg) => {
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      });
    } catch {
      // non-fatal
    }
    window.location.reload();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl border border-[#D4AF37]/60 text-[#FAF5E9] p-4 shadow-[0_10px_28px_rgba(7,7,5,0.22)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      style={{
        background: 'linear-gradient(135deg, #1E170A 0%, #0E0B06 100%)',
      }}
    >
      <div className="flex items-start gap-3 min-w-0">
        <span className="w-10 h-10 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4 text-[#EED486]" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-sm tracking-[0.04em] text-[#FAF5E9]">
            {isNativeRequired ? 'App Package Update Required' : 'Fresh Update Ready'}
            {updateInfo.latestVersion ? ` · v${updateInfo.latestVersion}` : ''}
          </p>
          <p className="mt-0.5 text-xs text-[#D2C9B8] leading-relaxed">
            {isNativeRequired ? (
              <>
                This release includes new native components for{' '}
                <strong>{FELLOWSHIP_META.appShortName}</strong>. Install the new signed APK directly{' '}
                <strong>over your existing app</strong> using the same keystore—do not uninstall first, so
                your offline Bible, notes, and highlights stay preserved.
              </>
            ) : (
              <>
                New updates for <strong>{FELLOWSHIP_META.appShortName}</strong> are staged and verified
                right here inside the app.
              </>
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {!isNativeRequired && (
          <button
            type="button"
            onClick={handleApplyUpdate}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] text-xs font-semibold tracking-[0.03em] transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Apply Now</span>
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss update notice"
          className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-white/20 text-[#CFC7B6] hover:text-white cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
