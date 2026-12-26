import crypto from "node:crypto";
import { requestUserId, unauthorized } from "@/lib/auth";
import { audioResponse, store, ttsKey } from "@/lib/storage";
import { recordUsage, withUsage } from "@/lib/usage";
import { guardRate } from "@/lib/limits/rate";
import { standInsOn } from "@/lib/standins/guard";
import { standInSpeak } from "@/lib/speech/standin";
import { bytesResponse } from "@/lib/audio/byte-range";

/**
 * Speaks a short sentence aloud (example answers, corrected sentences), so lessons can be heard rather than read.
 * GET /api/speech?text=... returns MP3 (or a short-lived link to it); with &stored=1 only if it was made before. Results are kept in the audio store under
 * shared/tts/, so each sentence is generated once.
 */
const VOICE = process.env.TTS_VOICE || "marin";
const MODEL = "gpt-4o-mini-tts";

export async function GET(request: Request) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const limited = await guardRate(request, "speech", userId);
  if (limited) return limited;
  const text = (new URL(request.url).searchParams.get("text") ?? "").trim();
  if (!text || text.length > 400) return Response.json({ error: "Send text of 1 to 400 characters." }, { status: 400 });
  // End-to-end tests: hums as long as the sentence, instead of a paid voice (src/lib/speech/standin.ts).
  if (standInsOn()) return bytesResponse(request, new Uint8Array(standInSpeak(text)), "audio/wav", "private, max-age=3600");
  if (!process.env.OPENAI_API_KEY) return Response.json({ error: "Speech isn't set up on this server." }, { status: 503 });

  const key = crypto.createHash("sha256").update(`${MODEL}\0${VOICE}\0${text}`).digest("hex").slice(0, 32);
  const file = ttsKey(key);
  const stored = await store().head(file);
  // A learner practising without a score: only voices already made, never a new paid one (the player falls back to the
  // browser's own voice).
  if (!stored && new URL(request.url).searchParams.has("stored")) return Response.json({ error: "Not made yet." }, { status: 404 });
  if (!stored) {
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        voice: VOICE,
        input: text,
        instructions: "Speak clearly and naturally, like a friendly colleague in a work meeting. Moderate pace.",
        response_format: "mp3",
      }),
    });
    if (!res.ok) return Response.json({ error: "Couldn't create the audio." }, { status: 502 });
    await withUsage({ userId, activity: "voice" }, async () => recordUsage("openai-tts", { chars: text.length }, "example sentence"));
    await store().put(file, Buffer.from(await res.arrayBuffer()), "audio/mpeg");
  }
  return audioResponse(request, file, "audio/mpeg");
}
