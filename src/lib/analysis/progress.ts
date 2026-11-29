import "server-only";

/**
 * How far along each recording's analysis is, for the "Checking your recording" screen: the stage it's in, and the
 * rough shape of the user's voice (bar heights only, no audio). Kept in memory: after a restart the screen simply
 * falls back to a generic shape and the first stage.
 */
export type AnalysisStage = "sounds" | "words" | "moments";

interface Progress {
  stage: AnalysisStage;
  peaks: number[];
}

const store: Map<string, Progress> = ((globalThis as { __talkProgress?: Map<string, Progress> }).__talkProgress ??= new Map());

export function startProgress(sessionId: string, pcm: Buffer) {
  store.set(sessionId, { stage: "sounds", peaks: peaksOf(pcm) });
}

export function setStage(sessionId: string, stage: AnalysisStage) {
  const p = store.get(sessionId);
  if (p) p.stage = stage;
}

export function endProgress(sessionId: string) {
  store.delete(sessionId);
}

export function getProgress(sessionId: string): Progress | null {
  return store.get(sessionId) ?? null;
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
