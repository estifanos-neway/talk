import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { dataDir } from "./paths";
import { accountsFileExists, OWNER_ID } from "./session";

/**
 * Accounts: who can sign in, where each one's data lives, their desktop app keys and invite codes.
 *
 * Kept in its own small database (<data folder>/accounts.db), apart from anyone's data. Each account has its own
 * data folder with its own talk.db, clips and audio, so one account's code paths can't reach another's rows or
 * files (see docs/multi-user.md for why this layout and not a user_id column). The owner's folder is the data
 * folder itself, so the data that was there before accounts existed stays exactly where it is.
 *
 * The file is created by the migration (scripts/migrate-multi-user.mjs); until then Talk runs single-user.
 */
export interface Account {
  id: string;
  email: string;
  role: "owner" | "member";
  /** Absolute path of this account's data folder. */
  dir: string;
}

/** The owner in single-user mode: the data folder itself, as before accounts. */
export const OWNER: Account = {
  id: OWNER_ID,
  email: "",
  role: "owner",
  get dir() {
    return dataDir();
  },
};

/** Multi-user mode is on once the migration has created the accounts file. */
export const multiUser = () => accountsFileExists();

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

let db: { file: string; conn: DatabaseSync } | null = null;

function accountsDb(): DatabaseSync {
  const file = path.join(/*turbopackIgnore: true*/ dataDir(), "accounts.db");
  if (db?.file === file) return db.conn;
  if (!fs.existsSync(file)) throw new Error("Accounts aren't set up: run scripts/migrate-multi-user.mjs first.");
  const conn = new DatabaseSync(file);
  conn.exec("PRAGMA journal_mode = WAL;");
  conn.exec(ACCOUNTS_SCHEMA);
  db = { file, conn };
  return conn;
}

type UserRow = { id: string; email: string; role: string; data_dir: string; password_hash: string };

function toAccount(row: UserRow): Account {
  // Data folders are stored relative to the data folder ("." for the owner), and must stay inside it.
  const root = dataDir();
  const dir = path.resolve(/*turbopackIgnore: true*/ root, row.data_dir);
  if (dir !== root && !dir.startsWith(root + path.sep)) throw new Error(`Account ${row.id} has a data folder outside the data folder.`);
  return { id: row.id, email: row.email, role: row.role === "owner" ? "owner" : "member", dir };
}

const cache = new Map<string, { account: Account | null; at: number }>();

/** An account by id (cached for a few seconds: this runs on every request). Null when it doesn't exist. */
export function findUser(id: string): Account | null {
  if (!multiUser()) return id === OWNER_ID ? OWNER : null;
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < 5_000) return hit.account;
  const row = accountsDb().prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow | undefined;
  const account = row ? toAccount(row) : null;
  cache.set(id, { account, at: Date.now() });
  return account;
}

export function listUsers(): Account[] {
  return (accountsDb().prepare("SELECT * FROM users ORDER BY created_at").all() as UserRow[]).map(toAccount);
}

// --- Passwords: scrypt, with a random salt per password -------------------------------------------------

const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 32;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, KEYLEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [kind, n, r, p, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const given = crypto.scryptSync(password, Buffer.from(salt, "base64url"), expected.length, { N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024 });
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/** A placeholder to verify against when the email is unknown, so a wrong email takes as long as a wrong password. */
let dummy: string | null = null;

/** The account for this email and password, or null. */
export function verifyLogin(email: string, password: string): Account | null {
  const row = accountsDb().prepare("SELECT * FROM users WHERE email = ?").get(email.trim()) as UserRow | undefined;
  if (!row) {
    verifyPassword(password, (dummy ??= hashPassword("not a password")));
    return null;
  }
  return verifyPassword(password, row.password_hash) ? toAccount(row) : null;
}

export const MIN_PASSWORD = 10;
export const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.length <= 200;

/** A new member account with its own, empty data folder. Throws when the email is taken. */
export function createUser(email: string, password: string): Account {
  if (!validEmail(email)) throw new Error("Enter a valid email address.");
  if (password.length < MIN_PASSWORD) throw new Error(`Use at least ${MIN_PASSWORD} characters for the password.`);
  const id = crypto.randomUUID();
  const dataDirRel = path.join("users", id);
  try {
    accountsDb()
      .prepare("INSERT INTO users (id, email, password_hash, role, data_dir, created_at) VALUES (?, ?, ?, 'member', ?, ?)")
      .run(id, email.trim(), hashPassword(password), dataDirRel, new Date().toISOString());
  } catch (e) {
    if (String(e).includes("UNIQUE")) throw new Error("There's already an account with that email.");
    throw e;
  }
  const account = findUser(id)!;
  fs.mkdirSync(account.dir, { recursive: true });
  return account;
}

// --- Desktop app keys --------------------------------------------------------------------------------

const tokenHash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/** A new desktop app key for this account. The key itself is shown once; only its hash is kept. */
export function createApiToken(userId: string, label: string): { id: string; token: string } {
  const id = crypto.randomUUID();
  const token = `talk_${crypto.randomBytes(24).toString("base64url")}`;
  accountsDb()
    .prepare("INSERT INTO api_tokens (id, user_id, token_hash, label, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, userId, tokenHash(token), label.trim().slice(0, 60) || "Desktop app", new Date().toISOString());
  return { id, token };
}

export function listApiTokens(userId: string): { id: string; label: string; createdAt: string; lastUsedAt: string | null }[] {
  return (
    accountsDb().prepare("SELECT id, label, created_at, last_used_at FROM api_tokens WHERE user_id = ? ORDER BY created_at DESC").all(userId) as {
      id: string;
      label: string;
      created_at: string;
      last_used_at: string | null;
    }[]
  ).map((r) => ({ id: r.id, label: r.label, createdAt: r.created_at, lastUsedAt: r.last_used_at }));
}

/** Removes one of this account's keys (another account's key id does nothing). */
export function revokeApiToken(userId: string, id: string) {
  accountsDb().prepare("DELETE FROM api_tokens WHERE id = ? AND user_id = ?").run(id, userId);
}

/** The account a desktop app key belongs to, or null. */
export function userForApiToken(token: string): Account | null {
  if (!token.startsWith("talk_")) return null;
  const row = accountsDb().prepare("SELECT id, user_id, last_used_at FROM api_tokens WHERE token_hash = ?").get(tokenHash(token)) as
    | { id: string; user_id: string; last_used_at: string | null }
    | undefined;
  if (!row) return null;
  if (!row.last_used_at || Date.now() - new Date(row.last_used_at).getTime() > 60_000)
    accountsDb().prepare("UPDATE api_tokens SET last_used_at = ? WHERE id = ?").run(new Date().toISOString(), row.id);
  return findUser(row.user_id);
}

// --- Sign-up: closed, by invite, or open ---------------------------------------------------------------

/** TALK_SIGNUP: "open" (anyone), "invite" (with a code from an existing account), anything else: closed. */
export function signupMode(): "open" | "invite" | "closed" {
  if (!multiUser()) return "closed";
  const v = process.env.TALK_SIGNUP;
  return v === "open" ? "open" : v === "invite" ? "invite" : "closed";
}

export function createInvite(createdBy: string): string {
  const code = crypto.randomBytes(9).toString("base64url");
  accountsDb().prepare("INSERT INTO invites (code, created_by, created_at) VALUES (?, ?, ?)").run(code, createdBy, new Date().toISOString());
  return code;
}

export function inviteIsOpen(code: string): boolean {
  return Boolean(accountsDb().prepare("SELECT 1 FROM invites WHERE code = ? AND used_by IS NULL").get(code));
}

/** Marks an invite used. False when it was already used (or never existed). */
export function redeemInvite(code: string, userId: string): boolean {
  const r = accountsDb().prepare("UPDATE invites SET used_by = ?, used_at = ? WHERE code = ? AND used_by IS NULL").run(userId, new Date().toISOString(), code);
  return r.changes === 1;
}

export function listInvites(createdBy: string): { code: string; usedBy: string | null }[] {
  return (accountsDb().prepare("SELECT code, used_by FROM invites WHERE created_by = ? ORDER BY created_at DESC LIMIT 10").all(createdBy) as {
    code: string;
    used_by: string | null;
  }[]).map((r) => ({ code: r.code, usedBy: r.used_by }));
}

/** Tests only: forget the open connection and cached accounts (the data folder changes between tests). */
export function resetAccountsForTests() {
  db?.conn.close();
  db = null;
  cache.clear();
}

/** Gives a claimed invite back (the account couldn't be made). */
export function releaseInviteClaim(code: string, claim: string) {
  accountsDb().prepare("UPDATE invites SET used_by = NULL, used_at = NULL WHERE code = ? AND used_by = ?").run(code, claim);
}

/** Puts the new account's id on a claimed invite. */
export function finishInviteClaim(code: string, claim: string, userId: string) {
  accountsDb().prepare("UPDATE invites SET used_by = ? WHERE code = ? AND used_by = ?").run(userId, code, claim);
}
