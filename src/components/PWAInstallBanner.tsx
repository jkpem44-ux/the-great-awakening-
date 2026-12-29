import { useState } from 'react';
import { X } from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PWAInstallButton } from './PWAInstallButton';

const DISMISS_KEY = 'ga_install_banner_dismissed_v2';

export function PWAInstallBanner() {
  const { isInstalled, isIOS, isAndroid } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (isInstalled || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const subtitle = isIOS
    ? 'Add to iPhone Home Screen'
    : isAndroid
      ? FELLOWSHIP_META.androidApkUrl
        ? 'Standalone Android APK · Free'
        : 'Android APK & Safari app'
      : 'Free app · Works offline';

  return (
    <aside
      aria-label={`Download ${FELLOWSHIP_META.appShortName} App`}
      className="fixed bottom-[74px] md:bottom-5 left-3 right-3 sm:left-auto sm:right-5 sm:w-[390px] z-30 bg-[#0C0B08]/95 backdrop-blur-md border border-[#D4AF37]/60 text-[#FAF5E9] shadow-2xl px-3.5 py-2.5 flex items-center gap-3"
    >
      <img
        src="/pwa-192x192.png"
        alt={`${FELLOWSHIP_META.appShortName} app icon`}
        className="w-11 h-11 rounded-xl border border-[#D4AF37]/50 bg-[#070705] shrink-0 object-cover"
      />
      <div className="min-w-0 flex-1">
        <p className="font-display text-sm tracking-[0.04em] text-[#FAF5E9] truncate">
          {FELLOWSHIP_META.appShortName}
        </p>
        <p className="text-[11px] text-[#CFC7B6] leading-snug truncate">{subtitle}</p>
      </div>
      <PWAInstallButton variant="compact" label="Download" />
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Hide download prompt"
        className="p-1 text-[#A99F8D] hover:text-white transition-colors cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </aside>
  );
}
