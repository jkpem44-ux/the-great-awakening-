import { useEffect } from 'react';
import { Bell, RefreshCw, ShieldCheck, UserRound, X } from 'lucide-react';
import { NotificationSettingsCard } from './NotificationSettingsCard';
import { CURRENT_APP_VERSION, isApkUpdateSupported } from '../utils/appUpdates';

interface AppSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onCheckUpdates: () => void;
  updateStatus: 'idle' | 'checking' | 'latest' | 'available' | 'error';
  latestVersion: string | null;
  onOpenAccount: () => void;
  isSignedIn: boolean;
  isAdmin: boolean;
}

export function AppSettingsModal({
  open,
  onClose,
  onCheckUpdates,
  updateStatus,
  latestVersion,
  onOpenAccount,
  isSignedIn,
  isAdmin,
}: AppSettingsModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const nativeApk = isApkUpdateSupported();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="App Settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#050504]/80 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
    >
      <div className="w-full sm:max-w-lg max-h-[90dvh] rounded-t-3xl sm:rounded-2xl overflow-hidden flex flex-col bg-[#FAF8F3] border border-[#D4AF37]/45 shadow-2xl">
        {/* Header */}
        <div className="bg-[#0B0A08] text-[#FAF5E9] px-5 sm:px-6 pt-3 pb-4 border-b border-[#D4AF37]/25 shrink-0">
          <div aria-hidden="true" className="sm:hidden w-10 h-1 rounded-full bg-white/25 mx-auto mb-2.5" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/45 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4 text-[#EED486]" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] tracking-[0.14em] text-[#D4AF37] uppercase">GA Fellowship</p>
                <h2 className="font-display text-lg tracking-[0.04em] truncate">App Settings</h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37] hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <NotificationSettingsCard />

          {/* Account & App Updates */}
          <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAccount();
              }}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] hover:border-[#9A7418] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5 text-sm font-medium text-[#1C1917]">
                {isAdmin ? (
                  <ShieldCheck className="w-4 h-4 text-[#9A7418]" />
                ) : (
                  <UserRound className="w-4 h-4 text-[#9A7418]" />
                )}
                <span>{isAdmin ? 'Admin Desk' : isSignedIn ? 'Fellowship Account' : 'Sign In / Create Account'}</span>
              </span>
              <span className="text-xs text-[#7F5E10] font-medium">Open</span>
            </button>

            <button
              type="button"
              onClick={onCheckUpdates}
              disabled={updateStatus === 'checking'}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] hover:border-[#9A7418] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer disabled:opacity-60"
            >
              <span className="inline-flex items-center gap-2.5 text-sm font-medium text-[#1C1917]">
                <RefreshCw
                  className={`w-4 h-4 text-[#9A7418] ${updateStatus === 'checking' ? 'animate-spin' : ''}`}
                />
                <span>App Updates</span>
              </span>
              <span className="text-xs text-[#6B6257] tabular-nums">
                {updateStatus === 'checking'
                  ? 'Checking...'
                  : updateStatus === 'latest'
                    ? nativeApk
                      ? `v${CURRENT_APP_VERSION} · Up to date`
                      : 'Up to date'
                    : updateStatus === 'available' && latestVersion
                      ? `v${latestVersion} Ready`
                      : updateStatus === 'error'
                        ? 'Try again'
                        : nativeApk
                          ? `v${CURRENT_APP_VERSION} · Check`
                          : 'Check'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
