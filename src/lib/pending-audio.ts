import "server-only";
import { connection } from "next/server";
import { store, uploadKey, uploadsPrefix } from "./storage";

/**
 * Temporary storage for uploaded recordings that wait for the user to pick their voice.
 * Kept in the audio store under users/<userId>/uploads/, deleted after analysis, or after 24 hours: an upload older
 * than that is treated as gone the moment anyone looks, and a sweep (at most hourly) removes forgotten ones.
 */
export const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const SWEEP_EVERY_MS = 60 * 60 * 1000;
let lastSweep = 0;

const expired = (lastModified: Date, now = Date.now()) => now - lastModified.getTime() > PENDING_MAX_AGE_MS;

export async function savePendingAudio(userId: string, sessionId: string, pcm: Buffer) {
  await store().put(uploadKey(userId, sessionId), pcm, "application/octet-stream");
  if (Date.now() - lastSweep > SWEEP_EVERY_MS) void sweepExpiredUploads().catch((err) => console.error("Upload sweep failed:", err));
}

export async function loadPendingAudio(userId: string, sessionId: string, now = Date.now()): Promise<Buffer | null> {
  const key = uploadKey(userId, sessionId);
  const obj = await store().get(key);
  if (!obj) return null;
  if (expired(obj.lastModified, now)) {
    await store().delete(key);
    return null;
  }
  return obj.body;
}

// Reads await connection() (like db.ts) so pages check the store per request instead of baking it into a prerender.
export async function hasPendingAudio(userId: string, sessionId: string, now?: number): Promise<boolean> {
  await connection();
  now ??= Date.now();
  const head = await store().head(uploadKey(userId, sessionId));
  return !!head && !expired(head.lastModified, now);
}

/** The sessions whose upload is still waiting for a voice choice, with one listing instead of a lookup per session. */
export async function waitingUploadIds(userId: string, now?: number): Promise<Set<string>> {
  await connection();
  now ??= Date.now();
  const prefix = uploadsPrefix(userId);
  return new Set(
    (await store().list(prefix))
      .filter((o) => !expired(o.lastModified, now) && o.key.endsWith(".pcm"))
      .map((o) => o.key.slice(prefix.length, -".pcm".length)),
  );
}

export async function deletePendingAudio(userId: string, sessionId: string) {
  await store().delete(uploadKey(userId, sessionId));
}

/** Removes every waiting upload older than 24 hours, for all users. Returns how many were removed. */
export async function sweepExpiredUploads(now = Date.now()): Promise<number> {
  lastSweep = now;
  const s = store();
  let removed = 0;
  for (const userId of await s.folders("users/")) {
    let prefix: string;
    try {
      prefix = uploadsPrefix(userId);
    } catch {
      continue; // not a user folder we wrote
    }
    for (const o of await s.list(prefix)) {
      if (expired(o.lastModified, now)) {
        await s.delete(o.key);
        removed++;
      }
    }
  }
  return removed;
}
