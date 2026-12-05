import type { AssessedWord, PronunciationResult, TranscriptSegment } from "../types";
import { assertStandInsAllowed } from "../standins/guard";
import { REQUIRED_SAMPLE_RATE } from "./wav";

/**
 * Stand-in speech scoring for end-to-end tests (TALK_STANDINS=1, see src/lib/standins/guard.ts). No network, no cost.
 * It hears where there is sound in the audio (loudness over short frames) and answers like Azure would for that much
 * speech: silence gives no words, a short clip few words, a long one many. Words come from a fixed passage, or from the
 * sentence that was read aloud; scores are steady middle values with a few weak words and sounds, so every screen that
 * shows feedback has something to show. Nothing it says is real feedback.
 */

const PASSAGE = (
  "so basically the project is going well last week we were looking at the data and the users were dropping off after " +
  "the first screen so we decided to make the steps shorter and we added a progress bar I think the results are quite " +
  "good and we see many more people finishing now the feedback is also very good and everybody likes it"
).split(" ");

const FRAME_MS = 20;
const LOUD = 250; // RMS of 16-bit samples; the fake microphone's test voice is far above it, silence far below
const MIN_SPEECH_MS = 240;
const MERGE_GAP_MS = 450;
const WORDS_PER_SEC = 2.4;
const WEAK_SOUNDS = ["TH", "R", "IH", "V"];

/** Stretches of sound, in milliseconds. */
export function soundSpans(pcm: Buffer): { startMs: number; endMs: number }[] {
  const frame = (REQUIRED_SAMPLE_RATE * FRAME_MS) / 1000;
  const samples = Math.floor(pcm.length / 2);
  const spans: { startMs: number; endMs: number }[] = [];
  let open: number | null = null;
  for (let i = 0, f = 0; i < samples; i += frame, f++) {
    let sum = 0;
    const end = Math.min(samples, i + frame);
    for (let j = i; j < end; j++) {
      const v = pcm.readInt16LE(j * 2);
      sum += v * v;
    }
    const loud = Math.sqrt(sum / Math.max(1, end - i)) >= LOUD;
    const t = f * FRAME_MS;
    if (loud && open === null) open = t;
    if (!loud && open !== null) {
      spans.push({ startMs: open, endMs: t });
      open = null;
    }
  }
  if (open !== null) spans.push({ startMs: open, endMs: Math.round((samples / REQUIRED_SAMPLE_RATE) * 1000) });
  const merged: { startMs: number; endMs: number }[] = [];
  for (const s of spans) {
    const last = merged[merged.length - 1];
    if (last && s.startMs - last.endMs < MERGE_GAP_MS) last.endMs = s.endMs;
    else merged.push({ ...s });
  }
  return merged.filter((s) => s.endMs - s.startMs >= MIN_SPEECH_MS);
}

function word(text: string, offsetMs: number, durationMs: number, n: number, errorType = "None"): AssessedWord {
  const weak = n % 7 === 3;
  const accuracy = errorType === "Omission" ? 0 : weak ? 52 : 80 + (n % 5) * 3;
  const sound = WEAK_SOUNDS[n % WEAK_SOUNDS.length];
  return {
    word: text,
    offsetMs,
    durationMs,
    accuracy,
    errorType: errorType !== "None" ? errorType : weak ? "Mispronunciation" : "None",
    issues: n % 11 === 5 ? ["UnexpectedBreak"] : [],
    phonemes: [
      { phoneme: sound, accuracy: weak ? 45 : 82 },
      { phoneme: "AH", accuracy: 85 },
    ],
  };
}

/** Lays words evenly over the sound spans. */
function wordsOver(spans: { startMs: number; endMs: number }[], pick: (i: number) => string): { words: AssessedWord[]; segments: TranscriptSegment[] } {
  const words: AssessedWord[] = [];
  const segments: TranscriptSegment[] = [];
  let n = 0;
  for (const s of spans) {
    const count = Math.max(1, Math.round(((s.endMs - s.startMs) / 1000) * WORDS_PER_SEC));
    const each = (s.endMs - s.startMs) / count;
    const segWords: string[] = [];
    for (let i = 0; i < count; i++, n++) {
      const text = pick(n);
      segWords.push(text);
      words.push(word(text, Math.round(s.startMs + i * each), Math.round(each * 0.85), n));
    }
    const sentence = segWords.join(" ");
    segments.push({ startMs: s.startMs, endMs: s.endMs, text: sentence.charAt(0).toUpperCase() + sentence.slice(1) + "." });
  }
  return { words, segments };
}

function scoresFor(words: AssessedWord[]) {
  if (!words.length) return { pronunciation: 0, accuracy: 0, fluency: 0, prosody: null as number | null };
  const acc = Math.round(words.reduce((a, w) => a + w.accuracy, 0) / words.length);
  return { pronunciation: acc - 2, accuracy: acc, fluency: 74, prosody: 71 as number | null };
}

function weakPhonemes(words: AssessedWord[]): PronunciationResult["weakPhonemes"] {
  const weak = words.filter((w) => w.errorType === "Mispronunciation");
  if (weak.length < 3) return [];
  const sound = weak[0].phonemes[0].phoneme;
  return [{ phoneme: sound, averageAccuracy: 58, count: weak.length, exampleWords: [...new Set(weak.map((w) => w.word.toLowerCase()))].slice(0, 5) }];
}

export function standInAssessPronunciation(pcm: Buffer): PronunciationResult {
  assertStandInsAllowed();
  const { words, segments } = wordsOver(soundSpans(pcm), (i) => PASSAGE[i % PASSAGE.length]);
  return { transcript: segments.map((s) => s.text).join(" "), segments, words, scores: scoresFor(words), weakPhonemes: weakPhonemes(words) };
}

export function standInTranscribe(pcm: Buffer): TranscriptSegment[] {
  assertStandInsAllowed();
  return wordsOver(soundSpans(pcm), (i) => PASSAGE[(i + 17) % PASSAGE.length]).segments;
}

export function standInAssessScripted(pcm: Buffer, referenceText: string) {
  assertStandInsAllowed();
  const spans = soundSpans(pcm);
  const reference = referenceText.split(/\s+/).filter(Boolean);
  const spokenMs = spans.reduce((a, s) => a + s.endMs - s.startMs, 0);
  // About as many words as there was sound for; the rest of the sentence counts as skipped.
  const heard = spans.length ? Math.min(reference.length, Math.max(1, Math.round((spokenMs / 1000) * WORDS_PER_SEC * 1.5))) : 0;
  const words: AssessedWord[] = [];
  const startMs = spans[0]?.startMs ?? 0;
  const each = heard ? spokenMs / heard : 0;
  reference.forEach((w, i) => {
    const clean = w.replace(/[^\p{L}\p{N}']/gu, "");
    if (!clean) return;
    words.push(i < heard ? word(clean, Math.round(startMs + i * each), Math.round(each * 0.85), i) : word(clean, 0, 0, i, "Omission"));
  });
  const said = words.filter((w) => w.errorType !== "Omission");
  const s = scoresFor(said);
  return {
    recognizedText: said.map((w) => w.word).join(" "),
    words,
    scores: {
      pronunciation: s.pronunciation,
      accuracy: s.accuracy,
      fluency: s.fluency,
      completeness: words.length ? Math.round((said.length / words.length) * 100) : 0,
      prosody: s.prosody,
    },
  };
}

/**
 * Stand-in for spoken examples (/api/speech): a WAV of soft hums, one per word, about as long as saying the text
 * (at most 6 seconds), so players that wait for the audio to end move on. No network, no cost.
 */
export function standInSpeak(text: string): Buffer {
  assertStandInsAllowed();
  const words = Math.max(1, text.split(/\s+/).filter(Boolean).length);
  const wordSec = 0.32;
  const seconds = Math.min(6, 0.3 + words * wordSec);
  const n = Math.round(seconds * REQUIRED_SAMPLE_RATE);
  const pcm = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const t = i / REQUIRED_SAMPLE_RATE;
    const inWord = (t - 0.15) % wordSec;
    const on = t > 0.15 && inWord < wordSec * 0.75;
    const v = on ? Math.sin(2 * Math.PI * 180 * t) * 3000 * Math.sin((Math.PI * inWord) / (wordSec * 0.75)) : 0;
    pcm.writeInt16LE(Math.round(v), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(REQUIRED_SAMPLE_RATE, 24);
  h.writeUInt32LE(REQUIRED_SAMPLE_RATE * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
