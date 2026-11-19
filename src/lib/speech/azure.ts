import "server-only";
import * as sdk from "microsoft-cognitiveservices-speech-sdk";
import type { AssessedWord, PronunciationResult } from "../types";
import { REQUIRED_SAMPLE_RATE } from "./wav";

/**
 * Transcribes speech and scores pronunciation with Azure Speech's Pronunciation Assessment.
 * Runs "unscripted" (no reference text), so it works on free speech: practice sessions, meetings, dictation.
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
  PronunciationAssessment?: { AccuracyScore?: number; ErrorType?: string };
  Phonemes?: AzurePhoneme[];
}
interface AzureSegment {
  DisplayText?: string;
  NBest?: {
    Display?: string;
    PronunciationAssessment?: {
      AccuracyScore?: number;
      FluencyScore?: number;
      ProsodyScore?: number;
      PronScore?: number;
    };
    Words?: AzureWord[];
  }[];
}

const TICKS_PER_MS = 10_000;

export function isAzureConfigured() {
  return Boolean(process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION);
}

export async function assessPronunciation(pcm: Buffer): Promise<PronunciationResult> {
  const key = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION;
  if (!key || !region) {
    throw new Error("Azure Speech isn't configured. Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in .env.local.");
  }

  const speechConfig = sdk.SpeechConfig.fromSubscription(key, region);
  speechConfig.speechRecognitionLanguage = process.env.SPEECH_LANGUAGE || "en-US";
  speechConfig.outputFormat = sdk.OutputFormat.Detailed;
  speechConfig.requestWordLevelTimestamps();

  const format = sdk.AudioStreamFormat.getWaveFormatPCM(REQUIRED_SAMPLE_RATE, 16, 1);
  const stream = sdk.AudioInputStream.createPushStream(format);
  stream.write(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength) as ArrayBuffer);
  stream.close();

  const recognizer = new sdk.SpeechRecognizer(speechConfig, sdk.AudioConfig.fromStreamInput(stream));
  const assessment = new sdk.PronunciationAssessmentConfig(
    "", // no reference text: unscripted assessment
    sdk.PronunciationAssessmentGradingSystem.HundredMark,
    sdk.PronunciationAssessmentGranularity.Phoneme,
    false,
  );
  assessment.enableProsodyAssessment = true;
  assessment.applyTo(recognizer);

  const segments = await new Promise<AzureSegment[]>((resolve, reject) => {
    const collected: AzureSegment[] = [];
    let settled = false;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      recognizer.stopContinuousRecognitionAsync(
        () => {
          recognizer.close();
          if (err) reject(err);
          else resolve(collected);
        },
        () => {
          recognizer.close();
          if (err) reject(err);
          else resolve(collected);
        },
      );
    };

    recognizer.recognized = (_s, e) => {
      if (e.result.reason !== sdk.ResultReason.RecognizedSpeech) return;
      const json = e.result.properties.getProperty(sdk.PropertyId.SpeechServiceResponse_JsonResult);
      if (json) collected.push(JSON.parse(json) as AzureSegment);
    };
    recognizer.canceled = (_s, e) => {
      if (e.reason === sdk.CancellationReason.Error) {
        finish(new Error(`Azure Speech error: ${e.errorDetails}`));
      } else {
        finish(); // end of stream
      }
    };
    recognizer.sessionStopped = () => finish();
    recognizer.startContinuousRecognitionAsync(
      () => {},
      (err) => finish(new Error(`Azure Speech failed to start: ${err}`)),
    );
  });

  return summarise(segments);
}

function summarise(segments: AzureSegment[]): PronunciationResult {
  const words: AssessedWord[] = [];
  const transcriptParts: string[] = [];
  // Segment scores are weighted by word count so long segments count more.
  const totals = { pron: 0, acc: 0, flu: 0, pros: 0, prosWeight: 0, weight: 0 };

  for (const seg of segments) {
    const best = seg.NBest?.[0];
    if (!best) continue;
    transcriptParts.push(best.Display || seg.DisplayText || "");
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

    for (const word of segWords) {
      words.push({
        word: word.Word,
        offsetMs: Math.round(word.Offset / TICKS_PER_MS),
        durationMs: Math.round(word.Duration / TICKS_PER_MS),
        accuracy: word.PronunciationAssessment?.AccuracyScore ?? 0,
        errorType: word.PronunciationAssessment?.ErrorType ?? "None",
        phonemes: (word.Phonemes ?? [])
          .filter((p) => p.Phoneme)
          .map((p) => ({ phoneme: p.Phoneme!, accuracy: p.PronunciationAssessment?.AccuracyScore ?? 0 })),
      });
    }
  }

  const avg = (v: number) => (totals.weight ? Math.round(v / totals.weight) : 0);
  return {
    transcript: transcriptParts.join(" ").trim(),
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
function findWeakPhonemes(words: AssessedWord[]) {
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
