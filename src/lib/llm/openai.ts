import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";
import { ModelOutputError, type LanguageModel, type OnUsage, type StructuredRequest } from "./types";

export function createOpenAIModel(onUsage?: OnUsage): LanguageModel {
  const model = process.env.OPENAI_MODEL;
  if (!model) {
    throw new Error("OPENAI_MODEL is not set. Add the OpenAI model you want to use to .env.local.");
  }
  // Reads OPENAI_API_KEY from the environment.
  const client = new OpenAI();

  return {
    id: `openai/${model}`,
    async generateObject<T extends z.ZodType>({ system, prompt, schema, schemaName }: StructuredRequest<T>) {
      const response = await client.responses.parse({
        model,
        instructions: system,
        input: prompt,
        text: { format: zodTextFormat(schema, schemaName) },
      });
      if (response.usage) {
        onUsage?.({
          input: response.usage.input_tokens,
          output: response.usage.output_tokens, // includes reasoning tokens
          cached: response.usage.input_tokens_details?.cached_tokens ?? 0,
          cacheWrites: response.usage.input_tokens_details?.cache_write_tokens ?? 0,
          purpose: schemaName,
        });
      }
      if (!response.output_parsed) {
        throw new ModelOutputError("The model returned output that didn't match the expected format.");
      }
      return response.output_parsed as z.infer<T>;
    },
    async ready() {
      // About 20 tokens. An answer cut short is fine: only a refusal (no credit, bad key) throws.
      const response = await client.responses.create({ model, input: "Reply with OK.", max_output_tokens: 16 });
      if (response.usage) {
        onUsage?.({ input: response.usage.input_tokens, output: response.usage.output_tokens, cached: 0, purpose: "ready_check" });
      }
    },
  };
}
