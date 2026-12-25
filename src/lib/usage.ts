import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { insertUsageEvent } from "./db";
import { costOf, type PaidService } from "./pricing";

/**
 * The spending ledger: every paid call records what it used and roughly what it cost. Calls answered from a cache
 * cost nothing and record nothing, and neither do calls OpenAI refused (it doesn't bill them), so record after the
 * answer. Azure bills the audio as it is sent, so that is recorded before. Which activity a call belongs to (analysing
 * a recording, making exercises, scoring practice...) comes from the surrounding `withUsage(...)`, so deep code doesn't
 * need to be told.
 */
export type Activity = "analysis" | "upload" | "practice" | "exercises" | "goals" | "voice" | "other";

type UsageContext = { userId: string | null; activity: Activity; sessionId?: string };

const context = new AsyncLocalStorage<UsageContext>();

/** Runs fn with paid calls inside it booked to this user and activity. */
export function withUsage<T>(ctx: UsageContext, fn: () => Promise<T>): Promise<T> {
  return context.run(ctx, fn);
}

/** Whose work is running now, if any (the stand-in faults in end-to-end tests use it to fail one learner's calls). */
export function currentUsageUserId(): string | null {
  return context.getStore()?.userId ?? null;
}

export function recordUsage(service: PaidService, units: { seconds?: number; chars?: number; input?: number; output?: number; cached?: number; cacheWrites?: number }, purpose?: string) {
  try {
    const ctx = context.getStore();
    const saved = insertUsageEvent(ctx?.userId ?? null, {
      at: new Date().toISOString(),
      activity: ctx?.activity ?? "other",
      service,
      purpose: purpose ?? null,
      units: Object.fromEntries(Object.entries(units).map(([k, v]) => [k, Math.round((v ?? 0) * 100) / 100])),
      cost: costOf(service, units),
      sessionId: ctx?.sessionId ?? null,
    });
    saved.catch((err) => console.warn("Couldn't record usage:", err));
  } catch (err) {
    console.warn("Couldn't record usage:", err); // never let bookkeeping break the real work
  }
}

/** Seconds of 16 kHz, 16-bit mono audio in a buffer. */
export const pcmSeconds = (pcm: Buffer) => pcm.length / 32000;
