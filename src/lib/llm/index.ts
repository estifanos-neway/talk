import "server-only";
import { createAnthropicModel } from "./anthropic";
import { createOpenAIModel } from "./openai";
import type { LanguageModel } from "./types";

export type { LanguageModel } from "./types";

/** Picks the provider from LLM_PROVIDER ("anthropic" by default, or "openai"). */
export function getLanguageModel(): LanguageModel {
  const provider = (process.env.LLM_PROVIDER || "anthropic").toLowerCase();
  switch (provider) {
    case "anthropic":
      return createAnthropicModel();
    case "openai":
      return createOpenAIModel();
    default:
      throw new Error(`Unknown LLM_PROVIDER "${provider}". Use "anthropic" or "openai".`);
  }
}
