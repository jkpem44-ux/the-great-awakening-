export interface BibleTopicEntry {
  id: string;
  title: string;
  keywords: string[]; // Everyday words & alternate phrasings people type
  searchTerm: string; // Optional secondary whole-Bible search hint
  passages: Array<{
    book: string;
    chapter: number;
    verse: number;
    endVerse?: number;
    summary: string;
  }>;
}

/**
 * Curated topic & paraphrase index so visitors can search in everyday phrasing
 * (e.g. "I am worried", "how to forgive", "God protect my family", "feeling tired")
 * and immediately receive the Scripture passages that speak to it.
 */
export const BIBLE_TOPICS: BibleTopicEntry[] = [
  {
    id: 'worry-anxiety',
    title: 'Worry, Anxiety & Peace of Mind',
    keywords: ['worry', 'worried', 'anxiety', 'anxious', 'stress', 'stressed', 'panic', 'overwhelmed', 'nervous', 'overthinking'],
    searchTerm: 'anxious',
    passages: [
      { book: 'Philippians', chapter: 4, verse: 6, endVerse: 7, summary: 'Do not be anxious; bring everything to God in prayer and receive His peace.' },
      { book: '1 Peter', chapter: 5, verse: 7, summary: 'Cast all your anxiety on Him because He cares for you.' },
      { book: 'Matthew', chapter: 6, verse: 34, summary: 'Do not worry about tomorrow; trust God for today.' },
      { book: 'Psalms', chapter: 55, verse: 22, summary: 'Cast your burden on the Lord and He will sustain you.' },
      { book: 'Isaiah', chapter: 26, verse: 3, summary: 'Perfect peace for the mind stayed on God.' },
    ],
  },
  {
    id: 'fear-courage',
    title: 'Fear, Courage & Boldness',
    keywords: ['fear', 'afraid', 'scared', 'terrified', 'courage', 'bold', 'brave', 'intimidated', 'fearful'],
    searchTerm: 'fear not',
    passages: [
      { book: 'Isaiah', chapter: 41, verse: 10, summary: 'Fear not, for God is with you and will strengthen and uphold you.' },
      { book: '2 Timothy', chapter: 1, verse: 7, summary: 'God gave a spirit of power, love, and a sound mind—not fear.' },
      { book: 'Joshua', chapter: 1, verse: 9, summary: 'Be strong and courageous wherever you go.' },
      { book: 'Psalms', chapter: 27, verse: 1, summary: 'The Lord is my light and salvation; whom shall I fear?' },
      { book: 'Psalms', chapter: 56, verse: 3, summary: 'When I am afraid, I put my trust in You.' },
    ],
  },
  {
    id: 'revival-spirit',
    title: 'Revival & Outpouring of the Holy Spirit',
    keywords: ['revival', 'awakening', 'holy spirit', 'pour out', 'pentecost', 'anointing', 'fire', 'fill me', 'spiritual hunger'],
    searchTerm: 'pour out my spirit',
    passages: [
      { book: 'Joel', chapter: 2, verse: 28, endVerse: 29, summary: 'Fellowship anchor: God promises to pour out His Spirit on all flesh.' },
      { book: 'Acts', chapter: 1, verse: 8, summary: 'You will receive power when the Holy Spirit comes upon you.' },
      { book: 'Acts', chapter: 2, verse: 17, endVerse: 18, summary: 'Peter proclaims Joel’s prophecy fulfilled at Pentecost.' },
      { book: '2 Chronicles', chapter: 7, verse: 14, summary: 'Humble yourselves, pray, seek God’s face, and He will heal the land.' },
      { book: 'Habakkuk', chapter: 3, verse: 2, summary: 'O Lord, revive Your work in the midst of the years.' },
    ],
  },
  {
    id: 'enlargement-blessing',
    title: 'Enlargement, Breakthrough & Blessing',
    keywords: ['enlarge', 'enlargement', 'territory', 'coast', 'jabez', 'breakthrough', 'increase', 'blessing', 'prosper', 'expansion'],
    searchTerm: 'enlarge',
    passages: [
      { book: '1 Chronicles', chapter: 4, verse: 10, summary: '2027 Theme: Jabez’s prayer for blessing, enlarged territory, and God’s hand.' },
      { book: 'Isaiah', chapter: 54, verse: 2, endVerse: 3, summary: 'Enlarge the place of your tent and stretch out with expectancy.' },
      { book: 'Deuteronomy', chapter: 28, verse: 2, endVerse: 6, summary: 'Blessings that overtake those who obey the Lord.' },
      { book: 'Psalms', chapter: 18, verse: 36, summary: 'You enlarged my steps beneath me so my feet do not slip.' },
      { book: 'Ephesians', chapter: 3, verse: 20, summary: 'God does exceedingly abundantly above all we ask or imagine.' },
    ],
  },
  {
    id: 'healing-sickness',
    title: 'Healing, Health & Restoration',
    keywords: ['heal', 'healing', 'sick', 'sickness', 'disease', 'pain', 'health', 'recover', 'hospital', 'restoration'],
    searchTerm: 'heal',
    passages: [
      { book: 'Jeremiah', chapter: 17, verse: 14, summary: 'Heal me, O Lord, and I shall be healed.' },
      { book: 'Psalms', chapter: 103, verse: 2, endVerse: 3, summary: 'The Lord forgives all iniquities and heals all diseases.' },
      { book: 'Isaiah', chapter: 53, verse: 5, summary: 'By His wounds and stripes we are healed.' },
      { book: 'James', chapter: 5, verse: 14, endVerse: 15, summary: 'The prayer of faith will save the sick.' },
      { book: 'Jeremiah', chapter: 30, verse: 17, summary: 'I will restore health to you and heal your wounds.' },
    ],
  },
  {
    id: 'forgiveness-mercy',
    title: 'Forgiveness, Mercy & Letting Go',
    keywords: ['forgive', 'forgiveness', 'pardon', 'grudge', 'bitter', 'bitterness', 'mercy', 'repent', 'second chance', 'guilt', 'shame'],
    searchTerm: 'forgive',
    passages: [
      { book: '1 John', chapter: 1, verse: 9, summary: 'If we confess our sins, God is faithful to forgive and cleanse us.' },
      { book: 'Ephesians', chapter: 4, verse: 32, summary: 'Be kind and compassionate, forgiving one another as God forgave you.' },
      { book: 'Colossians', chapter: 3, verse: 13, summary: 'Bear with one another and forgive any grievance.' },
      { book: 'Psalms', chapter: 103, verse: 12, summary: 'As far as the east is from the west, He removes our transgressions.' },
      { book: 'Matthew', chapter: 6, verse: 14, endVerse: 15, summary: 'Forgive others so your heavenly Father also forgives you.' },
    ],
  },
  {
    id: 'tired-rest',
    title: 'Strength When Tired, Weak or Weary',
    keywords: ['tired', 'weary', 'exhausted', 'weak', 'weakness', 'burned out', 'burnout', 'rest', 'fatigue', 'no strength', 'give up'],
    searchTerm: 'weary',
    passages: [
      { book: 'Matthew', chapter: 11, verse: 28, endVerse: 30, summary: 'Come to Me, all who are weary and burdened, and I will give you rest.' },
      { book: 'Isaiah', chapter: 40, verse: 29, endVerse: 31, summary: 'Those who wait on the Lord shall renew their strength.' },
      { book: '2 Corinthians', chapter: 12, verse: 9, summary: 'My grace is sufficient for you; My power is made perfect in weakness.' },
      { book: 'Philippians', chapter: 4, verse: 13, summary: 'I can do all things through Christ who strengthens me.' },
      { book: 'Galatians', chapter: 6, verse: 9, summary: 'Do not grow weary in doing good; in due season you will reap.' },
    ],
  },
  {
    id: 'guidance-wisdom',
    title: 'Guidance, Wisdom & Decisions',
    keywords: ['wisdom', 'guidance', 'direction', 'confused', 'decision', 'choice', 'future', 'path', 'plan', 'purpose', 'lost'],
    searchTerm: 'wisdom',
    passages: [
      { book: 'Proverbs', chapter: 3, verse: 5, endVerse: 6, summary: 'Trust in the Lord with all your heart and He will direct your paths.' },
      { book: 'James', chapter: 1, verse: 5, summary: 'If anyone lacks wisdom, ask God, who gives generously.' },
      { book: 'Psalms', chapter: 32, verse: 8, summary: 'I will instruct you and teach you in the way you should go.' },
      { book: 'Jeremiah', chapter: 29, verse: 11, summary: 'God’s plans are for peace, hope, and a future.' },
      { book: 'Psalms', chapter: 119, verse: 105, summary: 'Your word is a lamp to my feet and a light to my path.' },
    ],
  },
  {
    id: 'provision-finances',
    title: 'Finances, Provision & Needs',
    keywords: ['money', 'finance', 'finances', 'financial', 'broke', 'debt', 'job', 'career', 'provision', 'provide', 'supply', 'needs', 'lack'],
    searchTerm: 'supply',
    passages: [
      { book: 'Philippians', chapter: 4, verse: 19, summary: 'God will supply all your needs according to His riches in glory.' },
      { book: 'Matthew', chapter: 6, verse: 33, summary: 'Seek first God’s kingdom and all these things will be added.' },
      { book: 'Malachi', chapter: 3, verse: 10, summary: 'Test God in faithfulness and watch Him open the windows of heaven.' },
      { book: 'Psalms', chapter: 23, verse: 1, summary: 'The Lord is my shepherd; I shall not want.' },
      { book: 'Proverbs', chapter: 10, verse: 22, summary: 'The blessing of the Lord makes rich and adds no sorrow.' },
    ],
  },
  {
    id: 'comfort-grief',
    title: 'Comfort in Grief, Sadness & Loss',
    keywords: ['sad', 'grief', 'grieving', 'loss', 'died', 'death', 'funeral', 'heartbreak', 'broken heart', 'lonely', 'alone', 'depressed', 'depression', 'cry', 'tears'],
    searchTerm: 'brokenhearted',
    passages: [
      { book: 'Psalms', chapter: 34, verse: 18, summary: 'The Lord is near to the brokenhearted and saves the crushed in spirit.' },
      { book: 'Psalms', chapter: 23, verse: 4, summary: 'Even in the darkest valley, God walks with you.' },
      { book: '2 Corinthians', chapter: 1, verse: 3, endVerse: 4, summary: 'The God of all comfort comforts us in every trouble.' },
      { book: 'Revelation', chapter: 21, verse: 4, summary: 'God will wipe away every tear; there will be no more mourning.' },
      { book: 'Matthew', chapter: 5, verse: 4, summary: 'Blessed are those who mourn, for they shall be comforted.' },
    ],
  },
  {
    id: 'love-marriage-family',
    title: 'Love, Marriage & Family Harmony',
    keywords: ['love', 'marriage', 'husband', 'wife', 'family', 'children', 'parents', 'relationship', 'friend', 'unity'],
    searchTerm: 'love',
    passages: [
      { book: '1 Corinthians', chapter: 13, verse: 4, endVerse: 7, summary: 'Love is patient, kind, not envious, and endures all things.' },
      { book: 'Colossians', chapter: 3, verse: 14, summary: 'Above all, put on love, which binds everything together in harmony.' },
      { book: 'Ephesians', chapter: 5, verse: 25, summary: 'Husbands, love your wives as Christ loved the church.' },
      { book: 'Joshua', chapter: 24, verse: 15, summary: 'As for me and my household, we will serve the Lord.' },
      { book: 'Proverbs', chapter: 17, verse: 17, summary: 'A friend loves at all times.' },
    ],
  },
  {
    id: 'prayer-fasting',
    title: 'Prayer, Fasting & Seeking God',
    keywords: ['pray', 'prayer', 'fast', 'fasting', 'intercession', 'seek god', 'quiet time', 'devotion', 'answered prayer'],
    searchTerm: 'pray',
    passages: [
      { book: 'Jeremiah', chapter: 33, verse: 3, summary: 'Call to Me and I will answer you and show you great things.' },
      { book: 'Matthew', chapter: 7, verse: 7, endVerse: 8, summary: 'Ask, seek, and knock—and it shall be opened to you.' },
      { book: '1 Thessalonians', chapter: 5, verse: 16, endVerse: 18, summary: 'Rejoice always, pray without ceasing, give thanks in all things.' },
      { book: 'Isaiah', chapter: 58, verse: 6, endVerse: 8, summary: 'The fast God chooses breaks chains and brings healing.' },
      { book: 'Mark', chapter: 11, verse: 24, summary: 'Whatever you ask in prayer, believe you have received it.' },
    ],
  },
  {
    id: 'protection-warfare',
    title: 'Protection, Safety & Spiritual Warfare',
    keywords: ['protect', 'protection', 'safe', 'safety', 'enemy', 'enemies', 'attack', 'warfare', 'armor', 'armour', 'deliverance', 'evil', 'witchcraft'],
    searchTerm: 'deliver',
    passages: [
      { book: 'Psalms', chapter: 91, verse: 1, endVerse: 4, summary: 'Dwelling in the secret place of the Most High under His wings.' },
      { book: 'Ephesians', chapter: 6, verse: 10, endVerse: 13, summary: 'Put on the whole armor of God to stand against every scheme.' },
      { book: 'Isaiah', chapter: 54, verse: 17, summary: 'No weapon formed against you shall prosper.' },
      { book: 'Psalms', chapter: 121, verse: 7, endVerse: 8, summary: 'The Lord keeps your going out and coming in forever.' },
      { book: '2 Thessalonians', chapter: 3, verse: 3, summary: 'The Lord is faithful; He will establish and guard you from evil.' },
    ],
  },
  {
    id: 'salvation-grace',
    title: 'Salvation, Faith & Eternal Life',
    keywords: ['saved', 'salvation', 'born again', 'eternal life', 'heaven', 'grace', 'faith', 'gospel', 'jesus', 'believe', 'sin'],
    searchTerm: 'salvation',
    passages: [
      { book: 'John', chapter: 3, verse: 16, endVerse: 17, summary: 'God so loved the world that He gave His only Son.' },
      { book: 'Romans', chapter: 10, verse: 9, endVerse: 10, summary: 'Confess Jesus as Lord and believe God raised Him to be saved.' },
      { book: 'Ephesians', chapter: 2, verse: 8, endVerse: 9, summary: 'Saved by grace through faith—a gift of God.' },
      { book: 'Romans', chapter: 8, verse: 1, summary: 'There is no condemnation for those who are in Christ Jesus.' },
      { book: 'James', chapter: 2, verse: 17, summary: 'Faith without works is dead.' },
    ],
  },
  {
    id: 'temptation-purity',
    title: 'Overcoming Temptation & Purity',
    keywords: ['tempt', 'temptation', 'lust', 'addiction', 'habit', 'sinning', 'purity', 'self control', 'holiness', 'discipline'],
    searchTerm: 'temptation',
    passages: [
      { book: '1 Corinthians', chapter: 10, verse: 13, summary: 'God always provides a way of escape from every temptation.' },
      { book: 'Psalms', chapter: 119, verse: 9, endVerse: 11, summary: 'Store God’s word in your heart to keep your way pure.' },
      { book: 'James', chapter: 4, verse: 7, summary: 'Submit to God, resist the devil, and he will flee from you.' },
      { book: 'Galatians', chapter: 5, verse: 16, summary: 'Walk by the Spirit and you will not gratify sinful desires.' },
      { book: 'Romans', chapter: 12, verse: 2, summary: 'Be transformed by the renewing of your mind.' },
    ],
  },
  {
    id: 'hope-joy-thanks',
    title: 'Hope, Joy & Gratitude',
    keywords: ['hope', 'joy', 'happy', 'happiness', 'thankful', 'gratitude', 'thanksgiving', 'praise', 'discouraged', 'encourage', 'encouragement'],
    searchTerm: 'rejoice',
    passages: [
      { book: 'Romans', chapter: 15, verse: 13, summary: 'May the God of hope fill you with joy and peace in believing.' },
      { book: 'Nehemiah', chapter: 8, verse: 10, summary: 'The joy of the Lord is your strength.' },
      { book: 'Lamentations', chapter: 3, verse: 22, endVerse: 23, summary: 'His mercies are new every morning.' },
      { book: 'Psalms', chapter: 118, verse: 24, summary: 'This is the day the Lord has made; rejoice and be glad.' },
      { book: 'Romans', chapter: 8, verse: 28, summary: 'All things work together for good for those who love God.' },
    ],
  },
  {
    id: 'patience-waiting',
    title: 'Patience, Trust & Waiting on God',
    keywords: ['patience', 'patient', 'wait', 'waiting', 'delay', 'timing', 'trust', 'anger', 'angry', 'temper', 'calm'],
    searchTerm: 'wait on the lord',
    passages: [
      { book: 'Psalms', chapter: 27, verse: 14, summary: 'Wait patiently for the Lord; be strong and take heart.' },
      { book: 'Ecclesiastes', chapter: 3, verse: 1, summary: 'To everything there is a season and a time under heaven.' },
      { book: 'James', chapter: 1, verse: 19, endVerse: 20, summary: 'Be quick to listen, slow to speak, and slow to anger.' },
      { book: 'Proverbs', chapter: 15, verse: 1, summary: 'A gentle answer turns away wrath.' },
      { book: 'Hebrews', chapter: 10, verse: 35, endVerse: 36, summary: 'Hold onto your confidence; you need perseverance to receive the promise.' },
    ],
  },
  {
    id: 'purpose-identity',
    title: 'Identity in Christ & Purpose',
    keywords: ['identity', 'worth', 'value', 'calling', 'destiny', 'insecure', 'confidence', 'youth', 'young', 'new creation', 'calling'],
    searchTerm: 'new creature',
    passages: [
      { book: '2 Corinthians', chapter: 5, verse: 17, summary: 'If anyone is in Christ, he is a new creation.' },
      { book: 'Ephesians', chapter: 2, verse: 10, summary: 'We are God’s workmanship, created for good works.' },
      { book: 'Psalms', chapter: 139, verse: 14, summary: 'I am fearfully and wonderfully made.' },
      { book: '1 Timothy', chapter: 4, verse: 12, summary: 'Do not let anyone look down on you because you are young.' },
      { book: 'Romans', chapter: 8, verse: 37, summary: 'In all these things we are more than conquerors.' },
    ],
  },
];

/**
 * Matches a user's natural-language query or alternate phrasing against our
 * curated topical Scripture guide and ranks the best matches.
 */
export function matchBibleTopics(rawQuery: string): BibleTopicEntry[] {
  const q = rawQuery.trim().toLowerCase();
  if (q.length < 2) return [];
  const words = q
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const scored: Array<{ topic: BibleTopicEntry; score: number }> = [];
  for (const topic of BIBLE_TOPICS) {
    let score = 0;
    const titleLower = topic.title.toLowerCase();
    if (titleLower.includes(q)) score += 6;

    for (const kw of topic.keywords) {
      if (q === kw) score += 10;
      else if (q.includes(kw)) score += 5;
      else if (words.some((w) => kw.startsWith(w) || w.startsWith(kw))) score += 3;
    }

    for (const w of words) {
      if (titleLower.includes(w)) score += 2;
    }

    if (score >= 3) {
      scored.push({ topic, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.topic);
}
