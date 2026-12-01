import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MicOff, ShieldAlert, X, RefreshCw, MessageSquare, ExternalLink, CheckCircle } from "lucide-react";

interface MicPermissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRetry: () => Promise<boolean>;
  onOpenChat: () => void;
}

export function MicPermissionModal({
  isOpen,
  onClose,
  onRetry,
  onOpenChat,
}: MicPermissionModalProps) {
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryResult, setRetryResult] = useState<"idle" | "success" | "denied">("idle");

  if (!isOpen) return null;

  const handleRetry = async () => {
    setIsRetrying(true);
    setRetryResult("idle");
    try {
      // Explicit user gesture request
      const success = await onRetry();
      if (success) {
        setRetryResult("success");
        setTimeout(() => {
          onClose();
        }, 1200);
      } else {
        setRetryResult("denied");
      }
    } catch {
      setRetryResult("denied");
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ scale: 0.92, opacity: 0, y: 15 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.92, opacity: 0, y: 15 }}
          transition={{ type: "spring", stiffness: 350, damping: 28 }}
          className="bg-zinc-950/95 border border-red-500/30 rounded-3xl p-6 max-w-md w-full shadow-[0_0_50px_rgba(239,68,68,0.2)] relative select-none"
        >
          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 hover:bg-white/10 rounded-full text-white/40 hover:text-white transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Header with animated icon */}
          <div className="flex flex-col items-center text-center space-y-3 mb-5">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-red-500/20 to-orange-500/10 border border-red-500/30 flex items-center justify-center text-red-400 shadow-[0_0_20px_rgba(239,68,68,0.3)]">
              <MicOff className="w-7 h-7 animate-pulse" />
            </div>

            <div>
              <h3 className="text-base font-bold tracking-wide text-white font-display">
                মাইক্রোফোন অনুমতি প্রয়োজন
              </h3>
              <p className="text-[11px] text-zinc-400 font-mono mt-0.5">
                Microphone Permission Required
              </p>
            </div>
          </div>

          {/* Bengali & English Explanation */}
          <div className="bg-white/[0.03] border border-white/5 rounded-2xl p-3.5 mb-4 text-xs leading-relaxed text-zinc-300">
            <p className="text-zinc-200 font-medium mb-1.5">
              তোমার ব্রাউজারে মাইক্রোফোন অ্যাক্সেস ব্লক করা আছে। সরাসরি কথা বলতে চাইলে মাইক্রোফোন আনব্লক করো, নাহলে টেক্সট চ্যাটেও কথা বলতে পারো।
            </p>
            <p className="text-[11px] text-zinc-400">
              Browser microphone access was denied or blocked in this window.
            </p>
          </div>

          {/* Unblocking Steps */}
          <div className="space-y-2 mb-5">
            <div className="flex items-start gap-2.5 p-2.5 bg-black/40 border border-white/5 rounded-xl text-[11px] text-zinc-300">
              <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold font-mono flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                1
              </span>
              <div>
                <strong className="text-white">অ্যাড্রেস বার আইকন:</strong> ব্রাউজার অ্যাড্রেস বারের বাম পাশে তালা (🔒) বা সাইট সেটিংস আইকনে ক্লিক করুন।
              </div>
            </div>

            <div className="flex items-start gap-2.5 p-2.5 bg-black/40 border border-white/5 rounded-xl text-[11px] text-zinc-300">
              <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold font-mono flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                2
              </span>
              <div>
                <strong className="text-white">Microphone 'Allow' করুন:</strong> 'Microphone' সেটিংটি Block থেকে <span className="text-emerald-400 font-semibold">Allow</span> করে দিন।
              </div>
            </div>

            <div className="flex items-start gap-2.5 p-2.5 bg-black/40 border border-white/5 rounded-xl text-[11px] text-zinc-300">
              <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold font-mono flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                3
              </span>
              <div>
                <strong className="text-white">অনুমতি দিন বাটনে চাপুন:</strong> এরপর নিচের বাটনে চাপলে সরাসরি মাইক্রোফোন কানেক্ট হবে।
              </div>
            </div>
          </div>

          {/* Status feedback */}
          {retryResult === "success" && (
            <div className="mb-4 p-2.5 bg-emerald-500/15 border border-emerald-500/30 rounded-xl flex items-center gap-2 text-xs text-emerald-300 font-medium">
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>মাইক্রোফোন সফলভাবে চালু হয়েছে!</span>
            </div>
          )}

          {retryResult === "denied" && (
            <div className="mb-4 p-2.5 bg-rose-500/15 border border-rose-500/30 rounded-xl flex items-center gap-2 text-xs text-rose-300 font-medium">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <span>ব্রাউজার এখনো অনুমতি দেয়নি। অ্যাড্রেস বার থেকে Allow করে পেজ রিলোড করুন।</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col gap-2.5">
            <button
              onClick={handleRetry}
              disabled={isRetrying}
              className="w-full py-3 px-4 rounded-xl font-medium text-xs tracking-wide bg-gradient-to-r from-red-600 via-rose-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.3)] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? "animate-spin" : ""}`} />
              {isRetrying ? "অনুমতি যাচাই হচ্ছে..." : "অনুমতি দিন (Allow / Retry Mic)"}
            </button>

            <button
              onClick={() => {
                onClose();
                onOpenChat();
              }}
              className="w-full py-2.5 px-4 rounded-xl font-medium text-xs tracking-wide bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white/90 hover:text-white transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-cyan-400" />
              টেক্সট চ্যাট মোডে চালিয়ে যান (Text Mode)
            </button>
          </div>

          <p className="text-[10px] text-zinc-500 text-center font-mono mt-4">
            If embedded in an iframe, open the app in a new tab for direct mic access.
          </p>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
