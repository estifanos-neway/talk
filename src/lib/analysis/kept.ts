import "server-only";
import { hashKey } from "../cache";
import { queuedAudioPrefix, store } from "../storage";

/**
 * Keeps the result of a paid step (Azure scoring, transcription) next to the job's queued audio, so a retry of the
 * same recording reuses it instead of paying again (TAL-76: with OpenAI out of credit, each retry paid Azure in full
 * before failing at the coach step, 12 to 14 times per recording). Keyed by the exact audio sent, so a retry that cuts
 * the audio differently pays for its own result. Deleted with the queued audio when the job ends
 * (removeJobAudio in src/lib/jobs/worker.ts), so nothing outlives the job.
 */
export const keptKey = (userId: string, sessionId: string, step: string, pcm: Buffer) =>
  `${queuedAudioPrefix(userId, sessionId)}kept-${step}-${hashKey(pcm)}.json`;

export async function keptForRetry<T>(userId: string, sessionId: string, step: string, pcm: Buffer, run: () => Promise<T>): Promise<T> {
  const key = keptKey(userId, sessionId, step, pcm);
  try {
    const hit = await store().get(key);
    if (hit) return JSON.parse(hit.body.toString("utf8")) as T;
  } catch (err) {
    console.warn(`Couldn't read the kept ${step} result (paying for it again):`, (err as Error).message);
  }
  const value = await run();
  try {
    await store().put(key, Buffer.from(JSON.stringify(value)), "application/json");
  } catch (err) {
    console.warn(`Couldn't keep the ${step} result for a retry:`, (err as Error).message);
  }
  return value;
}

/** Whether a paid step already has a kept result for this audio (so the AI check before it can be skipped). */
export async function hasKept(userId: string, sessionId: string, step: string, pcm: Buffer): Promise<boolean> {
  try {
    return (await store().head(keptKey(userId, sessionId, step, pcm))) !== null;
  } catch {
    return false;
  }
}
