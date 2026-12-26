import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { minutesUsedNote } from "@/lib/reminders/feedback";
import { enqueueEmail, enqueueRecording, removeSessionJobs } from "@/lib/jobs/enqueue";
import { QUEUE_DOWN } from "@/lib/jobs/errors";
import { meetingHoldSec } from "@/lib/jobs/config";
import { requestUserId, unauthorized } from "@/lib/auth";
import { checkCanAnalyse, isLimitError, limitResponse, meterFrom, minutesStatus } from "@/lib/limits";
import { guardRate } from "@/lib/limits/rate";
import { createSession, deleteSession, failSession, findUploadedSession, heldSessions } from "@/lib/db";
import { decodeAudio } from "@/lib/speech/decode";
import type { SessionSource } from "@/lib/types";
import { recordingConsentRequired } from "@/lib/consent";

const MAX_DURATION_SEC: Record<SessionSource, number> = { practice: 15 * 60, dictation: 30 * 60, meeting: 2 * 60 * 60 };
const SOURCES: SessionSource[] = ["practice", "meeting", "dictation"];

/**
 * What the desktop app's upload is known by: a hash of the files it sent. The app keeps a recording until it hears that
 * it arrived, so when that answer is lost (connection drops, app quits) it sends the very same files again (TAL-82).
 * Null for everything else: in the browser a repeat is the person's choice, and test scripts (start=now) send the same
 * clip on purpose.
 */
function uploadKeyOf(request: NextRequest, form: FormData, files: Buffer[]): string | null {
  if (!request.headers.has("authorization") || form.get("start") === "now") return null;
  const hash = crypto.createHash("sha256");
  for (const f of files) hash.update(`${f.length}:`).update(f);
  return hash.digest("hex");
}

/** The answer for a recording that is already here: the same as the first time, with when checking starts if it's held. */
async function alreadyHere(userId: string, id: string) {
  const startsAt = (await heldSessions(userId)).get(id);
  return Response.json(startsAt ? { id, startsAt: startsAt.toISOString() } : { id }, { status: 202 });
}

/**
 * Upload a recording for analysis. Used by the web app and the desktop app. Multipart form data:
 *   audio  - the user's own voice (mic track). Any audio or video format.
 *   others - optional: everyone else on the call (call-audio track), same length/timeline as `audio`.
 *   topic  - optional prompt or meeting title
 *   source - "practice" (default), "meeting" or "dictation"
 *   start  - optional "now": check a call recording at once instead of after the hour's hold (for test scripts)
 * Returns { id } immediately; the worker analyses it in turn. A call recording ("meeting") is held for an hour first
 * (meetingHoldSec), so its owner can remove it before anything is checked; the reply then has { startsAt }. Poll GET /api/sessions/:id for status and the wait.
 * The same upload sent again by the desktop app gets the first one's answer; it is kept and charged once.
 */
export async function POST(request: NextRequest) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const noConsent = await recordingConsentRequired(request, userId);
  if (noConsent) return noConsent;
  const limited = await guardRate(request, "recording", userId);
  if (limited) return limited;
  // Say so before reading the upload when no minutes are left (a recording longer than what's left is cut in the worker).
  const meter = meterFrom(request.headers);
  try {
    await checkCanAnalyse(userId, meter);
  } catch (err) {
    if (isLimitError(err)) {
      // The desktop app only logs a refusal, so someone who never opens the site would think Talk is still listening.
      if (err.code === "minutes" && request.headers.has("authorization")) {
        await minutesUsedNote(userId, await minutesStatus(userId), new Date(), enqueueEmail).catch((e) => console.error("[minutes-email] not sent:", (e as Error).message));
      }
      return limitResponse(err);
    }
    throw err;
  }
  const form = await request.formData();

  const sourceRaw = form.get("source");
  const source = SOURCES.includes(sourceRaw as SessionSource) ? (sourceRaw as SessionSource) : "practice";
  const topicRaw = form.get("topic");
  const topic = typeof topicRaw === "string" && topicRaw.trim() ? topicRaw.trim().slice(0, 500) : null;

  const audio = form.get("audio");
  if (!(audio instanceof File)) return Response.json({ error: "Missing 'audio' file." }, { status: 400 });
  const othersFile = form.get("others");

  const audioBytes = Buffer.from(await audio.arrayBuffer());
  const othersBytes = othersFile instanceof File && othersFile.size > 0 ? Buffer.from(await othersFile.arrayBuffer()) : null;
  const uploadKey = uploadKeyOf(request, form, othersBytes ? [audioBytes, othersBytes] : [audioBytes]);
  const earlier = uploadKey ? await findUploadedSession(userId, uploadKey) : null;
  if (earlier) return alreadyHere(userId, earlier);

  let mic, others;
  try {
    mic = await decodeAudio(audioBytes);
    others = othersBytes ? await decodeAudio(othersBytes) : null;
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
  if (mic.durationSec > MAX_DURATION_SEC[source]) {
    return Response.json({ error: `Recordings of this type can be at most ${MAX_DURATION_SEC[source] / 60} minutes.` }, { status: 400 });
  }

  const holdSec = source === "meeting" && form.get("start") !== "now" ? meetingHoldSec() : 0;
  const id = await createSession(userId, { source, topic, durationSec: mic.durationSec });
  // The audio waits in the store until the worker has analysed it (then it's deleted; 24 hours at most).
  try {
    await enqueueRecording(userId, id, { source, topic, mic, others, meter, holdSec, uploadKey });
  } catch (err) {
    // The same upload got in while this one was being read (the app gave up waiting and sent it again): keep that one.
    const first = uploadKey ? await findUploadedSession(userId, uploadKey).catch(() => null) : null;
    if (first && first !== id) {
      await removeSessionJobs(userId, id);
      await deleteSession(userId, id);
      return alreadyHere(userId, first);
    }
    console.error(`Couldn't queue recording ${id}:`, err);
    await failSession(userId, id, QUEUE_DOWN).catch(() => {});
    return Response.json({ error: QUEUE_DOWN }, { status: 503 });
  }

  return Response.json(holdSec ? { id, startsAt: new Date(Date.now() + holdSec * 1000).toISOString() } : { id }, { status: 202 });
}
