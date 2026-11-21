import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { ModelOutputError, type LanguageModel, type OnUsage, type StructuredRequest } from "./types";

const DEFAULT_MODEL = "claude-opus-5-5";

export function createAnthropicModel(onUsage?: OnUsage): LanguageModel {
  const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
  // Reads ANTHROPIC_API_KEY from the environment.
  const client = new Anthropic();

  return {
    id: `anthropic/${model}`,
    async generateObject<T extends z.ZodType>({ system, prompt, schema, schemaName }: StructuredRequest<T>) {
      const response = await client.beta.messages.parse({
        model,
        max_tokens: 16000,
        system,
        messages: [{ role: "user", content: prompt }],
        output_config: {
          // Medium is a good balance for coaching feedback; raise to "high" if feedback feels shallow.
          effort: "medium",
          format: zodOutputFormat(schema),
        },
        // If the model declines a request, the API retries it on a suitable fallback model.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });

      onUsage?.({
        input: response.usage.input_tokens + (response.usage.cache_read_input_tokens ?? 0),
        output: response.usage.output_tokens,
        cached: response.usage.cache_read_input_tokens ?? 0,
        purpose: schemaName,
      });
      if (response.stop_reason === "refusal") {
        throw new ModelOutputError("The model declined to analyse this recording.");
      }
      if (response.stop_reason === "max_tokens") {
        throw new ModelOutputError("The model's response was cut off. Try a shorter recording.");
      }
      if (!response.parsed_output) {
        throw new ModelOutputError("The model returned output that didn't match the expected format.");
      }
      return response.parsed_output as z.infer<T>;
    },
  };
}
