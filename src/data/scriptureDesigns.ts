import bgMon from '../assets/images/scripture_bg_mon_1798319704344.jpg';
import bgTue from '../assets/images/scripture_bg_tue_v2_1798387525881.jpg';
import bgWed from '../assets/images/scripture_bg_wed_v2_1798387527032.jpg';
import bgThu from '../assets/images/scripture_bg_thu_v2_1798387528004.jpg';
import bgFri from '../assets/images/scripture_bg_fri_v2_1798387528696.jpg';
import bgSat from '../assets/images/scripture_bg_sat_v2_1798387528321.jpg';
import bgGlobe from '../assets/images/scripture_bg_extra_globe_1798388095074.jpg';
import bgRidge from '../assets/images/scripture_bg_extra_ridge_1798388095204.jpg';
import bgHeavens from '../assets/images/scripture_bg_extra_heavens_1798388096153.jpg';
import bgHorizon from '../assets/images/scripture_bg_extra_horizon_1798388096949.jpg';
import bgWings from '../assets/images/scripture_bg_extra_wings_1798388096683.jpg';
import { buildBibleHash, parseScriptureReference } from './kjvBooks';

export const OFFICIAL_SITE_URL = 'https://the-great-awakening.fellowship-c.workers.dev';

export interface ScriptureDesignConfig {
  id: string;
  dayName: string;
  label: string;
  image?: string;
  isEmblemSanctuary?: boolean;
  scrimClass: string;
}

// 7 distinct weekly backdrops keyed by Sunday(0) – Saturday(6) so each day has its own locked design.
export const WEEKLY_BACKDROPS: Record<number, ScriptureDesignConfig> = {
  0: {
    id: 'emblem',
    dayName: 'Sunday',
    label: 'Emblem Sanctuary',
    isEmblemSanctuary: true,
    scrimClass:
      'bg-[radial-gradient(circle_at_center,rgba(212,175,55,0.12)_0%,rgba(7,7,5,0.72)_58%,rgba(5,5,4,0.92)_100%)]',
  },
  1: {
    id: 'mon',
    dayName: 'Monday',
    label: 'Golden Halo',
    image: bgMon,
    scrimClass: 'bg-gradient-to-b from-[#070705]/70 via-[#070705]/52 to-[#070705]/82',
  },
  2: {
    id: 'tue',
    dayName: 'Tuesday',
    label: 'Cathedral Ring',
    image: bgTue,
    scrimClass: 'bg-gradient-to-b from-[#070705]/62 via-[#070705]/48 to-[#070705]/78',
  },
  3: {
    id: 'wed',
    dayName: 'Wednesday',
    label: 'Cross Rays',
    image: bgWed,
    scrimClass: 'bg-gradient-to-b from-[#050504]/62 via-[#050504]/45 to-[#050504]/78',
  },
  4: {
    id: 'thu',
    dayName: 'Thursday',
    label: 'Chapel Arch',
    image: bgThu,
    scrimClass: 'bg-gradient-to-b from-[#050504]/62 via-[#050504]/46 to-[#050504]/76',
  },
  5: {
    id: 'fri',
    dayName: 'Friday',
    label: 'Star Octagram',
    image: bgFri,
    scrimClass: 'bg-gradient-to-b from-[#050504]/60 via-[#050504]/44 to-[#050504]/78',
  },
  6: {
    id: 'sat',
    dayName: 'Saturday',
    label: 'Dawn Arc',
    image: bgSat,
    scrimClass: 'bg-gradient-to-b from-[#050504]/60 via-[#050504]/46 to-[#050504]/76',
  },
};

// All 12 designs available exclusively in the KJV Bible share-image chooser.
export const ALL_SCRIPTURE_DESIGNS: ScriptureDesignConfig[] = [
  WEEKLY_BACKDROPS[0],
  WEEKLY_BACKDROPS[1],
  WEEKLY_BACKDROPS[2],
  WEEKLY_BACKDROPS[3],
  WEEKLY_BACKDROPS[4],
  WEEKLY_BACKDROPS[5],
  WEEKLY_BACKDROPS[6],
  {
    id: 'globe',
    dayName: 'Global',
    label: 'Africa Awakening',
    image: bgGlobe,
    scrimClass: 'bg-gradient-to-b from-[#050504]/64 via-[#050504]/50 to-[#050504]/80',
  },
  {
    id: 'ridge',
    dayName: 'Ridge',
    label: 'Mountaintop Praise',
    image: bgRidge,
    scrimClass: 'bg-gradient-to-b from-[#050504]/52 via-[#050504]/38 to-[#050504]/72',
  },
  {
    id: 'heavens',
    dayName: 'Heavens',
    label: 'Open Heavens',
    image: bgHeavens,
    scrimClass: 'bg-gradient-to-b from-[#050504]/56 via-[#050504]/40 to-[#050504]/76',
  },
  {
    id: 'horizon',
    dayName: 'Horizon',
    label: 'Enlarged Horizon',
    image: bgHorizon,
    scrimClass: 'bg-gradient-to-b from-[#050504]/52 via-[#050504]/38 to-[#050504]/74',
  },
  {
    id: 'wings',
    dayName: 'Dove',
    label: 'Dove of Light',
    image: bgWings,
    scrimClass: 'bg-gradient-to-b from-[#050504]/54 via-[#050504]/40 to-[#050504]/78',
  },
];

/**
 * Resolves the canonical public website base URL (ending with `/`), avoiding localhost or preview URLs.
 */
export function getPublicSiteBaseUrl(): string {
  if (
    typeof window !== 'undefined' &&
    !window.location.origin.startsWith('http://localhost') &&
    !window.location.origin.startsWith('http://127.') &&
    !window.location.hostname.endsWith('.run.app')
  ) {
    return `${window.location.origin}${window.location.pathname}`;
  }
  return `${OFFICIAL_SITE_URL}/`;
}

/**
 * Builds a direct deep link URL that opens the exact verse in the built-in KJV Bible reader.
 */
export function buildVerseDeepLinkUrl(
  baseUrl: string,
  ref: string
): string {
  const cleanBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const parsed = parseScriptureReference(ref);
  if (parsed) {
    return `${cleanBase}${buildBibleHash(parsed.book, parsed.chapter, parsed.verse)}`;
  }
  return `${cleanBase}#bible?ref=${encodeURIComponent(ref)}`;
}

/**
 * Human-readable display version of a verse deep link for printing cleanly inside share images.
 */
export function formatDisplayVerseUrl(baseUrl: string, ref: string): string {
  const hostPath = baseUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const parsed = parseScriptureReference(ref);
  if (parsed) {
    const cleanRef = parsed.verse
      ? `${parsed.book} ${parsed.chapter}:${parsed.verse}`
      : `${parsed.book} ${parsed.chapter}`;
    return `${hostPath}/#bible?ref=${encodeURIComponent(cleanRef)}`;
  }
  return `${hostPath}/#bible?ref=${encodeURIComponent(ref)}`;
}
