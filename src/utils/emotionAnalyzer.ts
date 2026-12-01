export type SpeakyMood =
  | "calm"
  | "excited"
  | "thinking"
  | "happy"
  | "confused"
  | "supportive"
  | "surprised"
  | "concerned"
  | "curious"
  | "neutral"
  | "angry"
  | "scolded"
  | "baby_pout"
  | "laughing"
  | "disappointed"
  | "playful";

export interface EmotionMatch {
  mood: SpeakyMood;
  label: string;
  isStrong: boolean;
}

const VALID_MOODS: ReadonlySet<string> = new Set([
  "calm",
  "excited",
  "thinking",
  "happy",
  "confused",
  "supportive",
  "surprised",
  "concerned",
  "curious",
  "scolded",
  "baby_pout",
  "angry",
  "laughing",
  "disappointed",
  "playful",
]);

/**
 * Classifies emotional context across Bangla, Banglish, and English turns so Speaky's
 * facial expressions, ambient aura, and voice tone filter adapt naturally to the situation.
 * Returns null for brief/neutral utterances so active emotional momentum stays natural.
 */
export function analyzeEmotionalContext(text: string, isUser: boolean): EmotionMatch | null {
  const raw = (text || "").trim();
  if (!raw) return null;

  // 1. Respect explicit [MOOD: ...] tags if present
  const moodTagMatch = raw.match(/(?:\[MOOD:\s*([a-zA-Z_]+)\]|MOOD:\s*([a-zA-Z_]+))/i);
  if (moodTagMatch) {
    const rawTag = (moodTagMatch[1] || moodTagMatch[2]).toLowerCase();
    if (VALID_MOODS.has(rawTag)) {
      return {
        mood: rawTag as SpeakyMood,
        label: `Expressive Shift: ${rawTag.toUpperCase()}`,
        isStrong: true,
      };
    }
  }

  const lower = raw.toLowerCase();

  // Ignore brief neutral listening backchannels / greetings so ongoing emotional warmth isn't abruptly reset
  if (
    lower.length < 4 ||
    /^(হুম+|হুঁ+|হ্যাঁ+|আচ্ছা|ওকে|ঠিক আছে|বলো|শুনছি|hm+|hmm+|ok|okay|yes|yeah)[.…?!\s]*$/i.test(lower)
  ) {
    return null;
  }

  // 2. Direct scolding toward Speaky (only when Boss directly scolds/silences Speaky)
  const isDirectScold =
    /\b(shut up|shutup|stupid|idiot|fool|nonsense|useless|be quiet|don't talk|stop talking)\b/i.test(lower) ||
    /(চুপ\s*কর|কথা\s*বলো\s*না|বোকা|গাধা|বকিস\s*না|থামো\s*তুমি|toke\s*bolchi|chup\s*thak|bokis\s*na|kotha\s*bolo\s*na)/i.test(lower);
  if (isUser && isDirectScold) {
    return { mood: "scolded", label: "Calm Apologetic Listening", isStrong: true };
  }

  // 3. Sad, stressed, lonely, frustrated, hurt -> Gentle supportive empathy (never toxic positivity)
  if (
    /\b(sad|lonely|alone|stressed|frustrated|tired|exhausted|hurt|pain|depressed|anxious|overwhelmed|heartbroken|unhappy|low|down|cry|crying)\b/i.test(lower) ||
    /(মন\s*খারাপ|মনটা\s*ভালো\s*না|ভালো\s*লাগছে\s*না|একা\s*লাগছে|একাকী|কষ্ট|হতাশ|বিরক্ত|চাপ|টেনশন|প্যারা|ক্লান্ত|দুঃখ|কান্না|বাজে\s*দিন|একদম\s*ভালো\s*না|mon\s*kharap|valoi\s*lagche\s*na|valo\s*lagche\s*na|eka\s*lagche|kosto|tension|para\s*lagche)/i.test(lower)
  ) {
    return { mood: "supportive", label: "Gentle Supportive Empathy", isStrong: true };
  }

  // 4. Risky, harmful, or warning context -> Caring concern
  if (
    /\b(risky|harmful|dangerous|danger|careful|warning|unsafe|bad idea|regret it|hurt yourself)\b/i.test(lower) ||
    /(সাবধান|বিপদ|ক্ষতি|রিস্ক|ঝুঁকি|ভুল\s*সিদ্ধান্ত|করো\s*না|হুমকি|খুব\s*ঝুঁকিপূর্ণ|bipod|khoti|sabdhan|risk\s*nibo)/i.test(lower)
  ) {
    return { mood: "concerned", label: "Thoughtful Concern", isStrong: true };
  }

  // 5. Disappointment / Letdown
  if (
    /\b(disappoint|disappointed|disappointing|unfortunate|missed|failed|letdown|bummer|too bad)\b/i.test(lower) ||
    /(ইশ|ধুর|আফসোস|ব্যর্থ|হলো\s*না|খারাপ\s*লাগলো|আশা\s*ভঙ্গ|হতাশাজনক|মিস\s*হয়ে\s*গেল|holo\s*na|afsos|miss\s*korlam)/i.test(lower)
  ) {
    return { mood: "disappointed", label: "Quiet Disappointment", isStrong: true };
  }

  // 6. Humor, laughter, jokes
  if (
    /\b(haha|hehe|lol|lmao|rofl|funny|joke|hilarious|chuckle)\b/i.test(lower) ||
    /(হাসি|হা\s*হা|হি\s*হি|মজা\s*পাইছি|ঠাট্টা|জোক|হাসালে|haha|hehe|moja\s*pailam)/i.test(lower)
  ) {
    return { mood: "laughing", label: "Lighthearted Humor", isStrong: true };
  }

  // 7. Playful teasing / witty banter
  if (
    /\b(tease|teasing|sarcasm|sarcastic|witty|playful|smirk|wink|cheeky)\b/i.test(lower) ||
    /(দুষ্টু|চালাক|মশকরা|খোঁচা|খুব\s*সাহস|বাঃ\s*দারুণ|😉|😏|😜|dustu|chalak)/i.test(lower)
  ) {
    return { mood: "playful", label: "Playful Wit", isStrong: true };
  }

  // 8. High Excitement / Good news / Celebration
  if (
    /\b(awesome|excit|fantastic|amazing|unbelievable|superb|incredible|congrats|congratulations|won|promoted|nailed it|yay|woohoo)\b/i.test(lower) ||
    /(দারুণ|ফাটাফাটি|জোস|অসাধারণ|সুপার|হুররে|অভিনন্দন|জিতেছি|সাকসেস|দারুন|কামাল|fatafati|josss|darun|osadharon)/i.test(lower)
  ) {
    return { mood: "excited", label: "Genuine Enthusiasm", isStrong: true };
  }

  // 9. Surprise
  if (
    /\b(really\?!|wait, what|surprise|surprised|unexpected|shock|shocked|oh my god|omg|no way|wow|what\?!)\b/i.test(lower) ||
    /(সত্যি\?!|সত্যি\s*নাকি|অবাক|হায়রে|বাপরে|ওমা|আরেহ|কী\s*বলো|বিশ্বাস\s*হয়\s*না|sotti\?!|obak|areh)/i.test(lower)
  ) {
    return { mood: "surprised", label: "Surprised Reaction", isStrong: true };
  }

  // 10. Warm Happiness / Appreciation / Singing
  if (
    /\b(happy|joy|smile|delighted|cheerful|wonderful|glad|love it|sing|melody|song|music)\b/i.test(lower) ||
    /(খুশি|ভালো\s*লাগছে|ভালো\s*আছি|দারুণ\s*লাগল|ধন্যবাদ|গান|কবিতা|গুনগুন|♪|♫|khushi|valo\s*lagche|dhonnobad|gaan)/i.test(lower)
  ) {
    return { mood: "happy", label: "Warm Cheerfulness", isStrong: false };
  }

  // 11. Storytelling / Curiosity (only genuine curiosity or story engagement, not utility questions)
  if (
    /\b(golpo|story|fairytale|curious|wonder|interesting|tell me more|fascinating|intrigued)\b/i.test(lower) ||
    /(গল্প|কৌতূহল|তাই\s*নাকি|আচ্ছা\s*কীভাবে|দারুণ\s*আইডিয়া|জানতে\s*ইচ্ছে|ইন্টারসেটিং|golpo|koutuhol|tai\s*naki|darun\s*idea)/i.test(lower)
  ) {
    return { mood: "curious", label: "Engaged Curiosity", isStrong: false };
  }

  // 12. Focused WORK mode context -> sharp analytical focus
  if (
    /\b(code|bug|debug|deploy|project|deadline|architecture|database|server|task|meeting|report|schedule|productivity)\b/i.test(lower) ||
    /(প্রজেক্ট|কোড|বাগ|সার্ভার|ডেডলাইন|মিটিং|রিপোর্ট|টাস্ক|সিডিউল|শিডিউল)/i.test(lower)
  ) {
    return { mood: "thinking", label: "Work Mode: Focused & Efficient", isStrong: false };
  }

  // 13. SERIOUS context -> calm, mature, grounded composure
  if (
    /\b(serious|urgent|critical|emergency|important|confidential|private|secret)\b/i.test(lower) ||
    /(জরুরি|গুরুত্বপূর্ণ|সিরিয়াস|গোপন|কনফিডেনশিয়াল)/i.test(lower)
  ) {
    return { mood: "calm", label: "Serious Mode: Calm & Direct", isStrong: true };
  }

  return null;
}
