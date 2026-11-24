import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { userPath } from "./user-context";

/**
 * Development cache for expensive calls (speech services, AI model). Enabled with ANALYSIS_CACHE=1.
 * Results are keyed by a hash of their inputs, so re-running the same test recording costs nothing.
 * Never enable this in production: it stores transcripts on disk.
 */
const enabled = () => process.env.ANALYSIS_CACHE === "1";
const dir = () => (process.env.ANALYSIS_CACHE_DIR ? path.resolve(/*turbopackIgnore: true*/ process.env.ANALYSIS_CACHE_DIR) : userPath("cache"));

export function hashKey(...parts: (string | Buffer)[]): string {
  const h = crypto.createHash("sha256");
  for (const p of parts) h.update(p).update("\u0000");
  return h.digest("hex").slice(0, 32);
}

export async function cached<T>(namespace: string, key: string, fn: () => Promise<T>): Promise<T> {
  if (!enabled()) return fn();
  const file = path.join(dir(), namespace, `${key}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  const value = await fn();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
  return value;
}
