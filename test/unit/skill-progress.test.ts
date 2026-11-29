import { describe, expect, it } from "vitest";
import { skillProgress } from "../../src/lib/curriculum/skill-progress";
import { skill } from "../../src/lib/curriculum/skills";
import { rateObs, scoreObs } from "./helpers";

const ih = skill("pron.vowel.ih_iy");

describe("skillProgress", () => {
  it("needs two recordings and two minutes of speech, on any days", () => {
    expect(skillProgress(ih, [{ ...rateObs(ih.id, "2026-11-01", 40, 10), seconds: 600 }])).toBeNull();
    const short = [1, 2].map((i) => ({ ...rateObs(ih.id, "2026-11-01", 40, 10, `s${i}`), seconds: 45 }));
    expect(skillProgress(ih, short)).toBeNull();
    const enough = [1, 2].map((i) => ({ ...rateObs(ih.id, "2026-11-01", 40, i === 1 ? 20 : 2, `s${i}`), seconds: 150 }));
    expect(skillProgress(ih, enough)?.direction).toBe("better");
  });

  it("compares the first recordings with the latest ones", () => {
    const obs = [
      rateObs(ih.id, "2026-11-01", 40, 16),
      rateObs(ih.id, "2026-11-02", 40, 14),
      rateObs(ih.id, "2026-11-10", 40, 4),
      rateObs(ih.id, "2026-11-12", 40, 2),
    ];
    const p = skillProgress(ih, obs)!;
    expect(p.then).toBeCloseTo(0.375);
    expect(p.now).toBeCloseTo(0.075);
    expect(p.direction).toBe("better");
  });

  it("calls small changes steady and ignores chapter tries", () => {
    const s = skill("disc.structure");
    const obs = ["2026-11-01", "2026-11-03", "2026-11-06", "2026-11-09"].map((d, i) => scoreObs(s.id, d, 60 + i));
    obs.push({ ...scoreObs(s.id, "2026-11-10", 100), source: "chapter" });
    expect(skillProgress(s, obs)!.direction).toBe("steady");
  });
});

describe("progressNeeds", () => {
  it("counts the recordings and minutes still missing", async () => {
    const { progressNeeds } = await import("../../src/lib/curriculum/skill-progress");
    expect(progressNeeds(ih, [])).toEqual({ recordings: 2, minutes: 2 });
    expect(progressNeeds(ih, [{ ...rateObs(ih.id, "2026-11-01", 40, 4), seconds: 45 }])).toEqual({ recordings: 1, minutes: 2 });
  });
});

describe("soundWords", () => {
  it("prefers the user's own words, then the description's examples", async () => {
    const { soundWords } = await import("../../src/lib/curriculum/sound-words");
    const lr = skill("pron.cons.l_r");
    expect(soundWords({ skill: lr, examples: [] })).toEqual(["light", "right"]);
    expect(soundWords({ skill: lr, examples: [{ text: "Really", sessionId: "s", at: "" }, { text: "two words", sessionId: "s", at: "" }] })).toEqual(["really", "light", "right"]);
  });
});

describe("skillSeries", () => {
  it("gives one point per recording, oldest first, higher is better", async () => {
    const { skillSeries, fineFrom } = await import("../../src/lib/curriculum/skill-progress");
    const pts = skillSeries(ih, [rateObs(ih.id, "2026-11-03", 40, 2), rateObs(ih.id, "2026-11-01", 40, 20)]);
    expect(pts.map((p) => p.at.slice(0, 10))).toEqual(["2026-11-01", "2026-11-03"]);
    expect(pts[1].value).toBeGreaterThan(pts[0].value);
    expect(pts[1].value).toBeGreaterThan(fineFrom(ih));
  });
});
