import { z } from "zod";
import type { LanguageModel } from "./types";
import { actOnFault, faultFor } from "../standins/faults";

/**
 * A stand-in model for load tests and rehearsals on staging (`LLM_PROVIDER=fake`): it answers every request at once,
 * for free, with a plain object that fits the schema (short sentences, middle scores, one item per list). Nothing it
 * says is real feedback. Refused unless `TALK_FAKE_LLM=1` is set as well, so a typo can't switch it on in production.
 */
export function createFakeModel(): LanguageModel {
  if (process.env.TALK_FAKE_LLM !== "1") throw new Error('LLM_PROVIDER "fake" needs TALK_FAKE_LLM=1 (staging and load tests only).');
  return {
    id: "fake/stand-in",
    // Like the real check before paid speech scoring: only an account problem (no credit) stops it.
    async ready() {
      if (faultFor("llm") === "quota") await actOnFault("llm");
    },
    async generateObject({ schema, prompt }) {
      await actOnFault("llm"); // end-to-end outage journeys (src/lib/standins/faults.ts)
      // Words of what the learner said, when the prompt carries it, so quotes point at real words (and clips can be
      // cut from them); otherwise the prompt's last words.
      const said = prompt.match(/<(transcript|conversation)>([\s\S]*?)<\/\1>/)?.[2];
      const words = said ? (said.match(/[A-Za-z']+/g) ?? []) : (prompt.match(/[A-Za-z']{3,}/g) ?? []).slice(-60);
      const value = fakeFromJsonSchema(z.toJSONSchema(schema, { unrepresentable: "any" }) as Json, words);
      return schema.parse(value);
    },
  };
}

type Json = { [k: string]: unknown };

/** A value that fits a JSON schema: the first choice of an enum, the middle of a range, one item per list. */
export function fakeFromJsonSchema(s: Json, words: string[] = [], defs: Json = (s.$defs as Json) ?? {}, key = ""): unknown {
  if (typeof s.$ref === "string") return fakeFromJsonSchema((defs[s.$ref.split("/").pop()!] as Json) ?? {}, words, defs, key);
  if ("const" in s) return s.const;
  if (Array.isArray(s.enum)) return s.enum[0];
  for (const k of ["anyOf", "oneOf", "allOf"]) if (Array.isArray(s[k])) return fakeFromJsonSchema((s[k] as Json[]).find((x) => x.type !== "null") ?? (s[k] as Json[])[0], words, defs, key);
  const type = Array.isArray(s.type) ? (s.type as string[]).find((t) => t !== "null") : (s.type as string | undefined);
  switch (type) {
    case "object": {
      const out: Json = {};
      for (const [k, v] of Object.entries((s.properties as Record<string, Json>) ?? {})) out[k] = fakeFromJsonSchema(v, words, defs, k);
      return out;
    }
    case "array": {
      const n = Math.max(Number(s.minItems ?? 1), 0);
      const count = s.maxItems !== undefined ? Math.min(n || 1, Number(s.maxItems)) : n || 1;
      return Array.from({ length: count }, (_, i) => fakeFromJsonSchema((s.items as Json) ?? {}, words.slice(i * 6), defs, key));
    }
    case "integer":
    case "number": {
      const lo = Number(s.minimum ?? s.exclusiveMinimum ?? 0);
      const hi = Number(s.maximum ?? s.exclusiveMaximum ?? (lo + 100));
      const mid = (lo + hi) / 2;
      return type === "integer" ? Math.round(mid) : mid;
    }
    case "boolean":
      return true;
    case "string": {
      // A field that quotes the learner gets their own words, word for word; everything else is marked as stand-in.
      const quoting = /said|quote|original|excerpt|verbatim/i.test(key) && words.length >= 4;
      const phrase = words.length >= 3 ? words.slice(0, quoting ? 5 : 3).join(" ") : "practice makes progress";
      const text = quoting ? phrase : `Stand-in text: ${phrase}.`;
      const min = Number(s.minLength ?? 0);
      const max = s.maxLength !== undefined ? Number(s.maxLength) : Infinity;
      return text.padEnd(min, ".").slice(0, max);
    }
    default:
      return null;
  }
}
