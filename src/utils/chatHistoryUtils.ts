import { Transcription } from "../types";

export interface NormalizedSessionPreview {
  title: string;
  firstUserQuery: string;
  lastAiReply: string;
  userCount: number;
  aiCount: number;
  formattedDate: string;
}

const SYSTEM_NOISE_PATTERNS = [
  /live session auto-renewed seamlessly/i,
  /proactive session auto-renewed/i,
  /connection blip detected/i,
  /listening cleanly in real-time/i,
  /^no speech$/i,
  /^no speech detected$/i,
  /^<noise>$/i,
];

/**
 * Strips internal metadata markers (such as [MOOD: ...]) and normalizes whitespace.
 */
export function cleanTranscriptText(raw: string): string {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .replace(/\[MOOD:\s*[a-zA-Z_]+\]/gi, "")
    .replace(/MOOD:\s*[a-zA-Z_]+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Checks whether a transcript entry is internal connection noise rather than real conversation.
 */
export function isSystemNoiseMessage(msg: Partial<Transcription>): boolean {
  const cleaned = cleanTranscriptText(msg?.text || "");
  if (!cleaned) return true;
  if (!msg.isUser && SYSTEM_NOISE_PATTERNS.some((p) => p.test(cleaned))) {
    return true;
  }
  return false;
}

/**
 * Cleans, deduplicates, and organizes raw chat messages into clear conversational turns.
 */
export function normalizeChatMessages(rawMessages: Transcription[] = []): Transcription[] {
  if (!Array.isArray(rawMessages)) return [];
  const result: Transcription[] = [];

  for (const item of rawMessages) {
    if (!item || isSystemNoiseMessage(item)) continue;
    const text = cleanTranscriptText(item.text);
    if (!text) continue;

    const normalized: Transcription = {
      ...item,
      text,
      timestamp: item.timestamp ? new Date(item.timestamp) : new Date(),
    };

    const prev = result[result.length - 1];
    if (prev && prev.isUser === normalized.isUser) {
      // Deduplicate identical consecutive lines or cumulative prefix repeats
      if (prev.text === normalized.text) continue;
      if (normalized.text.startsWith(prev.text)) {
        result[result.length - 1] = normalized;
        continue;
      }
      if (prev.text.startsWith(normalized.text)) {
        continue;
      }

      // Merge short consecutive streaming fragments from the same speaker within 20s (excluding special research cards)
      const prevTime = prev.timestamp ? new Date(prev.timestamp).getTime() : 0;
      const curTime = normalized.timestamp ? new Date(normalized.timestamp).getTime() : 0;
      const withinWindow = prevTime > 0 && curTime > 0 ? Math.abs(curTime - prevTime) <= 20000 : false;
      if (withinWindow && !prev.isResearch && !normalized.isResearch) {
        result[result.length - 1] = {
          ...prev,
          text: `${prev.text} ${normalized.text}`.trim(),
          timestamp: normalized.timestamp,
        };
        continue;
      }
    }

    result.push(normalized);
  }

  return result;
}

/**
 * Extracts a clean human-readable title and first-query / last-reply preview for a session.
 */
export function getSessionPreview(session: {
  title?: string;
  timestamp: string;
  messages?: Transcription[];
}): NormalizedSessionPreview {
  const cleanMessages = normalizeChatMessages(session?.messages || []);
  const userMsgs = cleanMessages.filter((m) => m.isUser);
  const aiMsgs = cleanMessages.filter((m) => !m.isUser);

  const firstUserQuery = userMsgs[0]?.text || "";
  const lastAiReply = aiMsgs[aiMsgs.length - 1]?.text || cleanMessages[cleanMessages.length - 1]?.text || "";

  const fallbackTitle = cleanMessages[0]?.text || session?.title || "নতুন কথোপকথন";
  const rawTitle = firstUserQuery || cleanTranscriptText(fallbackTitle) || "কথোপকথন";
  const title = rawTitle.length > 52 ? `${rawTitle.slice(0, 52)}...` : rawTitle;

  const dateObj = session?.timestamp ? new Date(session.timestamp) : new Date();
  const isValidDate = !isNaN(dateObj.getTime());
  let formattedDate = "";
  if (isValidDate) {
    const now = new Date();
    const isToday = dateObj.toDateString() === now.toDateString();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday = dateObj.toDateString() === yesterday.toDateString();
    const timeStr = dateObj.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    if (isToday) {
      formattedDate = `আজ · ${timeStr}`;
    } else if (isYesterday) {
      formattedDate = `গতকাল · ${timeStr}`;
    } else {
      const dateStr = dateObj.toLocaleDateString([], { month: "short", day: "numeric" });
      formattedDate = `${dateStr} · ${timeStr}`;
    }
  }

  return {
    title,
    firstUserQuery,
    lastAiReply,
    userCount: userMsgs.length,
    aiCount: aiMsgs.length,
    formattedDate,
  };
}
