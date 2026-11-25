import { describe, expect, it } from "vitest";
import { buildModel, NO_PREFERENCES } from "../../src/lib/curriculum/model";
import { rateObs, scoreObs } from "./helpers";

const now = new Date("2026-11-21T12:00:00Z");
const state = (m: ReturnType<typeof buildModel>, id: string) => m.states.find((s) => s.skill.id === id)!;

describe("learner model", () => {
  it("doesn't flag an issue from one recording, however bad", () => {
    const m = buildModel([rateObs("pron.vowel.ih_iy", "2026-11-20", 60, 40)], NO_PREFERENCES, now);
    expect(state(m, "pron.vowel.ih_iy").status).toBe("too_early");
    expect(m.topIssues).toHaveLength(0);
  });

  it("flags a persistent problem after 3 recordings on 2+ days", () => {
    const obs = ["2026-11-17", "2026-11-19", "2026-11-20"].map((d) => rateObs("pron.vowel.ih_iy", d, 30, 15));
    const m = buildModel(obs, NO_PREFERENCES, now);
    const s = state(m, "pron.vowel.ih_iy");
    expect(s.status).toBe("issue");
    expect(s.estimate!).toBeGreaterThan(0.35);
    expect(m.topIssues.map((t) => t.skill.id)).toContain("pron.vowel.ih_iy");
  });

  it("keeps an issue through one good recording (no flip-flopping)", () => {
    const bad = ["2026-11-10", "2026-11-12", "2026-11-14", "2026-11-16"].map((d) => rateObs("gram.tense", d, 50, 5));
    const m = buildModel([...bad, rateObs("gram.tense", "2026-11-20", 50, 0)], NO_PREFERENCES, now);
    expect(state(m, "gram.tense").status).toBe("issue");
  });

  it("clears an issue once real speech stays clean", () => {
    const bad = ["2026-10-01", "2026-10-03", "2026-10-05"].map((d) => rateObs("gram.tense", d, 50, 5));
    const good = ["2026-10-20", "2026-10-27", "2026-11-03", "2026-11-10", "2026-11-17", "2026-11-20"].map((d) => rateObs("gram.tense", d, 50, 0));
    const m = buildModel([...bad, ...good], NO_PREFERENCES, now);
    expect(state(m, "gram.tense").status).toBe("fine");
  });

  it("shows a skill getting better while it's still improving", () => {
    const bad = ["2026-10-25", "2026-10-29", "2026-11-02", "2026-11-06", "2026-11-10"].map((d) => rateObs("flu.fillers", d, 300, 24));
    const good = ["2026-11-17", "2026-11-19", "2026-11-20"].map((d) => rateObs("flu.fillers", d, 300, 3));
    expect(state(buildModel([...bad, ...good], NO_PREFERENCES, now), "flu.fillers").trend).toBe("better");
  });

  it("flags score skills that stay low", () => {
    const obs = ["2026-11-15", "2026-11-17", "2026-11-19", "2026-11-20"].map((d) => scoreObs("disc.structure", d, 40));
    expect(state(buildModel(obs, NO_PREFERENCES, now), "disc.structure").status).toBe("issue");
  });

  it("ranks high-impact issues above low-impact ones at the same error rate", () => {
    const days = ["2026-11-15", "2026-11-17", "2026-11-19"];
    const obs = [...days.map((d) => rateObs("pron.vowel.ih_iy", d, 40, 20)), ...days.map((d) => rateObs("pron.cons.th", d, 40, 20))];
    const m = buildModel(obs, NO_PREFERENCES, now);
    expect(state(m, "pron.vowel.ih_iy").priority).toBeGreaterThan(state(m, "pron.cons.th").priority);
  });

  it("a focus moves its area up but the top default issue keeps a place", () => {
    const days = ["2026-11-15", "2026-11-17", "2026-11-19"];
    const obs = [
      ...days.map((d) => rateObs("int.answered", d, 6, 4)), // the biggest default issue
      ...days.map((d) => rateObs("gram.articles", d, 50, 4)),
      ...days.map((d) => rateObs("gram.prepositions", d, 50, 4)),
      ...days.map((d) => rateObs("gram.plurals", d, 50, 4)),
    ];
    const plain = buildModel(obs, NO_PREFERENCES, now);
    expect(plain.topIssues[0].skill.id).toBe("int.answered");
    const focused = buildModel(obs, { focus: ["grammar"], goals: [], accentOk: [] }, now);
    const ids = focused.topIssues.map((t) => t.skill.id);
    expect(ids).toContain("int.answered");
    expect(ids.filter((id) => id.startsWith("gram."))).toHaveLength(2);
  });

  it("'that's just my accent' pushes a sound down", () => {
    const days = ["2026-11-15", "2026-11-17", "2026-11-19"];
    const obs = days.map((d) => rateObs("pron.cons.l_r", d, 40, 20));
    const before = state(buildModel(obs, NO_PREFERENCES, now), "pron.cons.l_r").priority;
    const after = state(buildModel(obs, { focus: [], goals: [], accentOk: ["r"] }, now), "pron.cons.l_r").priority;
    expect(after).toBeLessThan(before * 0.5);
  });

  it("a goal adds weight to the skills it relies on", () => {
    const days = ["2026-11-15", "2026-11-17", "2026-11-19"];
    const obs = days.map((d) => rateObs("pron.intonation", d, 200, 60));
    const plain = state(buildModel(obs, NO_PREFERENCES, now), "pron.intonation").priority;
    const goal = { id: "g1", text: "Pitch to investors", skills: { "pron.intonation": 3 as const }, situations: [] };
    const withGoal = buildModel(obs, { focus: [], goals: [goal], accentOk: [] }, now);
    expect(state(withGoal, "pron.intonation").priority).toBeCloseTo(plain * 2, 3);
    expect(state(withGoal, "pron.intonation").defaultPriority).toBeCloseTo(plain, 3);
  });

  it("one very long recording can't outweigh everything before it", () => {
    const good = ["2026-11-01", "2026-11-05", "2026-11-09", "2026-11-13"].map((d) => rateObs("flu.fillers", d, 300, 2));
    const hugeBad = rateObs("flu.fillers", "2026-11-20", 20000, 2000);
    const s = state(buildModel([...good, hugeBad], NO_PREFERENCES, now), "flu.fillers");
    expect(s.estimate!).toBeLessThan(0.06);
  });
});

describe("issueReadiness", () => {
  it("counts minutes of speech, not days, and ignores chapter tries", async () => {
    const { issueReadiness } = await import("../../src/lib/curriculum/model");
    const a = { ...rateObs("pron.vowel.ih_iy", "2026-11-20", 30, 3), seconds: 90 };
    const b = { ...rateObs("flu.pace", "2026-11-20", 30, 3), sessionId: "s2", seconds: 30 };
    const chapter = { ...rateObs("flu.pace", "2026-11-21", 30, 3), sessionId: "chapter:x", source: "chapter" as const, seconds: 600 };
    expect(issueReadiness([a, b, chapter])).toEqual({ recordings: 2, minutes: 2, moreMinutes: 1 });
    expect(issueReadiness([])).toMatchObject({ moreMinutes: 3 });
  });
});

describe("minutes, not days", () => {
  it("flags a clear problem from one long recording, on one day", () => {
    const m = buildModel([{ ...rateObs("pron.vowel.ih_iy", "2026-11-20", 120, 60), seconds: 600 }], NO_PREFERENCES, now);
    expect(state(m, "pron.vowel.ih_iy").status).toBe("issue");
  });

  it("flags it from two short recordings on the same day", () => {
    const obs = [1, 2].map((i) => ({ ...rateObs("pron.vowel.ih_iy", "2026-11-20", 40, 20, `r${i}`), seconds: 100 }));
    expect(state(buildModel(obs, NO_PREFERENCES, now), "pron.vowel.ih_iy").status).toBe("issue");
  });

  it("still waits when there's under three minutes of speech", () => {
    const obs = [1, 2].map((i) => ({ ...rateObs("pron.vowel.ih_iy", "2026-11-20", 40, 20, `r${i}`), seconds: 60 }));
    expect(state(buildModel(obs, NO_PREFERENCES, now), "pron.vowel.ih_iy").status).toBe("too_early");
  });
});
