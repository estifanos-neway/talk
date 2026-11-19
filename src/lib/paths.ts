import "server-only";
import os from "node:os";
import path from "node:path";

/**
 * Where Talk keeps its runtime data: the database, temporary audio, the dev cache and the voice model.
 * Defaults to ~/.talk, outside the source tree, so data survives reinstalls and never ends up in git or a deploy.
 * Override with TALK_DATA_DIR.
 */
export function dataDir(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.TALK_DATA_DIR || path.join(os.homedir(), ".talk"));
}

export const dataPath = (...parts: string[]) => path.join(/*turbopackIgnore: true*/ dataDir(), ...parts);

/** Where data lived before it moved to dataDir(); used once to migrate. */
export const legacyDataPath = (...parts: string[]) => path.join(/*turbopackIgnore: true*/ process.cwd(), "data", ...parts);
