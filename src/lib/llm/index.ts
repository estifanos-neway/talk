import "server-only";
import { createAnthropicModel } from "./anthropic";
import { createFakeModel } from "./fake";
import { createOpenAIModel } from "./openai";
import type { LanguageModel, OnUsage } from "./types";
import { recordUsage } from "../usage";

export type { LanguageModel } from "./types";

/** Picks the provider from LLM_PROVIDER ("anthropic" by default, or "openai"; "fake" for load tests, see fake.ts). */
export function getLanguageModel(): LanguageModel {
  const provider = (process.env.LLM_PROVIDER || "anthropic").toLowerCase();
  const onUsage: OnUsage = (u) => recordUsage("llm", { input: u.input, output: u.output, cached: u.cached, cacheWrites: u.cacheWrites }, u.purpose);
  switch (provider) {
    case "anthropic":
      return createAnthropicModel(onUsage);
    case "openai":
      return createOpenAIModel(onUsage);
    case "fake":
      return createFakeModel();
    default:
      throw new Error(`Unknown LLM_PROVIDER "${provider}". Use "anthropic" or "openai".`);
  }
}
