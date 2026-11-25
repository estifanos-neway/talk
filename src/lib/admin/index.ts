import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { connection } from "next/server";
import { dataDir } from "../paths";
import { readAccountData, readAccounts, readDesktopKeys, type AccountData, type InviteRow } from "./data";
import { DEFAULT_TIME_ZONE } from "./range";

export * from "./data";
export * from "./metrics";
export * from "./range";

/**
 * Who may see /admin.
 * - Today (one password, one user) everyone signed in is the owner, so this is true.
 * - With accounts: set TALK_ADMIN_EMAILS to a comma-separated list and pass the signed-in user's email; only those
 *   people get in. Leaving it unset keeps the single-user behaviour, so set it before inviting anyone else.
 */
export function isAdmin(email?: string | null): boolean {
  const list = (process.env.TALK_ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!list.length) return true;
  return !!email && list.includes(email.trim().toLowerCase());
}

export const timeZone = () => process.env.TALK_TIME_ZONE || DEFAULT_TIME_ZONE;

/** Opens a SQLite file read-only, or null when it doesn't exist, so the dashboard can never change anything. */
function openReadOnly(file: string): DatabaseSync | null {
  if (!fs.existsSync(file)) return null;
  try {
    return new DatabaseSync(file, { readOnly: true });
  } catch {
    return null;
  }
}

const fileSize = (f: string) => (fs.existsSync(f) ? fs.statSync(f).size : 0);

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
      // Removed while we looked.
    }
  }
  return total;
}

export interface Dashboard {
  multiUser: boolean;
  accounts: AccountData[];
  invites: InviteRow[];
}

/**
 * Every account's rows. With accounts switched on (accounts.db exists, see the multi-user branch), each account's
 * own folder; otherwise the one owner's database. DATABASE_PATH, when set, is the owner's database.
 */
export async function loadDashboard(): Promise<Dashboard> {
  await connection();
  const root = dataDir();
  const accountsDb = openReadOnly(path.join(root, "accounts.db"));
  try {
    const { accounts, invites, multiUser } = readAccounts(accountsDb, root);
    const data = accounts.map((ref) => {
      const dir = path.resolve(/*turbopackIgnore: true*/ root, ref.dataDir);
      const file =
        !multiUser && process.env.DATABASE_PATH ? path.resolve(/*turbopackIgnore: true*/ process.env.DATABASE_PATH) : path.join(/*turbopackIgnore: true*/ dir, "talk.db");
      const db = openReadOnly(file);
      try {
        return readAccountData(db, ref, { desktopKeys: readDesktopKeys(accountsDb, ref.id), dbBytes: fileSize(file) + fileSize(`${file}-wal`) });
      } finally {
        db?.close();
      }
    });
    return { multiUser, accounts: data, invites };
  } finally {
    accountsDb?.close();
  }
}

export interface Storage {
  databases: number;
  dataDir: number;
  diskFree: number | null;
  diskTotal: number | null;
}

export function storage(accounts: AccountData[]): Storage {
  const root = dataDir();
  let diskFree: number | null = null;
  let diskTotal: number | null = null;
  try {
    const s = fs.statfsSync(root);
    diskFree = s.bavail * s.bsize;
    diskTotal = s.blocks * s.bsize;
  } catch {
    // Not available on this system.
  }
  return { databases: accounts.reduce((n, a) => n + a.dbBytes, 0), dataDir: dirSize(root), diskFree, diskTotal };
}
