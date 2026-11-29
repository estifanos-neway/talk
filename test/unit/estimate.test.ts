import { describe, expect, it } from "vitest";
import { estimateWait, runModel, runSecFor, type QueueEntry } from "@/lib/jobs/estimate";

const entry = (id: string, status: string, audioSec = 60, startedAt: Date | null = null): QueueEntry => ({ id, status, audioSec, startedAt });

describe("wait estimate", () => {
  const model = { overheadSec: 20, ratio: 0.5 }; // a 60 s recording takes 50 s

  it("learns how long jobs take from recent ones, and falls back without history", () => {
    expect(runModel([])).toEqual({ overheadSec: 20, ratio: 0.6 });
    const m = runModel([60, 120, 30, 90].map((a) => ({ audioSec: a, runSec: 20 + a * 0.8 })));
    expect(m.ratio).toBeCloseTo(0.8);
    expect(runSecFor(m, 100)).toBeCloseTo(100);
  });

  it("puts the 10th of 10 recordings behind the other nine, one at a time", () => {
    const entries = Array.from({ length: 10 }, (_, i) => entry(`j${i}`, "queued"));
    const w = estimateWait(entries, "j9", model, 1)!;
    expect(w).toMatchObject({ state: "queued", ahead: 9, startsInSec: 450, doneInSec: 500 });
    // With two at a time, the wait halves.
    expect(estimateWait(entries, "j9", model, 2)!.startsInSec).toBe(200);
    expect(estimateWait(entries, "j0", model, 1)).toMatchObject({ ahead: 0, startsInSec: 0, doneInSec: 50 });
  });

  it("counts what's left of the running job, never less than 10 seconds", () => {
    const now = Date.now();
    const entries = [entry("r", "running", 60, new Date(now - 30_000)), entry("me", "queued")];
    expect(estimateWait(entries, "r", model, 1, now)).toMatchObject({ state: "running", doneInSec: 20 });
    expect(estimateWait(entries, "me", model, 1, now)).toMatchObject({ ahead: 0, startsInSec: 20, doneInSec: 70 });
    const late = [entry("r", "running", 60, new Date(now - 600_000)), entry("me", "queued")];
    expect(estimateWait(late, "me", model, 1, now)!.startsInSec).toBe(10);
  });

  it("says when a job is being tried again, and nothing for an unknown job", () => {
    expect(estimateWait([entry("a", "retrying")], "a", model, 1)!.state).toBe("retrying");
    expect(estimateWait([entry("a", "queued")], "b", model, 1)).toBeNull();
  });
});
