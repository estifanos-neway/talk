import type { CoachFeedback } from "./analysis/coach-schema";

/** Where a recording came from. Phase 1 only has "practice"; the extension and desktop app add the others. */
export type SessionSource = "practice" | "meeting" | "dictation";

/** "needs_speaker": an uploaded recording with several voices, waiting for the user to say which one is theirs. */
export type SessionStatus = "processing" | "needs_speaker" | "done" | "failed";

/** One recognised word with its timing and pronunciation result (from Azure). */
export interface AssessedWord {
  word: string;
  offsetMs: number;
  durationMs: number;
  /** 0-100. How close the pronunciation was to a native speaker's. */
  accuracy: number;
  /** "None" when fine; otherwise e.g. "Mispronunciation", "UnexpectedBreak", "MissingBreak", "Monotone". */
  errorType: string;
  /** Rhythm and tone problems on this word ("UnexpectedBreak", "MissingBreak", "Monotone"); absent on older results. */
  issues?: string[];
  phonemes: { phoneme: string; accuracy: number }[];
}

/** A stretch of speech with its timing, as recognised by the speech service. */
export interface TranscriptSegment {
  startMs: number;
  endMs: number;
  text: string;
}

/** One turn in a conversation: "me" is the user (mic track), "others" is everyone else (call audio). */
export interface ConversationTurn extends TranscriptSegment {
  speaker: "me" | "others";
}

export interface PronunciationResult {
  transcript: string;
  segments: TranscriptSegment[];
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

/** The skills tracked over time, each 0-100. */
export type SkillName = "pronunciation" | "fluency" | "grammar" | "vocabulary" | "clarity" | "prosody" | "relevance";

export const SKILLS: { key: SkillName; label: string; description: string }[] = [
  { key: "pronunciation", label: "Pronunciation", description: "How accurately you produce individual sounds and words." },
  { key: "fluency", label: "Fluency", description: "Smooth delivery: pace, pauses and filler words." },
  { key: "prosody", label: "Intonation & rhythm", description: "Stress, rhythm and melody that make speech easy to follow." },
  { key: "grammar", label: "Grammar", description: "Correct sentence structure, tenses and agreement." },
  { key: "vocabulary", label: "Vocabulary", description: "Range and precision of the words you choose." },
  { key: "clarity", label: "Clarity & structure", description: "How clearly your ideas are organised and expressed." },
  { key: "relevance", label: "Answers & explanations", description: "Whether you answer what was asked and explain what your listeners need." },
];

export type SkillScores = Record<SkillName, number | null>;

export interface SessionReport {
  pronunciation: PronunciationResult;
  fluency: FluencyMetrics;
  coach: CoachFeedback;
  skills: SkillScores;
  /** Full conversation, when the recording had a call-audio track. */
  conversation: ConversationTurn[] | null;
  /** Mic segments dropped because they were other people's voices leaking into the mic. */
  leakageRemoved: number;
  /** Saved clips of the user's own voice, keyed by moment index (recordings analysed since clips were enabled). */
  clips?: Record<number, { startMs: number; endMs: number }>;
  /**
   * One-second clips of single words where a sound came out differently, for "your accent" (hear yours next to the
   * clear version). Saved as <data dir>/clips/<session id>/w<index>.mp3; recordings analysed since 2026-11-25.
   */
  wordClips?: { skill: string; word: string; startMs: number; endMs: number }[];
  /** Which AI provider/model produced the coaching, for comparing providers later. */
  model: string;
  /** How much audio was sent to paid speech services (after removing long silences), for cost tracking. */
  usage?: {
    micMs: number;
    micSentMs: number;
    othersMs: number;
    othersSentMs: number;
    othersService: "openai" | "azure" | null;
  };
  /** Set when the recording had more speech than the learner's minutes left: only its start was analysed. */
  limit?: { analysedSec: number; recordedSec: number };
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
  /** For "needs_speaker": the voices found, so the user can pick theirs. */
  speakers: import("./speech/diarize").SpeakerSummary[] | null;
  /** The voice that sounds most like the user, when not certain enough to pick automatically. */
  suggestedSpeaker: string | null;
  /** Marked Keep: the clean-up job leaves its clips and transcript alone. */
  keep?: boolean;
}
