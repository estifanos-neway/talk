import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { connection } from "next/server";
import { legacyDataPath } from "./paths";
import { currentAccount } from "./user-context";
import { OWNER_ID } from "./session";
import type { SessionRecord, SessionReport, SessionSource, SessionStatus } from "./types";
import { CHAPTER_EVIDENCE_FACTOR, EXTRACTOR_VERSION, extractObservations, PRACTICE_FACTOR, soundTallies, type Observation } from "./curriculum/evidence";
import type { Plan } from "./curriculum/planner";

/**
 * Phase 1 storage: one SQLite file via Node's built-in driver, so there's nothing to install or run.
 * Everything goes through the functions below, so moving to Postgres later only touches this file.
 */

/** One open database per account: each account's data folder has its own talk.db (see accounts.ts). */
const open = new Map<string, DatabaseSync>();

function getDb(): DatabaseSync {
  const account = currentAccount();
  // DATABASE_PATH (tests, one-off tools) only ever applies to the owner.
  const file =
    process.env.DATABASE_PATH && account.id === OWNER_ID
      ? path.resolve(/*turbopackIgnore: true*/ process.env.DATABASE_PATH)
      : path.join(/*turbopackIgnore: true*/ account.dir, "talk.db");
  const known = open.get(file);
  if (known) return known;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!process.env.DATABASE_PATH && account.id === OWNER_ID) migrateLegacyDatabase(file);
  const db = new DatabaseSync(file);
  open.set(file, db);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS sessions (
      id           TEXT PRIMARY KEY,
      created_at   TEXT NOT NULL,
      source       TEXT NOT NULL,
      topic        TEXT,
      status       TEXT NOT NULL,
      error        TEXT,
      duration_sec REAL,
      report       TEXT
    );
    CREATE INDEX IF NOT EXISTS sessions_created_at ON sessions (created_at);

    -- Which lessons the user has finished. A lesson is identified by its session and position.
    CREATE TABLE IF NOT EXISTS lesson_progress (
      session_id   TEXT NOT NULL,
      lesson_index INTEGER NOT NULL,
      status       TEXT NOT NULL,
      updated_at   TEXT NOT NULL,
      PRIMARY KEY (session_id, lesson_index)
    );

    -- Read-aloud practice attempts.
    CREATE TABLE IF NOT EXISTS drills (
      id           TEXT PRIMARY KEY,
      created_at   TEXT NOT NULL,
      session_id   TEXT,
      lesson_index INTEGER,
      text         TEXT NOT NULL,
      score        REAL NOT NULL,
      result       TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS drills_created_at ON drills (created_at);
  `);
  db.exec(`
    -- Small facts about the app, e.g. when the desktop app last checked in.
    CREATE TABLE IF NOT EXISTS app_state (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    -- The user's voice fingerprint, learned from their own recordings (one row).
    CREATE TABLE IF NOT EXISTS voice_profile (
      id          INTEGER PRIMARY KEY CHECK (id = 1),
      embedding   TEXT NOT NULL,
      recordings  INTEGER NOT NULL,
      updated_at  TEXT NOT NULL
    );
  `);
  db.exec(`
    -- Evidence per skill from each recording (see src/lib/curriculum/evidence.ts). Derived from the stored reports,
    -- so it can be wiped and rebuilt whenever the rules change (extractor_version).
    CREATE TABLE IF NOT EXISTS observations (
      session_id        TEXT NOT NULL,
      skill             TEXT NOT NULL,
      at                TEXT NOT NULL,
      source            TEXT NOT NULL,
      opportunities     REAL,
      errors            REAL,
      score             REAL,
      weight            REAL NOT NULL,
      examples          TEXT NOT NULL,
      extractor_version INTEGER NOT NULL,
      PRIMARY KEY (session_id, skill)
    );
    CREATE INDEX IF NOT EXISTS observations_at ON observations (at);

    -- Each version of the user's path (see src/lib/curriculum/planner.ts). Newest = highest version.
    CREATE TABLE IF NOT EXISTS plans (
      version    INTEGER PRIMARY KEY,
      created_at TEXT NOT NULL,
      plan       TEXT NOT NULL
    );

    -- The exercises for a chapter, generated once from the user's recordings (see src/lib/curriculum/content.ts).
    CREATE TABLE IF NOT EXISTS chapter_content (
      chapter_id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      content    TEXT NOT NULL
    );

    -- Every paid call (AI, speech, voice examples) with what it cost, for keeping track of spending.
    CREATE TABLE IF NOT EXISTS usage_events (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      at         TEXT NOT NULL,
      activity   TEXT NOT NULL,
      service    TEXT NOT NULL,
      purpose    TEXT,
      units      TEXT NOT NULL,
      cost       REAL NOT NULL,
      session_id TEXT
    );
    CREATE INDEX IF NOT EXISTS usage_events_at ON usage_events (at);

    -- Steps finished in path chapters.
    CREATE TABLE IF NOT EXISTS step_progress (
      chapter_id TEXT NOT NULL,
      step_index INTEGER NOT NULL,
      status     TEXT NOT NULL,
      result     TEXT,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (chapter_id, step_index)
    );

    -- Every scored try at a spoken chapter step. The one the user moved on with is "kept": it's shown on the step
    -- and joins the learner model as practice evidence (see src/lib/curriculum/judge.ts).
    CREATE TABLE IF NOT EXISTS chapter_attempts (
      id            TEXT PRIMARY KEY,
      chapter_id    TEXT NOT NULL,
      step_index    INTEGER NOT NULL,
      skill         TEXT NOT NULL,
      at            TEXT NOT NULL,
      ok            INTEGER NOT NULL,
      kept          INTEGER NOT NULL DEFAULT 0,
      seconds       REAL NOT NULL,
      opportunities REAL,
      errors        REAL,
      score         REAL,
      result        TEXT NOT NULL,
      -- Free speech only: the transcript and word scores, then (once kept) a short analysis of the whole answer, so
      -- the take also counts for the user's other skills.
      speech        TEXT,
      report        TEXT
    );
    CREATE INDEX IF NOT EXISTS chapter_attempts_chapter ON chapter_attempts (chapter_id, step_index);

    -- Moments the user practised on their own (listen, change, say it again).
    CREATE TABLE IF NOT EXISTS moment_practice (
      session_id   TEXT NOT NULL,
      moment_index INTEGER NOT NULL,
      at           TEXT NOT NULL,
      PRIMARY KEY (session_id, moment_index)
    );
  `);
  // Added after the first release: speaker-picking data for uploaded recordings.
  const columns = (db.prepare("PRAGMA table_info(sessions)").all() as { name: string }[]).map((c) => c.name);
  if (!columns.includes("pending")) db.exec("ALTER TABLE sessions ADD COLUMN pending TEXT");
  return db;
}

/** Tests only: close every open database (data folders change between tests). */
export function closeDatabasesForTests() {
  for (const d of open.values()) d.close();
  open.clear();
}

/** Copies the database from its old location (./data/talk.db in the project) the first time. The old file is kept. */
function migrateLegacyDatabase(target: string) {
  const legacy = legacyDataPath("talk.db");
  if (fs.existsSync(target) || !fs.existsSync(legacy)) return;
  const old = new DatabaseSync(legacy);
  old.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`); // a consistent copy, including unflushed changes
  old.close();
  console.log(`Moved the database to ${target} (the old copy is still at ${legacy}).`);
}

type Row = {
  id: string;
  created_at: string;
  source: string;
  topic: string | null;
  status: string;
  error: string | null;
  duration_sec: number | null;
  report: string | null;
  pending: string | null;
};

function toRecord(row: Row): SessionRecord {
  return {
    id: row.id,
    createdAt: row.created_at,
    source: row.source as SessionSource,
    topic: row.topic,
    status: row.status as SessionStatus,
    error: row.error,
    durationSec: row.duration_sec,
    report: row.report ? (JSON.parse(row.report) as SessionReport) : null,
    speakers: row.pending ? (JSON.parse(row.pending) as { speakers: SessionRecord["speakers"] }).speakers : null,
    suggestedSpeaker: row.pending ? ((JSON.parse(row.pending) as { match?: { speaker: string } | null }).match?.speaker ?? null) : null,
  };
}

export function createSession(input: { source: SessionSource; topic: string | null; durationSec: number }): string {
  const id = crypto.randomUUID();
  getDb()
    .prepare(
      "INSERT INTO sessions (id, created_at, source, topic, status, duration_sec) VALUES (?, ?, ?, ?, 'processing', ?)",
    )
    .run(id, new Date().toISOString(), input.source, input.topic, input.durationSec);
  return id;
}

export function completeSession(id: string, report: SessionReport) {
  getDb()
    .prepare("UPDATE sessions SET status = 'done', error = NULL, pending = NULL, report = ? WHERE id = ?")
    .run(JSON.stringify(report), id);
}

/** Parks an uploaded recording until the user says which voice is theirs. */
export function awaitSpeakerChoice(id: string, pending: unknown) {
  getDb().prepare("UPDATE sessions SET status = 'needs_speaker', pending = ? WHERE id = ?").run(JSON.stringify(pending), id);
}

export function getPending<T>(id: string): T | null {
  const row = getDb().prepare("SELECT pending FROM sessions WHERE id = ?").get(id) as { pending: string | null } | undefined;
  return row?.pending ? (JSON.parse(row.pending) as T) : null;
}

export function markProcessing(id: string) {
  getDb().prepare("UPDATE sessions SET status = 'processing', error = NULL WHERE id = ?").run(id);
}

export function failSession(id: string, error: string) {
  getDb().prepare("UPDATE sessions SET status = 'failed', error = ? WHERE id = ?").run(error, id);
}

// Reads await connection() so Next.js runs them per request instead of baking results into a prerender.

export async function getSession(id: string): Promise<SessionRecord | null> {
  await connection();
  const row = getDb().prepare("SELECT * FROM sessions WHERE id = ?").get(id) as Row | undefined;
  return row ? toRecord(row) : null;
}

export async function listSessions(limit = 100): Promise<SessionRecord[]> {
  await connection();
  const rows = getDb().prepare("SELECT * FROM sessions ORDER BY created_at DESC LIMIT ?").all(limit) as Row[];
  return rows.map(toRecord);
}

// --- Lessons and practice -------------------------------------------------------------------------

export type LessonStatus = "todo" | "done";

export function setLessonStatus(sessionId: string, lessonIndex: number, status: LessonStatus) {
  getDb()
    .prepare(
      `INSERT INTO lesson_progress (session_id, lesson_index, status, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (session_id, lesson_index) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`,
    )
    .run(sessionId, lessonIndex, status, new Date().toISOString());
}

export async function getLessonStatuses(): Promise<Map<string, LessonStatus>> {
  await connection();
  const rows = getDb().prepare("SELECT session_id, lesson_index, status FROM lesson_progress").all() as {
    session_id: string;
    lesson_index: number;
    status: LessonStatus;
  }[];
  return new Map(rows.map((r) => [`${r.session_id}:${r.lesson_index}`, r.status]));
}

export interface DrillRecord {
  id: string;
  createdAt: string;
  sessionId: string | null;
  lessonIndex: number | null;
  text: string;
  score: number;
}

export function saveDrill(input: { sessionId: string | null; lessonIndex: number | null; text: string; score: number; result: unknown }): string {
  const id = crypto.randomUUID();
  getDb()
    .prepare("INSERT INTO drills (id, created_at, session_id, lesson_index, text, score, result) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(id, new Date().toISOString(), input.sessionId, input.lessonIndex, input.text, input.score, JSON.stringify(input.result));
  return id;
}

export async function listDrills(limit = 500): Promise<DrillRecord[]> {
  await connection();
  const rows = getDb()
    .prepare("SELECT id, created_at, session_id, lesson_index, text, score FROM drills ORDER BY created_at DESC LIMIT ?")
    .all(limit) as { id: string; created_at: string; session_id: string | null; lesson_index: number | null; text: string; score: number }[];
  return rows.map((r) => ({ id: r.id, createdAt: r.created_at, sessionId: r.session_id, lessonIndex: r.lesson_index, text: r.text, score: r.score }));
}

// --- Voice profile --------------------------------------------------------------------------------

export function getVoiceProfile(): { embedding: number[]; recordings: number; updatedAt: string } | null {
  const row = getDb().prepare("SELECT embedding, recordings, updated_at FROM voice_profile WHERE id = 1").get() as
    | { embedding: string; recordings: number; updated_at: string }
    | undefined;
  return row ? { embedding: JSON.parse(row.embedding), recordings: row.recordings, updatedAt: row.updated_at } : null;
}

export function saveVoiceProfile(embedding: number[], recordings: number) {
  getDb()
    .prepare(
      `INSERT INTO voice_profile (id, embedding, recordings, updated_at) VALUES (1, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET embedding = excluded.embedding, recordings = excluded.recordings, updated_at = excluded.updated_at`,
    )
    .run(JSON.stringify(embedding), recordings, new Date().toISOString());
}

export function deleteVoiceProfile() {
  getDb().prepare("DELETE FROM voice_profile").run();
}

// --- App state ------------------------------------------------------------------------------------

export function setAppState(key: string, value: string) {
  getDb().prepare("INSERT INTO app_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, value);
}

export function getAppState(key: string): string | null {
  const row = getDb().prepare("SELECT value FROM app_state WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

// --- Skill evidence ---------------------------------------------------------------------------------

/** Re-scores one recording into per-skill evidence, replacing what was stored for it. */
export function recordObservations(sessionId: string) {
  const d = getDb();
  const row = d.prepare("SELECT * FROM sessions WHERE id = ?").get(sessionId) as Row | undefined;
  d.prepare("DELETE FROM observations WHERE session_id = ?").run(sessionId);
  if (!row || row.status !== "done" || !row.report) return;
  const rec = toRecord(row);
  const insert = d.prepare(
    `INSERT INTO observations (session_id, skill, at, source, opportunities, errors, score, weight, examples, extractor_version)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const o of extractObservations({ id: rec.id, createdAt: rec.createdAt, source: rec.source, topic: rec.topic, report: rec.report! })) {
    insert.run(o.sessionId, o.skill, o.at, o.source, o.opportunities, o.errors, o.score, o.weight, JSON.stringify(o.examples), EXTRACTOR_VERSION);
  }
}

/**
 * Makes sure every finished recording has evidence from the current rules: fills in recordings that have none and
 * re-scores everything when the rules changed. It only reads stored reports, so it costs nothing.
 */
export function ensureObservations() {
  const d = getDb();
  const stale = d
    .prepare(
      `SELECT s.id FROM sessions s
       WHERE s.status = 'done' AND s.report IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM observations o WHERE o.session_id = s.id AND o.extractor_version = ?)`,
    )
    .all(EXTRACTOR_VERSION) as { id: string }[];
  // Evidence left from recordings that were deleted or failed on a re-run.
  d.exec("DELETE FROM observations WHERE session_id NOT IN (SELECT id FROM sessions WHERE status = 'done')");
  if (!stale.length) return;
  d.exec("BEGIN");
  try {
    for (const { id } of stale) recordObservations(id);
    d.exec("COMMIT");
  } catch (err) {
    d.exec("ROLLBACK");
    throw err;
  }
}

export async function listObservations(): Promise<Observation[]> {
  await connection();
  ensureObservations();
  const rows = getDb().prepare("SELECT o.*, s.duration_sec AS duration_sec FROM observations o LEFT JOIN sessions s ON s.id = o.session_id ORDER BY o.at ASC").all() as {
    session_id: string;
    skill: string;
    at: string;
    source: string;
    opportunities: number | null;
    errors: number | null;
    score: number | null;
    weight: number;
    examples: string;
    duration_sec: number | null;
  }[];
  const fromRecordings: Observation[] = rows.map((r) => ({
    sessionId: r.session_id,
    skill: r.skill,
    at: r.at,
    source: r.source as SessionSource,
    opportunities: r.opportunities,
    errors: r.errors,
    score: r.score,
    weight: r.weight,
    examples: JSON.parse(r.examples),
    ...(r.duration_sec ? { seconds: r.duration_sec } : {}),
  }));
  // Kept chapter tries: one "chapter" source per chapter, so a chapter never counts as a recording.
  const kept = listKeptChapterAttempts();
  const fromChapters: Observation[] = kept
    .filter((a) => a.opportunities !== null || a.score !== null)
    .map((a) => ({
      sessionId: `chapter:${a.chapterId}`,
      skill: a.skill,
      at: a.at,
      source: "chapter",
      opportunities: a.opportunities,
      errors: a.errors,
      score: a.score,
      weight: Math.round(Math.min(1, a.seconds / 30) * CHAPTER_EVIDENCE_FACTOR * 1000) / 1000,
      examples: [],
    }));
  // A kept free answer's analysis also counts for the other skills it shows (grammar, words, sounds...), at the same
  // half weight. Re-extracted on every read, like recordings, so rule changes apply to it too.
  const fromAnswers: Observation[] = kept.flatMap((a) =>
    a.report
      ? extractObservations({ id: `chapter:${a.chapterId}`, createdAt: a.at, source: "practice", topic: null, report: a.report })
          .filter((o) => o.skill !== a.skill)
          .map((o) => ({ ...o, source: "chapter" as const, weight: Math.round((o.weight / PRACTICE_FACTOR) * CHAPTER_EVIDENCE_FACTOR * 1000) / 1000 }))
      : [],
  );
  // Read-aloud retries (lessons, moments, sound practice) count for the sounds in them, as practice evidence.
  const drillRows = getDb().prepare("SELECT id, created_at, result FROM drills").all() as { id: string; created_at: string; result: string }[];
  const fromDrills: Observation[] = drillRows.flatMap((d) => {
    let words: { word: string; errorType?: string; phonemes?: { phoneme: string; accuracy: number }[] }[] = [];
    try {
      words = (JSON.parse(d.result) as { words?: typeof words }).words ?? [];
    } catch {
      return [];
    }
    const said = words.filter((w) => w.errorType !== "Omission" && w.errorType !== "Insertion");
    const weight = Math.round(Math.min(1, said.length / 20) * CHAPTER_EVIDENCE_FACTOR * 1000) / 1000;
    if (!weight) return [];
    return soundTallies(said).map((t) => ({
      sessionId: `drill:${d.id}`,
      skill: t.skill,
      at: d.created_at,
      source: "chapter" as const,
      opportunities: t.n,
      errors: t.bad,
      score: null,
      weight,
      examples: [],
    }));
  });
  return [...fromRecordings, ...fromChapters, ...fromAnswers, ...fromDrills].sort((a, b) => a.at.localeCompare(b.at));
}

// --- Path ------------------------------------------------------------------------------------------

export function latestPlan(): Plan | null {
  const row = getDb().prepare("SELECT plan FROM plans ORDER BY version DESC LIMIT 1").get() as { plan: string } | undefined;
  return row ? (JSON.parse(row.plan) as Plan) : null;
}

export function savePlan(plan: Plan) {
  getDb().prepare("INSERT INTO plans (version, created_at, plan) VALUES (?, ?, ?)").run(plan.version, plan.createdAt, JSON.stringify(plan));
}

export interface StepProgressRow {
  chapterId: string;
  stepIndex: number;
  status: "done";
  result: unknown;
  updatedAt: string;
}

export function listStepProgress(): StepProgressRow[] {
  const rows = getDb().prepare("SELECT * FROM step_progress").all() as { chapter_id: string; step_index: number; status: string; result: string | null; updated_at: string }[];
  return rows.map((r) => ({ chapterId: r.chapter_id, stepIndex: r.step_index, status: "done", result: r.result ? JSON.parse(r.result) : null, updatedAt: r.updated_at }));
}

export function saveStepProgress(chapterId: string, stepIndex: number, result: unknown) {
  getDb()
    .prepare(
      `INSERT INTO step_progress (chapter_id, step_index, status, result, updated_at) VALUES (?, ?, 'done', ?, ?)
       ON CONFLICT (chapter_id, step_index) DO UPDATE SET result = excluded.result, updated_at = excluded.updated_at`,
    )
    .run(chapterId, stepIndex, JSON.stringify(result ?? null), new Date().toISOString());
}

// --- Moments practised ------------------------------------------------------------------------------

export function markMomentPractised(sessionId: string, momentIndex: number) {
  getDb()
    .prepare("INSERT INTO moment_practice (session_id, moment_index, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
    .run(sessionId, momentIndex, new Date().toISOString());
}

/** "sessionId:index" for every moment practised on its own. */
export function listPractisedMoments(): Set<string> {
  const rows = getDb().prepare("SELECT session_id, moment_index FROM moment_practice").all() as { session_id: string; moment_index: number }[];
  return new Set(rows.map((r) => `${r.session_id}:${r.moment_index}`));
}

// --- Chapter attempts --------------------------------------------------------------------------------

export interface ChapterAttemptRow {
  id: string;
  chapterId: string;
  stepIndex: number;
  skill: string;
  at: string;
  ok: boolean;
  kept: boolean;
  seconds: number;
  opportunities: number | null;
  errors: number | null;
  score: number | null;
  result: unknown;
  speech?: unknown;
  report?: SessionReport | null;
}

type AttemptDbRow = { id: string; chapter_id: string; step_index: number; skill: string; at: string; ok: number; kept: number; seconds: number; opportunities: number | null; errors: number | null; score: number | null; result: string; speech: string | null; report: string | null };
const toAttempt = (r: AttemptDbRow): ChapterAttemptRow => ({
  id: r.id,
  chapterId: r.chapter_id,
  stepIndex: r.step_index,
  skill: r.skill,
  at: r.at,
  ok: Boolean(r.ok),
  kept: Boolean(r.kept),
  seconds: r.seconds,
  opportunities: r.opportunities,
  errors: r.errors,
  score: r.score,
  result: JSON.parse(r.result),
  speech: r.speech ? JSON.parse(r.speech) : null,
  report: r.report ? (JSON.parse(r.report) as SessionReport) : null,
});

export function insertChapterAttempt(a: Omit<ChapterAttemptRow, "id" | "at" | "kept" | "report">): string {
  const id = crypto.randomUUID();
  getDb()
    .prepare(
      "INSERT INTO chapter_attempts (id, chapter_id, step_index, skill, at, ok, kept, seconds, opportunities, errors, score, result, speech) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)",
    )
    .run(id, a.chapterId, a.stepIndex, a.skill, new Date().toISOString(), a.ok ? 1 : 0, a.seconds, a.opportunities, a.errors, a.score, JSON.stringify(a.result), a.speech ? JSON.stringify(a.speech) : null);
  return id;
}

export function setChapterAttemptReport(id: string, report: SessionReport) {
  getDb().prepare("UPDATE chapter_attempts SET report = ? WHERE id = ?").run(JSON.stringify(report), id);
}

export function getChapterAttempt(id: string): ChapterAttemptRow | null {
  const row = getDb().prepare("SELECT * FROM chapter_attempts WHERE id = ?").get(id) as AttemptDbRow | undefined;
  return row ? toAttempt(row) : null;
}

/** Marks the attempt the user moved on with; any earlier kept attempt at the same step is replaced. */
export function keepChapterAttempt(id: string) {
  const a = getChapterAttempt(id);
  if (!a) return;
  const d = getDb();
  d.prepare("UPDATE chapter_attempts SET kept = 0 WHERE chapter_id = ? AND step_index = ?").run(a.chapterId, a.stepIndex);
  d.prepare("UPDATE chapter_attempts SET kept = 1 WHERE id = ?").run(id);
}

export function listKeptChapterAttempts(): ChapterAttemptRow[] {
  return (getDb().prepare("SELECT * FROM chapter_attempts WHERE kept = 1 ORDER BY at ASC").all() as AttemptDbRow[]).map(toAttempt);
}

export function getChapterContentRow<T>(chapterId: string): T | null {
  const row = getDb().prepare("SELECT content FROM chapter_content WHERE chapter_id = ?").get(chapterId) as { content: string } | undefined;
  return row ? (JSON.parse(row.content) as T) : null;
}

export function saveChapterContentRow(chapterId: string, content: unknown) {
  getDb()
    .prepare("INSERT INTO chapter_content (chapter_id, created_at, content) VALUES (?, ?, ?) ON CONFLICT (chapter_id) DO UPDATE SET content = excluded.content, created_at = excluded.created_at")
    .run(chapterId, new Date().toISOString(), JSON.stringify(content));
}

// --- Spending ---------------------------------------------------------------------------------------

export interface UsageEvent {
  at: string;
  activity: string;
  service: string;
  purpose: string | null;
  units: Record<string, number>;
  cost: number;
  sessionId: string | null;
}

export function insertUsageEvent(e: UsageEvent) {
  getDb()
    .prepare("INSERT INTO usage_events (at, activity, service, purpose, units, cost, session_id) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(e.at, e.activity, e.service, e.purpose, JSON.stringify(e.units), e.cost, e.sessionId);
}

export async function listUsageEvents(since?: string): Promise<UsageEvent[]> {
  await connection();
  const rows = getDb()
    .prepare("SELECT * FROM usage_events WHERE at >= ? ORDER BY at DESC")
    .all(since ?? "") as { at: string; activity: string; service: string; purpose: string | null; units: string; cost: number; session_id: string | null }[];
  return rows.map((r) => ({ at: r.at, activity: r.activity, service: r.service, purpose: r.purpose, units: JSON.parse(r.units), cost: r.cost, sessionId: r.session_id }));
}
