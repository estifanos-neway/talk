import { z } from "zod";
import { GRAMMAR_SKILL_IDS } from "../curriculum/skills";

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
      relevance: z
        .number()
        .int()
        .min(0)
        .max(100)
        .describe("0-100 (not 0-10): did the speaker answer what was asked and explain what the listeners needed, at the right level for them? Judge against the conversation, or the topic if there is no conversation."),
    })
    .describe("Each score is an integer from 0 to 100."),
  grammarIssues: z
    .array(
      z.object({
        original: z.string().describe("The phrase as spoken, quoted exactly from the transcript."),
        corrected: z.string(),
        explanation: z.string().describe("One sentence on the rule, in plain language."),
        category: z.string().describe("Short label, e.g. 'verb tense', 'articles', 'subject-verb agreement'."),
        skill: z
          .enum(GRAMMAR_SKILL_IDS)
          .describe(
            "The one grammar skill this mistake belongs to: gram.tense (tense/time), gram.agreement (subject-verb), gram.articles (a/an/the), gram.prepositions, gram.plurals (plural/countable/quantity), gram.word_order, gram.questions (question forms, indirect questions), gram.verb_patterns (infinitive/gerund/modals/auxiliaries/passive), gram.word_forms (adjective vs adverb, noun vs verb form, comparatives), gram.missing_words (a needed word left out), gram.pronouns, gram.conditionals.",
          ),
      }),
    )
    .describe("Real grammar mistakes only, most important first, at most 8. Ignore normal spoken-language features like false starts."),
  vocabularySuggestions: z
    .array(
      z.object({
        original: z.string().describe("Word or phrase as spoken."),
        better: z.string().describe("A more precise, natural or varied alternative."),
        why: z.string(),
        issue: z
          .enum(["wrong", "unnatural", "upgrade"])
          .describe("wrong: the word doesn't mean what they meant; unnatural: a fluent speaker wouldn't say it that way (e.g. 'do a decision'); upgrade: it was fine, this is just more precise or varied."),
      }),
    )
    .describe("At most 6 suggestions that would most improve precision or variety."),
  overusedWords: z.array(z.string()).describe("Words the speaker leaned on too often, if any."),
  clarityFeedback: z.string().describe("How well the ideas were structured and how to make the message clearer."),
  conversationFeedback: z
    .object({
      overall: z.string().describe("Two or three sentences on how well the speaker answered questions and explained things to these listeners."),
      moments: z
        .array(
          z.object({
            context: z.string().describe("What the speaker was asked or what was being discussed, quoted or closely paraphrased."),
            whatYouSaid: z.string().describe("A short quote of the speaker's reply."),
            verdict: z.enum(["answered well", "partly answered", "missed the point"]),
            feedback: z.string().describe("One or two sentences: what worked or what was missing for the listener."),
            strongerAnswer: z.string().describe("How the speaker could have replied, in their own voice, one level better. Empty string if the answer was already strong."),
            mainPointFirst: z.boolean().describe("True if the reply opened with the answer or main point within its first sentence; false if it started with background, hedging or detail first."),
            concise: z.boolean().describe("True if the reply was about as short as it could be while still complete; false if it repeated itself, drifted or ran much longer than needed."),
          }),
        )
        .describe("The key question-and-answer or explanation moments, in order, at most 6. Include good moments too. Empty if there was no conversation and no topic."),
    })
    .describe("How well the speaker communicated in context: answering questions and explaining what was needed."),
  betterVersion: z
    .string()
    .describe("A rewrite of the speaker's main point as a fluent speaker at one level higher might say it. Keep their ideas and voice; about the same length as a short paragraph."),
  lessons: z
    .array(
      z.object({
        title: z.string(),
        skill: z.enum(["pronunciation", "fluency", "prosody", "grammar", "vocabulary", "clarity", "relevance"]),
        priority: z.enum(["high", "medium", "low"]),
        why: z.string().describe("Why this matters for this speaker, referring to what they actually said."),
        explanation: z.string().describe("Short teaching content: the rule or technique, explained simply."),
        examples: z.array(z.string()).describe("Two to four examples (never empty), ideally built from the speaker's own sentences."),
        drillSentences: z
          .array(z.string())
          .describe("Two to four complete, correct sentences for the speaker to read aloud as practice, using what this lesson teaches. Natural spoken English, 6-20 words each, no blanks or placeholders."),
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
