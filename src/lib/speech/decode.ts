import "server-only";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { readWav, REQUIRED_SAMPLE_RATE, type WavData } from "./wav";

/**
 * Accepts any audio or video file. 16 kHz mono WAV passes straight through; anything else
 * (mp3, m4a, webm, mp4, mov...) is converted with ffmpeg. Video tracks are ignored.
 */
export async function decodeAudio(buf: Buffer): Promise<WavData> {
  try {
    return readWav(buf);
  } catch {
    // Not the exact WAV format we need: convert below.
  }
  const dir = await fs.mkdtemp(path.join(/*turbopackIgnore: true*/ os.tmpdir(), "talk-"));
  const input = path.join(dir, "input");
  try {
    await fs.writeFile(input, buf);
    const pcm = await ffmpegToPcm(input);
    if (pcm.length === 0) throw new Error("The file has no audio track.");
    return { pcm, durationSec: pcm.length / (REQUIRED_SAMPLE_RATE * 2) };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export const UNREADABLE = "Couldn't read this audio file. Try another one: most recordings, voice memos and videos work (MP3, M4A, WAV, MP4).";

function ffmpegToPcm(input: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const proc = spawn(/*turbopackIgnore: true*/ process.env.FFMPEG_PATH || "ffmpeg", [
      "-hide_banner", "-loglevel", "error",
      "-i", input,
      "-vn", "-ac", "1", "-ar", String(REQUIRED_SAMPLE_RATE), "-f", "s16le", "-acodec", "pcm_s16le",
      "pipe:1",
    ]);
    const chunks: Buffer[] = [];
    let stderr = "";
    proc.stdout.on("data", (d: Buffer) => chunks.push(d));
    proc.stderr.on("data", (d: Buffer) => (stderr += d.toString()));
    proc.on("error", (err) =>
      reject(new Error(err.message.includes("ENOENT") ? "ffmpeg is not installed on the server." : err.message)),
    );
    proc.on("close", (code) => {
      if (code === 0) resolve(Buffer.concat(chunks));
      else {
        // ffmpeg's own words are for the log; the learner sees what to do (found by the end-to-end upload journey,
        // which showed "[wav @ 0x...] no 'data' tag found" on the page).
        console.warn(`[decode] ffmpeg could not read an upload: ${stderr.split("\n")[0] ?? ""}`);
        reject(new Error(UNREADABLE));
      }
    });
  });
}
