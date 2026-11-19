#!/usr/bin/env node
/**
 * Generates test recordings with OpenAI text-to-speech, so the app can be tested without a human speaker.
 *
 * Each scenario is a script of lines spoken by "me" (the user) or "others" (people on the call).
 * Output per scenario, in test/fixtures/<name>/:
 *   mic.wav        - only the user's lines (what the desktop app's microphone track would contain)
 *   others.wav     - only the other people's lines (the call-audio track)
 *   mic-leak.wav   - mic track with the others' voices bleeding in quietly (user not wearing headphones)
 *   mixed.wav      - everyone on one track (like an uploaded meeting recording)
 *   script.json    - the lines with their start times, for checking results
 * All files are 16 kHz, 16-bit mono WAV. TTS audio is cached, so re-running costs nothing.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { loadEnv } from "./env.mjs";

loadEnv();
const ROOT = "test/fixtures";
const CACHE = path.join(ROOT, ".cache");
const RATE = 16000;
const GAP_SEC = 0.7;

const ME = { voice: "alloy", instructions: "Speak naturally, like a non-native English speaker in a work meeting, a little hesitant." };
const COLLEAGUE = { voice: "onyx", instructions: "Speak naturally, like a team lead running a friendly meeting." };
const COLLEAGUE_2 = { voice: "nova", instructions: "Speak naturally, like a product manager asking a direct question." };

/** Planted mistakes are noted so tests can check the coach finds them. */
export const SCENARIOS = {
  standup: {
    description: "Stand-up where the user gives an update, but dodges the question about blockers and gives a vague timeline.",
    plantedIssues: ["users was", "more shorter", "results is", "didn't answer what is blocking", "vague timeline"],
    lines: [
      ["others", COLLEAGUE, "Morning everyone. Let's start with you. Can you give us a quick update on the onboarding project, and tell us if anything is blocking you?"],
      ["me", ME, "Yes, so, basically the onboarding project is going good. Last week we was looking at the data and the users was dropping off after the first screen. So we decided to make the steps more shorter and we added a progress bar."],
      ["others", COLLEAGUE, "Great. And is anything blocking you right now?"],
      ["me", ME, "I think the results is quite good, we see much more users finishing now. The feedback is also very good, everybody likes it."],
      ["others", COLLEAGUE_2, "When do you think the video version will be ready for testing?"],
      ["me", ME, "Hmm, it depends on many things. Maybe soon, we will see. We need to discuss with the design team and then we can decide about it."],
      ["others", COLLEAGUE, "Okay, thanks. Let's move on."],
    ],
  },
  explain: {
    description: "The user is asked to explain a technical decision to a non-technical stakeholder and uses jargon.",
    plantedIssues: ["jargon for non-technical listener", "explanation not structured"],
    lines: [
      ["others", COLLEAGUE_2, "I'm not technical, so can you explain in simple words why we need to move to the new database? What's the benefit for customers?"],
      ["me", ME, "So the current database is a monolith, it has a lot of latency on the read replicas and the sharding is not possible. With the new one we get horizontal scaling and we can do event sourcing, so the throughput is much more better."],
      ["others", COLLEAGUE_2, "Sorry, I'm still not sure what that means for our customers."],
      ["me", ME, "Basically, the app will be more faster when many people are using it at the same time, and it will not crash during the big sales like last November."],
    ],
  },
};

function hash(...parts) {
  return crypto.createHash("sha256").update(parts.join("\u0000")).digest("hex").slice(0, 16);
}

/** Returns 16 kHz mono Int16 samples for one line, using the cache when possible. */
async function speak(speaker, text) {
  fs.mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, `${hash(speaker.voice, speaker.instructions, text)}.pcm`);
  if (!fs.existsSync(file)) {
    if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not set (needed to generate new fixture audio).");
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "gpt-4o-mini-tts", voice: speaker.voice, input: text, instructions: speaker.instructions, response_format: "pcm" }),
    });
    if (!res.ok) throw new Error(`Text-to-speech failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return resample24kTo16k(fs.readFileSync(file));
}

function resample24kTo16k(src) {
  const inN = src.length / 2;
  const outN = Math.floor((inN * 2) / 3);
  const out = new Int16Array(outN);
  for (let i = 0; i < outN; i++) {
    const x = i * 1.5;
    const j = Math.floor(x);
    const f = x - j;
    const a = src.readInt16LE(j * 2);
    const b = j + 1 < inN ? src.readInt16LE((j + 1) * 2) : a;
    out[i] = Math.round(a + (b - a) * f);
  }
  return out;
}

function writeWav(file, samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) buf.writeInt16LE(samples[i], 44 + i * 2);
  fs.writeFileSync(file, buf);
}

async function build(name, scenario) {
  const clips = [];
  let cursor = 0.5 * RATE;
  for (const [role, speaker, text] of scenario.lines) {
    const audio = await speak(speaker, text);
    clips.push({ role, voice: speaker.voice, text, start: cursor, audio });
    cursor += audio.length + GAP_SEC * RATE;
  }
  const total = cursor;
  const mic = new Int16Array(total);
  const others = new Int16Array(total);
  for (const c of clips) (c.role === "me" ? mic : others).set(c.audio, c.start);

  const clamp = (v) => Math.max(-32768, Math.min(32767, Math.round(v)));
  const leak = mic.map((v, i) => clamp(v + others[i] * 0.12));
  const mixed = mic.map((v, i) => clamp(v + others[i]));

  const dir = path.join(ROOT, name);
  fs.mkdirSync(dir, { recursive: true });
  writeWav(path.join(dir, "mic.wav"), mic);
  writeWav(path.join(dir, "others.wav"), others);
  writeWav(path.join(dir, "mic-leak.wav"), leak);
  writeWav(path.join(dir, "mixed.wav"), mixed);
  fs.writeFileSync(
    path.join(dir, "script.json"),
    JSON.stringify(
      {
        description: scenario.description,
        plantedIssues: scenario.plantedIssues,
        durationSec: total / RATE,
        lines: clips.map((c) => ({ role: c.role, voice: c.voice, startSec: +(c.start / RATE).toFixed(2), text: c.text })),
      },
      null,
      2,
    ),
  );
  // A video version of the mixed recording, to test video uploads.
  const { execFileSync } = await import("node:child_process");
  try {
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=0x3b3bf0:s=320x240:r=5", "-i", path.join(dir, "mixed.wav"),
      "-shortest", "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", path.join(dir, "mixed.mp4")]);
  } catch {
    console.warn("ffmpeg not found: skipped the video fixture");
  }
  console.log(`${name}: ${(total / RATE).toFixed(1)}s, ${clips.length} lines`);
}

/** A single sentence read aloud, for testing read-aloud practice scoring. */
async function buildDrill() {
  const text = "Users were dropping off after the first screen, so we made the steps shorter.";
  const dir = path.join(ROOT, "drill");
  fs.mkdirSync(dir, { recursive: true });
  const pad = new Int16Array(0.4 * RATE);
  const audio = await speak(ME, text);
  const out = new Int16Array(pad.length * 2 + audio.length);
  out.set(audio, pad.length);
  writeWav(path.join(dir, "sentence.wav"), out);
  fs.writeFileSync(path.join(dir, "sentence.txt"), text);
  console.log("drill: 1 sentence");
}

const only = process.argv.slice(2);
if (!only.length || only.includes("drill")) await buildDrill();
for (const [name, scenario] of Object.entries(SCENARIOS)) {
  if (only.length && !only.includes(name)) continue;
  await build(name, scenario);
}
