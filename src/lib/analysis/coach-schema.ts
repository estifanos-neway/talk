import { z } from "zod";

/** What the AI coach returns for one recording. Shared by the server (validation) and the UI (types). */
export const CoachFeedbackSchema = z.object({
  summary: z.string().describe("Two or three sentences of encouraging, specific overall feedback, addressed to the speaker as 'you'."),
  strengths: z.array(z.string()).describe("Two to four concrete things the speaker did well, with examples from the transcript."),
  estimatedLevel: z
    .enum(["A1", "A2", "B1", "B2", "C1", "C2"])
    .describe("Estimated CEFR speaking level based on grammar, vocabulary and coherence."),
  // Some providers don't enforce min/max, so the 0-100 scale is also spelled out in each description.
  scores: z
    .object({
      grammar: z.number().int().min(0).max(100).describe("Grammar score on a 0-100 scale (not 0-10). 90+ = near-native, 70 = B2, 50 = B1."),
      vocabulary: z.number().int().min(0).max(100).describe("Vocabulary range and precision on a 0-100 scale (not 0-10)."),
      clarity: z.number().int().min(0).max(100).describe("Organisation and clarity of ideas on a 0-100 scale (not 0-10)."),
    })
    .describe("Each score is an integer from 0 to 100."),
  grammarIssues: z
    .array(
      z.object({
        original: z.string().describe("The phrase as spoken, quoted exactly from the transcript."),
        corrected: z.string(),
        explanation: z.string().describe("One sentence on the rule, in plain language."),
        category: z.string().describe("Short label, e.g. 'verb tense', 'articles', 'subject-verb agreement'."),
      }),
    )
    .describe("Real grammar mistakes only, most important first, at most 8. Ignore normal spoken-language features like false starts."),
  vocabularySuggestions: z
    .array(
      z.object({
        original: z.string().describe("Word or phrase as spoken."),
        better: z.string().describe("A more precise, natural or varied alternative."),
        why: z.string(),
      }),
    )
    .describe("At most 6 suggestions that would most improve precision or variety."),
  overusedWords: z.array(z.string()).describe("Words the speaker leaned on too often, if any."),
  clarityFeedback: z.string().describe("How well the ideas were structured and how to make the message clearer."),
  betterVersion: z
    .string()
    .describe("A rewrite of the speaker's main point as a fluent speaker at one level higher might say it. Keep their ideas and voice; about the same length as a short paragraph."),
  lessons: z
    .array(
      z.object({
        title: z.string(),
        skill: z.enum(["pronunciation", "fluency", "prosody", "grammar", "vocabulary", "clarity"]),
        priority: z.enum(["high", "medium", "low"]),
        why: z.string().describe("Why this matters for this speaker, referring to what they actually said."),
        explanation: z.string().describe("Short teaching content: the rule or technique, explained simply."),
        examples: z.array(z.string()).describe("Two to four examples (never empty), ideally built from the speaker's own sentences."),
        exercise: z.object({
          instructions: z.string(),
          items: z.array(z.string()).describe("Three to five practice items: sentences to say aloud, fill-ins, or prompts to answer."),
        }),
      }),
    )
    .describe("Three to five lessons targeting the speaker's biggest areas for improvement, highest impact first."),
});

export type CoachFeedback = z.infer<typeof CoachFeedbackSchema>;
export type Lesson = CoachFeedback["lessons"][number];
