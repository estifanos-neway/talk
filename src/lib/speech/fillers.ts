import "server-only";
import { cached, hashKey } from "../cache";
import { pcmSeconds, recordUsage } from "../usage";
import { REQUIRED_SAMPLE_RATE } from "./wav";

/**
 * Azure removes hesitation sounds ("um", "uh") from its transcripts, so they can't be counted from it.
 * OpenAI's whisper-1, prompted with hesitant text, keeps them. It also quietly fixes grammar, so its
 * transcript is used ONLY to count hesitation sounds; everything else uses Azure's verbatim transcript.
 *
 * Optional: returns null when no OpenAI key is configured.
 */
const HESITATIONS = ["um", "umm", "uh", "uhh", "er", "erm", "ah", "hmm", "mm"];
const PROMPT = "Umm, let me think, uh, like, hmm... Okay, so, um, here's what I'm, like, thinking.";
/** whisper-1 accepts files up to 25 MB, about 13 minutes of 16 kHz WAV. */
const CHUNK_SEC = 10 * 60;

export async function countHesitations(pcm: Buffer): Promise<Record<string, number> | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key || process.env.HESITATION_DETECTION === "off") return null;

  return cached("whisper-hesitations", hashKey(pcm), async () => {
    const counts: Record<string, number> = {};
    const chunkBytes = CHUNK_SEC * REQUIRED_SAMPLE_RATE * 2;
    for (let start = 0; start < pcm.length; start += chunkBytes) {
      const chunk = pcm.subarray(start, start + chunkBytes);
      const text = await transcribeChunk(key, chunk);
      recordUsage("openai-transcribe", { seconds: pcmSeconds(chunk) }, "filler words"); // after: refused calls are free
      for (const token of text.toLowerCase().match(/[a-z']+/g) ?? []) {
        if (HESITATIONS.includes(token)) {
          const k = token.startsWith("u") && token.length > 2 ? token.slice(0, 2) : token; // "umm" -> "um"
          counts[k] = (counts[k] ?? 0) + 1;
        }
      }
    }
    return counts;
  });
}

async function transcribeChunk(apiKey: string, pcm: Buffer): Promise<string> {
  const body = new FormData();
  body.append("model", "whisper-1");
  body.append("prompt", PROMPT);
  body.append("language", (process.env.SPEECH_LANGUAGE || "en-US").slice(0, 2));
  body.append("file", new Blob([new Uint8Array(wavFromPcm(pcm))], { type: "audio/wav" }), "audio.wav");
  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body,
  });
  if (!res.ok) throw new Error(`Hesitation detection failed: ${res.status}`);
  return ((await res.json()) as { text: string }).text;
}

export function wavFromPcm(pcm: Buffer): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(REQUIRED_SAMPLE_RATE, 24);
  header.writeUInt32LE(REQUIRED_SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
