import type { DatabaseSync } from "node:sqlite";

/**
 * Raw rows for the admin dashboard, read from one account's talk.db (and accounts.db for who the accounts are).
 * Talk keeps each account in its own folder with its own database (see docs/multi-user.md on the multi-user
 * branch), so the dashboard reads every folder and adds them up. Missing tables or columns read as empty, so it works
 * on old and new databases alike. Nothing here writes.
 */

export interface SessionRow {
  id: string;
  at: string;
  source: string;
  topic: string | null;
  status: string;
  error: string | null;
  durationSec: number | null;
  /** Average of the recording's skill scores (0-100), when analysed. */
  score: number | null;
  transcript: string | null;
  summary: string | null;
}

export interface UsageRow {
  at: string;
  activity: string;
  service: string;
  purpose: string | null;
  cost: number;
  seconds: number;
  /** What the call used: seconds of audio, characters, or tokens (input/output/cached). */
  units: Record<string, number>;
  sessionId: string | null;
}

export interface AttemptRow {
  at: string;
  chapterId: string;
  stepIndex: number;
  kept: boolean;
  seconds: number;
  score: number | null;
}

export interface AccountData {
  id: string;
  email: string;
  role: string;
  /** When the account was made; null for the owner before accounts existed. */
  joinedAt: string | null;
  sessions: SessionRow[];
  usage: UsageRow[];
  attempts: AttemptRow[];
  drills: { at: string; score: number }[];
  steps: { at: string; chapterId: string; stepIndex: number }[];
  lessonsDone: { at: string }[];
  moments: { at: string }[];
  desktopLastSeen: string | null;
  desktopKeys: { label: string; createdAt: string; lastUsedAt: string | null }[];
  goals: string[];
  path: { title: string; state: string; steps: number; done: number }[];
  dbBytes: number;
}

export interface AccountRef {
  id: string;
  email: string;
  role: string;
  joinedAt: string | null;
  dataDir: string;
}

export interface InviteRow {
  createdAt: string;
  usedAt: string | null;
}

function tableExists(db: DatabaseSync, table: string): boolean {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);
}

function rows<T>(db: DatabaseSync, table: string, sql: string, ...params: (string | number)[]): T[] {
  if (!tableExists(db, table)) return [];
  return db.prepare(sql).all(...params) as T[];
}

function json<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

function meanScore(skills: Record<string, number | null> | undefined): number | null {
  const v = Object.values(skills ?? {}).filter((x): x is number => typeof x === "number");
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}

/** The accounts, from accounts.db when accounts are switched on; otherwise the one owner. */
export function readAccounts(accounts: DatabaseSync | null, ownerDir: string): { accounts: AccountRef[]; invites: InviteRow[]; multiUser: boolean } {
  if (!accounts || !tableExists(accounts, "users")) {
    return { accounts: [{ id: "owner", email: "You (owner)", role: "owner", joinedAt: null, dataDir: ownerDir }], invites: [], multiUser: false };
  }
  const users = accounts.prepare("SELECT id, email, role, data_dir, created_at FROM users ORDER BY created_at").all() as {
    id: string;
    email: string;
    role: string;
    data_dir: string;
    created_at: string;
  }[];
  const invites = rows<{ created_at: string; used_at: string | null }>(accounts, "invites", "SELECT created_at, used_at FROM invites").map((r) => ({
    createdAt: r.created_at,
    usedAt: r.used_at,
  }));
  return {
    accounts: users.map((u) => ({ id: u.id, email: u.email, role: u.role, joinedAt: u.created_at, dataDir: u.data_dir })),
    invites,
    multiUser: true,
  };
}

export function readDesktopKeys(accounts: DatabaseSync | null, userId: string): AccountData["desktopKeys"] {
  if (!accounts) return [];
  return rows<{ label: string; created_at: string; last_used_at: string | null }>(
    accounts,
    "api_tokens",
    "SELECT label, created_at, last_used_at FROM api_tokens WHERE user_id = ? ORDER BY created_at",
    userId,
  ).map((r) => ({ label: r.label, createdAt: r.created_at, lastUsedAt: r.last_used_at }));
}

/** Everything the dashboard needs from one account's database. */
export function readAccountData(db: DatabaseSync | null, ref: AccountRef, extra: { desktopKeys?: AccountData["desktopKeys"]; dbBytes?: number } = {}): AccountData {
  const empty: AccountData = {
    ...ref,
    sessions: [],
    usage: [],
    attempts: [],
    drills: [],
    steps: [],
    lessonsDone: [],
    moments: [],
    desktopLastSeen: null,
    desktopKeys: extra.desktopKeys ?? [],
    goals: [],
    path: [],
    dbBytes: extra.dbBytes ?? 0,
  };
  if (!db) return empty;

  const sessions = rows<{ id: string; created_at: string; source: string; topic: string | null; status: string; error: string | null; duration_sec: number | null; report: string | null }>(
    db,
    "sessions",
    "SELECT id, created_at, source, topic, status, error, duration_sec, report FROM sessions ORDER BY created_at",
  ).map((r) => {
    const report = json<{ skills?: Record<string, number | null>; pronunciation?: { transcript?: string }; coach?: { summary?: string } } | null>(r.report, null);
    return {
      id: r.id,
      at: r.created_at,
      source: r.source,
      topic: r.topic,
      status: r.status,
      error: r.error,
      durationSec: r.duration_sec,
      score: meanScore(report?.skills),
      transcript: report?.pronunciation?.transcript ?? null,
      summary: typeof report?.coach?.summary === "string" ? report.coach.summary : null,
    };
  });

  const usage = rows<{ at: string; activity: string; service: string; purpose: string | null; units: string; cost: number; session_id: string | null }>(
    db,
    "usage_events",
    "SELECT at, activity, service, purpose, units, cost, session_id FROM usage_events ORDER BY at",
  ).map((r) => ({
    at: r.at,
    activity: r.activity,
    service: r.service,
    purpose: r.purpose,
    cost: r.cost,
    seconds: Number(json<{ seconds?: number }>(r.units, {}).seconds) || 0,
    units: json<Record<string, number>>(r.units, {}),
    sessionId: r.session_id,
  }));

  const attempts = rows<{ at: string; chapter_id: string; step_index: number; kept: number; seconds: number; score: number | null }>(
    db,
    "chapter_attempts",
    "SELECT at, chapter_id, step_index, kept, seconds, score FROM chapter_attempts ORDER BY at",
  ).map((r) => ({ at: r.at, chapterId: r.chapter_id, stepIndex: r.step_index, kept: !!r.kept, seconds: r.seconds, score: r.score }));

  const appState = (key: string) =>
    tableExists(db, "app_state") ? ((db.prepare("SELECT value FROM app_state WHERE key = ?").get(key) as { value: string } | undefined)?.value ?? null) : null;
  const prefs = json<{ goals?: { text?: string }[] }>(appState("curriculum_preferences"), {});

  const plan = rows<{ plan: string }>(db, "plans", "SELECT plan FROM plans ORDER BY version DESC LIMIT 1")[0];
  const steps = rows<{ updated_at: string; chapter_id: string; step_index: number }>(db, "step_progress", "SELECT updated_at, chapter_id, step_index FROM step_progress ORDER BY updated_at");
  const doneByChapter = new Map<string, number>();
  for (const s of steps) doneByChapter.set(s.chapter_id, (doneByChapter.get(s.chapter_id) ?? 0) + 1);
  const chapters = json<{ chapters?: { id: string; title?: string; skill: string; state: string; steps?: unknown[] }[] }>(plan?.plan, {}).chapters ?? [];

  return {
    ...empty,
    sessions,
    usage,
    attempts,
    drills: rows<{ created_at: string; score: number }>(db, "drills", "SELECT created_at, score FROM drills ORDER BY created_at").map((r) => ({ at: r.created_at, score: r.score })),
    steps: steps.map((s) => ({ at: s.updated_at, chapterId: s.chapter_id, stepIndex: s.step_index })),
    lessonsDone: rows<{ updated_at: string }>(db, "lesson_progress", "SELECT updated_at FROM lesson_progress WHERE status = 'done'").map((r) => ({ at: r.updated_at })),
    moments: rows<{ at: string }>(db, "moment_practice", "SELECT at FROM moment_practice"),
    desktopLastSeen: appState("desktop_last_seen"),
    goals: (prefs.goals ?? []).map((g) => g.text ?? "").filter(Boolean),
    path: chapters
      .filter((c) => c.state !== "set_aside")
      .map((c) => ({ title: c.title ?? c.skill, state: c.state, steps: c.steps?.length ?? 0, done: doneByChapter.get(c.id) ?? 0 })),
  };
}
