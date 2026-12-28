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

export interface StudyCommentaryConfig {
  id: string;
  shortName: string;
  name: string;
  description: string;
}

export const STUDY_COMMENTARIES: StudyCommentaryConfig[] = [
  {
    id: 'tyndale',
    shortName: 'Tyndale',
    name: 'Tyndale Open Study Notes',
    description: 'Clear modern Study Bible notes for everyday reading',
  },
  {
    id: 'matthew-henry',
    shortName: 'Matthew Henry',
    name: 'Matthew Henry Commentary',
    description: 'Classic devotional & practical chapter insights',
  },
  {
    id: 'jamieson-fausset-brown',
    shortName: 'JFB',
    name: 'Jamieson-Fausset-Brown Commentary',
    description: 'Concise verse-by-verse scholarly study notes',
  },
  {
    id: 'geneva',
    shortName: 'Geneva',
    name: 'Geneva Study Bible Notes (1599)',
    description: 'Historic Reformation margin notes',
  },
  {
    id: 'adam-clarke',
    shortName: 'Adam Clarke',
    name: "Adam Clarke's Commentary",
    description: 'Deep historical & original-language notes',
  },
];

export const DEFAULT_STUDY_COMMENTARY_ID = 'tyndale';

export function getStudyCommentary(id: string | undefined | null): StudyCommentaryConfig {
  const lower = (id ?? '').trim().toLowerCase();
  return STUDY_COMMENTARIES.find((c) => c.id === lower) ?? STUDY_COMMENTARIES[0];
}
