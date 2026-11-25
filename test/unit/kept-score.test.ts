import { describe, expect, it } from "vitest";
import type { Observation } from "../../src/lib/curriculum/evidence";
import { buildModel, NO_PREFERENCES } from "../../src/lib/curriculum/model";
import { buildPlan, replanTrigger } from "../../src/lib/curriculum/planner";
import { judgeRubric } from "../../src/lib/curriculum/judge";
import { rateObs } from "./helpers";

const now = new Date("2026-11-21T12:00:00Z");
const days = ["2026-11-15", "2026-11-17", "2026-11-19"];
const recordings = days.map((d, i) => rateObs("flu.pausing", d, 200, 30, `rec-${i}`));
const chapterTry = (errors: number, at = "2026-11-21T10:00:00.000Z"): Observation => ({
  sessionId: "chapter:flu.pausing@1",
  skill: "flu.pausing",
  at,
  source: "chapter",
  opportunities: 100,
  errors,
  score: null,
  weight: 0.5,
  examples: [],
});

describe("kept chapter scores", () => {
  it("move the estimate but never count as recordings", () => {
    const base = buildModel(recordings, NO_PREFERENCES, now);
    const withBad = buildModel([...recordings, chapterTry(40)], NO_PREFERENCES, now);
    const withGood = buildModel([...recordings, chapterTry(0)], NO_PREFERENCES, now);
    const est = (m: typeof base) => m.states.find((s) => s.skill.id === "flu.pausing")!;
    expect(withBad.recordings).toBe(base.recordings);
    expect(est(withBad).recordings).toBe(3);
    expect(est(withBad).estimate!).toBeGreaterThan(est(base).estimate!);
    expect(est(withGood).estimate!).toBeLessThan(est(base).estimate!);
  });

  it("can't create an issue on their own", () => {
    const m = buildModel([chapterTry(90), chapterTry(90, "2026-11-20T10:00:00.000Z")], NO_PREFERENCES, now);
    expect(m.states.find((s) => s.skill.id === "flu.pausing")!.status).toBe("no_evidence");
    expect(m.recordings).toBe(0);
  });

  it("end the chapter when the last check's score is kept, and bring the skill back sooner", () => {
    const model = buildModel(recordings, NO_PREFERENCES, now);
    const first = buildPlan(model, null, {}, "first", now);
    const current = first.chapters.find((c) => c.state === "current")!;
    const progress = { [current.id]: { done: [0, 1, 2, 3, 4], lastActivity: now.toISOString(), checkpointPassed: false, checkpointKept: true } };
    expect(replanTrigger(first, model, progress)).toBe("chapter_done");
    const second = buildPlan(model, first, progress, "chapter_done", now);
    expect(second.chapters.find((c) => c.id === current.id)).toMatchObject({ state: "done", outcome: "kept" });
    expect(second.reason).toMatch(/comes back soon/);
    // After 3+ minutes of new speech it's on the path again (a passed chapter would rest for 10 minutes of speech).
    const later = new Date(now.getTime() + 86_400_000);
    const spoke = [{ ...rateObs("flu.pace", later.toISOString().slice(0, 10), 10, 0, "spoke"), at: later.toISOString(), seconds: 240 }];
    const third = buildPlan(buildModel(recordings, NO_PREFERENCES, later), second, progress, "user", later, spoke);
    expect(third.chapters.some((c) => c.skill === current.skill && c.state !== "done")).toBe(true);
  });

  it("score a partly right answer as part of a mistake", () => {
    const r = judgeRubric({ cues: [{ label: "answer", heard: true }, { label: "detail", heard: false }], ok: false, tip: "" }, ["answer", "detail"], 20, "rate");
    expect(r.evidence).toEqual({ opportunities: 1, errors: 0.5, score: null });
  });
});
