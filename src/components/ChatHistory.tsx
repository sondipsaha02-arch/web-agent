import React, { useState, useEffect, useMemo } from "react";
import { motion } from "motion/react";
import {
  MessageSquare,
  Trash2,
  X,
  ArrowLeft,
  Search,
  Copy,
  Check,
  User,
  Shield
} from "lucide-react";
import { Transcription } from "../types";
import {
  normalizeChatMessages,
  getSessionPreview
} from "../utils/chatHistoryUtils";

interface ChatSession {
  id: string;
  timestamp: string;
  title: string;
  messages: Transcription[];
}

interface ChatHistoryProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ChatHistory({ isOpen, onClose }: ChatHistoryProps) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [confirmClearAll, setConfirmClearAll] = useState<boolean>(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // Load, clean, and filter chat sessions from localStorage
  useEffect(() => {
    if (!isOpen) {
      setConfirmClearAll(false);
      return;
    }
    const saved = localStorage.getItem("tune_chat_history_archive");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const cleanedSessions: ChatSession[] = parsed
            .filter((s) => s && typeof s === "object")
            .map((s) => ({
              ...s,
              messages: normalizeChatMessages(s.messages || []),
            }))
            .filter((s) => s.messages.length > 0);
          setSessions(cleanedSessions);
          if (cleanedSessions.length > 0) {
            setSelectedSessionId((prev) =>
              prev && cleanedSessions.some((c) => c.id === prev) ? prev : cleanedSessions[0].id
            );
          } else {
            setSelectedSessionId(null);
          }
          return;
        }
      } catch {
        // Ignore parse errors
      }
    }
    setSessions([]);
    setSelectedSessionId(null);
  }, [isOpen]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter((sess) => {
      const preview = getSessionPreview(sess);
      if (preview.title.toLowerCase().includes(q)) return true;
      return sess.messages.some((m) => m.text.toLowerCase().includes(q));
    });
  }, [sessions, searchQuery]);

  const selectedSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) || null,
    [sessions, selectedSessionId]
  );

  const handleDeleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = sessions.filter((s) => s.id !== id);
    setSessions(updated);
    localStorage.setItem("tune_chat_history_archive", JSON.stringify(updated));
    if (selectedSessionId === id) {
      setSelectedSessionId(updated[0]?.id || null);
    }
  };

  const handleClearAll = () => {
    setSessions([]);
    localStorage.removeItem("tune_chat_history_archive");
    setSelectedSessionId(null);
    setConfirmClearAll(false);
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(id);
      setTimeout(() => setCopiedMsgId(null), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-45 flex items-center justify-center p-3 md:p-6 select-text">
      <motion.div
        initial={{ scale: 0.97, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.97, opacity: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-5xl h-[84vh] bg-[#0B0F17] border border-white/12 rounded-2xl overflow-hidden shadow-2xl flex flex-col font-sans text-slate-100"
      >
        {/* Top Bar */}
        <div className="px-5 py-3.5 bg-[#111827] border-b border-white/8 flex items-center justify-between gap-4 select-none shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <MessageSquare className="w-4.5 h-4.5 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white tracking-tight truncate">
                কথোপকথনের ইতিহাস (Chat History)
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {sessions.length > 0
                  ? `${sessions.length}টি সংরক্ষিত সেশন · আপনার প্রশ্ন ও Speaky-এর উত্তর`
                  : "সংরক্ষিত প্রশ্ন ও উত্তরের তালিকা"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {sessions.length > 0 && (
              confirmClearAll ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="px-3 py-1.5 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    সব মুছুন
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="px-2.5 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    বাতিল
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="px-3 py-1.5 border border-white/10 hover:border-rose-500/40 bg-white/5 hover:bg-rose-500/10 text-slate-300 hover:text-rose-300 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Clear All
                </button>
              )
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer border border-white/10"
              aria-label="Close Chat History"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Master-Detail Workspace */}
        <div className="flex-1 overflow-hidden flex bg-[#0B0F17]">
          {sessions.length === 0 ? (
            <div className="m-auto text-center max-w-sm px-6 py-12 flex flex-col items-center">
              <div className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-400 mb-4">
                <MessageSquare className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-white">এখনো কোনো কথোপকথন সংরক্ষিত নেই</h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Speaky-এর সাথে কথা বললে আপনার প্রতিটি প্রশ্ন এবং Speaky-এর উত্তর এখানে সুন্দরভাবে সাজানো থাকবে।
              </p>
            </div>
          ) : (
            <>
              {/* Left Sidebar: Session List */}
              <aside
                className={`${
                  selectedSession ? "hidden md:flex" : "flex"
                } w-full md:w-[330px] lg:w-[360px] flex-col border-r border-white/8 bg-[#0E131D] shrink-0`}
              >
                <div className="p-3 border-b border-white/8">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="প্রশ্ন বা উত্তর খুঁজুন..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-[#0B0F17] border border-white/10 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400/50"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-white/6">
                  {filteredSessions.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                      "{searchQuery}" অনুযায়ী কোনো সেশন পাওয়া যায়নি।
                    </div>
                  ) : (
                    filteredSessions.map((session) => {
                      const preview = getSessionPreview(session);
                      const isSelected = selectedSessionId === session.id;

                      return (
                        <div
                          key={session.id}
                          onClick={() => setSelectedSessionId(session.id)}
                          className={`p-3.5 cursor-pointer transition-colors group ${
                            isSelected
                              ? "bg-sky-500/10"
                              : "hover:bg-white/[0.03]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h4 className={`text-xs font-semibold leading-snug line-clamp-1 ${
                              isSelected ? "text-sky-300" : "text-slate-100"
                            }`}>
                              {preview.title}
                            </h4>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteSession(session.id, e)}
                              className="p-1 text-slate-500 hover:text-rose-400 rounded transition-colors opacity-60 group-hover:opacity-100 shrink-0 cursor-pointer"
                              title="সেশন মুছুন"
                              aria-label="Delete Session"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {preview.lastAiReply && (
                            <p className="text-[11px] text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                              <span className="text-slate-300 font-medium">Speaky: </span>
                              {preview.lastAiReply}
                            </p>
                          )}

                          <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-500 font-mono tabular-nums">
                            <span>{preview.formattedDate}</span>
                            <span aria-hidden="true">·</span>
                            <span>{preview.userCount} প্রশ্ন</span>
                            <span aria-hidden="true">·</span>
                            <span>{preview.aiCount} উত্তর</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </aside>

              {/* Right Reading Pane: Structured Dialogue Thread */}
              <section
                className={`${
                  selectedSession ? "flex" : "hidden md:flex"
                } flex-1 flex-col min-w-0 bg-[#0B0F17]`}
              >
                {selectedSession ? (
                  <>
                    {/* Thread Subheader */}
                    <div className="px-5 py-3 bg-[#111827]/70 border-b border-white/8 flex items-center justify-between gap-3 shrink-0 select-none">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => setSelectedSessionId(null)}
                          className="md:hidden px-2.5 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" /> তালিকা
                        </button>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {getSessionPreview(selectedSession).title}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                            {new Date(selectedSession.timestamp).toLocaleDateString([], {
                              weekday: "short",
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })} · {selectedSession.messages.length} বার্তা
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Organized Speaker Turns */}
                    <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
                      {selectedSession.messages.map((m, idx) => {
                        const msgKey = m.id || `msg_${idx}`;
                        const isCopied = copiedMsgId === msgKey;
                        const timeLabel = m.timestamp
                          ? new Date(m.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                          : "";

                        return (
                          <div
                            key={msgKey}
                            className={`rounded-xl border p-4 transition-colors group ${
                              m.isUser
                                ? "bg-sky-500/[0.06] border-sky-500/20"
                                : "bg-[#111827]/80 border-white/8"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <div className="flex items-center gap-2 text-[11px] font-medium">
                                {m.isUser ? (
                                  <>
                                    <User className="w-3.5 h-3.5 text-sky-400" />
                                    <span className="text-sky-300">আপনি (Boss)</span>
                                  </>
                                ) : (
                                  <>
                                    <Shield className="w-3.5 h-3.5 text-slate-300" />
                                    <span className="text-slate-200">Speaky</span>
                                  </>
                                )}
                                {timeLabel && (
                                  <>
                                    <span className="text-slate-600" aria-hidden="true">·</span>
                                    <span className="text-slate-400 font-mono tabular-nums">{timeLabel}</span>
                                  </>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => handleCopyMessage(msgKey, m.text)}
                                className="p-1 rounded text-slate-500 hover:text-slate-200 hover:bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                title="বার্তা কপি করুন"
                                aria-label="Copy message"
                              >
                                {isCopied ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>

                            <div className="text-[13px] leading-relaxed text-slate-100 whitespace-pre-wrap break-words">
                              {m.text}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="m-auto text-center px-6 py-12 text-xs text-slate-400">
                    বাম দিকের তালিকা থেকে যেকোনো একটি সেশন নির্বাচন করুন।
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}

