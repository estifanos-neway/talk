import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";
import { ModelOutputError, type LanguageModel, type StructuredRequest } from "./types";

export function createOpenAIModel(): LanguageModel {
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
      if (!response.output_parsed) {
        throw new ModelOutputError("The model returned output that didn't match the expected format.");
      }
      return response.output_parsed as z.infer<T>;
    },
  };
}
