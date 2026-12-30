/**
 * Non-monetary, ministry-scoped Bible study content:
 * collectible Scripture & Fellowship cards, randomized offline Bible quiz questions,
 * and progressive milestone badges starting right from the 1st action.
 */

export interface ScriptureCardItem {
  id: string;
  title: string;
  reference: string;
  verse: string;
  reflection: string;
  theme: 'Revival' | 'Prayer' | 'Scripture' | 'Fellowship' | 'Strength';
  costTokens: number; // 0 = starter welcome card
}

export interface BibleQuizQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  reference: string;
  explanation: string;
  category: 'Knowledge' | 'Scripture Memory';
}

export type BadgeCategoryId = 'notes' | 'highlights' | 'plans';

export interface MilestoneBadgeTier {
  id: string;
  category: BadgeCategoryId;
  title: string;
  rangeLabel: string;
  minCount: number;
  maxCount?: number;
  description: string;
}

export interface ComputedBadgeStatus extends MilestoneBadgeTier {
  earned: boolean;
  currentCount: number;
}

export const SCRIPTURE_CARDS: ScriptureCardItem[] = [
  {
    id: 'joel-2-28',
    title: 'Promise of Outpouring',
    reference: 'Joel 2:28',
    verse:
      'And it shall come to pass afterward, that I will pour out my spirit upon all flesh; and your sons and your daughters shall prophesy.',
    reflection:
      'Our fellowship anchor verse. God pours out His Spirit freely on a generation hungry for His presence.',
    theme: 'Revival',
    costTokens: 0,
  },
  {
    id: 'isaiah-60-1',
    title: 'Arise & Shine',
    reference: 'Isaiah 60:1',
    verse:
      'Arise, shine; for thy light is come, and the glory of the LORD is risen upon thee.',
    reflection:
      'Awakening begins when we stand up in the light Christ has already given us.',
    theme: 'Revival',
    costTokens: 15,
  },
  {
    id: 'psalm-119-105',
    title: 'Lamp to My Feet',
    reference: 'Psalm 119:105',
    verse: 'Thy word is a lamp unto my feet, and a light unto my path.',
    reflection:
      'Even when the road ahead feels unclear, daily Scripture lights the very next step.',
    theme: 'Scripture',
    costTokens: 20,
  },
  {
    id: 'jeremiah-33-3',
    title: 'Call Upon Me',
    reference: 'Jeremiah 33:3',
    verse:
      'Call unto me, and I will answer thee, and shew thee great and mighty things, which thou knowest not.',
    reflection:
      'Consistent prayer opens doors we could never push open with human strength alone.',
    theme: 'Prayer',
    costTokens: 25,
  },
  {
    id: 'acts-2-42',
    title: 'Devoted Together',
    reference: 'Acts 2:42',
    verse:
      'And they continued stedfastly in the apostles’ doctrine and fellowship, and in breaking of bread, and in prayers.',
    reflection:
      'Faith flourishes when believers walk steadfastly together in the Word and prayer.',
    theme: 'Fellowship',
    costTokens: 30,
  },
  {
    id: 'joshua-1-9',
    title: 'Be Strong & Courageous',
    reference: 'Joshua 1:9',
    verse:
      'Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.',
    reflection:
      'God’s presence is our steady courage in every season of study, work, and calling.',
    theme: 'Strength',
    costTokens: 35,
  },
  {
    id: '2-chron-7-14',
    title: 'Humble Seeking',
    reference: '2 Chronicles 7:14',
    verse:
      'If my people, which are called by my name, shall humble themselves, and pray, and seek my face... then will I hear from heaven.',
    reflection:
      'True revival starts inside a humble heart that seeks the Lord before anything else.',
    theme: 'Revival',
    costTokens: 45,
  },
  {
    id: 'phil-4-6-7',
    title: 'Peace Beyond Understanding',
    reference: 'Philippians 4:6–7',
    verse:
      'Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God.',
    reflection:
      'Trade anxiety for prayer and watch God’s peace guard your heart and mind.',
    theme: 'Prayer',
    costTokens: 50,
  },
  {
    id: 'romans-12-2',
    title: 'Renewed Mind',
    reference: 'Romans 12:2',
    verse:
      'And be not conformed to this world: but be ye transformed by the renewing of your mind.',
    reflection:
      'Staying rooted in Scripture gently reshapes our thoughts, habits, and desires.',
    theme: 'Scripture',
    costTokens: 60,
  },
  {
    id: 'hebrews-10-25',
    title: 'Encouraging One Another',
    reference: 'Hebrews 10:25',
    verse:
      'Not forsaking the assembling of ourselves together... but exhorting one another.',
    reflection:
      'Every night you gather in fellowship strengthens both your heart and someone else’s.',
    theme: 'Fellowship',
    costTokens: 75,
  },
];

export const BIBLE_QUIZ_QUESTIONS: BibleQuizQuestion[] = [
  {
    id: 'q1',
    question: 'Which prophet wrote the fellowship theme verse, "I will pour out my spirit upon all flesh"?',
    options: ['Joel', 'Isaiah', 'Micah', 'Ezekiel'],
    correctIndex: 0,
    reference: 'Joel 2:28',
    explanation: 'Joel prophesied the outpouring of the Spirit, quoted by Peter at Pentecost in Acts 2.',
    category: 'Scripture Memory',
  },
  {
    id: 'q2',
    question: 'Which verse declares, "Thy word is a lamp unto my feet, and a light unto my path"?',
    options: ['Psalm 23:1', 'Psalm 119:105', 'Proverbs 3:5', 'John 1:5'],
    correctIndex: 1,
    reference: 'Psalm 119:105',
    explanation: 'Psalm 119 is the longest chapter in the Bible and celebrates God’s Word.',
    category: 'Scripture Memory',
  },
  {
    id: 'q3',
    question: 'Who led Israel into the promised land after Moses?',
    options: ['Caleb', 'Aaron', 'Joshua', 'Gideon'],
    correctIndex: 2,
    reference: 'Joshua 1:1–9',
    explanation: 'God commissioned Joshua three times to be strong and courageous.',
    category: 'Knowledge',
  },
  {
    id: 'q4',
    question: 'On which feast day were the believers filled with the Holy Spirit in Acts 2?',
    options: ['Passover', 'Pentecost', 'Sabbath', 'Jubilee'],
    correctIndex: 1,
    reference: 'Acts 2:1–4',
    explanation: 'They were gathered together in one accord when the Spirit was poured out.',
    category: 'Knowledge',
  },
  {
    id: 'q5',
    question: 'Which Gospel opens with "In the beginning was the Word"?',
    options: ['Matthew', 'Mark', 'Luke', 'John'],
    correctIndex: 3,
    reference: 'John 1:1',
    explanation: 'John reveals Jesus Christ as the eternal Word made flesh.',
    category: 'Scripture Memory',
  },
  {
    id: 'q6',
    question: 'What is the shortest verse in the King James Bible?',
    options: ['Rejoice evermore.', 'Jesus wept.', 'Pray without ceasing.', 'God is love.'],
    correctIndex: 1,
    reference: 'John 11:35',
    explanation: 'Jesus wept at the tomb of Lazarus, showing His deep compassion.',
    category: 'Scripture Memory',
  },
  {
    id: 'q7',
    question: 'In Ephesians 6, what is called "the sword of the Spirit"?',
    options: ['Prayer', 'The shield of faith', 'The word of God', 'The breastplate'],
    correctIndex: 2,
    reference: 'Ephesians 6:17',
    explanation: 'God’s Word is the believer’s offensive spiritual weapon.',
    category: 'Scripture Memory',
  },
  {
    id: 'q8',
    question: 'Which prophet prayed for fire from heaven on Mount Carmel?',
    options: ['Elijah', 'Elisha', 'Samuel', 'Nathan'],
    correctIndex: 0,
    reference: '1 Kings 18:36–38',
    explanation: 'Elijah prayed simply and God sent fire from heaven to turn hearts back to Him.',
    category: 'Knowledge',
  },
  {
    id: 'q9',
    question: 'Which Psalm begins, "The LORD is my shepherd; I shall not want"?',
    options: ['Psalm 1', 'Psalm 19', 'Psalm 23', 'Psalm 91'],
    correctIndex: 2,
    reference: 'Psalm 23:1',
    explanation: 'King David wrote Psalm 23 celebrating God’s faithful care.',
    category: 'Scripture Memory',
  },
  {
    id: 'q10',
    question: 'Where did Paul encourage believers to "Pray without ceasing"?',
    options: ['Romans 8:28', '1 Thessalonians 5:17', 'Galatians 5:22', 'Philippians 4:13'],
    correctIndex: 1,
    reference: '1 Thessalonians 5:17',
    explanation: 'Paul encourages a steady posture of communion with God throughout the day.',
    category: 'Scripture Memory',
  },
  {
    id: 'q11',
    question: 'How many books are in the Old and New Testaments combined?',
    options: ['56', '62', '66', '72'],
    correctIndex: 2,
    reference: 'KJV Canon',
    explanation: '39 books in the Old Testament plus 27 in the New Testament equal 66 books.',
    category: 'Knowledge',
  },
  {
    id: 'q12',
    question: 'Which city’s walls fell after Joshua and Israel marched around it in obedience?',
    options: ['Jericho', 'Bethel', 'Hebron', 'Nazareth'],
    correctIndex: 0,
    reference: 'Joshua 6:20',
    explanation: 'By faith and obedience to God’s instructions, the walls of Jericho came down.',
    category: 'Knowledge',
  },
  {
    id: 'q13',
    question: 'Which fruit is listed first in Galatians 5:22 ("the fruit of the Spirit")?',
    options: ['Joy', 'Peace', 'Love', 'Gentleness'],
    correctIndex: 2,
    reference: 'Galatians 5:22',
    explanation: 'Love leads the list of the Spirit’s fruit: love, joy, peace, longsuffering, and more.',
    category: 'Scripture Memory',
  },
  {
    id: 'q14',
    question: 'What did Jesus command the storm on the Sea of Galilee?',
    options: ['Arise, shine', 'Peace, be still', 'Fear not', 'Stand fast'],
    correctIndex: 1,
    reference: 'Mark 4:39',
    explanation: 'At Christ’s word, the wind ceased and there was a great calm.',
    category: 'Scripture Memory',
  },
  {
    id: 'q15',
    question: 'Which young king repaired the temple and rediscovered the book of the law?',
    options: ['Josiah', 'Solomon', 'Saul', 'Jehoshaphat'],
    correctIndex: 0,
    reference: '2 Kings 22:8–13',
    explanation: 'Josiah sparked a nationwide revival after hearing God’s Word read aloud.',
    category: 'Knowledge',
  },
  {
    id: 'q16',
    question: 'Finish the verse: "Trust in the LORD with all thine heart; and lean not unto..."',
    options: ['thy friends', 'thine own understanding', 'the silver and gold', 'thy strength'],
    correctIndex: 1,
    reference: 'Proverbs 3:5',
    explanation: 'Trusting the Lord with all our heart replaces reliance on limited sight.',
    category: 'Scripture Memory',
  },
  {
    id: 'q17',
    question: 'Which disciple stepped out of the boat to walk toward Jesus on the water?',
    options: ['Andrew', 'Thomas', 'Peter', 'James'],
    correctIndex: 2,
    reference: 'Matthew 14:28–29',
    explanation: 'Peter stepped out on Jesus’ word "Come" and was lifted safely when he cried out.',
    category: 'Knowledge',
  },
  {
    id: 'q18',
    question: 'Finish the verse: "Be still, and know that..."',
    options: ['I am God', 'peace shall come', 'joy is near', 'hope endures'],
    correctIndex: 0,
    reference: 'Psalm 46:10',
    explanation: 'Quiet places with God anchor our confidence in His sovereignty.',
    category: 'Scripture Memory',
  },
  {
    id: 'q19',
    question: 'Which Old Testament book contains the promise, "Arise, shine; for thy light is come"?',
    options: ['Jeremiah', 'Isaiah', 'Proverbs', 'Psalms'],
    correctIndex: 1,
    reference: 'Isaiah 60:1',
    explanation: 'Isaiah calls God’s people to rise up and reflect the glory of the Lord.',
    category: 'Scripture Memory',
  },
  {
    id: 'q20',
    question: 'How many days and nights did rain fall during the flood in Noah’s time?',
    options: ['7', '21', '40', '70'],
    correctIndex: 2,
    reference: 'Genesis 7:12',
    explanation: 'The rain was upon the earth forty days and forty nights.',
    category: 'Knowledge',
  },
  {
    id: 'q21',
    question: 'Which letter teaches, "I can do all things through Christ which strengtheneth me"?',
    options: ['Galatians', 'Ephesians', 'Philippians', 'Colossians'],
    correctIndex: 2,
    reference: 'Philippians 4:13',
    explanation: 'Paul learned contentment and strength in Christ through every season.',
    category: 'Scripture Memory',
  },
  {
    id: 'q22',
    question: 'In Luke 15, what did the father do when he saw the returning prodigal son afar off?',
    options: ['Locked the gate', 'Had compassion and ran to him', 'Sent a servant away', 'Waited silently'],
    correctIndex: 1,
    reference: 'Luke 15:20',
    explanation: 'The father ran, embraced him, and celebrated his son’s return.',
    category: 'Knowledge',
  },
  {
    id: 'q23',
    question: 'Which verse promises, "Call unto me, and I will answer thee, and shew thee great and mighty things"?',
    options: ['Jeremiah 33:3', 'Joel 2:28', 'Matthew 7:7', 'James 1:5'],
    correctIndex: 0,
    reference: 'Jeremiah 33:3',
    explanation: 'God invites persistent, expectant prayer for things beyond our sight.',
    category: 'Scripture Memory',
  },
  {
    id: 'q24',
    question: 'Who was the mother of the prophet Samuel who prayed earnestly in the temple?',
    options: ['Ruth', 'Esther', 'Hannah', 'Deborah'],
    correctIndex: 2,
    reference: '1 Samuel 1:10–20',
    explanation: 'Hannah poured out her heart in prayer and dedicated Samuel to the Lord.',
    category: 'Knowledge',
  },
];

/**
 * Progressive milestone badges across clear ranges starting right from the 1st action:
 * Notes made (1+), Highlights made (1+), and Reading/Study Plans completed (1+).
 */
export const MILESTONE_BADGES: MilestoneBadgeTier[] = [
  // Notes Made
  { id: 'notes-1', category: 'notes', title: 'First Scribe', rangeLabel: '1–4 notes', minCount: 1, maxCount: 4, description: 'Wrote your very first personal Bible study note.' },
  { id: 'notes-5', category: 'notes', title: 'Faithful Note-Taker', rangeLabel: '5–14 notes', minCount: 5, maxCount: 14, description: 'Capturing insights steadily as you read Scripture.' },
  { id: 'notes-15', category: 'notes', title: 'Scripture Journaler', rangeLabel: '15–29 notes', minCount: 15, maxCount: 29, description: 'Building a rich personal journal of God’s Word.' },
  { id: 'notes-30', category: 'notes', title: 'Study Keeper', rangeLabel: '30–59 notes', minCount: 30, maxCount: 59, description: 'Treasuring deep reflections across many chapters.' },
  { id: 'notes-60', category: 'notes', title: 'Living Archive', rangeLabel: '60+ notes', minCount: 60, description: 'A lasting treasury of personal Bible study notes.' },

  // Highlights Made
  { id: 'hl-1', category: 'highlights', title: 'First Spark', rangeLabel: '1–4 highlights', minCount: 1, maxCount: 4, description: 'Marked your very first verse to remember.' },
  { id: 'hl-5', category: 'highlights', title: 'Golden Marker', rangeLabel: '5–19 highlights', minCount: 5, maxCount: 19, description: 'Collecting promises and verses that speak to you.' },
  { id: 'hl-20', category: 'highlights', title: 'Verse Collector', rangeLabel: '20–49 highlights', minCount: 20, maxCount: 49, description: 'Highlighting key truths across the Scriptures.' },
  { id: 'hl-50', category: 'highlights', title: 'Light Bearer', rangeLabel: '50–99 highlights', minCount: 50, maxCount: 99, description: 'Illuminating a vibrant map of favorite passages.' },
  { id: 'hl-100', category: 'highlights', title: 'Illuminated Word', rangeLabel: '100+ highlights', minCount: 100, description: 'Over one hundred highlighted Scriptures saved.' },

  // Reading / Study Plans Completed
  { id: 'plan-1', category: 'plans', title: 'First Plan', rangeLabel: '1 plan', minCount: 1, maxCount: 1, description: 'Completed your very first reading or study plan.' },
  { id: 'plan-2', category: 'plans', title: 'Steady Walker', rangeLabel: '2–3 plans', minCount: 2, maxCount: 3, description: 'Finishing plans consistently with daily discipline.' },
  { id: 'plan-4', category: 'plans', title: 'Devoted Scholar', rangeLabel: '4–6 plans', minCount: 4, maxCount: 6, description: 'Growing steadily through structured Bible study.' },
  { id: 'plan-7', category: 'plans', title: 'Word Pillar', rangeLabel: '7–11 plans', minCount: 7, maxCount: 11, description: 'Rooted deeply across multiple completed plans.' },
  { id: 'plan-12', category: 'plans', title: 'Covenant Finisher', rangeLabel: '12+ plans', minCount: 12, description: 'A full season of devotion and faithful completion.' },
];

export const BADGE_CATEGORY_META: Record<
  BadgeCategoryId,
  { label: string; unit: string }
> = {
  notes: { label: 'Notes Made', unit: 'notes' },
  highlights: { label: 'Highlights Made', unit: 'highlights' },
  plans: { label: 'Study Plans Completed', unit: 'plans' },
};

export function computeProgressiveBadges(counts: {
  notes: number;
  highlights: number;
  plans: number;
}): ComputedBadgeStatus[] {
  return MILESTONE_BADGES.map((badge) => {
    const currentCount = counts[badge.category];
    return {
      ...badge,
      currentCount,
      earned: currentCount >= badge.minCount,
    };
  });
}
