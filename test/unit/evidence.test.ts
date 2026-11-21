import { describe, expect, it } from "vitest";
import { extractObservations, grammarSkillFor, paceScore } from "../../src/lib/curriculum/evidence";
import type { SessionReport } from "../../src/lib/types";

const word = (w: string, phonemes: [string, number][], offsetMs = 0, issues?: string[]) => ({
  word: w,
  offsetMs,
  durationMs: 300,
  accuracy: Math.min(...phonemes.map((p) => p[1])),
  errorType: "None",
  issues,
  phonemes: phonemes.map(([phoneme, accuracy]) => ({ phoneme, accuracy })),
});

function report(overrides: Partial<SessionReport> = {}): SessionReport {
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

const extract = (r = report()) => extractObservations({ id: "s1", createdAt: "2026-11-20T10:00:00Z", source: "meeting", topic: null, report: r });
const get = (id: string, obs = extract()) => obs.find((o) => o.skill === id);

describe("evidence extraction", () => {
  it("counts sounds per contrast, and word endings separately", () => {
    expect(get("pron.vowel.ih_iy")).toMatchObject({ opportunities: 2, errors: 1 });
    expect(get("pron.final_consonants")).toMatchObject({ opportunities: 2, errors: 1 });
    expect(get("pron.final_consonants")!.examples[0].text).toBe("sheet");
    // "s" in "this" is a word ending, so the s/z/sh group only gets the "sh" in "sheet".
    expect(get("pron.cons.s_z_sh")).toMatchObject({ opportunities: 1, errors: 0 });
  });

  it("reads rhythm and melody only when the analysis has it", () => {
    expect(get("pron.intonation")).toMatchObject({ opportunities: 2, errors: 1 });
    const old = report();
    old.pronunciation.words = old.pronunciation.words.map(({ issues: _, ...w }) => w);
    expect(get("pron.intonation", extract(old))).toBeUndefined();
  });

  it("turns fillers, grammar and answers into rates", () => {
    expect(get("flu.fillers")).toMatchObject({ opportunities: 160, errors: 8 });
    expect(get("gram.agreement")).toMatchObject({ opportunities: 20, errors: 1 });
    expect(get("gram.tense")).toMatchObject({ errors: 1 });
    expect(get("gram.articles")).toMatchObject({ errors: 0 });
    expect(get("int.answered")).toMatchObject({ opportunities: 2, errors: 0.5 });
    expect(get("disc.main_point_first")).toMatchObject({ opportunities: 2, errors: 1 });
    expect(get("disc.structure")!.score).toBe(55);
    expect(get("voc.word_choice")).toMatchObject({ errors: 0.5 });
  });

  it("trusts short recordings less", () => {
    const short = report();
    short.fluency = { ...short.fluency, speakingTimeSec: 15 };
    expect(get("flu.fillers", extract(short))!.weight).toBe(0.5);
  });

  it("maps old free-text grammar categories to skills", () => {
    expect(grammarSkillFor({ category: "plural nouns" })).toBe("gram.plurals");
    expect(grammarSkillFor({ category: "prepositions and articles" })).toBe("gram.articles");
    expect(grammarSkillFor({ category: "compound adjectives" })).toBe("gram.word_forms");
    expect(grammarSkillFor({ category: "Verb tense" })).toBe("gram.tense");
    expect(grammarSkillFor({ category: "indirect question word order" })).toBe("gram.questions");
  });

  it("scores pace", () => {
    expect(paceScore(150)).toBe(100);
    expect(paceScore(200)).toBe(40);
  });
});
