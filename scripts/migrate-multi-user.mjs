#!/usr/bin/env node
/**
 * Turns a single-user Talk data folder into multi-user: the existing data becomes the owner's account, in place.
 * Nothing is moved or rewritten: the owner's data folder is the data folder itself. The step only adds accounts.db.
 *
 *   TALK_OWNER_PASSWORD='…' node scripts/migrate-multi-user.mjs --data-dir ~/.talk --owner-email you@example.com
 *   node scripts/migrate-multi-user.mjs --data-dir ~/.talk --rollback
 *
 * - Backs up talk.db first (a consistent copy, in <data dir>/backups/).
 * - Idempotent: if the owner account already exists, it does nothing.
 * - accounts.db is written to a temporary file and renamed into place, so the app switches mode only when it's
 *   complete.
 * - --rollback renames accounts.db aside (accounts.db.off-<time>): Talk is single-user again, members' folders
 *   are kept untouched under <data dir>/users/.
 * See docs/multi-user.md.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

// Must match src/lib/accounts.ts (test/unit/accounts.test.ts checks both agree).
export const ACCOUNTS_SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL DEFAULT 'member',
    data_dir      TEXT NOT NULL,
    created_at    TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS api_tokens (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id),
    token_hash   TEXT NOT NULL UNIQUE,
    label        TEXT NOT NULL,
    created_at   TEXT NOT NULL,
    last_used_at TEXT
  );
  CREATE TABLE IF NOT EXISTS invites (
    code       TEXT PRIMARY KEY,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    used_by    TEXT,
    used_at    TEXT
  );
`;

export function hashPassword(password) {
  const N = 16384, r = 8, p = 1;
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");

/** Returns a short description of what it did. Throws on bad input. */
export function migrate({ dataDir, ownerEmail, ownerPassword }) {
  const dir = path.resolve(dataDir);
  const accounts = path.join(dir, "accounts.db");
  if (fs.existsSync(accounts)) {
    const db = new DatabaseSync(accounts, { readOnly: true });
    const owner = db.prepare("SELECT email FROM users WHERE id = 'owner'").get();
    db.close();
    if (owner) return `Already done: ${accounts} has the owner account (${owner.email}). Nothing changed.`;
    throw new Error(`${accounts} exists but has no owner account. Look at it before running this again.`);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail ?? "")) throw new Error("Give the owner's email with --owner-email.");
  if (!ownerPassword || ownerPassword.length < 10) throw new Error("Set TALK_OWNER_PASSWORD (10+ characters) for the owner's new sign-in.");
  fs.mkdirSync(dir, { recursive: true });

  // 1. Back up the owner's database (a consistent copy, including changes still in the WAL).
  const talk = path.join(dir, "talk.db");
  let backup = null;
  if (fs.existsSync(talk)) {
    const backups = path.join(dir, "backups");
    fs.mkdirSync(backups, { recursive: true });
    backup = path.join(backups, `talk-before-multi-user-${stamp()}.db`);
    const db = new DatabaseSync(talk, { readOnly: true });
    db.exec(`VACUUM INTO '${backup.replace(/'/g, "''")}'`);
    db.close();
  }

  // 2. Write the accounts file aside, then rename it into place.
  const tmp = `${accounts}.tmp-${process.pid}`;
  const db = new DatabaseSync(tmp);
  db.exec(ACCOUNTS_SCHEMA);
  db.prepare("INSERT INTO users (id, email, password_hash, role, data_dir, created_at) VALUES ('owner', ?, ?, 'owner', '.', ?)").run(
    ownerEmail.trim(),
    hashPassword(ownerPassword),
    new Date().toISOString(),
  );
  db.close();
  fs.renameSync(tmp, accounts);
  return [`Created ${accounts} with the owner account (${ownerEmail.trim()}).`, backup ? `Backup of talk.db: ${backup}` : "No talk.db yet: nothing to back up."].join("\n");
}

export function rollback({ dataDir }) {
  const accounts = path.join(path.resolve(dataDir), "accounts.db");
  if (!fs.existsSync(accounts)) return "Nothing to roll back: there's no accounts.db. Talk is single-user.";
  const aside = `${accounts}.off-${stamp()}`;
  fs.renameSync(accounts, aside);
  for (const ext of ["-wal", "-shm"]) if (fs.existsSync(accounts + ext)) fs.renameSync(accounts + ext, aside + ext);
  return `Talk is single-user again. Accounts kept at ${aside}; members' data is untouched under users/.`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const arg = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const dataDir = (arg("--data-dir") ?? process.env.TALK_DATA_DIR ?? path.join(os.homedir(), ".talk")).replace(/^~(?=$|\/)/, os.homedir());
  try {
    console.log(args.includes("--rollback") ? rollback({ dataDir }) : migrate({ dataDir, ownerEmail: arg("--owner-email"), ownerPassword: process.env.TALK_OWNER_PASSWORD }));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
