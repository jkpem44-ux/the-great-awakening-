import { FELLOWSHIP_META } from '../data/fellowshipData';
import type { ActiveSeason } from './seasonalTheme';

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1350;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  targetW: number,
  targetH: number
) {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const targetRatio = targetW / targetH;
  let drawW = targetW;
  let drawH = targetH;
  let offsetX = 0;
  let offsetY = 0;

  if (imgRatio > targetRatio) {
    drawH = targetH;
    drawW = targetH * imgRatio;
    offsetX = (targetW - drawW) / 2;
  } else {
    drawW = targetW;
    drawH = targetW / imgRatio;
    offsetY = (targetH - drawH) / 2;
  }
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function renderNewYearCardBlob(
  season: ActiveSeason,
  siteUrl: string
): Promise<{ blob: Blob; filename: string }> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => window.setTimeout(resolve, 1800)),
      ]);
    } catch {
      // ignore font readiness failures
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize image canvas.');

  const [emblemImg, bgImg] = await Promise.all([
    loadImage(FELLOWSHIP_META.emblemImage),
    season.artworkImage ? loadImage(season.artworkImage) : Promise.resolve(null),
  ]);

  // Base obsidian canvas
  ctx.fillStyle = '#050504';
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  if (bgImg) {
    drawCoverImage(ctx, bgImg, CARD_WIDTH, CARD_HEIGHT);
  }

  // Measured contrast scrim keeping the golden dawn horizon & worshipper clear while top text pops
  const scrim = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT);
  scrim.addColorStop(0, 'rgba(5,5,4,0.88)');
  scrim.addColorStop(0.32, 'rgba(5,5,4,0.68)');
  scrim.addColorStop(0.62, 'rgba(5,5,4,0.42)');
  scrim.addColorStop(0.84, 'rgba(5,5,4,0.62)');
  scrim.addColorStop(1, 'rgba(5,5,4,0.92)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Outer & inner hairline heirloom gold frames
  ctx.strokeStyle = 'rgba(212,175,55,0.48)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, CARD_WIDTH - 72, CARD_HEIGHT - 72);
  ctx.strokeStyle = 'rgba(212,175,55,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(52, 52, CARD_WIDTH - 104, CARD_HEIGHT - 104);

  // Official GA emblem at the crown
  if (emblemImg) {
    const size = 158;
    const x = (CARD_WIDTH - size) / 2;
    const y = 96;
    ctx.save();
    ctx.beginPath();
    ctx.arc(CARD_WIDTH / 2, y + size / 2, size / 2 + 2, 0, Math.PI * 2);
    ctx.fillStyle = '#070705';
    ctx.fill();
    ctx.clip();
    ctx.drawImage(emblemImg, x, y, size, size);
    ctx.restore();

    ctx.beginPath();
    ctx.arc(CARD_WIDTH / 2, y + size / 2, size / 2 + 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(212,175,55,0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.textAlign = 'center';

  // Fellowship title
  ctx.fillStyle = '#EED486';
  ctx.font = '600 26px Cinzel, Georgia, serif';
  ctx.fillText('THE GREAT AWAKENING FELLOWSHIP', CARD_WIDTH / 2, 316);

  // Thin diamond divider
  ctx.strokeStyle = 'rgba(212,175,55,0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(290, 348);
  ctx.lineTo(516, 348);
  ctx.moveTo(564, 348);
  ctx.lineTo(790, 348);
  ctx.stroke();
  ctx.save();
  ctx.translate(CARD_WIDTH / 2, 348);
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-6, -6, 12, 12);
  ctx.restore();

  // Giant display year
  const displayYear = season.displayYear || '2027';
  const yearGrad = ctx.createLinearGradient(0, 390, 0, 520);
  yearGrad.addColorStop(0, '#FFF1BA');
  yearGrad.addColorStop(0.55, '#D4AF37');
  yearGrad.addColorStop(1, '#A67C1E');
  ctx.fillStyle = yearGrad;
  ctx.font = '700 132px Cinzel, Georgia, serif';
  ctx.fillText(displayYear, CARD_WIDTH / 2, 505);

  // Theme headline
  ctx.fillStyle = '#FAF5E9';
  ctx.font = '600 42px Cinzel, Georgia, serif';
  const headlineLines = wrapTextLines(ctx, season.headline.toUpperCase(), 860);
  let yCursor = 580;
  for (const line of headlineLines) {
    ctx.fillText(line, CARD_WIDTH / 2, yCursor);
    yCursor += 56;
  }

  // Scripture quote
  ctx.fillStyle = '#EED486';
  ctx.font = 'italic 400 38px Lora, Georgia, serif';
  const quoteLines = wrapTextLines(ctx, `“${season.scripture}”`, 820);
  yCursor = Math.max(yCursor + 36, 725);
  for (const line of quoteLines) {
    ctx.fillText(line, CARD_WIDTH / 2, yCursor);
    yCursor += 54;
  }

  ctx.fillStyle = '#FAF5E9';
  ctx.font = '600 26px Cinzel, Georgia, serif';
  ctx.fillText(season.scriptureRef.toUpperCase(), CARD_WIDTH / 2, yCursor + 24);

  // Bottom signature anchored cleanly inside bottom dark scrim
  ctx.strokeStyle = 'rgba(212,175,55,0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(220, 1170);
  ctx.lineTo(860, 1170);
  ctx.stroke();

  ctx.fillStyle = '#EED486';
  ctx.font = '600 24px Cinzel, Georgia, serif';
  ctx.fillText('ARISE  ·  REVIVE  ·  IMPACT', CARD_WIDTH / 2, 1218);

  const cleanHost = siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  ctx.fillStyle = 'rgba(232,223,206,0.78)';
  ctx.font = '400 20px Lora, Georgia, serif';
  ctx.fillText(`${FELLOWSHIP_META.leader}  ·  ${cleanHost}`, CARD_WIDTH / 2, 1258);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not export image.'))),
      'image/jpeg',
      0.94
    );
  });

  return {
    blob,
    filename: `great-awakening-${displayYear}-theme-1-chronicles-4-10.jpg`,
  };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export async function shareOrDownloadNewYearCard(
  season: ActiveSeason,
  siteUrl: string
): Promise<'shared' | 'downloaded'> {
  const { blob, filename } = await renderNewYearCardBlob(season, siteUrl);
  const file = new File([blob], filename, { type: 'image/jpeg' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: `${season.displayYear || '2027'} Theme — ${season.headline}`,
        text: `“${season.scripture}” — ${season.scriptureRef}\n${FELLOWSHIP_META.fullTitle}\n${siteUrl}`,
        files: [file],
      });
      return 'shared';
    } catch {
      // fall through to download if user dismissed/unsupported
    }
  }

  triggerDownload(blob, filename);
  return 'downloaded';
}

export async function downloadNewYearCard(
  season: ActiveSeason,
  siteUrl: string
): Promise<{ mode: 'downloaded' | 'preview'; filename: string; url?: string }> {
  const { blob, filename } = await renderNewYearCardBlob(season, siteUrl);
  if (isIosDevice()) {
    return {
      mode: 'preview',
      filename,
      url: URL.createObjectURL(blob),
    };
  }
  triggerDownload(blob, filename);
  return { mode: 'downloaded', filename };
}
