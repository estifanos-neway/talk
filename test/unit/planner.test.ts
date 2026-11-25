import { describe, expect, it } from "vitest";
import { buildModel, NO_PREFERENCES } from "../../src/lib/curriculum/model";
import { buildPlan, rankCandidates, replanTrigger, stepsFor } from "../../src/lib/curriculum/planner";
import { skill } from "../../src/lib/curriculum/skills";
import { rateObs } from "./helpers";

const days = ["2026-11-15", "2026-11-17", "2026-11-19"];
const now = new Date("2026-11-21T12:00:00Z");
const issues = (spec: [string, number, number][]) => spec.flatMap(([id, opp, err]) => days.map((d, i) => rateObs(id, d, opp, err, `rec-${i}`)));
const states = (plan: ReturnType<typeof buildPlan>) => plan.chapters.map((c) => `${c.skill}:${c.state}`);

describe("planner", () => {
  const model = buildModel(issues([["int.answered", 6, 4], ["gram.tense", 50, 2], ["pron.vowel.ih_iy", 40, 14]]), NO_PREFERENCES, now);

  it("builds a first path from the top issues", () => {
    expect(replanTrigger(null, model, {})).toBe("first");
    const plan = buildPlan(model, null, {}, "first", now);
    expect(plan.chapters[0]).toMatchObject({ skill: "int.answered", state: "current" });
    expect(plan.chapters.filter((c) => c.state === "next")).toHaveLength(1);
    expect(plan.chapters[0].steps.at(-1)!.kind).toBe("checkpoint");
    expect(plan.reason).toMatch(/first path/);
  });

  it("waits for 3 new recordings (or the user) before refreshing", () => {
    const plan = buildPlan(model, null, {}, "first", now);
    expect(replanTrigger(plan, model, {})).toBeNull();
    expect(replanTrigger(plan, model, {}, true)).toBe("user");
    expect(replanTrigger(plan, { ...model, recordings: model.recordings + 3 }, {})).toBe("recordings");
  });

  it("never changes the chapter in progress, even when something bigger appears", () => {
    const first = buildPlan(model, null, {}, "first", now);
    const current = first.chapters.find((c) => c.state === "current")!;
    const bigger = buildModel(issues([["int.answered", 6, 1], ["pron.final_consonants", 100, 70], ["gram.tense", 50, 2], ["pron.vowel.ih_iy", 40, 14]]), NO_PREFERENCES, now);
    const second = buildPlan(bigger, first, { [current.id]: { done: [0, 1], lastActivity: now.toISOString(), checkpointPassed: false } }, "recordings", now);
    expect(second.chapters.find((c) => c.state === "current")!.id).toBe(current.id);
    expect(second.chapters.find((c) => c.state === "next")!.skill).toBe("pron.final_consonants");
    expect(second.reason).toMatch(/word endings moved ahead/);
  });

  it("moves on when the checkpoint is passed", () => {
    const first = buildPlan(model, null, {}, "first", now);
    const current = first.chapters.find((c) => c.state === "current")!;
    const progress = { [current.id]: { done: [0, 1, 2, 3, 4, 5], lastActivity: now.toISOString(), checkpointPassed: true } };
    expect(replanTrigger(first, model, progress)).toBe("chapter_done");
    const second = buildPlan(model, first, progress, "chapter_done", now);
    expect(second.chapters.find((c) => c.id === current.id)!.state).toBe("done");
    expect(second.chapters.find((c) => c.state === "current")!.skill).toBe(first.chapters.find((c) => c.state === "next")!.skill);
  });

  it("sets an untouched chapter aside after 30 minutes of new speech, however many days pass", () => {
    const first = buildPlan(model, null, {}, "first", new Date("2026-11-01T12:00:00Z"));
    // Weeks pass without recording: the chapter waits.
    expect(states(buildPlan(model, first, {}, "recordings", now))[0]).toBe("int.answered:current");
    // Half an hour of new speech without touching it: set aside.
    const talked = [1, 2, 3].map((i) => ({ ...rateObs("flu.pace", "2026-11-10", 10, 0, `talk-${i}`), seconds: 700 }));
    expect(states(buildPlan(model, first, {}, "recordings", now, talked))[0]).toBe("int.answered:set_aside");
  });

  it("teaches prerequisites first", () => {
    const m = buildModel(issues([["gram.questions", 50, 8], ["gram.word_order", 50, 3]]), NO_PREFERENCES, now);
    expect(rankCandidates(m).map((s) => s.skill.id)).toEqual(["gram.word_order", "gram.questions"]);
  });

  it("a review is a short chapter", () => {
    expect(stepsFor(skill("gram.tense"), true).map((s) => s.kind)).toEqual(["spot", "say", "checkpoint"]);
  });

  it("skips word choice when there's only rewrites to learn from", () => {
    const obs = days.map((d, i) => ({ ...rateObs("voc.word_choice", d, 30, 6, `r${i}`), examples: [{ text: "the results is quite good", better: "more users are completing onboarding" }] }));
    expect(rankCandidates(buildModel(obs, NO_PREFERENCES, now))).toHaveLength(0);
    const swap = obs.map((o) => ({ ...o, examples: [{ text: "do a decision", better: "make a decision" }] }));
    expect(rankCandidates(buildModel(swap, NO_PREFERENCES, now))).toHaveLength(1);
  });

  it("brings a finished skill back for a short review, then marks it mastered once meetings stay clean", () => {
    const first = buildPlan(model, null, {}, "first", new Date("2026-11-01T12:00:00Z"));
    const current = first.chapters.find((c) => c.state === "current")!;
    const done = { [current.id]: { done: [0, 1, 2, 3, 4, 5], lastActivity: "2026-11-02T12:00:00Z", checkpointPassed: true } };
    const second = buildPlan(model, first, done, "chapter_done", new Date("2026-11-02T12:00:00Z"));
    expect(second.chapters.find((c) => c.skill === current.skill && c.state === "done")).toBeTruthy();

    // Days alone don't bring a review: it needs new speech.
    const fine = buildModel(issues([["gram.tense", 50, 2], ["pron.vowel.ih_iy", 40, 14]]), NO_PREFERENCES, now);
    expect(buildPlan(fine, second, {}, "recordings", new Date("2026-11-20T12:00:00Z")).chapters.some((c) => c.skill === current.skill && c.state !== "done")).toBe(false);
    // After 5+ minutes of new speech (and the 10-minute rest): a quick review of the finished skill comes up next.
    const spoke = [{ ...rateObs("flu.pace", "2026-11-05", 10, 0, "spoke-1"), seconds: 660 }];
    const third = buildPlan(fine, second, {}, "recordings", new Date("2026-11-07T12:00:00Z"), spoke);
    const review = third.chapters.find((c) => c.skill === current.skill && c.state !== "done")!;
    expect(review.review).toBe(true);
    expect(review.steps.map((s) => s.kind)).toEqual(["hear", "say", "checkpoint"]);
    expect(third.reason).toMatch(/quick review/);

    // 15+ minutes of clean speech after finishing, across recordings: mastered, no more reviews.
    const clean = ["2026-11-04", "2026-11-05"].map((d, i) => ({ ...rateObs(current.skill, d, 6, 0, `clean-${i}`), seconds: 480 }));
    const fourth = buildPlan(fine, second, {}, "recordings", now, clean);
    expect(fourth.graduated).toContain(current.skill);
    expect(fourth.reason).toMatch(/mastered/);
    expect(fourth.chapters.some((c) => c.skill === current.skill && c.state !== "done")).toBe(false);
  });

  it("no issues, no path; an empty path checks again after every recording", () => {
    const plan = buildPlan(buildModel([], NO_PREFERENCES, now), null, {}, "first", now);
    expect(plan.chapters).toHaveLength(0);
    expect(replanTrigger(plan, { ...model, recordings: 1 }, {})).toBe("recordings");
  });
});
