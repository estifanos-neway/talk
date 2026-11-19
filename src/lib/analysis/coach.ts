import "server-only";
import { z } from "zod";
import { cached, hashKey } from "../cache";
import type { LanguageModel } from "../llm";
import type { ConversationTurn, FluencyMetrics, PronunciationResult, SessionSource } from "../types";
import { CoachFeedbackSchema, type CoachFeedback } from "./coach-schema";
import { formatConversation } from "./conversation";

const SYSTEM_PROMPT = `You are an expert speaking coach helping a person improve how they speak, especially at work: meetings, presentations and explaining ideas.

You receive what the person said (from speech recognition), measurements of their pronunciation and delivery, and, when available, the whole conversation including what other people said.

How to coach:
- Be specific. Quote the person's actual words, and build examples, exercises and drill sentences from their own sentences wherever possible.
- Focus on the few changes that would make the biggest difference, not every small slip.
- Judge them as a speaker, not a writer. Spoken language naturally has false starts, repetition and informal grammar; only flag things that would sound wrong or unclear to a fluent listener.
- The transcript comes from speech recognition, so odd words may be recognition errors, not the speaker's. If a word looks wrong in context and its pronunciation score is low, treat it as a pronunciation issue rather than a vocabulary or grammar one.
- Treat accent as a matter of being easy to understand, never as something to erase. Only address sounds that affect how easily they are understood.
- For pronunciation lessons, the weak sounds are given as phoneme symbols; explain them in plain terms (for example "the 'th' sound in 'think'") with mouth-position tips.
- Context matters as much as language. When there is a conversation, check whether the person actually answered each question they were asked, gave the information the listeners needed, and pitched the explanation at the right level for those listeners (for example, no jargon for non-technical people). Dodged questions and vague answers are important feedback even when the grammar is perfect.
- Only coach the person being coached. Never critique what the other people said.
- Write warmly and directly, addressing the speaker as "you". Keep explanations short and practical.`;

export interface CoachInput {
  source: SessionSource;
  topic: string | null;
  pronunciation: PronunciationResult;
  fluency: FluencyMetrics;
  conversation: ConversationTurn[] | null;
}

export async function getCoachFeedback(model: LanguageModel, input: CoachInput): Promise<CoachFeedback> {
  const prompt = buildPrompt(input);
  return cached("coach", hashKey(model.id, SYSTEM_PROMPT, prompt, JSON.stringify(z.toJSONSchema(CoachFeedbackSchema))), () =>
    model.generateObject({ system: SYSTEM_PROMPT, prompt, schema: CoachFeedbackSchema, schemaName: "coach_feedback" }),
  );
}

const SOURCE_DESCRIPTION: Record<SessionSource, string> = {
  practice: "a practice session in a speaking-coach app",
  meeting: "a real work meeting",
  dictation: "voice dictation (the person was dictating text, so judge clarity and wording, not conversation)",
};

function buildPrompt({ source, topic, pronunciation, fluency, conversation }: CoachInput): string {
  const lowWords = pronunciation.words
    .filter((w) => w.errorType === "Mispronunciation" || w.accuracy < 60)
    .slice(0, 25)
    .map((w) => `${w.word} (${Math.round(w.accuracy)})`);

  const speech = conversation?.some((t) => t.speaker === "others")
    ? `<conversation>
${formatConversation(conversation)}
</conversation>`
    : `<transcript>
${pronunciation.transcript}
</transcript>`;

  return `This recording is from ${SOURCE_DESCRIPTION[source]}.${topic ? `\nTopic or prompt: "${topic}"` : ""}

${speech}

<measurements of the person being coached>
Pronunciation score: ${pronunciation.scores.pronunciation}/100 (accuracy ${pronunciation.scores.accuracy}, fluency ${pronunciation.scores.fluency}${pronunciation.scores.prosody !== null ? `, intonation and rhythm ${pronunciation.scores.prosody}` : ""})
Weakest sounds (phoneme: average accuracy, example words): ${
    pronunciation.weakPhonemes.length
      ? pronunciation.weakPhonemes.map((p) => `${p.phoneme}: ${p.averageAccuracy} (${p.exampleWords.join(", ") || "various"})`).join("; ")
      : "none stood out"
  }
Words with low pronunciation scores: ${lowWords.length ? lowWords.join(", ") : "none"}
Pace: ${fluency.wordsPerMinute} words per minute over ${fluency.speakingTimeSec}s of speaking (comfortable range is about 120-170)
Filler words: ${fluency.fillerCount} total, ${fluency.fillersPerMinute} per minute${fluency.fillers.length ? ` (${fluency.fillers.map((f) => `"${f.word}" x${f.count}`).join(", ")})` : ""}
Long hesitation pauses (over 1.5s, not counting time spent listening): ${fluency.longPauseCount}
Lexical diversity (moving type-token ratio): ${fluency.lexicalDiversity}
</measurements of the person being coached>

Analyse this and return your coaching feedback.`;
}
