import "server-only";
import type { LanguageModel } from "../llm";
import type { FluencyMetrics, PronunciationResult } from "../types";
import { CoachFeedbackSchema, type CoachFeedback } from "./coach-schema";

const SYSTEM_PROMPT = `You are an expert speaking coach helping a person improve how they speak, especially at work: meetings, presentations and explaining ideas.

You receive a transcript of something the person said, produced by speech recognition, together with measurements of their pronunciation and delivery.

How to coach:
- Be specific. Quote the person's actual words, and build examples and exercises from their own sentences wherever possible.
- Focus on the few changes that would make the biggest difference, not every small slip.
- Judge them as a speaker, not a writer. Spoken language naturally has false starts, repetition and informal grammar; only flag things that would sound wrong or unclear to a fluent listener.
- The transcript comes from speech recognition, so odd words may be recognition errors, not the speaker's. If a word looks wrong in context and its pronunciation score is low, treat it as a pronunciation issue rather than a vocabulary or grammar one.
- Treat accent as a matter of being easy to understand, never as something to erase. Only address sounds that affect how easily they are understood.
- For pronunciation lessons, the weak sounds are given as phoneme symbols; explain them in plain terms (for example "the 'th' sound in 'think'") with mouth-position tips.
- Write warmly and directly, addressing the speaker as "you". Keep explanations short and practical.`;

export async function getCoachFeedback(
  model: LanguageModel,
  input: { topic: string | null; pronunciation: PronunciationResult; fluency: FluencyMetrics },
): Promise<CoachFeedback> {
  const { topic, pronunciation, fluency } = input;

  const lowWords = pronunciation.words
    .filter((w) => w.errorType === "Mispronunciation" || w.accuracy < 60)
    .slice(0, 25)
    .map((w) => `${w.word} (${Math.round(w.accuracy)})`);

  const prompt = `${topic ? `The speaker was asked to talk about: "${topic}"\n\n` : ""}<transcript>
${pronunciation.transcript}
</transcript>

<measurements>
Pronunciation score: ${pronunciation.scores.pronunciation}/100 (accuracy ${pronunciation.scores.accuracy}, fluency ${pronunciation.scores.fluency}${pronunciation.scores.prosody !== null ? `, intonation and rhythm ${pronunciation.scores.prosody}` : ""})
Weakest sounds (phoneme: average accuracy, example words): ${
    pronunciation.weakPhonemes.length
      ? pronunciation.weakPhonemes.map((p) => `${p.phoneme}: ${p.averageAccuracy} (${p.exampleWords.join(", ") || "various"})`).join("; ")
      : "none stood out"
  }
Words with low pronunciation scores: ${lowWords.length ? lowWords.join(", ") : "none"}
Pace: ${fluency.wordsPerMinute} words per minute over ${fluency.speakingTimeSec}s of speaking (comfortable range is about 120-170)
Filler words: ${fluency.fillerCount} total, ${fluency.fillersPerMinute} per minute${fluency.fillers.length ? ` (${fluency.fillers.map((f) => `"${f.word}" x${f.count}`).join(", ")})` : ""}
Long pauses (over 1.5s): ${fluency.longPauseCount}
Lexical diversity (moving type-token ratio): ${fluency.lexicalDiversity}
</measurements>

Analyse this and return your coaching feedback.`;

  return model.generateObject({
    system: SYSTEM_PROMPT,
    prompt,
    schema: CoachFeedbackSchema,
    schemaName: "coach_feedback",
  });
}
