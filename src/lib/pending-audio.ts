import "server-only";
import fs from "node:fs";
import path from "node:path";
import { userPath } from "./user-context";

/**
 * Temporary audio storage for uploaded recordings that wait for the user to pick their voice.
 * This is the only place audio touches the disk; files are deleted after analysis, or after 24 hours.
 */
const dir = () => userPath("pending-audio");
const file = (id: string) => path.join(dir(), `${id.replace(/[^a-z0-9-]/gi, "")}.pcm`);
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function savePendingAudio(id: string, pcm: Buffer) {
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(file(id), pcm);
  removeExpired();
}

export function loadPendingAudio(id: string): Buffer | null {
  return fs.existsSync(file(id)) ? fs.readFileSync(file(id)) : null;
}

export function deletePendingAudio(id: string) {
  fs.rmSync(file(id), { force: true });
}

function removeExpired() {
  for (const name of fs.readdirSync(dir())) {
    const p = path.join(dir(), name);
    if (Date.now() - fs.statSync(p).mtimeMs > MAX_AGE_MS) fs.rmSync(p, { force: true });
  }
}

export function hasPendingAudio(id: string): boolean {
  return fs.existsSync(file(id));
}
