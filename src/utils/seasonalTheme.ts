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
        `On 20th December 2025, a small group of hungry young people chose prayer over distraction and gathered for our very first night fellowship. Today we celebrate ${yearWord.toLowerCase()} of God’s faithfulness, answered prayers, transformed lives, and undeniable presence.`,
        `We love you and thank God for bringing you into this family. As we also step into the Christmas season, may His peace fill your home and may the year ${year + 1} overflow with fresh awakening.`,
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
        `Beloved friend and family member, we want you to know how deeply loved, cherished, and valued you are by The Great Awakening Fellowship. As we celebrate the birth of our Lord and Saviour Jesus Christ, may His light fill every corner of your life and bring peace where there has been burden.`,
        `We wish you a joyful, grace-filled Merry Christmas and a blessed, triumphant New Year ${nextYear}. Thank you for standing with us in prayer — distance can never limit the love of Christ or what God is about to do in your life.`,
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
        `As one season closes and ${upcomingYear} unfolds, The Great Awakening Fellowship celebrates you with deep gratitude and love. Every prayer lifted and every step of faith has brought us into a brand-new horizon.`,
        `Stepping into ${upcomingYear}, we declare together our fellowship theme — The Year of Enlargement of Territory. May the Lord bless you indeed, expand every godly vision in your hands, keep His mighty hand upon you, and turn every quiet prayer into undeniable testimony.`,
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
        `As we remember Jesus’s humble entry into Jerusalem and the week leading to the cross, The Great Awakening Fellowship sends our warmest love to you. May this sacred week draw your heart closer to the Father and quiet every anxious thought.`,
        `Wherever you are, know that you are prayed for, valued, and part of a family that carries one another’s burdens in Christ.`,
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
        `On this solemn day we pause to honour the greatest act of love history has ever known — Jesus laying down His life so that we could be forgiven, restored, and made alive in Him.`,
        `We love you dearly and pray that the peace of the cross fills your heart as we wait in hope for Resurrection morning.`,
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
        `Christ is risen — He is risen indeed! The Great Awakening Fellowship loves you and celebrates the victory of the empty tomb with you today. No darkness, burden, or past mistake can overcome the power that raised Jesus from the dead.`,
        `We wish you a joyful, faith-filled Easter surrounded by the love of God. May resurrection life awaken your spirit anew!`,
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
        `Pentecost carries a special place in the heart of The Great Awakening Fellowship, anchored in Joel 2:28. We love you and thank God for your hunger for His Spirit.`,
        `May this Pentecost mark a fresh outpouring of power, wisdom, healing, and revival over your life, your family, and our generation.`,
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
