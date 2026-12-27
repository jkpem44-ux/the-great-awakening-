import { FELLOWSHIP_META } from '../data/fellowshipData';

export interface ParsedDevotionDraft {
  seriesLabel: string;
  title: string;
  devotionDate: string;
  scriptureRef: string;
  scriptureQuote: string;
  body: string;
  furtherStudy: string;
  prayerPoint: string;
  author: string;
}

export interface DevotionSection {
  heading: string | null;
  paragraphs: string[];
}

// Converts decorative mathematical Unicode bold/italic characters (e.g. 𝑻𝒉𝒆 𝑭𝒖𝒍𝒍 𝑨𝒓𝒎𝒐𝒖𝒓)
// into crisp readable standard letters while preserving normal punctuation and emojis.
export function normalizeFancyUnicode(text: string): string {
  return text.normalize('NFKD').replace(/\uFE0F/g, '');
}

function stripOrnaments(line: string): string {
  const withoutSparkles = line
    .replace(/(?:✧･ﾟ:|✧･ﾟ|:･ﾟ✧|･ﾟ✧|･ﾟ|:･ﾟ|・゚:|・゚|:・゚)+/g, ' ')
    .replace(/[✧･ﾟ・゜\u3099\u309A\uFF65\uFF9E\uFF9F✦✨★☆•·▪▫▸▹◆◇]+/g, ' ');
  return normalizeFancyUnicode(withoutSparkles)
    .replace(/[・゜\u3099\u309A\uFF65\uFF9E\uFF9F]+/g, ' ')
    .replace(/^[\s:：\-–—_|]+/, '')
    .replace(/[\s:：\-–—_|]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function isDividerLine(line: string): boolean {
  const cleaned = line.trim();
  if (!cleaned) return false;
  return /^[━─═\-–—_*~•·\s]{4,}$/.test(cleaned);
}

function isFellowshipBanner(cleaned: string): boolean {
  const lower = cleaned.toLowerCase();
  return (
    lower === 'the great awakening fellowship' ||
    lower === 'the great awakening' ||
    lower === 'arise. revive. impact.' ||
    lower === 'arise · revive · impact'
  );
}

function isOrnamentalHeader(rawLine: string): boolean {
  return /[✧･ﾟ✦]/.test(rawLine);
}

function isSeriesLine(cleaned: string): boolean {
  return /\b(revival\s+night|prayer\s+night|session|episode|day|part|study\s+night)\s*#?\d+/i.test(
    cleaned
  );
}

function isSectionEmojiHeading(rawLine: string): boolean {
  const trimmed = rawLine.trim();
  return /^(?:🌿|🌱|🔥|✨|⚡|💡|👑|🛡️|🛡|⚔️|⚔|✝️|✝|🌟|📌|▶|▸)\s+/.test(trimmed);
}

function extractLeadingEmojiHeading(rawLine: string): string {
  return stripOrnaments(
    rawLine
      .trim()
      .replace(/^(?:🌿|🌱|🔥|✨|⚡|💡|👑|🛡️|🛡|⚔️|⚔|✝️|✝|🌟|📌|▶|▸)\s+/, '')
  );
}

function cleanBulletLine(line: string): string {
  return normalizeFancyUnicode(line)
    .replace(/^[•·\-*–—▪▫►▸]\s*/, '')
    .trim();
}

/**
 * Smart parser for The Great Awakening Fellowship devotions.
 * Works cleanly both WITH a "REVIVAL NIGHT X" header AND WITHOUT one.
 */
export function parseFellowshipDevotionText(rawInput: string): ParsedDevotionDraft {
  const normalizedInput = rawInput.replace(/\r\n/g, '\n');
  const rawLines = normalizedInput.split('\n');

  let seriesLabel = '';
  let title = '';
  let devotionDate = '';
  let scriptureRef = '';
  let scriptureQuote = '';
  let author = '';

  const headerLines: string[] = [];
  const bodyLines: string[] = [];
  const furtherStudyItems: string[] = [];
  const prayerLines: string[] = [];

  type ParseMode = 'header' | 'body' | 'furtherStudy' | 'prayer';
  let mode: ParseMode = 'header';
  let firstDividerSeen = false;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      if (mode === 'body' && bodyLines.length > 0 && bodyLines[bodyLines.length - 1] !== '') {
        bodyLines.push('');
      } else if (
        mode === 'prayer' &&
        prayerLines.length > 0 &&
        prayerLines[prayerLines.length - 1] !== ''
      ) {
        prayerLines.push('');
      }
      continue;
    }

    if (isDividerLine(trimmed)) {
      if (!firstDividerSeen) {
        firstDividerSeen = true;
        mode = 'body';
      } else if (mode === 'body') {
        if (bodyLines.length > 0 && bodyLines[bodyLines.length - 1] !== '') {
          bodyLines.push('');
        }
        bodyLines.push('---');
        bodyLines.push('');
      }
      continue;
    }

    const plain = normalizeFancyUnicode(trimmed);
    const cleaned = stripOrnaments(trimmed);

    // Check Further Study heading anywhere after header
    if (/^(?:🕊️?|📚|📖|✍️?|📝)?\s*further\s+study\b/i.test(plain)) {
      mode = 'furtherStudy';
      continue;
    }

    // Check closing Prayer heading anywhere after header
    if (/^(?:🙏|✝️?)?\s*(?:closing\s+)?prayer(?:\s+point)?s?\s*:?\s*$/i.test(plain)) {
      mode = 'prayer';
      continue;
    }

    // Extract inline metadata (Date, Theme Scripture, Preacher/Author)
    const dateMatch = plain.match(/^(?:📅|🗓️?)?\s*(?:date\s*:?\s*)?(\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4})\s*$/i);
    if (dateMatch && !devotionDate && mode === 'header') {
      devotionDate = dateMatch[1];
      continue;
    }
    const labeledDateMatch = plain.match(/^(?:📅|🗓️?)?\s*date\s*:\s*(.+)$/i);
    if (labeledDateMatch && !devotionDate && mode === 'header') {
      devotionDate = stripOrnaments(labeledDateMatch[1]);
      continue;
    }

    const scriptureMatch = plain.match(
      /^(?:📖|📜)?\s*(?:theme\s+scripture|scripture|text|anchor\s+scripture|memory\s+verse)\s*:\s*(.+)$/i
    );
    if (scriptureMatch && !scriptureRef) {
      scriptureRef = stripOrnaments(scriptureMatch[1]);
      continue;
    }

    const authorMatch = plain.match(
      /^(?:🎙️?|👤|✍️?)?\s*(?:preacher|speaker|author|minister|by)\s*:\s*(.+)$/i
    );
    if (authorMatch && !author) {
      author = stripOrnaments(authorMatch[1]);
      continue;
    }

    // Route content based on current mode
    if (mode === 'furtherStudy') {
      const refItem = cleanBulletLine(trimmed);
      if (refItem) furtherStudyItems.push(refItem);
      continue;
    }

    if (mode === 'prayer') {
      prayerLines.push(plain.trim());
      continue;
    }

    if (mode === 'header') {
      if (isFellowshipBanner(cleaned)) {
        continue;
      }
      if (isSectionEmojiHeading(trimmed)) {
        // No divider before the first section heading (some devotions skip the divider)
        mode = 'body';
        bodyLines.push(`## ${extractLeadingEmojiHeading(trimmed)}`);
        bodyLines.push('');
        continue;
      }
      if (isSeriesLine(cleaned) && !seriesLabel) {
        seriesLabel = cleaned.toUpperCase();
        continue;
      }
      if (isOrnamentalHeader(trimmed) || (!title && cleaned.length >= 2 && cleaned.length <= 120)) {
        headerLines.push(cleaned);
        continue;
      }
      // If we hit a regular long paragraph without a divider, switch into body mode
      if (cleaned.length > 60) {
        mode = 'body';
        bodyLines.push(plain.trim());
        continue;
      }
      headerLines.push(cleaned);
      continue;
    }

    // Body mode
    if (isSectionEmojiHeading(trimmed)) {
      const heading = extractLeadingEmojiHeading(trimmed);
      if (bodyLines.length > 0 && bodyLines[bodyLines.length - 1] !== '') {
        bodyLines.push('');
      }
      bodyLines.push(`## ${heading}`);
      bodyLines.push('');
    } else {
      bodyLines.push(plain.trim());
    }
  }

  // Decide seriesLabel vs title from collected headerLines
  if (!title && headerLines.length > 0) {
    if (!seriesLabel && headerLines.length >= 2 && isSeriesLine(headerLines[0])) {
      seriesLabel = headerLines[0].toUpperCase();
      title = headerLines[1];
    } else {
      title = headerLines[0];
      if (headerLines.length >= 2 && !scriptureQuote) {
        const extra = headerLines.slice(1).join(' ').trim();
        if (extra.length > 0 && extra.length <= 1000) {
          scriptureQuote = extra;
        }
      }
    }
  }

  // Collapse excess blank lines and remove leading/trailing dividers from body
  const cleanedBody = bodyLines
    .join('\n')
    .replace(/(?:^|\n)---\s*(?:\n|$)/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const cleanedPrayer = prayerLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    seriesLabel: seriesLabel.slice(0, 80),
    title: title.slice(0, 120),
    devotionDate: devotionDate.slice(0, 40),
    scriptureRef: scriptureRef.slice(0, 80),
    scriptureQuote: scriptureQuote.slice(0, 1000),
    body: cleanedBody.slice(0, 20000),
    furtherStudy: furtherStudyItems.join('\n').slice(0, 1000),
    prayerPoint: cleanedPrayer.slice(0, 2500),
    author: (author || FELLOWSHIP_META.leader).slice(0, 80),
  };
}

/**
 * Splits a saved devotion body into structured sections whenever `## Heading` lines appear,
 * while gracefully supporting plain-paragraph devotions with no subheadings.
 */
export function parseDevotionSections(body: string): DevotionSection[] {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const sections: DevotionSection[] = [];
  let current: DevotionSection = { heading: null, paragraphs: [] };
  let buffer: string[] = [];

  const flushParagraph = () => {
    const text = buffer.join(' ').replace(/\s{2,}/g, ' ').trim();
    if (text) {
      current.paragraphs.push(text);
    }
    buffer = [];
  };

  const flushSection = () => {
    flushParagraph();
    if (current.heading || current.paragraphs.length > 0) {
      sections.push(current);
    }
    current = { heading: null, paragraphs: [] };
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushParagraph();
      continue;
    }

    if (isDividerLine(trimmed)) {
      continue;
    }

    if (trimmed.startsWith('## ')) {
      flushSection();
      current.heading = trimmed.slice(3).trim();
      continue;
    }

    if (isSectionEmojiHeading(trimmed)) {
      flushSection();
      current.heading = extractLeadingEmojiHeading(trimmed);
      continue;
    }

    buffer.push(trimmed);
  }

  flushSection();
  return sections;
}

export function splitFurtherStudyList(furtherStudy: string | undefined): string[] {
  if (!furtherStudy) return [];
  return furtherStudy
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => cleanBulletLine(line))
    .filter(Boolean);
}
