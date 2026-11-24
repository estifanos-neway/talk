import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { connection } from "next/server";
import { dataDir, dataPath } from "../paths";
import { adminSnapshot, type AdminSnapshot } from "./queries";

export * from "./queries";

/**
 * Who may see /admin.
 * - Today (one password, one user) everyone who is signed in is the owner, so this is true.
 * - With accounts: set TALK_ADMIN_EMAILS to a comma-separated list, and pass the signed-in user's email; only those
 *   users get in. Leaving it unset keeps the single-user behaviour, so set it before inviting anyone else.
 */
export function isAdmin(email?: string | null): boolean {
  const list = (process.env.TALK_ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!list.length) return true;
  return !!email && list.includes(email.trim().toLowerCase());
}

/** Same file db.ts uses. Opened separately and read-only, so the dashboard can never change anything. */
function databaseFile() {
  return process.env.DATABASE_PATH ? path.resolve(/*turbopackIgnore: true*/ process.env.DATABASE_PATH) : dataPath("talk.db");
}

function dirSize(dir: string, depth = 0): number {
  if (depth > 6) return 0;
  let total = 0;
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    try {
      if (e.isDirectory()) total += dirSize(p, depth + 1);
      else if (e.isFile()) total += fs.statSync(p).size;
    } catch {
      // A file removed while we looked; skip it.
    }
  }
  return total;
}

export interface AdminPage extends AdminSnapshot {
  storage: { databaseBytes: number; dataDirBytes: number; dataDir: string };
}

export async function loadAdmin(userId?: string): Promise<AdminPage | null> {
  await connection();
  const file = databaseFile();
  if (!fs.existsSync(file)) return null;
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const snap = adminSnapshot(db, new Date(), userId);
    const size = (f: string) => (fs.existsSync(f) ? fs.statSync(f).size : 0);
    return {
      ...snap,
      storage: { databaseBytes: size(file) + size(`${file}-wal`), dataDirBytes: dirSize(dataDir()), dataDir: dataDir() },
    };
  } finally {
    db.close();
  }
}
