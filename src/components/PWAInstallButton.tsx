import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MoreVertical,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'menu' | 'hero' | 'card';
  label?: string;
}

const APP_SHORT_NAME = FELLOWSHIP_META.appShortName;
const APP_ICON_URL = '/pwa-192x192.png';

export function PWAInstallButton({ variant = 'compact', label }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInAppBrowser, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Only hide the install trigger when the app is already running installed on the home screen
  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        return;
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopySiteLink = async () => {
    try {
      await navigator.clipboard.writeText(FELLOWSHIP_META.websiteUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const buttonText =
    label ??
    (variant === 'hero'
      ? `Download ${APP_SHORT_NAME} App`
      : variant === 'card'
        ? 'Download App'
        : 'Download App');

  let buttonClass =
    'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tracking-[0.04em] border border-[#D4AF37]/55 text-[#F5E7BA] bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  if (variant === 'menu') {
    buttonClass =
      'w-full flex items-center justify-center gap-2 min-h-[44px] px-4 text-sm font-medium tracking-[0.04em] border border-[#D4AF37]/60 text-[#0A0907] bg-[#D4AF37] hover:bg-[#EED486] transition-colors cursor-pointer';
  } else if (variant === 'hero') {
    buttonClass =
      'inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-3 text-sm font-semibold tracking-[0.04em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors whitespace-nowrap shrink-0 cursor-pointer';
  } else if (variant === 'card') {
    buttonClass =
      'inline-flex w-full items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium tracking-[0.03em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors whitespace-nowrap cursor-pointer';
  }

  return (
    <>
      <button type="button" onClick={() => void handleClick()} className={buttonClass}>
        <Download
          className={`w-4 h-4 shrink-0 ${
            variant === 'compact' ? 'text-[#EED486] w-3.5 h-3.5' : 'text-[#0A0907]'
          }`}
        />
        <span>{buttonText}</span>
      </button>

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Download ${FELLOWSHIP_META.fullTitle} app`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowGuide(false);
            }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
          >
          <div className="w-full max-w-md bg-[#0C0B08] border border-[#D4AF37]/50 text-[#FAF5E9] p-6 space-y-5 shadow-2xl">
            {/* Branded App Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <img
                  src={APP_ICON_URL}
                  alt={`${FELLOWSHIP_META.fullTitle} app icon`}
                  className="w-14 h-14 rounded-xl border border-[#D4AF37]/50 bg-[#070705] shrink-0 object-cover"
                />
                <div className="min-w-0">
                  <p className="text-[11px] tracking-[0.14em] uppercase text-[#D4AF37]">
                    Free Web App · No Play Store Needed
                  </p>
                  <h3 className="mt-0.5 font-display text-lg tracking-[0.04em] text-[#FAF5E9] leading-snug">
                    {FELLOWSHIP_META.fullTitle}
                  </h3>
                  <p className="text-xs text-[#BFB5A3]">
                    Home screen name: <strong className="text-[#EED486]">{APP_SHORT_NAME}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1 text-[#CFC7B6] hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Key benefits line */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#CFC7B6] py-2.5 border-y border-white/10">
              <span>Fast &amp; lightweight</span>
              <span aria-hidden="true" className="text-[#D4AF37]/60">·</span>
              <span>Works offline</span>
              <span aria-hidden="true" className="text-[#D4AF37]/60">·</span>
              <span>Updates automatically</span>
            </div>

            {/* Tailored Instructions */}
            {isInAppBrowser ? (
              <div className="space-y-3 text-sm text-[#E6DFD2] leading-relaxed">
                <p className="flex items-center gap-2 font-medium text-[#EED486]">
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  Open in your phone browser first
                </p>
                <ol className="space-y-2 list-decimal list-inside text-[13.5px]">
                  <li>
                    Tap the menu icon (<MoreVertical className="inline w-3.5 h-3.5 -mt-0.5" />) in
                    the top corner of this screen.
                  </li>
                  <li>
                    Choose <strong>Open in Chrome</strong> or <strong>Open in Safari</strong>.
                  </li>
                  <li>
                    Tap <strong>Install App</strong> again to add{' '}
                    <strong>{APP_SHORT_NAME}</strong> directly to your phone.
                  </li>
                </ol>
                <button
                  type="button"
                  onClick={() => void handleCopySiteLink()}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-medium tracking-[0.04em] border border-[#D4AF37]/50 text-[#EED486] hover:bg-[#D4AF37]/15 transition-colors cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Link Copied — Paste in Chrome / Safari</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Website Link</span>
                    </>
                  )}
                </button>
              </div>
            ) : isIOS ? (
              <div className="space-y-3 text-sm text-[#E6DFD2] leading-relaxed">
                <p className="flex items-center gap-2 font-medium text-[#EED486]">
                  <Share className="w-4 h-4 shrink-0" />
                  Install on iPhone or iPad (Safari)
                </p>
                <ol className="space-y-2 list-decimal list-inside text-[13.5px]">
                  <li>
                    Tap the <strong>Share</strong> icon in Safari’s bottom bar.
                  </li>
                  <li>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </li>
                  <li>
                    Tap <strong>Add</strong> in the top corner — <strong>{APP_SHORT_NAME}</strong>{' '}
                    appears on your phone like a regular app.
                  </li>
                </ol>
              </div>
            ) : isAndroid ? (
              <div className="space-y-3 text-sm text-[#E6DFD2] leading-relaxed">
                <p className="flex items-center gap-2 font-medium text-[#EED486]">
                  <Smartphone className="w-4 h-4 shrink-0" />
                  Install on Android (Chrome / Edge)
                </p>
                <ol className="space-y-2 list-decimal list-inside text-[13.5px]">
                  <li>
                    Tap the browser menu (<MoreVertical className="inline w-3.5 h-3.5 -mt-0.5" />)
                    at the top right.
                  </li>
                  <li>
                    Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </li>
                  <li>
                    Confirm <strong>Install</strong> — <strong>{APP_SHORT_NAME}</strong> saves to
                    your home screen with our official icon.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-[#E6DFD2] leading-relaxed">
                <p className="flex items-center gap-2 font-medium text-[#EED486]">
                  <Download className="w-4 h-4 shrink-0" />
                  Install on Computer or Phone
                </p>
                <ol className="space-y-2 list-decimal list-inside text-[13.5px]">
                  <li>
                    Look for the <strong>Install</strong> icon inside your browser’s address bar (or
                    open the browser menu).
                  </li>
                  <li>
                    Select <strong>Install {FELLOWSHIP_META.fullTitle}</strong>.
                  </li>
                  <li>
                    Launch it anytime in one tap — full-screen, fast, and offline-ready.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 text-sm font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>,
          document.body
        )}
    </>
  );
}
