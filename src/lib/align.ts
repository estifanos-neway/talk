/** Scored word from a read-aloud attempt (Azure scripted assessment). */
export interface ScoredWord {
  word: string;
  accuracy: number;
  errorType: string;
  offsetMs?: number;
  durationMs?: number;
  issues?: string[];
  phonemes?: { phoneme: string; accuracy: number }[];
}

export interface AlignedWord {
  token: string;
  accuracy: number;
  errorType: string;
  /** The scored word this token matched, if it was said. */
  scored: ScoredWord | null;
}

/** Whether a word needs attention: skipped, mispronounced, unclear, or a rhythm/tone problem. */
export function needsWork(w: AlignedWord) {
  return w.errorType === "Omission" || w.errorType === "Mispronunciation" || w.accuracy < 80 || Boolean(w.scored?.issues?.length);
}

const norm = (w: string) => w.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9']/g, "");

/**
 * Lines scored words up with the sentence the user was asked to read: skipped words show as skipped,
 * extra words are ignored.
 */
export function alignToSentence(text: string, words: ScoredWord[]): AlignedWord[] {
  const scored = words.filter((w) => w.errorType !== "Insertion");
  let cursor = 0;
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const target = norm(token);
      for (let j = cursor; j < scored.length; j++) {
        if (norm(scored[j].word) === target) {
          cursor = j + 1;
          return { token, accuracy: scored[j].accuracy, errorType: scored[j].errorType, scored: scored[j] };
        }
      }
      return { token, accuracy: 0, errorType: "Omission", scored: null };
    });
}
