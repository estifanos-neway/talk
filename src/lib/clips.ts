import "server-only";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { Moment } from "./moments";
import { userPath } from "./user-context";
import { REQUIRED_SAMPLE_RATE } from "./speech/wav";
import type { AssessedWord } from "./types";
import { soundTallies } from "./curriculum/evidence";
import { SKILLS_BY_ID } from "./curriculum/skills";

/**
 * Short clips of the user's own voice around each moment, so practice can replay what they actually said.
 * Only the user's track is clipped (never the other people on a call). Approved by the owner on 2026-11-21.
 * Stored as small mono MP3s under <data dir>/clips/<session id>/<moment index>.mp3.
 */
export interface ClipRange {
  startMs: number;
  endMs: number;
}

const PAD_MS = 350;
const MAX_MS = 25_000;

const norm = (w: string) => w.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9']/g, "");

/**
 * Finds where `said` was spoken, using the word timings: the stretch of words that best matches its first words,
 * extended to its length.
 */
export function findClipRange(words: AssessedWord[], said: string): ClipRange | null {
  const target = said.split(/\s+/).map(norm).filter(Boolean);
  const spoken = words.map((w) => norm(w.word));
  if (target.length < 2 || spoken.length < 2) return null;

  const probe = target.slice(0, Math.min(5, target.length));
  let best = -1;
  let bestScore = 0;
  for (let i = 0; i < spoken.length; i++) {
    let score = 0;
    for (let k = 0; k < probe.length && i + k < spoken.length; k++) if (spoken[i + k] === probe[k]) score++;
    if (score > bestScore) [best, bestScore] = [i, score];
  }
  if (best < 0 || bestScore < Math.min(3, probe.length)) return null;

  const last = Math.min(spoken.length - 1, best + target.length - 1);
  const startMs = Math.max(0, words[best].offsetMs - PAD_MS);
  const endMs = Math.min(words[last].offsetMs + words[last].durationMs + PAD_MS, startMs + MAX_MS);
  return { startMs, endMs };
}

export const clipFile = (sessionId: string, index: number) => path.join(userPath("clips", sessionId.replace(/[^a-z0-9-]/gi, "")), `${index}.mp3`);

/** Cuts and saves a clip for each moment that can be located. Returns the ranges saved, keyed by moment index. */
export async function saveClips(sessionId: string, pcm: Buffer, words: AssessedWord[], moments: Moment[]): Promise<Record<number, ClipRange>> {
  const saved: Record<number, ClipRange> = {};
  for (const m of moments) {
    const range = findClipRange(words, m.said);
    if (!range) continue;
    const start = Math.round((range.startMs / 1000) * REQUIRED_SAMPLE_RATE) * 2;
    const end = Math.min(pcm.length, Math.round((range.endMs / 1000) * REQUIRED_SAMPLE_RATE) * 2);
    if (end - start < REQUIRED_SAMPLE_RATE) continue; // under half a second: not useful
    const file = clipFile(sessionId, m.index);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await encodeMp3(pcm.subarray(start, end), file);
    saved[m.index] = range;
  }
  return saved;
}

export const wordClipFile = (sessionId: string, index: number) => path.join(dataPath("clips", sessionId.replace(/[^a-z0-9-]/gi, "")), `w${index}.mp3`);

/** Words per sound group to keep a clip of, and how much air around each word. */
const WORDS_PER_SOUND = 2;
const WORD_PAD_MS = 180;
const WORD_MAX_MS = 1600;

/**
 * Saves a short clip of single words where a sound came out differently (the clearest examples of each sound group),
 * so the accent check can play the user's own word next to the clear version.
 */
export async function saveWordClips(sessionId: string, pcm: Buffer, words: AssessedWord[]): Promise<NonNullable<import("./types").SessionReport["wordClips"]>> {
  const saved: NonNullable<import("./types").SessionReport["wordClips"]> = [];
  for (const t of soundTallies(words)) {
    if (!t.bad || !SKILLS_BY_ID.get(t.skill)?.phonemes?.length) continue;
    const seen = new Set<string>();
    for (const ex of t.examples) {
      if (seen.size >= WORDS_PER_SOUND) break;
      const word = ex.text.toLowerCase();
      if (ex.startMs === undefined || ex.endMs === undefined || seen.has(word) || word.length < 2) continue;
      seen.add(word);
      const startMs = Math.max(0, ex.startMs - WORD_PAD_MS);
      const endMs = Math.min(ex.endMs + WORD_PAD_MS, startMs + WORD_MAX_MS);
      const start = Math.round((startMs / 1000) * REQUIRED_SAMPLE_RATE) * 2;
      const end = Math.min(pcm.length, Math.round((endMs / 1000) * REQUIRED_SAMPLE_RATE) * 2);
      if (end - start < REQUIRED_SAMPLE_RATE * 0.4) continue; // too short to hear
      const file = wordClipFile(sessionId, saved.length);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      await encodeMp3(pcm.subarray(start, end), file);
      saved.push({ skill: t.skill, word, startMs, endMs });
    }
  }
  return saved;
}

function encodeMp3(pcm: Buffer, file: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(/*turbopackIgnore: true*/ process.env.FFMPEG_PATH || "ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-y",
      "-f", "s16le", "-ar", String(REQUIRED_SAMPLE_RATE), "-ac", "1", "-i", "pipe:0",
      "-af", "loudnorm=I=-18:TP=-2", "-c:a", "libmp3lame", "-b:a", "48k", file,
    ]);
    proc.on("error", reject);
    proc.on("close", (code) => (code === 0 ? resolve() : reject(new Error("Couldn't save the clip."))));
    proc.stdin.end(pcm);
  });
}
