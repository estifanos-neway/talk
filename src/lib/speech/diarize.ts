import "server-only";
import { spawn } from "node:child_process";
import { cached, hashKey } from "../cache";
import { pcmSeconds, recordUsage } from "../usage";
import { REQUIRED_SAMPLE_RATE } from "./wav";
import { standInsOn } from "../standins/guard";
import { actOnFault } from "../standins/faults";
import { standInTranscribe } from "./standin";

/**
 * Splits a single-track recording (an uploaded meeting) by speaker, using OpenAI's diarizing transcription.
 * The audio is compressed to Opus first so even long meetings fit the 25 MB upload limit.
 */
export interface SpeakerSegment {
  speaker: string;
  startMs: number;
  endMs: number;
  text: string;
}

export interface SpeakerSummary {
  speaker: string;
  talkSeconds: number;
  /** A few things this person said, so the user can recognise themselves. */
  samples: string[];
}

export async function diarize(pcm: Buffer): Promise<SpeakerSegment[]> {
  // End-to-end tests: one speaker, saying what the stand-in speech hears (src/lib/speech/standin.ts).
  if (standInsOn()) {
    await actOnFault("speech");
    return standInTranscribe(pcm).map((s) => ({ speaker: "A", ...s }));
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("Splitting a recording by speaker needs an OpenAI API key (OPENAI_API_KEY).");

  return cached("openai-diarize", hashKey(pcm), async () => {
    const audio = await encodeOpus(pcm);
    const body = new FormData();
    body.append("model", "gpt-4o-transcribe-diarize");
    body.append("response_format", "diarized_json");
    body.append("chunking_strategy", "auto");
    body.append("file", new Blob([new Uint8Array(audio)], { type: "audio/webm" }), "recording.webm");
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body,
    });
    if (!res.ok) throw new Error(`Couldn't split the recording by speaker (${res.status}).`);
    recordUsage("openai-transcribe", { seconds: pcmSeconds(pcm) }, "speakers and call audio"); // after: refused calls are free
    const json = (await res.json()) as { segments: { speaker: string; start: number; end: number; text: string }[] };
    return json.segments.map((s) => ({
      speaker: s.speaker,
      startMs: Math.round(s.start * 1000),
      endMs: Math.round(s.end * 1000),
      text: s.text.trim(),
    }));
  });
}

export function summariseSpeakers(segments: SpeakerSegment[]): SpeakerSummary[] {
  const bySpeaker = new Map<string, SpeakerSegment[]>();
  for (const s of segments) bySpeaker.set(s.speaker, [...(bySpeaker.get(s.speaker) ?? []), s]);
  return [...bySpeaker.entries()]
    .map(([speaker, segs]) => ({
      speaker,
      talkSeconds: Math.round(segs.reduce((t, s) => t + (s.endMs - s.startMs), 0) / 1000),
      // Prefer longer lines: they're easier to recognise.
      samples: [...segs]
        .sort((a, b) => b.text.length - a.text.length)
        .slice(0, 3)
        .sort((a, b) => a.startMs - b.startMs)
        .map((s) => s.text),
    }))
    .sort((a, b) => b.talkSeconds - a.talkSeconds);
}

/**
 * Builds two same-length tracks from one: the chosen speaker's parts (everything else silenced) and everyone
 * else's. Keeping the timeline lets the analysis treat it exactly like a two-track meeting recording.
 */
export function splitTracks(pcm: Buffer, segments: SpeakerSegment[], speaker: string): { mine: Buffer; others: Buffer } {
  const mine = Buffer.alloc(pcm.length);
  const others = Buffer.alloc(pcm.length);
  const toByte = (ms: number) => Math.min(pcm.length, Math.max(0, Math.round((ms / 1000) * REQUIRED_SAMPLE_RATE) * 2));
  for (const s of segments) {
    const start = toByte(s.startMs - 150); // small margin so word edges aren't clipped
    const end = toByte(s.endMs + 150);
    pcm.copy(s.speaker === speaker ? mine : others, start, start, end);
  }
  return { mine, others };
}

function encodeOpus(pcm: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const proc = spawn(/*turbopackIgnore: true*/ process.env.FFMPEG_PATH || "ffmpeg", [
      "-hide_banner", "-loglevel", "error",
      "-f", "s16le", "-ar", String(REQUIRED_SAMPLE_RATE), "-ac", "1", "-i", "pipe:0",
      "-c:a", "libopus", "-b:a", "24k", "-f", "webm", "pipe:1",
    ]);
    const chunks: Buffer[] = [];
    proc.stdout.on("data", (d: Buffer) => chunks.push(d));
    proc.on("error", reject);
    proc.on("close", (code) => (code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error("Audio compression failed."))));
    proc.stdin.end(pcm);
  });
}
