import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Minimize2,
  Maximize2,
  Timer
} from "lucide-react";
import { soundEngine } from "../utils/soundEngine";
import { ClockData } from "../types";

interface ClockPopupModalProps {
  isOpen: boolean;
  onClose: () => void;
  clockData?: ClockData | null;
  onStartTimer?: (duration: string, label?: string) => void;
}

const DIAL_NUMBERS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export const ClockPopupModal: React.FC<ClockPopupModalProps> = ({
  isOpen,
  onClose,
  clockData,
  onStartTimer,
}) => {
  const [now, setNow] = useState<Date>(new Date());
  const [is24Hour, setIs24Hour] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [startedPreset, setStartedPreset] = useState<string | null>(null);
  const autoMinimizeTimerRef = useRef<any>(null);

  // Smooth 60ms interval for authentic Apple continuous sweep second hand
  useEffect(() => {
    if (!isOpen) return;
    setNow(new Date());
    const interval = setInterval(() => {
      setNow(new Date());
    }, 60);
    return () => clearInterval(interval);
  }, [isOpen]);

  // Reset to expanded whenever opened or refreshed; auto-minimize after 18s
  useEffect(() => {
    if (isOpen) {
      soundEngine.playWaterDropSound();
      setIsMinimized(false);
      if (autoMinimizeTimerRef.current) clearTimeout(autoMinimizeTimerRef.current);
      autoMinimizeTimerRef.current = setTimeout(() => {
        setIsMinimized(true);
      }, 18000);
    }
    return () => {
      if (autoMinimizeTimerRef.current) clearTimeout(autoMinimizeTimerRef.current);
    };
  }, [isOpen, clockData?.timestamp, clockData?.timezone]);

  if (!isOpen) return null;

  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Dhaka";
  const targetTz = clockData?.timezone && clockData.timezone !== "Local Timezone" ? clockData.timezone : localTz;
  const cityLabel = (targetTz.split("/").pop() || targetTz).replace(/_/g, " ");

  let hours = now.getHours();
  let minutes = now.getMinutes();
  let seconds = now.getSeconds();
  let year = now.getFullYear();
  let monthIndex = now.getMonth();
  let dayNum = now.getDate();
  let weekdayIndex = now.getDay();

  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: targetTz,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      weekday: "short",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      hour12: false,
    }).formatToParts(now);

    const getPart = (type: string) => parts.find((p) => p.type === type)?.value;
    const hRaw = parseInt(getPart("hour") || String(hours), 10);
    hours = hRaw === 24 ? 0 : hRaw;
    minutes = parseInt(getPart("minute") || String(minutes), 10);
    seconds = parseInt(getPart("second") || String(seconds), 10);
    year = parseInt(getPart("year") || String(year), 10);
    monthIndex = Math.max(0, Math.min(11, parseInt(getPart("month") || String(monthIndex + 1), 10) - 1));
    dayNum = parseInt(getPart("day") || String(dayNum), 10);
    const wdMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const wdStr = getPart("weekday") || "";
    if (wdStr in wdMap) weekdayIndex = wdMap[wdStr];
  } catch {
    // fallback to browser local time
  }

  const milliseconds = now.getMilliseconds();

  // Analog hand angles
  const secondAngle = (seconds + milliseconds / 1000) * 6;
  const minuteAngle = (minutes + (seconds + milliseconds / 1000) / 60) * 6;
  const hourAngle = ((hours % 12) + minutes / 60 + seconds / 3600) * 30;

  // Digital formatting
  const hour12 = hours % 12 || 12;
  const ampm = hours >= 12 ? "PM" : "AM";
  const formattedHours = is24Hour ? String(hours).padStart(2, "0") : String(hour12).padStart(2, "0");
  const formattedMinutes = String(minutes).padStart(2, "0");
  const formattedSeconds = String(seconds).padStart(2, "0");

  // Bengali time period
  let timePeriodBn = "সকাল";
  if (hours >= 4 && hours < 6) timePeriodBn = "ভোর";
  else if (hours >= 6 && hours < 12) timePeriodBn = "সকাল";
  else if (hours >= 12 && hours < 15) timePeriodBn = "দুপুর";
  else if (hours >= 15 && hours < 18) timePeriodBn = "বিকেল";
  else if (hours >= 18 && hours < 20) timePeriodBn = "সন্ধ্যা";
  else timePeriodBn = hours >= 23 || hours < 4 ? "গভীর রাত" : "রাত";

  const dayNamesBn = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];
  const monthNamesBn = [
    "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
    "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"
  ];
  const dayNamesEn = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const monthNamesEn = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];

  const dayOfWeekBn = dayNamesBn[weekdayIndex] || "";
  const dateBn = `${dayNum} ${monthNamesBn[monthIndex] || ""}, ${year}`;
  const dateEn = `${dayNamesEn[weekdayIndex] || ""}, ${monthNamesEn[monthIndex] || ""} ${dayNum}`;

  let utcOffset = "";
  try {
    const tzPart = new Intl.DateTimeFormat("en-US", { timeZone: targetTz, timeZoneName: "shortOffset" })
      .formatToParts(now)
      .find((p) => p.type === "timeZoneName")?.value;
    if (tzPart) utcOffset = tzPart;
  } catch {}

  const handleQuickTimer = (duration: string, label: string) => {
    soundEngine.playWaterDropSound();
    setStartedPreset(duration);
    setTimeout(() => setStartedPreset(null), 1600);
    if (onStartTimer) {
      onStartTimer(duration, label);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("tune_request_timer", { detail: { duration, label } }));
    }
  };

  return (
    <div className="fixed z-50 pointer-events-auto select-none">
      <AnimatePresence mode="wait">
        {isMinimized ? (
          /* ================= APPLE MINI CLOCK WIDGET CARD ================= */
          <motion.div
            key="minimized-clock-card"
            drag
            dragMomentum={false}
            dragElastic={0.06}
            initial={{ opacity: 0, scale: 0.92, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="fixed top-24 left-4 sm:left-8 bg-[#1C1C1E]/92 hover:bg-[#242426]/95 border border-white/[0.14] rounded-[22px] p-2.5 pr-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_20px_50px_rgba(0,0,0,0.72)] backdrop-blur-3xl flex items-center gap-3 cursor-grab active:cursor-grabbing text-white"
          >
            {/* Clickable Mini Apple Dial + Digital Readout */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playWaterDropSound();
                setIsMinimized(false);
              }}
              className="flex items-center gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9F0A] rounded-xl"
              title="বড় ঘড়ি দেখুন"
            >
              {/* Miniature Working Apple Watch / Clock Dial */}
              <div className="w-11 h-11 shrink-0 relative">
                <svg viewBox="0 0 100 100" className="w-full h-full">
                  <circle cx="50" cy="50" r="48" fill="#000000" stroke="rgba(255,255,255,0.14)" strokeWidth="2" />
                  {Array.from({ length: 12 }).map((_, i) => (
                    <line
                      key={i}
                      x1="50"
                      y1="7"
                      x2="50"
                      y2={i % 3 === 0 ? "15" : "12"}
                      stroke={i % 3 === 0 ? "#ffffff" : "rgba(255,255,255,0.45)"}
                      strokeWidth={i % 3 === 0 ? "2.6" : "1.6"}
                      strokeLinecap="round"
                      transform={`rotate(${i * 30} 50 50)`}
                    />
                  ))}
                  {/* Hour Hand */}
                  <line
                    x1="50"
                    y1="52"
                    x2="50"
                    y2="26"
                    stroke="#ffffff"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    transform={`rotate(${hourAngle} 50 50)`}
                  />
                  {/* Minute Hand */}
                  <line
                    x1="50"
                    y1="53"
                    x2="50"
                    y2="14"
                    stroke="#ffffff"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    transform={`rotate(${minuteAngle} 50 50)`}
                  />
                  {/* Apple Orange Second Hand */}
                  <line
                    x1="50"
                    y1="62"
                    x2="50"
                    y2="11"
                    stroke="#FF9F0A"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    transform={`rotate(${secondAngle} 50 50)`}
                  />
                  <circle cx="50" cy="50" r="3.6" fill="#FF9F0A" />
                  <circle cx="50" cy="50" r="1.4" fill="#000000" />
                </svg>
              </div>

              {/* Stacked City + Period & Tabular Readout */}
              <div className="min-w-[92px]">
                <div className="text-[11px] font-medium text-white/60 leading-tight truncate">
                  {cityLabel} · <span className="text-[#FF9F0A]">{timePeriodBn}</span>
                </div>
                <div className="text-lg font-semibold tracking-tight text-white tabular-nums leading-tight mt-0.5 flex items-baseline gap-0.5">
                  <span>{formattedHours}:{formattedMinutes}</span>
                  <span className="text-xs font-medium text-white/50">:{formattedSeconds}</span>
                  {!is24Hour && (
                    <span className="text-[10px] font-semibold text-[#FF9F0A] ml-1">
                      {ampm}
                    </span>
                  )}
                </div>
              </div>
            </button>

            <div className="w-px h-7 bg-white/10 shrink-0" />

            {/* Compact Card Controls */}
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playWaterDropSound();
                  setIsMinimized(false);
                }}
                className="w-7 h-7 rounded-full hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                title="Expand Clock"
                aria-label="Expand Clock"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playActionBeep();
                  onClose();
                }}
                className="w-7 h-7 rounded-full hover:bg-white/10 text-white/60 hover:text-rose-400 flex items-center justify-center transition-colors cursor-pointer"
                title="Close Clock"
                aria-label="Close Clock"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        ) : (
          /* ================= APPLE WORLD CLOCK WIDGET (EXPANDED) ================= */
          <motion.div
            key="expanded-clock-widget"
            drag
            dragMomentum={false}
            dragElastic={0.06}
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed top-24 left-4 sm:left-8 w-[356px] sm:w-[392px] bg-[#1C1C1E]/92 border border-white/[0.14] rounded-[28px] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_28px_72px_rgba(0,0,0,0.82)] backdrop-blur-3xl text-white overflow-hidden select-none"
          >
            {/* Subtle Apple Drag Bar + Header */}
            <div className="px-5 pt-3.5 pb-2.5 flex items-center justify-between cursor-grab active:cursor-grabbing border-b border-white/[0.07]">
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-white tracking-tight truncate">
                  {cityLabel}
                </div>
                <div className="text-[11px] text-white/50 truncate flex items-center gap-1.5">
                  <span>{timePeriodBn}</span>
                  {utcOffset && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{utcOffset}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playKeypadClickSound();
                    setIs24Hour((prev) => !prev);
                  }}
                  className="px-2.5 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-[11px] font-medium tabular-nums text-white/85 transition-colors cursor-pointer"
                  title="Switch 12H / 24H"
                >
                  {is24Hour ? "24H" : "12H"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playActionBeep();
                    setIsMinimized(true);
                  }}
                  className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-white/75 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  title="Minimize Card"
                  aria-label="Minimize Clock"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playActionBeep();
                    onClose();
                  }}
                  className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-rose-500/25 text-white/75 hover:text-rose-300 flex items-center justify-center transition-colors cursor-pointer"
                  title="Close"
                  aria-label="Close Clock"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Iconic Apple Analog Dial + Digital Chronometer */}
            <div className="px-5 py-5 flex items-center gap-5">
              {/* Signature Apple Numbered Analog Clock Face */}
              <div className="relative w-[114px] h-[114px] shrink-0">
                <svg viewBox="0 0 120 120" className="w-full h-full">
                  {/* Deep Pitch-Black Watch Dial */}
                  <circle
                    cx="60"
                    cy="60"
                    r="57"
                    fill="#000000"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="1.5"
                  />

                  {/* 60 Crisp Minute Tick Marks */}
                  {Array.from({ length: 60 }).map((_, idx) => {
                    const isHour = idx % 5 === 0;
                    return (
                      <line
                        key={idx}
                        x1="60"
                        y1="6.5"
                        x2="60"
                        y2={isHour ? "11.5" : "9"}
                        stroke={isHour ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.24)"}
                        strokeWidth={isHour ? "1.6" : "0.9"}
                        strokeLinecap="round"
                        transform={`rotate(${idx * 6} 60 60)`}
                      />
                    );
                  })}

                  {/* Apple Signature 1–12 Dial Numerals */}
                  {DIAL_NUMBERS.map((num, idx) => {
                    const rad = (idx * 30 * Math.PI) / 180;
                    const r = 40;
                    const x = 60 + r * Math.sin(rad);
                    const y = 60 - r * Math.cos(rad);
                    return (
                      <text
                        key={num}
                        x={x}
                        y={y}
                        fill="#FFFFFF"
                        fontSize="10.5"
                        fontWeight="600"
                        textAnchor="middle"
                        dominantBaseline="central"
                        style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Plus Jakarta Sans', sans-serif" }}
                      >
                        {num}
                      </text>
                    );
                  })}

                  {/* Hour Hand: Crisp White Tapered Silhouette */}
                  <g transform={`rotate(${hourAngle} 60 60)`}>
                    <line
                      x1="60"
                      y1="63"
                      x2="60"
                      y2="34"
                      stroke="#FFFFFF"
                      strokeWidth="3.6"
                      strokeLinecap="round"
                    />
                  </g>

                  {/* Minute Hand: Long Crisp White Hand */}
                  <g transform={`rotate(${minuteAngle} 60 60)`}>
                    <line
                      x1="60"
                      y1="63"
                      x2="60"
                      y2="17"
                      stroke="#FFFFFF"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </g>

                  {/* Signature Apple Orange Sweep Second Hand */}
                  <g transform={`rotate(${secondAngle} 60 60)`}>
                    <line
                      x1="60"
                      y1="72"
                      x2="60"
                      y2="13"
                      stroke="#FF9F0A"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  </g>

                  {/* Center Jewel Hub */}
                  <circle cx="60" cy="60" r="3.4" fill="#FF9F0A" />
                  <circle cx="60" cy="60" r="1.4" fill="#000000" />
                </svg>
              </div>

              {/* Digital Readout & Dates */}
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-1 tabular-nums">
                  <span className="text-[40px] leading-none font-semibold tracking-tight text-white">
                    {formattedHours}:{formattedMinutes}
                  </span>
                </div>

                <div className="mt-1 flex items-center gap-1.5 text-[13px] font-medium tabular-nums">
                  <span className="text-[#FF9F0A]">{formattedSeconds}s</span>
                  {!is24Hour && (
                    <>
                      <span className="text-white/25" aria-hidden="true">·</span>
                      <span className="text-white/85">{ampm}</span>
                    </>
                  )}
                </div>

                <div className="mt-3 space-y-0.5">
                  <div className="text-[13px] font-medium text-white/90 truncate">
                    {dayOfWeekBn}, {dateBn}
                  </div>
                  <div className="text-[11px] text-white/45 truncate">
                    {dateEn}
                  </div>
                </div>
              </div>
            </div>

            {/* Apple-Style Quick Timer Footer Strip */}
            <div className="px-4 py-3 bg-[#2C2C2E]/45 border-t border-white/[0.07] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/55 shrink-0">
                <Timer className="w-3.5 h-3.5 text-[#FF9F0A]" />
                <span>Timer</span>
              </div>

              <div className="flex items-center gap-1.5">
                {[
                  { dur: "1 minute", label: "1m", title: "1 Min Timer" },
                  { dur: "5 minutes", label: "5m", title: "5 Min Timer" },
                  { dur: "10 minutes", label: "10m", title: "10 Min Timer" },
                  { dur: "25 minutes", label: "25m", title: "25 Min Focus" },
                ].map((preset) => {
                  const isActive = startedPreset === preset.dur;
                  return (
                    <button
                      key={preset.dur}
                      type="button"
                      onClick={() => handleQuickTimer(preset.dur, preset.title)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-medium tabular-nums transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isActive
                          ? "bg-[#FF9F0A] text-black font-semibold"
                          : "bg-white/[0.08] hover:bg-[#FF9F0A]/20 text-white/85 hover:text-[#FF9F0A]"
                      }`}
                    >
                      {isActive ? "Started" : preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

