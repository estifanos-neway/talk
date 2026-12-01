import { describe, expect, it } from "vitest";
import { PROMPTS, freshPromptIndex } from "@/lib/practice-prompts";

describe("freshPromptIndex", () => {
  it("never repeats the prompt just spoken about", () => {
    for (const r of [0, 0.3, 0.6, 0.999]) expect(PROMPTS[freshPromptIndex(PROMPTS[0], () => r)]).not.toBe(PROMPTS[0]);
  });
  it("picks any prompt when the last topic was the speaker's own", () => {
    expect(freshPromptIndex("My weekend", () => 0)).toBe(0);
    expect(freshPromptIndex(null, () => 0.999)).toBe(PROMPTS.length - 1);
  });
});
