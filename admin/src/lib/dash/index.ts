import "server-only";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { connection } from "next/server";
import { ADMIN_COOKIE, isSignedIn } from "../auth";
import { buildAccounts, deletedAccounts, type AccountData, type SignInRow } from "./data";
import { databaseInfo, databaseUrl, db, readRaw, type DatabaseInfo } from "./db";
import { DEFAULT_TIME_ZONE, parseRange } from "./range";

export * from "./data";
export * from "./metrics";
export * from "./range";

/** The site's data folder (TALK_DATA_DIR), only for its size and free disk. Optional: data lives in PostgreSQL. */
export function dataDir(): string | null {
  return process.env.TALK_DATA_DIR ? path.resolve(/*turbopackIgnore: true*/ process.env.TALK_DATA_DIR) : null;
}

/**
 * Where the server's health check and backups leave their marks: /var/lib/talk on the server (infra/bin/talk-health,
 * infra/bin/talk-backup), mounted read-only into the dashboard's container. TALK_SERVER_STATE_DIR overrides it.
 */
export const serverStateDir = () => path.resolve(/*turbopackIgnore: true*/ process.env.TALK_SERVER_STATE_DIR || "/var/lib/talk");

/** The main site's address (TALK_SITE_URL), for links into it and the "site responds" check. Optional. */
export const siteUrl = () => (process.env.TALK_SITE_URL || "").replace(/\/+$/, "") || null;

export const timeZone = () => process.env.TALK_TIME_ZONE || DEFAULT_TIME_ZONE;

/** TALK_OWNER_EMAIL: the account that is Estifanos's own, marked "owner" in the lists. */
export const ownerEmail = () => process.env.TALK_OWNER_EMAIL || null;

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
  /** Everyone: accounts, guests and the built-in owner. */
  accounts: AccountData[];
  /** The same plus a stand-in for deleted accounts' paid calls, for spending totals. */
  spenders: AccountData[];
  /** Every sign-in attempt kept (30 days), including ones that matched no account. */
  signIns: SignInRow[];
  database: DatabaseInfo;
}

export class DatabaseMissing extends Error {}

/** Everyone's rows, read from PostgreSQL. */
export async function loadDashboard(): Promise<Dashboard> {
  await connection();
  const sql = db();
  if (!sql) throw new DatabaseMissing("Set ADMIN_DATABASE_URL (or DATABASE_URL) so the dashboard can read Talk's database.");
  const [raw, database] = await Promise.all([readRaw(sql), databaseInfo(sql)]);
  const built = buildAccounts(raw, { ownerEmail: ownerEmail() });
  const deleted = deletedAccounts(built.unattributedUsage);
  return { accounts: built.accounts, spenders: deleted ? [...built.accounts, deleted] : built.accounts, signIns: built.signIns, database };
}

export interface Storage {
  database: number;
  dataDir: number | null;
  diskFree: number | null;
  diskTotal: number | null;
}

export function storage(database: DatabaseInfo): Storage {
  const dir = dataDir();
  let diskFree: number | null = null;
  let diskTotal: number | null = null;
  try {
    const s = fs.statfsSync(dir && fs.existsSync(dir) ? dir : "/");
    diskFree = s.bavail * s.bsize;
    diskTotal = s.blocks * s.bsize;
  } catch {
    // Not available on this system.
  }
  return { database: database.bytes, dataDir: dir && fs.existsSync(dir) ? dirSize(dir) : null, diskFree, diskTotal };
}

export interface ServerState {
  /** False when the state folder isn't mounted: health and backups show as not connected. */
  connected: boolean;
  health: { checkedAt: string; status: string; memAvailableMb: number; swapUsedMb: number; diskUsedPct: number; problems: string[] } | null;
  backups: { db: string | null; files: string | null };
}

function readMark(file: string): string | null {
  try {
    const text = fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8").trim();
    const d = new Date(text);
    return Number.isNaN(d.getTime()) ? fs.statSync(/*turbopackIgnore: true*/ file).mtime.toISOString() : d.toISOString();
  } catch {
    return null;
  }
}

/** The minutely server health check's last result and when each backup last succeeded. */
export function serverState(dir = serverStateDir()): ServerState {
  if (!fs.existsSync(dir)) return { connected: false, health: null, backups: { db: null, files: null } };
  let health: ServerState["health"] = null;
  try {
    const h = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ path.join(dir, "health.json"), "utf8"));
    if (h && typeof h.checkedAt === "string") health = { ...h, problems: Array.isArray(h.problems) ? h.problems.filter(Boolean) : [] };
  } catch {
    health = null;
  }
  return {
    connected: true,
    health,
    backups: { db: readMark(path.join(dir, "backup-db.ok")), files: readMark(path.join(dir, "backup-files.ok")) },
  };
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
    { name: "Sign-in secret", value: set("BETTER_AUTH_SECRET") ? "set" : "missing", ok: set("BETTER_AUTH_SECRET") || !production },
    { name: "Email (Resend) key", value: set("RESEND_API_KEY") ? "set" : "missing", ok: set("RESEND_API_KEY") || !production },
    { name: "Owner email", value: set("TALK_OWNER_EMAIL") ? "set" : "missing", ok: set("TALK_OWNER_EMAIL") || !production },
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
      { name: "Database", value: databaseUrl() ? (process.env.ADMIN_DATABASE_URL ? "ADMIN_DATABASE_URL" : "DATABASE_URL") : "missing", ok: !!databaseUrl() },
      { name: "Server state folder", value: fs.existsSync(serverStateDir()) ? serverStateDir() : "not mounted", ok: true },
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
