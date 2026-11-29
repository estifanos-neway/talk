import type { SessionReport } from "./types";
import { grammarSkillFor } from "./curriculum/evidence";

/**
 * A "moment" is one thing worth revisiting in a recording: an answer that missed the question, a grammar slip,
 * or a word that could be more precise. Each one becomes a short practice: listen, choose the change, say it again.
 */
export type MomentKind = "answer" | "grammar" | "words";

export interface Moment {
  index: number;
  kind: MomentKind;
  /** Short title, e.g. "Subject and verb agree". */
  title: string;
  /** Plain label for the kind, e.g. "Grammar". */
  kindLabel: string;
  /** The skill it teaches (see curriculum/skills.ts), so the path can group moments from many recordings. */
  skill: string;
  /** When it happened in the recording, if known. */
  atMs: number | null;
  /** What led up to it, e.g. the question someone asked. */
  context: string | null;
  /** What the user said. */
  said: string;
  /** The improved version to say instead. */
  better: string;
  /** One or two sentences on why. */
  why: string;
  /** The two choices for the "change" step: the part that was said and its better replacement. */
  choice: { wrong: string; right: string };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim();

/** Finds the sentence in the user's speech that contains `phrase`, with its time and what was said before it. */
function locate(report: SessionReport, phrase: string) {
  const target = norm(phrase);
  // Recordings analysed by the first version have no segments: fall back to the plain transcript.
  const turns =
    report.conversation ??
    (report.pronunciation.segments ?? [{ startMs: 0, endMs: 0, text: report.pronunciation.transcript }]).map((s) => ({ ...s, speaker: "me" as const }));
  for (let i = 0; i < turns.length; i++) {
    const t = turns[i];
    if (t.speaker !== "me" || !norm(t.text).includes(target)) continue;
    const sentence = t.text.split(/(?<=[.!?])\s+/).find((s) => norm(s).includes(target)) ?? t.text;
    const before = [...turns.slice(0, i)].reverse().find((x) => x.speaker === "others");
    return { sentence: sentence.trim(), atMs: t.startMs, context: before?.text ?? null };
  }
  return { sentence: phrase, atMs: null as number | null, context: null as string | null };
}

/** Replaces the first case-insensitive occurrence of `from` with `to`. */
function swap(sentence: string, from: string, to: string) {
  const i = sentence.toLowerCase().indexOf(from.toLowerCase());
  return i < 0 ? to : sentence.slice(0, i) + to + sentence.slice(i + from.length);
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const firstSentence = (s: string) => s.split(/(?<=[.!?])\s+/)[0] ?? s;

export function momentsFor(report: SessionReport, max = 8): Moment[] {
  const out: Omit<Moment, "index">[] = [];
  const { coach } = report;

  for (const m of coach.conversationFeedback?.moments ?? []) {
    if (m.verdict === "answered well" || !m.strongerAnswer) continue;
    const where = locate(report, m.whatYouSaid.split(/\s+/).slice(0, 6).join(" "));
    out.push({
      kind: "answer",
      title: m.verdict === "missed the point" ? "Answer the question first" : "Finish the answer",
      kindLabel: "Answer",
      skill: m.mainPointFirst === false ? "disc.main_point_first" : "int.answered",
      atMs: where.atMs,
      context: m.context,
      said: m.whatYouSaid,
      better: m.strongerAnswer,
      why: m.feedback,
      choice: { wrong: m.whatYouSaid, right: m.strongerAnswer },
    });
  }

  for (const g of coach.grammarIssues ?? []) {
    const where = locate(report, g.original);
    out.push({
      kind: "grammar",
      title: capitalise(g.category),
      kindLabel: "Grammar",
      skill: grammarSkillFor(g),
      atMs: where.atMs,
      context: where.context,
      said: where.sentence,
      better: swap(where.sentence, g.original, g.corrected),
      why: g.explanation,
      choice: { wrong: g.original, right: g.corrected },
    });
  }

  for (const v of coach.vocabularySuggestions ?? []) {
    const where = locate(report, v.original);
    const better = firstSentence(v.better.split(/\s*\/\s*/)[0]);
    out.push({
      kind: "words",
      title: "A more precise word",
      kindLabel: "Word choice",
      skill: "voc.word_choice",
      atMs: where.atMs,
      context: where.context,
      said: where.sentence,
      better: swap(where.sentence, v.original, better),
      why: v.why,
      choice: { wrong: v.original, right: better },
    });
  }

  // Answers matter most, then grammar, then words; within each, in the order they happened.
  return out.slice(0, max).map((m, index) => ({ ...m, index }));
}

export function formatAt(ms: number | null) {
  if (ms === null) return null;
  return `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;
}
