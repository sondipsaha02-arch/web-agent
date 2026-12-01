/**
 * Speaky — Intelligent Mood-Based Music Engine
 *
 * Strictly separates:
 * 1. Contextual Mood & Activity Estimation (from utterance, recent conversation history, tone cues, and user preferences)
 * 2. Personal Music Intelligence & Persistent Preference Profile
 * 3. Personalized Song Selection (never blindly defaulting to generic trending charts)
 * 4. Playable Music Retrieval & Embeddability Verification
 * 5. Continuous Learning from like / dislike / skip / complete / error events
 */

export type MusicMoodState =
  | "happy"
  | "sad"
  | "stressed"
  | "relaxed"
  | "tired"
  | "bored"
  | "motivated"
  | "excited"
  | "focused"
  | "lonely"
  | "overwhelmed";

export type MusicActivityContext =
  | "studying"
  | "working"
  | "travelling"
  | "relaxing"
  | "exercising"
  | "general";

export interface FavoriteMusicTrack {
  title: string;
  artist?: string;
  videoId?: string;
  mood?: string;
  count: number;
  lastPlayedAt?: string;
}

export interface DislikedMusicTrack {
  title: string;
  videoId?: string;
  reason?: string;
  dislikedAt: string;
}

export interface MusicPreferenceProfile {
  favoriteGenres: string[];
  favoriteArtists: string[];
  preferredLanguages: string[];
  favoriteSongs: FavoriteMusicTrack[];
  dislikedSongs: DislikedMusicTrack[];
  moodMap: Record<string, string[]>;
  activityMap: Record<string, string[]>;
  recentPlayedIds: string[];
  recentPlayedTitles: string[];
  lastUpdatedAt?: string;
}

export interface MusicContextEstimate {
  mood: MusicMoodState;
  activity: MusicActivityContext;
  goal: "calming" | "motivation" | "entertainment" | "concentration";
  confidence: "estimate";
  rationale: string;
}

export interface PlayableCandidate {
  videoId: string;
  watchUrl: string;
  title: string;
  artist?: string;
  thumbnailUrl: string;
  durationSec?: number;
  durationText?: string;
}

export interface MusicResolutionResult {
  success: boolean;
  videoId: string;
  watchUrl: string;
  title: string;
  artist?: string;
  thumbnailUrl: string;
  durationSec?: number;
  durationText?: string;
  isDirectPlayback: boolean;
  verifiedPlayable: boolean;
  selectionSource: "explicit_request" | "favorite_history" | "mood_personalized" | "activity_personalized" | "trending_explicit" | "unavailable";
  contextEstimate?: MusicContextEstimate;
  rank?: number;
  totalTrending?: number;
  fallbackCandidates?: PlayableCandidate[];
  error?: string;
}

export const DEFAULT_MUSIC_PROFILE: MusicPreferenceProfile = {
  favoriteGenres: ["Acoustic", "Lo-fi", "Bangla Indie", "Soft Pop"],
  favoriteArtists: ["Arijit Singh", "Arnob", "Coke Studio Bangla", "Anupam Roy"],
  preferredLanguages: ["Bangla", "Hindi", "English"],
  favoriteSongs: [],
  dislikedSongs: [],
  moodMap: {
    happy: ["Feel good Bangla indie upbeat hits", "Kesariya Arijit Singh"],
    sad: ["Kotha Koiyo Na Arnob Coke Studio Bangla", "Agar Tum Saath Ho Arijit Singh"],
    stressed: ["Soft Bangla acoustic calming guitar instrumental", "Pasoori acoustic chill"],
    relaxed: ["Bangla lofi acoustic chill mix", "Anupam Roy acoustic hits"],
    tired: ["Soothing night lofi soft piano acoustic chill", "Coke Studio Bangla calm acoustic"],
    bored: ["Tauba Tauba upbeat groovy", "Coke Studio Bangla energetic fusion"],
    motivated: ["Zinda Bhaag Milkha Bhaag", "Believer Imagine Dragons workout"],
    excited: ["Chaleya Jawan upbeat", "Apna Bana Le upbeat acoustic"],
    focused: ["Lo-fi beats calm study concentration instrumental", "Ambient piano focus music"],
    lonely: ["Bhalobashi Bolei Meghdol", "Channa Mereya acoustic"],
    overwhelmed: ["Calm rain ambient piano soothing relaxation", "Soft acoustic peace instrumental"]
  },
  activityMap: {
    studying: ["Lo-fi chill study beats instrumental concentration", "Calm ambient study focus music"],
    working: ["Deep focus instrumental electronic minimal", "Calm acoustic productivity flow"],
    travelling: ["Road trip indie acoustic songs", "Arijit Singh chill travel playlist"],
    relaxing: ["Bangla acoustic evening chill", "Soft rain lofi relax mix"],
    exercising: ["High energy workout motivation music", "Upbeat fast tempo workout hits"],
    general: []
  },
  recentPlayedIds: [],
  recentPlayedTitles: []
};

export function normalizeMusicProfile(raw?: Partial<MusicPreferenceProfile> | null): MusicPreferenceProfile {
  const base = JSON.parse(JSON.stringify(DEFAULT_MUSIC_PROFILE)) as MusicPreferenceProfile;
  if (!raw || typeof raw !== "object") return base;

  return {
    favoriteGenres: Array.isArray(raw.favoriteGenres) && raw.favoriteGenres.length > 0 ? raw.favoriteGenres : base.favoriteGenres,
    favoriteArtists: Array.isArray(raw.favoriteArtists) && raw.favoriteArtists.length > 0 ? raw.favoriteArtists : base.favoriteArtists,
    preferredLanguages: Array.isArray(raw.preferredLanguages) && raw.preferredLanguages.length > 0 ? raw.preferredLanguages : base.preferredLanguages,
    favoriteSongs: Array.isArray(raw.favoriteSongs) ? raw.favoriteSongs : [],
    dislikedSongs: Array.isArray(raw.dislikedSongs) ? raw.dislikedSongs : [],
    moodMap: { ...base.moodMap, ...(raw.moodMap || {}) },
    activityMap: { ...base.activityMap, ...(raw.activityMap || {}) },
    recentPlayedIds: Array.isArray(raw.recentPlayedIds) ? raw.recentPlayedIds.slice(-25) : [],
    recentPlayedTitles: Array.isArray(raw.recentPlayedTitles) ? raw.recentPlayedTitles.slice(-25) : [],
    lastUpdatedAt: raw.lastUpdatedAt
  };
}

export function cleanMusicQueryWrappers(rawQuery: string): string {
  let q = (rawQuery || "").trim();
  q = q.replace(/(ইউটিউবে|ইউটিউব|গানটা|গানটি|গান|ভিডিওটা|ভিডিও|চালাও|বাজাও|চালু\s*করো|চালু|শুনবো|শোনাও|শুনতে\s*চাই|প্লে\s*করো|প্লে|করো|করুন|দাও|একটি|একটা|কিছু\s*একটা|আমার\s*জন্য)/gi, " ");
  q = q.replace(/\b(youtube|play|something|song|songs|music|track|video|listen|stream|start|koro|korun|dao|chalao|bajao|shonao|shunao|gan|gaan|ekta|akta|please|pls|ta|ti|suitable|recommend|suggest)\b/gi, " ");
  return q.replace(/\s+/g, " ").trim();
}

export function isExplicitTrendingRequest(rawQuery: string): boolean {
  const lower = (rawQuery || "").toLowerCase();
  return /\b(trending|chart|viral|top\s*[1-5]|#?[1-5]\s*trending|1st|2nd|3rd|4th|5th)\b/i.test(lower) ||
    /(ট্রেন্ডিং|ভাইরাল|১ নম্বর|২ নম্বর|৩ নম্বর|৪ নম্বর|৫ নম্বর)/.test(rawQuery || "");
}

export function isGenericOrContextOnlyMusicRequest(rawQuery: string): boolean {
  const cleaned = cleanMusicQueryWrappers(rawQuery).toLowerCase();
  if (!cleaned || cleaned.length < 2) return true;

  // Strip mood/activity/pronoun words to check if a real named title or artist remains
  const stripped = cleaned
    .replace(/(মন\s*খারাপ|ভালো\s*লাগছে\s*না|ক্লান্ত|টার্গেট|পড়াশোনা|পড়ছি|কাজ\s*করছি|বিরক্ত|একলা|একা|চাপ|টেনশন|খুশি|শান্ত|ঘুম|ভালো|মুড|অনুযায়ী|যেকোনো|অন্য|পরের|আরেকটা|ভ্রমণ|জিম|ব্যায়াম)/gi, " ")
    .replace(/\b(i|am|i'm|im|feeling|feel|very|so|really|bit|little|a|my|me|for|to|while|mood|vibes|sad|tired|exhausted|sleepy|stressed|tense|anxious|overwhelmed|lonely|alone|bored|happy|excited|motivated|relaxed|chill|calm|focused|focus|studying|study|working|work|travelling|traveling|travel|exercising|workout|gym|relaxing|relax|random|another|next|other|amar|mon|kharap|klanto|porashona|porchi|kaj|korchi|ekta|kisu|kichu|onno|porer|arekta|bhalo|valo)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  return stripped.length < 2;
}

/**
 * MODULE 1 — STEP 1: SEPARATE CONTEXTUAL MOOD & ACTIVITY ESTIMATION ENGINE
 * Estimates mood/activity/goal from current request, recent dialogue, and user's personal memories/profile.
 * Always treats mood as an estimate ("confidence": "estimate"), never as an absolute fact.
 */
export function estimateMusicContext(
  utterance: string,
  chatHistory: Array<{ isUser?: boolean; text?: string }> = [],
  profile?: MusicPreferenceProfile,
  explicitMoodHint?: string,
  explicitActivityHint?: string
): MusicContextEstimate {
  const recentUserText = (chatHistory || [])
    .filter((m) => m && m.isUser && m.text)
    .slice(-6)
    .map((m) => m.text!.trim())
    .join(" ");

  const currentLower = (utterance || "").toLowerCase();
  const recentLower = recentUserText.toLowerCase();
  const combined = `${currentLower} ${recentLower}`.trim();

  // Activity detection (prefer current utterance first, then recent context)
  let activity: MusicActivityContext = "general";
  if (explicitActivityHint && ["studying", "working", "travelling", "relaxing", "exercising"].includes(explicitActivityHint)) {
    activity = explicitActivityHint as MusicActivityContext;
  } else if (/\b(studying|study|exam|homework|reading|revision|lecture)\b|পড়াশোনা|পড়ছি|পরীক্ষা|porashona|porchi/i.test(combined)) {
    activity = "studying";
  } else if (/\b(working|work|coding|programming|office|project|debugging|focus)\b|কাজ\s*করছি|কোডিং|প্রজেক্ট|kaj\s*korchi/i.test(combined)) {
    activity = "working";
  } else if (/\b(travelling|traveling|travel|drive|driving|bus|train|flight|road\s*trip)\b|ভ্রমণ|ঘুরতে|গাড়ি|ট্রেন|বাস/i.test(combined)) {
    activity = "travelling";
  } else if (/\b(exercising|exercise|workout|gym|running|jogging)\b|জিম|ব্যায়াম|দৌড়/i.test(combined)) {
    activity = "exercising";
  } else if (/\b(relaxing|relax|sleep|night|bedtime|wind\s*down|rest)\b|বিশ্রাম|ঘুম|শান্ত|রাত/i.test(combined)) {
    activity = "relaxing";
  }

  // Mood estimation across all 11 supported states
  let mood: MusicMoodState = "relaxed";
  let goal: MusicContextEstimate["goal"] = "entertainment";
  let rationale = "Estimated a balanced conversational vibe based on recent tone.";

  const validMoods = new Set<string>([
    "happy", "sad", "stressed", "relaxed", "tired", "bored",
    "motivated", "excited", "focused", "lonely", "overwhelmed"
  ]);

  if (explicitMoodHint && validMoods.has(explicitMoodHint.toLowerCase())) {
    mood = explicitMoodHint.toLowerCase() as MusicMoodState;
    rationale = `Estimated "${mood}" from immediate conversational cue.`;
  } else if (/\b(overwhelmed|too\s*much|burnout|burnt\s*out|can't\s*handle|breaking\s*down)\b|অসহ্য|মাথা\s*কাজ\s*করছে\s*না|সামলাতে\s*পারছি\s*না/i.test(combined)) {
    mood = "overwhelmed";
    goal = "calming";
    rationale = "Recent messages suggest emotional overload; gentle soothing audio may help.";
  } else if (/\b(stressed|stress|anxious|tension|pressure|worried|panic)\b|চাপ|টেনশন|প্যারা|দুশ্চিন্তা|para\s*lagche/i.test(combined)) {
    mood = "stressed";
    goal = "calming";
    rationale = "Detected signs of stress or tension; calming music fits better than intense tracks.";
  } else if (/\b(tired|exhausted|sleepy|drained|fatigued|weary)\b|ক্লান্ত|ঘুম\s*পাচ্ছে|টার্গেট|klanto/i.test(combined)) {
    mood = "tired";
    goal = "calming";
    rationale = "User mentioned tiredness; soft, refreshing acoustic music selected.";
  } else if (/\b(lonely|alone|miss\s*someone|isolated|nobody)\b|একা\s*লাগছে|একাকী|কেউ\s*নেই|eka\s*lagche/i.test(combined)) {
    mood = "lonely";
    goal = "calming";
    rationale = "User may feel lonely; warm, comforting melodic music selected.";
  } else if (/\b(sad|unhappy|heartbroken|depressed|crying|down|low|upset)\b|মন\s*খারাপ|কষ্ট|দুঃখ|ভালো\s*লাগছে\s*না|কান্না|mon\s*kharap|kosto/i.test(combined)) {
    mood = "sad";
    goal = "calming";
    rationale = "Estimated low/sad mood; gentle comforting songs chosen.";
  } else if (/\b(bored|boring|nothing\s*to\s*do|dull)\b|বোরিং|বিরক্ত|কিছু\s*ভালো\s*লাগছে\s*না|bor\s*lagche/i.test(combined)) {
    mood = "bored";
    goal = "entertainment";
    rationale = "User seems bored; engaging upbeat track chosen for a lift.";
  } else if (/\b(motivated|determined|pumped|let's\s*go|hustle|grind|workout|gym)\b|উদ্যম|লক্ষ্য|পারবো|জিততে|ব্যায়াম/i.test(combined) || activity === "exercising") {
    mood = "motivated";
    goal = "motivation";
    rationale = "Detected high drive or workout context; motivating energetic selection.";
  } else if (/\b(excited|awesome|amazing|celebrate|won|thrilled|hyped)\b|দারুণ|ফাটাফাটি|জোস|অসাধারণ|জিতেছি/i.test(combined)) {
    mood = "excited";
    goal = "entertainment";
    rationale = "Detected excitement/good news; vibrant upbeat song matched.";
  } else if (/\b(happy|joy|great|good\s*mood|smile|cheerful|lovely)\b|খুশি|আনন্দ|ভালো\s*আছি|দারুণ\s*লাগছে|khushi/i.test(combined)) {
    mood = "happy";
    goal = "entertainment";
    rationale = "Positive conversational tone; warm joyful track selected.";
  } else if (activity === "studying" || activity === "working" || /\b(focus|concentrate|deep\s*work)\b|মনোযোগ|ফোকাস/i.test(combined)) {
    mood = "focused";
    goal = "concentration";
    rationale = `Detected ${activity} / focus context; non-distracting concentration track selected.`;
  } else {
    mood = "relaxed";
    goal = activity === "travelling" ? "entertainment" : "calming";
    rationale = profile?.favoriteArtists?.length
      ? `No strong stress/sadness signal; estimated relaxed state leaning into favorite artists (${profile.favoriteArtists.slice(0, 2).join(", ")}).`
      : "No acute mood shift detected; estimated relaxed listening state.";
  }

  // Override goal when studying/working even alongside slight stress
  if ((activity === "studying" || activity === "working") && goal !== "calming") {
    goal = "concentration";
  }

  return {
    mood,
    activity,
    goal,
    confidence: "estimate",
    rationale
  };
}

function isTrackDislikedOrRecent(
  title: string,
  videoId: string | undefined,
  profile: MusicPreferenceProfile
): boolean {
  const normTitle = (title || "").toLowerCase().trim();
  if (videoId && profile.dislikedSongs.some((d) => d.videoId === videoId)) return true;
  if (normTitle && profile.dislikedSongs.some((d) => {
    const dt = (d.title || "").toLowerCase().trim();
    return dt && (normTitle.includes(dt) || dt.includes(normTitle));
  })) return true;

  if (videoId && profile.recentPlayedIds.slice(-6).includes(videoId)) return true;
  if (normTitle && profile.recentPlayedTitles.slice(-6).some((rt) => {
    const rLow = rt.toLowerCase().trim();
    return rLow && (normTitle === rLow || normTitle.includes(rLow));
  })) return true;

  return false;
}

/**
 * MODULE 1 — STEP 2: PERSONALIZED SONG SELECTION ENGINE
 * Selects the best search queries using mood estimate, activity, favoriteSongs, favoriteArtists,
 * favoriteGenres, preferredLanguages, and previously avoided/disliked/recent tracks.
 * Never returns generic "trending" for casual "Play something" prompts!
 */
export function selectPersonalizedSongPlan(
  rawQuery: string,
  context: MusicContextEstimate,
  profile: MusicPreferenceProfile,
  explicitNext: boolean = false
): {
  mode: "explicit_named" | "trending_explicit" | "personalized_mood_activity";
  candidateQueries: string[];
  selectionSource: MusicResolutionResult["selectionSource"];
} {
  const cleanedExplicit = cleanMusicQueryWrappers(rawQuery);
  const explicitTrending = isExplicitTrendingRequest(rawQuery);
  const genericOrContext = isGenericOrContextOnlyMusicRequest(rawQuery);

  // 1. Explicit chart/trending request (only when Boss literally asks for trending charts)
  if (explicitTrending && genericOrContext) {
    return {
      mode: "trending_explicit",
      candidateQueries: ["trending"],
      selectionSource: "trending_explicit"
    };
  }

  // 2. Specific named song or artist request -> honor it faithfully
  if (!genericOrContext && cleanedExplicit.length >= 2) {
    return {
      mode: "explicit_named",
      candidateQueries: [cleanedExplicit, `${cleanedExplicit} official audio`],
      selectionSource: "explicit_request"
    };
  }

  // 3. Personalized contextual selection ("Play something", "I'm tired", "I'm studying", "একটা গান দাও", "next")
  const pool: Array<{ query: string; source: MusicResolutionResult["selectionSource"] }> = [];

  // 3a. Matching previously liked favoriteSongs for current mood (skipping recently played & disliked)
  const matchingFavorites = (profile.favoriteSongs || [])
    .filter((f) => !isTrackDislikedOrRecent(f.title, f.videoId, profile))
    .sort((a, b) => {
      const aMatch = a.mood === context.mood ? 2 : 0;
      const bMatch = b.mood === context.mood ? 2 : 0;
      return (bMatch - aMatch) || ((b.count || 1) - (a.count || 1));
    });

  for (const fav of matchingFavorites.slice(0, 3)) {
    pool.push({
      query: fav.artist ? `${fav.title} ${fav.artist}` : fav.title,
      source: "favorite_history"
    });
  }

  // 3b. Activity-specific map if Boss is studying / working / travelling / exercising / relaxing
  if (context.activity !== "general") {
    const actQueries = profile.activityMap?.[context.activity] || [];
    for (const q of actQueries) {
      if (!isTrackDislikedOrRecent(q, undefined, profile)) {
        pool.push({ query: q, source: "activity_personalized" });
      }
    }
  }

  // 3c. Personal artist + genre + mood fusion
  const lang = profile.preferredLanguages?.[0] || "Bangla";
  const artists = (profile.favoriteArtists || []).filter(Boolean);
  const moodVibePhrase: Record<MusicMoodState, string> = {
    happy: "feel good upbeat acoustic song",
    sad: "soft emotional acoustic song",
    stressed: "calming soothing soft acoustic song",
    relaxed: "chill lofi soft acoustic",
    tired: "gentle soothing relaxing acoustic",
    bored: "catchy upbeat feel good song",
    motivated: "energetic inspiring motivation song",
    excited: "joyful energetic celebration song",
    focused: "calm instrumental lofi focus music",
    lonely: "warm comforting acoustic melody",
    overwhelmed: "peaceful soothing ambient piano acoustic"
  };

  if (context.goal === "concentration") {
    pool.push({
      query: `${lang} lofi chill study instrumental peaceful`,
      source: "activity_personalized"
    });
  } else if (artists.length > 0) {
    // Rotate favorite artists based on recent history length or next request so we don't repeat the same artist every time
    const offset = explicitNext ? Math.max(1, (profile.recentPlayedIds.length || 0) % artists.length) : (profile.recentPlayedIds.length % artists.length);
    const chosenArtist = artists[offset] || artists[0];
    pool.push({
      query: `${chosenArtist} ${moodVibePhrase[context.mood]}`,
      source: "mood_personalized"
    });
  }

  // 3d. Mood map fallback customized for user's mood
  const moodQueries = profile.moodMap?.[context.mood] || [];
  for (const mq of moodQueries) {
    if (!isTrackDislikedOrRecent(mq, undefined, profile)) {
      pool.push({ query: mq, source: "mood_personalized" });
    }
  }

  // Deduplicate while preserving priority order; rotate first pick on "next/another song"
  const unique: Array<{ query: string; source: MusicResolutionResult["selectionSource"] }> = [];
  const seenQ = new Set<string>();
  for (const item of pool) {
    const key = item.query.toLowerCase().trim();
    if (!seenQ.has(key)) {
      seenQ.add(key);
      unique.push(item);
    }
  }

  if (explicitNext && unique.length > 1) {
    const first = unique.shift()!;
    unique.push(first);
  }

  const queries = unique.map((u) => u.query);
  const primarySource = unique[0]?.source || "mood_personalized";

  return {
    mode: "personalized_mood_activity",
    candidateQueries: queries.length > 0 ? queries : [`${lang} soothing acoustic hits`],
    selectionSource: primarySource
  };
}

/**
 * Verifies a YouTube video is actually reachable & embeddable via YouTube's official oEmbed API.
 */
export async function verifyPlayableYouTubeVideo(videoId: string): Promise<{ ok: boolean; authorName?: string; title?: string }> {
  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return { ok: false };
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`;
    const res = await fetch(oembedUrl, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return { ok: false };
    const data = await res.json();
    return {
      ok: true,
      authorName: typeof data?.author_name === "string" ? data.author_name : undefined,
      title: typeof data?.title === "string" ? data.title : undefined
    };
  } catch {
    // Network timeout shouldn't falsely block a valid ID parsed from YouTube Search HTML,
    // only explicit HTTP 401/403/404 from oEmbed means unembeddable/unavailable.
    return { ok: true };
  }
}

/**
 * Updates persistent user music preferences & interaction history whenever Boss plays, skips,
 * likes, dislikes, finishes a track, or hits a playback error.
 */
export function applyMusicFeedbackToMemory(
  memory: any,
  payload: {
    action: "like" | "dislike" | "skip" | "complete" | "played" | "error";
    videoId?: string;
    title?: string;
    artist?: string;
    mood?: string;
    activity?: string;
    genre?: string;
    language?: string;
    reason?: string;
  }
): MusicPreferenceProfile {
  if (!memory.music_profile) {
    memory.music_profile = normalizeMusicProfile(null);
  } else {
    memory.music_profile = normalizeMusicProfile(memory.music_profile);
  }
  const profile: MusicPreferenceProfile = memory.music_profile;
  const nowIso = new Date().toISOString();
  const cleanTitle = String(payload.title || "").trim();
  const cleanVideoId = String(payload.videoId || "").trim() || undefined;
  const cleanArtist = String(payload.artist || "").trim() || undefined;

  if (payload.action === "played" || payload.action === "complete") {
    if (cleanVideoId) {
      profile.recentPlayedIds = [...profile.recentPlayedIds.filter((id) => id !== cleanVideoId), cleanVideoId].slice(-25);
    }
    if (cleanTitle) {
      profile.recentPlayedTitles = [...profile.recentPlayedTitles.filter((t) => t !== cleanTitle), cleanTitle].slice(-25);
    }
    if (payload.action === "complete" && cleanTitle) {
      // Completing a full song is a positive implicit signal
      const existingFav = profile.favoriteSongs.find(
        (s) => (cleanVideoId && s.videoId === cleanVideoId) || s.title.toLowerCase() === cleanTitle.toLowerCase()
      );
      if (existingFav) {
        existingFav.count = (existingFav.count || 1) + 1;
        existingFav.lastPlayedAt = nowIso;
        if (payload.mood) existingFav.mood = payload.mood;
      } else {
        profile.favoriteSongs.push({
          title: cleanTitle,
          artist: cleanArtist,
          videoId: cleanVideoId,
          mood: payload.mood,
          count: 1,
          lastPlayedAt: nowIso
        });
        profile.favoriteSongs = profile.favoriteSongs.slice(-50);
      }
    }
  } else if (payload.action === "like") {
    if (cleanTitle) {
      // Remove from dislikes if previously disliked
      profile.dislikedSongs = profile.dislikedSongs.filter(
        (d) => (!cleanVideoId || d.videoId !== cleanVideoId) && d.title.toLowerCase() !== cleanTitle.toLowerCase()
      );
      const existingFav = profile.favoriteSongs.find(
        (s) => (cleanVideoId && s.videoId === cleanVideoId) || s.title.toLowerCase() === cleanTitle.toLowerCase()
      );
      if (existingFav) {
        existingFav.count = (existingFav.count || 1) + 2;
        existingFav.lastPlayedAt = nowIso;
        if (payload.mood) existingFav.mood = payload.mood;
      } else {
        profile.favoriteSongs.unshift({
          title: cleanTitle,
          artist: cleanArtist,
          videoId: cleanVideoId,
          mood: payload.mood,
          count: 2,
          lastPlayedAt: nowIso
        });
        profile.favoriteSongs = profile.favoriteSongs.slice(0, 50);
      }
      if (payload.mood) {
        const currentList = profile.moodMap[payload.mood] || [];
        const queryEntry = cleanArtist ? `${cleanTitle} ${cleanArtist}` : cleanTitle;
        if (!currentList.some((x) => x.toLowerCase() === queryEntry.toLowerCase())) {
          profile.moodMap[payload.mood] = [queryEntry, ...currentList].slice(0, 10);
        }
      }
      if (payload.activity && payload.activity !== "general") {
        const actList = profile.activityMap[payload.activity] || [];
        const queryEntry = cleanArtist ? `${cleanTitle} ${cleanArtist}` : cleanTitle;
        if (!actList.some((x) => x.toLowerCase() === queryEntry.toLowerCase())) {
          profile.activityMap[payload.activity] = [queryEntry, ...actList].slice(0, 10);
        }
      }
    }
    if (cleanArtist && !profile.favoriteArtists.some((a) => a.toLowerCase() === cleanArtist.toLowerCase())) {
      profile.favoriteArtists = [cleanArtist, ...profile.favoriteArtists].slice(0, 20);
    }
    if (payload.genre && !profile.favoriteGenres.some((g) => g.toLowerCase() === payload.genre!.toLowerCase())) {
      profile.favoriteGenres = [payload.genre, ...profile.favoriteGenres].slice(0, 15);
    }
    if (payload.language && !profile.preferredLanguages.some((l) => l.toLowerCase() === payload.language!.toLowerCase())) {
      profile.preferredLanguages = [payload.language, ...profile.preferredLanguages].slice(0, 10);
    }
  } else if (payload.action === "dislike" || payload.action === "error") {
    if (cleanTitle || cleanVideoId) {
      const alreadyDisliked = profile.dislikedSongs.some(
        (d) => (cleanVideoId && d.videoId === cleanVideoId) || (cleanTitle && d.title.toLowerCase() === cleanTitle.toLowerCase())
      );
      if (!alreadyDisliked) {
        profile.dislikedSongs.unshift({
          title: cleanTitle || cleanVideoId || "Unknown track",
          videoId: cleanVideoId,
          reason: payload.reason || (payload.action === "error" ? "playback_unavailable" : "user_disliked"),
          dislikedAt: nowIso
        });
        profile.dislikedSongs = profile.dislikedSongs.slice(0, 80);
      }
      // Also remove from favoriteSongs if user explicitly disliked it
      if (payload.action === "dislike") {
        profile.favoriteSongs = profile.favoriteSongs.filter(
          (f) => (!cleanVideoId || f.videoId !== cleanVideoId) && (!cleanTitle || f.title.toLowerCase() !== cleanTitle.toLowerCase())
        );
      }
    }
  } else if (payload.action === "skip") {
    if (cleanVideoId) {
      profile.recentPlayedIds = [...profile.recentPlayedIds.filter((id) => id !== cleanVideoId), cleanVideoId].slice(-25);
    }
    if (cleanTitle) {
      profile.recentPlayedTitles = [...profile.recentPlayedTitles.filter((t) => t !== cleanTitle), cleanTitle].slice(-25);
    }
  }

  profile.lastUpdatedAt = nowIso;
  memory.music_profile = profile;
  return profile;
}
