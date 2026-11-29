import "server-only";
import { setAnalysisStage } from "../db";

/**
 * How far along a recording's analysis is, for the "Checking your recording" screen. The worker writes the stage to
 * the recording's job (analysis_jobs.stage); the voice shape (bar heights only, no audio) is saved when it's queued.
 */
export type AnalysisStage = "sounds" | "words" | "moments";

/** Never lets a progress update break the analysis itself. */
export function setStage(userId: string, sessionId: string, stage: AnalysisStage) {
  void setAnalysisStage(userId, sessionId, stage).catch((err) => console.warn("Couldn't save the analysis stage:", err));
}

/** Loudness in `bars` slices of 16-bit mono audio, scaled 0.1-1. */
export function peaksOf(pcm: Buffer, bars = 56): number[] {
  const samples = Math.floor(pcm.length / 2);
  if (!samples) return [];
  const step = Math.max(1, Math.floor(samples / bars));
  const raw: number[] = [];
  for (let b = 0; b < bars; b++) {
    let sum = 0;
    let n = 0;
    // Every 4th sample is plenty for a shape.
    for (let i = b * step; i < Math.min((b + 1) * step, samples); i += 4) {
      const v = pcm.readInt16LE(i * 2) / 32768;
      sum += v * v;
      n++;
    }
    raw.push(n ? Math.sqrt(sum / n) : 0);
  }
  const max = Math.max(...raw, 1e-4);
  return raw.map((v) => Math.round(Math.max(0.1, v / max) * 100) / 100);
}
