import type { ScoredWord } from "../align";
import { paceScore } from "./evidence";

/**
 * How a spoken attempt in the chapter player is judged, from the speech service's numbers. Pure, so the rules are
 * tested and the same everywhere. Feedback stays short: a couple of pills and one line.
 */

export interface AttemptResult {
  ok: boolean;
  /** Cues that were heard (they light up). */
  hits: string[];
  pills: { text: string; good: boolean }[];
  /** One short line under the step. */
  say: string;
  /** Read-aloud: the scored words, to mark the ones that need work. */
  words?: ScoredWord[];
  seconds: number;
  /**
   * What this attempt says about the skill, in the same units as evidence from recordings (rate: chances and
   * mistakes; score: 0-100). A kept attempt joins the learner model as weaker, practice-only evidence.
   */
  evidence: Evidence | null;
  /** The one number that matters, against its target, shown big: e.g. 5 long pauses / 2 or fewer. */
  measure?: Measure;
}

export interface Measure {
  value: number;
  target: number | string;
  /** Under the value, e.g. "long pauses". */
  label: string;
  /** Under the target, e.g. "or fewer". */
  targetLabel: string;
  /** Whether a lower number is better (pauses) or a higher one (cues heard). */
  lower: boolean;
}

export interface Evidence {
  opportunities: number | null;
  errors: number | null;
  score: number | null;
}

const rate = (opportunities: number, errors: number): Evidence | null => (opportunities > 0 ? { opportunities, errors: Math.min(errors, opportunities), score: null } : null);
const scored = (score: number): Evidence => ({ opportunities: null, errors: null, score: Math.max(0, Math.min(100, Math.round(score))) });

/** Read aloud: clear enough overall, nothing skipped, and the words being practised said clearly. */
export const READ_PASS = 70;
export const WORD_PASS = 60;

export function judgeRead(
  r: { scores: { pronunciation: number; completeness: number }; words: ScoredWord[] },
  focus: string[],
  seconds: number,
): AttemptResult {
  const focusWords = focus.map(clean).filter(Boolean);
  const said = r.words.filter((w) => w.errorType !== "Insertion");
  const weakFocus = focusWords.filter((f) => {
    const hits = said.filter((w) => clean(w.word) === f);
    return hits.length > 0 && hits.some((w) => w.accuracy < WORD_PASS || w.errorType === "Omission");
  });
  const weakCount = said.filter((w) => w.errorType === "Omission" || w.errorType === "Mispronunciation" || w.accuracy < WORD_PASS).length;
  const ok = r.scores.pronunciation >= READ_PASS && r.scores.completeness >= 80 && weakFocus.length === 0;
  const pills: AttemptResult["pills"] = [];
  if (ok) pills.push({ text: "✓ Clear", good: true });
  if (weakFocus.length) pills.push({ text: `Listen again: ${weakFocus.slice(0, 2).join(", ")}`, good: false });
  else if (weakCount) pills.push({ text: `${weakCount} word${weakCount === 1 ? "" : "s"} to work on`, good: false });
  return {
    ok,
    hits: focusWords.filter((f) => !weakFocus.includes(f) && said.some((w) => clean(w.word) === f)),
    pills,
    say: ok ? "Clear and complete." : r.scores.completeness < 80 ? "A few words went missing. Try again." : "Tap a marked word to hear it, then try again.",
    words: r.words,
    seconds,
    measure: { value: r.scores.pronunciation, target: READ_PASS, label: "clarity", targetLabel: "or more", lower: false },
    evidence: rate(focusWords.filter((f) => said.some((w) => clean(w.word) === f)).length, weakFocus.length),
  };
}

/** Free speech, judged by an AI against the chapter's cues (structure, grammar, word choice). */
export function judgeRubric(
  r: { cues: { label: string; heard: boolean }[]; ok: boolean; tip: string },
  cues: string[],
  seconds: number,
  kind: "rate" | "score" = "rate",
): AttemptResult {
  const hits = cues.filter((c) => r.cues.find((x) => x.label.toLowerCase() === c.toLowerCase())?.heard);
  const ok = r.ok && hits.length === cues.length;
  // How much of the technique was there: the share of cues heard, at most half when the answer missed the point.
  const fraction = Math.min(cues.length ? hits.length / cues.length : 1, r.ok ? 1 : 0.5);
  return {
    ok,
    hits,
    pills: [
      ...(cues.length ? hits.map((h) => ({ text: `✓ ${cap(h)}`, good: true })) : ok ? [{ text: "✓ Sounds right", good: true }] : []),
      { text: `${Math.round(seconds)} s`, good: true },
    ],
    say: ok ? "That's it." : r.tip || "Nearly. Try once more.",
    seconds,
    evidence: kind === "rate" ? rate(1, Math.round((1 - fraction) * 100) / 100) : scored(40 + 60 * fraction),
    measure: cues.length ? { value: hits.length, target: cues.length, label: "heard", targetLabel: "to hear", lower: false } : undefined,
  };
}

/** Free speech with the sounds being practised: each word counts when it's said clearly. */
export function judgeWords(words: ScoredWord[], targets: string[], seconds: number): AttemptResult {
  const said = (t: string) => words.filter((w) => clean(w.word) === clean(t));
  const used = targets.filter((t) => said(t).length);
  const clear = used.filter((t) => said(t).every((w) => w.accuracy >= WORD_PASS));
  const ok = clear.length > 0 && clear.length === used.length;
  return {
    ok,
    hits: clear,
    pills: [{ text: `${clear.length} of ${targets.length} words, clear`, good: ok }],
    say: !used.length ? "Try to use one of your words." : ok ? "Clear." : `“${used.find((t) => !clear.includes(t))}” needs another go.`,
    seconds,
    evidence: rate(used.length, used.length - clear.length),
    measure: { value: clear.length, target: targets.length, label: "words clear", targetLabel: "your words", lower: false },
  };
}

/** Fluency, from word timings: pace, long pauses and hesitation sounds, judged by the chapter's skill. */
export function judgeFluency(
  skillId: string,
  r: { words: { word: string; offsetMs: number; durationMs: number }[]; fluencyScore: number; hesitations: number | null },
  seconds: number,
): AttemptResult {
  const spoken = r.words.length;
  const span = spoken ? (r.words[spoken - 1].offsetMs + r.words[spoken - 1].durationMs - r.words[0].offsetMs) / 1000 : 0;
  const minutes = Math.max(span, 1) / 60;
  const wpm = Math.round(spoken / minutes);
  let pauses = 0;
  for (let i = 1; i < spoken; i++) if (r.words[i].offsetMs - (r.words[i - 1].offsetMs + r.words[i - 1].durationMs) > 1200) pauses++;
  const pills: AttemptResult["pills"] = [{ text: `${Math.round(seconds)} s`, good: true }];
  let ok: boolean;
  let say: string;
  let evidence: Evidence | null;
  let measure: Measure | undefined;
  switch (skillId) {
    case "flu.pace":
      ok = wpm >= 105 && wpm <= 165;
      evidence = scored(paceScore(wpm));
      measure = wpm > 165 ? { value: wpm, target: 165, label: "words a minute", targetLabel: "or fewer", lower: true } : { value: wpm, target: 105, label: "words a minute", targetLabel: "or more", lower: false };
      pills.push({ text: `${wpm} words a minute`, good: ok });
      say = ok ? "A pace people can follow." : wpm > 165 ? "Still quick. Breathe between points." : "A little slow. Let it flow.";
      break;
    case "flu.fillers":
      ok = r.hesitations !== null ? r.hesitations <= Math.max(3, Math.floor(3 * minutes)) : pauses <= Math.max(3, Math.floor(3 * minutes));
      pills.push({ text: r.hesitations === null ? `${pauses} long pause${pauses === 1 ? "" : "s"}` : `${r.hesitations} “um”${r.hesitations === 1 ? "" : "s"}`, good: ok });
      say = ok ? "Calm and clean." : "Pause silently instead of saying “um”.";
      evidence = r.hesitations === null ? null : rate(spoken, r.hesitations);
      {
        const allowed = Math.max(3, Math.floor(3 * minutes));
        measure = r.hesitations === null
          ? { value: pauses, target: allowed, label: "long pauses", targetLabel: "or fewer", lower: true }
          : { value: r.hesitations, target: allowed, label: "“um”s", targetLabel: "or fewer", lower: true };
      }
      break;
    case "flu.pausing":
      // About two long pauses a minute is fine; short answers get the same allowance, not a stricter one.
      ok = pauses <= Math.max(2, Math.floor(2 * minutes));
      pills.push({ text: `${pauses} long pause${pauses === 1 ? "" : "s"}`, good: ok });
      say = ok ? "You kept it moving." : "Keep talking through the gaps.";
      evidence = rate(spoken, pauses);
      measure = { value: pauses, target: Math.max(2, Math.floor(2 * minutes)), label: "long pauses", targetLabel: "or fewer", lower: true };
      break;
    default:
      ok = r.fluencyScore >= 70;
      pills.push({ text: ok ? "✓ Smooth" : "A bit choppy", good: ok });
      say = ok ? "Smooth runs." : "Try longer runs between pauses.";
      evidence = scored(r.fluencyScore);
      measure = { value: Math.round(r.fluencyScore), target: 70, label: "smoothness", targetLabel: "or more", lower: false };
  }
  if (spoken < 8) {
    ok = false;
    say = "Say a bit more this time.";
    evidence = null;
  }
  return { ok, hits: [], pills, say, seconds, evidence, measure };
}

const clean = (w: string) => w.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9']/g, "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
