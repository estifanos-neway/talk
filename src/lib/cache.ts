import "server-only";
import crypto from "node:crypto";
import path from "node:path";
import { dataDir } from "./paths";
import { cacheKey, store } from "./storage";
import { fileStore, type Store } from "./storage/store";

/**
 * Development cache for expensive calls (speech services, AI model). Enabled with ANALYSIS_CACHE=1.
 * Results are keyed by a hash of their inputs, so re-running the same test recording costs nothing.
 * Kept in the audio store under cache/ (or <data dir>/cache/ on disk, where earlier runs left it; or ANALYSIS_CACHE_DIR).
 * Never enable this in production: it stores transcripts.
 */
const enabled = () => process.env.ANALYSIS_CACHE === "1";

function where(namespace: string, hash: string): { s: Store; key: string } {
  const key = cacheKey(namespace, hash);
  if (process.env.ANALYSIS_CACHE_DIR) return { s: fileStore(path.resolve(/*turbopackIgnore: true*/ process.env.ANALYSIS_CACHE_DIR)), key: key.slice("cache/".length) };
  const s = store();
  return s.kind === "s3" ? { s, key } : { s: fileStore(dataDir()), key };
}

export function hashKey(...parts: (string | Buffer)[]): string {
  const h = crypto.createHash("sha256");
  for (const p of parts) h.update(p).update("\u0000");
  return h.digest("hex").slice(0, 32);
}

export async function cached<T>(namespace: string, key: string, fn: () => Promise<T>): Promise<T> {
  if (!enabled()) return fn();
  const { s, key: k } = where(namespace, key);
  const hit = await s.get(k);
  if (hit) return JSON.parse(hit.body.toString("utf8")) as T;
  const value = await fn();
  await s.put(k, Buffer.from(JSON.stringify(value)), "application/json");
  return value;
}
