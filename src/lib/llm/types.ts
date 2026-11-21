import type { z } from "zod";

/**
 * The only thing the app needs from an AI model: given instructions and a schema, return a validated object.
 * Each provider implements this, so analysis code never imports a provider SDK directly.
 */
export interface StructuredRequest<T extends z.ZodType> {
  system: string;
  prompt: string;
  schema: T;
  /** Short identifier for the schema (some providers require one). */
  schemaName: string;
}

export interface LanguageModel {
  /** e.g. "anthropic/claude-opus-5-5"; stored with each report so providers can be compared later. */
  readonly id: string;
  generateObject<T extends z.ZodType>(request: StructuredRequest<T>): Promise<z.infer<T>>;
}

/** Tokens used by one call, reported so spending can be tracked. */
export interface TokenUsage {
  input: number;
  output: number;
  cached: number;
  purpose: string;
}
export type OnUsage = (usage: TokenUsage) => void;

export class ModelOutputError extends Error {}
