import type { SessionReport, SessionSource } from "../types";
import { GRAMMAR_SKILL_IDS, SKILL_FOR_PHONEME, SKILLS_BY_ID } from "./skills";

/**
 * Turns one analysed recording into evidence per skill ("observations"). Pure and deterministic: it only reads the
 * stored report, so every recording can be re-scored for free whenever these rules change (bump EXTRACTOR_VERSION).
 */
export const EXTRACTOR_VERSION = 3;

export interface EvidenceExample {
  /** What was said, e.g. the word or the sentence. */
  text: string;
  /** The better version, when there is one. */
  better?: string;
  /** Where in the recording, for playing the user's own voice. */
  startMs?: number;
  endMs?: number;
  /** Short extra detail, e.g. the sound that was unclear. */
  detail?: string;
}

/** Where evidence came from: a recording, or a kept try in a path chapter (weaker, practice-only evidence). */
export type ObservationSource = SessionSource | "chapter";

/** Chapter tries are prompted and short, so they count for half of a practice recording of the same length. */
export const CHAPTER_EVIDENCE_FACTOR = 0.5;

export interface Observation {
  sessionId: string;
  skill: string;
  /** When the recording was made (ISO). */
  at: string;
  source: ObservationSource;
  /** rate skills: chances to make the mistake, and mistakes made. */
  opportunities: number | null;
  errors: number | null;
  /** score skills: 0-100, higher is better. */
  score: number | null;
  /** How much to trust this recording's evidence, 0-1 (short or read-aloud recordings count less). */
  weight: number;
  /** Length of the recording it came from, in seconds, when known (to count minutes of speech). */
  seconds?: number;
  examples: EvidenceExample[];
}

export interface RecordingForEvidence {
  id: string;
  createdAt: string;
  source: SessionSource;
  topic: string | null;
  report: SessionReport;
}

/** Accuracy below this counts a sound as unclear. Azure's own "mispronunciation" cut-off is 60. */
const UNCLEAR_BELOW = 60;
/** The coach lists at most about 8 grammar mistakes, so on long recordings only this many words count as opportunities. */
const GRAMMAR_WORDS_REVIEWED = 400;
const WORDS_PER_CLAUSE = 8;
/** Read-aloud and practice recordings are easier than real conversations, so they count for less. */
export const PRACTICE_FACTOR = 0.8;
const SOURCE_FACTOR: Record<SessionSource, number> = { meeting: 1, practice: PRACTICE_FACTOR, dictation: 0.8 };
const CONSONANTS = new Set(["p", "b", "t", "d", "k", "g", "f", "v", "th", "dh", "s", "z", "sh", "zh", "ch", "jh", "m", "n", "ng", "l", "r"]);

export function extractObservations(rec: RecordingForEvidence): Observation[] {
  const { report } = rec;
  const speakingSec = report.fluency?.speakingTimeSec ?? 0;
  const weight = round(Math.min(1, speakingSec / 30) * SOURCE_FACTOR[rec.source], 3);
  if (weight <= 0) return [];
  const out: Observation[] = [];
  const base = { sessionId: rec.id, at: rec.createdAt, source: rec.source, weight };
  const rate = (skill: string, opportunities: number, errors: number, examples: EvidenceExample[] = []) => {
    if (opportunities > 0) out.push({ ...base, skill, opportunities, errors: Math.min(errors, opportunities), score: null, examples: examples.slice(0, 3) });
  };
  const score = (skill: string, value: number | null | undefined, examples: EvidenceExample[] = [], w = 1) => {
    if (typeof value === "number" && Number.isFinite(value)) out.push({ ...base, weight: round(weight * w, 3), skill, opportunities: null, errors: null, score: clamp(Math.round(value), 0, 100), examples });
  };

  // --- Pronunciation: each sound occurrence is a chance; unclear ones are mistakes. -------------------------------
  const words = (report.pronunciation?.words ?? []).filter((w) => w.errorType !== "Omission" && w.errorType !== "Insertion");
  for (const t of soundTallies(words)) rate(t.skill, t.n, t.bad, t.examples);

  // Rhythm and melody: only recordings analysed since Azure's prosody feedback was stored have `issues`.
  if (words.some((w) => Array.isArray(w.issues))) {
    const breaks = words.filter((w) => w.issues?.some((i) => i === "UnexpectedBreak" || i === "MissingBreak"));
    const flat = words.filter((w) => w.issues?.includes("Monotone"));
    const ex = (w: (typeof words)[number], detail: string) => ({ text: clean(w.word), startMs: w.offsetMs, endMs: w.offsetMs + w.durationMs, detail });
    rate("pron.phrasing", words.length, breaks.length, breaks.slice(0, 3).map((w) => ex(w, w.issues!.includes("UnexpectedBreak") ? "paused mid-phrase" : "no pause")));
    rate("pron.intonation", words.length, flat.length, flat.slice(0, 3).map((w) => ex(w, "flat")));
  }

  // --- Fluency ------------------------------------------------------------------------------------------------
  const f = report.fluency;
  if (f && f.wordCount > 0) {
    rate("flu.fillers", f.wordCount, f.fillerCount, f.fillers.slice(0, 3).map((x) => ({ text: x.word, detail: `${x.count}×` })));
    rate("flu.pausing", f.wordCount, f.longPauseCount);
    if (f.wordsPerMinute > 0 && speakingSec >= 20) score("flu.pace", paceScore(f.wordsPerMinute), [{ text: `${Math.round(f.wordsPerMinute)} words a minute` }]);
  }
  score("flu.smoothness", report.pronunciation?.scores?.fluency, [], 0.7);

  // --- Grammar: mistakes per clause, each tagged with a grammar skill. ----------------------------------------------
  const coach = report.coach;
  const wordCount = f?.wordCount ?? words.length;
  const clauses = Math.max(1, Math.round(Math.min(wordCount, GRAMMAR_WORDS_REVIEWED) / WORDS_PER_CLAUSE));
  const byGrammarSkill = new Map<string, EvidenceExample[]>();
  for (const g of coach?.grammarIssues ?? []) {
    const id = grammarSkillFor(g);
    byGrammarSkill.set(id, [...(byGrammarSkill.get(id) ?? []), { text: g.original, better: g.corrected, detail: g.explanation }]);
  }
  for (const id of GRAMMAR_SKILL_IDS) {
    if (!SKILLS_BY_ID.get(id)?.measured) continue;
    const found = byGrammarSkill.get(id) ?? [];
    rate(id, clauses, found.length, found);
  }

  // --- Vocabulary ---------------------------------------------------------------------------------------------
  const suggestions = coach?.vocabularySuggestions ?? [];
  // Only real problems count; "upgrades" are fine words that could be better. Older analyses don't say which, so
  // each of their suggestions counts as a third of a mistake.
  const vocabWeight = (s: (typeof suggestions)[number]) => (s.issue === "wrong" ? 1 : s.issue === "unnatural" ? 0.5 : s.issue === "upgrade" ? 0 : 0.3);
  const vocabProblems = suggestions.filter((s) => vocabWeight(s) > 0);
  rate(
    "voc.word_choice",
    clauses,
    vocabProblems.reduce((n, s) => n + vocabWeight(s), 0),
    vocabProblems.map((s) => ({ text: s.original, better: s.better, detail: s.why })),
  );
  if (f && f.wordCount >= 60) score("voc.range", (f.lexicalDiversity - 0.4) * 250, (coach?.overusedWords ?? []).slice(0, 3).map((w) => ({ text: w, detail: "used a lot" })));

  // --- Structure and answers ------------------------------------------------------------------------------------
  // Holistic AI scores are less precise than counts, so they count for a little less.
  score("disc.structure", coach?.scores?.clarity, [], 0.7);
  const hasContext = Boolean(report.conversation?.some((t) => t.speaker === "others")) || Boolean(rec.topic);
  if (hasContext) score("int.listener_fit", coach?.scores?.relevance, [], 0.7);

  const moments = coach?.conversationFeedback?.moments ?? [];
  if (moments.length) {
    const missed = moments.filter((m) => m.verdict !== "answered well");
    const errors = moments.reduce((sum, m) => sum + (m.verdict === "missed the point" ? 1 : m.verdict === "partly answered" ? 0.5 : 0), 0);
    rate("int.answered", moments.length, errors, missed.map((m) => ({ text: m.whatYouSaid, better: m.strongerAnswer || undefined, detail: m.context })));
    const withFirst = moments.filter((m) => typeof m.mainPointFirst === "boolean");
    if (withFirst.length) {
      const late = withFirst.filter((m) => !m.mainPointFirst);
      rate("disc.main_point_first", withFirst.length, late.length, late.map((m) => ({ text: m.whatYouSaid, better: m.strongerAnswer || undefined, detail: m.context })));
    }
    const withConcise = moments.filter((m) => typeof m.concise === "boolean");
    if (withConcise.length) {
      const long = withConcise.filter((m) => !m.concise);
      rate("disc.concise", withConcise.length, long.length, long.map((m) => ({ text: m.whatYouSaid, better: m.strongerAnswer || undefined, detail: m.context })));
    }
  }

  return out;
}

type ScoredSounds = { word: string; offsetMs?: number; durationMs?: number; phonemes?: { phoneme: string; accuracy: number }[] };

/** Each sound occurrence is a chance; unclear ones are mistakes. Per pronunciation skill, with the clearest examples. */
export function soundTallies(words: ScoredSounds[]): { skill: string; n: number; bad: number; examples: EvidenceExample[] }[] {
  const sounds = new Map<string, { n: number; bad: number; worst: { acc: number; ex: EvidenceExample }[] }>();
  for (const w of words) {
    const phonemes = (w.phonemes ?? []).filter((p) => p.phoneme);
    phonemes.forEach((p, i) => {
      const ex = { text: clean(w.word), startMs: w.offsetMs, endMs: w.offsetMs !== undefined && w.durationMs !== undefined ? w.offsetMs + w.durationMs : undefined, detail: p.phoneme };
      // A word's last consonant counts towards "word endings" instead of its sound group, so it isn't counted twice.
      const isFinal = i === phonemes.length - 1 && phonemes.length > 1 && CONSONANTS.has(p.phoneme);
      const skill = isFinal ? "pron.final_consonants" : SKILL_FOR_PHONEME.get(p.phoneme);
      if (!skill) return;
      const t = sounds.get(skill) ?? { n: 0, bad: 0, worst: [] };
      t.n++;
      if (p.accuracy < UNCLEAR_BELOW) {
        t.bad++;
        t.worst.push({ acc: p.accuracy, ex });
      }
      sounds.set(skill, t);
    });
  }
  return [...sounds].map(([skill, t]) => ({ skill, n: t.n, bad: t.bad, examples: worstDistinct(t.worst) }));
}

/** 100 inside a comfortable 120-170 words a minute, falling off outside it. */
export function paceScore(wpm: number): number {
  if (wpm >= 120 && wpm <= 170) return 100;
  const off = wpm < 120 ? 120 - wpm : wpm - 170;
  return clamp(Math.round(100 - off * 2), 0, 100);
}

/**
 * Which grammar skill a mistake belongs to. Newer analyses tag it directly (`skill`); older ones only have a free-text
 * category, which is matched by keywords (checked in order, most specific first).
 */
export function grammarSkillFor(issue: { category?: string; skill?: string; explanation?: string }): string {
  if (issue.skill && SKILLS_BY_ID.get(issue.skill)?.axis === "grammar") return issue.skill;
  const text = `${issue.category ?? ""} ${issue.category ? "" : (issue.explanation ?? "")}`.toLowerCase();
  for (const [id, pattern] of GRAMMAR_KEYWORDS) if (pattern.test(text)) return id;
  return "gram.missing_words"; // "missing word", "incomplete sentence", or anything unrecognised
}

const GRAMMAR_KEYWORDS: [string, RegExp][] = [
  ["gram.conditionals", /conditional|\bif[- ]clause/],
  ["gram.questions", /question|interrogative|inversion/],
  ["gram.agreement", /agreement|subject[- ]verb|concord/],
  ["gram.tense", /tense|aspect|past|present perfect|future|continuous|progressive|time reference/],
  ["gram.articles", /article|\ba\/an\b|determiner|\bthe\b/],
  ["gram.prepositions", /preposition/],
  ["gram.plurals", /plural|singular|countable|uncountable|quantifier|much\/many/],
  ["gram.word_order", /word order|order of|placement/],
  ["gram.verb_patterns", /infinitive|gerund|modal|verb (form|pattern)|auxiliary|passive|phrasal/],
  ["gram.pronouns", /pronoun|reference|possessive/],
  ["gram.word_forms", /adjective|adverb|word form|part of speech|compound|comparative|superlative|noun form/],
  ["gram.missing_words", /missing|omitted|omission|incomplete|fragment|subject/],
];

function worstDistinct(items: { acc: number; ex: EvidenceExample }[]): EvidenceExample[] {
  const seen = new Set<string>();
  return [...items]
    .sort((a, b) => a.acc - b.acc)
    .filter(({ ex }) => !seen.has(ex.text.toLowerCase()) && seen.add(ex.text.toLowerCase()))
    .slice(0, 3)
    .map((x) => x.ex);
}

const clean = (w: string) => w.replace(/[^\p{L}\p{N}'’-]/gu, "");
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round = (v: number, dp: number) => Math.round(v * 10 ** dp) / 10 ** dp;
