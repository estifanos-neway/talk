import { describe, expect, it } from "vitest";
import { buildModel, NO_PREFERENCES } from "../../src/lib/curriculum/model";
import { chapterLine, MAX_LINE } from "../../src/lib/curriculum/planner";
import { SKILL_LIST } from "../../src/lib/curriculum/skills";
import { rateObs } from "./helpers";

const now = new Date("2026-11-21T12:00:00Z");
const days = ["2026-11-15", "2026-11-17", "2026-11-19"];
const stateWith = (skill: string, examples: { text: string; better?: string }[], opp = 50, err = 5) =>
  buildModel(days.map((d, i) => ({ ...rateObs(skill, d, opp, err, `r${i}`), examples })), NO_PREFERENCES, now).states.find((s) => s.skill.id === skill)!;

describe("chapter titles and lines stay short", () => {
  it("every skill has an action title of at most 6 words and 32 characters", () => {
    for (const s of SKILL_LIST) {
      expect(s.action.split(/\s+/).length, s.id).toBeLessThanOrEqual(6);
      expect(s.action.length, s.id).toBeLessThanOrEqual(32);
    }
  });

  it("shows the slip and its fix when it's short", () => {
    expect(chapterLine(stateWith("gram.agreement", [{ text: "the users was dropping off", better: "the users were dropping off" }]))).toBe("“was” → “were”");
  });

  it("falls back to how often it happened when the slip is long", () => {
    const long = "the users that signed up during the beta last week was dropping off after the very first screen";
    const line = chapterLine(stateWith("gram.agreement", [{ text: long, better: long.replace(" was ", " were ").replace("the very first", "the first") }]));
    expect(line).toMatch(/^In \d of your last \d recordings$/);
  });

  it("names unclear words for sounds, a number for pace and fillers", () => {
    expect(chapterLine(stateWith("pron.final_consonants", [{ text: "want" }, { text: "rented" }], 40, 16))).toBe("Unclear in “want” and “rented”");
    expect(chapterLine(stateWith("pron.final_consonants", [{ text: "internationalisation" }, { text: "responsibilities" }], 40, 16))).toBe("Unclear in “internationalisation”");
    expect(chapterLine(stateWith("flu.fillers", [{ text: "um" }], 300, 24))).toMatch(/^About \d+ fillers a minute$/);
  });

  it("is never longer than the limit", () => {
    for (const s of SKILL_LIST.filter((x) => x.measured)) {
      const line = chapterLine(stateWith(s.id, [{ text: "an example that is really rather long indeed", better: "a much better example that is also really rather long" }]));
      expect(line.length, `${s.id}: ${line}`).toBeLessThanOrEqual(MAX_LINE);
    }
  });
});
