import { describe, expect, it } from "vitest";
import type { GrammarContent, PronunciationContent, StructureContent } from "../../src/lib/curriculum/content";
import { judgeFluency, judgeRead, judgeRubric, judgeWords } from "../../src/lib/curriculum/judge";
import { playerSteps, shuffled, tapStep } from "../../src/lib/curriculum/player";
import { stepsFor, type Chapter } from "../../src/lib/curriculum/planner";
import { SKILLS_BY_ID } from "../../src/lib/curriculum/skills";

const chapter = (skill: string, review = false): Chapter => ({
  id: `${skill}@1`,
  skill,
  title: SKILLS_BY_ID.get(skill)!.action,
  line: "",
  state: "current",
  reason: "",
  steps: stepsFor(SKILLS_BY_ID.get(skill)!, review),
  review,
  createdAt: "2026-11-20T10:00:00.000Z",
});

const structure: StructureContent = {
  version: 1,
  kind: "structure",
  skill: "int.answered",
  rule: "Answer the question first, then explain.",
  moment: { said: "So we made the steps shorter.", better: "No blockers. We shortened the steps and added a progress bar.", context: "Is anything blocking you?", clip: { url: "/api/sessions/x/clips/0" } },
  missing: ["Whether anything is blocking you", "Who suggested it", "How it works"],
  parts: ["No blockers.", "We shortened the steps", "and added a progress bar."],
  transfer: "How's the signup work going?",
  checkpoint: "Can we launch on Friday?",
};

const grammar: GrammarContent = {
  version: 1,
  kind: "grammar",
  skill: "gram.word_forms",
  rule: "Don't add 'more' to a word that already ends in -er.",
  spot: { said: "We made the steps more shorter today.", better: "We made the steps shorter today.", context: null, clip: null, wrong: "more shorter", right: "shorter", options: ["shorter", "more shorter"] },
  more: [{ wrong: "Make it more clearer.", right: "Make it clearer." }],
  transfer: "How would you make meetings shorter?",
  checkpoint: { say: [], prompt: "How would you make the goal clearer?" },
};

describe("chapter player steps", () => {
  it("builds the six structure steps of the mockup, in order", () => {
    const steps = playerSteps(chapter("int.answered"), structure);
    expect(steps.map((s) => s.ui.type)).toEqual(["listen", "choose", "order", "speak", "speak", "speak"]);
    expect(steps.at(-1)!.checkpoint).toBe(true);
    expect(steps.filter((s) => s.checkpoint)).toHaveLength(1);
  });

  it("hides the cues on the checkpoint but still scores against them", () => {
    const last = playerSteps(chapter("int.answered"), structure).at(-1)!.ui;
    expect(last.type === "speak" && !last.showCues && last.cues.length > 0).toBe(true);
  });

  it("keeps the right answer findable after shuffling", () => {
    const choose = playerSteps(chapter("int.answered"), structure)[1].ui;
    if (choose.type !== "choose") throw new Error("expected a choice");
    expect(choose.options[choose.answer]).toBe("Whether anything is blocking you");
    const order = playerSteps(chapter("int.answered"), structure)[2].ui;
    if (order.type !== "order") throw new Error("expected ordering");
    expect(order.order.map((i) => order.pieces[i])).toEqual(structure.parts);
    expect(order.pieces).not.toEqual(structure.parts);
  });

  it("is stable between renders", () => {
    expect(playerSteps(chapter("int.answered"), structure)).toEqual(playerSteps(chapter("int.answered"), structure));
  });

  it("falls back to hearing the stronger answer when the ordering pieces were dropped", () => {
    const steps = playerSteps(chapter("int.answered"), { ...structure, parts: [] });
    expect(steps[2].ui.type).toBe("listen");
  });

  it("lets you tap the slip in your own grammar sentence", () => {
    const steps = playerSteps(chapter("gram.word_forms"), grammar);
    expect(steps.map((s) => s.ui.type)).toEqual(["tap", "choose", "speak", "rounds", "speak", "speak"]);
    const tap = steps[0].ui;
    if (tap.type !== "tap") throw new Error("expected tap");
    expect(tap.targets.map((i) => tap.tokens[i])).toEqual(["more", "shorter"]);
    const fix = steps[1].ui;
    if (fix.type !== "choose") throw new Error("expected a choice");
    expect(fix.sentence).toBe("We made the steps ____ today.");
    expect(fix.options[fix.answer]).toBe("shorter");
  });

  it("keeps only the review's steps", () => {
    const steps = playerSteps(chapter("gram.word_forms", true), grammar);
    expect(steps.map((s) => s.kind)).toEqual(["spot", "say", "checkpoint"]);
    expect(steps.map((s) => s.ui.type)).toEqual(["tap", "speak", "speak"]);
  });

  it("plays one word of each minimal pair and asks which it was", () => {
    const pron: PronunciationContent = {
      version: 1,
      kind: "pronunciation",
      skill: "pron.vowel.ih_iy",
      rule: "Stretch the long ee.",
      words: [{ text: "feel", clip: null }],
      pairs: [["ship", "sheep"], ["fill", "feel"]],
      sentences: ["I feel we should ship it."],
      transfer: "What will you ship this week?",
      checkpoint: { words: ["feel", "ship"], sentence: "I feel we should ship it." },
    };
    const rounds = playerSteps(chapter("pron.vowel.ih_iy"), pron)[1].ui;
    if (rounds.type !== "rounds") throw new Error("expected rounds");
    for (const r of rounds.rounds) expect(r.options[r.answer]).toBe(r.play);
  });

  it("finds no tap target when the part isn't in the sentence", () => expect(tapStep("We went there", "go", null, "")).toBeNull());
  it("never shows ordering pieces already in order", () => {
    for (let s = 0; s < 50; s++) expect(shuffled(["a", "b", "c"], s).pieces).not.toEqual(["a", "b", "c"]);
  });
});

describe("judging spoken attempts", () => {
  const word = (w: string, accuracy: number, errorType = "None") => ({ word: w, accuracy, errorType });

  it("passes a clear, complete read", () => {
    const r = judgeRead({ scores: { pronunciation: 85, completeness: 100 }, words: [word("I", 90), word("feel", 88)] }, ["feel"], 3);
    expect(r.ok).toBe(true);
    expect(r.hits).toEqual(["feel"]);
  });

  it("fails a read when the practised word was unclear, even if the rest was good", () => {
    const r = judgeRead({ scores: { pronunciation: 82, completeness: 100 }, words: [word("I", 95), word("feel", 40)] }, ["feel"], 3);
    expect(r.ok).toBe(false);
    expect(r.pills[0].text).toContain("feel");
  });

  it("needs every cue for a free answer", () => {
    expect(judgeRubric({ cues: [{ label: "answer", heard: true }, { label: "detail", heard: false }], ok: true, tip: "Add why." }, ["answer", "detail"], 20).ok).toBe(false);
    expect(judgeRubric({ cues: [{ label: "Answer", heard: true }, { label: "detail", heard: true }], ok: true, tip: "" }, ["answer", "detail"], 20).ok).toBe(true);
  });

  it("counts practised words said clearly in free speech", () => {
    expect(judgeWords([word("ship", 80), word("it", 90)], ["ship", "feel"], 10).ok).toBe(true);
    expect(judgeWords([word("ship", 40)], ["ship"], 10).ok).toBe(false);
    expect(judgeWords([word("hello", 90)], ["ship"], 10).ok).toBe(false);
  });

  it("judges pace in words a minute", () => {
    const words = (n: number, gapMs: number) => Array.from({ length: n }, (_, i) => ({ word: "w", offsetMs: i * gapMs, durationMs: 200 }));
    expect(judgeFluency("flu.pace", { words: words(60, 300), fluencyScore: 80, hesitations: null }, 20).ok).toBe(false); // ~200 wpm
    expect(judgeFluency("flu.pace", { words: words(60, 450), fluencyScore: 80, hesitations: null }, 30).ok).toBe(true); // ~133 wpm
    expect(judgeFluency("flu.pace", { words: words(4, 450), fluencyScore: 80, hesitations: null }, 3).ok).toBe(false); // too little
  });
});

describe("pausing allowance", () => {
  const words = (n: number, gapAt: number[]) => {
    let t = 0;
    return Array.from({ length: n }, (_, i) => {
      if (gapAt.includes(i)) t += 2000;
      const w = { word: "w", offsetMs: t, durationMs: 250 };
      t += 400;
      return w;
    });
  };
  it("lets two long pauses pass in an answer under a minute", () => expect(judgeFluency("flu.pausing", { words: words(110, [30, 70]), fluencyScore: 80, hesitations: null }, 60).ok).toBe(true));
  it("flags four", () => expect(judgeFluency("flu.pausing", { words: words(110, [20, 40, 60, 80]), fluencyScore: 80, hesitations: null }, 60).ok).toBe(false));
});
