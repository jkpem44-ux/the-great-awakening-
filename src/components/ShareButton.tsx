import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Download, FileJson, Link2, MessageCircle, QrCode, Share2 } from 'lucide-react';
import { FELLOWSHIP_META, FELLOWSHIP_SCHEDULE } from '../data/fellowshipData';
import { DAILY_VERSES } from '../data/dailyVerses';
import { BIBLE_QUIZ_QUESTIONS, SCRIPTURE_CARDS } from '../data/faithGrowthData';
import { copyTextWithFallback, detectDeviceContext } from '../utils/deviceAndClipboard';
import { FellowshipInviteModal } from './FellowshipInviteModal';

interface ShareButtonProps {
  variant?: 'hero' | 'closing';
  className?: string;
}

function getDirectAppInstallShareUrl(): string {
  const base = (() => {
    if (typeof window === 'undefined') return FELLOWSHIP_META.websiteUrl;
    const origin = window.location.origin.toLowerCase();
    // Never share localhost, dev-only auth previews, or Capacitor internal WebView origins
    if (
      origin.includes('localhost') ||
      origin.includes('127.0.0.1') ||
      origin.includes('ais-dev-') ||
      origin.startsWith('capacitor://') ||
      origin.startsWith('file://')
    ) {
      return FELLOWSHIP_META.websiteUrl;
    }
    return `${origin}${window.location.pathname}`;
  })();

  try {
    const url = new URL(base);
    url.searchParams.set('getapp', '1');
    return url.toString();
  } catch {
    return `${FELLOWSHIP_META.websiteUrl}?getapp=1`;
  }
}

function downloadOfflineFellowshipBundle(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const payload = {
    app: FELLOWSHIP_META.fullTitle,
    shortName: FELLOWSHIP_META.appShortName,
    tagline: FELLOWSHIP_META.motto.join(' · '),
    websiteUrl: FELLOWSHIP_META.websiteUrl,
    androidApkUrl: FELLOWSHIP_META.androidApkUrl,
    exportedAt: new Date().toISOString(),
    quickStart: {
      android: 'Install GA-Fellowship.apk directly or open the link in Chrome and tap Install.',
      iphone: 'Open the link in Safari, tap Share, then Add to Home Screen (PWA — no signed .ipa required).',
      desktop: 'Share the link, QR code, or APK file with fellowship members.',
    },
    schedule: FELLOWSHIP_SCHEDULE,
    dailyVersesSample: DAILY_VERSES.slice(0, 30),
    scriptureCards: SCRIPTURE_CARDS,
    quizQuestions: BIBLE_QUIZ_QUESTIONS,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'GA-Fellowship-Offline-Bundle.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ShareButton({ variant = 'hero', className = '' }: ShareButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'app' | 'apk' | 'bundle' | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [menuPos, setMenuPos] = useState<{ top?: number; bottom?: number; left?: number; right?: number }>({});
  const device = useMemo(() => detectDeviceContext(), []);

  const updateMenuPos = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect || typeof window === 'undefined') return;
    const menuWidth = Math.min(264, window.innerWidth - 24);
    const margin = 12;
    const spaceRight = window.innerWidth - rect.left - margin;
    const alignLeft = variant !== 'hero' && spaceRight >= menuWidth;
    const nextPos: { top?: number; bottom?: number; left?: number; right?: number } = {};
    if (variant === 'hero' || rect.top < 220) {
      nextPos.top = Math.max(margin, Math.min(window.innerHeight - 280, rect.bottom + 8));
    } else {
      nextPos.bottom = Math.max(margin, window.innerHeight - rect.top + 8);
    }
    if (alignLeft) {
      nextPos.left = Math.max(margin, Math.min(window.innerWidth - menuWidth - margin, rect.left));
    } else {
      nextPos.right = Math.max(margin, Math.min(window.innerWidth - menuWidth - margin, window.innerWidth - rect.right));
    }
    setMenuPos(nextPos);
  }, [variant]);

  useEffect(() => {
    if (!menuOpen) return;
    updateMenuPos();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const onReposition = () => updateMenuPos();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [menuOpen, updateMenuPos]);

  const directAppUrl = getDirectAppInstallShareUrl();
  const directApkUrl = FELLOWSHIP_META.androidApkUrl;

  const inviteText = `Join ${FELLOWSHIP_META.appShortName} (${FELLOWSHIP_META.fullTitle} — Arise · Revive · Impact):`;
  const fullWhatsAppText = `${inviteText}\n\nOpen / Install App: ${directAppUrl}\nAndroid APK File: ${directApkUrl}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(fullWhatsAppText)}`;

  const copyText = async (value: string, mode: 'app' | 'apk') => {
    const ok = await copyTextWithFallback(value);
    if (!ok) return;
    setCopiedMode(mode);
    window.setTimeout(() => {
      setCopiedMode(null);
      setMenuOpen(false);
    }, 1800);
  };

  const handlePrimaryClick = async () => {
    // On desktop/laptop always open our tailored menu so downloadable APK + offline bundle are visible
    if (device.os === 'desktop') {
      setMenuOpen((prev) => !prev);
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: FELLOWSHIP_META.appShortName,
          text: `${inviteText}\n\nOpen App: ${directAppUrl}`,
          url: directAppUrl,
        });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;
      }
    }
    setMenuOpen((prev) => !prev);
  };

  const buttonClasses =
    variant === 'hero'
      ? 'inline-flex items-center justify-center gap-1.5 min-h-[36px] min-w-[36px] px-1.5 sm:px-2 text-xs text-[#D4AF37] hover:text-[#F5E7BA] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : 'inline-flex items-center gap-2 min-h-[44px] px-6 py-3 text-sm tracking-[0.04em] text-[#E8DFCE] border border-white/20 hover:border-[#D4AF37]/60 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <div className={`relative inline-flex flex-col items-center sm:items-start ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => void handlePrimaryClick()}
        aria-label={variant === 'hero' ? 'Share app' : 'Share app options'}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        className={buttonClasses}
      >
        {copiedMode ? (
          <>
            <Check className="w-3.5 h-3.5 text-[#EED486]" />
            <span>{copiedMode === 'bundle' ? 'Saved' : 'Copied'}</span>
          </>
        ) : (
          <>
            <Share2 className="w-3.5 h-3.5" />
            <span className={variant === 'hero' ? 'hidden min-[400px]:inline' : ''}>
              {variant === 'hero' ? 'Share' : 'Share App'}
            </span>
          </>
        )}
      </button>

      {menuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              aria-hidden="true"
              className="fixed inset-0 z-[80]"
              onClick={() => setMenuOpen(false)}
            />
            <div
              role="menu"
              style={menuPos}
              className="fixed z-[90] w-[264px] bg-[#14120E] border border-[#D4AF37]/40 py-1.5 shadow-2xl rounded-xl overflow-hidden"
            >
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#FAF5E9] hover:bg-[#D4AF37]/15 hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                <span>Share via WhatsApp</span>
              </a>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setInviteOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#FAF5E9] hover:bg-[#D4AF37]/15 hover:text-[#F5E7BA] transition-colors whitespace-nowrap cursor-pointer text-left"
              >
                <QrCode className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                <span>Show Invite QR Code</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void copyText(directAppUrl, 'app')}
                className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#FAF5E9] hover:bg-[#D4AF37]/15 hover:text-[#F5E7BA] transition-colors whitespace-nowrap cursor-pointer text-left"
              >
                {copiedMode === 'app' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <span>App link copied!</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <span>Copy app link</span>
                  </>
                )}
              </button>

              {device.os === 'desktop' && (
                <>
                  <div className="my-1 border-t border-white/10" />
                  <a
                    href={directApkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#F5E7BA] hover:bg-[#D4AF37]/15 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <span>Download Android APK File</span>
                  </a>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      downloadOfflineFellowshipBundle();
                      setCopiedMode('bundle');
                      window.setTimeout(() => {
                        setCopiedMode(null);
                        setMenuOpen(false);
                      }, 1500);
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#FAF5E9] hover:bg-[#D4AF37]/15 hover:text-[#F5E7BA] transition-colors whitespace-nowrap cursor-pointer text-left"
                  >
                    <FileJson className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <span>Download Offline Bundle (.json)</span>
                  </button>
                </>
              )}

              {device.os === 'ios' && (
                <div className="px-4 py-2 border-t border-white/10 text-[10px] leading-snug text-[#CFC7B6]">
                  iPhones use Link, QR code, or Safari → Add to Home Screen (no signed .ipa download).
                </div>
              )}

              {device.os === 'android' && !device.isNativeApp && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void copyText(directApkUrl, 'apk')}
                  className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#FAF5E9] hover:bg-[#D4AF37]/15 hover:text-[#F5E7BA] transition-colors whitespace-nowrap cursor-pointer text-left"
                >
                  {copiedMode === 'apk' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                      <span>APK link copied!</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                      <span>Copy Android APK link</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </>,
          document.body
        )}

      <FellowshipInviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </div>
  );
}
