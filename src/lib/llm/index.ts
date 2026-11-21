import "server-only";
import { createAnthropicModel } from "./anthropic";
import { createOpenAIModel } from "./openai";
import type { LanguageModel, OnUsage } from "./types";
import { recordUsage } from "../usage";

export type { LanguageModel } from "./types";

/** Picks the provider from LLM_PROVIDER ("anthropic" by default, or "openai"). */
export function getLanguageModel(): LanguageModel {
  const provider = (process.env.LLM_PROVIDER || "anthropic").toLowerCase();
  const onUsage: OnUsage = (u) => recordUsage("llm", { input: u.input, output: u.output, cached: u.cached }, u.purpose);
  switch (provider) {
    case "anthropic":
      return createAnthropicModel(onUsage);
    case "openai":
      return createOpenAIModel(onUsage);
    default:
      throw new Error(`Unknown LLM_PROVIDER "${provider}". Use "anthropic" or "openai".`);
  }
}
