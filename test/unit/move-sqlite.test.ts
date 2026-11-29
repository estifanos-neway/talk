import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * scripts/move-sqlite-to-postgres.mjs against a real PostgreSQL: an old-style talk.db goes in, the app reads the rows
 * back for the built-in user, and a second run adds nothing. Needs DATABASE_URL; skipped without it.
 */
const BASE = process.env.DATABASE_URL;
const scratch = `talk_move_${process.pid}_${Date.now()}`;
const urlFor = (db: string) => {
  const u = new URL(BASE!);
  u.pathname = `/${db}`;
  return u.toString();
};
const script = path.join(__dirname, "../../scripts/move-sqlite-to-postgres.mjs");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "talk-move-"));
const file = path.join(dir, "talk.db");

/** The old app's tables, as its SQLite code created them (only the ones this test fills, plus one it leaves empty). */
function oldDatabase() {
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE sessions (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, source TEXT NOT NULL, topic TEXT, status TEXT NOT NULL,
      error TEXT, duration_sec REAL, report TEXT, pending TEXT);
    CREATE TABLE voice_profile (id INTEGER PRIMARY KEY CHECK (id = 1), embedding TEXT NOT NULL, recordings INTEGER NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE usage_events (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, activity TEXT NOT NULL, service TEXT NOT NULL,
      purpose TEXT, units TEXT NOT NULL, cost REAL NOT NULL, session_id TEXT);
    CREATE TABLE chapter_attempts (id TEXT PRIMARY KEY, chapter_id TEXT NOT NULL, step_index INTEGER NOT NULL, skill TEXT NOT NULL,
      at TEXT NOT NULL, ok INTEGER NOT NULL, kept INTEGER NOT NULL DEFAULT 0, seconds REAL NOT NULL, opportunities REAL, errors REAL,
      score REAL, result TEXT NOT NULL, speech TEXT, report TEXT);
    CREATE TABLE drills (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, session_id TEXT, lesson_index INTEGER, text TEXT NOT NULL,
      score REAL NOT NULL, result TEXT NOT NULL);
  `);
  db.prepare("INSERT INTO sessions VALUES (?, ?, 'practice', 'Intro', 'done', NULL, 31.5, ?, NULL)").run("s1", "2026-11-19T19:19:39.810Z", JSON.stringify({ summary: "ok" }));
  db.prepare("INSERT INTO sessions VALUES ('s2', '2026-11-20T08:00:00.000Z', 'practice', NULL, 'failed', 'Too short', 4, NULL, NULL)").run();
  db.prepare("INSERT INTO voice_profile VALUES (1, ?, 3, '2026-11-24T08:30:51.246Z')").run(JSON.stringify([0.25, -0.5, 1]));
  db.prepare("INSERT INTO app_state VALUES ('recordings_seen_at', '2026-11-26T20:31:27.815Z')").run();
  db.prepare("INSERT INTO usage_events (at, activity, service, purpose, units, cost, session_id) VALUES ('2026-11-23T09:16:48.456Z', 'analysis', 'openai', NULL, ?, 0.01, 's1')").run(JSON.stringify({ input: 352 }));
  db.prepare("INSERT INTO chapter_attempts VALUES ('a1', 'c1', 0, 'fluency', '2026-11-23T09:20:00.000Z', 1, 1, 12.5, 2, 0, 80, ?, NULL, NULL)").run(JSON.stringify({ ok: true }));
  db.close();
}

const run = () => execFileSync(process.execPath, [script, file], { env: { ...process.env, DATABASE_URL: urlFor(scratch) }, encoding: "utf8", stdio: "pipe" });

describe.skipIf(!BASE)("moving the old SQLite data into PostgreSQL", () => {
  let admin: postgres.Sql;
  let sql: postgres.Sql;

  beforeAll(async () => {
    oldDatabase();
    admin = postgres(BASE!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${scratch}"`);
    sql = postgres(urlFor(scratch), { max: 1, onnotice: () => {} });
    await migrate(drizzle(sql), { migrationsFolder: path.join(__dirname, "../../drizzle") });
  });

  afterAll(async () => {
    await sql?.end();
    await admin.unsafe(`DROP DATABASE IF EXISTS "${scratch}" WITH (FORCE)`);
    await admin.end();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("copies every row to the built-in user, with JSON, times and flags intact", async () => {
    expect(run()).toContain("Added 6 row(s)");
    const sessions = await sql`SELECT id, user_id, created_at, report, status FROM sessions ORDER BY id`;
    expect(sessions.map((s) => [s.id, s.user_id, s.status])).toEqual([["s1", "owner", "done"], ["s2", "owner", "failed"]]);
    expect(sessions[0].report).toEqual({ summary: "ok" });
    expect(new Date(sessions[0].created_at).toISOString()).toBe("2026-11-19T19:19:39.810Z");
    const [voice] = await sql`SELECT embedding FROM voice_profile WHERE user_id = 'owner'`;
    expect(voice.embedding).toEqual([0.25, -0.5, 1]);
    const [attempt] = await sql`SELECT ok, kept, result FROM chapter_attempts WHERE id = 'a1'`;
    expect(attempt).toMatchObject({ ok: true, kept: true, result: { ok: true } });
    const [usage] = await sql`SELECT units, user_id FROM usage_events`;
    expect(usage).toMatchObject({ units: { input: 352 }, user_id: "owner" });
  });

  it("adds nothing the second time and leaves the old file as it was", async () => {
    const before = fs.statSync(file).mtimeMs;
    expect(run()).toContain("Added 0 row(s)");
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM usage_events`;
    expect(n).toBe(1);
    expect(fs.statSync(file).mtimeMs).toBe(before);
  });
});
