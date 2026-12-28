import { useState } from 'react';
import { X } from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PWAInstallButton } from './PWAInstallButton';

const DISMISS_KEY = 'ga_install_banner_dismissed_v1';

export function PWAInstallBanner() {
  const { isInstalled } = usePWAInstall();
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

  return (
    <aside
      aria-label={`Download ${FELLOWSHIP_META.appShortName} App`}
      className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 sm:w-[390px] z-40 bg-[#0C0B08]/98 backdrop-blur-md border border-[#D4AF37]/60 text-[#FAF5E9] shadow-2xl px-3.5 py-3 flex items-center gap-3"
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
        <p className="text-[11px] text-[#CFC7B6] leading-snug truncate">
          Free web app · Works offline
        </p>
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
