import { FELLOWSHIP_META } from '../data/fellowshipData';
import type { DailyVerse } from '../data/dailyVerses';

export interface RenderScriptureImageOptions {
  verse: DailyVerse;
  formattedDate: string;
  dayName: string;
  siteUrl: string;
  shareUrl?: string;
  headerMeta?: string;
  editionLabel?: string;
  backgroundImageUrl?: string;
  isEmblemSanctuary?: boolean;
  versionLabel?: string;
}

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
  if (current) {
    lines.push(current);
  }
  return lines;
}

function getVerseFontSize(textLength: number): number {
  if (textLength <= 90) return 56;
  if (textLength <= 150) return 50;
  if (textLength <= 220) return 44;
  if (textLength <= 300) return 38;
  return 34;
}

function sanitizeFilename(reference: string): string {
  return reference
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function renderScriptureCardBlob(
  options: RenderScriptureImageOptions
): Promise<{ blob: Blob; filename: string }> {
  const {
    verse,
    formattedDate,
    dayName,
    siteUrl,
    shareUrl,
    headerMeta,
    editionLabel,
    backgroundImageUrl,
    isEmblemSanctuary,
  } = options;

  // Wait for custom editorial fonts (Cinzel & Lora) if already loading
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => window.setTimeout(resolve, 1800)),
      ]);
    } catch {
      // ignore font loading failures
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize image canvas.');
  }

  const [emblemImg, bgImg] = await Promise.all([
    loadImage(FELLOWSHIP_META.emblemImage),
    !isEmblemSanctuary && backgroundImageUrl ? loadImage(backgroundImageUrl) : Promise.resolve(null),
  ]);

  // 1. Base obsidian background
  ctx.fillStyle = '#070705';
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // 2. Weekly background artwork or Sunday Emblem Sanctuary
  if (isEmblemSanctuary || !bgImg) {
    const radial = ctx.createRadialGradient(
      CARD_WIDTH / 2,
      CARD_HEIGHT * 0.48,
      40,
      CARD_WIDTH / 2,
      CARD_HEIGHT * 0.48,
      CARD_WIDTH * 0.72
    );
    radial.addColorStop(0, 'rgba(212, 175, 55, 0.30)');
    radial.addColorStop(0.35, 'rgba(127, 94, 16, 0.14)');
    radial.addColorStop(0.75, 'rgba(7, 7, 5, 0.94)');
    radial.addColorStop(1, '#050504');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

    if (emblemImg) {
      ctx.save();
      ctx.globalAlpha = 0.2;
      ctx.globalCompositeOperation = 'lighten';
      const watermarkSize = 760;
      ctx.drawImage(
        emblemImg,
        (CARD_WIDTH - watermarkSize) / 2,
        (CARD_HEIGHT - watermarkSize) / 2 - 10,
        watermarkSize,
        watermarkSize
      );
      ctx.restore();
    }
  } else {
    drawCoverImage(ctx, bgImg, CARD_WIDTH, CARD_HEIGHT);
  }

  // 3. Soft readability scrim so ivory scripture is always crisp
  const scrim = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT);
  scrim.addColorStop(0, 'rgba(7, 7, 5, 0.70)');
  scrim.addColorStop(0.5, 'rgba(7, 7, 5, 0.48)');
  scrim.addColorStop(1, 'rgba(7, 7, 5, 0.84)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // 4. Outer & inner burnished gold frame lines
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.48)';
  ctx.lineWidth = 3;
  ctx.strokeRect(26, 26, CARD_WIDTH - 52, CARD_HEIGHT - 52);

  ctx.strokeStyle = 'rgba(212, 175, 55, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(44, 44, CARD_WIDTH - 88, CARD_HEIGHT - 88);

  // 5. Top circular crest emblem medallion
  const centerX = CARD_WIDTH / 2;
  const logoY = 175;
  const logoRadius = 62;

  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, logoY, logoRadius + 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(5, 5, 4, 0.9)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.7)';
  ctx.stroke();

  if (emblemImg) {
    ctx.beginPath();
    ctx.arc(centerX, logoY, logoRadius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(
      emblemImg,
      centerX - logoRadius,
      logoY - logoRadius,
      logoRadius * 2,
      logoRadius * 2
    );
  }
  ctx.restore();

  // 6. Fellowship title & date header
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#EED486';
  ctx.font = '600 22px "Cinzel", Georgia, serif';
  ctx.fillText(FELLOWSHIP_META.fullTitle.toUpperCase(), centerX, 276);

  ctx.fillStyle = 'rgba(207, 199, 182, 0.9)';
  ctx.font = '400 18px "Lora", Georgia, serif';
  ctx.fillText(
    headerMeta ?? `${formattedDate}  ·  ${verse.theme.toUpperCase()}  ·  KJV`,
    centerX,
    316
  );

  // Small gold accent rule below header
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(centerX - 60, 356);
  ctx.lineTo(centerX + 60, 356);
  ctx.stroke();

  // 7. Scripture Quote (auto-sized & vertically centered in middle band)
  const quoteText = `“${verse.text}”`;
  const fontSize = getVerseFontSize(verse.text.length);
  const lineHeight = Math.round(fontSize * 1.56);
  const maxTextWidth = CARD_WIDTH - 220;

  ctx.font = `italic 400 ${fontSize}px "Lora", Georgia, serif`;
  let lines = wrapTextLines(ctx, quoteText, maxTextWidth);

  // Guard against overly tall quotes
  let adjustedFontSize = fontSize;
  let adjustedLineHeight = lineHeight;
  while (lines.length * adjustedLineHeight > 540 && adjustedFontSize > 26) {
    adjustedFontSize -= 2;
    adjustedLineHeight = Math.round(adjustedFontSize * 1.52);
    ctx.font = `italic 400 ${adjustedFontSize}px "Lora", Georgia, serif`;
    lines = wrapTextLines(ctx, quoteText, maxTextWidth);
  }

  const blockHeight = lines.length * adjustedLineHeight;
  const quoteCenterY = 675;
  const startY = quoteCenterY - blockHeight / 2 + adjustedLineHeight / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#FAF5E9';
  lines.forEach((line, idx) => {
    ctx.fillText(line, centerX, startY + idx * adjustedLineHeight);
  });
  ctx.restore();

  // 8. Reference with flanking gold hairline rules
  const refY = Math.min(1065, startY + blockHeight + 36);
  ctx.font = '600 29px "Cinzel", Georgia, serif';
  ctx.fillStyle = '#EED486';
  const refLabel = verse.ref.toUpperCase();
  const refWidth = ctx.measureText(refLabel).width;
  ctx.fillText(refLabel, centerX, refY);

  const ruleGap = refWidth / 2 + 28;
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centerX - ruleGap - 64, refY);
  ctx.lineTo(centerX - ruleGap, refY);
  ctx.moveTo(centerX + ruleGap, refY);
  ctx.lineTo(centerX + ruleGap + 64, refY);
  ctx.stroke();

  // 9. Bottom brand footer advertising the fellowship website
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.25)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(150, 1176);
  ctx.lineTo(CARD_WIDTH - 150, 1176);
  ctx.stroke();

  ctx.fillStyle = 'rgba(238, 212, 134, 0.92)';
  ctx.font = '500 18px "Cinzel", Georgia, serif';
  ctx.fillText(
    editionLabel ?? `${dayName.toUpperCase()} EDITION  ·  ARISE  ·  REVIVE  ·  IMPACT`,
    centerX,
    1216
  );

  const rawFooterUrl = (shareUrl || siteUrl).replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const maxFooterWidth = CARD_WIDTH - 110;
  let urlFontSize = 18;
  ctx.font = `400 ${urlFontSize}px "Lora", Georgia, serif`;
  while (ctx.measureText(rawFooterUrl).width > maxFooterWidth && urlFontSize > 12) {
    urlFontSize -= 1;
    ctx.font = `400 ${urlFontSize}px "Lora", Georgia, serif`;
  }
  ctx.fillStyle = 'rgba(245, 239, 226, 0.88)';
  ctx.fillText(rawFooterUrl, centerX, 1258);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('Could not export Scripture image.'));
      },
      'image/png',
      0.95
    );
  });

  const filename = `great-awakening-${sanitizeFilename(verse.ref)}.png`;
  return { blob, filename };
}

export async function shareOrDownloadScriptureImage(
  options: RenderScriptureImageOptions
): Promise<'shared' | 'downloaded'> {
  const { blob, filename } = await renderScriptureCardBlob(options);
  const file = new File([blob], filename, { type: 'image/png' });

  const cleanUrl = options.siteUrl.replace(/\/+$/, '');
  const targetLink = options.shareUrl || `${cleanUrl}/#daily-scripture`;
  const verLabel = options.versionLabel || 'KJV';
  const shareTitle = options.editionLabel
    ? `${options.verse.ref} (${verLabel}) — ${FELLOWSHIP_META.shortTitle}`
    : `Daily Scripture — ${options.verse.ref} (${verLabel})`;
  const shareText = `“${options.verse.text}”\n— ${options.verse.ref} (${verLabel})\n\nRead this verse on our website:\n${targetLink}\n${FELLOWSHIP_META.fullTitle}`;

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    typeof navigator.share === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: shareTitle,
        text: shareText,
        files: [file],
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared';
      }
      // Fall through to direct PNG download if file sharing fails
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return 'downloaded';
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIPhoneOrIPad = /iPhone|iPad|iPod/i.test(ua);
  const isIPadOsDesktopUa =
    navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isIPhoneOrIPad || isIPadOsDesktopUa;
}

export async function downloadScriptureImage(
  options: RenderScriptureImageOptions
): Promise<{ mode: 'downloaded' | 'preview'; url?: string; filename: string }> {
  const { blob, filename } = await renderScriptureCardBlob(options);
  const objectUrl = URL.createObjectURL(blob);

  // On iPhone/iPad, direct downloads go to Files rather than Photos;
  // returning the image lets the user long-press → Add to Photos directly.
  if (isIosDevice()) {
    return { mode: 'preview', url: objectUrl, filename };
  }

  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  return { mode: 'downloaded', filename };
}
