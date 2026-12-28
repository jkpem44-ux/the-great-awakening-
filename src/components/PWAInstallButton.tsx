import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'menu';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  const buttonClass =
    variant === 'menu'
      ? 'w-full flex items-center justify-center gap-2 min-h-[44px] px-4 text-sm font-medium tracking-[0.04em] border border-[#D4AF37]/50 text-[#F5E7BA] bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 transition-colors cursor-pointer'
      : 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tracking-[0.04em] border border-[#D4AF37]/55 text-[#F5E7BA] bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        {isIOS && !isInstallable ? (
          <Share className="w-3.5 h-3.5 text-[#EED486] shrink-0" />
        ) : (
          <Download className="w-3.5 h-3.5 text-[#EED486] shrink-0" />
        )}
        <span>Install App</span>
      </button>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install app on iPhone or iPad"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-sm bg-[#0C0B08] border border-[#D4AF37]/45 text-[#FAF5E9] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-display text-lg tracking-[0.06em] text-[#EED486]">
                Add to Home Screen
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close instructions"
                className="p-1 text-[#CFC7B6] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-[#DDD5C4]">
              Install The Great Awakening Fellowship right on your iPhone or iPad for quick access
              and offline Bible reading:
            </p>
            <ol className="space-y-2 text-sm text-[#FAF5E9] list-decimal list-inside">
              <li>
                Tap the <strong>Share</strong> icon in Safari.
              </li>
              <li>
                Scroll down and choose <strong>Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong>Add</strong> in the top corner.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2.5 text-sm font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}
