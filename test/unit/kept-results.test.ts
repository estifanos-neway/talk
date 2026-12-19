import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasKept, keptForRetry } from "@/lib/analysis/kept";
import { queuedAudioPrefix, store } from "@/lib/storage";

// TAL-76: a retry of the same recording must not pay for speech scoring again.
describe("paid results kept for a retry", () => {
  let tmp: string;
  const saved = { dir: process.env.TALK_DATA_DIR, s3: process.env.S3_ENDPOINT };
  beforeAll(() => {
    tmp = mkdtempSync(path.join(os.tmpdir(), "talk-kept-"));
    process.env.TALK_DATA_DIR = tmp;
    delete process.env.S3_ENDPOINT;
  });
  afterAll(() => {
    process.env.TALK_DATA_DIR = saved.dir;
    if (saved.s3) process.env.S3_ENDPOINT = saved.s3;
    rmSync(tmp, { recursive: true, force: true });
  });

  it("pays once for the same audio, however many tries", async () => {
    const pcm = Buffer.alloc(3200, 7);
    let paid = 0;
    const score = async () => {
      paid++;
      return { words: [{ word: "hello", accuracy: 90 }], scores: { pronunciation: 88 } };
    };
    expect(await hasKept("u1", "s1", "pronunciation", pcm)).toBe(false);
    const first = await keptForRetry("u1", "s1", "pronunciation", pcm, score);
    const second = await keptForRetry("u1", "s1", "pronunciation", pcm, score);
    expect(paid).toBe(1);
    expect(second).toEqual(first);
    expect(await hasKept("u1", "s1", "pronunciation", pcm)).toBe(true);
  });

  it("pays again when the audio sent is different (cut to other minutes)", async () => {
    let paid = 0;
    const score = async () => ++paid;
    await keptForRetry("u1", "s2", "pronunciation", Buffer.alloc(3200, 1), score);
    await keptForRetry("u1", "s2", "pronunciation", Buffer.alloc(1600, 1), score);
    expect(paid).toBe(2);
  });

  it("is deleted with the job's queued audio", async () => {
    const pcm = Buffer.alloc(3200, 3);
    await keptForRetry("u1", "s3", "others", pcm, async () => ({ segments: [] }));
    await store().deletePrefix(queuedAudioPrefix("u1", "s3"));
    expect(await hasKept("u1", "s3", "others", pcm)).toBe(false);
  });

  it("doesn't keep a step that failed", async () => {
    const pcm = Buffer.alloc(3200, 4);
    await expect(keptForRetry("u1", "s4", "pronunciation", pcm, async () => { throw new Error("429 no credits remaining"); })).rejects.toThrow();
    expect(await hasKept("u1", "s4", "pronunciation", pcm)).toBe(false);
  });
});
