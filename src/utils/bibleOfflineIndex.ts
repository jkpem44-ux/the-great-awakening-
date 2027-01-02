import { BIBLE_TOPICS, matchBibleTopics } from '../data/bibleTopics';
import { DAILY_VERSES } from '../data/dailyVerses';
import { SCRIPTURE_CARDS } from '../data/faithGrowthData';
import {
  getBookMeta,
  parseScriptureReference,
  type KjvBookMeta,
} from '../data/kjvBooks';
import type {
  BibleBookSection,
  BibleSearchHit,
  CrossReferenceItem,
  StudyNoteEntry,
} from './bibleService';

interface BundledVerseRecord {
  book: string;
  chapter: number;
  verse: number;
  endVerse?: number;
  ref: string;
  text: string;
  theme: string;
  sourceKind: 'daily' | 'card' | 'topic';
  lowerText: string;
}

let cachedBundledRecords: BundledVerseRecord[] | null = null;

function getBookSectionLocal(bookNum: number): BibleBookSection {
  if (bookNum <= 5) return 'Law';
  if (bookNum <= 17) return 'History';
  if (bookNum <= 22) return 'Wisdom & Poetry';
  if (bookNum <= 39) return 'Prophets';
  if (bookNum <= 44) return 'Gospels & Acts';
  if (bookNum <= 65) return 'Epistles';
  return 'Revelation';
}

const SECTION_DESCRIPTIONS: Record<BibleBookSection, string> = {
  Law: 'Part of the Pentateuch (Law of Moses), laying the foundation of creation, covenant, redemption, and God’s holy calling for His people.',
  History: 'Historical narrative showing God’s faithfulness, mercy, discipline, and covenant promises across generations of Israel.',
  'Wisdom & Poetry': 'Worship, prayer, honest lament, and practical godly wisdom written to anchor the heart in every season.',
  Prophets: 'Prophetic calls to repentance, revival, justice, and hope pointing forward to the Messiah and the outpouring of the Spirit.',
  'Gospels & Acts': 'Eyewitness accounts of the life, teaching, cross, and resurrection of Jesus Christ, followed by the birth and mission of the Spirit-filled Church.',
  Epistles: 'Apostolic letters teaching sound doctrine, grace, holiness, spiritual gifts, and faithful Christian living in community.',
  Revelation: 'Apocalyptic prophecy unveiling Christ’s ultimate victory, the new heaven and new earth, and hope for persevering believers.',
};

const SYNONYM_MAP: Record<string, string[]> = {
  worry: ['anxious', 'careful', 'burden', 'peace', 'fear', 'troubled'],
  worried: ['anxious', 'careful', 'burden', 'peace', 'fear'],
  anxiety: ['anxious', 'careful', 'peace', 'prayer', 'burden'],
  anxious: ['careful', 'peace', 'prayer', 'worry', 'burden'],
  stress: ['rest', 'peace', 'weary', 'burden', 'yoke'],
  stressed: ['rest', 'peace', 'weary', 'burden'],
  tired: ['weary', 'faint', 'rest', 'strength', 'heavy'],
  exhausted: ['weary', 'faint', 'rest', 'strength'],
  sad: ['mourn', 'comfort', 'brokenhearted', 'tears', 'weep', 'joy'],
  depressed: ['brokenhearted', 'hope', 'comfort', 'cast', 'down', 'peace'],
  lonely: ['with thee', 'forsake', 'near', 'never leave', 'refuge'],
  alone: ['with thee', 'forsake', 'near', 'refuge'],
  scared: ['fear', 'afraid', 'courage', 'dismayed', 'refuge'],
  afraid: ['fear', 'courage', 'dismayed', 'trust', 'peace'],
  fear: ['afraid', 'dismayed', 'courage', 'bold', 'refuge'],
  money: ['supply', 'need', 'want', 'riches', 'shepherd', 'bless'],
  debt: ['supply', 'need', 'provide', 'bless', 'borrow'],
  job: ['work', 'diligent', 'labor', 'prosper', 'heartily'],
  sick: ['heal', 'stripes', 'diseases', 'restore', 'health'],
  sickness: ['heal', 'stripes', 'diseases', 'restore', 'health'],
  healing: ['heal', 'healed', 'stripes', 'diseases', 'health'],
  forgive: ['forgiveness', 'iniquities', 'transgressions', 'mercy', 'confess', 'cleanse'],
  forgiveness: ['forgive', 'mercy', 'iniquities', 'confess', 'pardon'],
  guilt: ['condemnation', 'forgive', 'cleanse', 'mercy', 'confess'],
  angry: ['wrath', 'anger', 'gentle', 'slow', 'peace'],
  anger: ['wrath', 'gentle', 'slow', 'meek'],
  protect: ['refuge', 'fortress', 'wings', 'shield', 'keep', 'weapon', 'armor'],
  protection: ['refuge', 'fortress', 'wings', 'shield', 'keep', 'deliver'],
  safe: ['refuge', 'tower', 'keep', 'fortress', 'wings'],
  revival: ['spirit', 'pour out', 'revive', 'heal', 'land', 'fire', 'arise'],
  awakening: ['arise', 'shine', 'spirit', 'revive', 'light'],
  holy: ['spirit', 'ghost', 'pure', 'clean', 'sanctify'],
  wisdom: ['understanding', 'knowledge', 'direct', 'path', 'lamp', 'ask'],
  guidance: ['direct', 'path', 'lamp', 'light', 'lead', 'instruct'],
  purpose: ['called', 'plans', 'good', 'workmanship', 'creation'],
  faith: ['believe', 'trust', 'hope', 'evidence', 'unseen', 'doubt'],
  hope: ['future', 'expected', 'joy', 'wait', 'renew', 'eternal'],
  pray: ['prayer', 'call', 'ask', 'seek', 'knock', 'supplication'],
  prayer: ['pray', 'call', 'ask', 'seek', 'supplication', 'answer'],
  praise: ['worship', 'thanks', 'rejoice', 'bless', 'sing', 'exalt'],
  love: ['charity', 'kind', 'patient', 'beloved', 'heart'],
  church: ['gathered', 'fellowship', 'unity', 'brethren', 'body'],
  grace: ['mercy', 'saved', 'sufficient', 'gift', 'faith'],
};

const STOP_WORDS_LOCAL = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'has', 'had', 'are', 'was', 'were',
  'what', 'when', 'where', 'which', 'how', 'why', 'who', 'whom', 'about', 'into', 'onto', 'upon',
  'your', 'yours', 'you', 'our', 'ours', 'their', 'his', 'her', 'its', 'can', 'will', 'would',
  'should', 'could', 'shall', 'does', 'did', 'not', 'but', 'all', 'any', 'some', 'more', 'very',
  'unto', 'thee', 'thou', 'thy', 'thine', 'ye', 'also', 'there', 'then', 'than', 'been', 'being',
  'said', 'say', 'says', 'hath', 'doth', 'lord', 'god', 'jesus', 'christ',
]);

function lightStem(word: string): string {
  const w = word.toLowerCase();
  if (w.length <= 4) return w;
  if (w.endsWith('ness')) return w.slice(0, -4);
  if (w.endsWith('ment')) return w.slice(0, -4);
  if (w.endsWith('tion')) return w.slice(0, -3);
  if (w.endsWith('ing')) return w.slice(0, -3);
  if (w.endsWith('ied')) return `${w.slice(0, -3)}y`;
  if (w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.endsWith('ers')) return w.slice(0, -3);
  if (w.endsWith('ed')) return w.slice(0, -2);
  if (w.endsWith('es')) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

export function expandOfflineSearchTerms(rawTerms: string[]): string[] {
  const expanded = new Set<string>();
  for (const t of rawTerms) {
    const clean = t.toLowerCase().trim();
    if (clean.length < 2) continue;
    expanded.add(clean);
    const stem = lightStem(clean);
    if (stem.length >= 3) expanded.add(stem);
    const syns = SYNONYM_MAP[clean] ?? SYNONYM_MAP[stem];
    if (syns) {
      for (const s of syns.slice(0, 4)) expanded.add(s);
    }
  }
  return Array.from(expanded);
}

function getBundledRecords(): BundledVerseRecord[] {
  if (cachedBundledRecords) return cachedBundledRecords;
  const records: BundledVerseRecord[] = [];
  const seen = new Set<string>();

  for (const dv of DAILY_VERSES) {
    const parsed = parseScriptureReference(dv.ref);
    if (!parsed || !parsed.verse) continue;
    const key = `${parsed.book}|${parsed.chapter}|${parsed.verse}`;
    if (seen.has(key)) continue;
    seen.add(key);
    records.push({
      book: parsed.book,
      chapter: parsed.chapter,
      verse: parsed.verse,
      endVerse: parsed.endVerse,
      ref: dv.ref,
      text: dv.text,
      theme: dv.theme,
      sourceKind: 'daily',
      lowerText: `${dv.text} ${dv.theme} ${dv.ref}`.toLowerCase(),
    });
  }

  for (const card of SCRIPTURE_CARDS) {
    const parsed = parseScriptureReference(card.reference);
    if (!parsed || !parsed.verse) continue;
    const key = `${parsed.book}|${parsed.chapter}|${parsed.verse}`;
    if (seen.has(key)) continue;
    seen.add(key);
    records.push({
      book: parsed.book,
      chapter: parsed.chapter,
      verse: parsed.verse,
      endVerse: parsed.endVerse,
      ref: card.reference,
      text: card.verse,
      theme: card.theme,
      sourceKind: 'card',
      lowerText: `${card.verse} ${card.title} ${card.theme} ${card.reflection}`.toLowerCase(),
    });
  }

  for (const topic of BIBLE_TOPICS) {
    for (const p of topic.passages) {
      const key = `${p.book}|${p.chapter}|${p.verse}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const label = p.endVerse
        ? `${p.book} ${p.chapter}:${p.verse}–${p.endVerse}`
        : `${p.book} ${p.chapter}:${p.verse}`;
      records.push({
        book: p.book,
        chapter: p.chapter,
        verse: p.verse,
        endVerse: p.endVerse,
        ref: label,
        text: p.summary,
        theme: topic.title,
        sourceKind: 'topic',
        lowerText: `${p.summary} ${topic.title} ${topic.keywords.join(' ')}`.toLowerCase(),
      });
    }
  }

  cachedBundledRecords = records;
  return records;
}

/**
 * Looks up a bundled offline verse snippet (366 Daily Verses, Scripture Cards, or Topic summaries)
 * when a chapter hasn't been downloaded yet and the device is offline.
 */
export function findBundledVerseText(
  bookName: string,
  chapter: number,
  verse: number,
  endVerse?: number
): { text: string; isSummary: boolean } | null {
  const records = getBundledRecords();
  const exact = records.find(
    (r) => r.book === bookName && r.chapter === chapter && r.verse === verse
  );
  if (exact) {
    return { text: exact.text, isSummary: exact.sourceKind === 'topic' };
  }
  const containingRange = records.find(
    (r) =>
      r.book === bookName &&
      r.chapter === chapter &&
      r.endVerse !== undefined &&
      verse >= r.verse &&
      verse <= r.endVerse
  );
  if (containingRange) {
    return { text: containingRange.text, isSummary: containingRange.sourceKind === 'topic' };
  }
  if (endVerse && endVerse > verse) {
    const overlapping = records.find(
      (r) =>
        r.book === bookName &&
        r.chapter === chapter &&
        r.verse >= verse &&
        r.verse <= endVerse
    );
    if (overlapping) {
      return { text: overlapping.text, isSummary: overlapping.sourceKind === 'topic' };
    }
  }
  return null;
}

/**
 * Searches the always-bundled offline core Bible index (366 Daily Verses, Scripture Cards,
 * and 28 curated Topics) with whole-word, stemming, and synonym-aware matching.
 */
export function searchBundledBibleIndex(
  rawQuery: string,
  contentTerms: string[],
  topicRefs: Set<string>
): BibleSearchHit[] {
  const qLower = rawQuery.trim().toLowerCase();
  if (qLower.length < 2) return [];
  const baseTerms = contentTerms.length > 0 ? contentTerms : [qLower];
  const expanded = expandOfflineSearchTerms(baseTerms);
  const records = getBundledRecords();
  const scored: Array<{ hit: BibleSearchHit; score: number }> = [];

  const cleanQuery = qLower.replace(/[“”"'?!.,;:()]/g, ' ').replace(/\s+/g, ' ').trim();
  const phraseRe =
    cleanQuery.length >= 3 ? new RegExp(`\\b${escapeRe(cleanQuery)}\\b`, 'i') : null;

  for (const r of records) {
    let score = 0;
    let matchedBase = 0;
    if (phraseRe && phraseRe.test(r.lowerText)) {
      score += 180;
    }
    for (const t of baseTerms) {
      if (t.length < 2) continue;
      if (new RegExp(`\\b${escapeRe(t)}\\b`, 'i').test(r.lowerText)) {
        score += 60;
        matchedBase += 1;
      } else if (t.length >= 4 && new RegExp(`\\b${escapeRe(t)}[a-z]{0,4}\\b`, 'i').test(r.lowerText)) {
        score += 34;
        matchedBase += 1;
      }
    }
    if (baseTerms.length >= 2 && matchedBase === baseTerms.length) {
      score += 90;
    }
    for (const e of expanded) {
      if (baseTerms.includes(e) || e.length < 3) continue;
      if (new RegExp(`\\b${escapeRe(e)}\\b`, 'i').test(r.lowerText)) score += 18;
    }
    if (topicRefs.has(`${r.book} ${r.chapter}:${r.verse}`)) score += 45;
    if (r.sourceKind === 'daily' || r.sourceKind === 'card') score += 8;

    if (score >= 18) {
      scored.push({
        score,
        hit: {
          book: r.book,
          chapter: r.chapter,
          verse: r.verse,
          endVerse: r.endVerse,
          ref: r.ref,
          text: r.sourceKind === 'topic' ? `Summary: ${r.text}` : r.text,
          translation: r.sourceKind === 'topic' ? 'TOPIC' : 'KJV (Offline)',
          source: r.sourceKind === 'topic' ? 'topic' : 'search',
          topicTitle: r.theme,
        },
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 60)
    .map((s) => s.hit);
}

function escapeRe(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractKeyTermsFromText(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS_LOCAL.has(w));
  const counts = new Map<string, number>();
  for (const w of words) {
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([w]) => w);
}

/**
 * Generates high-relevance offline cross-references when the device is offline and OpenBible
 * cross-references haven't been downloaded for this chapter yet.
 * Combines curated Bible topic links, bundled Daily Verses, and keyword overlap.
 */
export function buildOfflineCrossReferences(
  bookMeta: KjvBookMeta,
  chapter: number,
  chapterVerses: Array<{ verse: number; text: string }> = []
): Map<number, CrossReferenceItem[]> {
  const map = new Map<number, CrossReferenceItem[]>();
  const records = getBundledRecords();

  // 1. Direct topic links for passages belonging to this chapter
  for (const topic of BIBLE_TOPICS) {
    const matchesInChapter = topic.passages.filter(
      (p) => p.book === bookMeta.name && p.chapter === chapter
    );
    if (matchesInChapter.length === 0) continue;
    for (const src of matchesInChapter) {
      const existing = map.get(src.verse) ?? [];
      for (const peer of topic.passages) {
        if (peer.book === bookMeta.name && peer.chapter === chapter && peer.verse === src.verse) {
          continue;
        }
        const meta = getBookMeta(peer.book);
        if (!meta) continue;
        const refLabel = peer.endVerse
          ? `${meta.name} ${peer.chapter}:${peer.verse}–${peer.endVerse}`
          : `${meta.name} ${peer.chapter}:${peer.verse}`;
        if (existing.some((e) => e.ref === refLabel)) continue;
        existing.push({
          book: meta.name,
          chapter: peer.chapter,
          verse: peer.verse,
          endVerse: peer.endVerse,
          ref: refLabel,
          score: 185,
          testament: meta.testament,
          section: getBookSectionLocal(meta.num),
          isSameBook: meta.name === bookMeta.name,
          strength: 'strong',
        });
      }
      if (existing.length > 0) map.set(src.verse, existing);
    }
  }

  // 2. Keyword-matched links from bundled Daily Verses & Scripture Cards for chapter verses
  const sampleVerses = chapterVerses.slice(0, 30);
  for (const v of sampleVerses) {
    if ((map.get(v.verse)?.length ?? 0) >= 5) continue;
    const terms = extractKeyTermsFromText(v.text);
    if (terms.length === 0) continue;
    const stems = terms.map(lightStem);
    const list = map.get(v.verse) ?? [];
    const seen = new Set(list.map((i) => `${i.book}|${i.chapter}|${i.verse}`));

    const candidates: Array<{ item: CrossReferenceItem; score: number }> = [];
    for (const r of records) {
      if (r.book === bookMeta.name && r.chapter === chapter && r.verse === v.verse) continue;
      const k = `${r.book}|${r.chapter}|${r.verse}`;
      if (seen.has(k)) continue;
      let score = 0;
      for (let i = 0; i < terms.length; i += 1) {
        if (r.lowerText.includes(terms[i])) score += 38;
        else if (stems[i].length >= 4 && r.lowerText.includes(stems[i])) score += 18;
      }
      if (score < 38) continue;
      const meta = getBookMeta(r.book);
      if (!meta) continue;
      candidates.push({
        score,
        item: {
          book: meta.name,
          chapter: r.chapter,
          verse: r.verse,
          endVerse: r.endVerse,
          ref: r.ref,
          score,
          testament: meta.testament,
          section: getBookSectionLocal(meta.num),
          isSameBook: meta.name === bookMeta.name,
          strength: score >= 110 ? 'strong' : score >= 70 ? 'moderate' : 'broader',
        },
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    for (const c of candidates.slice(0, 6 - list.length)) {
      list.push(c.item);
    }
    if (list.length > 0) map.set(v.verse, list);
  }

  // 3. Always attach at least one curated anchor group to verse 1 when chapter isn't cached yet
  if (map.size === 0) {
    const section = getBookSectionLocal(bookMeta.num);
    const matchedTopics = matchBibleTopics(section);
    const pool = matchedTopics.length > 0 ? matchedTopics : BIBLE_TOPICS.slice(0, 2);
    const fallbackRefs: CrossReferenceItem[] = [];
    for (const t of pool) {
      for (const p of t.passages.slice(0, 3)) {
        const meta = getBookMeta(p.book);
        if (!meta) continue;
        if (meta.name === bookMeta.name && p.chapter === chapter) continue;
        const refLabel = p.endVerse
          ? `${meta.name} ${p.chapter}:${p.verse}–${p.endVerse}`
          : `${meta.name} ${p.chapter}:${p.verse}`;
        if (fallbackRefs.some((f) => f.ref === refLabel)) continue;
        fallbackRefs.push({
          book: meta.name,
          chapter: p.chapter,
          verse: p.verse,
          endVerse: p.endVerse,
          ref: refLabel,
          score: 95,
          testament: meta.testament,
          section: getBookSectionLocal(meta.num),
          isSameBook: meta.name === bookMeta.name,
          strength: 'moderate',
        });
      }
    }
    if (fallbackRefs.length > 0) {
      map.set(1, fallbackRefs.slice(0, 6));
    }
  }

  return map;
}

/**
 * Generates a structured, genuinely helpful offline Study Guide whenever the full online
 * commentary edition hasn't been cached on this device yet.
 */
export function buildOfflineStudyGuide(
  commentaryShortName: string,
  bookMeta: KjvBookMeta,
  chapter: number,
  chapterVerses: Array<{ verse: number; text: string }> = []
): StudyNoteEntry[] {
  const section = getBookSectionLocal(bookMeta.num);
  const notes: StudyNoteEntry[] = [];

  // Overview note anchored at verse 1
  const fullText = chapterVerses.map((v) => v.text).join(' ');
  const keyThemes = fullText ? extractKeyTermsFromText(fullText).slice(0, 5) : [];
  const themeLine =
    keyThemes.length > 0
      ? `\n\nKey repeated themes in this chapter: ${keyThemes.join(', ')}.`
      : '';
  notes.push({
    verse: 1,
    text:
      `[Offline Study Guide · Connect once to download full ${commentaryShortName} notes]\n\n` +
      `${bookMeta.name} ${chapter} belongs to the ${section} (${bookMeta.testament === 'OT' ? 'Old Testament' : 'New Testament'}). ` +
      `${SECTION_DESCRIPTIONS[section]}` +
      themeLine,
  });

  // Add curated topical insights for specific verses in this chapter
  const coveredVerses = new Set<number>([1]);
  for (const topic of BIBLE_TOPICS) {
    for (const p of topic.passages) {
      if (p.book === bookMeta.name && p.chapter === chapter) {
        const rangeLabel = p.endVerse ? `v.${p.verse}–${p.endVerse}` : `v.${p.verse}`;
        const existingIdx = notes.findIndex((n) => n.verse === p.verse);
        const insight = `• ${topic.title} (${rangeLabel}): ${p.summary}`;
        if (existingIdx >= 0) {
          notes[existingIdx] = {
            ...notes[existingIdx],
            text: `${notes[existingIdx].text}\n\n${insight}`,
          };
        } else {
          notes.push({ verse: p.verse, text: insight });
          coveredVerses.add(p.verse);
        }
      }
    }
  }

  // Add bundled Daily Verse themes & Scripture Card reflections matching this chapter
  for (const card of SCRIPTURE_CARDS) {
    const parsed = parseScriptureReference(card.reference);
    if (!parsed || parsed.book !== bookMeta.name || parsed.chapter !== chapter || !parsed.verse) {
      continue;
    }
    const existingIdx = notes.findIndex((n) => n.verse === parsed.verse);
    const reflection = `Devotional insight (${card.title}): ${card.reflection}`;
    if (existingIdx >= 0) {
      notes[existingIdx] = {
        ...notes[existingIdx],
        text: `${notes[existingIdx].text}\n\n${reflection}`,
      };
    } else if (!coveredVerses.has(parsed.verse)) {
      notes.push({ verse: parsed.verse, text: reflection });
      coveredVerses.add(parsed.verse);
    }
  }

  // Add a practical reflection prompt on the chapter's key verse if offline
  const midVerse = chapterVerses.length >= 6 ? chapterVerses[Math.floor(chapterVerses.length / 2)].verse : null;
  if (midVerse && !coveredVerses.has(midVerse)) {
    notes.push({
      verse: midVerse,
      text:
        `Study prompt (Offline): Read ${bookMeta.name} ${chapter}:${midVerse} slowly and ask:\n` +
        `1. What does this verse reveal about God’s character?\n` +
        `2. Is there a promise to claim, a command to obey, or a prayer to pray today?`,
    });
  }

  return notes.sort((a, b) => a.verse - b.verse);
}
