import "server-only";
import * as sdk from "microsoft-cognitiveservices-speech-sdk";
import { cached, hashKey } from "../cache";
import { pcmSeconds, recordUsage } from "../usage";
import type { AssessedWord, PronunciationResult, TranscriptSegment } from "../types";
import { REQUIRED_SAMPLE_RATE } from "./wav";
import { standInsOn } from "../standins/guard";
import { actOnFault } from "../standins/faults";
import { standInAssessPronunciation, standInAssessScripted, standInTranscribe } from "./standin";

/**
 * Azure Speech:
 * - assessPronunciation: transcript + pronunciation scores for free speech (the user's own track).
 * - transcribe: plain transcript with timings (other people on a call, used only for context).
 * - assessScripted: scores a known sentence read aloud (practice drills).
 */

// Shapes of the parts of Azure's detailed JSON result we use.
interface AzurePhoneme {
  Phoneme?: string;
  PronunciationAssessment?: { AccuracyScore?: number };
}
interface AzureWord {
  Word: string;
  Offset: number; // 100-nanosecond ticks
  Duration: number;
  PronunciationAssessment?: {
    AccuracyScore?: number;
    ErrorType?: string;
    Feedback?: { Prosody?: { Break?: { ErrorTypes?: string[] }; Intonation?: { ErrorTypes?: string[] } } };
  };
  Phonemes?: AzurePhoneme[];
}
interface AzureSegment {
  Offset?: number;
  Duration?: number;
  DisplayText?: string;
  NBest?: {
    Display?: string;
    PronunciationAssessment?: {
      AccuracyScore?: number;
      FluencyScore?: number;
      ProsodyScore?: number;
      CompletenessScore?: number;
      PronScore?: number;
    };
    Words?: AzureWord[];
  }[];
}

const TICKS_PER_MS = 10_000;

export function isAzureConfigured() {
  if (standInsOn()) return true;
  return Boolean(process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION);
}

function speechConfig() {
  const key = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION;
  if (!key || !region) {
    throw new Error("Azure Speech isn't configured. Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in .env.local.");
  }
  const config = sdk.SpeechConfig.fromSubscription(key, region);
  config.speechRecognitionLanguage = process.env.SPEECH_LANGUAGE || "en-US";
  config.outputFormat = sdk.OutputFormat.Detailed;
  config.requestWordLevelTimestamps();
  return config;
}

function audioFrom(pcm: Buffer) {
  const format = sdk.AudioStreamFormat.getWaveFormatPCM(REQUIRED_SAMPLE_RATE, 16, 1);
  const stream = sdk.AudioInputStream.createPushStream(format);
  stream.write(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength) as ArrayBuffer);
  stream.close();
  return sdk.AudioConfig.fromStreamInput(stream);
}

/** Runs continuous recognition over the whole buffer and collects every recognised segment. */
function recognizeAll(pcm: Buffer, configure?: (r: sdk.SpeechRecognizer) => void): Promise<AzureSegment[]> {
  const recognizer = new sdk.SpeechRecognizer(speechConfig(), audioFrom(pcm));
  configure?.(recognizer);

  return new Promise<AzureSegment[]>((resolve, reject) => {
    const collected: AzureSegment[] = [];
    let settled = false;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      const done = () => {
        recognizer.close();
        if (err) reject(err);
        else resolve(collected);
      };
      recognizer.stopContinuousRecognitionAsync(done, done);
    };

    recognizer.recognized = (_s, e) => {
      if (e.result.reason !== sdk.ResultReason.RecognizedSpeech) return;
      const json = e.result.properties.getProperty(sdk.PropertyId.SpeechServiceResponse_JsonResult);
      if (json) collected.push(JSON.parse(json) as AzureSegment);
    };
    recognizer.canceled = (_s, e) => {
      if (e.reason === sdk.CancellationReason.Error) finish(new Error(`Azure Speech error: ${e.errorDetails}`));
      else finish(); // end of stream
    };
    recognizer.sessionStopped = () => finish();
    recognizer.startContinuousRecognitionAsync(
      () => {},
      (err) => finish(new Error(`Azure Speech failed to start: ${err}`)),
    );
  });
}

function pronunciationConfig(referenceText: string) {
  const config = new sdk.PronunciationAssessmentConfig(
    referenceText,
    sdk.PronunciationAssessmentGradingSystem.HundredMark,
    sdk.PronunciationAssessmentGranularity.Phoneme,
    referenceText.length > 0, // miscue detection (omitted/inserted words) only makes sense with a script
  );
  config.enableProsodyAssessment = true;
  return config;
}

export function assessPronunciation(pcm: Buffer): Promise<PronunciationResult> {
  if (standInsOn()) return actOnFault("speech").then(() => standInAssessPronunciation(pcm));
  return cached("azure-pronunciation", hashKey(pcm, process.env.SPEECH_LANGUAGE || "en-US"), async () => {
    recordUsage("azure-pronunciation", { seconds: pcmSeconds(pcm) }, "your voice");
    const segments = await recognizeAll(pcm, (r) => pronunciationConfig("").applyTo(r));
    return summarise(segments);
  });
}

/** Transcript with timings, no scoring. Used for the other people on a call. */
export function transcribe(pcm: Buffer): Promise<TranscriptSegment[]> {
  if (standInsOn()) return actOnFault("speech").then(() => standInTranscribe(pcm));
  return cached("azure-transcribe", hashKey(pcm, process.env.SPEECH_LANGUAGE || "en-US"), async () => {
    recordUsage("azure-transcribe", { seconds: pcmSeconds(pcm) }, "call audio");
    const segments = await recognizeAll(pcm);
    return segments.map(toSegment).filter((s): s is TranscriptSegment => s !== null);
  });
}

export interface ScriptedResult {
  recognizedText: string;
  scores: { pronunciation: number; accuracy: number; fluency: number; completeness: number; prosody: number | null };
  words: AssessedWord[];
}

/** Scores a known sentence read aloud. Words the speaker skipped come back with errorType "Omission". */
export function assessScripted(pcm: Buffer, referenceText: string): Promise<ScriptedResult> {
  if (standInsOn()) return actOnFault("speech").then(() => standInAssessScripted(pcm, referenceText));
  return cached("azure-scripted", hashKey(pcm, referenceText), async () => {
    recordUsage("azure-pronunciation", { seconds: pcmSeconds(pcm) }, "read aloud");
    const segments = await recognizeAll(pcm, (r) => pronunciationConfig(referenceText).applyTo(r));
    const words: AssessedWord[] = [];
    const texts: string[] = [];
    const totals = { pron: 0, acc: 0, flu: 0, comp: 0, pros: 0, prosN: 0, n: 0 };
    for (const seg of segments) {
      const best = seg.NBest?.[0];
      if (!best) continue;
      texts.push(best.Display || "");
      const pa = best.PronunciationAssessment ?? {};
      totals.pron += pa.PronScore ?? 0;
      totals.acc += pa.AccuracyScore ?? 0;
      totals.flu += pa.FluencyScore ?? 0;
      totals.comp += pa.CompletenessScore ?? 0;
      if (typeof pa.ProsodyScore === "number") {
        totals.pros += pa.ProsodyScore;
        totals.prosN++;
      }
      totals.n++;
      words.push(...(best.Words ?? []).map(toWord));
    }
    const avg = (v: number) => (totals.n ? Math.round(v / totals.n) : 0);
    return {
      recognizedText: texts.join(" ").trim(),
      words,
      scores: {
        pronunciation: avg(totals.pron),
        accuracy: avg(totals.acc),
        fluency: avg(totals.flu),
        completeness: avg(totals.comp),
        prosody: totals.prosN ? Math.round(totals.pros / totals.prosN) : null,
      },
    };
  });
}

function toWord(word: AzureWord): AssessedWord {
  return {
    word: word.Word,
    offsetMs: Math.round(word.Offset / TICKS_PER_MS),
    durationMs: Math.round(word.Duration / TICKS_PER_MS),
    accuracy: word.PronunciationAssessment?.AccuracyScore ?? 0,
    errorType: word.PronunciationAssessment?.ErrorType ?? "None",
    // Rhythm and tone problems on this word, e.g. "UnexpectedBreak", "MissingBreak", "Monotone".
    issues: [
      ...(word.PronunciationAssessment?.Feedback?.Prosody?.Break?.ErrorTypes ?? []),
      ...(word.PronunciationAssessment?.Feedback?.Prosody?.Intonation?.ErrorTypes ?? []),
    ].filter((t) => t && t !== "None"),
    phonemes: (word.Phonemes ?? [])
      .filter((p) => p.Phoneme)
      .map((p) => ({ phoneme: p.Phoneme!, accuracy: p.PronunciationAssessment?.AccuracyScore ?? 0 })),
  };
}

function toSegment(seg: AzureSegment): TranscriptSegment | null {
  const best = seg.NBest?.[0];
  const text = best?.Display || seg.DisplayText || "";
  if (!text) return null;
  const words = best?.Words ?? [];
  const startMs = words.length ? Math.round(words[0].Offset / TICKS_PER_MS) : Math.round((seg.Offset ?? 0) / TICKS_PER_MS);
  const last = words[words.length - 1];
  const endMs = last ? Math.round((last.Offset + last.Duration) / TICKS_PER_MS) : startMs + Math.round((seg.Duration ?? 0) / TICKS_PER_MS);
  return { startMs, endMs, text };
}

function summarise(segments: AzureSegment[]): PronunciationResult {
  const words: AssessedWord[] = [];
  const transcriptSegments: TranscriptSegment[] = [];
  // Segment scores are weighted by word count so long segments count more.
  const totals = { pron: 0, acc: 0, flu: 0, pros: 0, prosWeight: 0, weight: 0 };

  for (const seg of segments) {
    const best = seg.NBest?.[0];
    if (!best) continue;
    const segment = toSegment(seg);
    if (segment) transcriptSegments.push(segment);
    const segWords = best.Words ?? [];
    const w = Math.max(segWords.length, 1);
    const pa = best.PronunciationAssessment ?? {};
    totals.pron += (pa.PronScore ?? 0) * w;
    totals.acc += (pa.AccuracyScore ?? 0) * w;
    totals.flu += (pa.FluencyScore ?? 0) * w;
    if (typeof pa.ProsodyScore === "number") {
      totals.pros += pa.ProsodyScore * w;
      totals.prosWeight += w;
    }
    totals.weight += w;
    words.push(...segWords.map(toWord));
  }

  const avg = (v: number) => (totals.weight ? Math.round(v / totals.weight) : 0);
  return {
    transcript: transcriptSegments.map((s) => s.text).join(" ").trim(),
    segments: transcriptSegments,
    words,
    scores: {
      pronunciation: avg(totals.pron),
      accuracy: avg(totals.acc),
      fluency: avg(totals.flu),
      prosody: totals.prosWeight ? Math.round(totals.pros / totals.prosWeight) : null,
    },
    weakPhonemes: findWeakPhonemes(words),
  };
}

/** Groups phoneme scores across the recording and returns the sounds that were consistently weak. */
export function findWeakPhonemes(words: AssessedWord[]) {
  const byPhoneme = new Map<string, { total: number; count: number; examples: Set<string> }>();
  for (const w of words) {
    for (const p of w.phonemes) {
      const entry = byPhoneme.get(p.phoneme) ?? { total: 0, count: 0, examples: new Set<string>() };
      entry.total += p.accuracy;
      entry.count += 1;
      if (p.accuracy < 60 && entry.examples.size < 5) entry.examples.add(w.word.toLowerCase());
      byPhoneme.set(p.phoneme, entry);
    }
  }
  return [...byPhoneme.entries()]
    .map(([phoneme, e]) => ({
      phoneme,
      averageAccuracy: Math.round(e.total / e.count),
      count: e.count,
      exampleWords: [...e.examples],
    }))
    // Ignore sounds heard only once or twice; one slip isn't a pattern.
    .filter((p) => p.count >= 3 && p.averageAccuracy < 80)
    .sort((a, b) => a.averageAccuracy - b.averageAccuracy)
    .slice(0, 6);
}

/** Recomputes the summary after some words were removed (e.g. other people's voices leaking into the mic). */
export function resummarise(result: PronunciationResult, keep: (w: AssessedWord) => boolean, keepSegment: (s: TranscriptSegment) => boolean): PronunciationResult {
  const words = result.words.filter(keep);
  const segments = result.segments.filter(keepSegment);
  if (words.length === result.words.length) return result;
  // Scale scores by word-level accuracy of what's left; Azure's segment scores can't be split per word.
  const meanAcc = (ws: AssessedWord[]) => (ws.length ? ws.reduce((s, w) => s + w.accuracy, 0) / ws.length : 0);
  const ratio = meanAcc(result.words) ? meanAcc(words) / meanAcc(result.words) : 1;
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  return {
    ...result,
    words,
    segments,
    transcript: segments.map((s) => s.text).join(" ").trim(),
    scores: {
      ...result.scores,
      accuracy: clamp(result.scores.accuracy * ratio),
      pronunciation: clamp(result.scores.pronunciation * ratio),
    },
    weakPhonemes: findWeakPhonemes(words),
  };
}
