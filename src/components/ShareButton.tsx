import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Download, Link2, MessageCircle, Share2 } from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import { copyTextWithFallback } from '../utils/deviceAndClipboard';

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

export function ShareButton({ variant = 'hero', className = '' }: ShareButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'app' | 'apk' | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [menuPos, setMenuPos] = useState<{ top?: number; bottom?: number; left?: number; right?: number }>({});

  const updateMenuPos = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect || typeof window === 'undefined') return;
    const menuWidth = 236;
    const margin = 12;
    const spaceRight = window.innerWidth - rect.left - margin;
    const alignLeft = variant !== 'hero' && spaceRight >= menuWidth;
    const nextPos: { top?: number; bottom?: number; left?: number; right?: number } = {};
    if (variant === 'hero' || rect.top < 170) {
      nextPos.top = Math.min(window.innerHeight - 160, rect.bottom + 8);
    } else {
      nextPos.bottom = Math.max(margin, window.innerHeight - rect.top + 8);
    }
    if (alignLeft) {
      nextPos.left = Math.max(margin, Math.min(window.innerWidth - menuWidth - margin, rect.left));
    } else {
      nextPos.right = Math.max(margin, window.innerWidth - rect.right);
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

  const inviteText = `Download ${FELLOWSHIP_META.appShortName} (${FELLOWSHIP_META.fullTitle} — Arise · Revive · Impact):`;
  const fullWhatsAppText = `${inviteText}\n\nGet App: ${directAppUrl}\nAndroid APK Direct File: ${directApkUrl}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(fullWhatsAppText)}`;

  const copyText = async (value: string, mode: 'app' | 'apk') => {
    const ok = await copyTextWithFallback(value);
    if (!ok) return;
    setCopiedMode(mode);
    window.setTimeout(() => {
      setCopiedMode(null);
      setMenuOpen(false);
    }, 2200);
  };

  const handlePrimaryClick = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Download ${FELLOWSHIP_META.appShortName}`,
          text: `${inviteText}\n\nDirect Android APK: ${directApkUrl}\nOpen Install Prompt:`,
          url: directAppUrl,
        });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;
        // Fall through to inline share options
      }
    }
    setMenuOpen((prev) => !prev);
  };

  const buttonClasses =
    variant === 'hero'
      ? 'inline-flex items-center gap-1.5 text-xs text-[#D4AF37] hover:text-[#F5E7BA] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : 'inline-flex items-center gap-2 px-6 py-3 text-sm tracking-[0.04em] text-[#E8DFCE] border border-white/20 hover:border-[#D4AF37]/60 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <div className={`relative inline-flex flex-col items-center sm:items-start ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => void handlePrimaryClick()}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        className={buttonClasses}
      >
        {copiedMode ? (
          <>
            <Check className="w-3.5 h-3.5 text-[#EED486]" />
            <span>Copied</span>
          </>
        ) : (
          <>
            <Share2 className="w-3.5 h-3.5" />
            <span>{variant === 'hero' ? 'Share' : 'Share App'}</span>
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
              className="fixed z-[90] min-w-[232px] bg-[#14120E] border border-[#D4AF37]/40 py-1.5 shadow-2xl rounded-xl overflow-hidden"
            >
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#FAF5E9] hover:bg-[#D4AF37]/15 hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Share via WhatsApp</span>
              </a>
              <button
                type="button"
                role="menuitem"
                onClick={() => void copyText(directAppUrl, 'app')}
                className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#FAF5E9] hover:bg-[#D4AF37]/15 hover:text-[#F5E7BA] transition-colors whitespace-nowrap cursor-pointer text-left"
              >
                {copiedMode === 'app' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>App download link copied!</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Copy direct download link</span>
                  </>
                )}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void copyText(directApkUrl, 'apk')}
                className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#FAF5E9] hover:bg-[#D4AF37]/15 hover:text-[#F5E7BA] transition-colors whitespace-nowrap cursor-pointer text-left"
              >
                {copiedMode === 'apk' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>APK file link copied!</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Copy Android APK file link</span>
                  </>
                )}
              </button>
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
