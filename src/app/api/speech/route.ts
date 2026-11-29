import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isAuthorized, unauthorized } from "@/lib/auth";
import { dataPath } from "@/lib/paths";
import { recordUsage, withUsage } from "@/lib/usage";
import { currentUserId } from "@/lib/current-user";

/**
 * Speaks a short sentence aloud (example answers, corrected sentences), so lessons can be heard rather than read.
 * GET /api/speech?text=... returns MP3. Results are cached on disk, so each sentence is generated once.
 */
const VOICE = process.env.TTS_VOICE || "marin";
const MODEL = "gpt-4o-mini-tts";

export async function GET(request: Request) {
  if (!isAuthorized(request)) return unauthorized();
  const userId = await currentUserId();
  const text = (new URL(request.url).searchParams.get("text") ?? "").trim();
  if (!text || text.length > 400) return Response.json({ error: "Send text of 1 to 400 characters." }, { status: 400 });
  if (!process.env.OPENAI_API_KEY) return Response.json({ error: "Speech isn't set up on this server." }, { status: 503 });

  const key = crypto.createHash("sha256").update(`${MODEL}\0${VOICE}\0${text}`).digest("hex").slice(0, 32);
  const file = path.join(dataPath("tts"), `${key}.mp3`);
  if (!fs.existsSync(file)) {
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
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return new Response(fs.readFileSync(file), {
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=31536000, immutable" },
  });
}
