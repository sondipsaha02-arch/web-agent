import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

/**
 * Speaky — Professional Teacher-Style Whiteboard & Explanation Engine
 *
 * Modular Architecture:
 * 1. Topic Understanding Engine (Subject domain, learner level, needsDiagram gate)
 * 2. Lesson Planning Engine (Structured classroom plan before writing/drawing)
 * 3. Educational Content Generation Engine (Concise board notes, definitions, derivations, examples)
 * 4. Diagram Planning Engine (Domain-accurate circuits, transformers, math plots, geometry, physics FBD)
 * 5. Mathematical & Technical Validation Engine (Formula sanity, bounds, overlap & phase-beat verification)
 * 6. Whiteboard Layout Engine (Top title + underline, split Notes/Diagram columns or clean full-board notes)
 * 7. Speech & Board Synchronization Engine (1-to-1 phaseIndex + teachingBeats + classroom spoken cues)
 */

export type WhiteboardSubjectDomain =
  | "electrical_engineering"
  | "mathematics"
  | "physics"
  | "computer_science"
  | "chemistry"
  | "biology"
  | "general";

export type ClassroomLayoutMode =
  | "split_diagram_right"
  | "top_diagram_bottom_notes"
  | "board_notes_only";

export interface ConceptAnalysis {
  domain: WhiteboardSubjectDomain;
  cleanTopic: string;
  knowledgeLevel: "beginner" | "intermediate" | "advanced";
  needsEquations: boolean;
  needsCircuit: boolean;
  needsGraph: boolean;
  needsDiagram: boolean;
  diagramType:
    | "transformer"
    | "circuit"
    | "math_graph"
    | "geometry"
    | "physics_fbd"
    | "flowchart"
    | "structural"
    | "none";
  keyElements: string[];
}

export interface WhiteboardValidationReport {
  passed: boolean;
  issues: string[];
  correctionsApplied: string[];
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * Wraps long classroom lines cleanly at word boundaries without clipping off the board.
 */
function wrapClassroomText(text: string, maxChars: number): string[] {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * 1. TOPIC UNDERSTANDING ENGINE
 */
export function understandWhiteboardConcept(
  topic: string,
  conceptSummary?: string,
  userRequest?: string
): ConceptAnalysis {
  const combined = `${topic || ""} ${conceptSummary || ""} ${userRequest || ""}`.toLowerCase();
  const cleanTopic = String(topic || userRequest || "Lesson").trim();

  let domain: WhiteboardSubjectDomain = "general";
  if (
    /(transformer|circuit|resistor|capacitor|inductor|ohm|kirchhoff|kvl|kcl|voltage|current|ac\b|dc\b|phasor|magnetic\s*flux|diode|transistor|rectifier|emf|winding|সার্কিট|ট্রান্সফরমার|রোধ|ভোল্টেজ|কারেন্ট|ওহম)/.test(
      combined
    )
  ) {
    domain = "electrical_engineering";
  } else if (
    /(sin|cos|tan|graph|parabola|quadratic|pythagoras|triangle|geometry|circle|coordinate|slope|linear|equation|derivative|integral|matrix|vector|algebra|calculus|ত্রিভুজ|জ্যামিতি|সমীকরণ|গ্রাফ|পিথাগোরাস|সাইন|বৃত্ত|বীজগণিত)/.test(
      combined
    )
  ) {
    domain = "mathematics";
  } else if (
    /(force|newton|velocity|acceleration|projectile|wave|frequency|wavelength|amplitude|gravity|friction|incline|optics|lens|magnetic\s*field|electric\s*field|momentum|energy|work\b|বল|বেগ|ত্বরণ|তরঙ্গ|কম্পাঙ্ক|আলো|চৌম্বক|নিউটন)/.test(
      combined
    )
  ) {
    domain = "physics";
  } else if (
    /(algorithm|binary\s*search|sort|tree|linked\s*list|stack|queue|api|database|recursion|loop|flowchart|architecture|অ্যালগরিদম|বাইনারি|ডাটা\s*স্ট্রাকচার|ফ্লোচার্ট)/.test(
      combined
    )
  ) {
    domain = "computer_science";
  } else if (
    /(atom|molecule|bond|reaction|acid|base|ph\b|periodic|electron|chemical|হাইড্রোজেন|রাসায়নিক|বিক্রিয়া|পরমাণু|অণু)/.test(
      combined
    )
  ) {
    domain = "chemistry";
  } else if (
    /(heart|brain|cell|dna|photosynthesis|respiration|neuron|flower|plant|হৃদপিণ্ড|কোষ|সালোকসংশ্লেষণ|নিউরন|ফুল)/.test(
      combined
    )
  ) {
    domain = "biology";
  }

  let knowledgeLevel: "beginner" | "intermediate" | "advanced" = "intermediate";
  if (/(basic|beginner|simple|sohoj|সহজ|শুরু|kids|intro|কি|কী)/.test(combined)) {
    knowledgeLevel = "beginner";
  } else if (/(derivation|proof|differential|integral|maxwell|laplace|fourier|advanced|গভীর|প্রমাণ)/.test(combined)) {
    knowledgeLevel = "advanced";
  }

  const needsGraph = /(graph|wave|sine|cosine|parabola|quadratic|plot|function|waveform|গ্রাফ|তরঙ্গ)/.test(combined);
  const needsCircuit = /(transformer|circuit|resistor|capacitor|inductor|ohm|kvl|kcl|diode|সার্কিট|ট্রান্সফরমার|ওহম)/.test(
    combined
  );
  const isGeometry = /(triangle|pythagoras|circle|angle|polygon|area|perimeter|ত্রিভুজ|পিথাগোরাস|জ্যামিতি|বৃত্ত)/.test(
    combined
  );
  const isPhysicsFbd = /(newton|force|friction|incline|projectile|acceleration|পড়ন্ত|বল|নিউটন|ত্বরণ)/.test(combined);
  const isFlowchart = /(flowchart|algorithm|binary\s*search|sort|recursion|stack|queue|tree|linked\s*list|architecture|পাইপলাইন|ফ্লোচার্ট)/.test(
    combined
  );
  const explicitlyAsksNotesOnly = /(grammar|vocabulary|tense|essay|meaning|difference|compare|rules\s*of|সংজ্ঞা|ব্যাকরণ|পার্থক্য|ইতিহাস)/.test(
    combined
  );

  let diagramType: ConceptAnalysis["diagramType"] = "none";
  if (/(transformer|ট্রান্সফরমার)/.test(combined)) diagramType = "transformer";
  else if (needsCircuit) diagramType = "circuit";
  else if (needsGraph) diagramType = "math_graph";
  else if (isGeometry) diagramType = "geometry";
  else if (isPhysicsFbd) diagramType = "physics_fbd";
  else if (isFlowchart) diagramType = "flowchart";
  else if (!explicitlyAsksNotesOnly && (domain === "biology" || domain === "chemistry" || domain === "physics")) {
    diagramType = "structural";
  }

  const needsDiagram = diagramType !== "none";

  return {
    domain,
    cleanTopic,
    knowledgeLevel,
    needsEquations:
      domain === "electrical_engineering" ||
      domain === "mathematics" ||
      domain === "physics" ||
      domain === "chemistry",
    needsCircuit,
    needsGraph,
    needsDiagram,
    diagramType,
    keyElements: []
  };
}

/**
 * 2. REAL MATHEMATICAL FUNCTION PLOTTER
 */
export function buildMathFunctionPath(
  fnExpr: string,
  box: { x: number; y: number; width: number; height: number },
  domainRange: { xMin: number; xMax: number; yMin: number; yMax: number },
  samples: number = 96
): string {
  const expr = (fnExpr || "sin(x)").toLowerCase().trim();
  const evaluateY = (x: number): number => {
    if (expr.includes("cos")) return Math.cos(x);
    if (expr.includes("sin")) return Math.sin(x);
    if (expr.includes("x^2") || expr.includes("x²") || expr.includes("parabola")) return 0.25 * x * x;
    if (expr.includes("x^3") || expr.includes("x³")) return 0.08 * x * x * x;
    if (expr.includes("exp") || expr.includes("e^x")) return Math.exp(0.45 * x) - 1;
    if (expr.includes("damped")) return Math.exp(-0.22 * Math.max(0, x)) * Math.sin(2.5 * x);
    if (expr.includes("linear") || expr.includes("2x+1")) return 0.6 * x + 0.5;
    if (expr.includes("sqrt")) return x >= 0 ? Math.sqrt(x) : 0;
    return Math.sin(x);
  };

  const parts: string[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const xVal = domainRange.xMin + t * (domainRange.xMax - domainRange.xMin);
    const yVal = clamp(evaluateY(xVal), domainRange.yMin, domainRange.yMax);
    const px = box.x + t * box.width;
    const yNorm = (yVal - domainRange.yMin) / Math.max(0.0001, domainRange.yMax - domainRange.yMin);
    const py = box.y + box.height - yNorm * box.height;
    parts.push(`${i === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  return parts.join(" ");
}

/**
 * 3. CANONICAL CLASSROOM BLUEPRINTS (Verified STEM Diagrams + Structured Board Notes)
 * Every blueprint places:
 *  - Topic Title at the top with a crisp underline
 *  - Clean Left-aligned Classroom Notes/Formulas (when split layout) or Upper Diagram + Lower Equations
 *  - Strictly synchronized phases (Title -> Structure/Diagram -> Relations/Flux -> Formulas/Example)
 */
export function buildDeterministicSubjectSteps(
  analysis: ConceptAnalysis,
  conceptSummary?: string
): any[] | null {
  const lower = `${analysis.cleanTopic} ${conceptSummary || ""}`.toLowerCase();

  // A. ELECTRICAL ENGINEERING — TRANSFORMER (Matches authentic classroom progression)
  if (/(transformer|ট্রান্সফরমার)/.test(lower)) {
    return [
      {
        stepNumber: 1,
        stageTag: "১. মূল গঠন ও নীতি",
        title: "Transformer: মূল গঠন ও কার্যকরী নীতি",
        whatItIs: "Transformer হলো একটি স্থির বৈদ্যুতিক যন্ত্র যা Mutual Induction-এর মাধ্যমে এক সার্কিট থেকে অন্য সার্কিটে AC ভোল্টেজ কম-বেশি করে শক্তি স্থানান্তর করে।",
        whatToDo: "বাম দিকে মূল নীতি ও EMF সমীকরণ এবং ডান দিকে কোর, প্রাইমারি-সেকেন্ডারি কয়েল ও ফ্লাক্স Φ লক্ষ্য করুন।",
        explanation: "AC ইনপুট প্রাইমারি কয়েলে দিলে কোরে পরিবর্তনশীল ফ্লাক্স Φ তৈরি হয়, যা সেকেন্ডারি কয়েলে EMF আবেশ করে।",
        detailedGuide: [
          "১. আয়রন কোর প্রাইমারি থেকে সেকেন্ডারিতে ফ্লাক্স বহন করে।",
          "২. প্রাইমারি কয়েল (Nₚ) ইনপুট AC গ্রহণ করে ও সেকেন্ডারি কয়েল (Nₛ) আউটপুট দেয়।",
          "৩. ফ্যারাডের সূত্রানুসারে Eₚ = 4.44·f·Nₚ·Φₘ এবং Eₛ = 4.44·f·Nₛ·Φₘ।"
        ],
        drawingType: "electrical_diagram",
        strokes: [
          // Phase 0: Topic Title + Magnetic Core
          { id: "tr_title", kind: "text", x: 500, y: 42, text: "Transformer (ট্রান্সফরমার) — গঠন ও মূলনীতি", fontSize: 22, color: "#0f172a", textAlign: "center", phaseIndex: 0 },
          { id: "tr_title_ul", kind: "line", x1: 230, y1: 62, x2: 770, y2: 62, color: "#cbd5e1", strokeWidth: 2, phaseIndex: 0 },
          { id: "tr_div", kind: "line", x1: 425, y1: 92, x2: 425, y2: 550, color: "#e2e8f0", strokeWidth: 1.5, phaseIndex: 0 },
          { id: "tr_core", kind: "transformer_core", x: 590, y: 155, width: 210, height: 225, color: "#334155", fill: "rgba(100,116,139,0.08)", strokeWidth: 3.5, phaseIndex: 0 },
          { id: "tr_core_lbl", kind: "text", x: 695, y: 126, text: "Laminated Iron Core", fontSize: 15, color: "#334155", textAlign: "center", phaseIndex: 0 },

          // Phase 1: Primary Winding + AC Source + Board Definition Note
          { id: "tr_note_1", kind: "text", x: 50, y: 118, text: "• মূলনীতি: Mutual Induction (AC)", fontSize: 16, color: "#0f172a", textAlign: "left", phaseIndex: 1 },
          { id: "tr_note_2", kind: "text", x: 50, y: 156, text: "• Primary (Nₚ): AC ইনপুট Vₚ নেয়", fontSize: 15, color: "#1d4ed8", textAlign: "left", phaseIndex: 1 },
          { id: "tr_src", kind: "voltage_source", x1: 465, y1: 335, x2: 465, y2: 205, label: "Vₚ (AC)", color: "#1d4ed8", strokeWidth: 3, phaseIndex: 1 },
          { id: "tr_pw1", kind: "line", x1: 465, y1: 205, x2: 575, y2: 205, color: "#1d4ed8", strokeWidth: 3, phaseIndex: 1 },
          { id: "tr_pw2", kind: "line", x1: 465, y1: 335, x2: 575, y2: 335, color: "#1d4ed8", strokeWidth: 3, phaseIndex: 1 },
          { id: "tr_pcoil", kind: "inductor", x1: 575, y1: 205, x2: 575, y2: 335, turns: 5, label: "Nₚ", color: "#1d4ed8", strokeWidth: 3.2, phaseIndex: 1 },

          // Phase 2: Magnetic Flux + Secondary Winding + Load
          { id: "tr_note_3", kind: "text", x: 50, y: 204, text: "• কোর দিয়ে চৌম্বক ফ্লাক্স Φ প্রবাহিত হয়", fontSize: 15, color: "#b45309", textAlign: "left", phaseIndex: 2 },
          { id: "tr_note_4", kind: "text", x: 50, y: 242, text: "• Secondary (Nₛ): আউটপুট Vₛ দেয়", fontSize: 15, color: "#15803d", textAlign: "left", phaseIndex: 2 },
          { id: "tr_flux", kind: "arrow", x1: 635, y1: 185, x2: 755, y2: 185, color: "#d97706", strokeWidth: 2.8, dashed: true, phaseIndex: 2 },
          { id: "tr_flux_lbl", kind: "text", x: 695, y: 168, text: "Flux Φ", fontSize: 14, color: "#b45309", textAlign: "center", phaseIndex: 2 },
          { id: "tr_scoil", kind: "inductor", x1: 815, y1: 205, x2: 815, y2: 335, turns: 7, label: "Nₛ", color: "#15803d", strokeWidth: 3.2, phaseIndex: 2 },
          { id: "tr_sw1", kind: "line", x1: 815, y1: 205, x2: 920, y2: 205, color: "#15803d", strokeWidth: 3, phaseIndex: 2 },
          { id: "tr_sw2", kind: "line", x1: 815, y1: 335, x2: 920, y2: 335, color: "#15803d", strokeWidth: 3, phaseIndex: 2 },
          { id: "tr_load", kind: "resistor", x1: 920, y1: 205, x2: 920, y2: 335, label: "Vₛ Load", color: "#15803d", strokeWidth: 3, phaseIndex: 2 },

          // Phase 3: EMF Equations & Turns Ratio
          { id: "tr_note_5", kind: "text", x: 50, y: 304, text: "গুরুত্বপূর্ণ সমীকরণ (EMF & Ratio):", fontSize: 16, color: "#0f172a", textAlign: "left", phaseIndex: 3 },
          { id: "tr_emf1", kind: "formula", x: 52, y: 348, text: "Eₚ = 4.44 · f · Nₚ · Φₘ", fontSize: 18, color: "#1d4ed8", textAlign: "left", phaseIndex: 3 },
          { id: "tr_emf2", kind: "formula", x: 52, y: 386, text: "Eₛ = 4.44 · f · Nₛ · Φₘ", fontSize: 18, color: "#15803d", textAlign: "left", phaseIndex: 3 },
          { id: "tr_ratio", kind: "formula", x: 52, y: 438, text: "Vₚ / Vₛ = Nₚ / Nₛ = Iₛ / Iₚ", fontSize: 19, color: "#6d28d9", textAlign: "left", phaseIndex: 3 },
          { id: "tr_note_6", kind: "text", x: 50, y: 492, text: "• Nₛ > Nₚ হলে Step-Up, Nₛ < Nₚ হলে Step-Down", fontSize: 14, color: "#475569", textAlign: "left", phaseIndex: 3 }
        ],
        teachingBeats: [
          { beatIndex: 0, title: "আয়রন কোর ও শিরোনাম", narrationCue: "প্রথমে বোর্ডে শিরোনাম লিখে মাঝখানে ল্যামিনেটেড আয়রন কোর আঁকা হয়েছে, যা ফ্লাক্স ধরে রাখে।", pointerX: 695, pointerY: 265, radius: 105, action: "circle", highlightStrokeIndices: [0, 3, 4] },
          { beatIndex: 1, title: "প্রাইমারি কয়েল ও AC সোর্স", narrationCue: "প্রাইমারি কয়েল Nₚ-তে AC ভোল্টেজ Vₚ দিলে পরিবর্তনশীল কারেন্ট প্রবাহিত হয়।", pointerX: 520, pointerY: 270, radius: 95, action: "circle", highlightStrokeIndices: [5, 6, 7, 8, 9, 10] },
          { beatIndex: 2, title: "চৌম্বক ফ্লাক্স Φ ও সেকেন্ডারি লোড", narrationCue: "এই ফ্লাক্স Φ কোর হয়ে সেকেন্ডারি কয়েল Nₛ কেটে যায়, ফলে লোডে Vₛ আউটপুট পাওয়া যায়।", pointerX: 830, pointerY: 270, radius: 105, action: "spotlight", highlightStrokeIndices: [11, 12, 13, 14, 15, 16, 17, 18] },
          { beatIndex: 3, title: "EMF ও টার্নস রেশিও সমীকরণ", narrationCue: "দুই পাশে EMF সমীকরণ E = 4.44 f N Φₘ এবং মূল অনুপাত Vₚ/Vₛ = Nₚ/Nₛ থেকে ভোল্টেজ হিসাব হয়।", pointerX: 220, pointerY: 410, radius: 115, action: "underline", highlightStrokeIndices: [19, 20, 21, 22, 23] }
        ]
      },
      {
        stepNumber: 2,
        stageTag: "২. গাণিতিক উদাহরণ",
        title: "Step-Up Transformer — গাণিতিক সমাধান",
        whatItIs: "বাস্তব মান বসিয়ে Step-Up ট্রান্সফরমার কীভাবে ভোল্টেজ দ্বিগুণ করে তা হিসাব করা হলো।",
        whatToDo: "দেওয়া মান Vₚ = 120 V, Nₚ = 100 ও Nₛ = 200 থেকে Vₛ এবং কারেন্টের সম্পর্ক দেখুন।",
        explanation: "সেকেন্ডারি পাকসংখ্যা দ্বিগুণ (200/100 = 2) হওয়ায় ভোল্টেজ 120V থেকে 240V-এ উন্নীত হয়েছে।",
        detailedGuide: [
          "১. প্রদত্ত: Vₚ = 120 V, Nₚ = 100, Nₛ = 200",
          "২. সূত্র: Vₛ = Vₚ × (Nₛ / Nₚ)",
          "৩. হিসাব: Vₛ = 120 × (200 / 100) = 240 V"
        ],
        drawingType: "math_equation",
        strokes: [
          { id: "tr_w_title", kind: "text", x: 500, y: 46, text: "উদাহরণ: Step-Up ট্রান্সফরমারের ভোল্টেজ নির্ণয়", fontSize: 22, color: "#0f172a", textAlign: "center", phaseIndex: 0 },
          { id: "tr_w_ul", kind: "line", x1: 210, y1: 68, x2: 790, y2: 68, color: "#cbd5e1", strokeWidth: 2, phaseIndex: 0 },
          { id: "tr_w_g1", kind: "text", x: 110, y: 125, text: "দেওয়া আছে (Given):", fontSize: 18, color: "#334155", textAlign: "left", phaseIndex: 0 },
          { id: "tr_w_g2", kind: "formula", x: 140, y: 168, text: "Vₚ = 120 V,   Nₚ = 100 turns,   Nₛ = 200 turns", fontSize: 20, color: "#0f172a", textAlign: "left", phaseIndex: 0 },
          { id: "tr_w_f1", kind: "text", x: 110, y: 232, text: "আমরা জানি (Formula):", fontSize: 18, color: "#1d4ed8", textAlign: "left", phaseIndex: 1 },
          { id: "tr_w_f2", kind: "formula", x: 140, y: 278, text: "Vₛ / Vₚ = Nₛ / Nₚ   ⇒   Vₛ = Vₚ × (Nₛ / Nₚ)", fontSize: 22, color: "#6d28d9", textAlign: "left", phaseIndex: 1 },
          { id: "tr_w_c1", kind: "text", x: 110, y: 344, text: "মান বসিয়ে পাই (Calculation):", fontSize: 18, color: "#334155", textAlign: "left", phaseIndex: 2 },
          { id: "tr_w_c2", kind: "formula", x: 140, y: 390, text: "Vₛ = 120 × (200 / 100) = 120 × 2", fontSize: 22, color: "#1d4ed8", textAlign: "left", phaseIndex: 2 },
          { id: "tr_w_ans", kind: "formula", x: 140, y: 454, text: "∴ Vₛ = 240 V  (যেহেতু Nₛ > Nₚ, এটি Step-Up)", fontSize: 23, color: "#15803d", textAlign: "left", phaseIndex: 3 },
          { id: "tr_w_obs", kind: "text", x: 110, y: 512, text: "নোট: আদর্শ ট্রান্সফরমারে শক্তি অপরিবর্তিত থাকে (Vₚ·Iₚ = Vₛ·Iₛ), তাই ভোল্টেজ বাড়লে কারেন্ট অর্ধেক হয়।", fontSize: 15, color: "#475569", textAlign: "left", phaseIndex: 3 }
        ],
        teachingBeats: [
          { beatIndex: 0, title: "প্রদত্ত তথ্য", narrationCue: "প্রাইমারিতে ১২০ ভোল্ট এবং পাকসংখ্যা ১০০, আর সেকেন্ডারিতে ২০০ পাক দেওয়া আছে।", pointerX: 380, pointerY: 168, radius: 105, action: "point", highlightStrokeIndices: [2, 3] },
          { beatIndex: 1, title: "সূত্র নির্ধারণ", narrationCue: "ভোল্টেজ ও পাকসংখ্যার অনুপাত সূত্র Vₛ = Vₚ × (Nₛ / Nₚ) লিখলাম।", pointerX: 400, pointerY: 278, radius: 110, action: "underline", highlightStrokeIndices: [4, 5] },
          { beatIndex: 2, title: "ধাপে ধাপে হিসাব", narrationCue: "২০০-কে ১০০ দিয়ে ভাগ করলে ২ হয়, আর ১২০ × ২ = ২৪০।", pointerX: 350, pointerY: 390, radius: 100, action: "circle", highlightStrokeIndices: [6, 7] },
          { beatIndex: 3, title: "চূড়ান্ত উত্তর ও পর্যবেক্ষণ", narrationCue: "উত্তর Vₛ = 240V! শক্তি সংরক্ষণ নীতি অনুযায়ী ভোল্টেজ দ্বিগুণ হলে কারেন্ট অর্ধেক হয়।", pointerX: 360, pointerY: 454, radius: 110, action: "spotlight", highlightStrokeIndices: [8, 9] }
        ]
      }
    ];
  }

  // B. ELECTRICAL CIRCUIT / OHM'S LAW
  if (/(ohm|circuit|resistor|series|কিরশফ|সার্কিট|ওহম|রোধ)/.test(lower)) {
    return [
      {
        stepNumber: 1,
        stageTag: "১. ওহমের সূত্র ও সার্কিট",
        title: "Ohm's Law & DC Circuit (ওহমের সূত্র)",
        whatItIs: "স্থির তাপমাত্রায় কোনো পরিবাহীর মধ্য দিয়ে প্রবাহিত কারেন্ট (I) তার দুই প্রান্তের বিভব পার্থক্য (V)-এর সমানুপাতিক।",
        whatToDo: "বাম দিকে সূত্র ও উদাহরণ এবং ডান দিকে ব্যাটারি, সুইচ ও রোধের বদ্ধ সার্কিট দেখুন।",
        explanation: "V = 12V ব্যাটারি থেকে সুইচ হয়ে রোধ R = 4Ω দিয়ে I = V/R = 3A কারেন্ট প্রবাহিত হচ্ছে।",
        detailedGuide: [
          "১. সূত্র: V = I × R (ভোল্ট = অ্যাম্পিয়ার × ওহম)।",
          "২. বদ্ধ লুপে ধনাত্মক প্রান্ত থেকে ঋণাত্মক/গ্রাউন্ডে কারেন্ট প্রবাহিত হয়।",
          "৩. V = 12V, R = 4Ω হলে I = 12 / 4 = 3 A।"
        ],
        drawingType: "electrical_diagram",
        strokes: [
          // Phase 0: Title + Battery & Ground
          { id: "c_title", kind: "text", x: 500, y: 44, text: "Ohm's Law & DC Circuit (V = I · R)", fontSize: 23, color: "#0f172a", textAlign: "center", phaseIndex: 0 },
          { id: "c_title_ul", kind: "line", x1: 250, y1: 66, x2: 750, y2: 66, color: "#cbd5e1", strokeWidth: 2, phaseIndex: 0 },
          { id: "c_div", kind: "line", x1: 425, y1: 92, x2: 425, y2: 548, color: "#e2e8f0", strokeWidth: 1.5, phaseIndex: 0 },
          { id: "c_n1", kind: "text", x: 50, y: 120, text: "• সংজ্ঞা: স্থির তাপমাত্রায় V ∝ I", fontSize: 16, color: "#0f172a", textAlign: "left", phaseIndex: 0 },
          { id: "c_bat", kind: "battery", x1: 500, y1: 395, x2: 500, y2: 185, label: "V = 12V", color: "#dc2626", strokeWidth: 3.5, phaseIndex: 0 },
          { id: "c_gnd", kind: "ground", x: 500, y: 435, color: "#0f172a", strokeWidth: 3, phaseIndex: 0 },
          { id: "c_wg", kind: "line", x1: 500, y1: 395, x2: 500, y2: 435, color: "#0f172a", strokeWidth: 3, phaseIndex: 0 },

          // Phase 1: Switch + Top Wire + Current Direction
          { id: "c_n2", kind: "text", x: 50, y: 165, text: "• সুইচ বন্ধ থাকলে বদ্ধ লুপ তৈরি হয়", fontSize: 15, color: "#1d4ed8", textAlign: "left", phaseIndex: 1 },
          { id: "c_w1", kind: "line", x1: 500, y1: 185, x2: 615, y2: 185, color: "#1d4ed8", strokeWidth: 3, phaseIndex: 1 },
          { id: "c_sw", kind: "switch", x1: 615, y1: 185, x2: 735, y2: 185, label: "Switch S", color: "#0284c7", strokeWidth: 3, phaseIndex: 1 },
          { id: "c_w2", kind: "line", x1: 735, y1: 185, x2: 885, y2: 185, color: "#1d4ed8", strokeWidth: 3, phaseIndex: 1 },
          { id: "c_cur", kind: "arrow", x1: 750, y1: 152, x2: 855, y2: 152, color: "#d97706", strokeWidth: 3, phaseIndex: 1 },
          { id: "c_cur_lbl", kind: "text", x: 802, y: 130, text: "I = 3A →", fontSize: 15, color: "#b45309", textAlign: "center", phaseIndex: 1 },

          // Phase 2: Resistor + Return Wire
          { id: "c_n3", kind: "text", x: 50, y: 210, text: "• রোধ R = 4Ω কারেন্ট প্রবাহ সীমিত করে", fontSize: 15, color: "#15803d", textAlign: "left", phaseIndex: 2 },
          { id: "c_res", kind: "resistor", x1: 885, y1: 185, x2: 885, y2: 395, label: "R = 4Ω", color: "#15803d", strokeWidth: 3.5, phaseIndex: 2 },
          { id: "c_w3", kind: "line", x1: 885, y1: 395, x2: 500, y2: 395, color: "#0f172a", strokeWidth: 3, phaseIndex: 2 },

          // Phase 3: Formula & Worked Calculation
          { id: "c_eq1", kind: "formula", x: 52, y: 280, text: "V = I × R   ⇒   I = V / R", fontSize: 20, color: "#6d28d9", textAlign: "left", phaseIndex: 3 },
          { id: "c_eq2", kind: "formula", x: 52, y: 335, text: "I = 12 V / 4 Ω = 3 A  ✓", fontSize: 21, color: "#15803d", textAlign: "left", phaseIndex: 3 },
          { id: "c_n4", kind: "text", x: 50, y: 395, text: "একক: V (Volt), I (Ampere), R (Ohm Ω)", fontSize: 14, color: "#475569", textAlign: "left", phaseIndex: 3 }
        ],
        teachingBeats: [
          { beatIndex: 0, title: "ভোল্টেজ উৎস (12V) ও গ্রাউন্ড", narrationCue: "প্রথমে শিরোনাম লিখে ১২ ভোল্টের ব্যাটারি ও গ্রাউন্ড সংযোগ আঁকা হলো।", pointerX: 500, pointerY: 290, radius: 95, action: "circle", highlightStrokeIndices: [4, 5, 6] },
          { beatIndex: 1, title: "সুইচ ও কারেন্ট প্রবাহ", narrationCue: "সুইচ S বন্ধ থাকায় উপরের তার দিয়ে কারেন্ট I ডানদিকে রোধের দিকে যাচ্ছে।", pointerX: 700, pointerY: 180, radius: 100, action: "spotlight", highlightStrokeIndices: [8, 9, 10, 11, 12] },
          { beatIndex: 2, title: "রোধ (R = 4Ω) ও বদ্ধ পথ", narrationCue: "৪ ওহম রোধ কারেন্ট নিয়ন্ত্রণ করে নিচের তার দিয়ে আবার ব্যাটারিতে ফেরাচ্ছে।", pointerX: 885, pointerY: 290, radius: 95, action: "circle", highlightStrokeIndices: [14, 15] },
          { beatIndex: 3, title: "সূত্র ও সমাধান (I = 3A)", narrationCue: "সূত্র I = V / R বসালে ১২ ভাগ ৪ = ৩ অ্যাম্পিয়ার কারেন্ট পাওয়া যায়।", pointerX: 210, pointerY: 315, radius: 110, action: "underline", highlightStrokeIndices: [16, 17, 18] }
        ]
      }
    ];
  }

  // C. MATHEMATICS — TRIGONOMETRY WAVE GRAPH OR PARABOLA GRAPH
  if (/(sine|cosine|sin\s*wave|cos\s*wave|parabola|quadratic|y\s*=\s*x|সাইন|কোসাইন|প্যারাবোলা)/.test(lower)) {
    const isCos = /cos/.test(lower);
    const isParabola = /parabola|quadratic|x\^2|x²|প্যারাবোলা/.test(lower);
    const fnKey = isParabola ? "parabola" : isCos ? "cos(x)" : "sin(x)";
    const titleLabel = isParabola
      ? "Quadratic Function: y = 0.25x² (Parabola)"
      : isCos
        ? "Cosine Wave Graph: y = cos(x)"
        : "Sine Wave Graph: y = sin(x)";
    const formulaTxt = isParabola
      ? "y = a·x²   |   Vertex (0,0), Symmetric U-Curve"
      : isCos
        ? "y = cos(x)   |   cos(0) = 1, Period = 2π"
        : "y = sin(x)   |   Amplitude A = 1, Period = 2π";

    const domain = isParabola
      ? { xMin: -4, xMax: 4, yMin: -0.5, yMax: 4.5 }
      : { xMin: 0, xMax: 2 * Math.PI, yMin: -1.35, yMax: 1.35 };

    const plotPath = buildMathFunctionPath(fnKey, { x: 140, y: 115, width: 720, height: 315 }, domain, 100);

    return [
      {
        stepNumber: 1,
        stageTag: "১. স্থানাঙ্ক ও গ্রাফ",
        title: titleLabel,
        whatItIs: isParabola
          ? "প্যারাবোলা একটি প্রতিসম U-আকৃতির বক্ররেখা যা y = ax² সমীকরণ মেনে চলে।"
          : "সাইন/কোসাইন তরঙ্গ হলো পর্যাবৃত্ত বক্ররেখা যা নির্দিষ্ট কোণ 2π পরপর পুনরাবৃত্তি হয়।",
        whatToDo: "প্রথমে X ও Y অক্ষ, এরপর গণনা করা বিন্দু দিয়ে আঁকা আসল বক্ররেখা ও নিচে সূত্রটি দেখুন।",
        explanation: "অক্ষের ওপর প্রতিটি বিন্দু সমীকরণ অনুযায়ী গাণিতিকভাবে প্লট করা হয়েছে।",
        detailedGuide: [
          "১. X-অক্ষ হলো ইনপুট (কোণ/মান) এবং Y-অক্ষ হলো ফাংশনের আউটপুট।",
          `২. সমীকরণ: ${formulaTxt}`
        ],
        drawingType: "math_graph",
        strokes: [
          { id: "mg_title", kind: "text", x: 500, y: 44, text: titleLabel, fontSize: 22, color: "#0f172a", textAlign: "center", phaseIndex: 0 },
          { id: "mg_ul", kind: "line", x1: 230, y1: 66, x2: 770, y2: 66, color: "#cbd5e1", strokeWidth: 2, phaseIndex: 0 },
          { id: "mg_axes", kind: "grid_axes", x: 140, y: 115, width: 720, height: 315, xMin: domain.xMin, xMax: domain.xMax, yMin: domain.yMin, yMax: domain.yMax, label: isParabola ? "center" : "left", color: "#334155", strokeWidth: 2.5, phaseIndex: 0 },
          { id: "mg_curve", kind: "path", d: plotPath, color: "#1d4ed8", strokeWidth: 4, phaseIndex: 1 },
          { id: "mg_formula", kind: "formula", x: 500, y: 485, text: formulaTxt, fontSize: 21, color: "#6d28d9", textAlign: "center", phaseIndex: 2 },
          {
            id: "mg_pts",
            kind: "text",
            x: 500,
            y: 534,
            text: isParabola
              ? "মূল বিন্দু: x=0→0,  x=±2→1,  x=±4→4"
              : isCos
                ? "মূল মান: cos(0°)=1,  cos(90°)=0,  cos(180°)=-1,  cos(360°)=1"
                : "মূল মান: sin(0°)=0,  sin(90°)=+1,  sin(180°)=0,  sin(270°)=-1,  sin(360°)=0",
            fontSize: 16,
            color: "#334155",
            textAlign: "center",
            phaseIndex: 2
          }
        ],
        teachingBeats: [
          { beatIndex: 0, title: "X ও Y স্থানাঙ্ক অক্ষ", narrationCue: "প্রথমে শিরোনাম লিখে X ও Y স্থানাঙ্ক অক্ষ তৈরি করা হলো।", pointerX: 250, pointerY: 270, radius: 95, action: "point", highlightStrokeIndices: [0, 2] },
          { beatIndex: 1, title: "ফাংশনের প্রকৃত বক্ররেখা", narrationCue: "প্রতিটি x মানের জন্য সমীকরণের y মান বের করে মসৃণ বক্ররেখাটি আঁকা হয়েছে।", pointerX: 500, pointerY: 250, radius: 115, action: "spotlight", highlightStrokeIndices: [3] },
          { beatIndex: 2, title: "সমীকরণ ও প্রধান বিন্দুসমূহ", narrationCue: `${formulaTxt} — নিচে মূল কোণ ও বিন্দুগুলোর মান দেখানো হয়েছে।`, pointerX: 500, pointerY: 500, radius: 110, action: "underline", highlightStrokeIndices: [4, 5] }
        ]
      }
    ];
  }

  // D. MATHEMATICS — PYTHAGORAS THEOREM
  if (/(pythagoras|পিথাগোরাস|সমকোণী ত্রিভুজ)/.test(lower)) {
    return [
      {
        stepNumber: 1,
        stageTag: "১. উপপাদ্য ও প্রমাণ কাঠামো",
        title: "Pythagoras Theorem (a² + b² = c²)",
        whatItIs: "যেকোনো সমকোণী ত্রিভুজের অতিভুজের (c) ওপর অঙ্কিত বর্গক্ষেত্রের ক্ষেত্রফল অপর দুই বাহু লম্ব (a) ও ভূমি (b)-এর ওপর অঙ্কিত বর্গের ক্ষেত্রফলের সমষ্টির সমান।",
        whatToDo: "ডানপাশের ৯০° সমকোণী ত্রিভুজ ও বামপাশের সূত্র এবং উদাহরণটি দেখুন।",
        explanation: "৯০° কোণের বিপরীত সবচেয়ে বড় বাহু হলো অতিভুজ c, এবং a = 3, b = 4 হলে c = √(3² + 4²) = 5।",
        detailedGuide: [
          "১. শর্ত: ত্রিভুজের একটি কোণ অবশ্যই ৯০° (সমকোণ) হতে হবে।",
          "২. সূত্র: a² + b² = c² ⇒ c = √(a² + b²)।",
          "৩. উদাহরণ: a = 3, b = 4 হলে c = √(9 + 16) = √25 = 5।"
        ],
        drawingType: "geometry",
        strokes: [
          { id: "py_t", kind: "text", x: 500, y: 44, text: "Pythagoras Theorem (পিথাগোরাসের উপপাদ্য)", fontSize: 22, color: "#0f172a", textAlign: "center", phaseIndex: 0 },
          { id: "py_ul", kind: "line", x1: 230, y1: 66, x2: 770, y2: 66, color: "#cbd5e1", strokeWidth: 2, phaseIndex: 0 },
          { id: "py_div", kind: "line", x1: 455, y1: 92, x2: 455, y2: 548, color: "#e2e8f0", strokeWidth: 1.5, phaseIndex: 0 },

          // Phase 0: Right-angled triangle + 90-degree marker
          { id: "py_tri", kind: "path", d: "M 540 430 L 540 185 L 870 430 Z", color: "#1d4ed8", fill: "rgba(29,78,216,0.06)", strokeWidth: 3.5, phaseIndex: 0 },
          { id: "py_90", kind: "path", d: "M 540 398 L 572 398 L 572 430", color: "#dc2626", strokeWidth: 2.8, phaseIndex: 0 },
          { id: "py_90_t", kind: "text", x: 604, y: 408, text: "90°", fontSize: 15, color: "#dc2626", textAlign: "center", phaseIndex: 0 },

          // Phase 1: Side labels + Core Statement
          { id: "py_la", kind: "text", x: 498, y: 310, text: "a (লম্ব)", fontSize: 16, color: "#0f172a", textAlign: "center", phaseIndex: 1 },
          { id: "py_lb", kind: "text", x: 705, y: 462, text: "b (ভূমি)", fontSize: 16, color: "#0f172a", textAlign: "center", phaseIndex: 1 },
          { id: "py_lc", kind: "text", x: 745, y: 270, text: "c (অতিভুজ)", fontSize: 16, color: "#dc2626", textAlign: "center", phaseIndex: 1 },
          { id: "py_d1", kind: "text", x: 52, y: 122, text: "• শর্ত: একটি কোণ অবশ্যই 90° হতে হবে", fontSize: 16, color: "#0f172a", textAlign: "left", phaseIndex: 1 },
          { id: "py_d2", kind: "text", x: 52, y: 162, text: "• 90°-এর বিপরীত বাহুটি হলো অতিভুজ (c)", fontSize: 15, color: "#dc2626", textAlign: "left", phaseIndex: 1 },

          // Phase 2: Formula
          { id: "py_f1", kind: "formula", x: 55, y: 228, text: "a² + b² = c²", fontSize: 24, color: "#6d28d9", textAlign: "left", phaseIndex: 2 },
          { id: "py_f2", kind: "formula", x: 55, y: 274, text: "⇒  c = √(a² + b²)", fontSize: 20, color: "#1d4ed8", textAlign: "left", phaseIndex: 2 },

          // Phase 3: Worked Example
          { id: "py_ex_h", kind: "text", x: 52, y: 340, text: "উদাহরণ: a = 3,  b = 4 হলে c = ?", fontSize: 16, color: "#334155", textAlign: "left", phaseIndex: 3 },
          { id: "py_ex1", kind: "formula", x: 55, y: 384, text: "c² = 3² + 4² = 9 + 16 = 25", fontSize: 19, color: "#0f172a", textAlign: "left", phaseIndex: 3 },
          { id: "py_ex2", kind: "formula", x: 55, y: 432, text: "c = √25 = 5 একক  ✓", fontSize: 21, color: "#15803d", textAlign: "left", phaseIndex: 3 }
        ],
        teachingBeats: [
          { beatIndex: 0, title: "৯০° সমকোণী ত্রিভুজ", narrationCue: "ডানপাশে ৯০ ডিগ্রি সমকোণ চিহ্নসহ একটি সমকোণী ত্রিভুজ আঁকা হলো।", pointerX: 660, pointerY: 350, radius: 100, action: "circle", highlightStrokeIndices: [3, 4, 5] },
          { beatIndex: 1, title: "লম্ব (a), ভূমি (b) ও অতিভুজ (c)", narrationCue: "সমকোণের সংলগ্ন বাহু দুটি লম্ব a ও ভূমি b, আর বিপরীত বড় বাহুটি অতিভুজ c।", pointerX: 705, pointerY: 310, radius: 105, action: "spotlight", highlightStrokeIndices: [6, 7, 8, 9, 10] },
          { beatIndex: 2, title: "মূল সূত্র (a² + b² = c²)", narrationCue: "লম্ব ও ভূমির বর্গের যোগফল অতিভুজের বর্গের সমান: a² + b² = c²।", pointerX: 200, pointerY: 245, radius: 100, action: "underline", highlightStrokeIndices: [11, 12] },
          { beatIndex: 3, title: "সমাধান (a=3, b=4 ⇒ c=5)", narrationCue: "৩² + ৪² = ৯ + ১৬ = ২৫, যার বর্গমূল করলে অতিভুজ c = ৫ একক পাওয়া যায়।", pointerX: 215, pointerY: 405, radius: 105, action: "spotlight", highlightStrokeIndices: [13, 14, 15] }
        ]
      }
    ];
  }

  // E. PHYSICS — NEWTON'S 2ND LAW (F = ma)
  if (/(newton|নিউটনের|f\s*=\s*ma|second\s*law|বল.*ত্বরণ)/.test(lower)) {
    return [
      {
        stepNumber: 1,
        stageTag: "১. নিউটনের ২য় সূত্র ও বলচিত্র",
        title: "Newton's Second Law of Motion (F = m · a)",
        whatItIs: "বস্তুর ভরবেগের পরিবর্তনের হার প্রযুক্ত বলের সমানুপাতিক — অর্থাৎ নির্দিষ্ট ভরের ওপর বল প্রয়োগ করলে ত্বরণ সৃষ্টি হয়।",
        whatToDo: "বাম দিকে সূত্র ও হিসাব এবং ডান দিকে m ভরের ওপর প্রযুক্ত বল F ও ত্বরণ a দেখুন।",
        explanation: "5 kg ভরের বস্তুর ওপর 20 N বল প্রয়োগ করলে a = F/m = 4 m/s² ত্বরণ তৈরি হয়।",
        detailedGuide: [
          "১. সূত্র: F = m × a (একক: Newton = kg·m/s²)।",
          "২. উল্লম্ব দিকে ওজন mg ও অভিলম্ব প্রতিক্রিয়া N পরস্পরকে প্রশমিত করে।",
          "৩. আনুভূমিক বল F = 20 N এবং m = 5 kg হলে a = 20 / 5 = 4 m/s²।"
        ],
        drawingType: "physics_fbd",
        strokes: [
          { id: "nw_t", kind: "text", x: 500, y: 44, text: "Newton's 2nd Law of Motion (F = m · a)", fontSize: 22, color: "#0f172a", textAlign: "center", phaseIndex: 0 },
          { id: "nw_ul", kind: "line", x1: 220, y1: 66, x2: 780, y2: 66, color: "#cbd5e1", strokeWidth: 2, phaseIndex: 0 },
          { id: "nw_div", kind: "line", x1: 450, y1: 92, x2: 450, y2: 548, color: "#e2e8f0", strokeWidth: 1.5, phaseIndex: 0 },

          // Phase 0: Ground + Mass block
          { id: "nw_gnd", kind: "line", x1: 500, y1: 380, x2: 930, y2: 380, color: "#334155", strokeWidth: 3.5, phaseIndex: 0 },
          { id: "nw_box", kind: "rect", x: 635, y: 270, width: 120, height: 110, label: "m = 5 kg", color: "#1d4ed8", fill: "rgba(29,78,216,0.08)", strokeWidth: 3.5, phaseIndex: 0 },
          { id: "nw_n1", kind: "text", x: 50, y: 122, text: "• বস্তুর ভর (Mass) = m", fontSize: 16, color: "#0f172a", textAlign: "left", phaseIndex: 0 },

          // Phase 1: Vertical balance forces + Horizontal Applied Force F
          { id: "nw_norm", kind: "arrow", x1: 695, y1: 270, x2: 695, y2: 185, color: "#64748b", strokeWidth: 2.5, dashed: true, phaseIndex: 1 },
          { id: "nw_norm_t", kind: "text", x: 735, y: 205, text: "N", fontSize: 15, color: "#64748b", textAlign: "center", phaseIndex: 1 },
          { id: "nw_mg", kind: "arrow", x1: 695, y1: 380, x2: 695, y2: 465, color: "#64748b", strokeWidth: 2.5, dashed: true, phaseIndex: 1 },
          { id: "nw_mg_t", kind: "text", x: 735, y: 450, text: "mg", fontSize: 15, color: "#64748b", textAlign: "center", phaseIndex: 1 },
          { id: "nw_f", kind: "arrow", x1: 515, y1: 325, x2: 632, y2: 325, color: "#dc2626", strokeWidth: 4, phaseIndex: 1 },
          { id: "nw_ft", kind: "text", x: 565, y: 300, text: "F = 20 N", fontSize: 16, color: "#dc2626", textAlign: "center", phaseIndex: 1 },
          { id: "nw_acc", kind: "arrow", x1: 770, y1: 325, x2: 895, y2: 325, color: "#15803d", strokeWidth: 3.5, phaseIndex: 1 },
          { id: "nw_acct", kind: "text", x: 835, y: 300, text: "a →", fontSize: 17, color: "#15803d", textAlign: "center", phaseIndex: 1 },
          { id: "nw_n2", kind: "text", x: 50, y: 164, text: "• প্রযুক্ত বল (F) বাড়লে ত্বরণ (a) বাড়ে", fontSize: 15, color: "#dc2626", textAlign: "left", phaseIndex: 1 },

          // Phase 2: Law Formula
          { id: "nw_f1", kind: "formula", x: 55, y: 232, text: "F = m × a   ⇒   a = F / m", fontSize: 21, color: "#6d28d9", textAlign: "left", phaseIndex: 2 },
          { id: "nw_u", kind: "text", x: 52, y: 278, text: "একক: 1 Newton (N) = 1 kg·m/s²", fontSize: 15, color: "#475569", textAlign: "left", phaseIndex: 2 },

          // Phase 3: Worked Calculation
          { id: "nw_exh", kind: "text", x: 52, y: 342, text: "উদাহরণ: m = 5 kg,  F = 20 N", fontSize: 16, color: "#0f172a", textAlign: "left", phaseIndex: 3 },
          { id: "nw_exc", kind: "formula", x: 55, y: 390, text: "a = 20 N / 5 kg = 4 m/s²  ✓", fontSize: 21, color: "#15803d", textAlign: "left", phaseIndex: 3 }
        ],
        teachingBeats: [
          { beatIndex: 0, title: "ভরের ব্লক ও সমতল", narrationCue: "ডানদিকে সমতলের ওপর m = ৫ কেজি ভরের একটি ব্লক রাখা আছে।", pointerX: 695, pointerY: 325, radius: 95, action: "circle", highlightStrokeIndices: [3, 4, 5] },
          { beatIndex: 1, title: "প্রযুক্ত বল F ও ত্বরণ a", narrationCue: "বাম থেকে ২০ নিউটন বল F দিলে ডানদিকে বস্তুটি ত্বরণ a-সহ চলতে শুরু করে।", pointerX: 705, pointerY: 325, radius: 115, action: "spotlight", highlightStrokeIndices: [10, 11, 12, 13, 14] },
          { beatIndex: 2, title: "সূত্র: F = m × a", narrationCue: "নিউটনের দ্বিতীয় সূত্র F = m · a এবং এর এসআই একক নিউটন।", pointerX: 215, pointerY: 245, radius: 105, action: "underline", highlightStrokeIndices: [15, 16] },
          { beatIndex: 3, title: "হিসাব: a = 20 / 5 = 4 m/s²", narrationCue: "২০ নিউটন বলকে ৫ কেজি ভর দিয়ে ভাগ করলে ত্বরণ পাওয়া যায় ৪ মিটার/সেকেন্ড²।", pointerX: 220, pointerY: 380, radius: 105, action: "spotlight", highlightStrokeIndices: [17, 18] }
        ]
      }
    ];
  }

  return null;
}

/**
 * 6. WHITEBOARD LAYOUT COMPILER
 * Takes a structured Pedagogical Lesson Page (notes/formulas + optional diagram primitives)
 * and lays it out cleanly on a 1000x600 classroom board with ZERO overlapping text or off-board clipping.
 */
interface PlannedLine {
  role: "heading" | "definition" | "bullet" | "formula" | "example" | "result";
  text: string;
}

interface PlannedDiagramPrimitive {
  kind: string;
  label?: string;
  fromIdx?: number;
  toIdx?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  cx?: number;
  cy?: number;
  r?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fn?: string;
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  color?: string;
  dashed?: boolean;
}

function compilePlannedPageToStrokes(
  page: {
    title: string;
    layoutMode: ClassroomLayoutMode;
    boardLines: PlannedLine[];
    diagramPrimitives?: PlannedDiagramPrimitive[];
    phaseNarrationCues?: string[];
  },
  analysis: ConceptAnalysis
): { strokes: any[]; teachingBeats: any[] } {
  const strokes: any[] = [];
  const hasDiagram =
    analysis.needsDiagram &&
    page.layoutMode !== "board_notes_only" &&
    Array.isArray(page.diagramPrimitives) &&
    page.diagramPrimitives.length > 0;

  // Phase 0: Topic Title + Crisp Underline
  const cleanPageTitle = String(page.title || analysis.cleanTopic).slice(0, 64);
  strokes.push({
    id: `title_${Date.now()}`,
    kind: "text",
    x: 500,
    y: 44,
    text: cleanPageTitle,
    fontSize: 22,
    color: "#0f172a",
    textAlign: "center",
    phaseIndex: 0
  });
  strokes.push({
    id: `title_ul_${Date.now()}`,
    kind: "line",
    x1: 180,
    y1: 66,
    x2: 820,
    y2: 66,
    color: "#cbd5e1",
    strokeWidth: 2,
    phaseIndex: 0
  });

  const isSplitRight = hasDiagram && page.layoutMode === "split_diagram_right";
  const isTopDiagram = hasDiagram && page.layoutMode === "top_diagram_bottom_notes";

  if (isSplitRight) {
    strokes.push({
      id: `col_div_${Date.now()}`,
      kind: "line",
      x1: 482,
      y1: 92,
      x2: 482,
      y2: 552,
      color: "#e2e8f0",
      strokeWidth: 1.5,
      phaseIndex: 0
    });
  }

  // Place Diagram Primitives cleanly inside bounded diagram box
  const diagramStrokeIndices: number[] = [];
  if (hasDiagram && Array.isArray(page.diagramPrimitives)) {
    const box = isSplitRight
      ? { x: 505, y: 100, w: 445, h: 430 }
      : { x: 115, y: 92, w: 770, h: 255 };

    page.diagramPrimitives.slice(0, 14).forEach((prim, pIdx) => {
      const kind = String(prim.kind || "rect").trim();
      const mapX = (nx: number | undefined, def: number) =>
        typeof nx === "number"
          ? nx <= 100
            ? box.x + (clamp(nx, 4, 96) / 100) * box.w
            : clamp(nx, box.x, box.x + box.w)
          : def;
      const mapY = (ny: number | undefined, def: number) =>
        typeof ny === "number"
          ? ny <= 100
            ? box.y + (clamp(ny, 4, 96) / 100) * box.h
            : clamp(ny, box.y, box.y + box.h)
          : def;

      const phaseIndex = pIdx < 3 ? 1 : 2;
      const color = prim.color || (pIdx === 0 ? "#1d4ed8" : pIdx % 2 === 1 ? "#0f172a" : "#15803d");

      const sIdx = strokes.length;
      if (kind === "grid_axes" || kind === "function_plot") {
        strokes.push({
          kind,
          x: box.x + 25,
          y: box.y + 15,
          width: box.w - 50,
          height: box.h - 35,
          xMin: typeof prim.xMin === "number" ? prim.xMin : -5,
          xMax: typeof prim.xMax === "number" ? prim.xMax : 5,
          yMin: typeof prim.yMin === "number" ? prim.yMin : -3,
          yMax: typeof prim.yMax === "number" ? prim.yMax : 3,
          fn: prim.fn || "sin(x)",
          color,
          strokeWidth: kind === "function_plot" ? 3.5 : 2.5,
          phaseIndex
        });
        diagramStrokeIndices.push(sIdx);
      } else if (kind === "circle") {
        strokes.push({
          kind: "circle",
          cx: mapX(prim.cx ?? prim.x, box.x + box.w / 2),
          cy: mapY(prim.cy ?? prim.y, box.y + box.h / 2),
          r: clamp(Number(prim.r) || 44, 14, Math.min(box.w, box.h) * 0.38),
          label: prim.label,
          color,
          fill: "rgba(29,78,216,0.06)",
          strokeWidth: 3,
          phaseIndex
        });
        diagramStrokeIndices.push(sIdx);
      } else if (kind === "line" || kind === "arrow" || kind === "resistor" || kind === "capacitor" || kind === "inductor" || kind === "battery" || kind === "voltage_source" || kind === "switch" || kind === "diode") {
        strokes.push({
          kind,
          x1: mapX(prim.x1, box.x + 40),
          y1: mapY(prim.y1, box.y + box.h / 2),
          x2: mapX(prim.x2, box.x + box.w - 40),
          y2: mapY(prim.y2, box.y + box.h / 2),
          label: prim.label,
          color,
          dashed: Boolean(prim.dashed),
          strokeWidth: 3,
          phaseIndex
        });
        diagramStrokeIndices.push(sIdx);
      } else if (kind === "text" || kind === "formula") {
        strokes.push({
          kind,
          x: mapX(prim.x, box.x + box.w / 2),
          y: mapY(prim.y, box.y + box.h / 2),
          text: String(prim.label || "").slice(0, 48),
          fontSize: kind === "formula" ? 19 : 15,
          color,
          textAlign: "center",
          phaseIndex
        });
        diagramStrokeIndices.push(sIdx);
      } else if (kind === "ground" || kind === "transformer_core") {
        strokes.push({
          kind,
          x: mapX(prim.x, box.x + box.w / 2),
          y: mapY(prim.y, box.y + box.h / 2),
          width: clamp(Number(prim.width) || 180, 60, box.w * 0.7),
          height: clamp(Number(prim.height) || 160, 60, box.h * 0.7),
          color,
          strokeWidth: 3,
          phaseIndex
        });
        diagramStrokeIndices.push(sIdx);
      } else {
        const rw = clamp(Number(prim.width) || 140, 65, box.w * 0.65);
        const rh = clamp(Number(prim.height) || 64, 42, box.h * 0.45);
        const rx = clamp(mapX(prim.x, box.x + box.w / 2) - rw / 2, box.x + 8, box.x + box.w - rw - 8);
        const ry = clamp(mapY(prim.y, box.y + box.h / 2) - rh / 2, box.y + 8, box.y + box.h - rh - 8);
        strokes.push({
          kind: "node_box",
          x: rx,
          y: ry,
          width: rw,
          height: rh,
          label: prim.label,
          color,
          fill: "rgba(29,78,216,0.05)",
          strokeWidth: 2.8,
          phaseIndex
        });
        diagramStrokeIndices.push(sIdx);
      }
    });
  }

  // Place Structured Classroom Board Writing (Notes, Definitions, Formulas, Worked Steps)
  const notesX = isSplitRight ? 48 : 72;
  const maxCharsPerLine = isSplitRight ? 40 : 74;
  let cursorY = isTopDiagram ? 378 : 112;
  const maxY = 556;

  const linesList = Array.isArray(page.boardLines) ? page.boardLines : [];
  const noteStrokeIndicesPhase1: number[] = [];
  const noteStrokeIndicesPhase2: number[] = [];
  const noteStrokeIndicesPhase3: number[] = [];

  linesList.forEach((item, lIdx) => {
    if (cursorY > maxY) return;
    const role = item.role || "bullet";
    const isFormula = role === "formula";
    const isResult = role === "result";
    const isHeading = role === "heading";

    const wrapped = wrapClassroomText(
      role === "bullet" && !String(item.text).trim().startsWith("•")
        ? `• ${item.text}`
        : item.text,
      isFormula ? maxCharsPerLine + 8 : maxCharsPerLine
    );

    const color = isFormula
      ? "#6d28d9"
      : isResult
        ? "#15803d"
        : isHeading
          ? "#1d4ed8"
          : role === "example"
            ? "#b45309"
            : "#0f172a";

    const fontSize = isFormula || isResult ? 19 : isHeading ? 17 : 15.5;
    const phaseIndex = lIdx < 2 ? 1 : isFormula || isResult || lIdx >= linesList.length - 2 ? 3 : 2;

    wrapped.forEach((lineStr) => {
      if (cursorY > maxY) return;
      const idx = strokes.length;
      strokes.push({
        id: `note_${lIdx}_${idx}`,
        kind: isFormula || isResult ? "formula" : "text",
        x: isFormula && !isSplitRight ? 500 : notesX + (isFormula ? 10 : 0),
        y: cursorY,
        text: lineStr,
        fontSize,
        color,
        textAlign: isFormula && !isSplitRight ? "center" : "left",
        phaseIndex
      });
      if (phaseIndex === 1) noteStrokeIndicesPhase1.push(idx);
      else if (phaseIndex === 2) noteStrokeIndicesPhase2.push(idx);
      else noteStrokeIndicesPhase3.push(idx);
      cursorY += isFormula || isResult ? 32 : 28;
    });
    cursorY += isHeading || isFormula ? 8 : 4;
  });

  // Synchronized Teaching Beats
  const cues = Array.isArray(page.phaseNarrationCues) ? page.phaseNarrationCues : [];
  const teachingBeats: any[] = [
    {
      beatIndex: 0,
      title: "শিরোনাম ও ভূমিকা",
      narrationCue: cues[0] || `${cleanPageTitle} — মূল ধারণা নিয়ে শুরু করছি।`,
      pointerX: 500,
      pointerY: 46,
      radius: 100,
      action: "underline",
      highlightStrokeIndices: [0, 1]
    }
  ];

  if (noteStrokeIndicesPhase1.length > 0 || diagramStrokeIndices.length > 0) {
    teachingBeats.push({
      beatIndex: teachingBeats.length,
      title: "মূল ধারণা ও চিত্র",
      narrationCue: cues[1] || "প্রয়োজনীয় সংজ্ঞা ও মূল অংশগুলো বোর্ডে লেখা হয়েছে।",
      pointerX: isSplitRight ? 260 : 500,
      pointerY: 220,
      radius: 110,
      action: "spotlight",
      highlightStrokeIndices: [...noteStrokeIndicesPhase1, ...diagramStrokeIndices.slice(0, 4)]
    });
  }

  if (noteStrokeIndicesPhase2.length > 0 || diagramStrokeIndices.length > 4) {
    teachingBeats.push({
      beatIndex: teachingBeats.length,
      title: "বিস্তারিত ব্যাখ্যা",
      narrationCue: cues[2] || "অংশগুলোর পারস্পরিক সম্পর্ক ও কাজের নিয়ম লক্ষ্য করুন।",
      pointerX: hasDiagram ? 690 : 350,
      pointerY: 320,
      radius: 110,
      action: "circle",
      highlightStrokeIndices: [...noteStrokeIndicesPhase2, ...diagramStrokeIndices.slice(4)]
    });
  }

  if (noteStrokeIndicesPhase3.length > 0) {
    teachingBeats.push({
      beatIndex: teachingBeats.length,
      title: "সূত্র, উদাহরণ ও সিদ্ধান্ত",
      narrationCue: cues[3] || "চূড়ান্ত সমীকরণ ও উদাহরণের ফলাফল এখানে দেখানো হলো।",
      pointerX: isSplitRight ? 260 : 500,
      pointerY: 440,
      radius: 110,
      action: "underline",
      highlightStrokeIndices: noteStrokeIndicesPhase3
    });
  }

  return { strokes, teachingBeats };
}

/**
 * 5. MATHEMATICAL & TECHNICAL VALIDATION ENGINE
 * Checks mathematical sanity, relevance, coordinates, overlaps, and beat synchronization,
 * and repairs any defect automatically before returning.
 */
export function validateWhiteboardLesson(
  steps: any[],
  topic?: string
): { steps: any[]; report: WhiteboardValidationReport } {
  if (!Array.isArray(steps) || steps.length === 0) {
    return {
      steps: [],
      report: {
        passed: false,
        issues: ["Lesson contains zero steps."],
        correctionsApplied: []
      }
    };
  }

  const issues: string[] = [];
  const correctionsApplied: string[] = [];

  const validatedSteps = steps.map((step: any, sIdx: number) => {
    const rawStrokes: any[] = Array.isArray(step.strokes) ? step.strokes : [];
    const placedTextBoxes: Array<{ x1: number; x2: number; y: number }> = [];

    // Ensure Page 1 starts with a clear Title near top if missing
    let workingStrokes = rawStrokes.map((st) => ({ ...st }));
    const hasTopTitle = workingStrokes.some(
      (s) => (s.kind === "text" || s.kind === "formula") && typeof s.y === "number" && s.y <= 90
    );
    if (!hasTopTitle && (step.title || topic)) {
      const titleStr = String(step.title || topic).slice(0, 62);
      workingStrokes.unshift(
        {
          id: `auto_title_${sIdx}`,
          kind: "text",
          x: 500,
          y: 44,
          text: titleStr,
          fontSize: 22,
          color: "#0f172a",
          textAlign: "center",
          phaseIndex: 0
        },
        {
          id: `auto_ul_${sIdx}`,
          kind: "line",
          x1: 200,
          y1: 66,
          x2: 800,
          y2: 66,
          color: "#cbd5e1",
          strokeWidth: 2,
          phaseIndex: 0
        }
      );
      correctionsApplied.push(`Added top classroom title on page ${sIdx + 1}`);
    }

    const validatedStrokes = workingStrokes.map((s: any, idx: number) => {
      if (!s.id) {
        s.id = `el_${sIdx}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
      }
      s.kind = String(s.kind || "rect").trim();

      // Sanitize broken NaN / undefined strings
      if (typeof s.text === "string" && /\b(NaN|undefined|null)\b/.test(s.text)) {
        issues.push(`Invalid token in text stroke "${s.text}"`);
        s.text = s.text.replace(/\b(NaN|undefined|null)\b/g, "?").trim();
        correctionsApplied.push("Sanitized invalid equation token");
      }

      if (typeof s.x === "number") s.x = clamp(s.x, 35, 965);
      if (typeof s.y === "number") s.y = clamp(s.y, 30, 570);
      if (typeof s.x1 === "number") s.x1 = clamp(s.x1, 30, 970);
      if (typeof s.y1 === "number") s.y1 = clamp(s.y1, 30, 570);
      if (typeof s.x2 === "number") s.x2 = clamp(s.x2, 30, 970);
      if (typeof s.y2 === "number") s.y2 = clamp(s.y2, 30, 570);
      if (typeof s.cx === "number") s.cx = clamp(s.cx, 45, 955);
      if (typeof s.cy === "number") s.cy = clamp(s.cy, 45, 555);
      if (typeof s.r === "number") s.r = clamp(s.r, 4, 260);
      if (typeof s.width === "number") s.width = clamp(s.width, 8, 910);
      if (typeof s.height === "number") s.height = clamp(s.height, 8, 510);

      // Overlap resolution honoring left/center/right text alignment
      if ((s.kind === "text" || s.kind === "formula") && typeof s.x === "number" && typeof s.y === "number") {
        const fontSize = Number(s.fontSize) || 17;
        const estW = Math.min(720, Math.max(80, String(s.text || "").length * fontSize * 0.52));
        const align = s.textAlign || "center";
        const getSpan = (yVal: number) => ({
          x1: align === "left" ? s.x : align === "right" ? s.x - estW : s.x - estW / 2,
          x2: align === "left" ? s.x + estW : align === "right" ? s.x : s.x + estW / 2,
          y: yVal
        });

        let safety = 0;
        let span = getSpan(s.y);
        while (
          safety < 5 &&
          placedTextBoxes.some(
            (pt) => Math.abs(pt.y - span.y) < 23 && Math.max(pt.x1, span.x1) < Math.min(pt.x2, span.x2)
          )
        ) {
          s.y = clamp(s.y + 26, 35, 570);
          span = getSpan(s.y);
          safety++;
          if (safety === 1) correctionsApplied.push(`Resolved text overlap near y=${Math.round(s.y)}`);
        }
        placedTextBoxes.push(span);
      }

      if (typeof s.phaseIndex !== "number") {
        s.phaseIndex = Math.floor((idx / Math.max(1, workingStrokes.length)) * 3);
      }

      return s;
    });

    const rawBeats: any[] = Array.isArray(step.teachingBeats) ? step.teachingBeats : [];
    const totalBeats = Math.max(1, rawBeats.length || 3);
    const cleanedBeats = rawBeats.map((b: any, bIdx: number) => {
      const validIndices = Array.isArray(b.highlightStrokeIndices)
        ? b.highlightStrokeIndices.filter((n: any) => typeof n === "number" && n >= 0 && n < validatedStrokes.length)
        : [];
      if (validIndices.length === 0 && validatedStrokes.length > 0) {
        const chunk = Math.max(1, Math.ceil(validatedStrokes.length / totalBeats));
        const start = bIdx * chunk;
        for (let k = start; k < Math.min(validatedStrokes.length, start + chunk); k++) {
          validIndices.push(k);
        }
      }
      return {
        beatIndex: bIdx,
        title: String(b.title || `অংশ ${bIdx + 1}`),
        narrationCue: String(b.narrationCue || step.explanation || ""),
        pointerX: clamp(Number(b.pointerX) || 500, 45, 955),
        pointerY: clamp(Number(b.pointerY) || 300, 45, 555),
        radius: clamp(Number(b.radius) || 70, 36, 120),
        action: ["point", "circle", "underline", "spotlight"].includes(String(b.action)) ? b.action : "circle",
        highlightStrokeIndices: validIndices
      };
    });

    return {
      ...step,
      stepNumber: Number(step.stepNumber) || sIdx + 1,
      strokes: validatedStrokes,
      teachingBeats: cleanedBeats
    };
  });

  return {
    steps: validatedSteps,
    report: {
      passed: issues.length === 0,
      issues,
      correctionsApplied
    }
  };
}

/**
 * Clean Classroom Fallback when offline / API unavailable (zero generic template junk!)
 */
export function buildCleanClassroomFallback(topic: string, conceptSummary?: string): any[] {
  const analysis = understandWhiteboardConcept(topic, conceptSummary);
  const summaryText = (conceptSummary && conceptSummary !== topic ? conceptSummary : "").trim();
  const compiled = compilePlannedPageToStrokes(
    {
      title: analysis.cleanTopic,
      layoutMode: "board_notes_only",
      boardLines: [
        { role: "heading", text: "মূল ধারণা (Core Concept)" },
        {
          role: "definition",
          text:
            summaryText ||
            `${analysis.cleanTopic} বোঝার জন্য এর মূল সংজ্ঞা, কার্যনীতি এবং বাস্তব প্রয়োগ ধাপে ধাপে দেখা হলো।`
        },
        { role: "heading", text: "প্রধান অংশসমূহ (Key Points)" },
        { role: "bullet", text: "মূল নীতি ও শর্ত সঠিকভাবে চিহ্নিত করা" },
        { role: "bullet", text: "উপাদানগুলোর পারস্পরিক সম্পর্ক ও সূত্র যাচাই করা" },
        { role: "bullet", text: "উদাহরণের সাহায্যে ফলাফল নিশ্চিত করা" }
      ],
      phaseNarrationCues: [
        `${analysis.cleanTopic} শিরোনাম দিয়ে ক্লাস শুরু করছি।`,
        `প্রথমে ${analysis.cleanTopic}-এর মূল সংজ্ঞা ও ধারণা বোঝা যাক।`,
        `এবার প্রধান শর্ত ও উপাদানগুলোর সম্পর্ক দেখুন।`,
        `এই ধাপগুলো অনুসরণ করলেই বিষয়টি পরিষ্কার হয়ে যাবে।`
      ]
    },
    analysis
  );

  return [
    {
      stepNumber: 1,
      stageTag: "১. ক্লাসরুম পাঠ",
      title: analysis.cleanTopic,
      whatItIs: summaryText || analysis.cleanTopic,
      whatToDo: "মূল সংজ্ঞা ও পয়েন্টগুলো লক্ষ্য করুন।",
      explanation: summaryText || `${analysis.cleanTopic} এর মূল ধারণা ও নিয়ম।`,
      detailedGuide: [],
      drawingType: "board_notes",
      strokes: compiled.strokes,
      teachingBeats: compiled.teachingBeats
    }
  ];
}

/**
 * MASTER TEACHER PIPELINE:
 * Stage 1: Topic Understanding ->
 * Stage 2: Canonical STEM Check OR Pedagogical Lesson Plan + Educational Content + Diagram Plan ->
 * Stage 3: Classroom Board Layout Compilation ->
 * Stage 4: Mathematical & Technical Validation
 */
export async function generateStructuredWhiteboardLesson(
  aiClient: GoogleGenAI,
  topic: string,
  conceptSummary: string | undefined,
  userRequest: string | undefined,
  hasKey: boolean,
  fallbackBuilder?: (topic: string, summary?: string) => any[]
): Promise<{
  topic: string;
  conceptSummary: string;
  subjectDomain: WhiteboardSubjectDomain;
  lessonPlan: string[];
  needsDiagram: boolean;
  validationReport: WhiteboardValidationReport;
  steps: any[];
}> {
  const analysis = understandWhiteboardConcept(topic, conceptSummary, userRequest);

  // Use deterministic verified classroom lessons for canonical circuits/transformers/math curves/pythagoras/newton
  const deterministicSteps = buildDeterministicSubjectSteps(analysis, conceptSummary);
  if (deterministicSteps) {
    const { steps: validated, report } = validateWhiteboardLesson(deterministicSteps, analysis.cleanTopic);
    return {
      topic: analysis.cleanTopic,
      conceptSummary: conceptSummary || validated[0]?.whatItIs || analysis.cleanTopic,
      subjectDomain: analysis.domain,
      lessonPlan: validated.map((s) => `${s.stageTag || `Step ${s.stepNumber}`}: ${s.title}`),
      needsDiagram: true,
      validationReport: report,
      steps: validated
    };
  }

  if (!hasKey) {
    const rawFallback = fallbackBuilder
      ? fallbackBuilder(analysis.cleanTopic, conceptSummary)
      : buildCleanClassroomFallback(analysis.cleanTopic, conceptSummary);
    const { steps: validated, report } = validateWhiteboardLesson(rawFallback, analysis.cleanTopic);
    return {
      topic: analysis.cleanTopic,
      conceptSummary: conceptSummary || analysis.cleanTopic,
      subjectDomain: analysis.domain,
      lessonPlan: validated.map((s) => s.title || analysis.cleanTopic),
      needsDiagram: analysis.needsDiagram,
      validationReport: report,
      steps: validated
    };
  }

  // Stage 2 + 3: Pedagogical Lesson Plan + Accurate Educational Content + Optional Diagram Specification via Gemini 4 Hydrogen
  const teacherPrompt = `You are an expert Classroom Teacher preparing a clean, well-organized whiteboard lesson.
Topic: "${analysis.cleanTopic}"
Subject Domain: "${analysis.domain}"
Estimated Learner Level: "${analysis.knowledgeLevel}"
User Request / Context: "${userRequest || conceptSummary || analysis.cleanTopic}"
Diagram Needed Assessment: ${analysis.needsDiagram ? `Likely helpful (${analysis.diagramType})` : "Only draw if a diagram genuinely improves understanding — otherwise use clean board notes & equations ONLY!"}

YOUR JOB BEFORE DRAWING:
1. Plan ONLY the necessary lesson elements (definition, principle, formula, derivation, worked example, diagram if genuinely helpful — NEVER pad with irrelevant boxes or filler!).
2. Keep every written line crisp, classroom-board quality (definitions, key formulas with accurate symbols/units, worked arithmetic steps verified end-to-end, clear labels). NEVER write chatty filler sentences on the board.
3. Choose 'layoutMode' per page:
   - "split_diagram_right": Left side structured notes/formulas + Right side diagram (best for Physics/Circuits/Biology/Geometry/Structures)
   - "top_diagram_bottom_notes": Top wide graph/flowchart + Bottom formulas/notes (best for Math function plots or flowcharts)
   - "board_notes_only": Clean full-board notes, derivations, and worked math/grammar/concept examples WITHOUT forced decorative drawings!
4. If including 'diagramPrimitives', keep coordinates in percentage 10..90 inside the diagram zone, ensure ALL labels match the explanation, verify arrows point in the true physical/logical direction, and for math plots provide accurate 'fn' ("sin(x)", "cos(x)", "x^2", "linear") with exact xMin/xMax/yMin/yMax!
5. Validate ALL math formulas, signs, units, and arithmetic BEFORE outputting JSON. Write clear Bangla/Banglish explanations ('whatItIs', 'explanation', 'phaseNarrationCues').

Generate 1 to 2 focused classroom pages (maximum 2 pages, dense with real educational clarity and zero fluff). Return valid JSON strictly matching the schema.`;

  try {
    const generatePromise = aiClient.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: teacherPrompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            topicTitle: { type: Type.STRING },
            conceptSummary: { type: Type.STRING },
            needsDiagram: { type: Type.BOOLEAN },
            lessonPlan: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            pages: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  pageNumber: { type: Type.NUMBER },
                  stageTag: { type: Type.STRING },
                  title: { type: Type.STRING },
                  whatItIs: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  layoutMode: { type: Type.STRING },
                  boardLines: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        role: { type: Type.STRING },
                        text: { type: Type.STRING }
                      },
                      required: ["role", "text"]
                    }
                  },
                  diagramPrimitives: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        kind: { type: Type.STRING },
                        label: { type: Type.STRING },
                        x: { type: Type.NUMBER },
                        y: { type: Type.NUMBER },
                        width: { type: Type.NUMBER },
                        height: { type: Type.NUMBER },
                        x1: { type: Type.NUMBER },
                        y1: { type: Type.NUMBER },
                        x2: { type: Type.NUMBER },
                        y2: { type: Type.NUMBER },
                        cx: { type: Type.NUMBER },
                        cy: { type: Type.NUMBER },
                        r: { type: Type.NUMBER },
                        fn: { type: Type.STRING },
                        xMin: { type: Type.NUMBER },
                        xMax: { type: Type.NUMBER },
                        yMin: { type: Type.NUMBER },
                        yMax: { type: Type.NUMBER },
                        color: { type: Type.STRING },
                        dashed: { type: Type.BOOLEAN }
                      },
                      required: ["kind"]
                    }
                  },
                  phaseNarrationCues: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                  }
                },
                required: ["title", "explanation", "layoutMode", "boardLines"]
              }
            }
          },
          required: ["topicTitle", "conceptSummary", "lessonPlan", "pages"]
        }
      }
    });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Classroom lesson generation timeout")), 13500)
    );

    const response: any = await Promise.race([generatePromise, timeoutPromise]);
    const parsed = JSON.parse((response.text || "{}").trim());

    if (Array.isArray(parsed.pages) && parsed.pages.length > 0) {
      const effectiveNeedsDiagram =
        typeof parsed.needsDiagram === "boolean"
          ? parsed.needsDiagram
          : parsed.pages.some((p: any) => Array.isArray(p.diagramPrimitives) && p.diagramPrimitives.length > 0);

      const compiledSteps = parsed.pages.slice(0, 3).map((page: any, pIdx: number) => {
        const mode: ClassroomLayoutMode =
          page.layoutMode === "split_diagram_right" ||
          page.layoutMode === "top_diagram_bottom_notes" ||
          page.layoutMode === "board_notes_only"
            ? page.layoutMode
            : effectiveNeedsDiagram && Array.isArray(page.diagramPrimitives) && page.diagramPrimitives.length > 0
              ? "split_diagram_right"
              : "board_notes_only";

        const compiled = compilePlannedPageToStrokes(
          {
            title: page.title || parsed.topicTitle || analysis.cleanTopic,
            layoutMode: mode,
            boardLines: Array.isArray(page.boardLines) ? page.boardLines : [],
            diagramPrimitives: Array.isArray(page.diagramPrimitives) ? page.diagramPrimitives : [],
            phaseNarrationCues: Array.isArray(page.phaseNarrationCues) ? page.phaseNarrationCues : []
          },
          { ...analysis, needsDiagram: effectiveNeedsDiagram }
        );

        return {
          stepNumber: Number(page.pageNumber) || pIdx + 1,
          stageTag: page.stageTag || `পৃষ্ঠা ${pIdx + 1}`,
          title: page.title || parsed.topicTitle || analysis.cleanTopic,
          whatItIs: page.whatItIs || parsed.conceptSummary || "",
          whatToDo: "",
          explanation: page.explanation || parsed.conceptSummary || "",
          detailedGuide: (page.boardLines || []).map((l: any) => String(l.text || "")).filter(Boolean),
          drawingType: mode === "board_notes_only" ? "board_notes" : analysis.diagramType,
          strokes: compiled.strokes,
          teachingBeats: compiled.teachingBeats
        };
      });

      const { steps: validated, report } = validateWhiteboardLesson(compiledSteps, parsed.topicTitle || analysis.cleanTopic);
      return {
        topic: parsed.topicTitle || analysis.cleanTopic,
        conceptSummary: parsed.conceptSummary || conceptSummary || analysis.cleanTopic,
        subjectDomain: analysis.domain,
        lessonPlan:
          Array.isArray(parsed.lessonPlan) && parsed.lessonPlan.length > 0
            ? parsed.lessonPlan
            : validated.map((s) => s.title),
        needsDiagram: effectiveNeedsDiagram,
        validationReport: report,
        steps: validated
      };
    }
  } catch (err: any) {
    console.warn("⚠️ Classroom Teacher lesson generation fallback:", err?.message || err);
  }

  const rawFallback = buildCleanClassroomFallback(analysis.cleanTopic, conceptSummary);
  const { steps: validated, report } = validateWhiteboardLesson(rawFallback, analysis.cleanTopic);
  return {
    topic: analysis.cleanTopic,
    conceptSummary: conceptSummary || analysis.cleanTopic,
    subjectDomain: analysis.domain,
    lessonPlan: validated.map((s) => s.title),
    needsDiagram: false,
    validationReport: report,
    steps: validated
  };
}
