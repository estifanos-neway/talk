import { z } from "zod";
import type { SessionReport } from "../types";
import type { LanguageModel } from "../llm/types";
import { momentsFor } from "../moments";
import { describePhoneme } from "../phonemes";
import type { SkillState } from "./model";
import { pairsFor } from "./minimal-pairs";
import { isWordSwap, type Chapter } from "./planner";
import { SKILLS_BY_ID, type Skill } from "./skills";

/**
 * The material for a chapter's steps, built from the user's own recordings. Code picks the source material (the
 * user's sentences, clips and the planner's skill); the AI only writes small, typed pieces (a one-line rule, wrong
 * options, new practice sentences, prompts), and every piece is checked before it's used. Anything that fails a check
 * is dropped, so a chapter has fewer items rather than wrong ones.
 */
export const CONTENT_VERSION = 1;

/** A piece of the user's own recording: the saved clip, optionally just part of it. */
export interface ClipRef {
  url: string;
  fromMs?: number;
  toMs?: number;
}

export interface OwnSentence {
  said: string;
  better: string | null;
  clip: ClipRef | null;
  /** What led up to it, e.g. the question they were answering. */
  context: string | null;
}

interface Base {
  version: number;
  skill: string;
  /** One plain sentence: the rule or technique. */
  rule: string;
}

export interface GrammarContent extends Base {
  kind: "grammar";
  /** The user's own slip: tap the wrong part, then choose the fix. */
  spot: OwnSentence & { wrong: string; right: string; options: string[] };
  /** Two more sentences with the same kind of slip, about their kind of work. */
  more: { wrong: string; right: string }[];
  transfer: string;
  checkpoint: { say: string[]; prompt: string };
}

export interface PronunciationContent extends Base {
  kind: "pronunciation";
  /** The user's own words with this sound, with their voice where a clip covers them. */
  words: { text: string; clip: ClipRef | null }[];
  /** "Which one did you hear?" pairs (empty for rhythm skills). */
  pairs: [string, string][];
  sentences: string[];
  transfer: string;
  checkpoint: { words: string[]; sentence: string };
}

export interface StructureContent extends Base {
  kind: "structure";
  moment: OwnSentence;
  /** "What was missing?": the right answer first; the player shuffles. */
  missing: string[];
  /** The stronger answer in parts, in the right order; the player shuffles them. */
  parts: string[];
  transfer: string;
  checkpoint: string;
}

export interface FluencyContent extends Base {
  kind: "fluency";
  own: OwnSentence | null;
  /** A topic to tell again and again, shorter each time. */
  topic: string;
  /** For pace: a short passage to read at a steady pace. */
  passage: string;
  checkpoint: string;
}

export interface VocabularyContent extends Base {
  kind: "vocabulary";
  spot: OwnSentence & { weak: string; strong: string; options: string[] };
  transfer: string;
  checkpoint: string;
}

export type ChapterContent = GrammarContent | PronunciationContent | StructureContent | FluencyContent | VocabularyContent;

/** What the content builder needs from the rest of the app. */
export interface ContentDeps {
  model: LanguageModel;
  report: (sessionId: string) => Promise<SessionReport | null>;
  /** Short description of the user's work, from recent recordings (topics), to set exercises in their world. */
  context: string;
}

const SYSTEM = `You write short speaking exercises for an adult professional improving their spoken English at work.
- Plain, everyday workplace English. No idioms they wouldn't use at work.
- Keep everything short: exercises are tapped and spoken on a phone.
- Never invent facts about their company or people; keep examples generic to their kind of work.
- Accent is fine; the goal is being easy to understand.`;

export async function buildChapterContent(chapter: Chapter, state: SkillState, deps: ContentDeps): Promise<ChapterContent> {
  const skill = SKILLS_BY_ID.get(chapter.skill)!;
  switch (skill.axis) {
    case "grammar":
      return grammarContent(skill, state, deps);
    case "pronunciation":
      return pronunciationContent(skill, state, deps);
    case "structure":
      return structureContent(skill, state, deps);
    case "fluency":
      return fluencyContent(skill, state, deps);
    case "vocabulary":
      return vocabularyContent(skill, state, deps);
  }
}

// --- Grammar --------------------------------------------------------------------------------------------------

const GrammarDraft = z.object({
  rule: z.string().describe("One plain sentence explaining the rule behind the correction, under 20 words."),
  distractors: z.array(z.string()).describe("Two other versions of the corrected part that a learner might pick but are wrong. Same length, plausible, clearly incorrect."),
  more: z
    .array(z.object({ wrong: z.string(), right: z.string() }))
    .describe("Three new short sentences (6-14 words) about their kind of work, each with exactly the same kind of mistake, and the minimal correction."),
  transfer: z.string().describe("A question about their work that naturally makes them use this grammar when answering out loud. Under 20 words."),
  checkpointPrompt: z.string().describe("A different question of the same kind, under 20 words."),
});

const Verdicts = z.object({
  items: z.array(z.object({ id: z.number().int(), ok: z.boolean() })),
});

async function grammarContent(skill: Skill, state: SkillState, deps: ContentDeps): Promise<GrammarContent> {
  const ex = state.examples.find((e) => e.better && e.text !== e.better);
  if (!ex) throw new Error(`No example to build "${skill.id}" from`);
  const { wrong, right } = changedPart(ex.text, ex.better!);
  const draft = await deps.model.generateObject({
    system: SYSTEM,
    schemaName: "grammar_exercise",
    schema: GrammarDraft,
    prompt: `Skill: ${skill.label} (${skill.description})
They said: "${ex.text}"
Corrected: "${ex.better}"
The changed part: "${wrong}" -> "${right}"
Their work: ${deps.context}`,
  });

  // Checks: options must be distinct and actually wrong; new sentences must be minimal, real corrections.
  const distractors = unique(draft.distractors.map(tidy)).filter((d) => !same(d, right) && !same(d, wrong) && d.length > 0).slice(0, 2);
  const more = draft.more.filter((m) => !same(m.wrong, m.right) && changedTokens(m.wrong, m.right) <= 3 && words(m.right) >= 4 && words(m.right) <= 18);
  const verdicts = await verify(deps.model, [
    ...distractors.map((d, i) => ({ id: i, question: `In "${swap(ex.better!, right, d)}", is this sentence grammatically correct English?`, expect: false })),
    ...more.map((m, i) => ({ id: 100 + i, question: `"${m.wrong}" -> "${m.right}". Is the first sentence wrong because of ${skill.label.toLowerCase()}, and is the second a correct, minimal fix?`, expect: true })),
  ]);
  const goodDistractors = distractors.filter((_, i) => verdicts.get(i));
  const goodMore = more.filter((_, i) => verdicts.get(100 + i)).slice(0, 2);
  const own = await ownSentence(deps, ex, "grammar");

  return {
    version: CONTENT_VERSION,
    kind: "grammar",
    skill: skill.id,
    rule: tidy(draft.rule),
    // The user's own wrong version is always one of the options: it's certainly wrong, and it's the one to unlearn.
    spot: { ...own, wrong, right, options: unique([right, wrong, ...goodDistractors]).slice(0, 3) },
    more: goodMore,
    transfer: tidy(draft.transfer),
    checkpoint: { say: [own.better ?? ex.better!, ...goodMore.map((m) => m.right)].slice(0, 2), prompt: tidy(draft.checkpointPrompt) },
  };
}

// --- Pronunciation --------------------------------------------------------------------------------------------

const PronDraft = z.object({
  sentences: z.array(z.string()).describe("Three short sentences (6-14 words) about their kind of work, each using at least one of the given words."),
  transfer: z.string().describe("A question about their work they'd answer out loud using several of the given words. Under 20 words."),
});

async function pronunciationContent(skill: Skill, state: SkillState, deps: ContentDeps): Promise<PronunciationContent> {
  const ownWords = unique(state.examples.map((e) => e.text.toLowerCase()).filter((w) => /^[a-z'-]+$/.test(w))).slice(0, 4);
  const words = await Promise.all(
    ownWords.map(async (text) => {
      const ex = state.examples.find((e) => e.text.toLowerCase() === text)!;
      return { text, clip: await clipCovering(deps, ex.sessionId, ex.startMs, ex.endMs) };
    }),
  );
  const pairs = pairsFor(skill.id, ownWords);
  const practiseWords = ownWords.length ? ownWords : pairs.flat().slice(0, 4);
  const draft = await deps.model.generateObject({
    system: SYSTEM,
    schemaName: "pronunciation_exercise",
    schema: PronDraft,
    prompt: `Sound: ${skill.label} (${skill.description})
Words to use: ${practiseWords.join(", ")}
Their work: ${deps.context}`,
  });
  // Checks: each sentence must contain one of the words and be a sensible length.
  const sentences = draft.sentences.map(tidy).filter((s) => practiseWords.some((w) => new RegExp(`\\b${escape(w)}\\b`, "i").test(s)) && words_(s));
  const tip = skill.phonemes?.map((p) => describePhoneme(p).tip)[0];
  return {
    version: CONTENT_VERSION,
    kind: "pronunciation",
    skill: skill.id,
    rule: tip ?? skill.description,
    words,
    pairs,
    sentences: sentences.slice(0, 2),
    transfer: tidy(draft.transfer),
    checkpoint: { words: practiseWords.slice(0, 3), sentence: sentences[2] ?? sentences[0] ?? practiseWords.join(", ") },
  };
}

// --- Structure and answers ------------------------------------------------------------------------------------

const StructureDraft = z.object({
  rule: z.string().describe("One plain sentence: the technique that would have made the answer better, under 20 words."),
  missingRight: z.string().describe("What their answer was missing, in 3-8 words, e.g. 'The direct answer, up front'."),
  missingWrong: z.array(z.string()).describe("Two other plausible-sounding but wrong descriptions of what was missing, 3-8 words each."),
  parts: z
    .array(z.string())
    .describe("The stronger answer split into 3 or 4 consecutive parts, in order (main point first). Use its exact words; together they must form the whole stronger answer."),
  transfer: z.string().describe("A new, similar question a colleague might ask them at work. Under 20 words."),
  checkpoint: z.string().describe("Another similar question, different from the first. Under 20 words."),
});

async function structureContent(skill: Skill, state: SkillState, deps: ContentDeps): Promise<StructureContent> {
  const ex = state.examples.find((e) => e.better) ?? state.examples[0];
  if (!ex) throw new Error(`No example to build "${skill.id}" from`);
  const draft = await deps.model.generateObject({
    system: SYSTEM,
    schemaName: "structure_exercise",
    schema: StructureDraft,
    prompt: `Skill: ${skill.label} (${skill.description})
${ex.detail ? `They were asked or discussing: "${ex.detail}"\n` : ""}They said: "${ex.text}"
A stronger answer: "${ex.better ?? "(write one: same facts, main point first, short)"}"
Their work: ${deps.context}`,
  });
  // Check: the parts must rebuild the stronger answer (same words, same order), or the ordering step is dropped.
  const target = ex.better ?? draft.parts.join(" ");
  const parts = norm(draft.parts.join(" ")) === norm(target) && draft.parts.length >= 3 && draft.parts.length <= 4 ? draft.parts.map(tidy) : [];
  const own = await ownSentence(deps, ex, "answer");
  return {
    version: CONTENT_VERSION,
    kind: "structure",
    skill: skill.id,
    rule: tidy(draft.rule),
    moment: { ...own, better: target },
    missing: unique([draft.missingRight, ...draft.missingWrong].map(tidy)).slice(0, 3),
    parts,
    transfer: tidy(draft.transfer),
    checkpoint: tidy(draft.checkpoint),
  };
}

// --- Fluency --------------------------------------------------------------------------------------------------

const FluencyDraft = z.object({
  rule: z.string().describe("One plain sentence of advice for this skill, under 20 words."),
  topic: z.string().describe("A topic from their work they can talk about for a minute without preparing, phrased as an instruction, e.g. 'Explain what your team is working on this week'."),
  passage: z.string().describe("A 50-70 word paragraph about their kind of work, in natural spoken English, to read aloud at a steady pace."),
  checkpoint: z.string().describe("A different one-minute topic, phrased as an instruction."),
});

async function fluencyContent(skill: Skill, state: SkillState, deps: ContentDeps): Promise<FluencyContent> {
  const draft = await deps.model.generateObject({
    system: SYSTEM,
    schemaName: "fluency_exercise",
    schema: FluencyDraft,
    prompt: `Skill: ${skill.label} (${skill.description})
${state.examples[0] ? `From their recordings: ${state.examples.slice(0, 3).map((e) => `${e.text}${e.detail ? ` (${e.detail})` : ""}`).join(", ")}\n` : ""}Their work: ${deps.context}`,
  });
  const n = words(draft.passage);
  return {
    version: CONTENT_VERSION,
    kind: "fluency",
    skill: skill.id,
    rule: tidy(draft.rule),
    own: null,
    topic: tidy(draft.topic),
    passage: n >= 35 && n <= 100 ? tidy(draft.passage) : "",
    checkpoint: tidy(draft.checkpoint),
  };
}

// --- Vocabulary -----------------------------------------------------------------------------------------------

const VocabDraft = z.object({
  rule: z.string().describe("One plain sentence on why the better word works, under 20 words."),
  distractors: z.array(z.string()).describe("Two other words or phrases that would sound wrong or unnatural in that place."),
  transfer: z.string().describe("A question about their work they'd answer using the better word. Under 20 words."),
  checkpoint: z.string().describe("Another question of the same kind, under 20 words."),
});

async function vocabularyContent(skill: Skill, state: SkillState, deps: ContentDeps): Promise<VocabularyContent> {
  const ex = state.examples.find((e) => e.better && isWordSwap(e.text, e.better));
  if (!ex) throw new Error(`No short word swap to build "${skill.id}" from`);
  const draft = await deps.model.generateObject({
    system: SYSTEM,
    schemaName: "vocabulary_exercise",
    schema: VocabDraft,
    prompt: `They said: "${ex.text}". A better choice: "${ex.better}". ${ex.detail ? `Why: ${ex.detail}` : ""}
Their work: ${deps.context}`,
  });
  const options = [ex.better!, ...unique(draft.distractors.map(tidy)).filter((d) => !same(d, ex.better!) && !same(d, ex.text))].slice(0, 3);
  return {
    version: CONTENT_VERSION,
    kind: "vocabulary",
    skill: skill.id,
    rule: tidy(draft.rule),
    spot: { ...(await ownSentence(deps, ex, "words")), weak: ex.text, strong: ex.better!, options },
    transfer: tidy(draft.transfer),
    checkpoint: tidy(draft.checkpoint),
  };
}

// --- Helpers --------------------------------------------------------------------------------------------------

/** Asks the model yes/no questions in one call. Returns, per id, whether the answer matched what a valid item needs. */
async function verify(model: LanguageModel, checks: { id: number; question: string; expect: boolean }[]): Promise<Map<number, boolean>> {
  if (!checks.length) return new Map();
  const res = await model.generateObject({
    system: "You check English-language exercises. Answer each question strictly and literally. When unsure, answer false.",
    schemaName: "checks",
    schema: Verdicts,
    prompt: checks.map((c) => `${c.id}: ${c.question}`).join("\n"),
  });
  const answers = new Map(res.items.map((i) => [i.id, i.ok]));
  return new Map(checks.map((c) => [c.id, answers.get(c.id) === c.expect]));
}

/** Finds the user's sentence in its recording, with its clip when one was saved. */
async function ownSentence(deps: ContentDeps, ex: SkillState["examples"][number], kind: "grammar" | "answer" | "words"): Promise<OwnSentence> {
  const report = await deps.report(ex.sessionId);
  const fallback: OwnSentence = { said: ex.text, better: ex.better ?? null, clip: null, context: kind === "answer" ? (ex.detail ?? null) : null };
  if (!report) return fallback;
  const moment = momentsFor(report).find((m) => m.kind === kind && (same(m.choice.wrong, ex.text) || norm(m.said).includes(norm(ex.text))));
  if (!moment) return fallback;
  return {
    said: moment.said,
    better: moment.better,
    context: moment.context,
    clip: report.clips?.[moment.index] ? { url: `/api/sessions/${ex.sessionId}/clips/${moment.index}` } : null,
  };
}

/** A saved clip that contains this stretch of the recording, trimmed to it. */
async function clipCovering(deps: ContentDeps, sessionId: string, startMs?: number, endMs?: number): Promise<ClipRef | null> {
  if (startMs === undefined || endMs === undefined) return null;
  const report = await deps.report(sessionId);
  for (const [n, c] of Object.entries(report?.clips ?? {})) {
    if (c.startMs <= startMs && c.endMs >= endMs) return { url: `/api/sessions/${sessionId}/clips/${n}`, fromMs: startMs - c.startMs, toMs: endMs - c.startMs };
  }
  return null;
}

function diff(original: string, corrected: string) {
  const a = original.trim().split(/\s+/);
  const b = corrected.trim().split(/\s+/);
  let start = 0;
  while (start < a.length && start < b.length && norm(a[start]) === norm(b[start])) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && norm(a[a.length - 1 - end]) === norm(b[b.length - 1 - end])) end++;
  return { a, b, start, wrong: a.slice(start, a.length - end).join(" "), right: b.slice(start, b.length - end).join(" ") };
}

/** The part of a sentence that a correction changed: "yesterday I go there" -> "yesterday I went there" gives go/went. */
export function changedPart(original: string, corrected: string): { wrong: string; right: string } {
  const { a, b, start, wrong, right } = diff(original, corrected);
  // A pure deletion ("more shorter" -> "shorter") or insertion ("I go" -> "I will go"): include a neighbouring word, so
  // there's something to tap. The word after reads more naturally; the word before if it's at the end.
  if (!wrong || !right) {
    const afterA = a[start + words(wrong)];
    const afterB = b[start + words(right)];
    if (afterA && afterB && norm(afterA) === norm(afterB)) return { wrong: `${wrong} ${afterA}`.trim(), right: `${right} ${afterB}`.trim() };
    if (start > 0) return { wrong: `${a[start - 1]} ${wrong}`.trim(), right: `${b[start - 1]} ${right}`.trim() };
  }
  return { wrong: wrong || original, right: right || corrected };
}

/** How many words differ between two sentences (after the shared start and end). */
export function changedTokens(a: string, b: string): number {
  const { wrong, right } = diff(a, b);
  return Math.max(words(wrong), words(right));
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim();
const same = (a: string, b: string) => norm(a) === norm(b);
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
const words_ = (s: string) => words(s) >= 5 && words(s) <= 18;
const unique = <T,>(xs: T[]) => [...new Set(xs)];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const swap = (sentence: string, from: string, to: string) => {
  const i = sentence.toLowerCase().indexOf(from.toLowerCase());
  return i < 0 ? sentence : sentence.slice(0, i) + to + sentence.slice(i + from.length);
};
