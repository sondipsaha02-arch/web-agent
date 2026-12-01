export type ConnectionState = "disconnected" | "connecting" | "listening" | "speaking" | "thinking";

export interface ResearchSource {
  title: string;
  url: string;
  domain?: string;
  verified?: boolean;
  snippet?: string;
  imageUrl?: string;
  favicon?: string;
  images?: Array<{ title?: string; imageUrl: string; sourceUrl?: string }>;
}

export interface VisualSearchResult {
  title: string;
  imageUrl: string;
  sourceUrl?: string;
  domain?: string;
}

export interface Transcription {
  id: string;
  text: string;
  isUser: boolean;
  timestamp: Date;
  isResearch?: boolean;
  isSearching?: boolean;
  topic?: string;
  sources?: ResearchSource[];
  imageUrl?: string;
  visualImages?: VisualSearchResult[];
  isDecisionCard?: boolean;
  decisionData?: {
    dilemma: string;
    options: Array<{
      optionTitle: string;
      summary?: string;
      pros?: string[];
      cons?: string[];
      tradeOffs?: string;
    }>;
    recommendation?: string;
  };
}

export interface Reminder {
  id: string;
  text: string;
  time: string;
  active: boolean;
  dueTimestamp?: number;
  totalDurationMs?: number;
}

export interface ActiveTimer {
  id: string;
  label: string;
  durationSeconds: number;
  remainingSeconds: number;
  totalSeconds: number;
  status: "running" | "paused" | "completed";
  createdAt: number;
  expiresAt: number;
  isReminder?: boolean;
}

export type AmbientSoundType = "rain" | "forest" | "waves" | "off";

export interface ActiveTool {
  id: string;
  name: string;
  args: any;
  status: "running" | "completed" | "failed";
  result?: string;
}

export type DeviceAgentStatus = "offline" | "connecting" | "connected";

export interface AllowedApplication {
  name: string;
  category: string;
  description: string;
  logo: string;
  autoApprove: boolean;
}

export interface DeviceLog {
  id: string;
  timestamp: Date;
  action: string;
  status: "success" | "pending" | "denied";
  details: string;
}

export interface PendingApproval {
  id: string;
  name: string;
  args: any;
  resolve: (approved: boolean) => void;
}

export interface MemorySnippet {
  id: string;
  text: string;
  category: string;
  confidence?: "confirmed" | "observation";
  timestamp: string;
  updatedAt?: string;
  embedding?: number[];
}

export interface UserProfile {
  name: string;
  personality: string;
  interests: string[];
  goals: string[];
}

export type ThemeMode = "classic" | "blackhole";
export type CharacterDesign = "astro_bot" | "eve_android" | "cyber_bot" | "mecha_neko" | "celestial_core" | "minimal";

export interface UserPreferences {
  theme_mode?: ThemeMode;
  character_design?: CharacterDesign;
  speaking_style: string;
  favorite_topics: string[];
  voice_name?: string;
  character_personality?: string;
  proactive_coaching?: boolean;
  oviman_behavior?: boolean;
  vocal_sfx?: boolean;
  avatar_scale?: number;
  avatar_offset_x?: number;
  avatar_offset_y?: number;
  wave_rotation_deg?: number;
  wave_scale?: number;
  wave_offset_x?: number;
  wave_offset_y?: number;
  screen_share_mode?: "entire" | "tab";
  background_keep_alive?: boolean;
  user_title?: string;
  card_view?: boolean;
  card_search?: boolean;
}

export interface UserHistory {
  important_events: string[];
  previous_projects: string[];
}

export interface SpeakerProfile {
  id: string;
  name: string;
  relationship: string;
  preferences?: string;
  notes?: string;
  lastSpokeAt?: string;
}

export interface ActiveSpeaker {
  name: string;
  relationship?: string;
  confidence?: string;
}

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
  mood?: MusicMoodState | string;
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

export interface LongTermMemory {
  user_profile: UserProfile;
  preferences: UserPreferences;
  history: UserHistory;
  memories: MemorySnippet[];
  speakers?: SpeakerProfile[];
  active_speaker?: ActiveSpeaker;
  music_profile?: MusicPreferenceProfile;
}

export interface ActiveDraft {
  id: string;
  title: string;
  contentType: "script" | "email" | "article" | "code" | "notes" | "letter" | "general";
  content: string;
  summary?: string;
  createdAt: number;
  updatedAt: number;
}

export interface LiveProcessStep {
  id: string;
  label: string;
  status: "pending" | "active" | "completed" | "error";
  details?: string;
}

export interface LiveProcessState {
  id: string;
  taskTitle: string;
  isProcessing: boolean;
  currentStepLabel: string;
  steps: LiveProcessStep[];
  progressPercent: number;
  voiceNotice?: string;
  startTime: number;
  estimatedTime?: string;
}

export type WhiteboardStrokeKind =
  | "path"
  | "curve"
  | "circle"
  | "ellipse"
  | "rect"
  | "triangle"
  | "line"
  | "arrow"
  | "text"
  | "formula"
  | "resistor"
  | "capacitor"
  | "inductor"
  | "voltage_source"
  | "battery"
  | "ground"
  | "switch"
  | "diode"
  | "transformer_core"
  | "grid_axes"
  | "function_plot"
  | "node_box";

export interface WhiteboardStroke {
  id?: string;
  kind: WhiteboardStrokeKind;
  d?: string;
  cx?: number;
  cy?: number;
  r?: number;
  rx?: number;
  ry?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  points?: Array<{ x: number; y: number }>;
  text?: string;
  label?: string;
  sublabel?: string;
  fn?: string;
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  turns?: number;
  fontSize?: number;
  color?: string;
  fill?: string;
  strokeWidth?: number;
  dashed?: boolean;
  stepLabel?: string;
  phaseIndex?: number;
  textAlign?: "left" | "center" | "right";
}

export interface WhiteboardElement {
  id: string;
  type: "box" | "circle" | "arrow" | "line" | "text" | "formula" | "code" | "badge" | "highlight";
  label: string;
  sublabel?: string;
  x: number; // Percentage 0 - 100
  y: number; // Percentage 0 - 100
  toX?: number; // Percentage 0 - 100 (for lines and arrows)
  toY?: number; // Percentage 0 - 100 (for lines and arrows)
  color?: string;
  bgColor?: string;
  width?: number;
  height?: number;
  details?: string;
}

export interface WhiteboardTeachingBeat {
  beatIndex: number;
  title: string;
  narrationCue: string;
  pointerX: number; // 0 - 1000 SVG board coordinate
  pointerY: number; // 0 - 600 SVG board coordinate
  radius?: number;  // Highlight circle/spotlight radius (35 - 110)
  action?: "point" | "circle" | "underline" | "spotlight";
  highlightStrokeIndices?: number[];
}

export interface WhiteboardPointerEvent {
  stepIndex?: number;
  x: number;
  y: number;
  radius?: number;
  label?: string;
  caption?: string;
  action?: "point" | "circle" | "underline" | "spotlight";
  highlightStrokeIndices?: number[];
  timestamp?: number;
}

export type WhiteboardSubjectDomain =
  | "electrical_engineering"
  | "mathematics"
  | "physics"
  | "computer_science"
  | "chemistry"
  | "biology"
  | "general";

export interface WhiteboardLessonStep {
  stepNumber: number;
  stageTag?: string;
  title: string;
  whatItIs?: string;
  whatToDo?: string;
  explanation: string;
  detailedGuide?: string[];
  drawingType?: string;
  strokes?: WhiteboardStroke[];
  teachingBeats?: WhiteboardTeachingBeat[];
  elements?: WhiteboardElement[];
  teacherSpeech?: string;
}

export interface WhiteboardSession {
  id: string;
  topic: string;
  conceptSummary: string;
  subjectDomain?: WhiteboardSubjectDomain;
  lessonPlan?: string[];
  needsDiagram?: boolean;
  validationReport?: {
    passed: boolean;
    issues: string[];
    correctionsApplied: string[];
  };
  activeStepIndex: number;
  steps: WhiteboardLessonStep[];
  createdAt: number;
  updatedAt: number;
}

export interface CalculationData {
  expression: string;
  result: string;
  operationType?: string;
  steps?: string;
  speechAnswer?: string;
  timestamp?: number;
}

export interface ClockData {
  time12: string;
  time24?: string;
  timePeriodBn: string;
  timePeriodEn: string;
  dayNameBn: string;
  dayNameEn: string;
  dateBn: string;
  dateEn: string;
  timezone: string;
  timestamp?: number;
}

