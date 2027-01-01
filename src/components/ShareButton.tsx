import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Link2, MessageCircle, Share2 } from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import { copyTextWithFallback, detectDeviceContext } from '../utils/deviceAndClipboard';

interface ShareButtonProps {
  variant?: 'hero' | 'closing' | 'light';
  className?: string;
}

export function ShareButton({ variant = 'hero', className = '' }: ShareButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [menuPos, setMenuPos] = useState<{ top?: number; bottom?: number; left?: number; right?: number }>({});
  const device = detectDeviceContext();

  const getWebsiteUrl = () => {
    if (typeof window === 'undefined') return FELLOWSHIP_META.websiteUrl;
    const url = new URL(window.location.href);
    url.hash = '';
    url.search = '';
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.protocol === 'capacitor:') {
      return FELLOWSHIP_META.websiteUrl;
    }
    return url.toString();
  };

  const updateMenuPos = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect || typeof window === 'undefined') return;
    const menuWidth = Math.min(264, window.innerWidth - 24);
    const margin = 12;
    const isTopAnchored = variant === 'hero' || variant === 'light';
    const alignLeft = !isTopAnchored && window.innerWidth - rect.left - margin >= menuWidth;
    const nextPos: { top?: number; bottom?: number; left?: number; right?: number } = {};
    if (isTopAnchored || rect.top < 220) {
      nextPos.top = Math.max(margin, Math.min(window.innerHeight - 160, rect.bottom + 8));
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
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updateMenuPos);
    window.addEventListener('scroll', updateMenuPos, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updateMenuPos);
      window.removeEventListener('scroll', updateMenuPos, true);
    };
  }, [menuOpen, updateMenuPos]);

  const websiteUrl = getWebsiteUrl();
  const inviteText = `Join ${FELLOWSHIP_META.fullTitle} — Arise · Revive · Impact:`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(`${inviteText}\n${websiteUrl}`)}`;

  const copyWebsiteUrl = async () => {
    if (!(await copyTextWithFallback(websiteUrl))) return;
    setCopied(true);
    window.setTimeout(() => {
      setCopied(false);
      setMenuOpen(false);
    }, 1800);
  };

  const handlePrimaryClick = async () => {
    if (device.os === 'desktop') {
      setMenuOpen((previous) => !previous);
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: FELLOWSHIP_META.fullTitle,
          text: inviteText,
          url: websiteUrl,
        });
        return;
      } catch (error) {
        if ((error as DOMException)?.name === 'AbortError') return;
      }
    }
    setMenuOpen((previous) => !previous);
  };

  const buttonClasses =
    variant === 'hero'
      ? 'inline-flex items-center justify-center gap-1.5 min-h-[36px] min-w-[36px] px-1.5 sm:px-2 text-xs text-[#D4AF37] hover:text-[#F5E7BA] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : variant === 'light'
        ? 'inline-flex items-center justify-center gap-1.5 min-h-[36px] min-w-[36px] px-2 text-xs font-medium text-[#575049] hover:text-[#1C1917] border border-[#D9D1C2] hover:border-[#8A6510] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        : 'inline-flex items-center gap-2 min-h-[44px] px-6 py-3 text-sm tracking-[0.04em] text-[#E8DFCE] border border-white/20 hover:border-[#D4AF37]/60 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  const compactLabel = variant === 'hero' || variant === 'light';

  return (
    <div className={`relative inline-flex flex-col items-center sm:items-start ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => void handlePrimaryClick()}
        aria-label="Share The Great Awakening Fellowship website"
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        className={buttonClasses}
      >
        {copied ? (
          <Check className={`w-3.5 h-3.5 ${variant === 'light' ? 'text-[#166534]' : 'text-[#EED486]'}`} />
        ) : (
          <Share2 className="w-3.5 h-3.5" />
        )}
        <span className={compactLabel ? 'hidden min-[400px]:inline' : ''}>
          {copied ? 'Copied' : compactLabel ? 'Share' : 'Share Fellowship'}
        </span>
      </button>

      {menuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div aria-hidden="true" className="fixed inset-0 z-[80]" onClick={() => setMenuOpen(false)} />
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
                onClick={() => void copyWebsiteUrl()}
                className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#FAF5E9] hover:bg-[#D4AF37]/15 hover:text-[#F5E7BA] transition-colors whitespace-nowrap cursor-pointer text-left"
              >
                <Link2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                <span>{copied ? 'Website link copied!' : 'Copy website link'}</span>
              </button>
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
