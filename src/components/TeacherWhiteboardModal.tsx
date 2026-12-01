import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Maximize2,
  Minimize2,
  Download,
  Trash2,
  PenTool,
  Highlighter,
  Eraser,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  Send,
  FastForward,
  Loader2,
  MousePointer2,
  Pause,
  Play,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Hand,
  Square,
  Circle as CircleIcon,
  Minus,
  MoveUpRight,
  Plus,
  Check
} from "lucide-react";
import {
  WhiteboardSession,
  WhiteboardLessonStep,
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

type BoardTool =
  | "select"
  | "pen"
  | "highlighter"
  | "eraser"
  | "line"
  | "arrow"
  | "rect"
  | "circle"
  | "hand";

const MARKER_COLORS = [
  { name: "Black Marker", value: "#0f172a" },
  { name: "Blue Marker", value: "#1d4ed8" },
  { name: "Red Marker", value: "#dc2626" },
  { name: "Green Marker", value: "#15803d" },
  { name: "Purple Marker", value: "#6d28d9" },
  { name: "Amber Marker", value: "#d97706" },
];

const clampNum = (v: number | undefined, fallback: number, min: number, max: number) => {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
};

/**
 * Splits text into visual graphemes so Bengali conjuncts/vowel signs (যুক্তবর্ণ/কার)
 * animate cleanly character-by-character without ever breaking mid-cluster.
 */
function splitGraphemes(text: string): string[] {
  const input = String(text || "");
  if (!input) return [];
  try {
    const Seg = (Intl as any)?.Segmenter;
    if (typeof Seg === "function") {
      const segmenter = new Seg("bn", { granularity: "grapheme" });
      return Array.from(segmenter.segment(input), (s: any) => s.segment);
    }
  } catch {}
  return Array.from(input);
}

function evaluateMathFnClient(fnExpr: string, x: number): number {
  const expr = (fnExpr || "sin(x)").toLowerCase().trim();
  if (expr.includes("cos")) return Math.cos(x);
  if (expr.includes("sin")) return Math.sin(x);
  if (expr.includes("x^2") || expr.includes("x²") || expr.includes("parabola")) return 0.25 * x * x;
  if (expr.includes("x^3") || expr.includes("x³")) return 0.08 * x * x * x;
  if (expr.includes("exp") || expr.includes("e^x")) return Math.exp(0.45 * x) - 1;
  if (expr.includes("damped")) return Math.exp(-0.22 * Math.max(0, x)) * Math.sin(2.5 * x);
  if (expr.includes("linear") || expr.includes("2x+1")) return 0.6 * x + 0.5;
  if (expr.includes("sqrt")) return x >= 0 ? Math.sqrt(x) : 0;
  return Math.sin(x);
}

/**
 * Converts ANY STEM / Math / Circuit / Geometric WhiteboardStroke into an SVG path `d`
 * inside the 1000 x 600 whiteboard coordinate space.
 */
function strokeToSvgPath(stroke: WhiteboardStroke): string | null {
  switch (stroke.kind) {
    case "path":
    case "curve": {
      const d = (stroke.d || "").trim();
      if (d.length > 0) return d;
      if (Array.isArray(stroke.points) && stroke.points.length >= 2) {
        return stroke.points
          .map((pt, i) => `${i === 0 ? "M" : "L"} ${clampNum(pt.x, 500, 10, 990)} ${clampNum(pt.y, 300, 10, 590)}`)
          .join(" ");
      }
      return null;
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
    case "rect":
    case "node_box": {
      const x = clampNum(stroke.x, 200, 10, 960);
      const y = clampNum(stroke.y, 150, 10, 560);
      const w = clampNum(stroke.width, 160, 8, 920);
      const h = clampNum(stroke.height, 100, 8, 520);
      return `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
    }
    case "triangle": {
      const x1 = clampNum(stroke.x1, 300, 10, 990);
      const y1 = clampNum(stroke.y1, 420, 10, 590);
      const x2 = clampNum(stroke.x2, 600, 10, 990);
      const y2 = clampNum(stroke.y2, 420, 10, 590);
      const x3 = clampNum(stroke.x, 450, 10, 990);
      const y3 = clampNum(stroke.y, 180, 10, 590);
      return `M ${x1} ${y1} L ${x2} ${y2} L ${x3} ${y3} Z`;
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
    case "resistor": {
      const x1 = clampNum(stroke.x1, 300, 15, 985);
      const y1 = clampNum(stroke.y1, 200, 15, 585);
      const x2 = clampNum(stroke.x2, 460, 15, 985);
      const y2 = clampNum(stroke.y2, 200, 15, 585);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(10, Math.hypot(dx, dy));
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const lead = len * 0.22;
      const bodyLen = len - 2 * lead;
      const peaks = 6;
      const amp = 12;
      const pts: string[] = [`M ${x1.toFixed(1)} ${y1.toFixed(1)}`];
      pts.push(`L ${(x1 + ux * lead).toFixed(1)} ${(y1 + uy * lead).toFixed(1)}`);
      for (let i = 0; i < peaks; i++) {
        const dist = lead + ((i + 0.5) / peaks) * bodyLen;
        const sign = i % 2 === 0 ? 1 : -1;
        pts.push(`L ${(x1 + ux * dist + nx * amp * sign).toFixed(1)} ${(y1 + uy * dist + ny * amp * sign).toFixed(1)}`);
      }
      pts.push(`L ${(x1 + ux * (len - lead)).toFixed(1)} ${(y1 + uy * (len - lead)).toFixed(1)}`);
      pts.push(`L ${x2.toFixed(1)} ${y2.toFixed(1)}`);
      return pts.join(" ");
    }
    case "capacitor": {
      const x1 = clampNum(stroke.x1, 300, 15, 985);
      const y1 = clampNum(stroke.y1, 200, 15, 585);
      const x2 = clampNum(stroke.x2, 420, 15, 985);
      const y2 = clampNum(stroke.y2, 200, 15, 585);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(10, Math.hypot(dx, dy));
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const mid = len / 2;
      const gap = 8;
      const plate = 20;
      const p1x = x1 + ux * (mid - gap);
      const p1y = y1 + uy * (mid - gap);
      const p2x = x1 + ux * (mid + gap);
      const p2y = y1 + uy * (mid + gap);
      return [
        `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${p1x.toFixed(1)} ${p1y.toFixed(1)}`,
        `M ${(p1x + nx * plate).toFixed(1)} ${(p1y + ny * plate).toFixed(1)} L ${(p1x - nx * plate).toFixed(1)} ${(p1y - ny * plate).toFixed(1)}`,
        `M ${(p2x + nx * plate).toFixed(1)} ${(p2y + ny * plate).toFixed(1)} L ${(p2x - nx * plate).toFixed(1)} ${(p2y - ny * plate).toFixed(1)}`,
        `M ${p2x.toFixed(1)} ${p2y.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`
      ].join(" ");
    }
    case "inductor": {
      const x1 = clampNum(stroke.x1, 330, 15, 985);
      const y1 = clampNum(stroke.y1, 215, 15, 585);
      const x2 = clampNum(stroke.x2, 330, 15, 985);
      const y2 = clampNum(stroke.y2, 375, 15, 585);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(20, Math.hypot(dx, dy));
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const turns = clampNum(stroke.turns, 5, 3, 9);
      const lead = len * 0.12;
      const coilLen = len - 2 * lead;
      const step = coilLen / turns;
      const arcH = Math.min(20, step * 0.72);
      const parts: string[] = [
        `M ${x1.toFixed(1)} ${y1.toFixed(1)}`,
        `L ${(x1 + ux * lead).toFixed(1)} ${(y1 + uy * lead).toFixed(1)}`
      ];
      for (let i = 0; i < turns; i++) {
        const sDist = lead + i * step;
        const mDist = sDist + step * 0.5;
        const eDist = sDist + step;
        const cx = x1 + ux * mDist + nx * arcH;
        const cy = y1 + uy * mDist + ny * arcH;
        const ex = x1 + ux * eDist;
        const ey = y1 + uy * eDist;
        parts.push(`Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`);
      }
      parts.push(`L ${x2.toFixed(1)} ${y2.toFixed(1)}`);
      return parts.join(" ");
    }
    case "battery": {
      const x1 = clampNum(stroke.x1, 180, 15, 985);
      const y1 = clampNum(stroke.y1, 380, 15, 585);
      const x2 = clampNum(stroke.x2, 180, 15, 985);
      const y2 = clampNum(stroke.y2, 180, 15, 585);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(20, Math.hypot(dx, dy));
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const mid = len / 2;
      const plates = [
        { pos: mid - 12, half: 11 },
        { pos: mid - 4, half: 22 },
        { pos: mid + 4, half: 11 },
        { pos: mid + 12, half: 22 }
      ];
      const dParts: string[] = [
        `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${(x1 + ux * (mid - 12)).toFixed(1)} ${(y1 + uy * (mid - 12)).toFixed(1)}`
      ];
      plates.forEach((p) => {
        const cx = x1 + ux * p.pos;
        const cy = y1 + uy * p.pos;
        dParts.push(`M ${(cx + nx * p.half).toFixed(1)} ${(cy + ny * p.half).toFixed(1)} L ${(cx - nx * p.half).toFixed(1)} ${(cy - ny * p.half).toFixed(1)}`);
      });
      dParts.push(`M ${(x1 + ux * (mid + 12)).toFixed(1)} ${(y1 + uy * (mid + 12)).toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`);
      return dParts.join(" ");
    }
    case "voltage_source": {
      const x1 = clampNum(stroke.x1, 150, 15, 985);
      const y1 = clampNum(stroke.y1, 375, 15, 585);
      const x2 = clampNum(stroke.x2, 150, 15, 985);
      const y2 = clampNum(stroke.y2, 215, 15, 585);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(30, Math.hypot(dx, dy));
      const ux = dx / len;
      const uy = dy / len;
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      const r = Math.min(28, len * 0.25);
      const leadEnd1x = cx - ux * r;
      const leadEnd1y = cy - uy * r;
      const leadStart2x = cx + ux * r;
      const leadStart2y = cy + uy * r;
      return [
        `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${leadEnd1x.toFixed(1)} ${leadEnd1y.toFixed(1)}`,
        `M ${(cx - r).toFixed(1)} ${cy.toFixed(1)} A ${r} ${r} 0 1 0 ${(cx + r).toFixed(1)} ${cy.toFixed(1)} A ${r} ${r} 0 1 0 ${(cx - r).toFixed(1)} ${cy.toFixed(1)} Z`,
        `M ${(cx - r * 0.55).toFixed(1)} ${cy.toFixed(1)} Q ${(cx - r * 0.25).toFixed(1)} ${(cy - r * 0.45).toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)} T ${(cx + r * 0.55).toFixed(1)} ${cy.toFixed(1)}`,
        `M ${leadStart2x.toFixed(1)} ${leadStart2y.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`
      ].join(" ");
    }
    case "ground": {
      const gx = clampNum(stroke.x, 180, 20, 980);
      const gy = clampNum(stroke.y, 430, 20, 560);
      return [
        `M ${gx - 20} ${gy} L ${gx + 20} ${gy}`,
        `M ${gx - 13} ${gy + 8} L ${gx + 13} ${gy + 8}`,
        `M ${gx - 6} ${gy + 16} L ${gx + 6} ${gy + 16}`
      ].join(" ");
    }
    case "switch": {
      const x1 = clampNum(stroke.x1, 330, 15, 985);
      const y1 = clampNum(stroke.y1, 170, 15, 585);
      const x2 = clampNum(stroke.x2, 470, 15, 985);
      const y2 = clampNum(stroke.y2, 170, 15, 585);
      const mx1 = x1 + (x2 - x1) * 0.25;
      const my1 = y1 + (y2 - y1) * 0.25;
      const mx2 = x1 + (x2 - x1) * 0.75;
      const my2 = y1 + (y2 - y1) * 0.75;
      return [
        `M ${x1} ${y1} L ${mx1.toFixed(1)} ${my1.toFixed(1)}`,
        `M ${mx1.toFixed(1)} ${my1.toFixed(1)} L ${mx2.toFixed(1)} ${(my2 - 14).toFixed(1)}`,
        `M ${mx2.toFixed(1)} ${my2.toFixed(1)} L ${x2} ${y2}`
      ].join(" ");
    }
    case "diode": {
      const x1 = clampNum(stroke.x1, 320, 15, 985);
      const y1 = clampNum(stroke.y1, 250, 15, 585);
      const x2 = clampNum(stroke.x2, 460, 15, 985);
      const y2 = clampNum(stroke.y2, 250, 15, 585);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(20, Math.hypot(dx, dy));
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const p1 = len * 0.36;
      const p2 = len * 0.64;
      const ax = x1 + ux * p1;
      const ay = y1 + uy * p1;
      const bx = x1 + ux * p2;
      const by = y1 + uy * p2;
      return [
        `M ${x1} ${y1} L ${ax.toFixed(1)} ${ay.toFixed(1)}`,
        `M ${(ax + nx * 14).toFixed(1)} ${(ay + ny * 14).toFixed(1)} L ${bx.toFixed(1)} ${by.toFixed(1)} L ${(ax - nx * 14).toFixed(1)} ${(ay - ny * 14).toFixed(1)} Z`,
        `M ${(bx + nx * 15).toFixed(1)} ${(by + ny * 15).toFixed(1)} L ${(bx - nx * 15).toFixed(1)} ${(by - ny * 15).toFixed(1)}`,
        `M ${bx.toFixed(1)} ${by.toFixed(1)} L ${x2} ${y2}`
      ].join(" ");
    }
    case "transformer_core": {
      const x = clampNum(stroke.x, 350, 20, 900);
      const y = clampNum(stroke.y, 150, 20, 500);
      const w = clampNum(stroke.width, 300, 60, 700);
      const h = clampNum(stroke.height, 290, 60, 480);
      const pad = 42;
      return [
        `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`,
        `M ${x + pad} ${y + pad} L ${x + w - pad} ${y + pad} L ${x + w - pad} ${y + h - pad} L ${x + pad} ${y + h - pad} Z`,
        `M ${x + w / 2 - 4} ${y} L ${x + w / 2 - 4} ${y + pad}`,
        `M ${x + w / 2 + 4} ${y + h - pad} L ${x + w / 2 + 4} ${y + h}`
      ].join(" ");
    }
    case "grid_axes": {
      const x = clampNum(stroke.x, 130, 20, 900);
      const y = clampNum(stroke.y, 120, 20, 500);
      const w = clampNum(stroke.width, 740, 80, 900);
      const h = clampNum(stroke.height, 340, 80, 480);
      const xMin = typeof stroke.xMin === "number" ? stroke.xMin : 0;
      const xMax = typeof stroke.xMax === "number" ? stroke.xMax : 6.28;
      const yMin = typeof stroke.yMin === "number" ? stroke.yMin : -1.2;
      const yMax = typeof stroke.yMax === "number" ? stroke.yMax : 1.2;

      const xZeroNorm = xMin <= 0 && xMax >= 0 ? (0 - xMin) / Math.max(0.0001, xMax - xMin) : 0;
      const yZeroNorm = yMin <= 0 && yMax >= 0 ? (0 - yMin) / Math.max(0.0001, yMax - yMin) : 0.5;
      const yAxisX = x + xZeroNorm * w;
      const xAxisY = y + h - yZeroNorm * h;

      const parts = [
        `M ${x} ${xAxisY.toFixed(1)} L ${(x + w).toFixed(1)} ${xAxisY.toFixed(1)}`,
        `M ${(x + w - 9).toFixed(1)} ${(xAxisY - 5).toFixed(1)} L ${(x + w).toFixed(1)} ${xAxisY.toFixed(1)} L ${(x + w - 9).toFixed(1)} ${(xAxisY + 5).toFixed(1)}`,
        `M ${yAxisX.toFixed(1)} ${(y + h).toFixed(1)} L ${yAxisX.toFixed(1)} ${y}`,
        `M ${(yAxisX - 5).toFixed(1)} ${y + 9} L ${yAxisX.toFixed(1)} ${y} L ${(yAxisX + 5).toFixed(1)} ${y + 9}`
      ];
      for (let i = 1; i <= 5; i++) {
        const tx = x + (i / 6) * w;
        parts.push(`M ${tx.toFixed(1)} ${(xAxisY - 5).toFixed(1)} L ${tx.toFixed(1)} ${(xAxisY + 5).toFixed(1)}`);
      }
      for (let j = 1; j <= 3; j++) {
        const ty = y + (j / 4) * h;
        parts.push(`M ${(yAxisX - 5).toFixed(1)} ${ty.toFixed(1)} L ${(yAxisX + 5).toFixed(1)} ${ty.toFixed(1)}`);
      }
      return parts.join(" ");
    }
    case "function_plot": {
      const x = clampNum(stroke.x, 130, 20, 900);
      const y = clampNum(stroke.y, 120, 20, 500);
      const w = clampNum(stroke.width, 740, 80, 900);
      const h = clampNum(stroke.height, 340, 80, 480);
      const xMin = typeof stroke.xMin === "number" ? stroke.xMin : 0;
      const xMax = typeof stroke.xMax === "number" ? stroke.xMax : 2 * Math.PI;
      const yMin = typeof stroke.yMin === "number" ? stroke.yMin : -1.3;
      const yMax = typeof stroke.yMax === "number" ? stroke.yMax : 1.3;
      const samples = 90;
      const pts: string[] = [];
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const xVal = xMin + t * (xMax - xMin);
        const yVal = Math.max(yMin, Math.min(yMax, evaluateMathFnClient(stroke.fn || "sin(x)", xVal)));
        const px = x + t * w;
        const yNorm = (yVal - yMin) / Math.max(0.0001, yMax - yMin);
        const py = y + h - yNorm * h;
        pts.push(`${i === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`);
      }
      return pts.join(" ");
    }
    default:
      return null;
  }
}

function getComponentLabelCoords(stroke: WhiteboardStroke): { x: number; y: number } | null {
  if (!stroke.label || stroke.kind === "text" || stroke.kind === "formula" || stroke.kind === "grid_axes") return null;
  if ((stroke.kind === "node_box" || stroke.kind === "rect") && stroke.x !== undefined && stroke.y !== undefined) {
    return {
      x: stroke.x + (stroke.width || 140) / 2,
      y: stroke.y + (stroke.height || 60) / 2
    };
  }
  if (stroke.x1 !== undefined && stroke.x2 !== undefined && stroke.y1 !== undefined && stroke.y2 !== undefined) {
    const mx = (stroke.x1 + stroke.x2) / 2;
    const my = (stroke.y1 + stroke.y2) / 2;
    const isVertical = Math.abs(stroke.y2 - stroke.y1) > Math.abs(stroke.x2 - stroke.x1);
    if (isVertical && stroke.kind === "inductor") {
      return {
        x: clampNum(mx, mx, 60, 940),
        y: clampNum(Math.max(stroke.y1, stroke.y2) + 24, my, 30, 575)
      };
    }
    const xOffset = mx >= 880 ? -52 : mx < 300 ? -56 : 52;
    return {
      x: isVertical ? clampNum(mx + xOffset, mx, 55, 945) : clampNum(mx, mx, 55, 945),
      y: isVertical ? my : clampNum(my - 26, my, 30, 575)
    };
  }
  if (stroke.x !== undefined && stroke.y !== undefined) {
    return { x: clampNum(stroke.x, 500, 55, 945), y: clampNum(stroke.y - 18, 300, 30, 575) };
  }
  return null;
}

function getStrokeCenter(stroke: WhiteboardStroke): { x: number; y: number } {
  if (stroke.x1 !== undefined && stroke.x2 !== undefined && stroke.y1 !== undefined && stroke.y2 !== undefined) {
    return { x: (stroke.x1 + stroke.x2) / 2, y: (stroke.y1 + stroke.y2) / 2 };
  }
  if (stroke.cx !== undefined && stroke.cy !== undefined) {
    return { x: stroke.cx, y: stroke.cy };
  }
  if (stroke.x !== undefined && stroke.y !== undefined) {
    return {
      x: stroke.x + (stroke.width ? stroke.width / 2 : 0),
      y: stroke.y + (stroke.height ? stroke.height / 2 : 0)
    };
  }
  return { x: 500, y: 300 };
}

function translateStroke(stroke: WhiteboardStroke, dx: number, dy: number): WhiteboardStroke {
  const next = { ...stroke };
  if (typeof next.x === "number") next.x = clampNum(next.x + dx, next.x, 15, 975);
  if (typeof next.y === "number") next.y = clampNum(next.y + dy, next.y, 15, 575);
  if (typeof next.x1 === "number") next.x1 = clampNum(next.x1 + dx, next.x1, 15, 975);
  if (typeof next.y1 === "number") next.y1 = clampNum(next.y1 + dy, next.y1, 15, 575);
  if (typeof next.x2 === "number") next.x2 = clampNum(next.x2 + dx, next.x2, 15, 975);
  if (typeof next.y2 === "number") next.y2 = clampNum(next.y2 + dy, next.y2, 15, 575);
  if (typeof next.cx === "number") next.cx = clampNum(next.cx + dx, next.cx, 25, 975);
  if (typeof next.cy === "number") next.cy = clampNum(next.cy + dy, next.cy, 25, 575);
  return next;
}

function scaleStroke(stroke: WhiteboardStroke, factor: number): WhiteboardStroke {
  const next = { ...stroke };
  if (typeof next.r === "number") next.r = clampNum(next.r * factor, next.r, 8, 260);
  if (typeof next.rx === "number") next.rx = clampNum(next.rx * factor, next.rx, 8, 380);
  if (typeof next.ry === "number") next.ry = clampNum(next.ry * factor, next.ry, 8, 250);
  if (typeof next.width === "number") next.width = clampNum(next.width * factor, next.width, 20, 900);
  if (typeof next.height === "number") next.height = clampNum(next.height * factor, next.height, 20, 500);
  if (typeof next.fontSize === "number") next.fontSize = clampNum(next.fontSize * factor, next.fontSize, 11, 48);
  if (next.x1 !== undefined && next.x2 !== undefined && next.y1 !== undefined && next.y2 !== undefined) {
    const mx = (next.x1 + next.x2) / 2;
    const my = (next.y1 + next.y2) / 2;
    next.x1 = clampNum(mx + (next.x1 - mx) * factor, next.x1, 15, 985);
    next.x2 = clampNum(mx + (next.x2 - mx) * factor, next.x2, 15, 985);
    next.y1 = clampNum(my + (next.y1 - my) * factor, next.y1, 15, 585);
    next.y2 = clampNum(my + (next.y2 - my) * factor, next.y2, 15, 585);
  }
  return next;
}

interface HistorySnapshot {
  strokes: WhiteboardStroke[];
  canvasDataUrl: string | null;
}

export const TeacherWhiteboardModal: React.FC<TeacherWhiteboardModalProps> = ({
  session,
  isOpen,
  onClose,
  onAskTeacherPrompt,
  onUpdateSession,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [currentTool, setCurrentTool] = useState<BoardTool>("pen");
  const [brushColor, setBrushColor] = useState("#0f172a");
  const brushSize = 3.5;
  const [isDrawing, setIsDrawing] = useState(false);
  const [isTeacherAnimating, setIsTeacherAnimating] = useState(true);
  const [isAnimationPaused, setIsAnimationPaused] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);

  // Zoom & Pan state
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const isPanningRef = useRef(false);
  const panStartRef = useRef<{ x: number; y: number; origX: number; origY: number }>({ x: 0, y: 0, origX: 0, origY: 0 });

  // Editable strokes + Undo/Redo
  const [editableStrokes, setEditableStrokes] = useState<WhiteboardStroke[]>([]);
  const [selectedStrokeIdx, setSelectedStrokeIdx] = useState<number | null>(null);
  const [labelEditDraft, setLabelEditDraft] = useState<string>("");
  const undoStackRef = useRef<HistorySnapshot[]>([]);
  const redoStackRef = useRef<HistorySnapshot[]>([]);
  const [historyTick, setHistoryTick] = useState(0);

  // Geometric shape drag preview
  const shapeStartRef = useRef<{ x: number; y: number } | null>(null);
  const [previewShapeStroke, setPreviewShapeStroke] = useState<WhiteboardStroke | null>(null);
  const draggingElementRef = useRef<{ idx: number; lastX: number; lastY: number } | null>(null);

  // Direct board prompt
  const [drawPromptInput, setDrawPromptInput] = useState("");
  const [isGeneratingDrawing, setIsGeneratingDrawing] = useState(false);

  // Live voice synchronization state
  const [liveSpokenText, setLiveSpokenText] = useState("");
  const [activeBeatIdx, setActiveBeatIdx] = useState<number>(0);
  const [customPointer, setCustomPointer] = useState<WhiteboardPointerEvent | null>(null);
  const lastMatchedStepRef = useRef<number>(-1);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boardContainerRef = useRef<HTMLDivElement>(null);
  const svgLayerRef = useRef<SVGSVGElement>(null);
  const drawingContextRef = useRef<CanvasRenderingContext2D | null>(null);

  // Refs for progressive SVG drawing & character-by-character handwriting animation
  const pathRefs = useRef<Record<number, SVGPathElement | null>>({});
  const textRefs = useRef<Record<number, SVGTextElement | null>>({});
  const labelRefs = useRef<Record<number, SVGTextElement | null>>({});
  const penMarkerRef = useRef<HTMLDivElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const isPausedRef = useRef<boolean>(false);
  const elapsedAccumRef = useRef<number>(0);
  const lastFrameTsRef = useRef<number>(0);

  useEffect(() => {
    isPausedRef.current = isAnimationPaused;
  }, [isAnimationPaused]);

  const currentStep: WhiteboardLessonStep | undefined =
    session?.steps?.[activeStepIdx] || session?.steps?.[0];

  // Sync active step & editable strokes whenever session updates
  useEffect(() => {
    if (session) {
      const idx = Math.max(0, Math.min((session.steps?.length || 1) - 1, session.activeStepIndex || 0));
      setActiveStepIdx(idx);
      const stepStrokes = Array.isArray(session.steps?.[idx]?.strokes) ? session.steps[idx].strokes! : [];
      setEditableStrokes(stepStrokes.map((s) => ({ ...s })));
      setSelectedStrokeIdx(null);
      setActiveBeatIdx(0);
      setCustomPointer(null);
      setIsAnimationPaused(false);
      lastMatchedStepRef.current = -1;
      undoStackRef.current = [];
      redoStackRef.current = [];
      setHistoryTick((t) => t + 1);
      setReplayNonce((n) => n + 1);
    }
  }, [session?.id, session?.updatedAt]);

  useEffect(() => {
    if (!currentStep) return;
    const stepStrokes = Array.isArray(currentStep.strokes) ? currentStep.strokes : [];
    setEditableStrokes(stepStrokes.map((s) => ({ ...s })));
    setSelectedStrokeIdx(null);
  }, [activeStepIdx]);

  const strokes = editableStrokes;

  const teachingBeats: WhiteboardTeachingBeat[] = useMemo(() => {
    if (Array.isArray(currentStep?.teachingBeats) && currentStep.teachingBeats.length > 0) {
      return currentStep.teachingBeats;
    }
    return [];
  }, [currentStep]);

  const hasVectorStrokes = strokes.length > 0;

  const pushUndoSnapshot = useCallback((customStrokes?: WhiteboardStroke[]) => {
    const canvas = canvasRef.current;
    const snap: HistorySnapshot = {
      strokes: (customStrokes || editableStrokes).map((s) => ({ ...s })),
      canvasDataUrl: canvas ? canvas.toDataURL() : null
    };
    undoStackRef.current.push(snap);
    if (undoStackRef.current.length > 35) undoStackRef.current.shift();
    redoStackRef.current = [];
    setHistoryTick((t) => t + 1);
  }, [editableStrokes]);

  const restoreCanvasFromDataUrl = (dataUrl: string | null) => {
    const canvas = canvasRef.current;
    const ctx = drawingContextRef.current;
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (dataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        ctx.restore();
      };
      img.src = dataUrl;
    } else {
      ctx.restore();
    }
  };

  const handleUndo = useCallback(() => {
    if (undoStackRef.current.length === 0) return;
    const canvas = canvasRef.current;
    const currentSnap: HistorySnapshot = {
      strokes: editableStrokes.map((s) => ({ ...s })),
      canvasDataUrl: canvas ? canvas.toDataURL() : null
    };
    redoStackRef.current.push(currentSnap);
    const prev = undoStackRef.current.pop()!;
    setEditableStrokes(prev.strokes);
    restoreCanvasFromDataUrl(prev.canvasDataUrl);
    setSelectedStrokeIdx(null);
    setHistoryTick((t) => t + 1);
  }, [editableStrokes]);

  const handleRedo = useCallback(() => {
    if (redoStackRef.current.length === 0) return;
    const canvas = canvasRef.current;
    const currentSnap: HistorySnapshot = {
      strokes: editableStrokes.map((s) => ({ ...s })),
      canvasDataUrl: canvas ? canvas.toDataURL() : null
    };
    undoStackRef.current.push(currentSnap);
    const next = redoStackRef.current.pop()!;
    setEditableStrokes(next.strokes);
    restoreCanvasFromDataUrl(next.canvasDataUrl);
    setSelectedStrokeIdx(null);
    setHistoryTick((t) => t + 1);
  }, [editableStrokes]);

  // Complete all writing & strokes immediately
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
        textEl.textContent = stroke.text || "";
        textEl.style.opacity = "1";
      }
      const labelEl = labelRefs.current[idx];
      if (labelEl) {
        labelEl.textContent = stroke.label || "";
        labelEl.style.opacity = "1";
      }
    });
    if (penMarkerRef.current) {
      penMarkerRef.current.style.opacity = "0";
    }
    setIsTeacherAnimating(false);
    setIsAnimationPaused(false);
  }, [strokes]);

  const clearEntireBoard = useCallback(() => {
    pushUndoSnapshot();
    setEditableStrokes([]);
    setSelectedStrokeIdx(null);
    const canvas = canvasRef.current;
    const ctx = drawingContextRef.current;
    if (canvas && ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    setIsTeacherAnimating(false);
    setIsAnimationPaused(false);
  }, [pushUndoSnapshot]);

  // Listen to live speaking sync, pointer events, and voice modifyWhiteboard commands
  useEffect(() => {
    if (!isOpen) return;

    const handleOutputStream = (e: any) => {
      const txt = String(e?.detail?.text || "").trim();
      if (txt) setLiveSpokenText(txt);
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

    const handleModifyCommand = (e: any) => {
      const cmd = e?.detail?.command;
      if (!cmd || !cmd.operation) return;
      const op = String(cmd.operation).toLowerCase();

      if (op === "pause_drawing") {
        setIsAnimationPaused(true);
      } else if (op === "resume_drawing") {
        setIsAnimationPaused(false);
      } else if (op === "replay") {
        setIsAnimationPaused(false);
        setReplayNonce((n) => n + 1);
      } else if (op === "clear_board") {
        clearEntireBoard();
      } else if (op === "next_step" && session?.steps && activeStepIdx < session.steps.length - 1) {
        setActiveStepIdx((s) => s + 1);
        setReplayNonce((n) => n + 1);
      } else if (op === "prev_step" && activeStepIdx > 0) {
        setActiveStepIdx((s) => s - 1);
        setReplayNonce((n) => n + 1);
      } else if (op === "add_element") {
        pushUndoSnapshot();
        const kind = (cmd.kind || "rect") as any;
        const cx = clampNum(cmd.x, 500, 70, 930);
        const cy = clampNum(cmd.y, 300, 60, 540);
        const color = cmd.color || "#0f172a";
        const newStroke: WhiteboardStroke =
          kind === "text" || kind === "formula"
            ? { id: `voice_${Date.now()}`, kind, x: cx, y: cy, text: cmd.label || "Note", fontSize: 22, color }
            : kind === "circle"
              ? { id: `voice_${Date.now()}`, kind: "circle", cx, cy, r: 46, color, strokeWidth: 3 }
              : kind === "line" || kind === "arrow" || kind === "resistor" || kind === "capacitor" || kind === "inductor" || kind === "battery"
                ? { id: `voice_${Date.now()}`, kind, x1: cx - 70, y1: cy, x2: cx + 70, y2: cy, label: cmd.label, color, strokeWidth: 3 }
                : kind === "ground"
                  ? { id: `voice_${Date.now()}`, kind: "ground", x: cx, y: cy, color, strokeWidth: 3 }
                  : { id: `voice_${Date.now()}`, kind: "rect", x: cx - 70, y: cy - 40, width: 140, height: 80, label: cmd.label, color, fill: "rgba(29,78,216,0.05)", strokeWidth: 3 };
        setEditableStrokes((prev) => [...prev, newStroke]);
        setIsTeacherAnimating(false);
      } else if (op === "erase_element") {
        const needle = String(cmd.label || "").toLowerCase().trim();
        pushUndoSnapshot();
        setEditableStrokes((prev) => {
          if (!needle) return prev.slice(0, -1);
          const idxToRemove = prev.findIndex(
            (s) =>
              (s.text && s.text.toLowerCase().includes(needle)) ||
              (s.label && s.label.toLowerCase().includes(needle)) ||
              s.kind.toLowerCase() === needle
          );
          if (idxToRemove === -1) return prev;
          return prev.filter((_, i) => i !== idxToRemove);
        });
      } else if (op === "move_element") {
        const dx = Number(cmd.dx) || 0;
        const dy = Number(cmd.dy) || 0;
        const needle = String(cmd.label || "").toLowerCase().trim();
        pushUndoSnapshot();
        setEditableStrokes((prev) =>
          prev.map((s) => {
            const matches =
              !needle ||
              (s.text && s.text.toLowerCase().includes(needle)) ||
              (s.label && s.label.toLowerCase().includes(needle)) ||
              s.kind.toLowerCase() === needle;
            return matches ? translateStroke(s, dx, dy) : s;
          })
        );
      } else if (op === "update_label" && cmd.label) {
        pushUndoSnapshot();
        setEditableStrokes((prev) => {
          const targetIdx =
            selectedStrokeIdx !== null
              ? selectedStrokeIdx
              : [...prev].reverse().findIndex((s) => s.kind === "text" || s.kind === "formula" || s.label);
          const resolvedIdx = selectedStrokeIdx !== null ? selectedStrokeIdx : targetIdx >= 0 ? prev.length - 1 - targetIdx : -1;
          if (resolvedIdx < 0) return prev;
          return prev.map((s, i) =>
            i === resolvedIdx
              ? s.kind === "text" || s.kind === "formula"
                ? { ...s, text: cmd.label }
                : { ...s, label: cmd.label }
              : s
          );
        });
      }
    };

    window.addEventListener("tune_ai_output_stream", handleOutputStream);
    window.addEventListener("tune_whiteboard_pointer", handlePointerEvent);
    window.addEventListener("tune_whiteboard_modify", handleModifyCommand);
    return () => {
      window.removeEventListener("tune_ai_output_stream", handleOutputStream);
      window.removeEventListener("tune_whiteboard_pointer", handlePointerEvent);
      window.removeEventListener("tune_whiteboard_modify", handleModifyCommand);
    };
  }, [isOpen, session?.steps, activeStepIdx, selectedStrokeIdx, clearEntireBoard, pushUndoSnapshot]);

  // Keyword Semantic Matcher: advances step or subtle focus smoothly as Speaky speaks
  useEffect(() => {
    if (!isOpen || !liveSpokenText || !session?.steps) return;
    const recentTail = liveSpokenText.toLowerCase().slice(-140);
    const tokenize = (s: string) =>
      s
        .toLowerCase()
        .replace(/[()[\]{}.,!?।:;²³=+/\\-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3);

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
  }, [liveSpokenText, isOpen, teachingBeats, activeStepIdx, activeBeatIdx, session?.steps]);

  const activeHighlightSet = useMemo(() => {
    if (customPointer?.highlightStrokeIndices) {
      return new Set<number>(customPointer.highlightStrokeIndices);
    }
    const beat = teachingBeats[activeBeatIdx];
    return new Set<number>(beat?.highlightStrokeIndices || []);
  }, [customPointer, teachingBeats, activeBeatIdx]);

  /**
   * NATURAL HANDWRITING & PROGRESSIVE DRAWING ENGINE:
   * - Shapes, wires, graphs, and diagrams trace smoothly stroke by stroke along their SVG length
   * - Text & formulas write slowly character-by-character (grapheme-by-grapheme) while the marker nib tracks along the text
   * - Brief natural pauses between phases without cluttering the white board
   */
  useEffect(() => {
    if (!isOpen) return;
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    if (!hasVectorStrokes) {
      setIsTeacherAnimating(false);
      return;
    }

    setIsTeacherAnimating(true);
    elapsedAccumRef.current = 0;

    const initTimer = requestAnimationFrame(() => {
      type ScheduledItem = {
        idx: number;
        phaseIndex: number;
        isText: boolean;
        len: number;
        startMs: number;
        durationMs: number;
        textX: number;
        textY: number;
        textAlign: "left" | "center" | "right";
        fontSize: number;
        graphemes: string[];
        fullText: string;
        labelGraphemes: string[];
        fullLabel: string;
        fillColor: string;
      };

      const maxPhase = strokes.reduce((acc, s, idx) => {
        const p = typeof s.phaseIndex === "number" ? s.phaseIndex : Math.floor((idx / Math.max(1, strokes.length)) * 3);
        return Math.max(acc, p);
      }, 0);

      const schedule: ScheduledItem[] = [];
      const phasePauseWindows: { phaseIndex: number; startMs: number; endMs: number; beat?: WhiteboardTeachingBeat }[] = [];
      let cursorMs = 120;

      for (let phase = 0; phase <= maxPhase; phase++) {
        const phaseItems: number[] = [];
        strokes.forEach((st, idx) => {
          const p = typeof st.phaseIndex === "number" ? st.phaseIndex : Math.floor((idx / Math.max(1, strokes.length)) * 3);
          if (p === phase) phaseItems.push(idx);
        });
        if (phaseItems.length === 0) continue;

        phaseItems.forEach((idx) => {
          const stroke = strokes[idx];
          const isText = stroke.kind === "text" || stroke.kind === "formula";
          if (isText) {
            const fullText = String(stroke.text || "");
            const graphemes = splitGraphemes(fullText);
            const fontSize = clampNum(stroke.fontSize, stroke.kind === "formula" ? 24 : 18, 11, 46);
            const textEl = textRefs.current[idx];
            if (textEl) {
              textEl.textContent = "";
              textEl.style.opacity = "1";
            }
            const durationMs = Math.max(580, Math.min(2600, graphemes.length * 64));
            schedule.push({
              idx,
              phaseIndex: phase,
              isText: true,
              len: 0,
              startMs: cursorMs,
              durationMs,
              textX: clampNum(stroke.x, 500, 30, 960),
              textY: clampNum(stroke.y, 300, 30, 580),
              textAlign: (stroke.textAlign || "center") as "left" | "center" | "right",
              fontSize,
              graphemes,
              fullText,
              labelGraphemes: [],
              fullLabel: "",
              fillColor: "none",
            });
            cursorMs += durationMs + 140;
          } else {
            const pathEl = pathRefs.current[idx];
            const labelEl = labelRefs.current[idx];
            const fullLabel = String(stroke.label || "");
            const labelGraphemes = splitGraphemes(fullLabel);
            if (labelEl) {
              labelEl.textContent = "";
              labelEl.style.opacity = "1";
            }
            let len = 140;
            if (pathEl) {
              try {
                len = Math.max(2, pathEl.getTotalLength());
              } catch {
                len = 140;
              }
              pathEl.style.strokeDasharray = `${len} ${len}`;
              pathEl.style.strokeDashoffset = `${len}`;
              pathEl.style.fillOpacity = "0";
              pathEl.style.opacity = "1";
            }
            const labelBonusMs = labelGraphemes.length > 0 ? Math.min(900, labelGraphemes.length * 52) : 0;
            const drawDurationMs = Math.max(360, Math.min(1150, len * 1.45));
            const durationMs = drawDurationMs + labelBonusMs;
            schedule.push({
              idx,
              phaseIndex: phase,
              isText: false,
              len,
              startMs: cursorMs,
              durationMs,
              textX: 500,
              textY: 300,
              textAlign: "center",
              fontSize: 15,
              graphemes: [],
              fullText: "",
              labelGraphemes,
              fullLabel,
              fillColor: stroke.fill && stroke.fill !== "none" ? stroke.fill : "none",
            });
            cursorMs += durationMs + 70;
          }
        });

        const matchingBeat = teachingBeats[phase] || teachingBeats[Math.min(phase, teachingBeats.length - 1)];
        const dwellMs = phase < maxPhase ? 950 : 350;
        phasePauseWindows.push({
          phaseIndex: phase,
          startMs: cursorMs,
          endMs: cursorMs + dwellMs,
          beat: matchingBeat
        });
        cursorMs += dwellMs;
      }

      const totalTimelineMs = Math.max(500, cursorMs);
      lastFrameTsRef.current = performance.now();
      let lastAppliedPhaseBeat = -1;

      const tick = (now: number) => {
        const dt = now - lastFrameTsRef.current;
        lastFrameTsRef.current = now;
        if (!isPausedRef.current) {
          elapsedAccumRef.current += Math.min(dt, 100);
        }
        const elapsed = elapsedAccumRef.current;

        let activePenX: number | null = null;
        let activePenY: number | null = null;

        for (const item of schedule) {
          if (elapsed < item.startMs) {
            if (item.isText) {
              const tEl = textRefs.current[item.idx];
              if (tEl && tEl.textContent !== "") tEl.textContent = "";
            } else {
              const pEl = pathRefs.current[item.idx];
              if (pEl) {
                pEl.style.strokeDashoffset = `${item.len}`;
                pEl.style.fillOpacity = "0";
              }
              const lEl = labelRefs.current[item.idx];
              if (lEl && lEl.textContent !== "") lEl.textContent = "";
            }
          } else if (elapsed >= item.startMs + item.durationMs) {
            if (item.isText) {
              const tEl = textRefs.current[item.idx];
              if (tEl && tEl.textContent !== item.fullText) {
                tEl.textContent = item.fullText;
              }
            } else {
              const pEl = pathRefs.current[item.idx];
              if (pEl) {
                pEl.style.strokeDashoffset = "0";
                pEl.style.fillOpacity = item.fillColor !== "none" ? "1" : "0";
              }
              const lEl = labelRefs.current[item.idx];
              if (lEl && item.fullLabel && lEl.textContent !== item.fullLabel) {
                lEl.textContent = item.fullLabel;
              }
            }
          } else {
            const localP = Math.max(0, Math.min(1, (elapsed - item.startMs) / item.durationMs));
            if (item.isText) {
              const tEl = textRefs.current[item.idx];
              const count = Math.max(1, Math.ceil(localP * Math.max(1, item.graphemes.length)));
              const sliceStr = item.graphemes.slice(0, count).join("");
              if (tEl) {
                if (tEl.textContent !== sliceStr) tEl.textContent = sliceStr;
                tEl.style.opacity = "1";
              }
              const estTotalWidth = Math.min(540, Math.max(60, item.graphemes.length * item.fontSize * 0.54));
              if (item.textAlign === "left") {
                activePenX = clampNum(item.textX + localP * estTotalWidth, item.textX, 30, 975);
              } else if (item.textAlign === "right") {
                activePenX = clampNum(item.textX - estTotalWidth + localP * estTotalWidth, item.textX, 30, 975);
              } else {
                activePenX = clampNum(item.textX - estTotalWidth / 2 + localP * estTotalWidth, item.textX, 30, 975);
              }
              activePenY = item.textY + 4;
            } else {
              const hasLabel = item.labelGraphemes.length > 0;
              const strokeFraction = hasLabel ? 0.68 : 1;
              const strokeP = Math.max(0, Math.min(1, localP / strokeFraction));
              const pEl = pathRefs.current[item.idx];
              if (pEl) {
                pEl.style.strokeDashoffset = `${item.len * (1 - strokeP)}`;
                if (strokeP >= 1) {
                  pEl.style.fillOpacity = item.fillColor !== "none" ? "1" : "0";
                }
                if (strokeP < 1) {
                  try {
                    const pt = pEl.getPointAtLength(strokeP * item.len);
                    activePenX = pt.x;
                    activePenY = pt.y;
                  } catch {}
                }
              }
              if (hasLabel && localP >= strokeFraction) {
                const lblP = (localP - strokeFraction) / (1 - strokeFraction);
                const lblCount = Math.max(1, Math.ceil(lblP * item.labelGraphemes.length));
                const lblSlice = item.labelGraphemes.slice(0, lblCount).join("");
                const lEl = labelRefs.current[item.idx];
                if (lEl && lEl.textContent !== lblSlice) {
                  lEl.textContent = lblSlice;
                }
                const lblPos = getComponentLabelCoords(strokes[item.idx]);
                if (lblPos) {
                  const lblW = Math.max(40, item.labelGraphemes.length * 8);
                  activePenX = lblPos.x - lblW / 2 + lblP * lblW;
                  activePenY = lblPos.y + 3;
                }
              }
            }
          }
        }

        const activePauseWin = phasePauseWindows.find((w) => elapsed >= w.startMs && elapsed < w.endMs);
        if (activePauseWin && activePauseWin.beat && lastAppliedPhaseBeat !== activePauseWin.phaseIndex) {
          lastAppliedPhaseBeat = activePauseWin.phaseIndex;
          setActiveBeatIdx(activePauseWin.beat.beatIndex);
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
          if (penMarkerRef.current) penMarkerRef.current.style.opacity = "0";
          setIsTeacherAnimating(false);
          setIsAnimationPaused(false);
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
  }, [isOpen, activeStepIdx, replayNonce, hasVectorStrokes]);

  // Setup freehand annotation canvas resolution & resize
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = boardContainerRef.current;
    if (!canvas || !container || !isOpen) return;

    const resizeCanvas = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const snapshot = canvas.width > 0 ? canvas.toDataURL() : null;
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
        if (snapshot) {
          const img = new Image();
          img.onload = () => {
            ctx.drawImage(img, 0, 0, rect.width, rect.height);
          };
          img.src = snapshot;
        }
      }
    };

    resizeCanvas();
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(container);
    return () => ro.disconnect();
  }, [isOpen, isFullscreen]);

  const getSvgCoords = (clientX: number, clientY: number) => {
    const el = boardContainerRef.current;
    if (!el) return { x: 500, y: 300 };
    const rect = el.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * 1000;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * 600;
    return { x: clampNum(x, 500, 10, 990), y: clampNum(y, 300, 10, 590) };
  };

  const handleBoardPointerDown = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;

    if (currentTool === "hand") {
      isPanningRef.current = true;
      panStartRef.current = { x: clientX, y: clientY, origX: panOffset.x, origY: panOffset.y };
      return;
    }

    const svgPt = getSvgCoords(clientX, clientY);

    if (currentTool === "select") {
      if (isTeacherAnimating) finishDrawingImmediately();
      let hitIdx: number | null = null;
      let bestDist = 72;
      strokes.forEach((st, idx) => {
        const c = getStrokeCenter(st);
        const dist = Math.hypot(svgPt.x - c.x, svgPt.y - c.y);
        if (dist < bestDist) {
          bestDist = dist;
          hitIdx = idx;
        }
      });
      setSelectedStrokeIdx(hitIdx);
      if (hitIdx !== null) {
        const sel = strokes[hitIdx];
        setLabelEditDraft(sel.text || sel.label || "");
        pushUndoSnapshot();
        draggingElementRef.current = { idx: hitIdx, lastX: svgPt.x, lastY: svgPt.y };
      }
      return;
    }

    if (currentTool === "rect" || currentTool === "circle" || currentTool === "line" || currentTool === "arrow") {
      if (isTeacherAnimating) finishDrawingImmediately();
      shapeStartRef.current = svgPt;
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas || !drawingContextRef.current) return;
    pushUndoSnapshot();

    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * (canvas.clientWidth || rect.width);
    const y = ((clientY - rect.top) / rect.height) * (canvas.clientHeight || rect.height);

    const ctx = drawingContextRef.current;
    ctx.beginPath();
    ctx.moveTo(x, y);

    if (currentTool === "eraser") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = brushSize * 4;
    } else if (currentTool === "highlighter") {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = `${brushColor}44`;
      ctx.lineWidth = brushSize * 3;
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = brushColor;
      ctx.lineWidth = brushSize;
    }
    setIsDrawing(true);
  };

  const handleBoardPointerMove = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;

    if (isPanningRef.current) {
      const dx = clientX - panStartRef.current.x;
      const dy = clientY - panStartRef.current.y;
      setPanOffset({ x: panStartRef.current.origX + dx, y: panStartRef.current.origY + dy });
      return;
    }

    const svgPt = getSvgCoords(clientX, clientY);

    if (draggingElementRef.current && currentTool === "select") {
      const { idx, lastX, lastY } = draggingElementRef.current;
      const dx = svgPt.x - lastX;
      const dy = svgPt.y - lastY;
      draggingElementRef.current.lastX = svgPt.x;
      draggingElementRef.current.lastY = svgPt.y;
      setEditableStrokes((prev) => prev.map((s, i) => (i === idx ? translateStroke(s, dx, dy) : s)));
      return;
    }

    if (shapeStartRef.current) {
      const st = shapeStartRef.current;
      if (currentTool === "line" || currentTool === "arrow") {
        setPreviewShapeStroke({
          id: "preview",
          kind: currentTool,
          x1: st.x,
          y1: st.y,
          x2: svgPt.x,
          y2: svgPt.y,
          color: brushColor,
          strokeWidth: brushSize
        });
      } else if (currentTool === "rect") {
        setPreviewShapeStroke({
          id: "preview",
          kind: "rect",
          x: Math.min(st.x, svgPt.x),
          y: Math.min(st.y, svgPt.y),
          width: Math.max(8, Math.abs(svgPt.x - st.x)),
          height: Math.max(8, Math.abs(svgPt.y - st.y)),
          color: brushColor,
          fill: "rgba(29,78,216,0.05)",
          strokeWidth: brushSize
        });
      } else if (currentTool === "circle") {
        const r = Math.max(6, Math.hypot(svgPt.x - st.x, svgPt.y - st.y));
        setPreviewShapeStroke({
          id: "preview",
          kind: "circle",
          cx: st.x,
          cy: st.y,
          r,
          color: brushColor,
          fill: "rgba(29,78,216,0.05)",
          strokeWidth: brushSize
        });
      }
      return;
    }

    if (!isDrawing || !drawingContextRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * (canvasRef.current.clientWidth || rect.width);
    const y = ((clientY - rect.top) / rect.height) * (canvasRef.current.clientHeight || rect.height);
    drawingContextRef.current.lineTo(x, y);
    drawingContextRef.current.stroke();
  };

  const handleBoardPointerUp = () => {
    if (isPanningRef.current) {
      isPanningRef.current = false;
      return;
    }
    if (draggingElementRef.current) {
      draggingElementRef.current = null;
      return;
    }
    if (shapeStartRef.current) {
      if (previewShapeStroke) {
        pushUndoSnapshot();
        const committed: WhiteboardStroke = {
          ...previewShapeStroke,
          id: `user_el_${Date.now()}`
        };
        setEditableStrokes((prev) => [...prev, committed]);
      }
      shapeStartRef.current = null;
      setPreviewShapeStroke(null);
      return;
    }
    if (!isDrawing || !drawingContextRef.current) return;
    drawingContextRef.current.closePath();
    setIsDrawing(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedStrokeIdx !== null && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        pushUndoSnapshot();
        setEditableStrokes((prev) => prev.filter((_, i) => i !== selectedStrokeIdx));
        setSelectedStrokeIdx(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, selectedStrokeIdx, handleUndo, handleRedo, pushUndoSnapshot]);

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

    if (svgEl) {
      try {
        const clone = svgEl.cloneNode(true) as SVGSVGElement;
        clone.setAttribute("width", String(w));
        clone.setAttribute("height", String(h));
        clone.querySelectorAll("path").forEach((p) => {
          p.style.strokeDasharray = "none";
          p.style.strokeDashoffset = "0";
          p.style.opacity = "1";
        });
        clone.querySelectorAll("text").forEach((t) => {
          t.style.opacity = "1";
          const full = t.getAttribute("data-full-text");
          if (full) {
            t.textContent = full;
          }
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

    const dataUrl = exportCanvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `whiteboard_${(session?.topic || "board").replace(/\s+/g, "_").toLowerCase()}.png`;
    a.click();
  };

  const handleDirectDraw = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || isGeneratingDrawing) return;

    setIsGeneratingDrawing(true);
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
    const canvas = canvasRef.current;
    const ctx = drawingContextRef.current;
    if (canvas && ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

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
    } catch {
      onAskTeacherPrompt?.(`Whiteboard e "${clean}" likhe o eke dekhao`);
    } finally {
      setIsGeneratingDrawing(false);
    }
  };

  if (!isOpen) return null;

  const totalSteps = session?.steps?.length || 1;
  const selectedStroke = selectedStrokeIdx !== null ? strokes[selectedStrokeIdx] : null;
  const canUndo = undoStackRef.current.length > 0 || historyTick < 0;
  const canRedo = redoStackRef.current.length > 0;

  return (
    <AnimatePresence>
      <div
        id="tune-teacher-whiteboard-overlay"
        className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/45 backdrop-blur-xs"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 10 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className={`flex flex-col bg-white text-slate-900 border border-slate-200/90 shadow-[0_24px_80px_rgba(15,23,42,0.22)] overflow-hidden transition-all duration-200 ${
            isFullscreen ? "w-full h-full rounded-none" : "w-full max-w-6xl h-[90vh] max-h-[860px] rounded-2xl"
          }`}
        >
          {/* 1. MINIMAL WHITEBOARD FRAME HEADER */}
          <div className="flex items-center justify-between gap-4 px-4 sm:px-5 h-12 bg-white border-b border-slate-200/80 shrink-0">
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate tracking-tight">
              {session?.topic || "Whiteboard"}
            </h2>

            <div className="flex items-center gap-1.5 shrink-0">
              {totalSteps > 1 && (
                <div className="flex items-center gap-1 mr-1 text-xs font-medium text-slate-600 tabular-nums">
                  <button
                    type="button"
                    disabled={activeStepIdx <= 0}
                    onClick={() => {
                      const prev = Math.max(0, activeStepIdx - 1);
                      setActiveStepIdx(prev);
                      setIsAnimationPaused(false);
                      setReplayNonce((n) => n + 1);
                      if (session && onUpdateSession) onUpdateSession({ ...session, activeStepIndex: prev });
                    }}
                    className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 text-slate-700 transition cursor-pointer"
                    title="Previous Page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-1 whitespace-nowrap">
                    {activeStepIdx + 1} / {totalSteps}
                  </span>
                  <button
                    type="button"
                    disabled={activeStepIdx >= totalSteps - 1}
                    onClick={() => {
                      const next = Math.min(totalSteps - 1, activeStepIdx + 1);
                      setActiveStepIdx(next);
                      setIsAnimationPaused(false);
                      setReplayNonce((n) => n + 1);
                      if (session && onUpdateSession) onUpdateSession({ ...session, activeStepIndex: next });
                    }}
                    className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 text-slate-700 transition cursor-pointer"
                    title="Next Page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {isTeacherAnimating && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsAnimationPaused((p) => !p)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                    title={isAnimationPaused ? "Resume" : "Pause"}
                  >
                    {isAnimationPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">{isAnimationPaused ? "Resume" : "Pause"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      finishDrawingImmediately();
                      setZoomScale(1);
                      setPanOffset({ x: 0, y: 0 });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                    title="Show Complete"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Skip</span>
                  </button>
                </>
              )}

              <button
                id="whiteboard-replay-anim-btn"
                type="button"
                onClick={() => {
                  setIsAnimationPaused(false);
                  setReplayNonce((n) => n + 1);
                }}
                className="p-1.5 sm:px-2.5 sm:py-1 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-slate-900 text-xs font-medium flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                title="Replay Writing"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Replay</span>
              </button>

              <button
                id="whiteboard-export-btn"
                type="button"
                onClick={handleExportPNG}
                className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-slate-900 text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0"
                title="Save Image"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save</span>
              </button>

              <button
                id="whiteboard-fullscreen-btn"
                type="button"
                onClick={() => setIsFullscreen(!isFullscreen)}
                className="p-1.5 hover:bg-slate-100 text-slate-600 hover:text-slate-900 rounded-lg transition cursor-pointer"
                title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>

              <button
                id="whiteboard-close-btn"
                type="button"
                onClick={onClose}
                className="p-1.5 hover:bg-red-50 text-slate-500 hover:text-red-600 rounded-lg transition cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 2. PURE WHITE WRITING & DRAWING SURFACE */}
          <div
            className="flex-1 bg-white flex items-center justify-center p-2 sm:p-4 overflow-hidden relative"
            onWheel={(e) => {
              if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
                const factor = e.deltaY < 0 ? 1.08 : 0.92;
                setZoomScale((z) => Math.max(0.65, Math.min(2.5, Number((z * factor).toFixed(2)))));
              }
            }}
          >
            <div
              ref={boardContainerRef}
              className={`relative w-full h-full max-w-full max-h-full aspect-[5/3] bg-white rounded-lg border border-slate-200/70 shadow-[inset_0_1px_6px_rgba(15,23,42,0.03)] overflow-hidden select-none ${
                currentTool === "hand" ? "cursor-grab active:cursor-grabbing" : currentTool === "select" ? "cursor-default" : "cursor-crosshair"
              }`}
              style={{
                transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomScale})`,
                transformOrigin: "center center",
              }}
            >
              {/* Selected Element Quick Edit Bar (Clean White Popover) */}
              {selectedStroke && selectedStrokeIdx !== null && (
                <div
                  className="absolute top-3 right-3 z-30 flex items-center gap-1.5 bg-white text-slate-900 px-2.5 py-1.5 rounded-xl border border-slate-200 shadow-lg"
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    type="text"
                    value={labelEditDraft}
                    onChange={(e) => setLabelEditDraft(e.target.value)}
                    placeholder="Edit text..."
                    className="w-32 bg-slate-50 text-xs px-2 py-1 rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      pushUndoSnapshot();
                      setEditableStrokes((prev) =>
                        prev.map((s, i) =>
                          i === selectedStrokeIdx
                            ? s.kind === "text" || s.kind === "formula"
                              ? { ...s, text: labelEditDraft }
                              : { ...s, label: labelEditDraft }
                            : s
                        )
                      );
                    }}
                    className="p-1.5 bg-slate-900 hover:bg-slate-800 rounded-lg text-white cursor-pointer"
                    title="Apply"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      pushUndoSnapshot();
                      setEditableStrokes((prev) => prev.map((s, i) => (i === selectedStrokeIdx ? scaleStroke(s, 1.15) : s)));
                    }}
                    className="p-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 cursor-pointer"
                    title="Larger"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      pushUndoSnapshot();
                      setEditableStrokes((prev) => prev.map((s, i) => (i === selectedStrokeIdx ? scaleStroke(s, 0.85) : s)));
                    }}
                    className="p-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 cursor-pointer"
                    title="Smaller"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      pushUndoSnapshot();
                      setEditableStrokes((prev) => prev.filter((_, i) => i !== selectedStrokeIdx));
                      setSelectedStrokeIdx(null);
                    }}
                    className="p-1.5 bg-red-50 hover:bg-red-100 rounded-lg text-red-600 cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* SVG VECTOR WRITING & DIAGRAM LAYER */}
              {hasVectorStrokes || previewShapeStroke ? (
                <svg
                  ref={svgLayerRef}
                  viewBox="0 0 1000 600"
                  preserveAspectRatio="xMidYMid meet"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {strokes.map((stroke, idx) => {
                    const isFocused = !isTeacherAnimating && activeHighlightSet.has(idx);
                    const isUserSelected = selectedStrokeIdx === idx;

                    if (stroke.kind === "text" || stroke.kind === "formula") {
                      const tx = clampNum(stroke.x, 500, 30, 970);
                      const ty = clampNum(stroke.y, 300, 30, 580);
                      const align = stroke.textAlign || "center";
                      const textAnchorVal = align === "left" ? "start" : align === "right" ? "end" : "middle";
                      const isFormula = stroke.kind === "formula";
                      return (
                        <text
                          key={`${replayNonce}_${idx}`}
                          ref={(el) => {
                            textRefs.current[idx] = el;
                          }}
                          x={tx}
                          y={ty}
                          textAnchor={textAnchorVal}
                          dominantBaseline="middle"
                          fill={isUserSelected ? "#1d4ed8" : isFocused ? "#dc2626" : (stroke.color || "#0f172a")}
                          fontSize={clampNum(stroke.fontSize, isFormula ? 24 : 19, 12, 46)}
                          fontWeight={isFormula ? "700" : "600"}
                          fontFamily={isFormula ? "'IBM Plex Mono', ui-monospace, monospace" : "'Plus Jakarta Sans', 'Noto Sans Bengali', system-ui, sans-serif"}
                          data-full-text={stroke.text || ""}
                          style={{ transition: "fill 0.2s ease" }}
                        >
                          {isTeacherAnimating ? "" : (stroke.text || "")}
                        </text>
                      );
                    }

                    const pathD = strokeToSvgPath(stroke);
                    if (!pathD) return null;

                    const hasFill = Boolean(stroke.fill && stroke.fill !== "none");
                    const baseWidth = clampNum(stroke.strokeWidth, 3.2, 1, 14);
                    const labelCoords = getComponentLabelCoords(stroke);

                    return (
                      <g key={`${replayNonce}_${idx}`}>
                        <path
                          ref={(el) => {
                            pathRefs.current[idx] = el;
                          }}
                          d={pathD}
                          stroke={isUserSelected ? "#1d4ed8" : isFocused ? "#dc2626" : (stroke.color || "#0f172a")}
                          strokeWidth={isUserSelected || isFocused ? baseWidth + 1.4 : baseWidth}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray={stroke.dashed ? "10 8" : undefined}
                          fill={hasFill ? stroke.fill : "none"}
                          style={{
                            fillOpacity: 0,
                            transition: "fill-opacity 0.25s ease, stroke 0.2s ease"
                          }}
                        />
                        {labelCoords && stroke.label && (
                          <text
                            ref={(el) => {
                              labelRefs.current[idx] = el;
                            }}
                            x={labelCoords.x}
                            y={labelCoords.y}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fill={stroke.color || "#0f172a"}
                            fontSize={14}
                            fontWeight="600"
                            fontFamily="'Plus Jakarta Sans', 'Noto Sans Bengali', system-ui, sans-serif"
                            data-full-text={stroke.label}
                          >
                            {isTeacherAnimating ? "" : stroke.label}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {previewShapeStroke && strokeToSvgPath(previewShapeStroke) && (
                    <path
                      d={strokeToSvgPath(previewShapeStroke)!}
                      stroke={previewShapeStroke.color || "#1d4ed8"}
                      strokeWidth={previewShapeStroke.strokeWidth || 3}
                      strokeDasharray="6 4"
                      fill={previewShapeStroke.fill || "none"}
                    />
                  )}
                </svg>
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400">
                  <p className="text-sm">বোর্ডে লিখতে বা আঁকতে নিচে টাইপ করুন অথবা কলম দিয়ে আঁকুন</p>
                </div>
              )}

              {/* CLEAN WHITEBOARD MARKER NIB FOLLOWING ACTIVE WRITING/DRAWING */}
              <div
                ref={penMarkerRef}
                className="absolute z-20 pointer-events-none -translate-x-[2px] -translate-y-[26px]"
                style={{ opacity: 0, left: "50%", top: "50%" }}
              >
                <div className="w-6 h-6 rounded-full bg-slate-900 text-white shadow-md ring-2 ring-white flex items-center justify-center -rotate-12">
                  <PenTool className="w-3 h-3" />
                </div>
              </div>

              {isGeneratingDrawing && (
                <div className="absolute inset-0 z-30 bg-white/80 flex items-center justify-center gap-2 text-slate-700">
                  <Loader2 className="w-5 h-5 animate-spin text-slate-800" />
                  <span className="text-sm font-medium">বোর্ডে তৈরি হচ্ছে...</span>
                </div>
              )}

              {/* FREEHAND DRY-ERASE INK & INTERACTION LAYER */}
              <canvas
                ref={canvasRef}
                onMouseDown={handleBoardPointerDown}
                onMouseMove={handleBoardPointerMove}
                onMouseUp={handleBoardPointerUp}
                onMouseLeave={handleBoardPointerUp}
                onTouchStart={handleBoardPointerDown}
                onTouchMove={handleBoardPointerMove}
                onTouchEnd={handleBoardPointerUp}
                className="absolute inset-0 w-full h-full z-10 touch-none"
              />
            </div>
          </div>

          {/* 3. CLEAN WHITEBOARD MARKER TRAY & PROMPT INPUT */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2.5 bg-slate-50/90 border-t border-slate-200/80 text-slate-800 shrink-0">
            <div className="flex flex-wrap items-center gap-1">
              {[
                { id: "pen" as BoardTool, icon: PenTool, label: "Pen" },
                { id: "highlighter" as BoardTool, icon: Highlighter, label: "Highlighter" },
                { id: "eraser" as BoardTool, icon: Eraser, label: "Eraser" },
                { id: "select" as BoardTool, icon: MousePointer2, label: "Select" },
                { id: "line" as BoardTool, icon: Minus, label: "Line" },
                { id: "arrow" as BoardTool, icon: MoveUpRight, label: "Arrow" },
                { id: "rect" as BoardTool, icon: Square, label: "Box" },
                { id: "circle" as BoardTool, icon: CircleIcon, label: "Circle" },
                { id: "hand" as BoardTool, icon: Hand, label: "Pan" },
              ].map((t) => {
                const Icon = t.icon;
                const active = currentTool === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCurrentTool(t.id)}
                    className={`p-1.5 sm:px-2 sm:py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? "bg-slate-900 text-white shadow-xs"
                        : "hover:bg-slate-200/70 text-slate-600 hover:text-slate-900"
                    }`}
                    title={t.label}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden lg:inline">{t.label}</span>
                  </button>
                );
              })}

              <div className="h-4 w-[1px] bg-slate-300 mx-1" />

              {/* Marker Color Swatches */}
              <div className="flex items-center gap-1.5 px-1">
                {MARKER_COLORS.map((c) => {
                  const isSelected = brushColor === c.value && currentTool !== "eraser";
                  return (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => {
                        setBrushColor(c.value);
                        if (selectedStrokeIdx !== null) {
                          pushUndoSnapshot();
                          setEditableStrokes((prev) =>
                            prev.map((s, i) => (i === selectedStrokeIdx ? { ...s, color: c.value } : s))
                          );
                        } else if (currentTool === "eraser") {
                          setCurrentTool("pen");
                        }
                      }}
                      className={`w-4 h-4 rounded-full transition cursor-pointer ${
                        isSelected ? "scale-115 ring-2 ring-offset-1 ring-slate-900" : "opacity-80 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: c.value }}
                      title={c.name}
                    />
                  );
                })}
              </div>

              <div className="h-4 w-[1px] bg-slate-300 mx-1" />

              <button
                type="button"
                disabled={!canUndo}
                onClick={handleUndo}
                className="p-1.5 hover:bg-slate-200/70 disabled:opacity-30 text-slate-700 rounded-lg transition cursor-pointer"
                title="Undo"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={handleRedo}
                className="p-1.5 hover:bg-slate-200/70 disabled:opacity-30 text-slate-700 rounded-lg transition cursor-pointer"
                title="Redo"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={clearEntireBoard}
                className="p-1.5 hover:bg-red-50 text-slate-600 hover:text-red-600 rounded-lg transition cursor-pointer"
                title="Clear Board"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>

              {/* Compact Zoom Controls */}
              <div className="hidden sm:flex items-center gap-0.5 ml-1 bg-white border border-slate-200 rounded-lg px-1 py-0.5 tabular-nums">
                <button
                  type="button"
                  onClick={() => setZoomScale((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                  className="p-1 hover:text-slate-900 text-slate-500 cursor-pointer"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoomScale(1);
                    setPanOffset({ x: 0, y: 0 });
                  }}
                  className="text-[11px] font-medium text-slate-700 px-1 cursor-pointer"
                  title="Reset View"
                >
                  {Math.round(zoomScale * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoomScale((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
                  className="p-1 hover:text-slate-900 text-slate-500 cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Clean Inline Prompt to Write/Draw on the Board */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleDirectDraw(drawPromptInput);
              }}
              className="flex items-center gap-1.5 w-full sm:w-auto sm:min-w-[260px] md:min-w-[300px] bg-white border border-slate-200 focus-within:border-slate-400 rounded-xl px-2.5 py-1"
            >
              <input
                type="text"
                value={drawPromptInput}
                onChange={(e) => setDrawPromptInput(e.target.value)}
                placeholder="বোর্ডে কী লিখবেন বা আঁকবেন..."
                className="bg-transparent text-xs text-slate-900 placeholder-slate-400 flex-1 focus:outline-none py-0.5"
              />
              <button
                type="submit"
                disabled={!drawPromptInput.trim() || isGeneratingDrawing}
                className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white rounded-lg text-xs font-medium flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                {isGeneratingDrawing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                <span>Write</span>
              </button>
            </form>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default TeacherWhiteboardModal;
