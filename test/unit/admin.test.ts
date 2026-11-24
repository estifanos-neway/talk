import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { adminSnapshot, listUserIds, SOLO_USER } from "../../src/lib/admin/queries";

const NOW = new Date("2026-11-24T12:00:00.000Z");
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

/** The tables the dashboard reads, as db.ts creates them; `users` adds a user_id column and a users table. */
function makeDb(users = false) {
  const db = new DatabaseSync(":memory:");
  const uid = users ? ", user_id TEXT" : "";
  db.exec(`
    CREATE TABLE sessions (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, source TEXT NOT NULL, topic TEXT, status TEXT NOT NULL,
      error TEXT, duration_sec REAL, report TEXT, pending TEXT${uid});
    CREATE TABLE usage_events (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, activity TEXT NOT NULL, service TEXT NOT NULL,
      purpose TEXT, units TEXT NOT NULL, cost REAL NOT NULL, session_id TEXT${uid});
    CREATE TABLE drills (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, session_id TEXT, lesson_index INTEGER, text TEXT NOT NULL,
      score REAL NOT NULL, result TEXT NOT NULL${uid});
    CREATE TABLE chapter_attempts (id TEXT PRIMARY KEY, chapter_id TEXT NOT NULL, step_index INTEGER NOT NULL, skill TEXT NOT NULL,
      at TEXT NOT NULL, ok INTEGER NOT NULL, kept INTEGER NOT NULL DEFAULT 0, seconds REAL NOT NULL, opportunities REAL, errors REAL,
      score REAL, result TEXT NOT NULL, speech TEXT, report TEXT${uid});
    CREATE TABLE step_progress (chapter_id TEXT NOT NULL, step_index INTEGER NOT NULL, status TEXT NOT NULL, result TEXT, updated_at TEXT NOT NULL${uid});
    CREATE TABLE app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  if (users) db.exec("CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT)");
  return db;
}

function seed(db: DatabaseSync, user?: string) {
  const u = user ? [user] : [];
  const col = user ? ", user_id" : "";
  const q = user ? ", ?" : "";
  const p = user ?? "x";
  db.prepare(`INSERT INTO sessions (id, created_at, source, status, duration_sec${col}) VALUES (?, ?, 'meeting', 'done', 600${q})`).run(`${p}-s1`, ago(2), ...u);
  db.prepare(`INSERT INTO sessions (id, created_at, source, status, error${col}) VALUES (?, ?, 'dictation', 'failed', 'Azure timed out'${q})`).run(`${p}-s2`, ago(5), ...u);
  db.prepare(`INSERT INTO sessions (id, created_at, source, status${col}) VALUES (?, ?, 'practice', 'processing'${q})`).run(`${p}-s3`, ago(1), ...u);
  db.prepare(`INSERT INTO sessions (id, created_at, source, status${col}) VALUES (?, ?, 'practice', 'done'${q})`).run(`${p}-old`, ago(24 * 40), ...u);
  const ev = db.prepare(`INSERT INTO usage_events (at, activity, service, units, cost, session_id${col}) VALUES (?, ?, ?, ?, ?, ?${q})`);
  ev.run(ago(2), "analysis", "azure-pronunciation", JSON.stringify({ seconds: 600 }), 0.2, `${p}-s1`, ...u);
  ev.run(ago(2), "analysis", "llm", JSON.stringify({ input: 5000, output: 3000 }), 0.04, `${p}-s1`, ...u);
  ev.run(ago(30), "exercises", "llm", JSON.stringify({ input: 2000, output: 1000 }), 0.015, null, ...u);
  ev.run(ago(24 * 45), "analysis", "llm", JSON.stringify({ input: 1, output: 1 }), 9, null, ...u); // outside every window
  db.prepare(`INSERT INTO chapter_attempts (id, chapter_id, step_index, skill, at, ok, kept, seconds, result${col}) VALUES (?, 'c1', 0, 'grammar', ?, 1, 1, 12, '{}'${q})`).run(
    `${p}-a1`,
    ago(3),
    ...u,
  );
  db.prepare(`INSERT INTO drills (id, created_at, text, score, result${col}) VALUES (?, ?, 'hello', 80, '{}'${q})`).run(`${p}-d1`, ago(4), ...u);
}

describe("admin snapshot, one user", () => {
  const db = makeDb();
  seed(db);
  db.prepare("INSERT INTO app_state (key, value) VALUES ('desktop_last_seen', ?)").run(ago(1));
  // A recording stuck in processing for an hour.
  db.prepare("INSERT INTO sessions (id, created_at, source, status) VALUES ('stuck', ?, 'meeting', 'processing')").run(ago(1));
  const s = adminSnapshot(db, NOW);

  it("treats everything as one user", () => {
    expect(listUserIds(db)).toEqual([{ id: SOLO_USER, name: "You" }]);
    expect(s.multiUser).toBe(false);
    expect(s.users).toHaveLength(1);
    expect(s.users[0].recordings).toBe(2);
    expect(s.users[0].spend).toBeCloseTo(9.255);
  });

  it("adds up the tiles over the right windows", () => {
    expect(s.tiles.recordings7d).toBe(4);
    expect(s.tiles.practice7d).toBe(2);
    expect(s.tiles.spendMonth).toBeCloseTo(0.255);
    expect(s.tiles.problems7d).toBe(1 + 2); // one failed, two stuck (s3 and 'stuck' are both an hour old)
  });

  it("breaks down spend", () => {
    expect(s.spend.days).toHaveLength(30);
    expect(s.spend.days.at(-1)!.day).toBe("2026-11-24");
    expect(s.spend.total30d).toBeCloseTo(0.255);
    expect(s.spend.byService[0]).toMatchObject({ key: "azure-pronunciation", calls: 1 });
    expect(s.spend.perRecording).toBeCloseTo(0.24);
    expect(s.spend.azureMinutesMonth).toBe(10);
    expect(s.spend.topCalls[0].cost).toBe(0.2);
  });

  it("reports health", () => {
    expect(s.health.failed[0]).toMatchObject({ error: "Azure timed out" });
    expect(s.health.stuck.map((x) => x.id).sort()).toEqual(["stuck", "x-s3"]);
    expect(s.health.desktopLastSeen).toBe(ago(1));
    expect(s.activity.minutes7d).toBe(10);
    expect(s.activity.kept7d).toBe(1);
  });
});

describe("admin snapshot, many users", () => {
  const db = makeDb(true);
  db.exec("INSERT INTO users (id, email) VALUES ('u1', 'a@example.com'), ('u2', 'b@example.com'), ('u3', 'quiet@example.com')");
  seed(db, "u1");
  seed(db, "u2");

  it("lists every user, including ones with no activity", () => {
    const s = adminSnapshot(db, NOW);
    expect(s.multiUser).toBe(true);
    expect(s.users.map((u) => u.name).sort()).toEqual(["a@example.com", "b@example.com", "quiet@example.com"]);
    expect(s.users.find((u) => u.id === "u3")).toMatchObject({ recordings: 0, spend: 0, lastSeen: null });
    expect(s.tiles.recordings7d).toBe(6);
  });

  it("filters to one user", () => {
    const s = adminSnapshot(db, NOW, "u1");
    expect(s.users).toHaveLength(1);
    expect(s.tiles.recordings7d).toBe(3);
    expect(s.spend.total30d).toBeCloseTo(0.255);
  });
});
