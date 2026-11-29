/**
 * The six CEFR speaking levels, explained as workplace abilities rather than codes.
 * Wording is ours (the official descriptors are academic); see reports/Talk speaking coach UX research.md.
 */
export type LevelCode = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export interface Level {
  code: LevelCode;
  band: "Starting" | "Independent" | "Advanced";
  /** What you can do now, in one short line. */
  canDo: string;
  /** What still takes effort at this level. */
  stretch: string;
}

/** Top to bottom, as drawn on the scale. */
export const LEVELS: Level[] = [
  { code: "C2", band: "Advanced", canDo: "Precise and natural in any conversation.", stretch: "Only the rarest idioms trip you up." },
  { code: "C1", band: "Advanced", canDo: "Leads meetings with ease and nuance.", stretch: "Subtle tone can still take thought." },
  { code: "B2", band: "Independent", canDo: "Holds your own in discussions and presentations.", stretch: "Fast debate and humour take effort." },
  { code: "B1", band: "Independent", canDo: "Clear on familiar ground.", stretch: "New discussions take more effort." },
  { code: "A2", band: "Starting", canDo: "Handles simple, routine work exchanges.", stretch: "Explaining ideas is still hard." },
  { code: "A1", band: "Starting", canDo: "Introduces yourself and asks simple questions.", stretch: "Most conversations need help." },
];

export const levelFor = (code: string | null | undefined) => LEVELS.find((l) => l.code === code) ?? null;
