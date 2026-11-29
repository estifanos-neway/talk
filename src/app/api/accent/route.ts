import { requestUserId, unauthorized } from "@/lib/auth";
import { accentVerdict } from "@/lib/curriculum/accent-verdict";
import { SKILLS_BY_ID } from "@/lib/curriculum/skills";
import { assessScripted } from "@/lib/speech/azure";
import { decodeAudio } from "@/lib/speech/decode";
import { withUsage } from "@/lib/usage";
import { recordingConsentRequired } from "@/lib/consent";
import { chargeSpeech, checkCanAnalyse, isLimitError, limitResponse, meterFrom } from "@/lib/limits";
import { cutToSpeech } from "@/lib/limits/clip";
import { guardRate } from "@/lib/limits/rate";

/**
 * One try on the accent page: multipart audio (a few seconds), skill (a sound skill) and word. Scores the word with
 * the speech service and returns the verdict (what Talk heard, how clear, what to change, does it matter). The audio
 * is only scored, never kept.
 */
export async function POST(request: Request) {
  const userId = await requestUserId(request);
  if (!userId) return unauthorized();
  const noConsent = await recordingConsentRequired(request, userId);
  if (noConsent) return noConsent;
  const limited = await guardRate(request, "drill", userId);
  if (limited) return limited;
  const meter = meterFrom(request.headers);
  try {
    await checkCanAnalyse(userId, meter);
  } catch (err) {
    if (isLimitError(err)) return limitResponse(err);
    throw err;
  }
  const form = await request.formData();
  const audio = form.get("audio");
  const skill = SKILLS_BY_ID.get(String(form.get("skill") ?? ""));
  const word = String(form.get("word") ?? "").trim();
  if (!(audio instanceof File) || !skill?.phonemes?.length || !/^[a-zA-Z'-]{1,30}$/.test(word))
    return Response.json({ error: "Send 'audio', a sound 'skill' and one 'word'." }, { status: 400 });

  let decoded;
  try {
    decoded = await decodeAudio(Buffer.from(await audio.arrayBuffer()));
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
  if (decoded.durationSec > 8) return Response.json({ error: "Just the one word, please." }, { status: 400 });

  try {
    const result = await withUsage({ userId, activity: "practice" }, () => assessScripted(decoded.pcm, word));
    const verdict = accentVerdict(skill, word, result.words.find((w) => w.word.toLowerCase() === word.toLowerCase()) ?? result.words[0] ?? null);
    if (!verdict) return Response.json({ error: "We couldn't hear the word. Try once more, a little closer to the mic." }, { status: 422 });
    // One word is a second or two; it still counts, like every check of the learner's voice.
    await chargeSpeech(userId, { kind: "accent", ref: crypto.randomUUID(), seconds: cutToSpeech(decoded.pcm, Infinity).speechSec, meter });
    return Response.json(verdict);
  } catch (err) {
    console.error("Accent try failed:", err);
    return Response.json({ error: "That didn't work this time. Try again." }, { status: 502 });
  }
}
