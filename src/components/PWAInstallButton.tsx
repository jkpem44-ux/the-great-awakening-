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
import { copyTextWithFallback, setIosWebAppFallback } from '../utils/deviceAndClipboard';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'menu' | 'hero' | 'card';
  label?: string;
}

const APP_SHORT_NAME = FELLOWSHIP_META.appShortName;
const APP_ICON_URL = '/pwa-192x192.png';
const APK_URL = FELLOWSHIP_META.androidApkUrl;
let handledGetAppQuery = false;

export function PWAInstallButton({ variant = 'compact', label }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInAppBrowser, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Auto-open the direct install/download prompt once when someone arrives via a shared ?getapp=1 link.
  useEffect(() => {
    if (isInstalled || handledGetAppQuery || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('getapp') === '1' || params.get('download') === '1') {
      handledGetAppQuery = true;
      setShowGuide(true);
      params.delete('getapp');
      params.delete('download');
      const nextSearch = params.toString();
      const cleaned = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState(null, '', cleaned);
    }
  }, [isInstalled]);

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      setShowGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [showGuide]);

  // Hide inside the installed standalone Android APK or home-screen app
  if (isInstalled) {
    return null;
  }

  const buttonText =
    label ?? (variant === 'hero' ? `Download ${APP_SHORT_NAME}` : 'Download App');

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

  const iconClass = `w-4 h-4 shrink-0 ${
    variant === 'compact' ? 'text-[#EED486] w-3.5 h-3.5' : 'text-[#0A0907]'
  }`;

  const handleCopySiteLink = async () => {
    const ok = await copyTextWithFallback(`${FELLOWSHIP_META.websiteUrl}?getapp=1`);
    if (!ok) return;
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2200);
  };

  // Android visitors in a normal browser get a direct one-tap APK download — no menus or web-app option!
  if (isAndroid && !isInAppBrowser && APK_URL && !showGuide) {
    return (
      <a href={APK_URL} download={FELLOWSHIP_META.androidApkFilename} className={buttonClass}>
        <Download className={iconClass} />
        <span>{buttonText}</span>
      </a>
    );
  }

  // On laptop / desktop or iOS / in-app browser, open the dedicated Download modal (which prioritizes the real .apk!)
  const handleClick = () => {
    setShowGuide(true);
  };

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        <Download className={iconClass} />
        <span>{buttonText}</span>
      </button>

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Download ${APP_SHORT_NAME}`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowGuide(false);
            }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
          >
            <div className="w-full max-w-sm bg-[#0C0B08] border border-[#D4AF37]/50 text-[#FAF5E9] p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto">
              {/* Branded App Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={APP_ICON_URL}
                    alt={`${APP_SHORT_NAME} app icon`}
                    className="w-12 h-12 rounded-xl border border-[#D4AF37]/50 bg-[#070705] shrink-0 object-cover"
                  />
                  <div className="min-w-0">
                    <h3 className="font-display text-lg tracking-[0.04em] text-[#FAF5E9] leading-snug">
                      {APP_SHORT_NAME}
                    </h3>
                    <p className="text-xs text-[#BFB5A3] truncate">Official App · Free</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close download dialog"
                  className="p-1 text-[#CFC7B6] hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Android direct browser arrived via ?getapp=1 */}
              {isAndroid && !isInAppBrowser && APK_URL && (
                <div className="space-y-3 text-sm text-[#E6DFD2] leading-relaxed">
                  <p className="text-xs text-[#D5CCB8]">
                    Tap below to download the official Android installer file ({FELLOWSHIP_META.androidApkFilename}), then tap Open → Install.
                  </p>
                  <a
                    href={APK_URL}
                    download={FELLOWSHIP_META.androidApkFilename}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold tracking-[0.03em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Download {FELLOWSHIP_META.androidApkFilename}</span>
                  </a>
                </div>
              )}

              {/* Android inside WhatsApp / Facebook / Instagram in-app browser */}
              {isAndroid && isInAppBrowser && (
                <div className="space-y-3.5 text-sm text-[#E6DFD2] leading-relaxed">
                  {APK_URL && (
                    <a
                      href={APK_URL}
                      download={FELLOWSHIP_META.androidApkFilename}
                      className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold tracking-[0.03em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>Download {FELLOWSHIP_META.androidApkFilename}</span>
                    </a>
                  )}
                  <div className="p-3 bg-[#1A150A] border border-[#D4AF37]/40 space-y-2 text-xs text-[#E6DFD2]">
                    <p className="flex items-center gap-1.5 font-medium text-[#EED486]">
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      Download blocked inside this app?
                    </p>
                    <p className="leading-relaxed">
                      Tap (<MoreVertical className="inline w-3.5 h-3.5 -mt-0.5" />) →{' '}
                      <strong>Open in Chrome</strong>, then tap <strong>Download</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCopySiteLink()}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium border border-[#D4AF37]/50 text-[#EED486] hover:bg-[#D4AF37]/15 transition-colors cursor-pointer"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Link Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* iPhone / iPad — Straight to Safari Add to Home Screen */}
              {isIOS && (
                <div className="space-y-3 text-sm text-[#E6DFD2] leading-relaxed">
                  {isInAppBrowser && (
                    <div className="p-3 bg-[#1A150A] border border-[#D4AF37]/40 space-y-2 text-xs">
                      <p className="leading-relaxed">
                        First tap (<MoreVertical className="inline w-3.5 h-3.5 -mt-0.5" />) →{' '}
                        <strong>Open in Safari</strong> to add the app to your Home Screen.
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleCopySiteLink()}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium border border-[#D4AF37]/50 text-[#EED486] hover:bg-[#D4AF37]/15 transition-colors cursor-pointer"
                      >
                        {copiedLink ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Link Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Link</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                  <ol className="space-y-2 list-decimal list-inside text-[13.5px]">
                    <li>
                      Open this site in <strong>Safari</strong>.
                    </li>
                    <li>
                      Tap the <strong>Share</strong> icon (
                      <Share className="inline w-3.5 h-3.5 -mt-0.5 text-[#EED486]" />).
                    </li>
                    <li>
                      Tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.
                    </li>
                  </ol>
                  <div className="pt-2 border-t border-white/10 space-y-2">
                    <p className="text-[11px] text-[#BFB5A3]">
                      Or open the streamlined iPhone Web App view directly in your browser:
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setShowGuide(false);
                        setIosWebAppFallback(true);
                      }}
                      className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold tracking-[0.03em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer"
                    >
                      <Smartphone className="w-4 h-4 shrink-0" />
                      <span>Open iPhone Web App</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Laptop / Desktop — Clean Installable App + optional Android APK transfer */}
              {!isIOS && !isAndroid && (
                <div className="space-y-3 text-sm text-[#E6DFD2] leading-relaxed">
                  {isInstallable ? (
                    <>
                      <p className="text-xs text-[#D5CCB8]">
                        Install <strong>{APP_SHORT_NAME}</strong> right onto this computer as a standalone desktop app, or download the Android file below.
                      </p>
                      <button
                        type="button"
                        onClick={() => void install()}
                        className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold tracking-[0.03em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer"
                      >
                        <Smartphone className="w-4 h-4 shrink-0" />
                        <span>Install App on This Computer</span>
                      </button>
                    </>
                  ) : (
                    <div className="p-3 bg-[#1A150A] border border-[#D4AF37]/40 space-y-1.5 text-xs text-[#E6DFD2]">
                      <p className="font-medium text-[#EED486]">Install on This Computer</p>
                      <p className="leading-relaxed text-[#D5CCB8]">
                        In Chrome or Edge, click the <strong>Install</strong> icon in the address bar (or menu → <strong>Cast, save, and share → Install page as app</strong>). On Mac Safari, choose <strong>File → Add to Dock</strong>.
                      </p>
                    </div>
                  )}
                  {APK_URL && (
                    <a
                      href={APK_URL}
                      download={FELLOWSHIP_META.androidApkFilename}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-medium border border-[#D4AF37]/45 text-[#EED486] hover:bg-[#D4AF37]/10 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>Download Android APK ({FELLOWSHIP_META.androidApkFilename})</span>
                    </a>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2.5 text-xs font-medium tracking-[0.04em] border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37]/60 hover:text-white transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
