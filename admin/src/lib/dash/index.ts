import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { connection } from "next/server";
import { ADMIN_COOKIE, isSignedIn } from "../auth";
import { readAccountData, readAccounts, readDesktopKeys, type AccountData, type InviteRow } from "./data";
import { DEFAULT_TIME_ZONE, parseRange } from "./range";

export * from "./data";
export * from "./metrics";
export * from "./range";

/**
 * Where Talk keeps its data: TALK_DATA_DIR, or ~/.talk like the main site. Set it to the same folder the site uses.
 * The dashboard only ever opens it read-only.
 */
export function dataDir(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.TALK_DATA_DIR || path.join(os.homedir(), ".talk"));
}

/** The main site's address (TALK_SITE_URL), for links into it and the "site responds" check. Optional. */
export const siteUrl = () => (process.env.TALK_SITE_URL || "").replace(/\/+$/, "") || null;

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

/** What every dashboard page starts with: the admin check, the clock, the date filter and everyone's data. */
export async function adminContext(searchParams: Promise<Record<string, string | string[] | undefined>>) {
  await connection(); // per request: pages read the clock and live data
  // Checked again here, not only in proxy.ts, so no page renders data without the admin cookie.
  const { cookies } = await import("next/headers");
  if (!isSignedIn((await cookies()).get(ADMIN_COOKIE)?.value)) {
    const { redirect } = await import("next/navigation");
    redirect("/login");
  }
  const params = await searchParams;
  const now = new Date();
  const range = parseRange(params, now, timeZone());
  const data = await loadDashboard();
  return { params, now, range, ...data, labels: range.buckets.map((b) => b.label) };
}

export interface Setting {
  name: string;
  value: string;
  ok: boolean;
}

export interface ServerInfo {
  /** This dashboard's own process (the site runs in another one). */
  processUptimeSec: number;
  memoryMb: { rss: number; heapUsed: number };
  node: string;
  platform: string;
  cpus: number;
  load: number[];
  systemMemoryMb: { free: number; total: number };
  /** The main site's settings, read from its env file. Null when TALK_SITE_ENV_FILE isn't set or can't be read. */
  site: Setting[] | null;
  /** This dashboard's own settings. */
  dashboard: Setting[];
}

/**
 * Reads KEY=value lines from the site's env file. Only names and a few non-secret values leave this function: keys
 * and passwords come back as present or missing, never their value.
 */
export function readEnvFile(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    out.set(m[1], m[2].trim().replace(/^(['"])(.*)\1$/, "$2"));
  }
  return out;
}

export function siteSettings(env: Map<string, string>, production = true): Setting[] {
  const set = (k: string) => !!env.get(k);
  return [
    { name: "AI provider", value: env.get("LLM_PROVIDER") || "openai (default)", ok: true },
    { name: "OpenAI key", value: set("OPENAI_API_KEY") ? "set" : "missing", ok: set("OPENAI_API_KEY") },
    { name: "Azure Speech key", value: set("AZURE_SPEECH_KEY") ? "set" : "missing", ok: set("AZURE_SPEECH_KEY") },
    { name: "Azure region", value: env.get("AZURE_SPEECH_REGION") || "not set", ok: set("AZURE_SPEECH_REGION") },
    { name: "Sign-in password", value: set("TALK_PASSWORD") ? "set" : "missing", ok: set("TALK_PASSWORD") || !production },
    { name: "Sign-ups", value: env.get("TALK_SIGNUP") || "closed", ok: true },
    { name: "Analysis cache", value: env.get("ANALYSIS_CACHE") === "1" ? "on (test mode)" : "off", ok: env.get("ANALYSIS_CACHE") !== "1" || !production },
  ];
}

export async function serverInfo(): Promise<ServerInfo> {
  const mem = process.memoryUsage();
  const production = process.env.NODE_ENV === "production";
  let site: Setting[] | null = null;
  const envFile = process.env.TALK_SITE_ENV_FILE;
  if (envFile) {
    try {
      site = siteSettings(readEnvFile(fs.readFileSync(/*turbopackIgnore: true*/ envFile, "utf8")), production);
    } catch {
      site = null;
    }
  }
  return {
    processUptimeSec: Math.round(process.uptime()),
    memoryMb: { rss: Math.round(mem.rss / 1048576), heapUsed: Math.round(mem.heapUsed / 1048576) },
    node: process.version,
    platform: `${os.platform()} ${os.release()}`,
    cpus: os.cpus().length,
    load: os.loadavg().map((x) => Math.round(x * 100) / 100),
    systemMemoryMb: { free: Math.round(os.freemem() / 1048576), total: Math.round(os.totalmem() / 1048576) },
    site,
    dashboard: [
      { name: "Admin password", value: process.env.TALK_ADMIN_PASSWORD ? "set" : "missing", ok: !!process.env.TALK_ADMIN_PASSWORD },
      { name: "Open without sign-in", value: process.env.ADMIN_ALLOW_OPEN === "1" ? "on (local testing only)" : "off", ok: process.env.ADMIN_ALLOW_OPEN !== "1" || !production },
      { name: "Data folder", value: process.env.TALK_DATA_DIR ? "set" : "~/.talk (default)", ok: true },
      { name: "Site address", value: siteUrl() ?? "not set", ok: true },
      { name: "Mode", value: process.env.NODE_ENV || "development", ok: true },
    ],
  };
}

export interface SiteCheck {
  state: "ok" | "warn" | "bad" | "off";
  status: number | null;
  ms: number | null;
  error?: string;
}

/** Asks the main site for its login page (public, no data) and times the answer. Off when TALK_SITE_URL isn't set. */
export async function checkSite(timeoutMs = 5000): Promise<SiteCheck> {
  const base = siteUrl();
  if (!base) return { state: "off", status: null, ms: null };
  const started = Date.now();
  try {
    const res = await fetch(`${base}/login`, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
    const ms = Date.now() - started;
    const state = res.status >= 500 ? "bad" : ms > 2000 ? "warn" : "ok";
    return { state, status: res.status, ms };
  } catch (e) {
    return { state: "bad", status: null, ms: null, error: e instanceof Error ? e.message : "No answer" };
  }
}
