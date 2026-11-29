import { shortenSilences, toOriginalMs, type Shortened } from "../audio/silence";

/** 16 kHz, 16-bit mono: bytes per millisecond. */
const BYTES_PER_MS = 32;

/**
 * Cuts a recording so the learner's speech in it (silences not counted) fits the seconds they have left. Returns
 * where the cut falls on the original timeline, so a second track (the call audio) can be cut at the same place,
 * and the silence-shortened version of what is kept. Nothing is cut when the speech already fits.
 */
export function cutToSpeech(pcm: Buffer, leftSec: number): { cut: Shortened; endMs: number | null; speechSec: number } {
  const full = shortenSilences(pcm);
  if (!Number.isFinite(leftSec) || full.keptMs <= leftSec * 1000) return { cut: full, endMs: null, speechSec: full.keptMs / 1000 };
  const endMs = Math.max(1, Math.round(toOriginalMs(full.spans, Math.floor(leftSec * 1000))));
  const cut = shortenSilences(slicePcm(pcm, endMs));
  return { cut, endMs, speechSec: cut.keptMs / 1000 };
}

/** The first `ms` milliseconds of 16 kHz mono PCM (whole samples). */
export function slicePcm(pcm: Buffer, ms: number): Buffer {
  const bytes = Math.min(pcm.length, Math.floor((ms * BYTES_PER_MS) / 2) * 2);
  return pcm.subarray(0, bytes);
}
