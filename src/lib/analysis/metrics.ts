import type { AssessedWord, FluencyMetrics } from "../types";

// Single-word fillers. Multi-word ones ("you know", "I mean", "sort of") are counted as phrases below.
const FILLER_WORDS = new Set(["um", "umm", "uh", "uhh", "er", "erm", "ah", "hmm", "mm", "like", "basically", "literally"]);
/** "like" after these words is a verb or comparison ("I like", "looks like"), not a filler. */
const LIKE_AS_VERB_AFTER = new Set(["i", "you", "we", "they", "would", "don't", "didn't", "do", "does", "look", "looks", "looked", "feel", "feels", "felt", "seem", "seems", "sounds", "something", "things", "just", "really", "it's", "is", "was"]);
const FILLER_PHRASES = ["you know", "i mean", "sort of", "kind of"];
/** A gap between words longer than this counts as a long pause. */
const LONG_PAUSE_MS = 1500;
/** Gaps longer than this are someone else talking or a break, not a hesitation. */
const NOT_A_PAUSE_MS = 6000;

const normalise = (w: string) => w.toLowerCase().replace(/[^a-z']/g, "");

/**
 * @param hesitations counts of "um"/"uh" etc. from a separate transcriber, because the main transcript drops them.
 */
export function computeFluency(
  words: AssessedWord[],
  durationSec: number,
  hesitations?: Record<string, number> | null,
  /** When other people are talking in a gap, it's listening, not a pause. */
  othersSpeaking: { startMs: number; endMs: number }[] = [],
): FluencyMetrics {
  const tokens = words.map((w) => normalise(w.word)).filter(Boolean);

  const fillerCounts = new Map<string, number>();
  const bump = (k: string) => fillerCounts.set(k, (fillerCounts.get(k) ?? 0) + 1);
  for (let i = 0; i < tokens.length; i++) {
    const pair = `${tokens[i]} ${tokens[i + 1] ?? ""}`;
    const phrase = FILLER_PHRASES.find((p) => p === pair);
    if (phrase) {
      bump(phrase);
      i++;
    } else if (FILLER_WORDS.has(tokens[i])) {
      if (tokens[i] === "like" && LIKE_AS_VERB_AFTER.has(tokens[i - 1] ?? "")) continue;
      bump(tokens[i]);
    }
  }
  for (const [word, count] of Object.entries(hesitations ?? {})) {
    // Only add what the main transcript missed, so nothing is counted twice.
    const missing = count - (fillerCounts.get(word) ?? 0);
    if (missing > 0) fillerCounts.set(word, (fillerCounts.get(word) ?? 0) + missing);
  }
  const fillerCount = [...fillerCounts.values()].reduce((a, b) => a + b, 0);

  let longPauseCount = 0;
  let pausedMs = 0;
  for (let i = 1; i < words.length; i++) {
    const gapStart = words[i - 1].offsetMs + words[i - 1].durationMs;
    const gap = words[i].offsetMs - gapStart;
    const listening = gap > NOT_A_PAUSE_MS || othersSpeaking.some((o) => o.startMs < words[i].offsetMs && o.endMs > gapStart);
    if (listening) {
      pausedMs += gap; // not speaking time, but not a hesitation either
    } else if (gap > LONG_PAUSE_MS) {
      longPauseCount++;
      pausedMs += gap;
    }
  }

  // Speaking time = first word to last word, minus long pauses. Silence before/after the speech doesn't count.
  const first = words[0];
  const last = words[words.length - 1];
  const spanMs = first && last ? last.offsetMs + last.durationMs - first.offsetMs : 0;
  const speakingTimeSec = Math.max((spanMs - pausedMs) / 1000, 0);
  const minutes = speakingTimeSec / 60;

  return {
    durationSec: Math.round(durationSec),
    speakingTimeSec: Math.round(speakingTimeSec),
    wordCount: tokens.length,
    wordsPerMinute: minutes > 0 ? Math.round(tokens.length / minutes) : 0,
    fillerCount,
    fillersPerMinute: minutes > 0 ? Math.round((fillerCount / minutes) * 10) / 10 : 0,
    fillers: [...fillerCounts.entries()].map(([word, count]) => ({ word, count })).sort((a, b) => b.count - a.count),
    longPauseCount,
    lexicalDiversity: movingTypeTokenRatio(tokens),
  };
}

/** Average unique-word ratio over 50-word windows (MATTR); stable regardless of recording length. */
function movingTypeTokenRatio(tokens: string[], window = 50): number {
  if (tokens.length === 0) return 0;
  if (tokens.length <= window) return round2(new Set(tokens).size / tokens.length);
  let sum = 0;
  let n = 0;
  for (let i = 0; i + window <= tokens.length; i++) {
    sum += new Set(tokens.slice(i, i + window)).size / window;
    n++;
  }
  return round2(sum / n);
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Turns delivery metrics into a 0-100 fluency score. Azure's fluency score covers pauses within sentences;
 * this blends it with pace and filler use, which matter more for meetings and presentations.
 */
export function fluencySkillScore(azureFluency: number, m: FluencyMetrics): number {
  // Comfortable conversational pace is roughly 120-170 words per minute.
  const wpm = m.wordsPerMinute;
  const pace = wpm >= 120 && wpm <= 170 ? 100 : wpm < 120 ? Math.max(0, 100 - (120 - wpm) * 1.5) : Math.max(0, 100 - (wpm - 170) * 1.5);
  // About one filler a minute is normal; each extra one costs points.
  const fillers = Math.max(0, 100 - Math.max(0, m.fillersPerMinute - 1) * 12);
  return Math.round(azureFluency * 0.5 + pace * 0.25 + fillers * 0.25);
}
