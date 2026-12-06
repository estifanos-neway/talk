import { bytesResponse } from "@/lib/audio/byte-range";
import { requestUserId, unauthorized } from "@/lib/auth";
import { getPending } from "@/lib/db";
import { loadPendingAudio } from "@/lib/pending-audio";
import { isValidId } from "@/lib/storage";
import type { SpeakerSegment } from "@/lib/speech/diarize";
import { wavFromPcm } from "@/lib/speech/fillers";
import { REQUIRED_SAMPLE_RATE } from "@/lib/speech/wav";

/**
 * A few seconds of one speaker from an uploaded recording that's waiting for "Which voice is yours?",
 * so the user can pick by ear. Only available while the recording waits; the audio is deleted after.
 */
const SAMPLE_SECONDS = 8;

export async function GET(request: Request, ctx: RouteContext<"/api/sessions/[id]/speaker-sample">) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const { id } = await ctx.params;
  const speaker = new URL(request.url).searchParams.get("speaker");
  if (!isValidId(id)) return Response.json({ error: "No sample available." }, { status: 404 });
  const pending = await getPending<{ segments: SpeakerSegment[] }>(userId, id);
  const pcm = pending ? await loadPendingAudio(userId, id) : null;
  if (!pending || !pcm || !speaker) return Response.json({ error: "No sample available." }, { status: 404 });

  // Their longest stretches first: easiest to recognise.
  const segs = pending.segments.filter((s) => s.speaker === speaker).sort((a, b) => b.endMs - b.startMs - (a.endMs - a.startMs));
  const parts: Buffer[] = [];
  let total = 0;
  const limit = SAMPLE_SECONDS * REQUIRED_SAMPLE_RATE * 2;
  for (const s of segs) {
    const start = Math.max(0, Math.round((s.startMs / 1000) * REQUIRED_SAMPLE_RATE) * 2);
    const end = Math.min(pcm.length, Math.round((s.endMs / 1000) * REQUIRED_SAMPLE_RATE) * 2);
    const part = pcm.subarray(start, Math.min(end, start + limit - total));
    parts.push(part, Buffer.alloc(REQUIRED_SAMPLE_RATE / 2)); // a quarter-second gap between stretches
    total += part.length;
    if (total >= limit) break;
  }
  if (!total) return Response.json({ error: "No sample available." }, { status: 404 });
  return bytesResponse(request, new Uint8Array(wavFromPcm(Buffer.concat(parts))), "audio/wav", "no-store");
}
