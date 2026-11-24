import { describe, expect, it } from "vitest";
import { cleanGoal } from "@/lib/curriculum/goals";

describe("cleanGoal", () => {
  it("keeps known skills once, at the highest weight, at most 8", () => {
    const g = cleanGoal({
      text: "  Pitch   to investors ",
      skills: [
        { id: "disc.structure", weight: 2 },
        { id: "disc.structure", weight: 3 },
        { id: "made.up", weight: 3 },
        { id: "flu.pace", weight: 9 },
        { id: "flu.pausing", weight: 0 },
      ],
      situations: ["An investor asks why now", "An investor asks why now", 42, "x ".repeat(30)],
    });
    expect(g.text).toBe("Pitch to investors");
    expect(g.skills).toEqual({ "disc.structure": 3, "flu.pace": 3, "flu.pausing": 1 });
    expect(g.situations).toEqual(["An investor asks why now"]);
  });

  it("accepts a skills map and rejects junk sent back from the page", () => {
    expect(cleanGoal({ text: "Talk", skills: { "flu.pace": 2 }, situations: [] }).skills).toEqual({ "flu.pace": 2 });
    expect(cleanGoal({ text: 5, skills: "nope", situations: null })).toEqual({ text: "", skills: {}, situations: [] });
  });
});
