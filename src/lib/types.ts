import type { CoachFeedback } from "./analysis/coach-schema";

/** Where a recording came from. Phase 1 only has "practice"; the extension and desktop app add the others. */
export type SessionSource = "practice" | "meeting" | "dictation";

export type SessionStatus = "processing" | "done" | "failed";

/** One recognised word with its timing and pronunciation result (from Azure). */
export interface AssessedWord {
  word: string;
  offsetMs: number;
  durationMs: number;
  /** 0-100. How close the pronunciation was to a native speaker's. */
  accuracy: number;
  /** "None" when fine; otherwise e.g. "Mispronunciation", "UnexpectedBreak", "MissingBreak", "Monotone". */
  errorType: string;
  phonemes: { phoneme: string; accuracy: number }[];
}

export interface PronunciationResult {
  transcript: string;
  words: AssessedWord[];
  scores: {
    pronunciation: number;
    accuracy: number;
    fluency: number;
    prosody: number | null;
  };
  /** Sounds the speaker struggled with most, worst first. */
  weakPhonemes: { phoneme: string; averageAccuracy: number; count: number; exampleWords: string[] }[];
}

export interface FluencyMetrics {
  durationSec: number;
  speakingTimeSec: number;
  wordCount: number;
  wordsPerMinute: number;
  fillerCount: number;
  fillersPerMinute: number;
  fillers: { word: string; count: number }[];
  longPauseCount: number;
  /** Unique words / total words, on a sliding window so long recordings aren't penalised. */
  lexicalDiversity: number;
}

/** The six skills tracked over time, each 0-100. */
export type SkillName = "pronunciation" | "fluency" | "grammar" | "vocabulary" | "clarity" | "prosody";

export const SKILLS: { key: SkillName; label: string; description: string }[] = [
  { key: "pronunciation", label: "Pronunciation", description: "How accurately you produce individual sounds and words." },
  { key: "fluency", label: "Fluency", description: "Smooth delivery: pace, pauses and filler words." },
  { key: "prosody", label: "Intonation & rhythm", description: "Stress, rhythm and melody that make speech easy to follow." },
  { key: "grammar", label: "Grammar", description: "Correct sentence structure, tenses and agreement." },
  { key: "vocabulary", label: "Vocabulary", description: "Range and precision of the words you choose." },
  { key: "clarity", label: "Clarity & structure", description: "How clearly your ideas are organised and expressed." },
];

export type SkillScores = Record<SkillName, number | null>;

export interface SessionReport {
  pronunciation: PronunciationResult;
  fluency: FluencyMetrics;
  coach: CoachFeedback;
  skills: SkillScores;
  /** Which AI provider/model produced the coaching, for comparing providers later. */
  model: string;
}

export interface SessionRecord {
  id: string;
  createdAt: string;
  source: SessionSource;
  topic: string | null;
  status: SessionStatus;
  error: string | null;
  durationSec: number | null;
  report: SessionReport | null;
}
