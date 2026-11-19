import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { connection } from "next/server";
import type { SessionRecord, SessionReport, SessionSource, SessionStatus } from "./types";

/**
 * Phase 1 storage: one SQLite file via Node's built-in driver, so there's nothing to install or run.
 * Everything goes through the functions below, so moving to Postgres later only touches this file.
 */

let db: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (db) return db;
  const file = path.resolve(/*turbopackIgnore: true*/ process.env.DATABASE_PATH || "./data/talk.db");
  fs.mkdirSync(path.dirname(file), { recursive: true });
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
  `);
  return db;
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
    .prepare("UPDATE sessions SET status = 'done', error = NULL, report = ? WHERE id = ?")
    .run(JSON.stringify(report), id);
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
