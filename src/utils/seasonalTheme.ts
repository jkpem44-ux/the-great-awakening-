import newYear2027Art from '../assets/images/newyear_2027_territory_1798388094619.jpg';

export type SeasonId =
  | 'christmas'
  | 'newyear'
  | 'anniversary'
  | 'palm-sunday'
  | 'good-friday'
  | 'easter'
  | 'pentecost';

export type SeasonMotif = 'star' | 'cross' | 'flame' | 'rays';

export interface ActiveSeason {
  id: SeasonId;
  label: string;
  eyebrow: string;
  headline: string;
  displayYear?: string;
  artworkImage?: string;
  greetingLine: string;
  message: string[];
  scripture: string;
  scriptureRef: string;
  motif: SeasonMotif;
  yearKey: string;
  showStarlight: boolean;
}

/**
 * Anonymous Gregorian algorithm (Computus) — returns Western Easter Sunday
 * for any year so Palm Sunday, Good Friday, Easter, and Pentecost update
 * automatically every single year.
 */
function getEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=March, 4=April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function daysBetween(dateA: Date, dateB: Date): number {
  const utcA = Date.UTC(dateA.getFullYear(), dateA.getMonth(), dateA.getDate());
  const utcB = Date.UTC(dateB.getFullYear(), dateB.getMonth(), dateB.getDate());
  return Math.round((utcA - utcB) / 86_400_000);
}

export function getActiveChristianSeason(now: Date = new Date()): ActiveSeason | null {
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1–12
  const day = now.getDate();

  // 1. Fellowship Anniversary (Founded 20 December 2025)
  if (month === 12 && day === 20) {
    const years = Math.max(1, year - 2025);
    const yearWord = years === 1 ? 'One Year' : `${years} Years`;
    return {
      id: 'anniversary',
      label: `Fellowship Anniversary · ${yearWord}`,
      eyebrow: `Celebrating ${yearWord} of Grace · 20 December`,
      headline: `Happy Anniversary & Merry Christmas`,
      greetingLine: `Thank you for walking this journey of faith with us — we love you dearly.`,
      message: [
        `Since 20th December 2025, we celebrate ${yearWord.toLowerCase()} of God’s faithfulness, answered prayer, and fellowship. We love you dearly — may His peace fill your home and ${year + 1} overflow with fresh awakening.`,
      ],
      scripture:
        'I will pour out my Spirit on all people. Your sons and daughters will prophesy, your old men will dream dreams, your young men will see visions.',
      scriptureRef: 'Joel 2:28',
      motif: 'rays',
      yearKey: `anniversary-${year}`,
      showStarlight: true,
    };
  }

  // 2. Christmas Season (Dec 10 – Dec 26)
  if (month === 12 && day >= 10 && day <= 26) {
    const nextYear = year + 1;
    return {
      id: 'christmas',
      label: 'Merry Christmas & Happy New Year',
      eyebrow: `Season’s Greetings · Christmas ${year}`,
      headline: `Merry Christmas & a Happy New Year`,
      greetingLine: `From our hearts to yours — we love you and celebrate Christ with you.`,
      message: [
        `Beloved, you are deeply cherished by The Great Awakening Fellowship. As we celebrate Christ’s birth, may His light fill your life and bring you a joyful Christmas and blessed ${nextYear}.`,
      ],
      scripture:
        'Do not be afraid. I bring you good news that will cause great joy for all the people. Today in the town of David a Savior has been born to you; he is the Messiah, the Lord.',
      scriptureRef: 'Luke 2:10–11',
      motif: 'star',
      yearKey: `christmas-${year}`,
      showStarlight: true,
    };
  }

  // 3. New Year Season (Dec 27 – Jan 6)
  if ((month === 12 && day >= 27) || (month === 1 && day <= 6)) {
    const upcomingYear = month === 12 ? year + 1 : year;
    return {
      id: 'newyear',
      label: `${upcomingYear} · The Year of Enlargement of Territory`,
      eyebrow: `Preparing a Generation for Spiritual Awakening · ${upcomingYear} Theme`,
      headline: `The Year of Enlargement of Territory`,
      displayYear: String(upcomingYear),
      artworkImage: newYear2027Art,
      greetingLine: `Happy New Year ${upcomingYear} — may God bless you indeed and enlarge your territory.`,
      message: [
        `Stepping into ${upcomingYear}, we celebrate you with gratitude and declare our fellowship theme — The Year of Enlargement of Territory. May God expand every godly vision in your hands and turn every quiet prayer into testimony.`,
      ],
      scripture: 'Oh, that you would bless me and enlarge my territory!',
      scriptureRef: '1 Chronicles 4:10 (NIV)',
      motif: 'rays',
      yearKey: `newyear-${upcomingYear}`,
      showStarlight: true,
    };
  }

  // Moveable Christian Feasts based on Easter Sunday
  const easter = getEasterSunday(year);
  const diffFromEaster = daysBetween(now, easter);

  // 4. Palm Sunday through Maundy Thursday (-7 to -3)
  if (diffFromEaster >= -7 && diffFromEaster <= -3) {
    return {
      id: 'palm-sunday',
      label: 'Holy Week Greetings',
      eyebrow: `Holy Week · ${year}`,
      headline: `Blessed Holy Week`,
      greetingLine: `We love you and walk with you in reflection and prayer this week.`,
      message: [
        `As we walk through Holy Week toward the cross, may the Lord quiet every anxious thought and draw your heart closer to Him. You are prayed for and deeply loved.`,
      ],
      scripture:
        'Hosanna! Blessed is he who comes in the name of the Lord! Blessed is the King of Israel!',
      scriptureRef: 'John 12:13',
      motif: 'cross',
      yearKey: `palm-sunday-${year}`,
      showStarlight: false,
    };
  }

  // 5. Good Friday & Holy Saturday (-2 to -1)
  if (diffFromEaster === -2 || diffFromEaster === -1) {
    return {
      id: 'good-friday',
      label: 'Good Friday Remembrance',
      eyebrow: `Good Friday · ${year}`,
      headline: `Remembering His Unfailing Love`,
      greetingLine: `By His wounds we are healed — sending love and peace to you today.`,
      message: [
        `Today we honour Jesus laying down His life so we could be forgiven and restored. May the peace of the cross fill your heart as we await Resurrection morning.`,
      ],
      scripture:
        'But he was pierced for our transgressions, he was crushed for our iniquities; the punishment that brought us peace was on him, and by his wounds we are healed.',
      scriptureRef: 'Isaiah 53:5',
      motif: 'cross',
      yearKey: `good-friday-${year}`,
      showStarlight: false,
    };
  }

  // 6. Easter / Resurrection Season (Easter Sunday through Wednesday after)
  if (diffFromEaster >= 0 && diffFromEaster <= 3) {
    return {
      id: 'easter',
      label: 'He Is Risen · Happy Easter',
      eyebrow: `Resurrection Season · Easter ${year}`,
      headline: `He Is Risen · Happy Easter`,
      greetingLine: `Sending our love and resurrection joy from the entire fellowship family.`,
      message: [
        `Christ is risen indeed! We celebrate the victory of the empty tomb with you today — may resurrection life awaken your spirit anew with joy and peace.`,
      ],
      scripture:
        'Do not be afraid, for I know that you are looking for Jesus, who was crucified. He is not here; he has risen, just as he said.',
      scriptureRef: 'Matthew 28:5–6',
      motif: 'rays',
      yearKey: `easter-${year}`,
      showStarlight: false,
    };
  }

  // 7. Pentecost Season (49 days after Easter, ±2 days) — ties directly to Joel 2:28!
  if (diffFromEaster >= 47 && diffFromEaster <= 51) {
    return {
      id: 'pentecost',
      label: 'Happy Pentecost · Joel 2:28',
      eyebrow: `Pentecost Season · ${year}`,
      headline: `Happy Pentecost · Fresh Outpouring`,
      greetingLine: `Our fellowship’s promise — sending love and prayer for a fresh fire in your life.`,
      message: [
        `Anchored in Joel 2:28, we thank God for your hunger for His Spirit. May this Pentecost bring a fresh outpouring of power, wisdom, and revival over your life.`,
      ],
      scripture:
        'And afterward, I will pour out my Spirit on all people. Your sons and daughters will prophesy, your old men will dream dreams, your young men will see visions.',
      scriptureRef: 'Joel 2:28',
      motif: 'flame',
      yearKey: `pentecost-${year}`,
      showStarlight: false,
    };
  }

  return null;
}
