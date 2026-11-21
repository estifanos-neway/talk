import "server-only";
import type { TranscriptSegment } from "../types";
import { transcribe as azureTranscribe } from "./azure";
import { diarize } from "./diarize";
import { REQUIRED_SAMPLE_RATE } from "./wav";

/**
 * Transcribes the other people on a call (used only as context: what was asked, what was discussed).
 * OpenAI's transcription costs about a third of Azure's real-time transcription and returns timed segments, so it's
 * the default; Azure is the fallback. Set OTHERS_TRANSCRIBER=azure to always use Azure.
 */
const CHUNK_SEC = 20 * 60;

export async function transcribeOthers(pcm: Buffer): Promise<{ segments: TranscriptSegment[]; service: "openai" | "azure" }> {
  if (process.env.OPENAI_API_KEY && process.env.OTHERS_TRANSCRIBER !== "azure") {
    try {
      const chunkBytes = CHUNK_SEC * REQUIRED_SAMPLE_RATE * 2;
      const segments: TranscriptSegment[] = [];
      for (let start = 0; start < pcm.length; start += chunkBytes) {
        const offsetMs = Math.round((start / 2 / REQUIRED_SAMPLE_RATE) * 1000);
        for (const s of await diarize(pcm.subarray(start, start + chunkBytes))) {
          if (s.text) segments.push({ startMs: s.startMs + offsetMs, endMs: s.endMs + offsetMs, text: s.text });
        }
      }
      return { segments, service: "openai" };
    } catch (err) {
      console.warn("OpenAI transcription of the call audio failed; using Azure:", err);
    }
  }
  return { segments: await azureTranscribe(pcm), service: "azure" };
}
