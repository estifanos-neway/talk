import type { ChapterContent, ClipRef, FluencyContent, GrammarContent, PronunciationContent, StructureContent, VocabularyContent } from "./content";
import { stepsFor, type Chapter, type StepKind } from "./planner";
import { SKILLS_BY_ID, type Skill } from "./skills";

/**
 * Turns a chapter and its stored exercises into the screens of the chapter player. Pure, so the same steps are built
 * on the page (to show them) and in the API (to score an attempt against the step the user is really on).
 *
 * Every step has a big title, one short hint and one interaction. Choices are shuffled with a seed from the chapter,
 * so the order is stable between the server render, the browser and the next visit.
 */

export interface Bubble {
  /** Who is speaking, e.g. "You were asked". */
  who: string;
  text: string;
  /** Offer the question read aloud (an example voice). */
  audio?: boolean;
}

export type StepUI =
  | { type: "listen"; question?: Bubble; clip?: ClipRef | null; said?: string; example?: string; note?: string; mark?: string }
  | { type: "compare"; said: string; better: string; wrong: string; right: string }
  | { type: "words"; words: { text: string; clip: ClipRef | null }[] }
  | { type: "choose"; question?: Bubble; sentence?: string; options: string[]; answer: number; explain: string }
  | { type: "tap"; tokens: string[]; targets: number[]; clip?: ClipRef | null; explain: string }
  | { type: "order"; pieces: string[]; order: number[]; explain: string }
  | { type: "rounds"; rounds: { play?: string; sentence?: string; options: string[]; answer: number }[]; explain: string }
  | { type: "speak"; score: SpeakScore; question?: Bubble; read?: string; cues: string[]; showCues: boolean; limitSec: number };

/** How a spoken attempt is scored. */
export type SpeakScore =
  | { mode: "read"; text: string; focus: string[] }
  | { mode: "rubric"; prompt: string }
  | { mode: "words"; prompt: string; words: string[] }
  | { mode: "fluency"; prompt: string };

export interface PlayerStep {
  kind: StepKind;
  title: string;
  hint: string;
  /** What Talk listens for, or a reminder of the original task, so it's clear what's expected. */
  expect?: string;
  ui: StepUI;
  checkpoint: boolean;
}

/** Short labels that light up when a free answer does what the chapter teaches. */
const STRUCTURE_CUES: Record<string, string[]> = {
  "disc.main_point_first": ["main point", "reason"],
  "disc.structure": ["main point", "steps", "wrap-up"],
  "disc.concise": ["main point", "short"],
  "int.answered": ["answer", "detail"],
  "int.listener_fit": ["plain words", "why it matters"],
};

export function cuesFor(skill: Skill, content: ChapterContent): string[] {
  switch (content.kind) {
    case "structure":
      return STRUCTURE_CUES[skill.id] ?? ["main point", "reason"];
    case "grammar":
      return []; // judged as a whole: did the answer use the form correctly

    case "vocabulary":
      return [content.spot.strong];
    case "pronunciation":
      return practiseWords(content);
    case "fluency":
      return [];
  }
}

export function playerSteps(chapter: Chapter, content: ChapterContent, ctx: { task?: string | null } = {}): PlayerStep[] {
  const skill = SKILLS_BY_ID.get(chapter.skill);
  if (!skill) return [];
  const ladder = stepsFor(skill, false);
  const built = build(skill, content);
  // The chapter's own steps (a review keeps only some): match each to the full ladder by title, then by kind.
  return chapter.steps.map((s, i) => {
    let at = ladder.findIndex((l) => l.title === s.title && l.kind === s.kind);
    if (at < 0) at = ladder.findIndex((l) => l.kind === s.kind);
    const step = built[at] ?? built[i] ?? built[built.length - 1];
    return { ...step, kind: s.kind, checkpoint: s.kind === "checkpoint", expect: expectFor(skill, content, step.ui, ctx.task ?? null) };
  });
}

/** What a structure answer should do, in plain words. */
const STRUCTURE_EXPECT: Record<string, string> = {
  "int.answered": "your direct answer first, then one detail",
  "disc.main_point_first": "your main point in the first sentence, then the reason",
  "disc.structure": "a clear point, the steps, and a short wrap-up",
  "disc.concise": "your point in a few sentences, without detours",
  "int.listener_fit": "plain words your listener knows, and why it matters to them",
};

const FLUENCY_EXPECT: Record<string, string> = {
  "flu.pausing": "talking through the gaps: 2 long pauses or fewer",
  "flu.fillers": "short silent pauses instead of “um”",
  "flu.pace": "a steady pace: 105 to 165 words a minute",
  "flu.smoothness": "smooth runs of words between pauses",
};

/**
 * One line on what's expected at a step, without saying the answer: what Talk listens for in a spoken answer, or,
 * when reading a corrected line, the task it came from (so "laptop" instead of "computer" makes sense when the task
 * was explaining something to a 12-year-old).
 */
export function expectFor(skill: Skill, c: ChapterContent, ui: StepUI, task: string | null): string | undefined {
  if (ui.type !== "speak") return undefined;
  const listen = (what: string) => `We'll listen for ${what}`;
  switch (ui.score.mode) {
    case "read":
      if (c.kind === "pronunciation") return listen(`clear sounds in ${ui.score.focus.slice(0, 3).map((w) => `“${w}”`).join(", ") || "every word"}`);
      if (c.kind === "fluency") return listen("an even pace, with a breath between sentences");
      return task ? `Remember the task: ${task}` : undefined;
    case "words":
      return listen(`your practised words, said clearly: ${ui.score.words.slice(0, 3).join(", ")}`);
    case "fluency":
      return listen(FLUENCY_EXPECT[skill.id] ?? "smooth, steady speech");
    case "rubric":
      if (c.kind === "structure") return listen(STRUCTURE_EXPECT[skill.id] ?? "your main point first, then the reason");
      if (c.kind === "vocabulary") return listen(`precise words, like “${c.spot.strong}” instead of “${c.spot.weak}”`);
      if (c.kind === "grammar") return listen(`${skill.label.toLowerCase()} said right, like “${c.spot.right}” rather than “${c.spot.wrong}”`);
      return undefined;
  }
}

type Built = Omit<PlayerStep, "kind" | "checkpoint">;

function build(skill: Skill, c: ChapterContent): Built[] {
  switch (c.kind) {
    case "structure":
      return structure(skill, c);
    case "grammar":
      return grammar(skill, c);
    case "vocabulary":
      return vocabulary(skill, c);
    case "pronunciation":
      return pronunciation(skill, c);
    case "fluency":
      return fluency(skill, c);
  }
}

// --- Structure: hear, spot, order, say, transfer, checkpoint ------------------------------------------------------

function structure(skill: Skill, c: StructureContent): Built[] {
  const cues = cuesFor(skill, c);
  const asked: Bubble | undefined = c.moment.context ? { who: "You were asked", text: c.moment.context } : undefined;
  const order: Built = c.parts.length
    ? { title: "Put it in order.", hint: "Tap the pieces in order", ui: { type: "order", ...shuffled(c.parts, seed(skill.id, 2)), explain: "Main point first, then the rest." } }
    : { title: "Hear it stronger.", hint: "Same facts, main point first", ui: { type: "listen", question: asked, example: c.moment.better ?? c.moment.said } };
  const opts = shuffledChoice(c.missing, 0, seed(skill.id, 1));
  return [
    { title: "Hear how it went.", hint: c.moment.clip ? "Tap play" : "What you said", ui: { type: "listen", question: asked, clip: c.moment.clip, said: c.moment.said } },
    { title: "What was missing?", hint: "Tap one", ui: { type: "choose", question: asked, ...opts, explain: c.rule } },
    order,
    {
      title: "Now say it.",
      hint: c.rule,
      ui: { type: "speak", score: { mode: "rubric", prompt: c.moment.context ?? c.moment.said }, question: asked ?? { who: "Say it again", text: c.moment.said }, cues, showCues: true, limitSec: 60 },
    },
    {
      title: "A new one.",
      hint: "Same idea, your own words",
      ui: { type: "speak", score: { mode: "rubric", prompt: c.transfer }, question: { who: "A colleague", text: c.transfer, audio: true }, cues, showCues: true, limitSec: 60 },
    },
    checkpointFree(c.checkpoint, cues),
  ];
}

// --- Grammar: spot, fix, say, two more, transfer, checkpoint -------------------------------------------------------

function grammar(skill: Skill, c: GrammarContent): Built[] {
  const sentence = c.spot.said;
  const corrected = c.spot.better ?? swap(sentence, c.spot.wrong, c.spot.right);
  const tap = tapStep(sentence, c.spot.wrong, c.spot.clip, `“${c.spot.wrong}” → “${c.spot.right}”`);
  const blank = swap(sentence, c.spot.wrong, "____");
  const rounds = c.more.map((m, i) => {
    const o = shuffledChoice([m.right, m.wrong], 0, seed(skill.id, 10 + i));
    return { options: o.options, answer: o.answer };
  });
  return [
    tap ? { title: "Spot the slip.", hint: "Tap the words that sound off", ui: tap } : { title: "Hear the slip.", hint: "From your recording", ui: { type: "listen", clip: c.spot.clip, said: sentence } },
    { title: "Fix it yourself.", hint: "Tap the right words", ui: { type: "choose", sentence: blank.includes("____") ? blank : sentence, ...shuffledChoice(c.spot.options, c.spot.options.indexOf(c.spot.right), seed(skill.id, 1)), explain: c.rule } },
    { title: "Say it right.", hint: c.rule, ui: { type: "speak", score: { mode: "read", text: corrected, focus: words(c.spot.right) }, read: corrected, cues: [], showCues: false, limitSec: 30 } },
    rounds.length
      ? { title: "Two more like it.", hint: "Tap the one that sounds right", ui: { type: "rounds", rounds, explain: c.rule } }
      : { title: "The rule.", hint: "One line to remember", ui: { type: "listen", note: c.rule } },
    {
      title: "Use it your way.",
      hint: c.rule,
      ui: { type: "speak", score: { mode: "rubric", prompt: c.transfer }, question: { who: "A colleague", text: c.transfer, audio: true }, cues: cuesFor(skill, c), showCues: true, limitSec: 60 },
    },
    checkpointFree(c.checkpoint.prompt, cuesFor(skill, c)),
  ];
}

// --- Vocabulary: spot, pick, say, transfer, checkpoint ------------------------------------------------------------

function vocabulary(skill: Skill, c: VocabularyContent): Built[] {
  const sentence = c.spot.said;
  const better = has(sentence, c.spot.weak) ? swap(sentence, c.spot.weak, c.spot.strong) : (c.spot.better ?? c.spot.strong);
  const tap = tapStep(sentence, c.spot.weak, c.spot.clip, `“${c.spot.weak}” → “${c.spot.strong}”`);
  const blank = has(sentence, c.spot.weak) ? swap(sentence, c.spot.weak, "____") : undefined;
  return [
    tap ? { title: "Spot the weaker word.", hint: "Tap it", ui: tap } : { title: "Hear it again.", hint: "From your recording", ui: { type: "listen", clip: c.spot.clip, said: sentence } },
    { title: "Pick a better one.", hint: "Tap one", ui: { type: "choose", sentence: blank, ...shuffledChoice(c.spot.options, c.spot.options.indexOf(c.spot.strong), seed(skill.id, 1)), explain: c.rule } },
    { title: "Say it.", hint: c.rule, ui: { type: "speak", score: { mode: "read", text: better, focus: words(c.spot.strong) }, read: better, cues: [], showCues: false, limitSec: 30 } },
    {
      title: "Use it your way.",
      hint: `Try “${c.spot.strong}”`,
      ui: { type: "speak", score: { mode: "rubric", prompt: c.transfer }, question: { who: "A colleague", text: c.transfer, audio: true }, cues: cuesFor(skill, c), showCues: true, limitSec: 60 },
    },
    checkpointFree(c.checkpoint, cuesFor(skill, c)),
  ];
}

// --- Pronunciation: hear, spot, say words, say a sentence, transfer, checkpoint ------------------------------------

function practiseWords(c: PronunciationContent): string[] {
  return c.checkpoint.words.length ? c.checkpoint.words : c.words.map((w) => w.text).slice(0, 3);
}

function pronunciation(skill: Skill, c: PronunciationContent): Built[] {
  const ws = practiseWords(c);
  const hearWords = c.words.length ? c.words : c.pairs.flat().slice(0, 4).map((text) => ({ text, clip: null }));
  const rounds = c.pairs.slice(0, 3).map((pair, i) => {
    const s = seed(skill.id, 20 + i);
    const said = pair[s % 2];
    return { play: said, options: pair, answer: pair.indexOf(said) };
  });
  const sentence = c.sentences[0] ?? c.checkpoint.sentence;
  const checkText = c.checkpoint.sentence;
  return [
    hearWords.length
      ? { title: "Hear the difference.", hint: c.rule, ui: { type: "words", words: hearWords } }
      : { title: "Hear the shape.", hint: c.rule, ui: { type: "listen", example: sentence } },
    rounds.length
      ? { title: "Which one was it?", hint: "Listen, then tap", ui: { type: "rounds", rounds, explain: c.rule } }
      : { title: "Hear it once more.", hint: "Listen for where it rises and pauses", ui: { type: "listen", example: c.sentences[1] ?? sentence } },
    { title: "Say your words.", hint: "One after another", ui: { type: "speak", score: { mode: "read", text: ws.join(", "), focus: ws }, read: ws.join(", "), cues: [], showCues: false, limitSec: 20 } },
    { title: "Now in a sentence.", hint: "Read it out", ui: { type: "speak", score: { mode: "read", text: sentence, focus: ws }, read: sentence, cues: [], showCues: false, limitSec: 30 } },
    {
      title: "Say it your way.",
      hint: "Use a few of your words",
      ui: { type: "speak", score: { mode: "words", prompt: c.transfer, words: ws }, question: { who: "A colleague", text: c.transfer, audio: true }, cues: ws, showCues: true, limitSec: 60 },
    },
    { title: "One last check.", hint: "No hints this time", ui: { type: "speak", score: { mode: "read", text: checkText, focus: ws }, read: checkText, cues: [], showCues: false, limitSec: 30 } },
  ];
}

// --- Fluency: hear, retell (shorter each time) or read at a pace, checkpoint ---------------------------------------

function fluency(skill: Skill, c: FluencyContent): Built[] {
  const retell = (limitSec: number, title: string, hint: string): Built => ({
    title,
    hint,
    ui: { type: "speak", score: { mode: "fluency", prompt: c.topic }, question: { who: "Your topic", text: c.topic }, cues: [], showCues: false, limitSec },
  });
  const check: Built = {
    title: "One last check.",
    hint: "A new topic, about a minute",
    ui: { type: "speak", score: { mode: "fluency", prompt: c.checkpoint }, question: { who: "Your topic", text: c.checkpoint }, cues: [], showCues: false, limitSec: 60 },
  };
  if (skill.id === "flu.pace") {
    return [
      { title: "Hear a steady pace.", hint: c.rule, ui: c.passage ? { type: "listen", example: c.passage } : { type: "listen", note: c.rule } },
      c.passage
        ? { title: "Read it steadily.", hint: "Breathe between sentences", ui: { type: "speak", score: { mode: "read", text: c.passage, focus: [] }, read: c.passage, cues: [], showCues: false, limitSec: 45 } }
        : retell(60, "Tell it calmly.", "Breathe between points"),
      retell(60, "Tell it again, calmly.", c.rule),
      check,
    ];
  }
  return [
    { title: "The idea.", hint: "One thing to try", ui: { type: "listen", note: c.rule } },
    retell(60, "Tell it in 60 seconds.", c.rule),
    retell(45, "Again, in 45.", "Same story, fewer words"),
    retell(30, "And in 30.", "Just the heart of it"),
    check,
  ];
}

// --- A one-off slip (a "moment" from a recording): hear it, see why, pick the fix, say it ---------------------------

/** What the moment lesson needs from a recording's moment (see lib/moments.ts). */
export interface MomentInput {
  kind: "answer" | "grammar" | "words";
  title: string;
  context: string | null;
  said: string;
  better: string;
  why: string;
  choice: { wrong: string; right: string };
}

const MAX_SAY_CHARS = 280;

/** What to say at the end: the improved sentence, trimmed to a comfortable length to read aloud. */
export function sayText(better: string): string {
  if (better.length <= MAX_SAY_CHARS) return better;
  let out = "";
  for (const s of better.split(/(?<=[.!?])\s+/)) {
    if ((out + " " + s).trim().length > MAX_SAY_CHARS) break;
    out = (out + " " + s).trim();
  }
  return out || better.slice(0, MAX_SAY_CHARS);
}

/**
 * The same player and frame as a chapter, with four steps: a one-off slip doesn't need free talk, so the lesson
 * ends after saying it right. The last step closes the lesson (like a chapter's checkpoint).
 */
/**
 * `from` names the recording ("from “Walk through…”"); `picked` is false when Talk chose the moment (Quick fixes), so
 * the first screen doesn't say the learner picked it.
 */
export function momentSteps(m: MomentInput, clip: ClipRef | null, from: string | null, picked = true): PlayerStep[] {
  const answer = m.kind === "answer";
  const asked: Bubble | undefined = m.context && answer ? { who: "You were asked", text: m.context } : undefined;
  const choice = shuffledChoice([m.choice.right, m.choice.wrong], 0, seed(m.said, 3));
  const blank = answer ? null : swap(m.said, m.choice.wrong, "____");
  const say = sayText(m.better);
  return [
    {
      kind: "hear",
      title: "This is how it sounded.",
      hint: picked ? (from ? `The moment you picked, ${from}.` : "The moment you picked.") : from ? `A slip Talk found, ${from}.` : "A slip Talk found in a recent recording.",
      expect: answer ? "Listen to how your answer began." : "Listen for the marked words. Next you'll see why.",
      ui: { type: "listen", question: asked, clip, said: m.said, mark: answer ? undefined : m.choice.wrong },
      checkpoint: false,
    },
    {
      kind: "spot",
      title: answer ? "Main point first." : `${m.title}.`,
      hint: m.why || "One small change makes it clearer.",
      ui: { type: "compare", said: m.said, better: m.better, wrong: m.choice.wrong, right: m.choice.right },
      checkpoint: false,
    },
    {
      kind: "fix",
      title: answer ? "Which answer is clearer?" : "Pick the right words.",
      hint: "Tap one",
      ui: { type: "choose", question: asked, sentence: blank && blank.includes("____") ? blank : undefined, ...choice, explain: m.why || `“${m.choice.right}”` },
      checkpoint: false,
    },
    {
      kind: "say",
      title: "Now say it.",
      hint: "Read it out at your normal speed",
      expect: answer ? "We'll listen for your main point, said clearly" : `We'll listen for “${m.choice.right}”, said clearly`,
      ui: { type: "speak", score: { mode: "read", text: say, focus: words(m.choice.right).slice(0, 6) }, question: asked, read: say, cues: [], showCues: false, limitSec: 45 },
      checkpoint: true,
    },
  ];
}

// --- Helpers ------------------------------------------------------------------------------------------------------

function checkpointFree(prompt: string, cues: string[]): Built {
  return {
    title: "One last check.",
    hint: "No hints this time",
    ui: { type: "speak", score: { mode: "rubric", prompt }, question: { who: "One more question", text: prompt, audio: true }, cues, showCues: false, limitSec: 60 },
  };
}

/** "Tap the slip" in a sentence: the indexes of the tokens that make up `part`, or null if it isn't there. */
export function tapStep(sentence: string, part: string, clip: ClipRef | null, explain: string): Extract<StepUI, { type: "tap" }> | null {
  const tokens = sentence.trim().split(/\s+/);
  const target = words(part).map(norm);
  if (!target.length) return null;
  for (let i = 0; i + target.length <= tokens.length; i++) {
    if (target.every((t, j) => norm(tokens[i + j]) === t)) return { type: "tap", tokens, targets: target.map((_, j) => i + j), clip, explain };
  }
  return null;
}

/** A small deterministic number from a string, for stable shuffles. */
export function seed(text: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Shuffles pieces that belong in this order; `order[k]` is the index in `pieces` of the k-th right piece. */
export function shuffled(parts: string[], s: number): { pieces: string[]; order: number[] } {
  const idx = parts.map((_, i) => i);
  let r = s || 1;
  for (let i = idx.length - 1; i > 0; i--) {
    r = Math.imul(r ^ (r >>> 15), 2246822507) >>> 0;
    const j = r % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  // Never show them already in order.
  if (idx.every((v, i) => v === i) && idx.length > 1) idx.push(idx.shift()!);
  const pieces = idx.map((i) => parts[i]);
  return { pieces, order: parts.map((_, k) => idx.indexOf(k)) };
}

function shuffledChoice(options: string[], answer: number, s: number): { options: string[]; answer: number } {
  const { pieces, order } = shuffled(options, s);
  return { options: pieces, answer: order[Math.max(0, answer)] };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9']/g, "");
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
const has = (sentence: string, part: string) => sentence.toLowerCase().includes(part.toLowerCase());
const swap = (sentence: string, from: string, to: string) => {
  const i = sentence.toLowerCase().indexOf(from.toLowerCase());
  return i < 0 ? sentence : sentence.slice(0, i) + to + sentence.slice(i + from.length);
};
