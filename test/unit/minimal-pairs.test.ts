import { describe, expect, it } from "vitest";
import { dictionary } from "cmu-pronouncing-dictionary";
import { MINIMAL_PAIRS } from "../../src/lib/curriculum/minimal-pairs";
import { SKILLS_BY_ID } from "../../src/lib/curriculum/skills";

const phones = (w: string) => (dictionary as Record<string, string>)[w]?.replace(/\d/g, "").toLowerCase().split(" ");
// CMU writes the weak vowel as "ah" (unstressed); Azure calls it "ax". Same for "h" vs "hh".
const norm = (p: string) => ({ hh: "h" })[p as "hh"] ?? p;

describe("minimal pairs", () => {
  for (const [skillId, pairs] of Object.entries(MINIMAL_PAIRS)) {
    it(skillId, () => {
      const group = new Set(SKILLS_BY_ID.get(skillId)?.phonemes ?? []);
      for (const [a, b] of pairs) {
        const pa = phones(a)?.map(norm);
        const pb = phones(b)?.map(norm);
        expect(pa, `${a} missing from CMUdict`).toBeTruthy();
        expect(pb, `${b} missing from CMUdict`).toBeTruthy();
        if (skillId === "pron.final_consonants") {
          // b is a without its final consonant
          expect(pa!.slice(0, -1), `${a}/${b}`).toEqual(pb);
          continue;
        }
        expect(pa!.length, `${a}/${b} length`).toBe(pb!.length);
        const diffs = pa!.map((p, i) => [p, pb![i]]).filter(([x, y]) => x !== y);
        expect(diffs, `${a}/${b} should differ by one sound`).toHaveLength(1);
        const [[x, y]] = diffs;
        expect(group.has(x) || group.has(y), `${a}/${b}: ${x}/${y} not in ${[...group]}`).toBe(true);
      }
    });
  }
});
