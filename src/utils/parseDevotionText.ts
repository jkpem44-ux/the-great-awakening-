import { FELLOWSHIP_META } from '../data/fellowshipData';
import { DEVOTION_LIMITS } from '../lib/devotionsService';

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

// Normalizes decorative Unicode characters temporarily for matching/lookup ONLY.
// Never alter stored typed devotion content with this helper.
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

function preserveTypedLine(line: string): string {
  return line.replace(/[ \t]+$/, '');
}

function extractRawValueAfterColon(rawLine: string): string {
  const colonIdx = rawLine.search(/[:：]/);
  if (colonIdx === -1) return preserveTypedLine(rawLine).trim();
  return preserveTypedLine(rawLine.slice(colonIdx + 1)).trim();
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

export function cleanBulletLine(line: string): string {
  return normalizeFancyUnicode(line)
    .replace(/^[•·\-*–—▪▫►▸]\s*/, '')
    .trim();
}

/**
 * Smart parser for The Great Awakening Fellowship devotions.
 * Fills the structured devotion fields while preserving EVERY line, symbol,
 * spacing, casing, bullet, divider, and punctuation mark exactly as typed.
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
    const lineRightTrimmed = preserveTypedLine(rawLine);
    const trimmed = lineRightTrimmed.trim();

    if (!trimmed) {
      if (mode === 'body' && bodyLines.length > 0) {
        bodyLines.push('');
      } else if (mode === 'furtherStudy' && furtherStudyItems.length > 0) {
        furtherStudyItems.push('');
      } else if (mode === 'prayer' && prayerLines.length > 0) {
        prayerLines.push('');
      }
      continue;
    }

    if (isDividerLine(trimmed)) {
      if (!firstDividerSeen && mode === 'header') {
        firstDividerSeen = true;
        mode = 'body';
      } else if (mode === 'body') {
        bodyLines.push(lineRightTrimmed);
      } else if (mode === 'furtherStudy') {
        furtherStudyItems.push(lineRightTrimmed);
      } else if (mode === 'prayer') {
        prayerLines.push(lineRightTrimmed);
      }
      continue;
    }

    const plain = normalizeFancyUnicode(trimmed);
    const cleaned = stripOrnaments(trimmed);

    // Check Further Study heading anywhere after header
    if (/^(?:🕊️?|📚|📖|✍️?|📝)?\s*further\s+study\s*:?\s*$/i.test(plain)) {
      mode = 'furtherStudy';
      continue;
    }

    // Check closing Prayer heading anywhere after header
    if (/^(?:🙏|✝️?)?\s*(?:closing\s+)?prayer(?:\s+point)?s?\s*:?\s*$/i.test(plain)) {
      mode = 'prayer';
      continue;
    }

    // Extract inline metadata (Date, Theme Scripture, Preacher/Author) without altering typed value
    const dateMatch = plain.match(
      /^(?:📅|🗓️?)?\s*(?:date\s*:?\s*)?(\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4})\s*$/i
    );
    if (dateMatch && !devotionDate && mode === 'header') {
      devotionDate = rawLine.includes(':')
        ? extractRawValueAfterColon(rawLine)
        : trimmed.replace(/^(?:📅|🗓️?)\s*/, '');
      continue;
    }
    const labeledDateMatch = plain.match(/^(?:📅|🗓️?)?\s*date\s*:\s*(.+)$/i);
    if (labeledDateMatch && !devotionDate && mode === 'header') {
      devotionDate = extractRawValueAfterColon(rawLine) || stripOrnaments(labeledDateMatch[1]);
      continue;
    }

    const scriptureMatch = plain.match(
      /^(?:📖|📜)?\s*(?:theme\s+scripture|scripture|text|anchor\s+scripture|memory\s+verse)\s*:\s*(.+)$/i
    );
    if (scriptureMatch && !scriptureRef) {
      scriptureRef = extractRawValueAfterColon(rawLine) || stripOrnaments(scriptureMatch[1]);
      continue;
    }

    const authorMatch = plain.match(
      /^(?:🎙️?|👤|✍️?)?\s*(?:preacher|speaker|author|minister|by)\s*:\s*(.+)$/i
    );
    if (authorMatch && !author) {
      author = extractRawValueAfterColon(rawLine) || stripOrnaments(authorMatch[1]);
      continue;
    }

    // Route content based on current mode, keeping typed line verbatim
    if (mode === 'furtherStudy') {
      furtherStudyItems.push(lineRightTrimmed);
      continue;
    }

    if (mode === 'prayer') {
      prayerLines.push(lineRightTrimmed);
      continue;
    }

    if (mode === 'header') {
      if (isFellowshipBanner(cleaned)) {
        continue;
      }
      if (isSectionEmojiHeading(trimmed)) {
        mode = 'body';
        bodyLines.push(lineRightTrimmed);
        continue;
      }
      if (isSeriesLine(cleaned) && !seriesLabel) {
        seriesLabel = trimmed;
        continue;
      }
      if (isOrnamentalHeader(trimmed) || (!title && cleaned.length >= 2 && cleaned.length <= 140)) {
        headerLines.push(trimmed);
        continue;
      }
      if (cleaned.length > 75) {
        mode = 'body';
        bodyLines.push(lineRightTrimmed);
        continue;
      }
      headerLines.push(trimmed);
      continue;
    }

    // Body mode: preserve exact line as typed (no ## prefix injection, no whitespace normalization)
    bodyLines.push(lineRightTrimmed);
  }

  // Decide seriesLabel vs title from collected headerLines verbatim
  if (!title && headerLines.length > 0) {
    const firstClean = stripOrnaments(headerLines[0]);
    if (!seriesLabel && headerLines.length >= 2 && isSeriesLine(firstClean)) {
      seriesLabel = headerLines[0];
      title = headerLines[1];
      if (headerLines.length >= 3 && !scriptureQuote) {
        scriptureQuote = headerLines.slice(2).join('\n').trim();
      }
    } else {
      title = headerLines[0];
      if (headerLines.length >= 2 && !scriptureQuote) {
        const extra = headerLines.slice(1).join('\n').trim();
        if (extra.length > 0 && extra.length <= DEVOTION_LIMITS.SCRIPTURE_QUOTE_MAX) {
          scriptureQuote = extra;
        }
      }
    }
  }

  const cleanedBody = bodyLines.join('\n').replace(/^\n+|\n+$/g, '');
  const cleanedFurtherStudy = furtherStudyItems.join('\n').replace(/^\n+|\n+$/g, '');
  const cleanedPrayer = prayerLines.join('\n').replace(/^\n+|\n+$/g, '');

  return {
    seriesLabel: seriesLabel.slice(0, DEVOTION_LIMITS.SERIES_LABEL_MAX),
    title: title.slice(0, DEVOTION_LIMITS.TITLE_MAX),
    devotionDate: devotionDate.slice(0, DEVOTION_LIMITS.DEVOTION_DATE_MAX),
    scriptureRef: scriptureRef.slice(0, DEVOTION_LIMITS.SCRIPTURE_REF_MAX),
    scriptureQuote: scriptureQuote.slice(0, DEVOTION_LIMITS.SCRIPTURE_QUOTE_MAX),
    body: cleanedBody.slice(0, DEVOTION_LIMITS.BODY_MAX),
    furtherStudy: cleanedFurtherStudy.slice(0, DEVOTION_LIMITS.FURTHER_STUDY_MAX),
    prayerPoint: cleanedPrayer.slice(0, DEVOTION_LIMITS.PRAYER_POINT_MAX),
    author: (author || FELLOWSHIP_META.leader).slice(0, DEVOTION_LIMITS.AUTHOR_MAX),
  };
}

/**
 * Checks whether an older stored devotion still contains system-inserted Markdown `## `
 * section markers added by the previous importer.
 */
export function hasLegacyHeadingMarkers(body: string | undefined): boolean {
  if (!body) return false;
  return /^[ \t]*##\s+/m.test(body);
}

/**
 * Removes legacy system-inserted `## ` heading prefixes from stored devotion text
 * while keeping every typed word, line break, and character unchanged.
 */
export function stripLegacyHeadingMarkers(body: string): string {
  return body.replace(/^([ \t]*)##[ \t]+/gm, '$1');
}

/**
 * Splits a devotion body into sections while preserving exact typed line breaks.
 */
export function parseDevotionSections(body: string): DevotionSection[] {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const sections: DevotionSection[] = [];
  let current: DevotionSection = { heading: null, paragraphs: [] };
  let buffer: string[] = [];

  const flushParagraph = () => {
    const text = buffer.join('\n').replace(/^\n+|\n+$/g, '');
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
    const lineRightTrimmed = preserveTypedLine(rawLine);
    const trimmed = lineRightTrimmed.trim();

    if (!trimmed) {
      flushParagraph();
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

    buffer.push(lineRightTrimmed);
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
