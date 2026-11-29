#!/usr/bin/env node
// Copies the old app's SQLite database (talk.db) into PostgreSQL, all of it belonging to one user (the built-in
// "owner" by default; the owner's data moves into their account when TALK_OWNER_EMAIL first signs in). Then compares
// the row counts per table and fails if any differ.
//
// Copies only: the SQLite file is opened read-only and nothing in PostgreSQL is deleted or overwritten. Safe to
// re-run: rows that are already there are skipped. Audio is a separate step (scripts/move-audio-to-store.mjs).
//
// Usage: node scripts/move-sqlite-to-postgres.mjs [--dry-run] [path/to/talk.db]
// Env: DATABASE_URL; TALK_USER_ID (default "owner"); the file defaults to $TALK_DATA_DIR/talk.db (or ~/.talk/talk.db).
// Needs Node 22.5+ (node:sqlite). Run the migrations first.
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import postgres from "postgres";

const args = process.argv.slice(2);
const dry = args.includes("--dry-run");
const file = path.resolve(
  args.find((a) => !a.startsWith("--")) || path.join(process.env.TALK_DATA_DIR || path.join(os.homedir(), ".talk"), "talk.db"),
);
const userId = process.env.TALK_USER_ID || "owner";
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set.");
if (!fs.existsSync(file)) throw new Error(`No SQLite database at ${file}.`);

class DryRun extends Error {}
const json = (v) => (v == null ? null : JSON.parse(v));
const date = (v) => (v == null ? null : new Date(v));
const bool = (v) => v === 1 || v === "1" || v === true;

/**
 * Each old table, how its rows become new rows, and the columns that identify a row (with user_id) so a re-run skips
 * it. usage_events had its own counter; the new table numbers rows itself, so a row counts as there when one with the
 * same time, activity and service is.
 */
const TABLES = [
  {
    name: "sessions",
    key: ["id"],
    row: (r) => ({ id: r.id, created_at: date(r.created_at), source: r.source, topic: r.topic, status: r.status, error: r.error, duration_sec: r.duration_sec, report: json(r.report), pending: json(r.pending) }),
  },
  {
    name: "lesson_progress",
    key: ["session_id", "lesson_index"],
    row: (r) => ({ session_id: r.session_id, lesson_index: r.lesson_index, status: r.status, updated_at: date(r.updated_at) }),
  },
  {
    name: "drills",
    key: ["id"],
    row: (r) => ({ id: r.id, created_at: date(r.created_at), session_id: r.session_id, lesson_index: r.lesson_index, text: r.text, score: r.score, result: json(r.result) }),
  },
  { name: "app_state", key: ["key"], row: (r) => ({ key: r.key, value: r.value }) },
  {
    name: "voice_profile",
    key: [],
    row: (r) => ({ embedding: json(r.embedding), recordings: r.recordings, updated_at: date(r.updated_at) }),
  },
  {
    name: "observations",
    key: ["session_id", "skill"],
    row: (r) => ({ session_id: r.session_id, skill: r.skill, at: date(r.at), source: r.source, opportunities: r.opportunities, errors: r.errors, score: r.score, weight: r.weight, examples: json(r.examples), extractor_version: r.extractor_version }),
  },
  { name: "plans", key: ["version"], row: (r) => ({ version: r.version, created_at: date(r.created_at), plan: json(r.plan) }) },
  { name: "chapter_content", key: ["chapter_id"], row: (r) => ({ chapter_id: r.chapter_id, created_at: date(r.created_at), content: json(r.content) }) },
  {
    name: "step_progress",
    key: ["chapter_id", "step_index"],
    row: (r) => ({ chapter_id: r.chapter_id, step_index: r.step_index, status: r.status, result: json(r.result), updated_at: date(r.updated_at) }),
  },
  {
    name: "usage_events",
    key: ["at", "activity", "service"],
    row: (r) => ({ at: date(r.at), activity: r.activity, service: r.service, purpose: r.purpose, units: json(r.units), cost: r.cost, session_id: r.session_id }),
  },
  {
    name: "chapter_attempts",
    key: ["id"],
    row: (r) => ({ id: r.id, chapter_id: r.chapter_id, step_index: r.step_index, skill: r.skill, at: date(r.at), ok: bool(r.ok), kept: bool(r.kept), seconds: r.seconds, opportunities: r.opportunities, errors: r.errors, score: r.score, result: json(r.result), speech: json(r.speech), report: json(r.report) }),
  },
  { name: "moment_practice", key: ["session_id", "moment_index"], row: (r) => ({ session_id: r.session_id, moment_index: r.moment_index, at: date(r.at) }) },
];

const lite = new DatabaseSync(file, { readOnly: true });
const present = new Set(lite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });

const report = [];
try {
  const [owner] = await sql`SELECT id FROM "user" WHERE id = ${userId}`;
  if (!owner) throw new Error(`User "${userId}" does not exist in PostgreSQL (run the migrations, or check TALK_USER_ID).`);

  await sql.begin(async (tx) => {
    for (const table of TABLES) {
      if (!present.has(table.name)) {
        report.push({ table: table.name, old: 0, added: 0, skipped: 0, now: null });
        continue;
      }
      const rows = lite.prepare(`SELECT * FROM "${table.name}"`).all().map((r) => ({ user_id: userId, ...table.row(r) }));
      let added = 0;
      for (const row of rows) {
        const match = [sql`user_id = ${userId}`, ...table.key.map((k) => sql`${sql(k)} = ${row[k]}`)].reduce((a, b) => sql`${a} AND ${b}`);
        const [there] = await tx`SELECT 1 FROM ${sql(table.name)} WHERE ${match} LIMIT 1`;
        if (there) continue;
        await tx`INSERT INTO ${sql(table.name)} ${sql(row)}`;
        added++;
      }
      const [{ n }] = await tx`SELECT count(*)::int AS n FROM ${sql(table.name)} WHERE user_id = ${userId}`;
      report.push({ table: table.name, old: rows.length, added, skipped: rows.length - added, now: n });
    }
    if (dry) throw new DryRun();
  });
} catch (err) {
  if (!(err instanceof DryRun)) throw err;
} finally {
  await sql.end({ timeout: 5 });
}

const bad = report.filter((r) => r.now != null && r.now < r.old);
console.table(report);
console.log(
  `${dry ? "Dry run (nothing saved): would add" : "Added"} ${report.reduce((s, r) => s + r.added, 0)} row(s) for user "${userId}" from ${file}. ` +
    (bad.length ? `Counts short in: ${bad.map((r) => r.table).join(", ")}.` : "Every table has at least the old count."),
);
if (bad.length) process.exitCode = 1;

