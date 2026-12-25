import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { costOf } from "@/lib/pricing";

/**
 * Talk's spending log follows what the provider bills. In December 2026 OpenAI was out of credit for nine days and
 * refused every call, but Talk still logged each refused transcription: $5.64 logged, $0.86 billed.
 */
const db = vi.hoisted(() => ({ events: [] as { service: string; cost: number; units: Record<string, number> }[] }));
vi.mock("@/lib/db", () => ({ insertUsageEvent: async (_user: string | null, e: (typeof db.events)[number]) => void db.events.push(e) }));
vi.mock("@/lib/standins/guard", () => ({ standInsOn: () => false, assertStandInsAllowed: () => {} }));

const minute = Buffer.alloc(60 * 32000);
const refused = () => new Response("{}", { status: 429 });

describe("the spending log", () => {
  let tmp: string;
  beforeAll(() => {
    tmp = mkdtempSync(path.join(os.tmpdir(), "talk-usage-"));
  });
  beforeEach(() => {
    db.events = [];
    vi.stubEnv("OPENAI_API_KEY", "test");
    vi.stubEnv("HESITATION_DETECTION", "");
    vi.stubEnv("ANALYSIS_CACHE", "");
    vi.stubEnv("TALK_DATA_DIR", tmp);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

  it("doesn't log transcription that OpenAI refused", async () => {
    const { countHesitations } = await import("@/lib/speech/fillers");
    vi.stubGlobal("fetch", async () => refused());
    await expect(countHesitations(minute)).rejects.toThrow("429");
    expect(db.events).toEqual([]);
  });

  it("logs transcription that worked", async () => {
    const { countHesitations } = await import("@/lib/speech/fillers");
    vi.stubGlobal("fetch", async () => Response.json({ text: "um, hello" }));
    expect(await countHesitations(minute)).toEqual({ um: 1 });
    expect(db.events).toHaveLength(1);
    expect(db.events[0].cost).toBeCloseTo(0.006, 6);
  });

  it("logs only the parts OpenAI took when it starts refusing halfway", async () => {
    const { countHesitations } = await import("@/lib/speech/fillers");
    let calls = 0;
    vi.stubGlobal("fetch", async () => (calls++ ? refused() : Response.json({ text: "" })));
    await expect(countHesitations(Buffer.alloc(15 * 60 * 32000))).rejects.toThrow("429");
    expect(db.events.map((e) => e.units.seconds)).toEqual([600]);
  });

  it("prices the coach's cached input and cache writes as OpenAI bills them", () => {
    // 10,000 tokens in, of which 4,000 read from the cache and 5,000 written to it; 1,000 out.
    expect(costOf("llm", { input: 10_000, cached: 4_000, cacheWrites: 5_000, output: 1_000 })).toBeCloseTo(0.0249, 6);
    expect(costOf("llm", { input: 1_000, output: 0 })).toBeCloseTo(0.002, 6);
  });
});
