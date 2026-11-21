import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { connection } from "next/server";
import { dataPath, legacyDataPath } from "./paths";
import type { SessionRecord, SessionReport, SessionSource, SessionStatus } from "./types";

/**
 * Phase 1 storage: one SQLite file via Node's built-in driver, so there's nothing to install or run.
 * Everything goes through the functions below, so moving to Postgres later only touches this file.
 */

let db: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (db) return db;
  const file = process.env.DATABASE_PATH ? path.resolve(/*turbopackIgnore: true*/ process.env.DATABASE_PATH) : dataPath("talk.db");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!process.env.DATABASE_PATH) migrateLegacyDatabase(file);
  db = new DatabaseSync(file);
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
  // Added after the first release: speaker-picking data for uploaded recordings.
  const columns = (db.prepare("PRAGMA table_info(sessions)").all() as { name: string }[]).map((c) => c.name);
  if (!columns.includes("pending")) db.exec("ALTER TABLE sessions ADD COLUMN pending TEXT");
  return db;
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
