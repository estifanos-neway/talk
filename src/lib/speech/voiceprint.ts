import "server-only";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { getVoiceProfile, saveVoiceProfile } from "../db";
import { dataPath } from "../paths";
import type { TranscriptSegment } from "../types";
import { REQUIRED_SAMPLE_RATE } from "./wav";

/**
 * Recognises the user's voice, so uploaded recordings with several speakers don't need the user to pick.
 *
 * A speaker-embedding model (WeSpeaker ResNet34, run locally with sherpa-onnx) turns a stretch of speech into a
 * "voice fingerprint" vector. The user's fingerprint is learned from their own recordings: practice sessions,
 * the mic track of meetings, and voices they picked in uploads. Optional: without the model file, it's skipped.
 */

export const VOICE_MODEL_FILE = "wespeaker_en_voxceleb_resnet34.onnx";
const MODEL = () => (process.env.VOICE_MODEL_PATH ? path.resolve(/*turbopackIgnore: true*/ process.env.VOICE_MODEL_PATH) : dataPath("models", VOICE_MODEL_FILE));
const MAX_SECONDS = 60;
/** Profile updates average over at most this many recordings, so the profile can adapt over time. */
const MAX_WEIGHT = 20;
export const AUTO_PICK = { minSimilarity: 0.7, minMargin: 0.15 };

type Extractor = { createStream(): { acceptWaveform(o: { sampleRate: number; samples: Float32Array }): void; inputFinished(): void }; compute(s: unknown): Float32Array };
let extractor: Extractor | null | undefined;

function getExtractor(): Extractor | null {
  if (extractor !== undefined) return extractor;
  try {
    if (!fs.existsSync(MODEL())) {
      extractor = null;
      return null;
    }
    // Loaded at runtime: a native module that the bundler must not touch.
    const sherpa = createRequire(/*turbopackIgnore: true*/ path.join(process.cwd(), "package.json"))("sherpa-onnx-node");
    extractor = new sherpa.SpeakerEmbeddingExtractor({ model: MODEL(), numThreads: 2, debug: false }) as Extractor;
  } catch (err) {
    console.warn("Voice recognition unavailable:", err);
    extractor = null;
  }
  return extractor;
}

export const isVoiceRecognitionAvailable = () => getExtractor() !== null;

/** Joins the parts of the recording covered by `segments`, up to MAX_SECONDS. */
function speechFrom(pcm: Buffer, segments: { startMs: number; endMs: number }[]): Buffer {
  const parts: Buffer[] = [];
  let total = 0;
  const limit = MAX_SECONDS * REQUIRED_SAMPLE_RATE * 2;
  for (const s of segments) {
    const start = Math.max(0, Math.round((s.startMs / 1000) * REQUIRED_SAMPLE_RATE) * 2);
    const end = Math.min(pcm.length, Math.round((s.endMs / 1000) * REQUIRED_SAMPLE_RATE) * 2);
    if (end <= start) continue;
    const part = pcm.subarray(start, Math.min(end, start + (limit - total)));
    parts.push(part);
    total += part.length;
    if (total >= limit) break;
  }
  return Buffer.concat(parts);
}

function embed(pcm: Buffer): Float32Array | null {
  const ex = getExtractor();
  if (!ex || pcm.length < REQUIRED_SAMPLE_RATE * 2 * 3) return null; // need at least 3 seconds
  const samples = new Float32Array(pcm.length / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = pcm.readInt16LE(i * 2) / 32768;
  const stream = ex.createStream();
  stream.acceptWaveform({ sampleRate: REQUIRED_SAMPLE_RATE, samples });
  stream.inputFinished();
  return normalise(Float32Array.from(ex.compute(stream)));
}

function normalise(v: Float32Array): Float32Array {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return v.map((x) => x / n);
}

const cosine = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += a[i] * b[i];
  return d; // both are normalised
};

/** Adds the user's speech from this recording to their voice profile. */
export async function learnVoice(userId: string, pcm: Buffer, segments: TranscriptSegment[]) {
  const e = embed(speechFrom(pcm, segments));
  if (!e) return;
  const profile = await getVoiceProfile(userId);
  if (!profile) return saveVoiceProfile(userId, Array.from(e), 1);
  const w = Math.min(profile.recordings, MAX_WEIGHT);
  const merged = normalise(Float32Array.from(profile.embedding.map((x, i) => (x * w + e[i]) / (w + 1))));
  await saveVoiceProfile(userId, Array.from(merged), profile.recordings + 1);
}

export interface SpeakerMatch {
  speaker: string;
  similarity: number;
  /** How much closer the best match is than the runner-up. */
  margin: number;
  confident: boolean;
  scores: Record<string, number>;
}

/** Finds which speaker in a diarized recording sounds like the user. Null without a voice profile or model. */
export async function matchSpeaker(userId: string, pcm: Buffer, segments: { speaker: string; startMs: number; endMs: number }[]): Promise<SpeakerMatch | null> {
  if (!getExtractor()) return null;
  const profile = await getVoiceProfile(userId);
  if (!profile) return null;
  const scores: Record<string, number> = {};
  for (const speaker of new Set(segments.map((s) => s.speaker))) {
    const e = embed(speechFrom(pcm, segments.filter((s) => s.speaker === speaker)));
    if (e) scores[speaker] = Math.round(cosine(e, profile.embedding) * 1000) / 1000;
  }
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return null;
  const [speaker, similarity] = ranked[0];
  const margin = ranked.length > 1 ? similarity - ranked[1][1] : similarity;
  return {
    speaker,
    similarity,
    margin: Math.round(margin * 1000) / 1000,
    confident: similarity >= AUTO_PICK.minSimilarity && margin >= AUTO_PICK.minMargin,
    scores,
  };
}
