export interface BibleVersionConfig {
  id: string; // Uppercase short ID used in UI & local preferences
  shortName: string;
  name: string;
  styleNote: string;
  testamentScope?: 'ALL' | 'OT' | 'NT';
  helloaoId?: string;
  midvashSlug?: string;
  bibleApiSlug?: string;
  bollsCode?: string;
  hasLocalKjvFallback?: boolean;
}

/**
 * Curated list of copyright-free and openly licensed English Bible translations.
 * Commercial copyrighted editions (such as NASB, NAB, and RSV) are intentionally excluded.
 */
export const BIBLE_VERSIONS: BibleVersionConfig[] = [
  {
    id: 'KJV',
    shortName: 'KJV',
    name: 'King James Version',
    styleNote: 'Classic English (1769)',
    helloaoId: 'eng_kjv',
    midvashSlug: 'kjv',
    bibleApiSlug: 'kjv',
    bollsCode: 'KJV',
    hasLocalKjvFallback: true,
  },
  {
    id: 'BSB',
    shortName: 'BSB',
    name: 'Berean Standard Bible',
    styleNote: 'Clear, modern & accurate',
    helloaoId: 'BSB',
    midvashSlug: 'bsb',
    bollsCode: 'BSB',
  },
  {
    id: 'WEB',
    shortName: 'WEB',
    name: 'World English Bible',
    styleNote: 'Easy modern English',
    helloaoId: 'ENGWEBP',
    bibleApiSlug: 'web',
    bollsCode: 'WEB',
  },
  {
    id: 'WEBBE',
    shortName: 'WEBBE',
    name: 'World English Bible (British)',
    styleNote: 'Modern British English',
    helloaoId: 'eng_webpb',
  },
  {
    id: 'ASV',
    shortName: 'ASV',
    name: 'American Standard Version (1901)',
    styleNote: 'Word-for-word study classic',
    helloaoId: 'eng_asv',
    bibleApiSlug: 'asv',
    bollsCode: 'ASV',
  },
  {
    id: 'BBE',
    shortName: 'BBE',
    name: 'Bible in Basic English',
    styleNote: 'Simple everyday vocabulary',
    helloaoId: 'eng_bbe',
    midvashSlug: 'bbe',
    bibleApiSlug: 'bbe',
  },
  {
    id: 'YLT',
    shortName: 'YLT',
    name: "Young's Literal Translation",
    styleNote: 'Strictly literal Hebrew/Greek',
    helloaoId: 'eng_ylt',
    midvashSlug: 'ylt',
    bibleApiSlug: 'ylt',
    bollsCode: 'YLT',
  },
  {
    id: 'DARBY',
    shortName: 'DBY',
    name: 'Darby Translation',
    styleNote: 'Faithful literal study text',
    helloaoId: 'eng_dby',
    midvashSlug: 'darby',
    bibleApiSlug: 'darby',
  },
  {
    id: 'WEBSTER',
    shortName: 'WBS',
    name: "Webster's Bible (1833)",
    styleNote: "Noah Webster's English revision",
    helloaoId: 'eng_wbs',
  },
  {
    id: 'MSB',
    shortName: 'MSB',
    name: 'Majority Standard Bible',
    styleNote: 'Readable modern majority text',
    helloaoId: 'eng_msb',
  },
  {
    id: 'GNV',
    shortName: 'GNV',
    name: 'Geneva Bible (1599)',
    styleNote: 'Historic Reformation English',
    helloaoId: 'eng_gnv',
    midvashSlug: 'geneva1599',
    bollsCode: 'GNV',
  },
  {
    id: 'DRA',
    shortName: 'DRA',
    name: 'Douay-Rheims Bible (1899)',
    styleNote: 'Classic Vulgate English',
    helloaoId: 'eng_dra',
    midvashSlug: 'dra',
    bibleApiSlug: 'dra',
  },
  {
    id: 'CPDV',
    shortName: 'CPDV',
    name: 'Catholic Standard Free Edition',
    styleNote: 'Contemporary Vulgate rendering',
    midvashSlug: 'cpdv',
  },
  {
    id: 'RV',
    shortName: 'RV',
    name: 'Revised Version (1885)',
    styleNote: 'Traditional British revision',
    helloaoId: 'eng_rv5',
    midvashSlug: 'rv1885',
  },
  {
    id: 'WMB',
    shortName: 'WMB',
    name: 'World Messianic Bible',
    styleNote: 'Modern English with Hebrew names',
    helloaoId: 'eng_wmb',
    midvashSlug: 'wmb',
  },
  {
    id: 'FBV',
    shortName: 'FBV',
    name: 'Free Bible Version',
    styleNote: 'Warm contemporary English',
    helloaoId: 'eng_fbv',
    midvashSlug: 'fbv',
  },
  {
    id: 'LSV',
    shortName: 'LSV',
    name: 'Literal Standard Version',
    styleNote: 'Modern literal translation',
    helloaoId: 'eng_lsv',
    midvashSlug: 'lsv',
    bollsCode: 'LSV',
  },
  {
    id: 'ULB',
    shortName: 'ULB',
    name: 'Unlocked Literal Bible',
    styleNote: 'Clear literal study translation',
    helloaoId: 'eng_ulb',
  },
  {
    id: 'T4T',
    shortName: 'T4T',
    name: 'Translation for Translators',
    styleNote: 'Conversational meaning-based text',
    helloaoId: 'eng_t4t',
  },
  {
    id: 'WYC',
    shortName: 'WYC',
    name: "Wycliffe's Bible (Modern Spelling)",
    styleNote: 'Historic 14th-century English',
    helloaoId: 'eng_wyc2017',
  },
  {
    id: 'LXXE',
    shortName: 'LXXE',
    name: 'Brenton Septuagint (1851)',
    styleNote: 'Ancient Greek Old Testament',
    testamentScope: 'OT',
    bollsCode: 'LXXE',
  },
  {
    id: 'JPS',
    shortName: 'JPS',
    name: 'JPS Tanakh (1917)',
    styleNote: 'Jewish Publication Society (OT)',
    testamentScope: 'OT',
    helloaoId: 'eng_jps',
  },
  {
    id: 'LEB',
    shortName: 'LEB',
    name: 'Lexham English Bible',
    styleNote: 'Modern literal study favorite',
    helloaoId: 'eng_leb',
  },
  {
    id: 'NET',
    shortName: 'NET',
    name: 'NET Bible',
    styleNote: 'Scholarly modern study text',
    helloaoId: 'eng_net',
    bollsCode: 'NET',
  },
  {
    id: 'OJB',
    shortName: 'OJB',
    name: 'The Orthodox Jewish Bible',
    styleNote: 'Messianic Hebrew-English text',
    helloaoId: 'eng_ojb',
  },
  {
    id: 'EV',
    shortName: 'EV',
    name: 'Everyday Version',
    styleNote: 'Clear everyday modern English',
    helloaoId: 'eng_ev',
  },
  {
    id: 'KJVCP',
    shortName: 'KJVCP',
    name: 'KJV Cambridge Paragraph Bible',
    styleNote: 'Classic KJV in clean paragraphs',
    helloaoId: 'eng_cpb',
  },
  {
    id: 'ASVBT',
    shortName: 'ASVBT',
    name: 'ASV Byzantine Text',
    styleNote: 'ASV aligned with Byzantine text',
    helloaoId: 'eng_abt',
  },
  {
    id: 'AAB',
    shortName: 'AAB',
    name: 'Accessible Ancients Bible',
    styleNote: 'Readable ancient-style rendering',
    helloaoId: 'AAB',
  },
  {
    id: 'TNT',
    shortName: 'TNT',
    name: "Tyndale New Testament (1526)",
    styleNote: 'Historic Reformation NT English',
    testamentScope: 'NT',
    helloaoId: 'eng_tnt',
  },
  {
    id: 'EMTV',
    shortName: 'EMTV',
    name: 'English Majority Text Version',
    styleNote: 'Literal majority-text NT',
    testamentScope: 'NT',
    helloaoId: 'eng_emtv',
  },
  {
    id: 'ILT',
    shortName: 'ILT',
    name: 'Isaac Leeser Tanakh (1853)',
    styleNote: 'Historic English Hebrew Bible (OT)',
    testamentScope: 'OT',
    helloaoId: 'eng_lee',
  },
];

export const DEFAULT_BIBLE_VERSION_ID = 'KJV';

export function getBibleVersion(id: string | undefined | null): BibleVersionConfig {
  const upper = (id ?? '').trim().toUpperCase();
  return BIBLE_VERSIONS.find((v) => v.id === upper) ?? BIBLE_VERSIONS[0];
}

export type CommentaryScope = 'ALL' | 'OT' | 'NT' | 'GOSPELS' | 'GOSPELS_ACTS' | 'PSALMS';

export type CommentaryProvider = 'helloao' | 'getbible' | 'catena-db';

export interface StudyCommentaryConfig {
  id: string;
  shortName: string;
  name: string;
  description: string;
  scope?: CommentaryScope;
  provider?: CommentaryProvider;
  /** For `catena-db` entries, exact/substring author match (empty = all authors combined). */
  authorMatch?: string;
  /** Optional historical era & revered tradition badge for Early Church Fathers & historic doctors. */
  era?: string;
  traditionLabel?: 'Early Church Fathers' | 'Early Church Father' | 'Historic Doctor';
}

export const STUDY_COMMENTARIES: StudyCommentaryConfig[] = [
  {
    id: 'tyndale',
    shortName: 'Tyndale',
    name: 'Tyndale Open Study Notes',
    description: 'Clear modern Study Bible notes for everyday reading',
    scope: 'ALL',
  },
  {
    id: 'matthew-henry',
    shortName: 'Matthew Henry',
    name: 'Matthew Henry Commentary',
    description: 'Classic devotional & practical chapter insights',
    scope: 'ALL',
  },
  {
    id: 'mhc',
    shortName: 'Henry Complete',
    name: "Matthew Henry's Complete Commentary",
    description: 'Full 6-volume verse & chapter exposition with outlines (66 books)',
    scope: 'ALL',
    provider: 'getbible',
  },
  {
    id: 'mhcc',
    shortName: 'Henry Concise',
    name: "Matthew Henry's Concise Commentary",
    description: 'Crisp, practical devotional reflections on every passage',
    scope: 'ALL',
    provider: 'getbible',
  },
  {
    id: 'wesley',
    shortName: 'John Wesley',
    name: "John Wesley's Notes on the Bible",
    description: 'Concise, warm verse-by-verse pastoral notes across the whole Bible',
    scope: 'ALL',
    provider: 'getbible',
  },
  {
    id: 'jamieson-fausset-brown',
    shortName: 'JFB',
    name: 'Jamieson-Fausset-Brown Commentary',
    description: 'Concise verse-by-verse scholarly study notes',
    scope: 'ALL',
  },
  {
    id: 'john-gill',
    shortName: 'John Gill',
    name: "John Gill's Exposition",
    description: 'Exhaustive verse-by-verse historical & linguistic commentary',
    scope: 'ALL',
  },
  {
    id: 'adam-clarke',
    shortName: 'Adam Clarke',
    name: "Adam Clarke's Commentary",
    description: 'Deep historical & original-language notes',
    scope: 'ALL',
  },
  {
    id: 'geneva',
    shortName: 'Geneva',
    name: 'Geneva Study Bible Notes (1599)',
    description: 'Historic Reformation margin notes',
    scope: 'ALL',
  },
  {
    id: 'scofield',
    shortName: 'Scofield',
    name: 'Scofield Reference Notes (1917)',
    description: 'Classic Study Bible thematic & cross-topic notes',
    scope: 'ALL',
  },
  {
    id: 'dtn',
    shortName: 'Darby Notes',
    name: 'Darby Translation Notes',
    description: 'Concise original-text & word-level study notes',
    scope: 'ALL',
  },
  {
    id: 'tsk',
    shortName: 'TSK',
    name: 'Treasury of Scripture Knowledge',
    description: 'Classic cross-reference scripture study notes',
    scope: 'ALL',
  },
  {
    id: 'quotingpassages',
    shortName: 'OT Quotes',
    name: 'Scripture Quoting Scripture',
    description: 'Tracks quotations and echoes across Old & New Testaments',
    scope: 'ALL',
  },
  {
    id: 'calvincommentaries',
    shortName: 'Calvin (Full)',
    name: "Calvin's Collected Commentaries",
    description: 'Verse-by-verse Reformation exposition across 48 Bible books',
    scope: 'ALL',
  },
  {
    id: 'john-calvin',
    shortName: 'Calvin',
    name: "John Calvin's Commentaries",
    description: 'Classic Reformation theological & expository notes',
    scope: 'ALL',
  },
  {
    id: 'luther',
    shortName: 'Luther',
    name: "Luther's Selected Commentaries",
    description: 'Historic Reformation insights on selected Bible passages',
    scope: 'ALL',
  },
  {
    id: 'keil-delitzsch',
    shortName: 'Keil & Delitzsch',
    name: 'Keil & Delitzsch Old Testament',
    description: 'Renowned scholarly Old Testament Hebrew commentary',
    scope: 'OT',
  },
  {
    id: 'barnes',
    shortName: 'Barnes',
    name: "Barnes' New Testament Notes",
    description: 'Clear, practical verse-by-verse New Testament exposition',
    scope: 'NT',
  },
  {
    id: 'burkitt',
    shortName: 'Burkitt',
    name: "Burkitt's Expository Notes",
    description: 'Pastoral & devotional New Testament study notes',
    scope: 'NT',
  },
  {
    id: 'pnt',
    shortName: "People's NT",
    name: "The People's New Testament",
    description: 'Plain-language verse-by-verse New Testament notes',
    scope: 'NT',
  },
  {
    id: 'abbott',
    shortName: 'Abbott NT',
    name: 'Illustrated New Testament',
    description: 'Accessible background & application notes for the NT',
    scope: 'NT',
  },
  {
    id: 'family',
    shortName: 'Family NT',
    name: 'Family Bible Notes',
    description: 'Brief devotional reflections for everyday household study',
    scope: 'NT',
  },
  {
    id: 'tfg',
    shortName: 'Fourfold Gospel',
    name: 'Fourfold Gospel & Acts',
    description: 'Harmonized study of the Gospels and early Church',
    scope: 'GOSPELS_ACTS',
  },
  {
    id: 'catena',
    shortName: 'Catena Aurea',
    name: 'Catena Aurea (Thomas Aquinas)',
    description: 'Early Church Fathers commentary on the four Gospels',
    scope: 'GOSPELS',
  },
  {
    id: 'lightfoot',
    shortName: 'Lightfoot',
    name: 'John Lightfoot Gospel Commentary',
    description: 'First-century Jewish historical context on the Gospels',
    scope: 'GOSPELS',
  },
  {
    id: 'tdavid',
    shortName: 'Spurgeon',
    name: "C. H. Spurgeon's Treasury of David",
    description: 'Classic devotional exposition & insights on the Psalms',
    scope: 'PSALMS',
    provider: 'getbible',
  },
  {
    id: 'spurious',
    shortName: 'Tischendorf',
    name: "Tischendorf's Textual Notes (GNT)",
    description: 'Manuscript & textual variant notes across 19 New Testament books',
    scope: 'NT',
    provider: 'getbible',
  },
  {
    id: 'church-fathers',
    shortName: 'Church Fathers',
    name: 'Early Church Fathers Collection',
    description: 'Over 100 Church Fathers & historic theologians (AD 100–1700)',
    scope: 'ALL',
    provider: 'catena-db',
    era: 'AD 100–1700',
    traditionLabel: 'Early Church Fathers',
  },
  {
    id: 'augustine',
    shortName: 'Augustine',
    name: 'Augustine of Hippo',
    description: 'Classic theological & spiritual exposition across OT and NT',
    scope: 'ALL',
    provider: 'catena-db',
    authorMatch: 'augustine',
    era: 'AD 430',
    traditionLabel: 'Early Church Father',
  },
  {
    id: 'chrysostom',
    shortName: 'Chrysostom',
    name: 'John Chrysostom',
    description: '"Golden-Mouthed" preacher & greatest early biblical expositor',
    scope: 'ALL',
    provider: 'catena-db',
    authorMatch: 'chrysostom',
    era: 'AD 407',
    traditionLabel: 'Early Church Father',
  },
  {
    id: 'jerome',
    shortName: 'Jerome',
    name: 'Jerome',
    description: 'Translator of the Latin Vulgate & renowned OT/NT scholar',
    scope: 'ALL',
    provider: 'catena-db',
    authorMatch: 'jerome',
    era: 'AD 420',
    traditionLabel: 'Early Church Father',
  },
  {
    id: 'cyril-alexandria',
    shortName: 'Cyril',
    name: 'Cyril of Alexandria',
    description: 'Monumental early Church theology on the Gospels & Epistles',
    scope: 'ALL',
    provider: 'catena-db',
    authorMatch: 'cyril of alexandria',
    era: 'AD 444',
    traditionLabel: 'Early Church Father',
  },
  {
    id: 'aquinas',
    shortName: 'Aquinas',
    name: 'Thomas Aquinas',
    description: 'Classic medieval theological & doctrinal Bible exposition',
    scope: 'ALL',
    provider: 'catena-db',
    authorMatch: 'thomas aquinas',
    era: 'AD 1274',
    traditionLabel: 'Historic Doctor',
  },
  {
    id: 'basil',
    shortName: 'Basil',
    name: 'Basil the Great',
    description: 'Cappadocian Father famed for creation, Psalms & moral teaching',
    scope: 'ALL',
    provider: 'catena-db',
    authorMatch: 'basil the great',
    era: 'AD 379',
    traditionLabel: 'Early Church Father',
  },
  {
    id: 'gregory-nyssa',
    shortName: 'Gregory of Nyssa',
    name: 'Gregory of Nyssa',
    description: 'Deep contemplative & theological insights from the Cappadocian Fathers',
    scope: 'ALL',
    provider: 'catena-db',
    authorMatch: 'gregory of nyssa',
    era: 'AD 395',
    traditionLabel: 'Early Church Father',
  },
  {
    id: 'bede',
    shortName: 'Venerable Bede',
    name: 'Venerable Bede',
    description: 'Renowned early English Bible scholar & Church historian',
    scope: 'ALL',
    provider: 'catena-db',
    authorMatch: 'bede',
    era: 'AD 735',
    traditionLabel: 'Early Church Father',
  },
  {
    id: 'ambrosiaster',
    shortName: 'Ambrosiaster',
    name: 'Ambrosiaster',
    description: 'Classic early verse-by-verse commentary on Paul’s Epistles',
    scope: 'NT',
    provider: 'catena-db',
    authorMatch: 'ambrosiaster',
    era: 'AD 384',
    traditionLabel: 'Early Church Father',
  },
  {
    id: 'clement-alexandria',
    shortName: 'Clement',
    name: 'Clement of Alexandria',
    description: 'Early Christian wisdom & philosophical Scripture reflections',
    scope: 'ALL',
    provider: 'catena-db',
    authorMatch: 'clement',
    era: 'AD 215',
    traditionLabel: 'Early Church Father',
  },
  {
    id: 'haydock',
    shortName: 'Haydock',
    name: 'George Leo Haydock Commentary',
    description: 'Comprehensive traditional verse-by-verse Bible annotations',
    scope: 'ALL',
    provider: 'catena-db',
    authorMatch: 'haydock',
    era: '1849',
    traditionLabel: 'Historic Doctor',
  },
  {
    id: 'lapide',
    shortName: 'Cornelius a Lapide',
    name: 'Cornelius a Lapide',
    description: 'Classic encyclopedic commentary drawing on the Church Fathers',
    scope: 'ALL',
    provider: 'catena-db',
    authorMatch: 'lapide',
    era: '1637',
    traditionLabel: 'Historic Doctor',
  },
  {
    id: 'challoner',
    shortName: 'Challoner',
    name: 'Richard Challoner Notes',
    description: 'Concise whole-Bible historical & doctrinal study annotations',
    scope: 'ALL',
    provider: 'catena-db',
    authorMatch: 'challoner',
    era: '1752',
    traditionLabel: 'Historic Doctor',
  },
];

export const DEFAULT_STUDY_COMMENTARY_ID = 'tyndale';

export function isChurchFatherCommentary(commentary: StudyCommentaryConfig): boolean {
  return commentary.provider === 'catena-db' || Boolean(commentary.traditionLabel);
}

export function getCommentaryTraditionBadge(commentary: StudyCommentaryConfig): string | null {
  if (!commentary.traditionLabel) return null;
  return commentary.era
    ? `${commentary.traditionLabel} · ${commentary.era}`
    : commentary.traditionLabel;
}

export function getStudyCommentary(id: string | undefined | null): StudyCommentaryConfig {
  const lower = (id ?? '').trim().toLowerCase();
  return STUDY_COMMENTARIES.find((c) => c.id === lower) ?? STUDY_COMMENTARIES[0];
}

export function isCommentaryApplicableToBook(
  commentary: StudyCommentaryConfig,
  bookNum: number
): boolean {
  const scope = commentary.scope ?? 'ALL';
  if (scope === 'ALL') return true;
  if (scope === 'OT') return bookNum >= 1 && bookNum <= 39;
  if (scope === 'NT') return bookNum >= 40 && bookNum <= 66;
  if (scope === 'GOSPELS') return bookNum >= 40 && bookNum <= 43;
  if (scope === 'GOSPELS_ACTS') return bookNum >= 40 && bookNum <= 44;
  if (scope === 'PSALMS') return bookNum === 19;
  return true;
}

export function getCommentaryScopeLabel(scope?: CommentaryScope): string {
  switch (scope) {
    case 'OT':
      return 'Old Testament';
    case 'NT':
      return 'New Testament';
    case 'GOSPELS':
      return 'Gospels';
    case 'GOSPELS_ACTS':
      return 'Gospels & Acts';
    case 'PSALMS':
      return 'Psalms';
    default:
      return 'Whole Bible';
  }
}
