import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Maximize2,
  Minimize2,
  Download,
  Trash2,
  Sparkles,
  PenTool,
  Highlighter,
  Eraser,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  GraduationCap,
  Lightbulb,
  Layers,
  ArrowRight,
  Send,
  FastForward,
  FileText,
  PencilRuler,
  Loader2,
  Radio,
  MousePointer2
} from "lucide-react";
import {
  WhiteboardSession,
  WhiteboardLessonStep,
  WhiteboardElement,
  WhiteboardStroke,
  WhiteboardTeachingBeat,
  WhiteboardPointerEvent
} from "../types";

interface TeacherWhiteboardModalProps {
  session: WhiteboardSession | null;
  isOpen: boolean;
  onClose: () => void;
  onAskTeacherPrompt?: (prompt: string) => void;
  onUpdateSession?: (session: WhiteboardSession) => void;
}

const COLOR_PALETTE = [
  { name: "Whiteboard Black", value: "#0f172a" },
  { name: "Electric Blue", value: "#2563eb" },
  { name: "Crimson Red", value: "#dc2626" },
  { name: "Forest Green", value: "#16a34a" },
  { name: "Vivid Purple", value: "#9333ea" },
  { name: "Sun Amber", value: "#d97706" },
];

const clampNum = (v: number | undefined, fallback: number, min: number, max: number) => {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
};

/**
 * Converts any WhiteboardStroke geometric primitive into a clean SVG path `d`
 * in the 1000 x 600 coordinate space so SVG getTotalLength() and getPointAtLength()
 * can trace every stroke ink-tip by ink-tip accurately.
 */
function strokeToSvgPath(stroke: WhiteboardStroke): string | null {
  switch (stroke.kind) {
    case "path": {
      const d = (stroke.d || "").trim();
      return d.length > 0 ? d : null;
    }
    case "line": {
      const x1 = clampNum(stroke.x1, 100, 10, 990);
      const y1 = clampNum(stroke.y1, 100, 10, 590);
      const x2 = clampNum(stroke.x2, 300, 10, 990);
      const y2 = clampNum(stroke.y2, 100, 10, 590);
      return `M ${x1} ${y1} L ${x2} ${y2}`;
    }
    case "arrow": {
      const x1 = clampNum(stroke.x1, 100, 10, 990);
      const y1 = clampNum(stroke.y1, 100, 10, 590);
      const x2 = clampNum(stroke.x2, 300, 10, 990);
      const y2 = clampNum(stroke.y2, 100, 10, 590);
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const headLen = 14;
      const hx1 = x2 - headLen * Math.cos(angle - Math.PI / 6);
      const hy1 = y2 - headLen * Math.sin(angle - Math.PI / 6);
      const hx2 = x2 - headLen * Math.cos(angle + Math.PI / 6);
      const hy2 = y2 - headLen * Math.sin(angle + Math.PI / 6);
      return `M ${x1} ${y1} L ${x2} ${y2} M ${hx1.toFixed(1)} ${hy1.toFixed(1)} L ${x2} ${y2} L ${hx2.toFixed(1)} ${hy2.toFixed(1)}`;
    }
    case "rect": {
      const x = clampNum(stroke.x, 200, 10, 960);
      const y = clampNum(stroke.y, 150, 10, 560);
      const w = clampNum(stroke.width, 160, 4, 920);
      const h = clampNum(stroke.height, 100, 4, 520);
      return `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
    }
    case "circle": {
      const cx = clampNum(stroke.cx, 500, 20, 980);
      const cy = clampNum(stroke.cy, 300, 20, 580);
      const r = clampNum(stroke.r, 60, 2, 280);
      return `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
    }
    case "ellipse": {
      const cx = clampNum(stroke.cx, 500, 20, 980);
      const cy = clampNum(stroke.cy, 300, 20, 580);
      const rx = clampNum(stroke.rx, 80, 2, 420);
      const ry = clampNum(stroke.ry, 50, 2, 260);
      return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
    }
    default:
      return null;
  }
}

const MathEquationRenderer: React.FC<{ formula: string; sublabel?: string }> = ({ formula, sublabel }) => {
  let eq = (formula || "").trim();
  eq = eq
    .replace(/\+-/g, "±")
    .replace(/\*|\u00D7/g, " · ")
    .replace(/<=/g, "≤")
    .replace(/>=/g, "≥")
    .replace(/!=/g, "≠")
    .replace(/->/g, " → ")
    .replace(/\^2/g, "²")
    .replace(/\^3/g, "³")
    .replace(/\^0/g, "⁰")
    .replace(/\^1/g, "¹")
    .replace(/\^4/g, "⁴")
    .replace(/\^n/g, "ⁿ")
    .replace(/sqrt\(([^)]+)\)/gi, "√($1)")
    .replace(/\\sqrt\{([^}]+)\}/gi, "√($1)")
    .replace(/pi\b/gi, "π")
    .replace(/theta\b/gi, "θ")
    .replace(/alpha\b/gi, "α")
    .replace(/beta\b/gi, "β")
    .replace(/delta\b/gi, "Δ")
    .replace(/infinity\b|inf\b/gi, "∞");

  return (
    <div className="flex flex-col items-center justify-center font-mono">
      <span className="text-sm sm:text-base md:text-lg font-bold text-amber-300 tracking-wide whitespace-nowrap">
        {eq}
      </span>
      {sublabel && (
        <span className="text-[10px] sm:text-xs text-slate-400 font-sans mt-1 tracking-normal font-normal">
          {sublabel}
        </span>
      )}
    </div>
  );
};

export const TeacherWhiteboardModal: React.FC<TeacherWhiteboardModalProps> = ({
  session,
  isOpen,
  onClose,
  onAskTeacherPrompt,
  onUpdateSession,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [currentTool, setCurrentTool] = useState<"pen" | "highlighter" | "eraser">("pen");
  const [brushColor, setBrushColor] = useState("#2563eb");
  const [brushSize, setBrushSize] = useState(4);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isTeacherAnimating, setIsTeacherAnimating] = useState(true);
  const [replayNonce, setReplayNonce] = useState(0);
  const [viewMode, setViewMode] = useState<"canvas" | "flow">("canvas");

  // Direct drawing prompt input right on the whiteboard
  const [drawPromptInput, setDrawPromptInput] = useState("");
  const [isGeneratingDrawing, setIsGeneratingDrawing] = useState(false);
  const [drawError, setDrawError] = useState<string | null>(null);

  // YouTube-style Live Pointer & Speech Synchronization state
  const [isLiveSyncEnabled, setIsLiveSyncEnabled] = useState(true);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [liveSpokenText, setLiveSpokenText] = useState("");
  const [activeBeatIdx, setActiveBeatIdx] = useState<number>(0);
  const [customPointer, setCustomPointer] = useState<WhiteboardPointerEvent | null>(null);
  const [walkthroughCompletedNonce, setWalkthroughCompletedNonce] = useState<number>(0);
  const lastMatchedStepRef = useRef<number>(-1);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boardContainerRef = useRef<HTMLDivElement>(null);
  const svgLayerRef = useRef<SVGSVGElement>(null);
  const drawingContextRef = useRef<CanvasRenderingContext2D | null>(null);

  // Refs for 60fps SVG path stroke-by-stroke animation & exact ink-tip pen tracking
  const pathRefs = useRef<Record<number, SVGPathElement | null>>({});
  const textRefs = useRef<Record<number, SVGTextElement | null>>({});
  const penMarkerRef = useRef<HTMLDivElement | null>(null);
  const animFrameRef = useRef<number | null>(null);

  // Sync active step when session changes
  useEffect(() => {
    if (session) {
      setActiveStepIdx(session.activeStepIndex || 0);
      setActiveBeatIdx(0);
      setCustomPointer(null);
      setWalkthroughCompletedNonce(0);
      lastMatchedStepRef.current = -1;
      setReplayNonce((n) => n + 1);
    }
  }, [session?.id, session?.activeStepIndex, session?.updatedAt]);

  const currentStep: WhiteboardLessonStep | undefined =
    session?.steps?.[activeStepIdx] || session?.steps?.[0];

  const strokes: WhiteboardStroke[] = useMemo(() => {
    return Array.isArray(currentStep?.strokes) ? currentStep.strokes : [];
  }, [currentStep]);

  const teachingBeats: WhiteboardTeachingBeat[] = useMemo(() => {
    if (Array.isArray(currentStep?.teachingBeats) && currentStep.teachingBeats.length > 0) {
      return currentStep.teachingBeats;
    }
    // Lightweight client synthesis fallback for older cached sessions
    if (strokes.length === 0) return [];
    const textStrokes = strokes
      .map((s, idx) => ({ s, idx }))
      .filter(({ s }) => (s.kind === "text" || s.kind === "formula") && s.text);
    const chosen = textStrokes.length > 0
      ? textStrokes.slice(0, 4)
      : strokes.map((s, idx) => ({ s, idx })).filter((_, i) => i === 0 || i === Math.floor(strokes.length / 2) || i === strokes.length - 1);
    return chosen.map(({ s, idx }, bIdx) => ({
      beatIndex: bIdx,
      title: (s.text || `অংশ ${bIdx + 1}`).slice(0, 32),
      narrationCue: currentStep?.explanation || `${currentStep?.title || "Whiteboard"}`,
      pointerX: clampNum(s.cx ?? s.x ?? (s.x1 !== undefined && s.x2 !== undefined ? (s.x1 + s.x2) / 2 : 500), 500, 60, 940),
      pointerY: clampNum(s.cy ?? s.y ?? (s.y1 !== undefined && s.y2 !== undefined ? (s.y1 + s.y2) / 2 : 300), 300, 55, 545),
      radius: 68,
      action: s.kind === "formula" ? "underline" : "circle",
      highlightStrokeIndices: [idx],
    }));
  }, [currentStep, strokes]);

  const hasVectorStrokes = strokes.length > 0;

  // Listen to real-time LiveSession speaking state, streaming captions, and direct pointOnWhiteboard tool events
  useEffect(() => {
    if (!isOpen) return;

    const handleSpeakingSync = (e: any) => {
      setIsAiSpeaking(Boolean(e?.detail?.isSpeaking));
    };

    const handleOutputStream = (e: any) => {
      const txt = String(e?.detail?.text || "").trim();
      if (!txt) return;
      setLiveSpokenText(txt);
    };

    const handlePointerEvent = (e: any) => {
      const ptr: WhiteboardPointerEvent | undefined = e?.detail?.pointer;
      if (!ptr) return;
      if (typeof ptr.stepIndex === "number" && session?.steps && ptr.stepIndex >= 0 && ptr.stepIndex < session.steps.length && ptr.stepIndex !== activeStepIdx) {
        setActiveStepIdx(ptr.stepIndex);
        setReplayNonce((n) => n + 1);
      }
      setCustomPointer(ptr);
    };

    window.addEventListener("tune_ai_speaking_sync", handleSpeakingSync);
    window.addEventListener("tune_ai_output_stream", handleOutputStream);
    window.addEventListener("tune_whiteboard_pointer", handlePointerEvent);
    return () => {
      window.removeEventListener("tune_ai_speaking_sync", handleSpeakingSync);
      window.removeEventListener("tune_ai_output_stream", handleOutputStream);
      window.removeEventListener("tune_whiteboard_pointer", handlePointerEvent);
    };
  }, [isOpen, session?.steps, activeStepIdx]);

  // Keyword Semantic Matcher: moves Laser Pointer straight to the part EDITH is talking about right now
  useEffect(() => {
    if (!isOpen || !isLiveSyncEnabled || !liveSpokenText || !session?.steps) return;
    const lowerSpoken = liveSpokenText.toLowerCase();
    // Focus on the most recent ~120 chars spoken so earlier mentions don't pull pointer backwards
    const recentTail = lowerSpoken.slice(-140);

    const tokenize = (s: string) =>
      s
        .toLowerCase()
        .replace(/[()[\]{}.,!?।:;²³=+/\\-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3);

    // Check if EDITH explicitly moved into a later step
    if (session.steps.length > 1) {
      for (let sIdx = activeStepIdx + 1; sIdx < session.steps.length; sIdx++) {
        const st = session.steps[sIdx];
        const stepTokens = tokenize(`${st.title || ""} step ${sIdx + 1} ধাপ ${sIdx + 1}`);
        const matchesStepLabel =
          recentTail.includes(`step ${sIdx + 1}`) ||
          recentTail.includes(`ধাপ ${sIdx + 1}`) ||
          (stepTokens.length > 0 && stepTokens.filter((t) => recentTail.includes(t)).length >= 2);
        if (matchesStepLabel && lastMatchedStepRef.current !== sIdx) {
          lastMatchedStepRef.current = sIdx;
          setCustomPointer(null);
          setActiveBeatIdx(0);
          setActiveStepIdx(sIdx);
          setReplayNonce((n) => n + 1);
          return;
        }
      }
    }

    if (teachingBeats.length === 0) return;

    // Score beats against latest spoken tail
    let bestBeatIdx = -1;
    let bestScore = 0;
    teachingBeats.forEach((beat, idx) => {
      const tokens = tokenize(`${beat.title} ${beat.narrationCue}`);
      let score = 0;
      for (const tok of tokens) {
        if (recentTail.includes(tok)) score += 1;
      }
      if (score > bestScore && idx >= activeBeatIdx) {
        bestScore = score;
        bestBeatIdx = idx;
      }
    });

    if (bestBeatIdx !== -1 && bestScore >= 1 && bestBeatIdx !== activeBeatIdx) {
      setCustomPointer(null);
      setActiveBeatIdx(bestBeatIdx);
    }
  }, [liveSpokenText, isOpen, isLiveSyncEnabled, teachingBeats, activeStepIdx, activeBeatIdx, session?.steps]);

  // Synchronized Beat & Auto-Step Pacer (glides pointer smoothly while EDITH explains or during board walkthrough)
  useEffect(() => {
    if (!isOpen || !isLiveSyncEnabled || viewMode !== "canvas" || isTeacherAnimating) return;
    if (teachingBeats.length === 0) return;

    const totalStepsCount = session?.steps?.length || 1;
    // Run automatic pacing while AI is actively speaking, OR for one clean initial guided walkthrough after drawing completes
    const shouldPace = isAiSpeaking || walkthroughCompletedNonce === 0;
    if (!shouldPace) return;

    const beatIntervalMs = isAiSpeaking ? 3600 : 2800;
    const timer = setTimeout(() => {
      setCustomPointer(null);
      if (activeBeatIdx < teachingBeats.length - 1) {
        setActiveBeatIdx((prev) => prev + 1);
      } else if (isAiSpeaking && activeStepIdx < totalStepsCount - 1) {
        // Auto-advance seamlessly to the next step while EDITH continues explaining!
        const nextStep = activeStepIdx + 1;
        setActiveBeatIdx(0);
        setActiveStepIdx(nextStep);
        setReplayNonce((n) => n + 1);
        if (session && onUpdateSession) {
          onUpdateSession({ ...session, activeStepIndex: nextStep });
        }
      } else if (!isAiSpeaking) {
        setWalkthroughCompletedNonce((n) => n + 1);
        setActiveBeatIdx(0);
      }
    }, beatIntervalMs);

    return () => clearTimeout(timer);
  }, [isOpen, isLiveSyncEnabled, viewMode, isTeacherAnimating, isAiSpeaking, activeBeatIdx, activeStepIdx, teachingBeats.length, walkthroughCompletedNonce, session, onUpdateSession]);

  const activePointer = useMemo(() => {
    if (customPointer) {
      return {
        x: clampNum(customPointer.x, 500, 45, 955),
        y: clampNum(customPointer.y, 300, 45, 555),
        radius: clampNum(customPointer.radius, 68, 36, 120),
        label: customPointer.label || "Focus",
        caption: customPointer.caption || "",
        action: customPointer.action || "circle",
        highlightStrokeIndices: customPointer.highlightStrokeIndices || [],
      };
    }
    const beat = teachingBeats[activeBeatIdx] || teachingBeats[0];
    if (!beat) return null;
    return {
      x: clampNum(beat.pointerX, 500, 45, 955),
      y: clampNum(beat.pointerY, 300, 45, 555),
      radius: clampNum(beat.radius, 68, 36, 120),
      label: beat.title,
      caption: beat.narrationCue,
      action: beat.action || "circle",
      highlightStrokeIndices: beat.highlightStrokeIndices || [],
    };
  }, [customPointer, teachingBeats, activeBeatIdx]);

  const activeHighlightSet = useMemo(() => {
    return new Set<number>(activePointer?.highlightStrokeIndices || []);
  }, [activePointer]);

  // Complete all strokes immediately if user skips animation
  const finishDrawingImmediately = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    strokes.forEach((stroke, idx) => {
      const pathEl = pathRefs.current[idx];
      if (pathEl) {
        pathEl.style.strokeDasharray = stroke.dashed ? "10 8" : "none";
        pathEl.style.strokeDashoffset = "0";
        pathEl.style.opacity = "1";
        pathEl.style.fillOpacity = stroke.fill && stroke.fill !== "none" ? "1" : "0";
      }
      const textEl = textRefs.current[idx];
      if (textEl) {
        textEl.style.opacity = "1";
      }
    });
    if (penMarkerRef.current) {
      penMarkerRef.current.style.opacity = "0";
    }
    setIsTeacherAnimating(false);
  }, [strokes]);

  // Real Stroke-by-Stroke Vector Pen Drawing Timeline (Pen cursor follows actual SVG ink tip!)
  useEffect(() => {
    if (!isOpen || viewMode !== "canvas") return;
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    if (!hasVectorStrokes) {
      setIsTeacherAnimating(false);
      return;
    }

    setIsTeacherAnimating(true);

    // Wait one tick so SVG <path> and <text> refs are mounted in DOM
    const initTimer = requestAnimationFrame(() => {
      type ScheduledItem = {
        idx: number;
        isText: boolean;
        len: number;
        startMs: number;
        durationMs: number;
        textX: number;
        textY: number;
        fillColor: string;
      };

      const schedule: ScheduledItem[] = [];
      let cursorMs = 0;

      strokes.forEach((stroke, idx) => {
        const isText = stroke.kind === "text" || stroke.kind === "formula";
        if (isText) {
          const textEl = textRefs.current[idx];
          if (textEl) {
            textEl.style.opacity = "0";
          }
          const durationMs = 240;
          schedule.push({
            idx,
            isText: true,
            len: 0,
            startMs: cursorMs,
            durationMs,
            textX: clampNum(stroke.x, 500, 40, 960),
            textY: clampNum(stroke.y, 300, 30, 580),
            fillColor: "none",
          });
          cursorMs += durationMs + 40;
        } else {
          const pathEl = pathRefs.current[idx];
          let len = 120;
          if (pathEl) {
            try {
              len = Math.max(2, pathEl.getTotalLength());
            } catch {
              len = 120;
            }
            pathEl.style.strokeDasharray = `${len} ${len}`;
            pathEl.style.strokeDashoffset = `${len}`;
            pathEl.style.fillOpacity = "0";
            pathEl.style.opacity = "1";
          }
          const durationMs = Math.max(150, Math.min(480, len * 0.9));
          schedule.push({
            idx,
            isText: false,
            len,
            startMs: cursorMs,
            durationMs,
            textX: 500,
            textY: 300,
            fillColor: stroke.fill && stroke.fill !== "none" ? stroke.fill : "none",
          });
          cursorMs += durationMs + 35;
        }
      });

      const totalTimelineMs = Math.max(300, cursorMs);
      const startTime = performance.now();

      const tick = (now: number) => {
        const elapsed = now - startTime;
        let activePenX: number | null = null;
        let activePenY: number | null = null;

        for (const item of schedule) {
          if (elapsed < item.startMs) {
            // Not started yet
            if (item.isText) {
              const tEl = textRefs.current[item.idx];
              if (tEl) tEl.style.opacity = "0";
            } else {
              const pEl = pathRefs.current[item.idx];
              if (pEl) {
                pEl.style.strokeDashoffset = `${item.len}`;
                pEl.style.fillOpacity = "0";
              }
            }
          } else if (elapsed >= item.startMs + item.durationMs) {
            // Completed stroke
            if (item.isText) {
              const tEl = textRefs.current[item.idx];
              if (tEl) tEl.style.opacity = "1";
            } else {
              const pEl = pathRefs.current[item.idx];
              if (pEl) {
                pEl.style.strokeDashoffset = "0";
                pEl.style.fillOpacity = item.fillColor !== "none" ? "1" : "0";
              }
            }
          } else {
            // Currently drawing this exact stroke!
            const localP = Math.max(0, Math.min(1, (elapsed - item.startMs) / item.durationMs));
            if (item.isText) {
              const tEl = textRefs.current[item.idx];
              if (tEl) {
                tEl.style.opacity = `${Math.min(1, localP * 1.25)}`;
              }
              activePenX = item.textX - 40 + localP * 80;
              activePenY = item.textY;
            } else {
              const pEl = pathRefs.current[item.idx];
              if (pEl) {
                pEl.style.strokeDashoffset = `${item.len * (1 - localP)}`;
                try {
                  const pt = pEl.getPointAtLength(localP * item.len);
                  activePenX = pt.x;
                  activePenY = pt.y;
                } catch {}
              }
            }
          }
        }

        if (penMarkerRef.current) {
          if (activePenX !== null && activePenY !== null) {
            penMarkerRef.current.style.opacity = "1";
            penMarkerRef.current.style.left = `${(activePenX / 1000) * 100}%`;
            penMarkerRef.current.style.top = `${(activePenY / 600) * 100}%`;
          } else {
            penMarkerRef.current.style.opacity = "0";
          }
        }

        if (elapsed < totalTimelineMs) {
          animFrameRef.current = requestAnimationFrame(tick);
        } else {
          if (penMarkerRef.current) {
            penMarkerRef.current.style.opacity = "0";
          }
          setIsTeacherAnimating(false);
        }
      };

      animFrameRef.current = requestAnimationFrame(tick);
    });

    return () => {
      cancelAnimationFrame(initTimer);
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [isOpen, viewMode, activeStepIdx, replayNonce, hasVectorStrokes, strokes]);

  // Setup freehand annotation canvas resolution & resize
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = boardContainerRef.current;
    if (!canvas || !container || !isOpen || viewMode !== "canvas") return;

    const resizeCanvas = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.scale(dpr, dpr);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        drawingContextRef.current = ctx;
      }
    };

    resizeCanvas();
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(container);

    return () => ro.disconnect();
  }, [isOpen, isFullscreen, viewMode]);

  // Freehand drawing handlers for Boss annotations
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !drawingContextRef.current) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    const ctx = drawingContextRef.current;
    ctx.beginPath();
    ctx.moveTo(x, y);

    if (currentTool === "eraser") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = brushSize * 4;
    } else if (currentTool === "highlighter") {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = `${brushColor}55`;
      ctx.lineWidth = brushSize * 3;
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = brushColor;
      ctx.lineWidth = brushSize;
    }

    setIsDrawing(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !drawingContextRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    const ctx = drawingContextRef.current;
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing || !drawingContextRef.current) return;
    drawingContextRef.current.closePath();
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = drawingContextRef.current;
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  // Export PNG including AI SVG drawing + user freehand ink
  const handleExportPNG = async () => {
    const container = boardContainerRef.current;
    const canvas = canvasRef.current;
    const svgEl = svgLayerRef.current;
    if (!container) return;

    const dpr = 2;
    const w = container.clientWidth || 1000;
    const h = container.clientHeight || 600;
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = w * dpr;
    exportCanvas.height = h * dpr;
    const expCtx = exportCanvas.getContext("2d");
    if (!expCtx) return;

    expCtx.scale(dpr, dpr);
    expCtx.fillStyle = "#ffffff";
    expCtx.fillRect(0, 0, w, h);

    // Draw SVG vector strokes onto export canvas
    if (svgEl) {
      try {
        const clone = svgEl.cloneNode(true) as SVGSVGElement;
        clone.setAttribute("width", String(w));
        clone.setAttribute("height", String(h));
        // Ensure all paths are visible in exported snapshot
        clone.querySelectorAll("path").forEach((p) => {
          p.style.strokeDasharray = "none";
          p.style.strokeDashoffset = "0";
          p.style.opacity = "1";
        });
        clone.querySelectorAll("text").forEach((t) => {
          t.style.opacity = "1";
        });

        const serializer = new XMLSerializer();
        const svgStr = serializer.serializeToString(clone);
        const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(svgBlob);
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            expCtx.drawImage(img, 0, 0, w, h);
            URL.revokeObjectURL(url);
            resolve();
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve();
          };
          img.src = url;
        });
      } catch {}
    }

    if (canvas) {
      expCtx.drawImage(canvas, 0, 0, w, h);
    }

    // Header stamp
    expCtx.fillStyle = "rgba(15, 23, 42, 0.72)";
    expCtx.font = "bold 13px sans-serif";
    expCtx.fillText(`Speaky Whiteboard: ${session?.topic || "Drawing"}`, 16, 24);

    const dataUrl = exportCanvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `speaky_whiteboard_${(session?.topic || "drawing").replace(/\s+/g, "_").toLowerCase()}.png`;
    a.click();
  };

  // Direct drawing trigger from the whiteboard prompt input
  const handleDirectDraw = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || isGeneratingDrawing) return;

    setIsGeneratingDrawing(true);
    setDrawError(null);
    clearCanvas();

    try {
      const customApiKey =
        typeof localStorage !== "undefined"
          ? (localStorage.getItem("user_gemini_api_key") || localStorage.getItem("custom_gemini_api_key") || "").trim()
          : "";

      const res = await fetch("/api/whiteboard/draw", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(customApiKey ? { "x-gemini-api-key": customApiKey } : {}),
        },
        body: JSON.stringify({
          topic: clean,
          conceptSummary: clean,
          userRequest: clean,
          customApiKey,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.whiteboard) {
        throw new Error(data?.error || "Whiteboard drawing failed");
      }

      const nextSession: WhiteboardSession = data.whiteboard;
      try {
        localStorage.setItem("tune_active_whiteboard", JSON.stringify(nextSession));
      } catch {}
      onUpdateSession?.(nextSession);
      window.dispatchEvent(new CustomEvent("tune_whiteboard_updated", { detail: { whiteboard: nextSession } }));
      setDrawPromptInput("");
    } catch (err: any) {
      setDrawError(err?.message || "আঁকতে সমস্যা হয়েছে, আরেকবার চেষ্টা করুন।");
      // Fallback to asking live teacher if connected
      onAskTeacherPrompt?.(`Whiteboard e "${clean}" draw kore dekhao`);
    } finally {
      setIsGeneratingDrawing(false);
    }
  };

  if (!isOpen) return null;

  const totalSteps = session?.steps?.length || 1;

  // Legacy card renderer (only used if an older saved session has elements[] without strokes[])
  const renderElementCard = (el: WhiteboardElement, idx: number, isFlowView = false) => {
    if (el.type === "formula") {
      return (
        <div
          key={el.id || idx}
          className="px-4 py-3 rounded-2xl bg-slate-950 text-white border-2 border-amber-500/50 shadow-xl flex items-center justify-center gap-3 max-w-full"
        >
          <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 font-mono font-bold text-xs shrink-0">
            ƒ(x)
          </div>
          <div className="flex-1 min-w-0 overflow-x-auto py-0.5">
            <MathEquationRenderer formula={el.label} sublabel={el.sublabel} />
          </div>
        </div>
      );
    }

    if (el.type === "arrow") {
      return (
        <div
          key={el.id || idx}
          className="flex items-center justify-center gap-1 font-mono text-xs font-bold text-slate-800 bg-white/95 px-2.5 py-1 rounded-xl shadow-md border border-slate-200 shrink-0"
        >
          <span className="text-[11px] font-semibold text-slate-700">{el.label || "Flow"}</span>
          <ArrowRight className="w-4 h-4 text-indigo-600 stroke-[2.5]" />
        </div>
      );
    }

    if (el.type === "badge") {
      return (
        <div
          key={el.id || idx}
          className="px-3.5 py-1.5 rounded-full text-xs font-extrabold font-mono shadow-md border-2 flex items-center justify-center gap-1.5 mx-auto"
          style={{
            borderColor: el.color || "#d97706",
            backgroundColor: el.bgColor || "#fef3c7",
            color: el.color || "#b45309",
          }}
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
          <span>{el.label}</span>
        </div>
      );
    }

    return (
      <div
        key={el.id || idx}
        className="px-4 py-3 rounded-2xl border-2 shadow-lg flex flex-col items-center justify-center text-center"
        style={{
          borderColor: el.color || "#2563eb",
          backgroundColor: el.bgColor || "#eff6ff",
          color: el.color || "#1e40af",
          minWidth: isFlowView ? "100%" : "130px",
        }}
      >
        <span className="text-xs sm:text-sm font-extrabold tracking-tight">{el.label}</span>
        {el.sublabel && <span className="text-[10px] sm:text-xs opacity-85 font-mono font-semibold mt-0.5">{el.sublabel}</span>}
        {el.details && <span className="text-[10px] opacity-90 mt-1 leading-snug font-sans bg-white/70 px-2 py-0.5 rounded-lg">{el.details}</span>}
      </div>
    );
  };

  return (
    <AnimatePresence>
      <div
        id="tune-teacher-whiteboard-overlay"
        className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-3 md:p-4 bg-black/90 backdrop-blur-xl"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className={`flex flex-col bg-[#111319] border border-white/15 rounded-[28px] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden transition-all duration-300 ${
            isFullscreen ? "w-full h-full rounded-none" : "w-full max-w-[97vw] lg:max-w-6xl xl:max-w-7xl h-[94vh] max-h-[960px]"
          }`}
        >
          {/* 1. TOP HEADER */}
          <div className="flex items-center justify-between px-3.5 sm:px-5 py-2.5 sm:py-3 bg-[#171922] border-b border-white/10 text-white shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-gradient-to-tr from-indigo-600 to-blue-500 flex items-center justify-center text-white shadow-md shrink-0">
                <PencilRuler className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-xs sm:text-sm font-bold text-white tracking-wide truncate">
                    {session?.topic || "Speaky Live Vector Whiteboard"}
                  </h2>
                  {isGeneratingDrawing ? (
                    <span className="px-2 py-0.5 bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 text-[9px] font-mono rounded-full font-bold flex items-center gap-1 shrink-0">
                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                      Sketching...
                    </span>
                  ) : isTeacherAnimating ? (
                    <span className="px-2 py-0.5 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[9px] font-mono rounded-full font-bold flex items-center gap-1 shrink-0">
                      <PenTool className="w-2.5 h-2.5" />
                      Drawing Live
                    </span>
                  ) : isLiveSyncEnabled && activePointer ? (
                    <span className="px-2 py-0.5 bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9px] font-mono rounded-full font-bold flex items-center gap-1 shrink-0">
                      <Radio className="w-2.5 h-2.5 animate-pulse" />
                      {isAiSpeaking ? "Explaining & Pointing" : "Pointer Active"}
                    </span>
                  ) : null}
                </div>
                <p className="text-[10px] sm:text-[11px] text-white/60 truncate max-w-[220px] sm:max-w-lg">
                  {session?.conceptSummary || "যেকোনো ছবি, জ্যামিতি, গ্রাফ বা ডায়াগ্রাম রিয়েল-টাইমে এঁকে ও পয়েন্টার দিয়ে বুঝিয়ে দেওয়া হচ্ছে"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsLiveSyncEnabled((prev) => !prev)}
                className={`px-2 py-1.5 rounded-xl text-xs font-mono flex items-center gap-1 transition cursor-pointer border ${
                  isLiveSyncEnabled
                    ? "bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/40 text-rose-200"
                    : "bg-white/5 hover:bg-white/10 border-white/10 text-white/60"
                }`}
                title="Toggle Real-Time Voice & Laser Pointer Sync"
              >
                <Radio className={`w-3.5 h-3.5 ${isLiveSyncEnabled ? "text-rose-400" : "text-white/50"}`} />
                <span className="hidden md:inline">{isLiveSyncEnabled ? "Live Sync" : "Manual"}</span>
              </button>

              {isTeacherAnimating && (
                <button
                  type="button"
                  onClick={finishDrawingImmediately}
                  className="px-2 py-1.5 bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-200 rounded-xl text-xs font-mono flex items-center gap-1 transition cursor-pointer"
                  title="Finish drawing immediately"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Instant</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setViewMode((prev) => (prev === "flow" ? "canvas" : "flow"))}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-mono font-medium flex items-center gap-1 transition cursor-pointer border ${
                  viewMode === "flow"
                    ? "bg-indigo-600 text-white border-indigo-500 shadow-sm"
                    : "bg-white/5 hover:bg-white/10 text-white/75 border-white/10"
                }`}
                title={viewMode === "flow" ? "Switch to Drawing Canvas" : "Switch to Step Notes"}
              >
                {viewMode === "flow" ? <PencilRuler className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{viewMode === "flow" ? "Board" : "Notes"}</span>
              </button>

              <button
                id="whiteboard-replay-anim-btn"
                type="button"
                onClick={() => setReplayNonce((n) => n + 1)}
                className="p-1.5 sm:px-2.5 sm:py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 text-white/75 hover:text-white rounded-xl text-xs font-mono flex items-center gap-1 transition cursor-pointer"
                title="Redraw stroke by stroke"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Redraw</span>
              </button>

              <button
                id="whiteboard-export-btn"
                type="button"
                onClick={handleExportPNG}
                className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 text-white/75 hover:text-white rounded-xl text-xs font-mono transition cursor-pointer"
                title="Export PNG"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>

              <button
                id="whiteboard-fullscreen-btn"
                type="button"
                onClick={() => setIsFullscreen(!isFullscreen)}
                className="p-1.5 sm:p-2 hover:bg-white/10 text-white/60 hover:text-white rounded-xl transition cursor-pointer"
                title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>

              <button
                id="whiteboard-close-btn"
                type="button"
                onClick={onClose}
                className="p-1.5 sm:p-2 hover:bg-red-500/20 text-white/60 hover:text-red-400 rounded-xl transition cursor-pointer"
                title="Close Whiteboard"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 2. STEP NAVIGATOR */}
          {totalSteps > 1 && (
            <div className="flex items-center gap-2 px-3 sm:px-5 py-1.5 bg-[#14161e] border-b border-white/5 overflow-x-auto scrollbar-thin shrink-0">
              <span className="text-[10px] font-mono text-indigo-300 font-bold uppercase tracking-wider shrink-0 flex items-center gap-1">
                <Layers className="w-3 h-3 text-indigo-400" /> Steps:
              </span>
              <div className="flex items-center gap-1.5 min-w-0">
                {(session?.steps || []).map((step, idx) => {
                  const isActive = idx === activeStepIdx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setActiveStepIdx(idx);
                        setReplayNonce((n) => n + 1);
                        if (session && onUpdateSession) {
                          onUpdateSession({ ...session, activeStepIndex: idx });
                        }
                      }}
                      className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-medium flex items-center gap-1 transition shrink-0 cursor-pointer ${
                        isActive
                          ? "bg-indigo-600 text-white shadow-sm"
                          : "bg-white/5 hover:bg-white/10 text-white/60 hover:text-white border border-white/5"
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-black/30 flex items-center justify-center text-[9px] font-bold">
                        {idx + 1}
                      </span>
                      {step.stageTag && (
                        <span className="text-[9px] px-1 py-0.2 rounded bg-white/10 text-indigo-200 hidden sm:inline">
                          {step.stageTag}
                        </span>
                      )}
                      <span className="truncate max-w-[140px]">{step.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. MAIN WHITEBOARD SURFACE */}
          {viewMode === "flow" ? (
            <div className="flex-1 bg-white overflow-y-auto p-4 sm:p-6 select-none">
              <div className="max-w-2xl mx-auto flex flex-col gap-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-200 flex-wrap">
                  <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg text-[11px] font-mono font-bold">
                    Step {currentStep?.stepNumber || activeStepIdx + 1}
                  </span>
                  {currentStep?.stageTag && (
                    <span className="px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold">
                      {currentStep.stageTag}
                    </span>
                  )}
                  <h3 className="text-sm sm:text-base font-bold text-slate-800">{currentStep?.title}</h3>
                </div>
                {currentStep?.whatItIs && (
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs sm:text-sm text-slate-800">
                    <span className="font-bold text-blue-700 block mb-0.5">এটা আসলে কী (What it is):</span>
                    {currentStep.whatItIs}
                  </div>
                )}
                {currentStep?.whatToDo && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-slate-800">
                    <span className="font-bold text-emerald-700 block mb-0.5">কী করতে হবে (What to do):</span>
                    {currentStep.whatToDo}
                  </div>
                )}
                <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  {currentStep?.explanation}
                </p>
                {Array.isArray(currentStep?.detailedGuide) && currentStep.detailedGuide.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1.5">
                    <span className="text-xs font-bold text-indigo-800 uppercase tracking-wide block">
                      ধাপে ধাপে নির্দেশিকা (Step-by-Step Breakdown):
                    </span>
                    <ol className="list-decimal list-inside space-y-1 text-xs sm:text-sm text-slate-800">
                      {currentStep.detailedGuide.map((item, gIdx) => (
                        <li key={gIdx} className="leading-relaxed">{item}</li>
                      ))}
                    </ol>
                  </div>
                )}
                {currentStep?.elements && currentStep.elements.length > 0 && (
                  <div className="flex flex-col gap-2.5 pt-1">
                    {currentStep.elements.map((el, i) => renderElementCard(el, i, true))}
                  </div>
                )}
                {strokes.filter((s) => s.kind === "text" || s.kind === "formula").length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {strokes
                      .filter((s) => s.kind === "text" || s.kind === "formula")
                      .map((s, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs border border-slate-700"
                        >
                          {s.text}
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 bg-[#0b0d13] flex items-center justify-center p-2 sm:p-4 overflow-hidden relative">
              {/* Aspect-Locked 5:3 Whiteboard Frame so Vector Strokes, Pen Nib & User Ink Align 1:1 on Every Device */}
              <div
                ref={boardContainerRef}
                className="relative w-full h-full max-w-full max-h-full aspect-[5/3] bg-white rounded-2xl shadow-[0_12px_45px_rgba(0,0,0,0.6)] border border-slate-200 overflow-hidden select-none cursor-crosshair"
                style={{
                  backgroundImage: "radial-gradient(circle, #cbd5e1 1.15px, transparent 1.15px)",
                  backgroundSize: "24px 24px",
                }}
              >
                {/* Step Title Stamp (top-left on board) */}
                {currentStep?.title && (
                  <div className="absolute top-2.5 left-3 z-15 pointer-events-none flex items-center gap-1.5 bg-white/85 backdrop-blur-sm px-2.5 py-1 rounded-lg border border-slate-200/80 shadow-xs">
                    <span className="px-1.5 py-0.2 bg-indigo-100 text-indigo-800 rounded text-[10px] font-mono font-bold">
                      Step {currentStep.stepNumber || activeStepIdx + 1}
                    </span>
                    <span className="text-[11px] sm:text-xs font-bold text-slate-800 truncate max-w-[200px] sm:max-w-md">
                      {currentStep.title}
                    </span>
                  </div>
                )}

                {/* REAL VECTOR STROKE ENGINE SVG (viewBox 0 0 1000 600) */}
                {hasVectorStrokes ? (
                  <svg
                    ref={svgLayerRef}
                    viewBox="0 0 1000 600"
                    preserveAspectRatio="xMidYMid meet"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    <defs>
                      <filter id="wb-focus-glow" x="-30%" y="-30%" width="160%" height="160%">
                        <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#f43f5e" floodOpacity="0.65" />
                      </filter>
                    </defs>
                    {strokes.map((stroke, idx) => {
                      const isPointerShowing = !isTeacherAnimating && isLiveSyncEnabled && Boolean(activePointer);
                      const isStrokeFocused = isPointerShowing && activeHighlightSet.has(idx);
                      const dimUnfocused = isPointerShowing && activeHighlightSet.size > 0 && !isStrokeFocused;

                      if (stroke.kind === "text" || stroke.kind === "formula") {
                        const tx = clampNum(stroke.x, 500, 30, 970);
                        const ty = clampNum(stroke.y, 300, 30, 580);
                        const isFormula = stroke.kind === "formula";
                        return (
                          <text
                            key={`${replayNonce}_${idx}`}
                            ref={(el) => {
                              textRefs.current[idx] = el;
                            }}
                            x={tx}
                            y={ty}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fill={isStrokeFocused ? "#e11d48" : (stroke.color || (isFormula ? "#7c3aed" : "#0f172a"))}
                            fontSize={clampNum(stroke.fontSize, isFormula ? 26 : 19, 12, 44)}
                            fontWeight={isFormula || isStrokeFocused ? "800" : "700"}
                            fontFamily={isFormula ? "ui-monospace, SFMono-Regular, Menlo, monospace" : "system-ui, -apple-system, sans-serif"}
                            filter={isStrokeFocused ? "url(#wb-focus-glow)" : undefined}
                            style={{
                              opacity: isTeacherAnimating ? 0 : (dimUnfocused ? 0.62 : 1),
                              transition: "opacity 0.28s ease, fill 0.25s ease"
                            }}
                          >
                            {stroke.text || ""}
                          </text>
                        );
                      }

                      const pathD = strokeToSvgPath(stroke);
                      if (!pathD) return null;

                      const hasFill = Boolean(stroke.fill && stroke.fill !== "none");
                      const baseWidth = clampNum(stroke.strokeWidth, 3.2, 1, 14);
                      return (
                        <path
                          key={`${replayNonce}_${idx}`}
                          ref={(el) => {
                            pathRefs.current[idx] = el;
                          }}
                          d={pathD}
                          stroke={isStrokeFocused ? "#e11d48" : (stroke.color || "#0f172a")}
                          strokeWidth={isStrokeFocused ? baseWidth + 1.6 : baseWidth}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray={stroke.dashed ? "10 8" : undefined}
                          fill={hasFill ? stroke.fill : "none"}
                          filter={isStrokeFocused ? "url(#wb-focus-glow)" : undefined}
                          style={{
                            fillOpacity: 0,
                            opacity: dimUnfocused ? 0.62 : 1,
                            transition: "fill-opacity 0.28s ease, opacity 0.28s ease, stroke 0.25s ease"
                          }}
                        />
                      );
                    })}
                  </svg>
                ) : currentStep?.elements && currentStep.elements.length > 0 ? (
                  /* Backwards-compatible legacy element fallback */
                  <div className="absolute inset-0 pointer-events-none p-6">
                    {currentStep.elements.map((el, i) => (
                      <div
                        key={el.id || i}
                        style={{
                          left: `${Math.max(12, Math.min(88, el.x))}%`,
                          top: `${Math.max(15, Math.min(85, el.y))}%`,
                          transform: "translate(-50%, -50%)",
                        }}
                        className="absolute max-w-[80%]"
                      >
                        {renderElementCard(el, i, false)}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                    <GraduationCap className="w-10 h-10 mb-2 opacity-40 text-indigo-500" />
                    <p className="text-xs font-medium">হোয়াইটবোর্ডে যেকোনো কিছু আঁকতে নিচে লিখুন বা বলুন...</p>
                  </div>
                )}

                {/* REAL INK-TIP TRACKED PEN MARKER (Literally touches the exact active stroke point) */}
                <div
                  ref={penMarkerRef}
                  className="absolute z-20 pointer-events-none -translate-x-[2px] -translate-y-[26px]"
                  style={{ opacity: 0, left: "50%", top: "50%" }}
                >
                  <div className="flex items-center gap-1">
                    <div className="w-7 h-7 rounded-full bg-indigo-600 text-white shadow-lg ring-2 ring-white flex items-center justify-center -rotate-12">
                      <PenTool className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </div>

                {/* YOUTUBE-CLASS ANIMATED TEACHING LASER POINTER & SPOTLIGHT OVERLAY */}
                {!isTeacherAnimating && isLiveSyncEnabled && activePointer && (
                  <motion.div
                    initial={false}
                    animate={{
                      left: `${(activePointer.x / 1000) * 100}%`,
                      top: `${(activePointer.y / 600) * 100}%`,
                    }}
                    transition={{ type: "spring", stiffness: 120, damping: 18, mass: 0.8 }}
                    className="absolute z-25 pointer-events-none -translate-x-1/2 -translate-y-1/2"
                  >
                    {/* Spotlight / Circle Highlight Ring */}
                    {(activePointer.action === "circle" || activePointer.action === "spotlight") && (
                      <motion.div
                        animate={{ scale: [0.95, 1.06, 0.95], opacity: [0.75, 1, 0.75] }}
                        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                        style={{
                          width: `${Math.max(70, activePointer.radius * 1.65)}px`,
                          height: `${Math.max(70, activePointer.radius * 1.65)}px`,
                        }}
                        className="rounded-full border-2 border-dashed border-rose-500/80 bg-rose-500/8 shadow-[0_0_24px_rgba(244,63,94,0.22)] flex items-center justify-center"
                      />
                    )}

                    {/* Underline Beam Effect */}
                    {activePointer.action === "underline" && (
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.45, ease: "easeOut" }}
                        className="w-36 h-1.5 rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-indigo-500 shadow-[0_0_12px_rgba(244,63,94,0.75)] mt-8"
                      />
                    )}

                    {/* Glowing Laser Core + Teacher Pointer Wand */}
                    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
                      <span className="absolute w-8 h-8 rounded-full bg-rose-500/35 animate-ping" />
                      <span className="w-3.5 h-3.5 rounded-full bg-rose-500 ring-2 ring-white shadow-[0_0_16px_4px_rgba(244,63,94,0.85)]" />
                      <div className="absolute left-2.5 top-2.5 text-slate-900 drop-shadow-[0_2px_4px_rgba(255,255,255,0.95)]">
                        <MousePointer2 className="w-5 h-5 fill-rose-500 text-white stroke-[2]" />
                      </div>
                    </div>

                    {/* Floating Edge-Safe Callout Tag */}
                    {activePointer.label && (
                      <motion.div
                        key={activePointer.label}
                        initial={{ opacity: 0, y: 4, scale: 0.94 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: 0.22 }}
                        className={`absolute whitespace-nowrap px-2.5 py-1 rounded-xl bg-slate-950/92 text-white border border-rose-400/50 shadow-xl backdrop-blur-md text-[11px] font-semibold flex items-center gap-1.5 ${
                          activePointer.y > 410 ? "bottom-full mb-5" : "top-full mt-5"
                        } ${
                          activePointer.x < 210
                            ? "left-0"
                            : activePointer.x > 790
                            ? "right-0"
                            : "left-1/2 -translate-x-1/2"
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse shrink-0" />
                        <span className="max-w-[200px] truncate">{activePointer.label}</span>
                      </motion.div>
                    )}
                  </motion.div>
                )}

                {/* Loading overlay while generating a new vector sketch */}
                {isGeneratingDrawing && (
                  <div className="absolute inset-0 z-30 bg-white/75 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-slate-700">
                    <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
                    <span className="text-xs font-mono font-bold">ভেক্টর ড্রয়িং ও পয়েন্টার তৈরি হচ্ছে...</span>
                  </div>
                )}

                {/* User Freehand Annotation Canvas Layer */}
                <canvas
                  ref={canvasRef}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                  className="absolute inset-0 w-full h-full z-10 touch-none"
                />
              </div>
            </div>
          )}

          {/* 4. TEACHER EXPLANATION, LASER POINTER CHECKPOINTS & DIRECT DRAW BAR */}
          <div className="bg-[#14161e] px-3.5 sm:px-5 py-2.5 border-t border-white/10 shrink-0 space-y-2">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2 flex-1 min-w-0">
                <div className="p-1.5 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0 mt-0.5">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[9px] font-mono font-bold text-indigo-300 uppercase tracking-wider">
                      Speaky Classroom Guide:
                    </span>
                    {currentStep?.stageTag && (
                      <span className="px-1.5 py-0.2 rounded bg-indigo-500/25 border border-indigo-400/40 text-indigo-200 text-[9px] font-bold">
                        {currentStep.stageTag}
                      </span>
                    )}
                    {!isTeacherAnimating && activePointer?.label && (
                      <span className="px-1.5 py-0.2 rounded bg-rose-500/20 border border-rose-400/30 text-rose-300 text-[9px] font-mono font-bold truncate max-w-[180px]">
                        Focus: {activePointer.label}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-white/95 leading-relaxed font-sans mt-0.5 line-clamp-3 sm:line-clamp-none">
                    {drawError ||
                      (!isTeacherAnimating && activePointer?.caption ? activePointer.caption : null) ||
                      currentStep?.explanation ||
                      "যেকোনো ছবি, জ্যামিতিক চিত্র, বা ডায়াগ্রাম আঁকতে বলুন অথবা নিচে লিখুন।"}
                  </p>
                  {Array.isArray(currentStep?.detailedGuide) && currentStep.detailedGuide.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {currentStep.detailedGuide.slice(0, 4).map((stepLine, gIdx) => (
                        <span
                          key={gIdx}
                          className="text-[10px] sm:text-[11px] bg-white/5 border border-white/10 text-slate-200 px-2 py-0.5 rounded-lg leading-snug"
                        >
                          <strong className="text-indigo-300">{gIdx + 1}.</strong> {stepLine}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {totalSteps > 1 && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={activeStepIdx <= 0}
                    onClick={() => {
                      const prev = Math.max(0, activeStepIdx - 1);
                      setActiveStepIdx(prev);
                      setReplayNonce((n) => n + 1);
                      if (session && onUpdateSession) onUpdateSession({ ...session, activeStepIndex: prev });
                    }}
                    className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none text-white transition cursor-pointer border border-white/10"
                    title="Previous Step"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-mono text-white/60 px-1">
                    {activeStepIdx + 1}/{totalSteps}
                  </span>
                  <button
                    type="button"
                    disabled={activeStepIdx >= totalSteps - 1}
                    onClick={() => {
                      const next = Math.min(totalSteps - 1, activeStepIdx + 1);
                      setActiveStepIdx(next);
                      setReplayNonce((n) => n + 1);
                      if (session && onUpdateSession) onUpdateSession({ ...session, activeStepIndex: next });
                    }}
                    className="p-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-30 disabled:pointer-events-none text-white transition cursor-pointer shadow-sm"
                    title="Next Step"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {teachingBeats.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-thin pt-0.5">
                <span className="text-[10px] font-mono text-rose-300/90 font-bold uppercase tracking-wider shrink-0 flex items-center gap-1">
                  <MousePointer2 className="w-3 h-3 text-rose-400" /> Pointer:
                </span>
                {teachingBeats.map((beat, bIdx) => {
                  const isFocused = !customPointer && bIdx === activeBeatIdx;
                  return (
                    <button
                      key={bIdx}
                      type="button"
                      onClick={() => {
                        setCustomPointer(null);
                        setActiveBeatIdx(bIdx);
                        if (isTeacherAnimating) finishDrawingImmediately();
                      }}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-mono transition shrink-0 cursor-pointer border ${
                        isFocused
                          ? "bg-rose-500/20 border-rose-400/50 text-rose-200 font-bold"
                          : "bg-white/5 hover:bg-white/10 border-white/10 text-white/65 hover:text-white"
                      }`}
                      title={beat.narrationCue}
                    >
                      {bIdx + 1}. {beat.title}
                    </button>
                  );
                })}
                {onAskTeacherPrompt && activePointer?.label && (
                  <button
                    type="button"
                    onClick={() =>
                      onAskTeacherPrompt(
                        `Whiteboard e "${session?.topic || ""}" er "${activePointer.label}" ongsho ta ektu aro bhalo kore bujhao to`
                      )
                    }
                    className="ml-auto px-2 py-0.5 rounded-lg text-[10px] font-mono bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 shrink-0 cursor-pointer transition"
                    title="Ask Speaky to explain this highlighted part live"
                  >
                    Ask This
                  </button>
                )}
              </div>
            )}

            {/* Direct Draw Prompt Input + Quick Drawing Chips */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1.5 border-t border-white/5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleDirectDraw(drawPromptInput);
                }}
                className="flex items-center gap-1.5 flex-1 bg-white/5 border border-white/10 focus-within:border-indigo-400/50 rounded-xl px-2.5 py-1"
              >
                <PenTool className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <input
                  type="text"
                  value={drawPromptInput}
                  onChange={(e) => setDrawPromptInput(e.target.value)}
                  placeholder="কী আঁকবেন লিখুন... (যেমন: ঘর ও গাছ, ফুল, মানব হৃদপিণ্ড, Sine Wave, Pythagoras)"
                  className="bg-transparent text-xs text-white placeholder-white/40 flex-1 focus:outline-none py-0.5"
                />
                <button
                  type="submit"
                  disabled={!drawPromptInput.trim() || isGeneratingDrawing}
                  className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg text-[11px] font-mono font-bold flex items-center gap-1 transition cursor-pointer shrink-0"
                >
                  {isGeneratingDrawing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                  <span>Draw</span>
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-1">
                {[
                  { label: "🏠 ঘর ও সূর্য", topic: "Village house with roof, door, windows, tree and sun" },
                  { label: "🌸 ফুল", topic: "Blooming flower with stem and leaves" },
                  { label: "📐 Pythagoras", topic: "Pythagoras Theorem a^2 + b^2 = c^2 right triangle proof" },
                  { label: "❤️ Human Heart", topic: "Human Heart anatomy with chambers and vessels" },
                ].map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={isGeneratingDrawing}
                    onClick={() => handleDirectDraw(chip.topic)}
                    className="px-2 py-1 bg-white/5 hover:bg-indigo-500/20 border border-white/10 hover:border-indigo-400/40 rounded-lg text-[10px] text-white/80 hover:text-white transition cursor-pointer font-sans"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 5. USER FREEHAND ANNOTATION TOOLBAR */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-5 py-2 bg-[#111319] border-t border-white/10 text-white shrink-0">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentTool("pen")}
                className={`px-2.5 py-1 rounded-xl text-xs font-mono font-medium flex items-center gap-1 transition cursor-pointer ${
                  currentTool === "pen" ? "bg-indigo-600 text-white shadow-sm" : "hover:bg-white/10 text-white/70"
                }`}
              >
                <PenTool className="w-3 h-3" />
                <span>Pen</span>
              </button>

              <button
                type="button"
                onClick={() => setCurrentTool("highlighter")}
                className={`px-2.5 py-1 rounded-xl text-xs font-mono font-medium flex items-center gap-1 transition cursor-pointer ${
                  currentTool === "highlighter" ? "bg-indigo-600 text-white shadow-sm" : "hover:bg-white/10 text-white/70"
                }`}
              >
                <Highlighter className="w-3 h-3" />
                <span className="hidden sm:inline">Highlighter</span>
              </button>

              <button
                type="button"
                onClick={() => setCurrentTool("eraser")}
                className={`px-2.5 py-1 rounded-xl text-xs font-mono font-medium flex items-center gap-1 transition cursor-pointer ${
                  currentTool === "eraser" ? "bg-indigo-600 text-white shadow-sm" : "hover:bg-white/10 text-white/70"
                }`}
              >
                <Eraser className="w-3 h-3" />
                <span className="hidden sm:inline">Eraser</span>
              </button>

              <button
                type="button"
                onClick={clearCanvas}
                className="p-1.5 hover:bg-red-500/20 text-white/50 hover:text-red-400 rounded-xl transition cursor-pointer ml-1"
                title="Clear My Ink Annotations"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {COLOR_PALETTE.slice(0, 5).map((c) => {
                const isSelected = brushColor === c.value && currentTool !== "eraser";
                return (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => {
                      setBrushColor(c.value);
                      if (currentTool === "eraser") setCurrentTool("pen");
                    }}
                    className={`w-5 h-5 rounded-full border-2 transition cursor-pointer ${
                      isSelected ? "scale-115 border-white shadow-sm ring-1 ring-indigo-500" : "border-transparent opacity-80"
                    }`}
                    style={{ backgroundColor: c.value }}
                    title={c.name}
                  />
                );
              })}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default TeacherWhiteboardModal;
