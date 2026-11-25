import { describe, expect, it } from "vitest";
import { skillProgress } from "../../src/lib/curriculum/skill-progress";
import { skill } from "../../src/lib/curriculum/skills";
import { rateObs, scoreObs } from "./helpers";

const ih = skill("pron.vowel.ih_iy");

describe("skillProgress", () => {
  it("needs four recordings over three days before comparing", () => {
    expect(skillProgress(ih, ["2026-11-01", "2026-11-02", "2026-11-03"].map((d) => rateObs(ih.id, d, 40, 10)))).toBeNull();
    const sameDay = [1, 2, 3, 4].map((i) => rateObs(ih.id, "2026-11-01", 40, 10, `s${i}`));
    expect(skillProgress(ih, sameDay)).toBeNull();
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
  it("counts the recordings and days still missing", async () => {
    const { progressNeeds } = await import("../../src/lib/curriculum/skill-progress");
    expect(progressNeeds(ih, [])).toEqual({ recordings: 4, days: 3 });
    expect(progressNeeds(ih, [rateObs(ih.id, "2026-11-01", 40, 4), rateObs(ih.id, "2026-11-02", 40, 4)])).toEqual({ recordings: 2, days: 2 });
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
