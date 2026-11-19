import { after, type NextRequest } from "next/server";
import { analyseRecording } from "@/lib/analysis/pipeline";
import { createSession } from "@/lib/db";
import { readWav } from "@/lib/speech/wav";
import type { SessionSource } from "@/lib/types";

const MAX_DURATION_SEC = 15 * 60;
const SOURCES: SessionSource[] = ["practice", "meeting", "dictation"];

/**
 * Upload a recording for analysis. Used by the web practice tool now, and later by the Chrome
 * extension and desktop app. Expects multipart form data:
 *   audio  - WAV file, 16 kHz 16-bit mono PCM
 *   topic  - optional prompt the user was answering
 *   source - "practice" (default), "meeting" or "dictation"
 * Returns { id } immediately; analysis runs in the background. Poll GET /api/sessions/:id for status.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const audio = form.get("audio");
  if (!(audio instanceof File)) {
    return Response.json({ error: "Missing 'audio' file." }, { status: 400 });
  }

  let wav;
  try {
    wav = readWav(Buffer.from(await audio.arrayBuffer()));
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
  if (wav.durationSec > MAX_DURATION_SEC) {
    return Response.json({ error: "Recordings can be at most 15 minutes for now." }, { status: 400 });
  }

  const topicRaw = form.get("topic");
  const topic = typeof topicRaw === "string" && topicRaw.trim() ? topicRaw.trim().slice(0, 500) : null;
  const sourceRaw = form.get("source");
  const source = SOURCES.includes(sourceRaw as SessionSource) ? (sourceRaw as SessionSource) : "practice";

  const id = createSession({ source, topic, durationSec: wav.durationSec });
  // The audio is only held in memory for analysis and never written to disk.
  after(() => analyseRecording(id, wav.pcm, wav.durationSec, topic));

  return Response.json({ id }, { status: 202 });
}
