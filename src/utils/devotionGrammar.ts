export interface GrammarFixSummary {
  label: string;
  count: number;
}

export interface ProofreadTextResult {
  text: string;
  totalChanges: number;
  changes: GrammarFixSummary[];
}

export interface DevotionProofreadFields {
  title: string;
  scriptureQuote: string;
  body: string;
  prayerPoint: string;
}

export interface DevotionProofreadResult {
  fields: DevotionProofreadFields;
  totalChanges: number;
  changes: GrammarFixSummary[];
  hasChanges: boolean;
}

/**
 * Unambiguous spelling & apostrophe corrections ONLY.
 * British / Ugandan spellings (armour, honour, favour, saviour, neutralised,
 * realise, recognise, centre, etc.) are intentionally preserved verbatim.
 */
const SAFE_WORD_FIXES: Record<string, string> = {
  // Missing apostrophes (unambiguous contractions only — skips well/ill/were/its/id)
  dont: "don't",
  cant: "can't",
  wont: "won't",
  isnt: "isn't",
  arent: "aren't",
  wasnt: "wasn't",
  werent: "weren't",
  didnt: "didn't",
  doesnt: "doesn't",
  couldnt: "couldn't",
  wouldnt: "wouldn't",
  shouldnt: "shouldn't",
  hasnt: "hasn't",
  havent: "haven't",
  havnt: "haven't",
  hadnt: "hadn't",
  youre: "you're",
  theyre: "they're",
  youve: "you've",
  weve: "we've",
  theyve: "they've",
  youll: "you'll",
  theyll: "they'll",
  theres: "there's",
  heres: "here's",
  wheres: "where's",
  thats: "that's",
  whats: "what's",
  im: "I'm",
  ive: "I've",

  // Common typos (keeps original word choice & exact meaning)
  teh: 'the',
  hte: 'the',
  adn: 'and',
  nad: 'and',
  taht: 'that',
  thta: 'that',
  wiht: 'with',
  witht: 'with',
  becuase: 'because',
  beacuse: 'because',
  becouse: 'because',
  recieve: 'receive',
  recieved: 'received',
  recieving: 'receiving',
  beleive: 'believe',
  beleived: 'believed',
  beleiver: 'believer',
  beleivers: 'believers',
  beleiving: 'believing',
  decieve: 'deceive',
  decieved: 'deceived',
  decieving: 'deceiving',
  acheive: 'achieve',
  achive: 'achieve',
  thier: 'their',
  freind: 'friend',
  freinds: 'friends',
  pepole: 'people',
  poeple: 'people',
  peopel: 'people',
  seperate: 'separate',
  seperated: 'separated',
  definately: 'definitely',
  definitly: 'definitely',
  untill: 'until',
  wich: 'which',
  whitch: 'which',
  occurence: 'occurrence',
  ocassion: 'occasion',
  occassion: 'occasion',
  begining: 'beginning',
  comitted: 'committed',
  commited: 'committed',
  embarass: 'embarrass',
  goverment: 'government',
  immediatly: 'immediately',
  knowlege: 'knowledge',
  neccessary: 'necessary',
  necesary: 'necessary',
  noticable: 'noticeable',
  oppertunity: 'opportunity',
  oportunity: 'opportunity',
  perserverance: 'perseverance',
  preperation: 'preparation',
  profecy: 'prophecy',
  pursueing: 'pursuing',
  realy: 'really',
  religon: 'religion',
  remmember: 'remember',
  remeber: 'remember',
  responsiblity: 'responsibility',
  righteousnes: 'righteousness',
  righteosness: 'righteousness',
  rigteousness: 'righteousness',
  salavation: 'salvation',
  salvtion: 'salvation',
  scipture: 'scripture',
  scripure: 'scripture',
  scrpture: 'scripture',
  spiritul: 'spiritual',
  spirtual: 'spiritual',
  strenght: 'strength',
  strenth: 'strength',
  strenghten: 'strengthen',
  succesful: 'successful',
  sucessful: 'successful',
  sucess: 'success',
  togehter: 'together',
  togther: 'together',
  tommorow: 'tomorrow',
  tomorow: 'tomorrow',
  truely: 'truly',
  understnd: 'understand',
  undestand: 'understand',
  writting: 'writing',
  worshp: 'worship',
  almigthy: 'almighty',
  alot: 'a lot',
  forgivness: 'forgiveness',
  bibel: 'Bible',
  baptisim: 'baptism',
  christain: 'Christian',
  christians: 'Christians',
  christianity: 'Christianity',
  christian: 'Christian',
  deciple: 'disciple',
  deciples: 'disciples',
  evangilist: 'evangelist',
  feallowship: 'fellowship',
  fellowshp: 'fellowship',
  heven: 'heaven',
  prayr: 'prayer',
  resurection: 'resurrection',
  sacrafice: 'sacrifice',
  santification: 'sanctification',
  sanctificaton: 'sanctification',
  testamony: 'testimony',
  testimoney: 'testimony',
  victorius: 'victorious',
  warfar: 'warfare',
  havr: 'have',
  effeicient: 'efficient',
};

const DUPLICATE_STOP_WORDS =
  /\b(the|a|an|to|of|in|on|at|for|and|or|is|are|was|were|be|been|have|has|had|that|this|we|you|he|she|it|they|our|your|his|her|their|will|shall|can|must|not|from|with|by)\s+\1\b/gi;

const AN_WORDS = new Set([
  'enemy',
  'attack',
  'attacks',
  'answer',
  'altar',
  'evil',
  'hour',
  'honour',
  'honor',
  'honest',
  'obligation',
  'upper',
  'example',
  'opportunity',
  'angel',
  'apostle',
  'armour',
  'armor',
  'image',
  'issue',
  'item',
  'effort',
  'end',
  'act',
  'arrow',
  'idea',
  'ordinary',
  'obedient',
  'authority',
  'evidence',
  'encounter',
  'offering',
  'atmosphere',
  'anchor',
  'understanding',
  'army',
  'open',
  'everlasting',
  'eternal',
  'inner',
  'important',
]);

const A_WORDS = new Set([
  'believer',
  'christian',
  'man',
  'woman',
  'child',
  'person',
  'spirit',
  'word',
  'life',
  'lifestyle',
  'devil',
  'weapon',
  'tool',
  'sword',
  'shield',
  'prayer',
  'war',
  'victory',
  'blessing',
  'promise',
  'miracle',
  'heart',
  'mind',
  'soul',
  'body',
  'church',
  'fellowship',
  'house',
  'home',
  'king',
  'kingdom',
  'lord',
  'god',
  'servant',
  'shepherd',
  'message',
  'sermon',
  'lesson',
  'day',
  'night',
  'year',
  'time',
  'place',
  'way',
  'truth',
  'path',
  'road',
  'light',
  'fire',
  'foundation',
  'sin',
  'sinner',
  'saint',
  'shield',
  'strong',
  'true',
  'new',
  'living',
  'faithful',
  'righteous',
]);

function matchCase(original: string, replacement: string): string {
  // Always keep "I" / "I'm" / "I've" and proper nouns like God/Jesus/Bible capitalized
  if (
    replacement.startsWith("I'") ||
    replacement === 'Bible' ||
    replacement === 'Christian' ||
    replacement === 'Christians' ||
    replacement === 'Christianity'
  ) {
    return replacement;
  }
  if (original === original.toUpperCase() && original.length > 1) {
    return replacement.toUpperCase();
  }
  if (original[0] === original[0].toUpperCase() && original[0] !== original[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function addCount(map: Map<string, number>, label: string, delta = 1): void {
  if (delta <= 0) return;
  map.set(label, (map.get(label) ?? 0) + delta);
}

/**
 * Lightly proofreads a single text line while strictly preserving the author's
 * words, meaning, British/Ugandan spellings, length, and tone.
 */
function proofreadLine(
  line: string,
  options: { isHeading: boolean; ensurePeriod: boolean },
  counts: Map<string, number>
): string {
  if (!line.trim()) return '';

  let next = line;

  // 1. Clean repeated horizontal spaces (never alters line breaks)
  const spaced = next.replace(/[ \t]{2,}/g, ' ').trim();
  if (spaced !== next.trim()) {
    addCount(counts, 'Extra spacing cleaned');
  }
  next = spaced;

  // 2. Fix spacing around punctuation without breaking Bible refs (6:10), decimals (1.5), or dates (15/12/2026)
  const punctBefore = next;
  next = next
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/([,;])([A-Za-z])/g, '$1 $2')
    .replace(/([a-zA-Z]{2,}):([A-Za-z])/g, '$1: $2')
    .replace(/([.!?])([A-Z][a-z])/g, '$1 $2');
  if (next !== punctBefore) {
    addCount(counts, 'Punctuation spacing fixed');
  }

  // 3. Fix "should of / could of / would of / must of" -> "have"
  next = next.replace(/\b(should|could|would|must)\s+of\b/gi, (_m, aux: string) => {
    addCount(counts, `${aux} of → ${aux} have`);
    return `${aux} have`;
  });

  // 4. Fix "in Jesus name" / "in Jesus mighty name"
  next = next.replace(/\bin\s+Jesus\s+(mighty\s+)?name\b/gi, (_m, mighty?: string) => {
    const exact = _m;
    const fixed = `in Jesus' ${mighty ? 'mighty ' : ''}name`;
    if (exact !== fixed) {
      addCount(counts, "Jesus name → Jesus' name");
    }
    return fixed;
  });

  // 5. Remove accidental consecutive duplicate function words ("the the" -> "the")
  next = next.replace(DUPLICATE_STOP_WORDS, (_m, word: string) => {
    addCount(counts, `Duplicate word "${word} ${word}" → "${word}"`);
    return word;
  });

  // 6. Safe spelling & contraction dictionary (exact token replacements)
  next = next.replace(/\b([A-Za-z]+)\b/g, (word) => {
    const lower = word.toLowerCase();
    const replacement = SAFE_WORD_FIXES[lower];
    if (!replacement) return word;
    const cased = matchCase(word, replacement);
    if (cased === word) return word;
    addCount(counts, `${word} → ${cased}`);
    return cased;
  });

  // 7. Standalone lowercase pronoun "i" -> "I" (and i'll / i'd / i'm / i've)
  next = next.replace(/(^|[\s(“"'(])i('(?:m|ve|ll|d))?(?=$|[\s.,!?;:)”"'’])/g, (_m, pre: string, tail = '') => {
    addCount(counts, `i${tail} → I${tail}`);
    return `${pre}I${tail}`;
  });

  // 8. Reverent capitalization (preserves "a god" / "false god" / "other gods")
  next = next.replace(/\b(god|jesus|christ|holy spirit|bible)\b/gi, (match, _g, offset: number, full: string) => {
    const lower = match.toLowerCase();
    if (lower === 'god') {
      const before = full.slice(Math.max(0, offset - 12), offset).toLowerCase();
      if (/\b(a|an|false|other|strange|pagan|no|their|my little)\s+$/.test(before)) {
        return match;
      }
      if (match !== 'God') {
        addCount(counts, `${match} → God`);
        return 'God';
      }
      return match;
    }
    const target =
      lower === 'jesus'
        ? 'Jesus'
        : lower === 'christ'
          ? 'Christ'
          : lower === 'bible'
            ? 'Bible'
            : 'Holy Spirit';
    if (match !== target) {
      addCount(counts, `${match} → ${target}`);
      return target;
    }
    return match;
  });

  // 9. Unambiguous a / an corrections
  next = next.replace(/\b([Aa]|[Aa]n)\s+([A-Za-z]+)\b/g, (whole, article: string, word: string) => {
    const artLower = article.toLowerCase();
    const wordLower = word.toLowerCase();
    if (artLower === 'a' && AN_WORDS.has(wordLower)) {
      const fixed = article === 'A' ? `An ${word}` : `an ${word}`;
      addCount(counts, `${whole} → ${fixed}`);
      return fixed;
    }
    if (artLower === 'an' && A_WORDS.has(wordLower)) {
      const fixed = article === 'An' ? `A ${word}` : `a ${word}`;
      addCount(counts, `${whole} → ${fixed}`);
      return fixed;
    }
    return whole;
  });

  // 10. Capitalize sentence starts (beginning of line & right after . ! ?)
  const beforeCap = next;
  next = next.replace(/^([“"'(]*)([a-z])/, (_m, lead: string, ch: string) => lead + ch.toUpperCase());
  next = next.replace(/([.!?]\s+[“"'(]*)([a-z])/g, (_m, lead: string, ch: string) => lead + ch.toUpperCase());
  if (next !== beforeCap) {
    addCount(counts, 'Sentence capitalization fixed');
  }

  // 11. Add missing final period on regular prose paragraphs (never on headings or short labels)
  if (
    options.ensurePeriod &&
    !options.isHeading &&
    next.length >= 16 &&
    /[A-Za-z0-9”"’')]$/.test(next) &&
    !/[.,!?;:…]$/.test(next) &&
    !/^([•\-*]|\d+[.)])\s+/.test(next)
  ) {
    next = `${next}.`;
    addCount(counts, 'Missing ending period added');
  }

  return next;
}

/**
 * Proofreads a full devotion text block while preserving `## Headings`,
 * blank paragraph breaks, preacher's exact words, and original length.
 */
export function proofreadDevotionText(
  rawText: string,
  options?: { ensureEndPeriods?: boolean }
): ProofreadTextResult {
  const ensureEndPeriods = options?.ensureEndPeriods ?? true;
  const counts = new Map<string, number>();

  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const fixedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('## ')) {
      const headingBody = trimmed.slice(3);
      return `## ${proofreadLine(headingBody, { isHeading: true, ensurePeriod: false }, counts)}`;
    }
    return proofreadLine(line, { isHeading: false, ensurePeriod: ensureEndPeriods }, counts);
  });

  const resultText = fixedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const changes = Array.from(counts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
  const totalChanges = changes.reduce((sum, item) => sum + item.count, 0);

  return {
    text: resultText,
    totalChanges,
    changes,
  };
}

/**
 * Proofreads all prose fields of a devotion (title, optional scripture quote,
 * teaching body, and closing prayer). Never alters dates, verse references,
 * series headers, or preacher names.
 */
export function proofreadDevotionFields(
  fields: DevotionProofreadFields
): DevotionProofreadResult {
  const counts = new Map<string, number>();

  const merge = (res: ProofreadTextResult) => {
    for (const c of res.changes) {
      addCount(counts, c.label, c.count);
    }
  };

  const titleRes = proofreadDevotionText(fields.title, { ensureEndPeriods: false });
  const quoteRes = fields.scriptureQuote.trim()
    ? proofreadDevotionText(fields.scriptureQuote, { ensureEndPeriods: false })
    : { text: fields.scriptureQuote, totalChanges: 0, changes: [] };
  const bodyRes = proofreadDevotionText(fields.body, { ensureEndPeriods: true });
  const prayerRes = proofreadDevotionText(fields.prayerPoint, { ensureEndPeriods: true });

  merge(titleRes);
  merge(quoteRes);
  merge(bodyRes);
  merge(prayerRes);

  const changes = Array.from(counts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
  const totalChanges = changes.reduce((sum, item) => sum + item.count, 0);

  return {
    fields: {
      title: titleRes.text,
      scriptureQuote: quoteRes.text,
      body: bodyRes.text,
      prayerPoint: prayerRes.text,
    },
    totalChanges,
    changes,
    hasChanges: totalChanges > 0,
  };
}

export function countWords(text: string): number {
  const cleaned = text.replace(/^#+\s*/gm, '').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}
