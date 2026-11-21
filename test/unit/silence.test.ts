import { describe, expect, it } from "vitest";
import { shortenSilences, toOriginalMs } from "../../src/lib/audio/silence";

const RATE = 16000;
/** Builds PCM from [ms, "tone" | "quiet"] parts. */
function audio(parts: [number, "tone" | "quiet"][]): Buffer {
  const total = parts.reduce((n, [ms]) => n + ms, 0);
  const buf = Buffer.alloc(Math.round((total / 1000) * RATE) * 2);
  let i = 0;
  let seed = 1;
  for (const [ms, kind] of parts) {
    const n = Math.round((ms / 1000) * RATE);
    for (let k = 0; k < n; k++, i++) {
      seed = (seed * 16807) % 2147483647;
      const noise = ((seed / 2147483647) * 2 - 1) * 30; // faint background hiss
      const v = kind === "tone" ? Math.sin((2 * Math.PI * 220 * i) / RATE) * 8000 + noise : noise;
      buf.writeInt16LE(Math.round(v), i * 2);
    }
  }
  return buf;
}

describe("shortening silences", () => {
  it("cuts the middle of long gaps and maps times back", () => {
    // speech 0-3s, silence 3-23s, speech 23-26s
    const s = shortenSilences(audio([[3000, "tone"], [20000, "quiet"], [3000, "tone"]]));
    expect(s.originalMs).toBe(26000);
    expect(s.keptMs).toBeLessThan(9000);
    // A word at 1s stays at 1s; the start of the second speech maps back to ~23s.
    expect(toOriginalMs(s.spans, 1000)).toBe(1000);
    const secondSpeechDst = s.keptMs - 3000;
    expect(Math.abs(toOriginalMs(s.spans, secondSpeechDst) - 23000)).toBeLessThanOrEqual(40);
  });

  it("keeps short pauses, and long pauses still read as long", () => {
    const s = shortenSilences(audio([[3000, "tone"], [800, "quiet"], [3000, "tone"], [30000, "quiet"], [2000, "tone"]]));
    // the 0.8 s pause survives whole
    expect(toOriginalMs(s.spans, 3500)).toBe(3500);
    // the long gap leaves about 2 s plus padding in the shortened audio
    expect(s.keptMs).toBeGreaterThan(3000 + 800 + 3000 + 2000 + 2000 - 100);
    expect(s.keptMs).toBeLessThan(3000 + 800 + 3000 + 2000 + 2000 + 1000);
  });

  it("leaves mostly-speech audio alone", () => {
    const pcm = audio([[10000, "tone"], [500, "quiet"], [10000, "tone"]]);
    const s = shortenSilences(pcm);
    expect(s.pcm).toBe(pcm);
    expect(toOriginalMs(s.spans, 12345)).toBe(12345);
  });
});
