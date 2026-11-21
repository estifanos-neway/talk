/**
 * Removes long silences from a recording before it's sent to paid speech services, which charge by audio length.
 * In a meeting the user typically speaks 20-40% of the time, so this cuts most of the cost of their track.
 *
 * Gaps are shortened, not removed: each long gap keeps a second at each end, so pauses still sound like pauses
 * (a long hesitation stays longer than 1.5 s) and the speech service's fluency scoring isn't fooled. A map converts
 * times in the shortened audio back to the original recording, so word timings, clips and the conversation line up.
 *
 * Pure: 16 kHz, 16-bit mono PCM in and out.
 */

const SAMPLE_RATE = 16_000;
const FRAME_MS = 20;
const FRAME_SAMPLES = (SAMPLE_RATE * FRAME_MS) / 1000;
/** Speech is kept with this much padding either side, so word edges aren't clipped. */
const PAD_MS = 300;
/** Gaps longer than this are shortened to it (half kept at each end). */
const MAX_GAP_MS = 2000;
/** Not worth it below this saving: send the original. */
const MIN_SAVING = 0.1;

export interface KeptSpan {
  /** Where the span starts in the original recording, and in the shortened audio. */
  srcMs: number;
  dstMs: number;
  durMs: number;
}

export interface Shortened {
  pcm: Buffer;
  spans: KeptSpan[];
  originalMs: number;
  keptMs: number;
}

export function shortenSilences(pcm: Buffer): Shortened {
  const samples = Math.floor(pcm.length / 2);
  const frames = Math.floor(samples / FRAME_SAMPLES);
  const originalMs = Math.round((samples / SAMPLE_RATE) * 1000);
  const whole = (): Shortened => ({ pcm, spans: [{ srcMs: 0, dstMs: 0, durMs: originalMs }], originalMs, keptMs: originalMs });
  if (frames < 50) return whole();

  // Loudness per 20 ms frame, in dB below full scale.
  const db = new Float64Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let i = 0; i < FRAME_SAMPLES; i++) {
      const v = pcm.readInt16LE((f * FRAME_SAMPLES + i) * 2) / 32768;
      sum += v * v;
    }
    db[f] = 10 * Math.log10(sum / FRAME_SAMPLES + 1e-12);
  }
  // Speech = clearly louder than the background noise (estimated from the quietest fifth of the recording).
  const floor = [...db].sort((a, b) => a - b)[Math.floor(frames * 0.2)];
  const threshold = Math.min(-35, Math.max(-55, floor + 12));

  const pad = Math.round(PAD_MS / FRAME_MS);
  const keep = new Uint8Array(frames);
  for (let f = 0; f < frames; f++) {
    if (db[f] > threshold) for (let k = Math.max(0, f - pad); k <= Math.min(frames - 1, f + pad); k++) keep[k] = 1;
  }
  // Shorten each long gap to its first and last half of MAX_GAP_MS.
  const half = Math.round(MAX_GAP_MS / 2 / FRAME_MS);
  for (let f = 0; f < frames; ) {
    if (keep[f]) {
      f++;
      continue;
    }
    let end = f;
    while (end < frames && !keep[end]) end++;
    if (end - f <= half * 2) for (let k = f; k < end; k++) keep[k] = 1;
    else {
      for (let k = f; k < f + half; k++) keep[k] = 1;
      for (let k = end - half; k < end; k++) keep[k] = 1;
    }
    f = end;
  }

  const spans: KeptSpan[] = [];
  let dst = 0;
  for (let f = 0; f < frames; ) {
    if (!keep[f]) {
      f++;
      continue;
    }
    let end = f;
    while (end < frames && keep[end]) end++;
    spans.push({ srcMs: f * FRAME_MS, dstMs: dst, durMs: (end - f) * FRAME_MS });
    dst += (end - f) * FRAME_MS;
    f = end;
  }
  if (dst > originalMs * (1 - MIN_SAVING)) return whole();

  const out = Buffer.alloc(Math.round((dst / 1000) * SAMPLE_RATE) * 2);
  for (const s of spans) {
    const from = Math.round((s.srcMs / 1000) * SAMPLE_RATE) * 2;
    pcm.copy(out, Math.round((s.dstMs / 1000) * SAMPLE_RATE) * 2, from, from + Math.round((s.durMs / 1000) * SAMPLE_RATE) * 2);
  }
  return { pcm: out, spans, originalMs, keptMs: dst };
}

/** Converts a time in the shortened audio back to the original recording. */
export function toOriginalMs(spans: KeptSpan[], ms: number): number {
  let lo = 0;
  let hi = spans.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (spans[mid].dstMs <= ms) lo = mid;
    else hi = mid - 1;
  }
  const s = spans[lo];
  return Math.round(s.srcMs + Math.min(Math.max(0, ms - s.dstMs), s.durMs));
}
