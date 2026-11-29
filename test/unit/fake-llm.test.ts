import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { CoachFeedbackSchema } from "@/lib/analysis/coach-schema";
import { createFakeModel } from "@/lib/llm/fake";

describe("fake model (load tests)", () => {
  afterEach(() => {
    delete process.env.TALK_FAKE_LLM;
  });

  it("is refused without TALK_FAKE_LLM=1", () => {
    expect(() => createFakeModel()).toThrow(/TALK_FAKE_LLM/);
  });

  it("answers the coach's schema with a valid object", async () => {
    process.env.TALK_FAKE_LLM = "1";
    const out = await createFakeModel().generateObject({ system: "", prompt: "Transcript: we shipped the new release this week", schema: CoachFeedbackSchema, schemaName: "coach_feedback" });
    expect(CoachFeedbackSchema.safeParse(out).success).toBe(true);
    expect(out.scores.grammar).toBe(50);
  });

  it("keeps to ranges, enums and list sizes", async () => {
    process.env.TALK_FAKE_LLM = "1";
    const schema = z.object({
      n: z.number().int().min(1).max(5),
      pick: z.enum(["a", "b"]),
      list: z.array(z.string()).min(2).max(3),
      maybe: z.string().nullable(),
      short: z.string().max(5),
    });
    const out = await createFakeModel().generateObject({ system: "", prompt: "", schema, schemaName: "t" });
    expect(out.n).toBe(3);
    expect(out.pick).toBe("a");
    expect(out.list).toHaveLength(2);
    expect(out.short.length).toBeLessThanOrEqual(5);
  });
});
