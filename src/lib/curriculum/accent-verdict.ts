import { describePhoneme, soundName } from "../phonemes";
import type { AssessedWord } from "../types";
import type { Skill } from "./skills";

/**
 * The verdict after saying one word on the accent page: what Talk heard, how easy it was to follow, what to change,
 * and whether it matters. Pure, from the speech service's scores for the word and its sounds, so it is tested
 * without audio. The meter is about being understood, not about sounding native.
 */
export interface AccentVerdict {
  /** 0-1: how easy the word was to follow ("Hard to follow" to "Clear"). */
  clarity: number;
  headline: string;
  heard: string;
  change: string;
  matters: string;
  /** The button Talk suggests: keep it as your accent, or coach it. */
  suggest: "accent" | "coach";
}

/** Word accuracy at or above this is easy to follow; below the lower bar someone might not catch it. */
const CLEAR = 80;
const FOLLOWABLE = 55;
const SOUND_OK = 70;

export function accentVerdict(skill: Skill, word: string, assessed: AssessedWord | null): AccentVerdict | null {
  if (!assessed || assessed.errorType === "Omission") return null;
  const targets = assessed.phonemes.filter((p) => skill.phonemes?.includes(p.phoneme));
  const weakest = [...targets].sort((a, b) => a.accuracy - b.accuracy)[0] ?? null;
  const phoneme = weakest?.phoneme ?? skill.phonemes?.[0] ?? "";
  const name = `“${soundName(phoneme)}”`;
  const sound = weakest?.accuracy ?? assessed.accuracy;
  const clarity = Math.max(0, Math.min(1, assessed.accuracy / 100));
  const tip = describePhoneme(phoneme).tip;

  if (assessed.accuracy >= CLEAR && sound >= SOUND_OK)
    return {
      clarity,
      headline: `Your ${name} came out clear.`,
      heard: `a clear ${name} in “${word}”.`,
      change: "nothing. If you want it even crisper: " + lower(tip),
      matters: "No. People will understand you.",
      suggest: "accent",
    };
  if (assessed.accuracy >= FOLLOWABLE)
    return {
      clarity,
      headline: `Your ${name} sounded a little different, but the word is still clear.`,
      heard: `the ${name} wasn't fully formed, the rest of “${word}” was.`,
      change: lower(tip),
      matters: "Not really. People will understand you. It's part of how you speak.",
      suggest: "accent",
    };
  return {
    clarity,
    headline: `That ${name} didn't come through. Someone might not catch “${word}”.`,
    heard: sound < SOUND_OK ? `the ${name} came out as a different sound.` : `“${word}” was hard to make out.`,
    change: lower(tip),
    matters: skill.impact >= 2 ? "Yes, a little. In fast talk, words with this sound may be misheard." : "A little, mostly in fast talk.",
    suggest: "coach",
  };
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
