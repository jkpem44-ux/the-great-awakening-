import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import { copyTextWithFallback } from '../utils/deviceAndClipboard';
import { OFFICIAL_LOGO_URL } from './bible/BibleConstants';

interface FellowshipInviteModalProps {
  open: boolean;
  onClose: () => void;
}

export function FellowshipInviteModal({ open, onClose }: FellowshipInviteModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const shareUrl = FELLOWSHIP_META.websiteUrl;

  useEffect(() => {
    if (!open) return;
    let active = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    void QRCode.toDataURL(shareUrl, {
      width: 360,
      margin: 2,
      color: { dark: '#070705', light: '#FAF5E9' },
    }).then((url) => {
      if (active) setQrDataUrl(url);
    });
    return () => {
      active = false;
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [open, shareUrl, onClose]);

  if (!open) return null;

  const inviteText = `${FELLOWSHIP_META.fullTitle} — ${FELLOWSHIP_META.motto.join(' · ')} (${FELLOWSHIP_META.scriptureRef})\n\nWe meet ${FELLOWSHIP_META.meetingDaysShort}, ${FELLOWSHIP_META.meetingTime}.\nDaily Scripture, 32-version Bible, Study notes & Prayer:\n${shareUrl}`;

  const handleCopy = async () => {
    const ok = await copyTextWithFallback(inviteText);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: FELLOWSHIP_META.fullTitle,
          text: inviteText,
          url: shareUrl,
        });
        return;
      } catch {
        // cancelled or unsupported
      }
    }
    void handleCopy();
  };

  const handleSaveCard = async () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#070705';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle gold border frame
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 4;
    ctx.strokeRect(44, 44, canvas.width - 88, canvas.height - 88);

    // Load logo & QR cleanly
    const loadImg = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });

    try {
      const logo = await loadImg(OFFICIAL_LOGO_URL);
      ctx.save();
      ctx.beginPath();
      ctx.arc(450, 185, 86, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(logo, 364, 99, 172, 172);
      ctx.restore();
    } catch {
      // continue without logo if blocked
    }

    ctx.fillStyle = '#EED486';
    ctx.font = 'bold 42px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('THE GREAT AWAKENING', 450, 330);
    ctx.font = '26px Georgia, serif';
    ctx.fillStyle = '#D4AF37';
    ctx.fillText('FELLOWSHIP  ·  ARISE · REVIVE · IMPACT', 450, 376);

    ctx.fillStyle = '#DDD5C4';
    ctx.font = 'italic 24px Georgia, serif';
    ctx.fillText(
      `“${FELLOWSHIP_META.scriptureQuote}” — ${FELLOWSHIP_META.scriptureRef}`,
      450,
      434,
      740
    );

    try {
      const qrImg = await loadImg(qrDataUrl);
      ctx.fillStyle = '#FAF5E9';
      ctx.fillRect(250, 488, 400, 400);
      ctx.drawImage(qrImg, 270, 508, 360, 360);
    } catch {
      // ignore
    }

    ctx.fillStyle = '#FAF5E9';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Scan to Join, Read the Bible & Pray', 450, 956);

    ctx.fillStyle = '#D4AF37';
    ctx.font = '24px sans-serif';
    ctx.fillText(`${FELLOWSHIP_META.meetingDaysShort}  ·  ${FELLOWSHIP_META.meetingTime}`, 450, 1006);

    ctx.fillStyle = '#B9B09E';
    ctx.font = '20px monospace';
    ctx.fillText(shareUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''), 450, 1064);

    ctx.fillStyle = '#A99F8D';
    ctx.font = '22px Georgia, serif';
    ctx.fillText(`Led by ${FELLOWSHIP_META.leader}`, 450, 1110);

    const triggerDownload = (href: string, revoke?: () => void) => {
      const a = document.createElement('a');
      a.href = href;
      a.download = 'great-awakening-invite-card.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (revoke) window.setTimeout(revoke, 2500);
    };
    if (canvas.toBlob) {
      canvas.toBlob((blob) => {
        if (!blob) {
          triggerDownload(canvas.toDataURL('image/png'));
          return;
        }
        const url = URL.createObjectURL(blob);
        triggerDownload(url, () => URL.revokeObjectURL(url));
      }, 'image/png');
    } else {
      triggerDownload(canvas.toDataURL('image/png'));
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share fellowship invite card and QR code"
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-[#0C0B08] border border-[#D4AF37]/50 text-[#FAF5E9] p-6 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#D4AF37]">
              Invite a Friend
            </p>
            <h2 className="font-display text-lg tracking-[0.04em]">
              Fellowship Invite &amp; QR Code
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite card"
            className="p-1 text-[#CFC7B6] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[#070705] border border-[#D4AF37]/30 p-4 text-center space-y-3">
          <img
            src={OFFICIAL_LOGO_URL}
            alt="The Great Awakening Fellowship logo"
            className="w-12 h-12 rounded-full object-cover object-top mx-auto border border-[#D4AF37]/50"
          />
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt="QR code for The Great Awakening Fellowship website"
              className="w-48 h-48 mx-auto bg-[#FAF5E9] p-2"
            />
          )}
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-[#EED486]">
              {FELLOWSHIP_META.meetingDaysShort} · {FELLOWSHIP_META.meetingTime}
            </p>
            <p className="text-[11px] text-[#BFB5A3] break-all">
              {shareUrl.replace(/^https?:\/\//, '')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share Invite</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSaveCard()}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 text-xs border border-[#D4AF37]/50 text-[#EED486] hover:bg-[#D4AF37]/15 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save Card</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs text-[#CFC7B6] border border-white/15 hover:border-[#D4AF37]/50 hover:text-white cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Copied Invite Message!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Invite Text &amp; Link</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
