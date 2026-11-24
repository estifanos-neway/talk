import type { DatabaseSync } from "node:sqlite";

/**
 * Read-only numbers for the admin dashboard (/admin). Every query takes the database handle, so tests can run them
 * against a throwaway file. Nothing here writes.
 *
 * Built for one user today and many later: when a table gains a `user_id` column, the queries group and filter by it;
 * until then everything belongs to one user, "you". Days are UTC calendar days.
 */

export const SOLO_USER = "you";
const DAY = 86_400_000;
/** A recording still "processing" after this long has probably died with the server. */
export const STUCK_AFTER_MIN = 15;
/** Azure's free speech tier, per month. */
export const AZURE_FREE_MINUTES = 300;

export interface AdminUser {
  id: string;
  name: string;
  recordings: number;
  practice: number;
  spend: number;
  lastSeen: string | null;
}

export interface DayBar {
  day: string; // YYYY-MM-DD
  total: number;
  parts: Record<string, number>;
}

export interface AdminSnapshot {
  now: string;
  multiUser: boolean;
  tiles: { users: number; recordings7d: number; practice7d: number; spendMonth: number; problems7d: number };
  spend: {
    days: DayBar[];
    byService: { key: string; cost: number; calls: number }[];
    byActivity: { key: string; cost: number; calls: number }[];
    total30d: number;
    perRecording: number | null;
    topCalls: { at: string; service: string; activity: string; purpose: string | null; cost: number }[];
    azureMinutesMonth: number;
  };
  activity: {
    days: DayBar[];
    recordings7d: number;
    attempts7d: number;
    kept7d: number;
    drills7d: number;
    steps7d: number;
    lessons7d: number;
    moments7d: number;
    minutes7d: number;
    lastActivity: string | null;
  };
  health: {
    failed: { id: string; at: string; source: string; topic: string | null; error: string | null }[];
    failed7d: number;
    stuck: { id: string; at: string; source: string; topic: string | null }[];
    waitingOnSpeaker: number;
    desktopLastSeen: string | null;
  };
  users: AdminUser[];
}

// --- Schema helpers ------------------------------------------------------------------------------

function tableExists(db: DatabaseSync, table: string): boolean {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);
}

function columns(db: DatabaseSync, table: string): string[] {
  if (!tableExists(db, table)) return [];
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
}

const hasUserColumn = (db: DatabaseSync, table: string) => columns(db, table).includes("user_id");

/**
 * A WHERE fragment and its parameters for "this user only". Without a user_id column every row is the solo user's,
 * so asking for anyone else matches nothing.
 */
function userFilter(db: DatabaseSync, table: string, userId: string | undefined, alias = ""): { sql: string; params: string[] } {
  if (!userId) return { sql: "1 = 1", params: [] };
  if (hasUserColumn(db, table)) return { sql: `${alias}user_id = ?`, params: [userId] };
  return { sql: userId === SOLO_USER ? "1 = 1" : "1 = 0", params: [] };
}

function count(db: DatabaseSync, table: string, where: string, params: (string | number)[], userId?: string): number {
  if (!tableExists(db, table)) return 0;
  const u = userFilter(db, table, userId);
  const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE (${where}) AND ${u.sql}`).get(...params, ...u.params) as { n: number };
  return row.n;
}

function maxAt(db: DatabaseSync, table: string, column: string, userId?: string): string | null {
  if (!tableExists(db, table)) return null;
  const u = userFilter(db, table, userId);
  const row = db.prepare(`SELECT MAX(${column}) AS at FROM ${table} WHERE ${u.sql}`).get(...u.params) as { at: string | null };
  return row.at;
}

const latest = (...xs: (string | null)[]) => xs.filter((x): x is string => !!x).sort().at(-1) ?? null;

/** The last `n` UTC days, oldest first, ending today. */
function lastDays(now: Date, n: number): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(new Date(now.getTime() - i * DAY).toISOString().slice(0, 10));
  return out;
}

function bucket(days: string[], rows: { day: string; key: string; v: number }[]): DayBar[] {
  const map = new Map(days.map((d) => [d, { day: d, total: 0, parts: {} as Record<string, number> }]));
  for (const r of rows) {
    const b = map.get(r.day);
    if (!b) continue;
    b.total += r.v;
    b.parts[r.key] = (b.parts[r.key] ?? 0) + r.v;
  }
  return [...map.values()];
}

const monthStart = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();

// --- Users ---------------------------------------------------------------------------------------

/**
 * Everyone who has used Talk. With a `users` table (multi-user), its rows; otherwise the one user. Users who appear
 * only as a user_id somewhere (e.g. a deleted account) are listed too, so no spend goes unaccounted for.
 */
export function listUserIds(db: DatabaseSync): { id: string; name: string }[] {
  const users = new Map<string, string>();
  const cols = columns(db, "users");
  if (cols.includes("id")) {
    const label = ["name", "email", "username"].find((c) => cols.includes(c));
    const rows = db.prepare(`SELECT id${label ? `, ${label} AS label` : ""} FROM users`).all() as { id: string | number; label?: string | null }[];
    for (const r of rows) users.set(String(r.id), r.label || String(r.id));
  }
  for (const t of ["sessions", "usage_events", "chapter_attempts", "drills"]) {
    if (!hasUserColumn(db, t)) continue;
    for (const r of db.prepare(`SELECT DISTINCT user_id AS id FROM ${t} WHERE user_id IS NOT NULL`).all() as { id: string | number }[]) {
      if (!users.has(String(r.id))) users.set(String(r.id), String(r.id));
    }
  }
  const anyUserColumns = ["sessions", "usage_events"].some((t) => hasUserColumn(db, t));
  if (!anyUserColumns && users.size === 0) users.set(SOLO_USER, "You");
  return [...users.entries()].map(([id, name]) => ({ id, name }));
}

export function userSummary(db: DatabaseSync, id: string, name: string): AdminUser {
  const u = userFilter(db, "usage_events", id);
  const spend = tableExists(db, "usage_events")
    ? (db.prepare(`SELECT COALESCE(SUM(cost), 0) AS c FROM usage_events WHERE ${u.sql}`).get(...u.params) as { c: number }).c
    : 0;
  return {
    id,
    name,
    recordings: count(db, "sessions", "status = 'done'", [], id),
    practice: count(db, "chapter_attempts", "1 = 1", [], id) + count(db, "drills", "1 = 1", [], id),
    spend,
    lastSeen: latest(
      maxAt(db, "sessions", "created_at", id),
      maxAt(db, "chapter_attempts", "at", id),
      maxAt(db, "drills", "created_at", id),
      maxAt(db, "usage_events", "at", id),
    ),
  };
}

// --- The whole page ------------------------------------------------------------------------------

export function adminSnapshot(db: DatabaseSync, now = new Date(), userId?: string): AdminSnapshot {
  const since7 = new Date(now.getTime() - 7 * DAY).toISOString();
  const days30 = lastDays(now, 30);
  const since30 = `${days30[0]}T00:00:00.000Z`;
  const month = monthStart(now);

  // Spend
  const ue = userFilter(db, "usage_events", userId);
  const hasUsage = tableExists(db, "usage_events");
  const usage30 = hasUsage
    ? (db
        .prepare(`SELECT at, service, activity, purpose, units, cost FROM usage_events WHERE at >= ? AND ${ue.sql} ORDER BY at`)
        .all(since30, ...ue.params) as { at: string; service: string; activity: string; purpose: string | null; units: string; cost: number }[])
    : [];
  const group = (key: "service" | "activity") => {
    const m = new Map<string, { key: string; cost: number; calls: number }>();
    for (const e of usage30) {
      const g = m.get(e[key]) ?? { key: e[key], cost: 0, calls: 0 };
      g.cost += e.cost;
      g.calls++;
      m.set(e[key], g);
    }
    return [...m.values()].sort((a, b) => b.cost - a.cost);
  };
  const total30d = usage30.reduce((n, e) => n + e.cost, 0);
  const spendMonth = hasUsage
    ? (db.prepare(`SELECT COALESCE(SUM(cost), 0) AS c FROM usage_events WHERE at >= ? AND ${ue.sql}`).get(month, ...ue.params) as { c: number }).c
    : 0;
  const azureMonth = hasUsage
    ? (db.prepare(`SELECT units FROM usage_events WHERE at >= ? AND service LIKE 'azure%' AND ${ue.sql}`).all(month, ...ue.params) as { units: string }[])
    : [];
  const azureMinutesMonth =
    azureMonth.reduce((n, r) => {
      try {
        return n + (Number((JSON.parse(r.units) as { seconds?: number }).seconds) || 0);
      } catch {
        return n;
      }
    }, 0) / 60;
  // Spend per analysed recording: the analysis/upload calls tied to a recording, averaged over those recordings.
  const perRec = new Map<string, number>();
  if (hasUsage) {
    const rows = db
      .prepare(`SELECT session_id AS id, SUM(cost) AS c FROM usage_events WHERE session_id IS NOT NULL AND at >= ? AND ${ue.sql} GROUP BY session_id`)
      .all(since30, ...ue.params) as { id: string; c: number }[];
    for (const r of rows) perRec.set(r.id, r.c);
  }
  const perRecording = perRec.size ? [...perRec.values()].reduce((a, b) => a + b, 0) / perRec.size : null;

  // Activity
  const se = userFilter(db, "sessions", userId);
  const hasSessions = tableExists(db, "sessions");
  const recRows = hasSessions
    ? (db.prepare(`SELECT created_at AS at, source, duration_sec FROM sessions WHERE created_at >= ? AND ${se.sql}`).all(since30, ...se.params) as {
        at: string;
        source: string;
        duration_sec: number | null;
      }[])
    : [];
  const minutes7d = recRows.filter((r) => r.at >= since7).reduce((n, r) => n + (r.duration_sec ?? 0), 0) / 60;

  // Health
  const failedRows = hasSessions
    ? (db
        .prepare(`SELECT id, created_at AS at, source, topic, error FROM sessions WHERE status = 'failed' AND ${se.sql} ORDER BY created_at DESC LIMIT 6`)
        .all(...se.params) as AdminSnapshot["health"]["failed"])
    : [];
  const stuckBefore = new Date(now.getTime() - STUCK_AFTER_MIN * 60_000).toISOString();
  const stuck = hasSessions
    ? (db
        .prepare(`SELECT id, created_at AS at, source, topic FROM sessions WHERE status = 'processing' AND created_at < ? AND ${se.sql} ORDER BY created_at DESC LIMIT 6`)
        .all(stuckBefore, ...se.params) as AdminSnapshot["health"]["stuck"])
    : [];
  const failed7d = count(db, "sessions", "status = 'failed' AND created_at >= ?", [since7], userId);
  const desktop = tableExists(db, "app_state")
    ? ((db.prepare("SELECT value FROM app_state WHERE key = 'desktop_last_seen'").get() as { value: string } | undefined)?.value ?? null)
    : null;

  const users = listUserIds(db)
    .filter((u) => !userId || u.id === userId)
    .map((u) => userSummary(db, u.id, u.name))
    .sort((a, b) => (b.lastSeen ?? "").localeCompare(a.lastSeen ?? ""));

  const attempts7d = count(db, "chapter_attempts", "at >= ?", [since7], userId);
  const drills7d = count(db, "drills", "created_at >= ?", [since7], userId);
  const recordings7d = count(db, "sessions", "created_at >= ?", [since7], userId);

  return {
    now: now.toISOString(),
    multiUser: listUserIds(db).some((u) => u.id !== SOLO_USER),
    tiles: { users: users.length, recordings7d, practice7d: attempts7d + drills7d, spendMonth, problems7d: failed7d + stuck.length },
    spend: {
      days: bucket(days30, usage30.map((e) => ({ day: e.at.slice(0, 10), key: e.service, v: e.cost }))),
      byService: group("service"),
      byActivity: group("activity"),
      total30d,
      perRecording,
      topCalls: [...usage30].sort((a, b) => b.cost - a.cost).slice(0, 5).map(({ at, service, activity, purpose, cost }) => ({ at, service, activity, purpose, cost })),
      azureMinutesMonth,
    },
    activity: {
      days: bucket(days30, recRows.map((r) => ({ day: r.at.slice(0, 10), key: r.source, v: 1 }))),
      recordings7d,
      attempts7d,
      kept7d: count(db, "chapter_attempts", "at >= ? AND kept = 1", [since7], userId),
      drills7d,
      steps7d: count(db, "step_progress", "updated_at >= ?", [since7], userId),
      lessons7d: count(db, "lesson_progress", "updated_at >= ? AND status = 'done'", [since7], userId),
      moments7d: count(db, "moment_practice", "at >= ?", [since7], userId),
      minutes7d,
      lastActivity: latest(...users.map((u) => u.lastSeen)),
    },
    health: {
      failed: failedRows,
      failed7d,
      stuck,
      waitingOnSpeaker: count(db, "sessions", "status = 'needs_speaker'", [], userId),
      desktopLastSeen: desktop,
    },
    users,
  };
}
