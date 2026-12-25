import type { SessionReport } from "./types";

/**
 * Rough cost of analysing a recording, for keeping an eye on spending. Prices in USD, checked against the providers'
 * own cost pages for December 1-25, 2026 (Azure within 1%); check them again when a price or model changes.
 */
export const PRICES = {
  /** Azure real-time speech-to-text ($1.00) with the pronunciation add-on ($0.30), per hour of audio sent. */
  azurePronunciationPerHour: 1.3,
  /** Azure real-time speech-to-text, per hour. */
  azureTranscribePerHour: 1.0,
  /** OpenAI transcription (call audio, and the filler-word pass on the user's track), per minute. */
  openaiTranscribePerMinute: 0.006,
  /** The coaching model, per million tokens. */
  llmInputPerMillion: 2,
  llmOutputPerMillion: 10,
  /** Input read from OpenAI's cache, and input written to it (30 minutes; most of a prompt the first time it's sent). */
  llmCachedInputPerMillion: 0.1,
  llmCacheWritePerMillion: 2.5,
  /** OpenAI text-to-speech (example sentences), per 1,000 characters (about a minute of speech per 900). */
  ttsPerThousandChars: 0.017,
};

export type PaidService = "azure-pronunciation" | "azure-transcribe" | "openai-transcribe" | "openai-tts" | "llm";

/** Cost of one call. Units: seconds of audio, characters (TTS), or tokens (llm; cached and cacheWrites are parts of input). */
export function costOf(service: PaidService, units: { seconds?: number; chars?: number; input?: number; output?: number; cached?: number; cacheWrites?: number }): number {
  switch (service) {
    case "azure-pronunciation":
      return ((units.seconds ?? 0) / 3600) * PRICES.azurePronunciationPerHour;
    case "azure-transcribe":
      return ((units.seconds ?? 0) / 3600) * PRICES.azureTranscribePerHour;
    case "openai-transcribe":
      return ((units.seconds ?? 0) / 60) * PRICES.openaiTranscribePerMinute;
    case "openai-tts":
      return ((units.chars ?? 0) / 1000) * PRICES.ttsPerThousandChars;
    case "llm": {
      const cached = units.cached ?? 0;
      const writes = units.cacheWrites ?? 0;
      const plain = (units.input ?? 0) - cached - writes;
      return (plain * PRICES.llmInputPerMillion + cached * PRICES.llmCachedInputPerMillion + writes * PRICES.llmCacheWritePerMillion + (units.output ?? 0) * PRICES.llmOutputPerMillion) / 1_000_000;
    }
  }
}

export interface CostEstimate {
  speech: number;
  ai: number;
  total: number;
  /** Minutes of audio in the recording, and minutes actually sent after removing silences. */
  minutes: number;
  sentMinutes: number;
}

export function estimateCost(report: SessionReport, durationSec: number | null): CostEstimate {
  const fullMs = (durationSec ?? report.fluency?.durationSec ?? 0) * 1000;
  // Recordings analysed before silences were removed sent everything, with the call audio to Azure.
  const u = report.usage ?? { micMs: fullMs, micSentMs: fullMs, othersMs: report.conversation ? fullMs : 0, othersSentMs: report.conversation ? fullMs : 0, othersService: report.conversation ? ("azure" as const) : null };
  const hours = (ms: number) => ms / 3_600_000;
  const minutes = (ms: number) => ms / 60_000;
  const speech =
    hours(u.micSentMs) * PRICES.azurePronunciationPerHour +
    minutes(u.micSentMs) * PRICES.openaiTranscribePerMinute + // filler-word pass
    (u.othersService === "openai" ? minutes(u.othersSentMs) * PRICES.openaiTranscribePerMinute : hours(u.othersSentMs) * PRICES.azureTranscribePerHour);
  // The coach reads the conversation (about 1.4 tokens a word plus ~2,500 of instructions) and writes ~3,500 tokens.
  const words = report.conversation ? report.conversation.reduce((n, t) => n + t.text.split(/\s+/).length, 0) : (report.fluency?.wordCount ?? 0);
  const ai = ((words * 1.4 + 2500) * PRICES.llmInputPerMillion + 3500 * PRICES.llmOutputPerMillion) / 1_000_000;
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return { speech: r(speech), ai: r(ai), total: r(speech + ai), minutes: r(minutes(Math.max(u.micMs, u.othersMs))), sentMinutes: r(minutes(u.micSentMs + u.othersSentMs)) };
}
