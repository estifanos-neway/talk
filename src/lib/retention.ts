import "server-only";
import { expireLogs, expireWords, sessionAges, withJobLock } from "./db";
import { RETENTION } from "./legal/retention";
import { sweepExpiredUploads } from "./pending-audio";
import { sessionClipsPrefix, store, userPrefix } from "./storage";

/**
 * The clean-up job: removes what has passed the limits the privacy policy promises (src/lib/legal/retention.ts), for
 * everyone, with and without an account. Recordings marked Keep are left alone. Runs every few hours (see
 * src/instrumentation.ts); one server at a time.
 *
 * - Full audio waiting for a voice choice: 24 hours (uploads).
 * - Voice clips: 90 days from the recording, and at once when their recording is gone.
 * - Transcripts, scores, feedback and quotes from them: 1 year from the recording. Numbers with no words stay.
 * - Sign-in log and expired one-time codes: 30 days.
 * Server logs and backups age out on the server itself (infra/), not here.
 */

const DAY = 24 * 60 * 60 * 1000;
/** A clip folder with no recording is left for a day first, in case its recording is being saved or moved. */
const ORPHAN_GRACE_MS = DAY;

export interface RetentionResult {
  uploads: number;
  clipFolders: number;
  clipFiles: number;
  words: Record<string, number>;
  logs: { signIns: number; codes: number };
}

/** Removes every clip folder whose recording is older than the clip limit (and not kept), or no longer exists. */
async function expireClips(now: Date): Promise<{ folders: number; files: number }> {
  const s = store();
  const cutoff = new Date(now.getTime() - RETENTION.voiceClipDays * DAY);
  let folders = 0;
  let files = 0;
  for (const userId of await s.folders("users/")) {
    let clips: string;
    try {
      clips = `${userPrefix(userId)}clips/`;
    } catch {
      continue; // not a folder Talk wrote
    }
    const sessionIds = await s.folders(clips);
    if (!sessionIds.length) continue;
    const ages = await sessionAges(userId, sessionIds);
    for (const id of sessionIds) {
      const prefix = `${clips}${id}/`;
      const session = ages.get(id);
      let due = false;
      if (session) due = !session.keep && session.createdAt < cutoff;
      else {
        const objects = await s.list(prefix);
        due = objects.every((o) => now.getTime() - o.lastModified.getTime() > ORPHAN_GRACE_MS);
      }
      if (!due) continue;
      files += await s.deletePrefix(prefix);
      folders++;
    }
  }
  return { folders, files };
}

/** One pass of the clean-up. Returns null when another server is running it right now. */
export async function runRetention(now = new Date()): Promise<RetentionResult | null> {
  return withJobLock("talk-retention", async () => {
    const uploads = await sweepExpiredUploads(now.getTime());
    // Words first: recordings past a year go, and their clips with them.
    const words = await expireWords(new Date(now.getTime() - RETENTION.transcriptDays * DAY));
    let goneClips = 0;
    for (const s of words.sessions) goneClips += await store().deletePrefix(sessionClipsPrefix(s.userId, s.id));
    const clips = await expireClips(now);
    clips.files += goneClips;
    const logs = await expireLogs(new Date(now.getTime() - RETENTION.logDays * DAY));
    return { uploads, clipFolders: clips.folders, clipFiles: clips.files, words: words.counts, logs };
  });
}

/** How often the job runs, and how long after the server starts the first pass waits. */
export const RETENTION_EVERY_MS = 6 * 60 * 60 * 1000;
const FIRST_RUN_AFTER_MS = 2 * 60 * 1000;

/** Starts the schedule in this process. TALK_RETENTION=0 turns it off (tests, scratch servers). */
export function scheduleRetention() {
  const g = globalThis as unknown as { talkRetention?: ReturnType<typeof setInterval> };
  if (g.talkRetention || process.env.TALK_RETENTION === "0" || !process.env.DATABASE_URL) return;
  const pass = () =>
    runRetention()
      .then((r) => r && console.log(`[retention] ${JSON.stringify(r)}`))
      .catch((err) => console.error("[retention] failed:", err));
  setTimeout(pass, FIRST_RUN_AFTER_MS).unref?.();
  g.talkRetention = setInterval(pass, RETENTION_EVERY_MS);
  g.talkRetention.unref?.();
}
