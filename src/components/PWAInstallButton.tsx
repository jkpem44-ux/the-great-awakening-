import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Monitor,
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

type GuideTab = 'android' | 'ios' | 'desktop';

const APP_SHORT_NAME = FELLOWSHIP_META.appShortName;
const APP_ICON_URL = '/pwa-192x192.png';
const APK_URL = FELLOWSHIP_META.androidApkUrl;

export function PWAInstallButton({ variant = 'compact', label }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInAppBrowser, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [guideTab, setGuideTab] = useState<GuideTab>('android');
  const [copiedLink, setCopiedLink] = useState(false);

  // Sync default guide tab to visitor's device when opening the modal
  useEffect(() => {
    if (!showGuide) return;
    setGuideTab(isIOS ? 'ios' : 'android');
  }, [showGuide, isIOS]);

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  // Hide inside the installed standalone Android APK or home-screen web app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    // Open the tabbed Download dialog so Android gets the real .apk option
    // AND iPhone members always see the Safari Add to Home Screen guide.
    if (isIOS || isInAppBrowser || Boolean(APK_URL)) {
      setShowGuide(true);
      return;
    }
    if (isInstallable && !isAndroid) {
      await install();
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
      ? APK_URL && !isIOS
        ? `Download ${APP_SHORT_NAME} APK`
        : `Download ${APP_SHORT_NAME} App`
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
            <div className="w-full max-w-md bg-[#0C0B08] border border-[#D4AF37]/50 text-[#FAF5E9] p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto">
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
                      Official App · Free
                    </p>
                    <h3 className="mt-0.5 font-display text-lg tracking-[0.04em] text-[#FAF5E9] leading-snug">
                      {APP_SHORT_NAME}
                    </h3>
                    <p className="text-xs text-[#BFB5A3] truncate">{FELLOWSHIP_META.fullTitle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close download options"
                  className="p-1 text-[#CFC7B6] hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* In-app browser notice (WhatsApp / Facebook / Instagram / TikTok) */}
              {isInAppBrowser && (
                <div className="p-3 bg-[#1A150A] border border-[#D4AF37]/45 space-y-2 text-xs text-[#E6DFD2]">
                  <p className="flex items-center gap-1.5 font-medium text-[#EED486]">
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    Opened inside an app browser?
                  </p>
                  <p className="leading-relaxed">
                    Tap (<MoreVertical className="inline w-3.5 h-3.5 -mt-0.5" />) →{' '}
                    <strong>Open in Chrome</strong> (Android) or <strong>Open in Safari</strong>{' '}
                    (iPhone) to download cleanly.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopySiteLink()}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium border border-[#D4AF37]/50 text-[#EED486] hover:bg-[#D4AF37]/15 transition-colors cursor-pointer"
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
              )}

              {/* Device Selector Tabs — Android APK always alongside iPhone Safari */}
              <div
                role="tablist"
                aria-label="Choose your device"
                className="grid grid-cols-3 gap-1.5 p-1 bg-[#16130D] border border-white/10"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={guideTab === 'android'}
                  onClick={() => setGuideTab('android')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    guideTab === 'android'
                      ? 'bg-[#D4AF37] text-[#0A0907]'
                      : 'text-[#CFC7B6] hover:text-white'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>Android</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={guideTab === 'ios'}
                  onClick={() => setGuideTab('ios')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    guideTab === 'ios'
                      ? 'bg-[#D4AF37] text-[#0A0907]'
                      : 'text-[#CFC7B6] hover:text-white'
                  }`}
                >
                  <Share className="w-3.5 h-3.5 shrink-0" />
                  <span>iPhone</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={guideTab === 'desktop'}
                  onClick={() => setGuideTab('desktop')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    guideTab === 'desktop'
                      ? 'bg-[#D4AF37] text-[#0A0907]'
                      : 'text-[#CFC7B6] hover:text-white'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5 shrink-0" />
                  <span>Computer</span>
                </button>
              </div>

              {/* Tab 1: Standalone Android APK */}
              {guideTab === 'android' && (
                <div className="space-y-3.5 text-sm text-[#E6DFD2] leading-relaxed">
                  {APK_URL ? (
                    <>
                      <a
                        href={APK_URL}
                        download={FELLOWSHIP_META.androidApkFilename}
                        className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold tracking-[0.03em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>Download {FELLOWSHIP_META.androidApkFilename}</span>
                      </a>
                      <ol className="space-y-1.5 list-decimal list-inside text-[13px] text-[#D8D0C0]">
                        <li>
                          Tap <strong>Download {FELLOWSHIP_META.androidApkFilename}</strong> above.
                        </li>
                        <li>
                          Once finished, open the file and tap <strong>Install</strong> (allow
                          &ldquo;Install unknown apps&rdquo; if Android asks).
                        </li>
                        <li>
                          Open <strong>{APP_SHORT_NAME}</strong> from your app drawer — standalone
                          &amp; offline-ready.
                        </li>
                      </ol>
                    </>
                  ) : (
                    <div className="p-3.5 bg-[#16130D] border border-[#D4AF37]/35 space-y-2 text-[13px]">
                      <p className="font-medium text-[#EED486]">
                        Standalone Android APK Ready to Build
                      </p>
                      <p className="text-[#CFC7B6] leading-relaxed">
                        The Capacitor Android builder is configured for this project. Push to GitHub
                        to generate <strong>{FELLOWSHIP_META.androidApkFilename}</strong>{' '}
                        automatically, then set <strong>VITE_ANDROID_APK_URL</strong> to activate
                        direct APK download here.
                      </p>
                    </div>
                  )}

                  {/* Instant fallback option for Android users */}
                  <div className="pt-3 border-t border-white/10 space-y-2">
                    <p className="text-xs text-[#BFB5A3]">
                      Or add the instant lightweight web version now:
                    </p>
                    {isInstallable ? (
                      <button
                        type="button"
                        onClick={() => {
                          void install().then((accepted) => {
                            if (accepted) setShowGuide(false);
                          });
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-medium border border-[#D4AF37]/50 text-[#EED486] hover:bg-[#D4AF37]/15 transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Install Instant Web App</span>
                      </button>
                    ) : (
                      <p className="text-xs text-[#CFC7B6]">
                        In Chrome, tap (<MoreVertical className="inline w-3.5 h-3.5 -mt-0.5" />) →{' '}
                        <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 2: iPhone & iPad (Safari Home Screen — 100% free!) */}
              {guideTab === 'ios' && (
                <div className="space-y-3 text-sm text-[#E6DFD2] leading-relaxed">
                  <p className="text-xs text-[#EED486] font-medium">
                    100% Free Full-Screen App · Automatic Live Updates
                  </p>
                  <p className="text-xs text-[#BFB5A3]">
                    Apple only allows `.apk`-style installs through the paid App Store, so Safari
                    gives iPhone members the exact same exclusive <strong>{APP_SHORT_NAME}</strong>{' '}
                    App Home, 32-version Bible &amp; Prayer Journal directly on your Home Screen —
                    completely free, and it auto-updates every time we publish changes:
                  </p>
                  <ol className="space-y-2 list-decimal list-inside text-[13.5px]">
                    <li>
                      Open this website in <strong>Safari</strong> on your iPhone or iPad.
                    </li>
                    <li>
                      Tap the <strong>Share</strong> icon (<Share className="inline w-3.5 h-3.5 -mt-0.5 text-[#EED486]" />) at the bottom of Safari.
                    </li>
                    <li>
                      Scroll down and tap <strong>Add to Home Screen</strong>.
                    </li>
                    <li>
                      Tap <strong>Add</strong> in the top corner — <strong>{APP_SHORT_NAME}</strong>{' '}
                      opens full-screen with our official icon and offline support.
                    </li>
                  </ol>
                </div>
              )}

              {/* Tab 3: Computer / Desktop */}
              {guideTab === 'desktop' && (
                <div className="space-y-3 text-sm text-[#E6DFD2] leading-relaxed">
                  {isInstallable ? (
                    <button
                      type="button"
                      onClick={() => {
                        void install().then((accepted) => {
                          if (accepted) setShowGuide(false);
                        });
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Install {APP_SHORT_NAME} on Computer</span>
                    </button>
                  ) : (
                    <ol className="space-y-2 list-decimal list-inside text-[13.5px]">
                      <li>
                        Look for the <strong>Install</strong> icon inside your browser’s address bar
                        (Chrome / Edge).
                      </li>
                      <li>
                        Choose <strong>Install {FELLOWSHIP_META.fullTitle}</strong>.
                      </li>
                      <li>Launch it anytime in its own window — fast and offline-ready.</li>
                    </ol>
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
