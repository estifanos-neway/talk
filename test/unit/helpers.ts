import type { Observation } from "../../src/lib/curriculum/evidence";
import type { SessionReport } from "../../src/lib/types";

/** An observation for a rate skill. */
export function rateObs(skill: string, day: string, opportunities: number, errors: number, sessionId = `${skill}-${day}`, weight = 1): Observation {
  return { sessionId, skill, at: `${day}T10:00:00.000Z`, source: "meeting", opportunities, errors, score: null, weight, examples: [{ text: `ex ${day}`, better: `better ${day}` }] };
}

/** An observation for a score skill. */
export function scoreObs(skill: string, day: string, score: number, sessionId = `${skill}-${day}`, weight = 1): Observation {
  return { sessionId, skill, at: `${day}T10:00:00.000Z`, source: "meeting", opportunities: null, errors: null, score, weight, examples: [] };
}

const word = (w: string, phonemes: [string, number][], offsetMs = 0, issues?: string[]) => ({
  word: w,
  offsetMs,
  durationMs: 300,
  accuracy: Math.min(...phonemes.map((p) => p[1])),
  errorType: "None",
  issues,
  phonemes: phonemes.map(([phoneme, accuracy]) => ({ phoneme, accuracy })),
});

/** A small but complete analysed recording, for tests that need a real report. */
export function sampleReport(overrides: Partial<SessionReport> = {}): SessionReport {
  return {
    pronunciation: {
      transcript: "this sheet",
      segments: [],
      words: [word("this", [["dh", 90], ["ih", 40], ["s", 95]], 0, []), word("sheet", [["sh", 90], ["iy", 85], ["t", 30]], 400, ["Monotone"])],
      scores: { pronunciation: 80, accuracy: 80, fluency: 70, prosody: 75 },
      weakPhonemes: [],
    },
    fluency: { durationSec: 60, speakingTimeSec: 60, wordCount: 160, wordsPerMinute: 160, fillerCount: 8, fillersPerMinute: 8, fillers: [{ word: "um", count: 8 }], longPauseCount: 2, lexicalDiversity: 0.62 },
    coach: {
      summary: "",
      strengths: [],
      estimatedLevel: "B2",
      scores: { grammar: 70, vocabulary: 70, clarity: 55, relevance: 65 },
      grammarIssues: [
        { original: "he go", corrected: "he goes", explanation: "", category: "subject-verb agreement", skill: "gram.agreement" },
        { original: "yesterday I go", corrected: "yesterday I went", explanation: "", category: "verb tense" } as never,
      ],
      vocabularySuggestions: [
        { original: "do a decision", better: "make a decision", why: "", issue: "unnatural" },
        { original: "good", better: "strong", why: "", issue: "upgrade" },
      ],
      overusedWords: ["basically"],
      clarityFeedback: "",
      conversationFeedback: {
        overall: "",
        moments: [
          { context: "When?", whatYouSaid: "Well, so...", verdict: "partly answered", feedback: "", strongerAnswer: "Friday.", mainPointFirst: false, concise: true },
          { context: "Who?", whatYouSaid: "Sam.", verdict: "answered well", feedback: "", strongerAnswer: "", mainPointFirst: true, concise: true },
        ],
      },
      betterVersion: "",
      lessons: [],
    },
    skills: { pronunciation: 80, fluency: 70, prosody: 75, grammar: 70, vocabulary: 70, clarity: 55, relevance: 65 },
    conversation: [{ speaker: "others", startMs: 0, endMs: 100, text: "When?" }],
    leakageRemoved: 0,
    model: "test",
    ...overrides,
  };
}
