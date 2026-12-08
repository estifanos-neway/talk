/**
 * How long someone waits for feedback, from the queue as it stands and how long recent jobs took. Plain arithmetic
 * so the site can show an honest number: where you are in line, when yours starts, and when it should be done.
 */

import { priorityFor } from "./config";

/** Without history: roughly 20 seconds of fixed work plus 0.6 seconds per second of audio. */
const DEFAULT_OVERHEAD_SEC = 20;
const DEFAULT_RATIO = 0.6;

export interface RunModel {
  overheadSec: number;
  /** Seconds of work per second of audio. */
  ratio: number;
}

/** Learns the seconds-per-audio-second from recent jobs (the median, so one odd job doesn't swing it). */
export function runModel(history: { audioSec: number; runSec: number }[]): RunModel {
  const ratios = history
    .filter((h) => h.audioSec >= 5 && h.runSec > 0)
    .map((h) => Math.max(0, h.runSec - DEFAULT_OVERHEAD_SEC) / h.audioSec)
    .sort((a, b) => a - b);
  if (ratios.length < 3) return { overheadSec: DEFAULT_OVERHEAD_SEC, ratio: DEFAULT_RATIO };
  const mid = ratios[Math.floor(ratios.length / 2)];
  return { overheadSec: DEFAULT_OVERHEAD_SEC, ratio: Math.min(3, Math.max(0.1, mid)) };
}

export const runSecFor = (m: RunModel, audioSec: number) => m.overheadSec + m.ratio * audioSec;

export interface QueueEntry {
  id: string;
  status: string;
  audioSec: number;
  startedAt: Date | null;
}

export interface Wait {
  /**
   * "paused": a service Talk needs is refusing requests; the job waits for it, not for its turn.
   * "held": a call recording in its hour before checking starts, while its owner can still remove it.
   */
  state: "queued" | "running" | "retrying" | "paused" | "held";
  /** Jobs ahead in line (not counting the ones already running). */
  ahead: number;
  /** Seconds until this job should start (0 once running). */
  startsInSec: number;
  /** Seconds until it should be done. */
  doneInSec: number;
}

/**
 * Simulates the line: `concurrency` slots, each taking the next job when free: short recordings first (priorityFor),
 * then in order. Running jobs take what's
 * left of their estimate (at least 10 seconds: an estimate already passed means "any moment now", not "done").
 */
export function estimateWait(entries: QueueEntry[], id: string, model: RunModel, concurrency: number, now = Date.now()): Wait | null {
  const mine = entries.find((e) => e.id === id);
  if (!mine) return null;
  const slots = Array.from({ length: Math.max(1, concurrency) }, () => 0);
  const takeSlot = (sec: number) => {
    slots.sort((a, b) => a - b);
    const start = slots[0];
    slots[0] = start + sec;
    return { start, end: start + sec };
  };
  const running = entries.filter((e) => e.status === "running");
  // Stable sort: same priority keeps the order the jobs were queued in.
  const waiting = entries.filter((e) => e.status !== "running").sort((a, b) => priorityFor(b.audioSec) - priorityFor(a.audioSec));

  for (const r of running) {
    const elapsed = r.startedAt ? (now - r.startedAt.getTime()) / 1000 : 0;
    const left = Math.max(10, runSecFor(model, r.audioSec) - elapsed);
    const t = takeSlot(left);
    if (r.id === id) return { state: "running", ahead: 0, startsInSec: 0, doneInSec: Math.round(t.end) };
  }
  let ahead = 0;
  for (const w of waiting) {
    const t = takeSlot(runSecFor(model, w.audioSec));
    if (w.id === id) return { state: w.status === "retrying" ? "retrying" : "queued", ahead, startsInSec: Math.round(t.start), doneInSec: Math.round(t.end) };
    ahead++;
  }
  return null;
}
