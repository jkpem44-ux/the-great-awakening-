export interface BibleVersionConfig {
  id: string; // Uppercase short ID used in UI & local preferences
  shortName: string;
  name: string;
  license: string;
  styleNote: string;
  helloaoId?: string;
  midvashSlug?: string;
  bibleApiSlug?: string;
  bollsCode?: string;
  hasLocalKjvFallback?: boolean;
}

/**
 * Curated list of copyright-free (Public Domain) and openly licensed (CC BY-SA 4.0)
 * English Bible translations — zero copyrighted commercial translations.
 */
export const BIBLE_VERSIONS: BibleVersionConfig[] = [
  {
    id: 'KJV',
    shortName: 'KJV',
    name: 'King James Version',
    license: 'Public Domain',
    styleNote: 'Classic poetic English (1769)',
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
    license: 'Public Domain',
    styleNote: 'Clear, modern & accurate',
    helloaoId: 'BSB',
    midvashSlug: 'bsb',
    bollsCode: 'BSB',
  },
  {
    id: 'WEB',
    shortName: 'WEB',
    name: 'World English Bible',
    license: 'Public Domain',
    styleNote: 'Easy modern English',
    helloaoId: 'ENGWEBP',
    bibleApiSlug: 'web',
    bollsCode: 'WEB',
  },
  {
    id: 'ASV',
    shortName: 'ASV',
    name: 'American Standard Version (1901)',
    license: 'Public Domain',
    styleNote: 'Word-for-word study classic',
    helloaoId: 'eng_asv',
    bibleApiSlug: 'asv',
    bollsCode: 'ASV',
  },
  {
    id: 'BBE',
    shortName: 'BBE',
    name: 'Bible in Basic English',
    license: 'Public Domain',
    styleNote: 'Simple everyday vocabulary',
    helloaoId: 'eng_bbe',
    midvashSlug: 'bbe',
    bibleApiSlug: 'bbe',
  },
  {
    id: 'YLT',
    shortName: 'YLT',
    name: "Young's Literal Translation",
    license: 'Public Domain',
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
    license: 'Public Domain',
    styleNote: 'Faithful literal study text',
    helloaoId: 'eng_dby',
    midvashSlug: 'darby',
    bibleApiSlug: 'darby',
  },
  {
    id: 'GNV',
    shortName: 'GNV',
    name: 'Geneva Bible (1599)',
    license: 'Public Domain',
    styleNote: 'Historic Reformation English',
    helloaoId: 'eng_gnv',
    midvashSlug: 'geneva1599',
    bollsCode: 'GNV',
  },
  {
    id: 'DRA',
    shortName: 'DRA',
    name: 'Douay-Rheims (1899)',
    license: 'Public Domain',
    styleNote: 'Classic Vulgate English',
    helloaoId: 'eng_dra',
    midvashSlug: 'dra',
    bibleApiSlug: 'dra',
  },
  {
    id: 'RV',
    shortName: 'RV',
    name: 'Revised Version (1885)',
    license: 'Public Domain',
    styleNote: 'Traditional British revision',
    helloaoId: 'eng_rv5',
    midvashSlug: 'rv1885',
  },
  {
    id: 'FBV',
    shortName: 'FBV',
    name: 'Free Bible Version',
    license: 'CC BY-SA 4.0',
    styleNote: 'Warm contemporary English',
    helloaoId: 'eng_fbv',
    midvashSlug: 'fbv',
  },
  {
    id: 'LSV',
    shortName: 'LSV',
    name: 'Literal Standard Version',
    license: 'CC BY-SA 4.0',
    styleNote: 'Modern literal translation',
    helloaoId: 'eng_lsv',
    midvashSlug: 'lsv',
    bollsCode: 'LSV',
  },
];

export const DEFAULT_BIBLE_VERSION_ID = 'KJV';

export function getBibleVersion(id: string | undefined | null): BibleVersionConfig {
  const upper = (id ?? '').trim().toUpperCase();
  return BIBLE_VERSIONS.find((v) => v.id === upper) ?? BIBLE_VERSIONS[0];
}
