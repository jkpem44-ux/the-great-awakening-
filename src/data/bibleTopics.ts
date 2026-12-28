export interface BibleTopicEntry {
  id: string;
  title: string;
  keywords: string[]; // Everyday words & alternate phrasings people type
  searchTerm: string; // Whole-Bible search keyword for additional verse matches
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
    keywords: ['worry', 'worried', 'worrying', 'anxiety', 'anxious', 'stress', 'stressed', 'panic', 'overwhelmed', 'nervous', 'overthinking', 'peace', 'calm mind'],
    searchTerm: 'peace',
    passages: [
      { book: 'Philippians', chapter: 4, verse: 6, endVerse: 7, summary: 'Do not be anxious; bring everything to God in prayer and receive His peace.' },
      { book: '1 Peter', chapter: 5, verse: 7, summary: 'Cast all your anxiety on Him because He cares for you.' },
      { book: 'Matthew', chapter: 6, verse: 34, summary: 'Do not worry about tomorrow; trust God for today.' },
      { book: 'Psalms', chapter: 55, verse: 22, summary: 'Cast your burden on the Lord and He will sustain you.' },
      { book: 'Isaiah', chapter: 26, verse: 3, summary: 'Perfect peace for the mind stayed on God.' },
      { book: 'John', chapter: 14, verse: 27, summary: 'Jesus gives His peace, not as the world gives.' },
    ],
  },
  {
    id: 'fear-courage',
    title: 'Fear, Courage & Boldness',
    keywords: ['fear', 'afraid', 'scared', 'terrified', 'courage', 'bold', 'boldness', 'brave', 'intimidated', 'fearful', 'nightmares'],
    searchTerm: 'fear not',
    passages: [
      { book: 'Isaiah', chapter: 41, verse: 10, summary: 'Fear not, for God is with you and will strengthen and uphold you.' },
      { book: '2 Timothy', chapter: 1, verse: 7, summary: 'God gave a spirit of power, love, and a sound mind—not fear.' },
      { book: 'Joshua', chapter: 1, verse: 9, summary: 'Be strong and courageous wherever you go.' },
      { book: 'Psalms', chapter: 27, verse: 1, summary: 'The Lord is my light and salvation; whom shall I fear?' },
      { book: 'Psalms', chapter: 56, verse: 3, summary: 'When I am afraid, I put my trust in You.' },
      { book: '1 John', chapter: 4, verse: 18, summary: 'Perfect love casts out all fear.' },
    ],
  },
  {
    id: 'revival-spirit',
    title: 'Revival & Outpouring of the Holy Spirit',
    keywords: ['revival', 'awakening', 'holy spirit', 'pour out', 'pentecost', 'anointing', 'fire', 'fill me', 'spiritual hunger', 'spirit of god'],
    searchTerm: 'spirit',
    passages: [
      { book: 'Joel', chapter: 2, verse: 28, endVerse: 29, summary: 'Fellowship anchor: God promises to pour out His Spirit on all flesh.' },
      { book: 'Acts', chapter: 1, verse: 8, summary: 'You will receive power when the Holy Spirit comes upon you.' },
      { book: 'Acts', chapter: 2, verse: 17, endVerse: 18, summary: 'Peter proclaims Joel’s prophecy fulfilled at Pentecost.' },
      { book: '2 Chronicles', chapter: 7, verse: 14, summary: 'Humble yourselves, pray, seek God’s face, and He will heal the land.' },
      { book: 'Habakkuk', chapter: 3, verse: 2, summary: 'O Lord, revive Your work in the midst of the years.' },
      { book: 'Zechariah', chapter: 4, verse: 6, summary: 'Not by might nor by power, but by My Spirit, says the Lord.' },
    ],
  },
  {
    id: 'enlargement-blessing',
    title: 'Enlargement, Breakthrough & Blessing',
    keywords: ['enlarge', 'enlargement', 'territory', 'coast', 'jabez', 'breakthrough', 'increase', 'blessing', 'bless', 'prosper', 'expansion', 'open doors'],
    searchTerm: 'bless',
    passages: [
      { book: '1 Chronicles', chapter: 4, verse: 10, summary: '2027 Theme: Jabez’s prayer for blessing, enlarged territory, and God’s hand.' },
      { book: 'Isaiah', chapter: 54, verse: 2, endVerse: 3, summary: 'Enlarge the place of your tent and stretch out with expectancy.' },
      { book: 'Deuteronomy', chapter: 28, verse: 2, endVerse: 6, summary: 'Blessings that overtake those who obey the Lord.' },
      { book: 'Psalms', chapter: 18, verse: 36, summary: 'You enlarged my steps beneath me so my feet do not slip.' },
      { book: 'Ephesians', chapter: 3, verse: 20, summary: 'God does exceedingly abundantly above all we ask or imagine.' },
      { book: 'Revelation', chapter: 3, verse: 8, summary: 'Behold, I have set before you an open door that no one can shut.' },
    ],
  },
  {
    id: 'healing-sickness',
    title: 'Healing, Health & Restoration',
    keywords: ['heal', 'healing', 'healed', 'sick', 'sickness', 'disease', 'pain', 'health', 'recover', 'hospital', 'restoration', 'restore', 'stripes'],
    searchTerm: 'heal',
    passages: [
      { book: 'Jeremiah', chapter: 17, verse: 14, summary: 'Heal me, O Lord, and I shall be healed.' },
      { book: 'Psalms', chapter: 103, verse: 2, endVerse: 3, summary: 'The Lord forgives all iniquities and heals all diseases.' },
      { book: 'Isaiah', chapter: 53, verse: 5, summary: 'By His wounds and stripes we are healed.' },
      { book: 'James', chapter: 5, verse: 14, endVerse: 15, summary: 'The prayer of faith will save the sick.' },
      { book: 'Jeremiah', chapter: 30, verse: 17, summary: 'I will restore health to you and heal your wounds.' },
      { book: 'Exodus', chapter: 15, verse: 26, summary: 'I am the Lord who heals you.' },
    ],
  },
  {
    id: 'forgiveness-mercy',
    title: 'Forgiveness, Mercy & Letting Go',
    keywords: ['forgive', 'forgiven', 'forgiveness', 'pardon', 'grudge', 'bitter', 'bitterness', 'mercy', 'repent', 'second chance', 'guilt', 'shame', 'offended'],
    searchTerm: 'forgive',
    passages: [
      { book: '1 John', chapter: 1, verse: 9, summary: 'If we confess our sins, God is faithful to forgive and cleanse us.' },
      { book: 'Ephesians', chapter: 4, verse: 32, summary: 'Be kind and compassionate, forgiving one another as God forgave you.' },
      { book: 'Colossians', chapter: 3, verse: 13, summary: 'Bear with one another and forgive any grievance.' },
      { book: 'Psalms', chapter: 103, verse: 12, summary: 'As far as the east is from the west, He removes our transgressions.' },
      { book: 'Matthew', chapter: 6, verse: 14, endVerse: 15, summary: 'Forgive others so your heavenly Father also forgives you.' },
      { book: 'Luke', chapter: 6, verse: 37, summary: 'Forgive, and you will be forgiven.' },
    ],
  },
  {
    id: 'tired-rest',
    title: 'Strength When Tired, Weak or Weary',
    keywords: ['tired', 'weary', 'exhausted', 'weak', 'weakness', 'burned out', 'burnout', 'rest', 'fatigue', 'no strength', 'give up', 'strength'],
    searchTerm: 'strength',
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
    keywords: ['wisdom', 'wise', 'guidance', 'guide', 'direction', 'confused', 'decision', 'choice', 'future', 'path', 'plan', 'purpose', 'lost'],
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
    keywords: ['money', 'finance', 'finances', 'financial', 'broke', 'debt', 'job', 'career', 'provision', 'provide', 'supply', 'needs', 'lack', 'tithe', 'generosity'],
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
    keywords: ['sad', 'grief', 'grieving', 'loss', 'died', 'death', 'funeral', 'heartbreak', 'broken heart', 'lonely', 'alone', 'depressed', 'depression', 'cry', 'tears', 'comfort'],
    searchTerm: 'comfort',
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
    keywords: ['love', 'marriage', 'marry', 'husband', 'wife', 'family', 'parents', 'relationship', 'friend', 'friendship', 'unity'],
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
    keywords: ['pray', 'prayer', 'praying', 'fast', 'fasting', 'intercession', 'seek god', 'quiet time', 'devotion', 'answered prayer'],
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
    keywords: ['protect', 'protection', 'safe', 'safety', 'enemy', 'enemies', 'attack', 'warfare', 'armor', 'armour', 'deliverance', 'evil', 'witchcraft', 'weapon', 'storm'],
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
    keywords: ['saved', 'salvation', 'born again', 'eternal life', 'grace', 'faith', 'gospel', 'jesus', 'believe', 'sin', 'cross', 'redemption'],
    searchTerm: 'salvation',
    passages: [
      { book: 'John', chapter: 3, verse: 16, endVerse: 17, summary: 'God so loved the world that He gave His only Son.' },
      { book: 'Romans', chapter: 10, verse: 9, endVerse: 10, summary: 'Confess Jesus as Lord and believe God raised Him to be saved.' },
      { book: 'Ephesians', chapter: 2, verse: 8, endVerse: 9, summary: 'Saved by grace through faith—a gift of God.' },
      { book: 'Romans', chapter: 8, verse: 1, summary: 'There is no condemnation for those who are in Christ Jesus.' },
      { book: 'Acts', chapter: 4, verse: 12, summary: 'Salvation is found in no one else under heaven.' },
    ],
  },
  {
    id: 'temptation-purity',
    title: 'Overcoming Temptation & Purity',
    keywords: ['tempt', 'temptation', 'lust', 'addiction', 'habit', 'sinning', 'purity', 'pure', 'self control', 'holiness', 'discipline', 'clean heart'],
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
    keywords: ['hope', 'joy', 'happy', 'happiness', 'thankful', 'gratitude', 'thanksgiving', 'praise', 'discouraged', 'encourage', 'encouragement', 'rejoice'],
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
    keywords: ['patience', 'patient', 'wait', 'waiting', 'delay', 'timing', 'trust', 'anger', 'angry', 'temper', 'calm', 'perseverance'],
    searchTerm: 'wait',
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
    keywords: ['identity', 'worth', 'value', 'calling', 'destiny', 'insecure', 'confidence', 'new creation', 'who am i', 'chosen'],
    searchTerm: 'chosen',
    passages: [
      { book: '2 Corinthians', chapter: 5, verse: 17, summary: 'If anyone is in Christ, he is a new creation.' },
      { book: 'Ephesians', chapter: 2, verse: 10, summary: 'We are God’s workmanship, created for good works.' },
      { book: 'Psalms', chapter: 139, verse: 14, summary: 'I am fearfully and wonderfully made.' },
      { book: '1 Peter', chapter: 2, verse: 9, summary: 'You are a chosen people, a royal priesthood.' },
      { book: 'Romans', chapter: 8, verse: 37, summary: 'In all these things we are more than conquerors.' },
    ],
  },
  {
    id: 'doubt-unbelief',
    title: 'Doubt, Unbelief & Strengthening Faith',
    keywords: ['doubt', 'doubting', 'unbelief', 'skeptical', 'questioning', 'hard to believe', 'weak faith', 'faith'],
    searchTerm: 'faith',
    passages: [
      { book: 'Mark', chapter: 9, verse: 24, summary: 'Lord, I believe; help my unbelief!' },
      { book: 'Hebrews', chapter: 11, verse: 1, summary: 'Faith is the substance of things hoped for, evidence of things unseen.' },
      { book: 'Romans', chapter: 10, verse: 17, summary: 'Faith comes by hearing the Word of God.' },
      { book: 'James', chapter: 1, verse: 6, summary: 'Ask in faith, without doubting.' },
      { book: 'Proverbs', chapter: 3, verse: 5, summary: 'Lean not on your own understanding.' },
    ],
  },
  {
    id: 'humility-pride',
    title: 'Humility, Meekness & Overcoming Pride',
    keywords: ['humble', 'humility', 'pride', 'proud', 'arrogant', 'ego', 'boast', 'servant', 'lowly'],
    searchTerm: 'humble',
    passages: [
      { book: 'James', chapter: 4, verse: 10, summary: 'Humble yourselves before the Lord and He will lift you up.' },
      { book: 'Proverbs', chapter: 16, verse: 18, summary: 'Pride goes before destruction and a haughty spirit before a fall.' },
      { book: 'Philippians', chapter: 2, verse: 3, endVerse: 4, summary: 'In humility value others above yourselves.' },
      { book: 'Micah', chapter: 6, verse: 8, summary: 'Do justly, love mercy, and walk humbly with your God.' },
      { book: '1 Peter', chapter: 5, verse: 6, summary: 'Humble yourselves under God’s mighty hand.' },
    ],
  },
  {
    id: 'words-tongue',
    title: 'Speech, Gossip & Guarding Your Tongue',
    keywords: ['tongue', 'gossip', 'words', 'speak', 'speech', 'lying', 'lies', 'curse', 'talk', 'mouth', 'rumor', 'slander'],
    searchTerm: 'tongue',
    passages: [
      { book: 'Proverbs', chapter: 18, verse: 21, summary: 'Death and life are in the power of the tongue.' },
      { book: 'Ephesians', chapter: 4, verse: 29, summary: 'Let only words that build others up come out of your mouth.' },
      { book: 'James', chapter: 3, verse: 5, endVerse: 6, summary: 'The tongue is small yet carries tremendous power.' },
      { book: 'Psalms', chapter: 141, verse: 3, summary: 'Set a guard over my mouth, Lord; keep watch over my lips.' },
      { book: 'Colossians', chapter: 4, verse: 6, summary: 'Let your speech always be gracious and seasoned with salt.' },
    ],
  },
  {
    id: 'fellowship-church',
    title: 'Church, Fellowship & Unity',
    keywords: ['church', 'fellowship', 'community', 'unity', 'brethren', 'gathering', 'believers', 'together', 'body of christ'],
    searchTerm: 'fellowship',
    passages: [
      { book: 'Hebrews', chapter: 10, verse: 24, endVerse: 25, summary: 'Do not neglect meeting together; encourage one another daily.' },
      { book: 'Psalms', chapter: 133, verse: 1, summary: 'How good and pleasant it is when God’s people dwell in unity.' },
      { book: 'Matthew', chapter: 18, verse: 20, summary: 'Where two or three gather in My name, there I am.' },
      { book: 'Acts', chapter: 2, verse: 42, summary: 'Devoted to teaching, fellowship, breaking bread, and prayer.' },
      { book: '1 Corinthians', chapter: 12, verse: 12, summary: 'Many members forming one body in Christ.' },
    ],
  },
  {
    id: 'youth-children',
    title: 'Children, Parenting & Young People',
    keywords: ['child', 'children', 'kids', 'parent', 'parents', 'parenting', 'son', 'daughter', 'youth', 'young', 'teen', 'raise'],
    searchTerm: 'children',
    passages: [
      { book: '1 Timothy', chapter: 4, verse: 12, summary: 'Let no one despise your youth; be an example to believers.' },
      { book: 'Proverbs', chapter: 22, verse: 6, summary: 'Train up a child in the way he should go.' },
      { book: 'Ephesians', chapter: 6, verse: 1, endVerse: 4, summary: 'Honor parents and raise children in the Lord’s instruction.' },
      { book: 'Psalms', chapter: 127, verse: 3, summary: 'Children are a heritage and reward from the Lord.' },
      { book: 'Deuteronomy', chapter: 6, verse: 6, endVerse: 7, summary: 'Teach God’s Word diligently to your children every day.' },
    ],
  },
  {
    id: 'work-diligence',
    title: 'Work, Diligence & Excellence',
    keywords: ['work', 'hard work', 'lazy', 'diligent', 'diligence', 'business', 'study', 'exam', 'school', 'success', 'excellence', 'labor'],
    searchTerm: 'diligent',
    passages: [
      { book: 'Colossians', chapter: 3, verse: 23, summary: 'Work heartily as working for the Lord, not merely for people.' },
      { book: 'Proverbs', chapter: 16, verse: 3, summary: 'Commit your work to the Lord and your plans will be established.' },
      { book: 'Proverbs', chapter: 12, verse: 24, summary: 'The hand of the diligent will rule.' },
      { book: 'Deuteronomy', chapter: 28, verse: 12, summary: 'The Lord blesses all the work of your hands.' },
      { book: 'Psalms', chapter: 1, verse: 3, summary: 'Whatever he does prospers like a tree planted by streams.' },
    ],
  },
  {
    id: 'truth-justice',
    title: 'Truth, Justice & Integrity',
    keywords: ['truth', 'honest', 'honesty', 'integrity', 'justice', 'fair', 'righteous', 'righteousness', 'corrupt', 'cheat', 'unfair'],
    searchTerm: 'righteous',
    passages: [
      { book: 'John', chapter: 8, verse: 32, summary: 'You shall know the truth, and the truth shall make you free.' },
      { book: 'Proverbs', chapter: 10, verse: 9, summary: 'Whoever walks in integrity walks securely.' },
      { book: 'Micah', chapter: 6, verse: 8, summary: 'Act justly, love mercy, and walk humbly with God.' },
      { book: 'John', chapter: 14, verse: 6, summary: 'I am the way, the truth, and the life.' },
      { book: 'Psalms', chapter: 15, verse: 1, endVerse: 2, summary: 'He who walks blamelessly and speaks truth from the heart.' },
    ],
  },
  {
    id: 'leadership-service',
    title: 'Leadership, Influence & Serving Others',
    keywords: ['leader', 'leadership', 'pastor', 'minister', 'serve', 'service', 'ministry', 'authority', 'shepherd', 'influence'],
    searchTerm: 'serve',
    passages: [
      { book: 'Mark', chapter: 10, verse: 43, endVerse: 45, summary: 'Whoever wants to be great among you must be your servant.' },
      { book: '1 Peter', chapter: 5, verse: 2, endVerse: 3, summary: 'Shepherd God’s flock willingly as examples, not lording it over them.' },
      { book: 'Galatians', chapter: 5, verse: 13, summary: 'Serve one another humbly in love.' },
      { book: 'Proverbs', chapter: 29, verse: 2, summary: 'When the righteous thrive, the people rejoice.' },
      { book: 'John', chapter: 13, verse: 14, endVerse: 15, summary: 'Jesus washes His disciples’ feet as an example of leadership.' },
    ],
  },
  {
    id: 'worship-praise',
    title: 'Praise, Worship & Music',
    keywords: ['worship', 'praise', 'sing', 'song', 'music', 'hallelujah', 'glorify', 'adore', 'magnify', 'exalt'],
    searchTerm: 'praise',
    passages: [
      { book: 'John', chapter: 4, verse: 23, endVerse: 24, summary: 'True worshipers worship the Father in spirit and in truth.' },
      { book: 'Psalms', chapter: 100, verse: 1, endVerse: 4, summary: 'Enter His gates with thanksgiving and His courts with praise.' },
      { book: 'Psalms', chapter: 150, verse: 6, summary: 'Let everything that has breath praise the Lord.' },
      { book: 'Psalms', chapter: 34, verse: 1, summary: 'I will bless the Lord at all times; His praise continually on my lips.' },
      { book: 'Hebrews', chapter: 13, verse: 15, summary: 'Continually offer a sacrifice of praise to God.' },
    ],
  },
  {
    id: 'heaven-eternity',
    title: 'Heaven, Second Coming & Eternity',
    keywords: ['heaven', 'eternity', 'eternal', 'second coming', 'rapture', 'return', 'end times', 'afterlife', 'forever', 'resurrection'],
    searchTerm: 'eternal',
    passages: [
      { book: 'John', chapter: 14, verse: 1, endVerse: 3, summary: 'I am going to prepare a place for you and will come back.' },
      { book: '1 Thessalonians', chapter: 4, verse: 16, endVerse: 17, summary: 'The Lord Himself will descend from heaven with a shout.' },
      { book: 'Revelation', chapter: 21, verse: 1, endVerse: 4, summary: 'A new heaven and a new earth where death and tears are no more.' },
      { book: '1 Corinthians', chapter: 15, verse: 55, endVerse: 57, summary: 'Death is swallowed up in victory through Jesus Christ.' },
      { book: 'Philippians', chapter: 3, verse: 20, summary: 'Our citizenship is in heaven.' },
    ],
  },
];

function hasWholePhrase(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
}

/**
 * Matches a user's natural-language query or alternate phrasing against our
 * curated topical Scripture guide and ranks the best matches with whole-word precision.
 */
export function matchBibleTopics(rawQuery: string): BibleTopicEntry[] {
  const q = rawQuery
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "'");
  if (q.length < 2) return [];
  const words = q
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const scored: Array<{ topic: BibleTopicEntry; score: number }> = [];
  for (const topic of BIBLE_TOPICS) {
    let score = 0;
    const titleLower = topic.title.toLowerCase();
    if (hasWholePhrase(titleLower, q)) score += 10;

    for (const kw of topic.keywords) {
      if (q === kw) {
        score += 14;
      } else if (kw.includes(' ')) {
        if (hasWholePhrase(q, kw)) score += 9;
      } else if (hasWholePhrase(q, kw)) {
        score += 8;
      } else if (
        words.some(
          (w) =>
            w.length >= 4 &&
            Math.abs(w.length - kw.length) <= 4 &&
            (kw.startsWith(w) || w.startsWith(kw))
        )
      ) {
        score += 4;
      }
    }

    for (const w of words) {
      if (w.length >= 3 && hasWholePhrase(titleLower, w)) score += 3;
    }

    if (score >= 4) {
      scored.push({ topic, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((item) => item.topic);
}
