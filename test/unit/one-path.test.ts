import { describe, expect, it } from "vitest";
import { accentVerdict } from "../../src/lib/curriculum/accent-verdict";
import { minutesFor, quickMinutes, MOMENT_KINDS } from "../../src/lib/curriculum/minutes";
import { momentSteps, sayText } from "../../src/lib/curriculum/player";
import { continueTarget } from "../../src/lib/curriculum/continue";
import type { PathView } from "../../src/lib/curriculum/service";
import { stepsFor } from "../../src/lib/curriculum/planner";
import { SKILLS_BY_ID } from "../../src/lib/curriculum/skills";

const grammarMoment = {
  kind: "grammar" as const,
  title: "Subject and verb agree",
  context: "How's the launch going?",
  said: "At least its fundamentals needs to work.",
  better: "At least its fundamentals need to work.",
  why: "“Fundamentals” is more than one, so it takes “need”.",
  choice: { wrong: "needs", right: "need" },
};

describe("a moment as a lesson in the same player", () => {
  it("has four steps: hear, see why, pick, say, and the last one closes it", () => {
    const steps = momentSteps(grammarMoment, { url: "/api/sessions/s/clips/0" }, "from “Stand-up”");
    expect(steps.map((s) => s.kind)).toEqual(MOMENT_KINDS);
    expect(steps.map((s) => s.ui.type)).toEqual(["listen", "compare", "choose", "speak"]);
    expect(steps.filter((s) => s.checkpoint)).toHaveLength(1);
    expect(steps.at(-1)!.checkpoint).toBe(true);
  });

  it("marks the slip, and the choice finds the right words after shuffling", () => {
    const [hear, , pick, say] = momentSteps(grammarMoment, null, null);
    expect(hear.ui.type === "listen" && hear.ui.mark).toBe("needs");
    if (pick.ui.type !== "choose") throw new Error("expected a choice");
    expect(pick.ui.options[pick.ui.answer]).toBe("need");
    expect(pick.ui.sentence).toContain("____");
    expect(say.ui.type === "speak" && say.ui.score.mode === "read" && say.ui.score.text).toBe(grammarMoment.better);
  });

  it("says the learner picked the moment only when they did", () => {
    expect(momentSteps(grammarMoment, null, "from “Stand-up”")[0].hint).toBe("The moment you picked, from “Stand-up”.");
    expect(momentSteps(grammarMoment, null, "from “Stand-up”", false)[0].hint).toBe("A slip Talk found, from “Stand-up”.");
  });

  it("is stable between the page and the scoring route", () => {
    expect(momentSteps(grammarMoment, null, null)[3]).toEqual(momentSteps(grammarMoment, null, "from x")[3]);
  });

  it("keeps the sentence to read short", () => {
    const long = "We shipped it. ".repeat(40).trim();
    expect(sayText(long).length).toBeLessThanOrEqual(280);
    expect(sayText(long).endsWith(".")).toBe(true);
  });
});

describe("minutes on each stop", () => {
  it("gives a whole chapter about six minutes", () => {
    expect(minutesFor(stepsFor(SKILLS_BY_ID.get("int.answered")!, false).map((s) => s.kind))).toBe(6);
  });
  it("never says zero for a stop with steps left", () => {
    expect(minutesFor(["hear"])).toBe(1);
    expect(minutesFor([])).toBe(0);
  });
  it("counts quick fixes by slips", () => {
    expect(quickMinutes(0)).toBe(0);
    expect(quickMinutes(1)).toBe(1);
    expect(quickMinutes(3)).toBeGreaterThan(quickMinutes(1));
  });
});

describe("the accent verdict", () => {
  const vwb = SKILLS_BY_ID.get("pron.cons.v_w_b")!;
  const word = (accuracy: number, w: number) => ({
    word: "working",
    offsetMs: 0,
    durationMs: 400,
    accuracy,
    errorType: "None",
    phonemes: [
      { phoneme: "w", accuracy: w },
      { phoneme: "er", accuracy: 90 },
      { phoneme: "k", accuracy: 95 },
    ],
  });

  it("suggests keeping it when the word is still clear", () => {
    const v = accentVerdict(vwb, "working", word(70, 40))!;
    expect(v.suggest).toBe("accent");
    expect(v.clarity).toBeCloseTo(0.7);
    expect(v.headline).toMatch(/still clear/);
  });

  it("suggests coaching when someone might not catch it", () => {
    const v = accentVerdict(vwb, "working", word(40, 20))!;
    expect(v.suggest).toBe("coach");
    expect(v.matters).toMatch(/^Yes/);
  });

  it("says it was clear when it was", () => {
    expect(accentVerdict(vwb, "working", word(92, 88))!.headline).toMatch(/came out clear/);
  });

  it("gives no verdict when the word wasn't said", () => {
    expect(accentVerdict(vwb, "working", null)).toBeNull();
    expect(accentVerdict(vwb, "working", { ...word(0, 0), errorType: "Omission" })).toBeNull();
  });
});

describe("Continue", () => {
  const chapter = { state: "current", href: "/path/c1", label: "Pauses", minutes: 6, done: 1, total: 6 } as unknown as PathView["chapters"][number];
  it("always opens Your path, whatever the next stop is", () => {
    expect(continueTarget({ chapters: [chapter], quick: null }).href).toBe("/path");
    expect(continueTarget({ chapters: [], quick: { href: "/path/quick", count: 8, minutes: 10 } as PathView["quick"] }).href).toBe("/path");
    expect(continueTarget({ chapters: [], quick: null }).href).toBe("/path");
  });
  it("still names the stop", () => {
    expect(continueTarget({ chapters: [chapter], quick: null }).stop?.label).toBe("Pauses");
  });
});
