export interface ReadingPlanDay {
  day: number;
  title: string;
  book: string;
  chapter: number;
  verse?: number;
  refLabel: string;
}

export interface ReadingPlan {
  id: string;
  title: string;
  subtitle: string;
  durationLabel: string;
  days: ReadingPlanDay[];
}

export interface WeeklyStudyGuide {
  id: string;
  weekLabel: string;
  title: string;
  themeVerse: string;
  summary: string;
  discussionPrompts: string[];
  passages: Array<{
    book: string;
    chapter: number;
    verse?: number;
    ref: string;
    note: string;
  }>;
}

export const READING_PLANS: ReadingPlan[] = [
  {
    id: 'revival-7',
    title: '7-Day Revival & Holy Spirit',
    subtitle: 'Align your heart with Joel 2:28 and ignite a fresh hunger for prayer.',
    durationLabel: '7 Days',
    days: [
      { day: 1, title: 'The Promise of Outpouring', book: 'Joel', chapter: 2, verse: 28, refLabel: 'Joel 2' },
      { day: 2, title: 'Power to Witness', book: 'Acts', chapter: 1, verse: 8, refLabel: 'Acts 1' },
      { day: 3, title: 'Day of Pentecost', book: 'Acts', chapter: 2, verse: 1, refLabel: 'Acts 2' },
      { day: 4, title: 'Heal Our Land', book: '2 Chronicles', chapter: 7, verse: 14, refLabel: '2 Chronicles 7' },
      { day: 5, title: 'Revive Your Work', book: 'Habakkuk', chapter: 3, verse: 2, refLabel: 'Habakkuk 3' },
      { day: 6, title: 'Living Water Within', book: 'John', chapter: 7, verse: 37, refLabel: 'John 7' },
      { day: 7, title: 'Not by Might, but by My Spirit', book: 'Zechariah', chapter: 4, verse: 6, refLabel: 'Zechariah 4' },
    ],
  },
  {
    id: 'prayer-fasting-14',
    title: '14-Day Prayer & Fasting',
    subtitle: 'Two focused weeks of intercession, humility, and seeking God’s face.',
    durationLabel: '14 Days',
    days: [
      { day: 1, title: 'The Secret Place', book: 'Matthew', chapter: 6, verse: 6, refLabel: 'Matthew 6' },
      { day: 2, title: 'The True Fast', book: 'Isaiah', chapter: 58, verse: 6, refLabel: 'Isaiah 58' },
      { day: 3, title: 'Cry Out to Me', book: 'Jeremiah', chapter: 33, verse: 3, refLabel: 'Jeremiah 33' },
      { day: 4, title: 'Call for Wisdom', book: 'James', chapter: 1, verse: 5, refLabel: 'James 1' },
      { day: 5, title: 'Pray Without Ceasing', book: '1 Thessalonians', chapter: 5, verse: 17, refLabel: '1 Thessalonians 5' },
      { day: 6, title: 'Persistent Prayer', book: 'Luke', chapter: 18, verse: 1, refLabel: 'Luke 18' },
      { day: 7, title: 'My Shepherd Restores Me', book: 'Psalms', chapter: 23, verse: 1, refLabel: 'Psalms 23' },
      { day: 8, title: 'Under His Wings', book: 'Psalms', chapter: 91, verse: 1, refLabel: 'Psalms 91' },
      { day: 9, title: 'Peace Over Anxiety', book: 'Philippians', chapter: 4, verse: 6, refLabel: 'Philippians 4' },
      { day: 10, title: 'Renewed Strength', book: 'Isaiah', chapter: 40, verse: 31, refLabel: 'Isaiah 40' },
      { day: 11, title: 'Interceding for All', book: '1 Timothy', chapter: 2, verse: 1, refLabel: '1 Timothy 2' },
      { day: 12, title: 'The Prayer of Faith', book: 'James', chapter: 5, verse: 16, refLabel: 'James 5' },
      { day: 13, title: 'Throne of Grace', book: 'Hebrews', chapter: 4, verse: 16, refLabel: 'Hebrews 4' },
      { day: 14, title: 'Exceeding Abundantly', book: 'Ephesians', chapter: 3, verse: 20, refLabel: 'Ephesians 3' },
    ],
  },
  {
    id: 'psalms-30',
    title: '30 Days in Psalms',
    subtitle: 'Thirty anchor Psalms for worship, comfort, courage, and praise.',
    durationLabel: '30 Days',
    days: [
      1, 2, 3, 4, 5, 8, 16, 19, 23, 24,
      27, 32, 34, 37, 40, 42, 46, 51, 55, 62,
      63, 73, 84, 90, 91, 100, 103, 121, 139, 150,
    ].map((ch, idx) => ({
      day: idx + 1,
      title: `Psalm ${ch}`,
      book: 'Psalms',
      chapter: ch,
      refLabel: `Psalms ${ch}`,
    })),
  },
  {
    id: 'gospels-30',
    title: '30 Days Through the Gospels',
    subtitle: 'Key chapters from the life, teachings, miracles, and victory of Jesus.',
    durationLabel: '30 Days',
    days: [
      { book: 'John', chapter: 1, title: 'The Word Became Flesh' },
      { book: 'Luke', chapter: 1, title: 'Nothing Impossible' },
      { book: 'Luke', chapter: 2, title: 'Birth of the Savior' },
      { book: 'Matthew', chapter: 3, title: 'Baptism of Jesus' },
      { book: 'Matthew', chapter: 4, title: 'Victory Over Temptation' },
      { book: 'Matthew', chapter: 5, title: 'Sermon on the Mount' },
      { book: 'Matthew', chapter: 6, title: 'Prayer & Trust' },
      { book: 'Matthew', chapter: 7, title: 'The Solid Rock' },
      { book: 'John', chapter: 3, title: 'Born Again' },
      { book: 'John', chapter: 4, title: 'Living Water' },
      { book: 'Mark', chapter: 4, title: 'Peace Be Still' },
      { book: 'Mark', chapter: 5, title: 'Power to Heal & Deliver' },
      { book: 'John', chapter: 6, title: 'Bread of Life' },
      { book: 'Matthew', chapter: 11, title: 'Rest for Your Soul' },
      { book: 'Matthew', chapter: 14, title: 'Walking on Water' },
      { book: 'John', chapter: 9, title: 'Light of the World' },
      { book: 'John', chapter: 10, title: 'The Good Shepherd' },
      { book: 'Luke', chapter: 15, title: 'Lost & Found' },
      { book: 'John', chapter: 11, title: 'Resurrection & Life' },
      { book: 'Luke', chapter: 18, title: 'Persistent Faith' },
      { book: 'Matthew', chapter: 24, title: 'Watch & Be Ready' },
      { book: 'Matthew', chapter: 25, title: 'Faithful Servants' },
      { book: 'John', chapter: 13, title: 'Humble Love' },
      { book: 'John', chapter: 14, title: 'The Way, Truth & Life' },
      { book: 'John', chapter: 15, title: 'Abide in the Vine' },
      { book: 'John', chapter: 16, title: 'The Helper Comes' },
      { book: 'John', chapter: 17, title: 'Jesus Prays for Us' },
      { book: 'John', chapter: 19, title: 'It Is Finished' },
      { book: 'John', chapter: 20, title: 'He Is Risen' },
      { book: 'Matthew', chapter: 28, title: 'The Great Commission' },
    ].map((d, idx) => ({
      day: idx + 1,
      title: d.title,
      book: d.book,
      chapter: d.chapter,
      refLabel: `${d.book} ${d.chapter}`,
    })),
  },
];

export const WEEKLY_STUDY_GUIDES: WeeklyStudyGuide[] = [
  {
    id: 'week-awakening',
    weekLabel: 'Study Guide 1 · Foundation',
    title: 'Hunger for a Fresh Outpouring',
    themeVerse: 'Joel 2:28',
    summary:
      'God responds to a generation that chooses prayer over distraction. This guide helps our fellowship prepare spiritually for what the Lord is doing.',
    discussionPrompts: [
      'What distractions are you willing to lay aside during night fellowship this week?',
      'Where do you personally need a fresh outpouring of the Holy Spirit right now?',
      'How can we encourage someone else in the family to stay consistent in prayer?',
    ],
    passages: [
      { book: 'Joel', chapter: 2, verse: 28, ref: 'Joel 2:28–29', note: 'God’s promise to pour out His Spirit on all flesh.' },
      { book: 'Habakkuk', chapter: 1, verse: 5, ref: 'Habakkuk 1:5', note: 'Alignment for what God is doing in our generation.' },
      { book: 'Acts', chapter: 1, verse: 8, ref: 'Acts 1:8', note: 'Power received when the Holy Spirit comes upon you.' },
      { book: 'Zechariah', chapter: 4, verse: 6, ref: 'Zechariah 4:6', note: 'Not by human might, but by God’s Spirit.' },
    ],
  },
  {
    id: 'week-prayer-fire',
    weekLabel: 'Study Guide 2 · Prayer Clinic',
    title: 'Building a Consistent Prayer Life',
    themeVerse: 'Luke 18:1',
    summary:
      'Prayer is not only for emergencies — it is how we stay anchored, hear God’s voice, and carry one another’s burdens together.',
    discussionPrompts: [
      'What time of day helps you pray with the clearest focus?',
      'Share one prayer God answered for you or your family recently.',
      'Who can we lift up together in intercession tonight?',
    ],
    passages: [
      { book: 'Luke', chapter: 18, verse: 1, ref: 'Luke 18:1', note: 'Always pray and do not lose heart.' },
      { book: 'Philippians', chapter: 4, verse: 6, ref: 'Philippians 4:6–7', note: 'Replacing anxiety with prayer and God’s peace.' },
      { book: 'James', chapter: 5, verse: 16, ref: 'James 5:16', note: 'The earnest prayer of the righteous brings results.' },
      { book: '1 Chronicles', chapter: 4, verse: 10, ref: '1 Chronicles 4:10', note: 'The bold prayer of Jabez for enlargement and blessing.' },
    ],
  },
  {
    id: 'week-identity',
    weekLabel: 'Study Guide 3 · Word & Faith',
    title: 'Standing Boldly in Your Identity in Christ',
    themeVerse: '2 Timothy 1:7',
    summary:
      'Age, background, or past mistakes cannot disqualify you when Christ dwells within you. Walk in courage, purity, and purpose.',
    discussionPrompts: [
      'Which lie or fear has tried to hold you back lately, and what verse answers it?',
      'What does it look like to live boldly for Jesus on campus, at work, or at home?',
    ],
    passages: [
      { book: '2 Timothy', chapter: 1, verse: 7, ref: '2 Timothy 1:7', note: 'Power, love, and a sound mind — not fear.' },
      { book: '1 Timothy', chapter: 4, verse: 12, ref: '1 Timothy 4:12', note: 'Let no one despise your youth; be an example.' },
      { book: 'Romans', chapter: 8, verse: 37, ref: 'Romans 8:37–39', note: 'More than conquerors through Him who loved us.' },
      { book: 'Ephesians', chapter: 6, verse: 10, ref: 'Ephesians 6:10–18', note: 'Putting on the whole armor of God.' },
    ],
  },
  {
    id: 'week-fellowship-love',
    weekLabel: 'Study Guide 4 · Family & Impact',
    title: 'Carrying One Another’s Burdens',
    themeVerse: 'Galatians 6:2',
    summary:
      'We are not just a WhatsApp group — we are a family that loves, checks in on, prays for, and uplifts every member.',
    discussionPrompts: [
      'Who in the fellowship can you check on or encourage with a message this week?',
      'How can we turn our shared testimonies into strength for new members?',
    ],
    passages: [
      { book: 'Galatians', chapter: 6, verse: 2, ref: 'Galatians 6:2', note: 'Bear one another’s burdens and fulfill Christ’s law.' },
      { book: 'Hebrews', chapter: 10, verse: 24, ref: 'Hebrews 10:24–25', note: 'Do not forsake gathering together to encourage each other.' },
      { book: 'Psalms', chapter: 133, verse: 1, ref: 'Psalms 133:1', note: 'Where brothers and sisters dwell in unity, God commands blessing.' },
      { book: 'Acts', chapter: 2, verse: 42, ref: 'Acts 2:42–47', note: 'Devoted to teaching, fellowship, prayer, and joyful unity.' },
    ],
  },
];

export const STARTER_MEMORY_VERSES: Array<{
  ref: string;
  book: string;
  chapter: number;
  verse: number;
  text: string;
}> = [
  {
    ref: 'Joel 2:28',
    book: 'Joel',
    chapter: 2,
    verse: 28,
    text: 'And it shall come to pass afterward, that I will pour out my spirit upon all flesh; and your sons and your daughters shall prophesy.',
  },
  {
    ref: 'Philippians 4:6–7',
    book: 'Philippians',
    chapter: 4,
    verse: 6,
    text: 'Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God.',
  },
  {
    ref: 'Isaiah 41:10',
    book: 'Isaiah',
    chapter: 41,
    verse: 10,
    text: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee.',
  },
  {
    ref: 'Jeremiah 33:3',
    book: 'Jeremiah',
    chapter: 33,
    verse: 3,
    text: 'Call unto me, and I will answer thee, and shew thee great and mighty things, which thou knowest not.',
  },
  {
    ref: '2 Timothy 1:7',
    book: '2 Timothy',
    chapter: 1,
    verse: 7,
    text: 'For God hath not given us the spirit of fear; but of power, and of love, and of a sound mind.',
  },
  {
    ref: 'John 3:16',
    book: 'John',
    chapter: 3,
    verse: 16,
    text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.',
  },
];
