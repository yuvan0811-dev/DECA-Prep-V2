export type ChoiceLetter = 'A' | 'B' | 'C' | 'D';

export type QuestionFlag =
  | 'missing_key'
  | 'uncertain_text'
  | 'incomplete_choices'
  | 'missing_pi';

export interface ExamQuestion {
  number: number;
  prompt: string;
  choices: Record<ChoiceLetter, string>;
  correctAnswer: ChoiceLetter | null;
  rationale: string;
  performanceIndicator: string; // e.g. "CO:031" or ""
  instructionalArea: string; // e.g. "Communications" or ""
  sourceText: string; // e.g. "SOURCE: CO:031 — Explain the nature of..."
  flags: QuestionFlag[];
  originExamId?: string;
  originExamTitle?: string;
  originNumber?: number;
}

export interface ParseReport {
  pageCount: number;
  detectedSignals: string[];
  questionCount: number;
  matchedKeyCount: number;
  piDetectedCount: number;
  flaggedCount: number;
  keySectionDetected: boolean;
  warnings: string[];
}

export interface DecaExam {
  id: string;
  userId?: string;
  title: string;
  filename: string;
  sha256: string;
  cluster: string;
  testCode: string;
  year?: string;
  level?: string;
  isBuiltIn?: boolean;
  needsReview: boolean;
  parseReport: ParseReport;
  questions: ExamQuestion[];
  createdAtMs: number;
  updatedAtMs: number;
}

export type ExamMode = 'practice' | 'exam';
export type CheckTiming = 'immediate' | 'end';
export type AttemptStatus = 'in_progress' | 'completed';

export interface AttemptScore {
  correct: number;
  incorrect: number;
  unanswered: number;
  ungradable: number;
  gradableTotal: number;
  percentage: number;
}

export interface DecaAttempt {
  id: string;
  userId?: string;
  examId: string;
  examTitle: string;
  mode: ExamMode;
  checkTiming: CheckTiming;
  status: AttemptStatus;
  questionNumbers: number[];
  answers: Record<string, ChoiceLetter>;
  checkedNumbers: number[];
  flaggedNumbers: number[];
  currentIndex: number;
  elapsedSeconds: number;
  timeLimitSeconds: number | null;
  score: AttemptScore | null;
  startedAtMs: number;
  completedAtMs: number | null;
  updatedAtMs: number;
  isMixed?: boolean;
  customQuestions?: ExamQuestion[];
}

export interface PerformanceIndicatorStat {
  code: string;
  area: string;
  total: number;
  correct: number;
  missed: number;
  accuracy: number;
  recentAccuracy: number;
}

export interface ExamAccuracyStat {
  examId: string;
  examTitle: string;
  cluster: string;
  attempts: number;
  latestAttemptId: string;
  latestMode: ExamMode;
  latestScorePct: number;
  bestScorePct: number;
  avgScorePct: number;
  lastCompletedAtMs: number;
}

export interface PiProgressPoint {
  attemptId: string;
  sessionIndex: number;
  label: string;
  dateLabel: string;
  examTitle: string;
  mode: ExamMode;
  completedAtMs: number;
  overallAccuracy: number;
  cumulativeAccuracy: number;
  questionsAnswered: number;
  areaCumulative: Record<string, number>;
  areaSession: Record<string, number>;
  piCumulative: Record<string, number>;
}

export interface AreaProgressSummary {
  prefix: string;
  name: string;
  total: number;
  correct: number;
  missed: number;
  accuracy: number;
  piCount: number;
  trendDelta: number | null;
}

export interface StudyStatistics {
  completedAttempts: number;
  overallAccuracy: number | null;
  totalAnswered: number;
  totalCorrect: number;
  totalMissed: number;
  piQuestionCount: number;
  weakPIs: PerformanceIndicatorStat[];
  byExam: ExamAccuracyStat[];
  timeline: PiProgressPoint[];
  areaSummaries: AreaProgressSummary[];
}

export type SyncState = 'idle' | 'syncing' | 'synced' | 'error';

export const INSTRUCTIONAL_AREAS: Record<string, string> = {
  BL: 'Business Law',
  CO: 'Communications',
  CR: 'Customer Relations',
  EC: 'Economics',
  EI: 'Emotional Intelligence',
  EN: 'Entrepreneurship',
  FI: 'Financial Analysis',
  FM: 'Financial Management',
  HR: 'Human Resources Management',
  IM: 'Information Management',
  MK: 'Marketing',
  MP: 'Market Planning',
  NF: 'Information Management',
  OP: 'Operations',
  PD: 'Professional Development',
  PI: 'Pricing',
  PM: 'Product / Service Management',
  PR: 'Promotion',
  QM: 'Quality Management',
  RM: 'Risk Management',
  SE: 'Selling',
  SM: 'Strategic Management',
  CM: 'Channel Management',
  HT: 'Hospitality & Tourism',
  BA: 'Business Administration',
};

export function getInstructionalAreaName(piCode: string): string {
  const prefix = piCode.trim().toUpperCase().split(':')[0];
  return INSTRUCTIONAL_AREAS[prefix] || (prefix ? `Area ${prefix}` : 'General');
}
