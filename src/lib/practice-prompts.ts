/** The prompts free practice offers, shuffled through one by one. */
export const PROMPTS = [
  "Explain a project you're working on to someone outside your team.",
  "Describe a problem you solved recently and how you approached it.",
  "Pitch an idea that would improve how your team works.",
  "Give a quick status update on your week, as you would in a stand-up.",
  "Explain a concept from your field to a smart 12-year-old.",
  "Argue for or against working remotely, and give your reasons.",
  "Describe a decision you disagreed with and how you handled it.",
  "Walk through how you would plan a product launch.",
];

/** A prompt other than the one just spoken about, picked at random: "Talk about something else". */
export function freshPromptIndex(after: string | null | undefined, random = Math.random): number {
  const choices = PROMPTS.map((_, i) => i).filter((i) => PROMPTS[i] !== after);
  return choices[Math.floor(random() * choices.length)] ?? 0;
}
