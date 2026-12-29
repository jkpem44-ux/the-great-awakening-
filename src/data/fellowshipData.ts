export interface FellowshipScheduleItem {
  id: string;
  day: string;
  dayIndex: number; // 0 = Sunday ... 6 = Saturday in Africa/Kampala (EAT, UTC+3)
  icsDay: string;
  title: string;
  category: 'revival' | 'fasting' | 'clinic';
  categoryLabel: string;
  time: string;
  description: string;
}

export interface TestimonyItem {
  id: string;
  number: string;
  name: string;
  role: string;
  excerpt: string;
  paragraphs: string[];
  photoUrl?: string;
  isCommunity?: boolean;
  recordedDate?: string;
}

export const CURRENT_YEAR = String(new Date().getFullYear());

const WHATSAPP_PREFILLED_TEXT =
  "Hello Minister Joel, I just visited The Great Awakening Fellowship website and I'd love to join and learn more about the fellowship.";

export const FELLOWSHIP_META = {
  fullTitle: 'The Great Awakening Fellowship',
  shortTitle: 'Great Awakening',
  appShortName: 'GA Fellowship',
  androidApkUrl:
    String(
      (import.meta.env as Record<string, string | undefined>).VITE_ANDROID_APK_URL ?? ''
    ).trim() ||
    'https://github.com/jkpem44-ux/the-great-awakening-/releases/latest/download/GA-Fellowship.apk',
  androidApkFilename: 'GA-Fellowship.apk',
  year: CURRENT_YEAR,
  motto: ['Arise', 'Revive', 'Impact'],
  scriptureQuote: 'I will pour out my Spirit on all people...',
  scriptureRef: 'Joel 2:28',
  leader: 'Minister Joel Mugalya',
  leaderPhone: '+256759667283',
  leaderTelHref: 'tel:+256759667283',
  leaderSmsHref: `sms:+256759667283?body=${encodeURIComponent(
    "Hello Minister Joel, I'd love to join The Great Awakening Fellowship."
  )}`,
  leaderWhatsappHref: `https://wa.me/256759667283?text=${encodeURIComponent(WHATSAPP_PREFILLED_TEXT)}`,
  contactEmail: 'greatawakeningfellowship1@gmail.com',
  contactMailtoHref: 'mailto:greatawakeningfellowship1@gmail.com',
  websiteUrl: 'https://the-great-awakening.fellowship-c.workers.dev/',
  shareMessage:
    'Join The Great Awakening Fellowship — Arise · Revive · Impact (Joel 2:28). Online prayer, fasting & revival nights led by Minister Joel Mugalya:',
  timezone: 'Africa/Kampala',
  timezoneShort: 'EAT',
  timezoneOffsetMinutes: 180, // UTC+3 year-round (Uganda observes no DST)
  startHourEAT: 21,
  startMinuteEAT: 30,
  durationMinutes: 60,
  introVideoUrl: '/assets/video/gaf_welcome_v4.mp4',
  introVideoPoster: '/assets/video/gaf_poster.jpg',
  introVideoFilename: 'The_Great_Awakening_Welcome_Film.mp4',
  foundedDate: '20 December 2025',
  meetingTime: '9:30 PM – 10:30 PM EAT',
  meetingDaysShort: 'Mon, Tue, Wed, Fri & Sat',
  emblemImage: '/assets/emblem/ga_emblem.jpg',
  crestImage: '/assets/emblem/ga_emblem.jpg',
  pdfUrl: '/assets/booklet/the-great-awakening-fellowship-2026-v4.pdf',
  pdfFilename: `The_Great_Awakening_Fellowship_${CURRENT_YEAR}.pdf`,
  bookletPages: [
    '/assets/booklet/pages/page-1.jpg',
    '/assets/booklet/pages/page-2.jpg',
    '/assets/booklet/pages/page-3.jpg',
    '/assets/booklet/pages/page-4.jpg',
    '/assets/booklet/pages/page-5.jpg',
    '/assets/booklet/pages/page-6.jpg',
    '/assets/booklet/pages/page-7.jpg',
    '/assets/booklet/pages/page-8.jpg',
    '/assets/booklet/pages/page-9.jpg',
  ],
};

export const WHO_WE_ARE = {
  heading: 'Who Are We and What Are We?',
  leadParagraph:
    'We are a group of faith-driven young people who are hungry for God and are willing to live a life that is pleasing unto our God and we have been handed the mandate to prepare the generation for spiritual awakening. We are not just a WhatsApp group, but we are a family that loves, cares and looks out for each other.',
  bodyParagraphs: [
    'We come together on specific days to pray and seek God together as a family of people who lie in the same boats. You may ask yourself if there’s anyone who can really understand your situation and what you’re going through — guess what? Here in The Great Awakening, we are ready to help you carry your burdens, carry your loads off your shoulder and show you that this is a place where you are loved, cherished and valued no matter your situation, circumstance, background or way of life.',
    'We don’t segregate, judge or look down on one another, but share each other’s burdens and help each other grow in faith in Christ Jesus.',
  ],
  pullQuote:
    'We are not just a WhatsApp group, but we are a family that loves, cares and looks out for each other.',
};

export const OUR_VISION = {
  heading: 'What Is Our Vision?',
  reference: 'Joel 2:28',
  paragraphs: [
    'Birthing a Global Move of God that will impact all races of people around the world, as seen in Joel 2:28, we believe that these are the times that God will pour out His Spirit upon all flesh. We believe that as young people, when we pray, God is more than able to answer with His mighty miracles, signs and wonders despite of age — because we know that when it comes to the things of the spirit, it’s not about how old you are or what you look like, it’s about how hungry you are for God.',
    'We believe and have seen that God can move in young men and as He did mighty works in the Bible days, He is still able to do it again, and our prayer is that He might do it again in our generation. We might be an online fellowship, but we believe that distance is not a limitation to what God can do.',
  ],
};

export const ORIGIN_SECTIONS = [
  {
    number: '01',
    heading: 'When Did We Start This Fellowship?',
    meta: '20th December, 2025 · 9:30 PM Night Fellowships',
    body: 'Everything big starts small and like any other, we started as a small group of hungry young men and women for God. We started on 20th December, 2025, with our night fellowships that were always held at 9:30 PM in the night — not because we didn’t have movies to watch, games to play or people to talk to, or scroll on social media platforms, but because we were driven by hunger for God, we decided to start letting go of some things at that time just to have time in the presence of God. Though we might be an online fellowship, we have experienced the presence of God that’s undeniable in our fellowships despite the distances we are from each other.',
  },
  {
    number: '02',
    heading: 'Why Did We Start?',
    meta: 'Habakkuk 1:5 · Alignment & Preparation',
    body: 'To be aligned and enter preparation for what God is about to do in our days (Habakkuk 1:5). As young people who saw our only and most important need as God, we decided to continue in prayer and fellowship so that we might not miss out on what the Lord is to do in our generation and times. We believe these are the seasons of a great outpouring and we couldn’t risk missing it, so we decided to give ourselves to the life of prayer and spiritual living as a family.',
  },
  {
    number: '03',
    heading: 'Why Are We Doing This?',
    meta: 'Global Revival · Word & Prayer',
    body: 'We believe necessity is laid upon us as young people to awaken the land for a global revival. We believe that in continuous study of the word and prayer something can be birthed, because a generation that can pray is one that can touch God. We believe there’s more of God than there’s just written down; we believe everything written can be seen in due time if we shall pray and humble ourselves under the Hand of God.',
  },
];

export const FELLOWSHIP_STRUCTURE_INTRO =
  'In The Great Awakening we are a fellowship that belongs to the Holy Spirit and believes in the leadership of the Holy Spirit. On our fellowship revival nights we pray, hear the word and experience the mighty hand of God from 9:30 PM to 10:30 PM East Africa Time on Monday, Tuesday, Wednesday, Friday and Saturday — whereby we have a prayer clinic on Saturday, learning more and more about prayer.';

export const FELLOWSHIP_SCHEDULE: FellowshipScheduleItem[] = [
  {
    id: 'monday',
    day: 'Monday',
    dayIndex: 1,
    icsDay: 'MO',
    title: 'Revival Night',
    category: 'revival',
    categoryLabel: 'Revival',
    time: '9:30 PM – 10:30 PM EAT',
    description: 'Corporate prayer, hearing the Word, and seeking the presence of God together.',
  },
  {
    id: 'tuesday',
    day: 'Tuesday',
    dayIndex: 2,
    icsDay: 'TU',
    title: 'Fasting & Revival Night',
    category: 'fasting',
    categoryLabel: 'Fasting & Revival',
    time: '9:30 PM – 10:30 PM EAT',
    description: 'A consecrated day of fasting concluding in our united evening revival fellowship.',
  },
  {
    id: 'wednesday',
    day: 'Wednesday',
    dayIndex: 3,
    icsDay: 'WE',
    title: 'Revival Night',
    category: 'revival',
    categoryLabel: 'Revival',
    time: '9:30 PM – 10:30 PM EAT',
    description: 'Midweek gathering in the Spirit, study of the Word, and fervent intercession.',
  },
  {
    id: 'friday',
    day: 'Friday',
    dayIndex: 5,
    icsDay: 'FR',
    title: 'Fasting & Revival Night',
    category: 'fasting',
    categoryLabel: 'Fasting & Revival',
    time: '9:30 PM – 10:30 PM EAT',
    description: 'Fasting together and pressing in for miracles, signs, wonders and spiritual awakening.',
  },
  {
    id: 'saturday',
    day: 'Saturday',
    dayIndex: 6,
    icsDay: 'SA',
    title: 'Revival Night & Prayer Clinic',
    category: 'clinic',
    categoryLabel: 'Prayer Clinic',
    time: '9:30 PM – 10:30 PM EAT',
    description: 'Revival fellowship paired with our weekly Prayer Clinic — learning more and more about prayer.',
  },
];

export const OUR_IMPACT = {
  heading: 'What Is Our Impact?',
  paragraphs: [
    'Ever since we started this fellowship, by the grace of God lives have been greatly impacted through the ministration of the Spirit, ministration of the word and other spiritual activities. And through this we have seen mighty transformations in our members and I believe you are about to be greatly impacted too, and your life will never be the same again.',
    'We have seen God touch the lives of many people — faith and hope being restored in the lives of many. Undeniable miracles, signs and wonders; expect a miracle as you make it a deal to become part of us.',
  ],
};

export const LEADERSHIP = {
  heading: 'Leadership of the Group',
  name: 'Minister Joel Mugalya',
  role: 'Visionary Leader',
  body: 'Our leader, Minister Joel Mugalya, is our visionary leader committed to serving God and advancing the work of His kingdom with a mighty calling of bringing God’s people back to Him through the ministry of the Holy Spirit and of miracles, signs and wonders. Having served God faithfully for years now with tangible proof that Jesus is confirmed with miracles, signs and wonders.',
};

export const TESTIMONIES: TestimonyItem[] = [
  {
    id: 'minister-joel',
    number: '01',
    name: 'Minister Joel',
    role: 'Fellowship Leader',
    excerpt:
      'God can never gather men and do nothing — we have seen incredible manifestations of God’s undeniable miraculous power.',
    paragraphs: [
      'My name is Minister Joel. As we all know that God can never gather men and do nothing, we have seen incredible manifestations of God’s undeniable miraculous power. In one of our power-packed fellowships the presence of God was so strong and I was directed to touch a pillar, and the power of God fell on the pillar as it is scripted that the hankie of Paul carried power to heal — and after that no man could touch that pillar; the presence of God was so strong that every flesh that touched that pillar couldn’t stand the power of God. That very power is still here to touch you and turn your life around, for the kingdom of heaven is not just words but power.',
      'Another remarkable thing that happened one time was the visible deliverance power of God. I will never forget two young boys that were brought to our fellowship and had covenanted themselves to powers of darkness. As we continued praying, the evil spirits in the boys began manifesting and we entered the authority of the believer to cast them out, and God was faithful — the boys were set free.',
    ],
  },
  {
    id: 'jayson',
    number: '02',
    name: 'Jayson',
    role: 'Fellowship Member',
    excerpt:
      'I remember it was one night where I was praying with him and that’s where everything changed — that’s when I knew that God is not a fantasy neither is the Bible one either.',
    paragraphs: [
      'My name is Jayson and I’m happy to be part of The Great Awakening family and fellowship because my life has never remained the same ever since I met our leader (papa Joel). I remember I had issues with my faith as to whether God was real or not — not because I had never seen the miraculous happen or something of that sort, but because it had never happened to me in my life.',
      'I remember it was one night where I was praying with him and that’s where everything changed; that’s when I knew that God is not a fantasy neither is the Bible one either. This is the man that taught me the ways of the Spirit. As I grew closer to him, I found him as a mentor, a friend and a father (in the spirit) unto me. Things I couldn’t tell my parents, I could tell him; things I couldn’t easily express I found it easy to express to him. My life has never remained the same since I met him and I believe yours won’t stay the same.',
    ],
  },
  {
    id: 'juliet',
    number: '03',
    name: 'Juliet',
    role: 'Fellowship Member',
    excerpt:
      'Through that friendship, I learnt a lot that I couldn’t explain back then. Slowly by slowly, day by day, they were creating in me a hunger for God.',
    paragraphs: [
      'My name is Juliet. Mine is simple. All I can say is that truthfully speaking, I have seen the hand of the Lord, cause even for me to know God now it was papa that led me. I met him when I didn’t know anything about God — I only knew God was there, but for me to experience Him, it was papa; actually he determined how my life will be coz of the foundation he gave me.',
      'Actually he allowed to be called every name because he became my friend. I didn’t know anyone spiritual before I met him, but as he became my friend many thought he was my lover — but he came as a friend coz that’s the only way God could make Himself known to me, and through that friendship I learnt a lot that I couldn’t explain back then. But slowly by slowly, day by day, they were creating in me a hunger for God.',
    ],
  },
  {
    id: 'mercy',
    number: '04',
    name: 'Mercy',
    role: 'Fellowship Member',
    excerpt:
      'He has never judged me because of my errors but instead corrected me. He has helped me lay a firm foundation in Christ.',
    paragraphs: [
      'My name is Mercy. I bless the Lord for papa Joel. To me, I bless the Lord for bringing him into my life. He has been a loving father to me that I can tell by his actions. He has taught me many things in relation to ministry; he has helped me lay a firm foundation in Christ by his beautiful sermons and the little talks we’ve been having. He has always prayed for me and indeed God has been working things out.',
      'Whenever I could get hurt emotionally he is the first person at times that I always share with because I feel comfort as I do share with him. He has never judged me because of my errors but instead corrected me. But in brief, all that I’ve gained as of yet is because of him, and for the person I will be, is still because of him.',
    ],
  },
  {
    id: 'parvin',
    number: '05',
    name: 'Parvin',
    role: 'Fellowship Member',
    excerpt:
      'The Word I have always been hearing has helped me overcome temptations and difficulties. Indeed it has always awakened my spirit.',
    paragraphs: [
      'My name is Parvin and I thank God for ever since I joined The Great Awakening, my life never stayed the same. I’ve been transformed and elevated spiritually. The Word I have always been hearing has helped me overcome temptations and difficulties. Indeed it has always awakened my spirit. Glory be to God.',
    ],
  },
  {
    id: 'leila',
    number: '06',
    name: 'Leila',
    role: 'Fellowship Member',
    excerpt:
      'What started as a journey of confusion has gradually become a journey of knowing Him, growing in faith and discovering more about His purpose for my life.',
    paragraphs: [
      'My name is Leila and I am a young girl called by God to serve Him. My journey began in Senior One, Term Two, when I started experiencing things I did not understand. I had unusual dreams, saw events before they happened and encountered spiritual experiences I could not explain because I knew little about spiritual matters. I often felt misunderstood and my stubbornness sometimes made it hard for others to listen. However, in the middle of it, I had two prayer requests: that God would help me complete S.1 and lead me to a new school, and that He would connect me with people who would help me grow spiritually and know Him better.',
      'One thing I am grateful to God for is that He answered my prayers by connecting me with the right people who would help me grow. I have learned that some relationships are divine connections through which God helps us understand our calling and become more grounded in Him. Ever since I met them and began fellowshipping in The Great Awakening, my life has not remained the same. My spiritual life has experienced a great transformation. I have witnessed miracles, seen the hand of God upon my life and experienced the move of the Holy Spirit during our fellowships, through the teachings of Min. Joel, prayers and fellowship. I have come to understand God more deeply. I have also realized that there is so much more to knowing Him than I once understood.',
      'Looking back, I can only say that God has been faithful. What started as a journey of confusion has gradually become a journey of knowing Him, growing in faith and discovering more about His purpose for my life. All the glory belongs to Him.',
    ],
  },
];

export const LEADER_MESSAGE = {
  heading: 'A Message from Our Leader',
  scriptureQuote:
    'Then I heard the voice of the Lord, saying, “Whom shall I send, and who will go for Us?” Then I said, “Here am I. Send me!”',
  scriptureRef: 'Isaiah 6:8',
  paragraphs: [
    'I am glad to share this little message with you this very hour. God is not looking for golden vessels, but for yielded, available vessels that He will use to become a voice to their generation — and always remember, God is not a respecter of persons. What He has used many to do, He can do it through you; but the question remains: are you available to be used by God?',
    'We are in a generation where God wants to do something great in the land, but He’s looking out for your yes tonight. As you read this, make it a deal to surrender to the Master and tell Him, “Here I am Lord, use me,” and He will anoint and quicken you to do mighty works in your house, school and even the nations of the world.',
    'I am a living testimony that God can use anyone despite their age, and God is calling you today. As you become part of The Great Awakening you become part of a Global move of God that is going to impact nations. Lastly, if you want to see God in your life, live Holy, obey Him and you shall eat the good of the land. Thank you.',
  ],
  closing: 'Minister Joel Mugalya',
  closingSub: `The Great Awakening Fellowship · ${CURRENT_YEAR}`,
};
