import { useState } from 'react';
import { Check, Link2, MessageCircle, Share2 } from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';

interface ShareButtonProps {
  variant?: 'hero' | 'closing';
  className?: string;
}

function getShareUrl(): string {
  if (typeof window === 'undefined') return FELLOWSHIP_META.websiteUrl;
  const origin = window.location.origin;
  if (origin.startsWith('http://localhost') || origin.startsWith('http://127.')) {
    return FELLOWSHIP_META.websiteUrl;
  }
  return `${origin}${window.location.pathname}`;
}

export function ShareButton({ variant = 'hero', className = '' }: ShareButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareUrl = getShareUrl();
  const shareText = `${FELLOWSHIP_META.shareMessage}\n${shareUrl}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => {
        setCopied(false);
        setMenuOpen(false);
      }, 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = shareUrl;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => {
          setCopied(false);
          setMenuOpen(false);
        }, 2200);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const handlePrimaryClick = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${FELLOWSHIP_META.fullTitle} — Arise · Revive · Impact`,
          text: FELLOWSHIP_META.shareMessage,
          url: shareUrl,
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
        type="button"
        onClick={() => void handlePrimaryClick()}
        aria-expanded={menuOpen}
        className={buttonClasses}
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5 text-[#EED486]" />
            Link Copied
          </>
        ) : (
          <>
            <Share2 className="w-3.5 h-3.5" />
            {variant === 'hero' ? 'Share' : 'Share Fellowship'}
          </>
        )}
      </button>

      {menuOpen && (
        <>
          <div
            aria-hidden="true"
            className="fixed inset-0 z-30"
            onClick={() => setMenuOpen(false)}
          />
          <div
            role="menu"
            className="absolute z-40 bottom-full mb-2 right-0 sm:right-auto sm:left-0 min-w-[196px] bg-[#14120E] border border-[#D4AF37]/35 py-1.5 shadow-2xl"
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
              Share on WhatsApp
            </a>
            <button
              type="button"
              role="menuitem"
              onClick={() => void handleCopy()}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#FAF5E9] hover:bg-[#D4AF37]/15 hover:text-[#F5E7BA] transition-colors whitespace-nowrap cursor-pointer text-left"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Link copied!
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Copy fellowship link
                </>
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
