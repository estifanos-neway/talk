/** Minimal WAV reader: checks the format Azure needs (16 kHz, 16-bit, mono PCM) and returns the raw samples. */
export const REQUIRED_SAMPLE_RATE = 16000;

export interface WavData {
  pcm: Buffer;
  durationSec: number;
}

export function readWav(buf: Buffer): WavData {
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Audio must be a WAV file.");
  }
  let offset = 12;
  let fmt: { format: number; channels: number; sampleRate: number; bitsPerSample: number } | null = null;
  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === "fmt ") {
      fmt = {
        format: buf.readUInt16LE(body),
        channels: buf.readUInt16LE(body + 2),
        sampleRate: buf.readUInt32LE(body + 4),
        bitsPerSample: buf.readUInt16LE(body + 14),
      };
    } else if (id === "data") {
      if (!fmt) throw new Error("Invalid WAV file: missing format chunk.");
      if (fmt.format !== 1 || fmt.channels !== 1 || fmt.sampleRate !== REQUIRED_SAMPLE_RATE || fmt.bitsPerSample !== 16) {
        throw new Error("Audio must be 16 kHz, 16-bit, mono PCM.");
      }
      const pcm = buf.subarray(body, Math.min(body + size, buf.length));
      return { pcm, durationSec: pcm.length / (REQUIRED_SAMPLE_RATE * 2) };
    }
    offset = body + size + (size % 2);
  }
  throw new Error("Invalid WAV file: no audio data.");
}
