import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sampleReport } from "./helpers";

/**
 * The storage layer against a real PostgreSQL: migrations build the database from empty, data round-trips, and one
 * user can never read or change another's rows. Needs DATABASE_URL (CI sets it); skipped without it. Runs in its own
 * scratch database, created and dropped here, so it never touches the database DATABASE_URL points at.
 */
const BASE = process.env.DATABASE_URL;
const scratch = `talk_test_${process.pid}_${Date.now()}`;
const urlFor = (db: string) => {
  const u = new URL(BASE!);
  u.pathname = `/${db}`;
  return u.toString();
};

type Db = typeof import("../../src/lib/db");
let db: Db;
let admin: postgres.Sql;
const A = "user-a";
const B = "user-b";

describe.skipIf(!BASE)("database on PostgreSQL", () => {
  beforeAll(async () => {
    admin = postgres(BASE!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${scratch}"`);
    const sql = postgres(urlFor(scratch), { max: 1, onnotice: () => {} });
    await migrate(drizzle(sql), { migrationsFolder: path.join(__dirname, "../../drizzle") });
    await sql`INSERT INTO "user" (id, name, email) VALUES (${A}, 'A', 'a@example.test'), (${B}, 'B', 'b@example.test')`;
    await sql.end();
    process.env.DATABASE_URL = urlFor(scratch);
    db = await import("../../src/lib/db");
  });

  afterAll(async () => {
    await db?.closeDb();
    process.env.DATABASE_URL = BASE;
    await admin.unsafe(`DROP DATABASE IF EXISTS "${scratch}" WITH (FORCE)`);
    await admin.end();
  });

  it("creates the built-in user in the migrations", async () => {
    const sql = postgres(urlFor(scratch), { max: 1 });
    const rows = await sql`SELECT id FROM "user" WHERE id = 'owner'`;
    await sql.end();
    expect(rows.length).toBe(1);
  });

  it("stores a recording and its analysis, and rebuilds skill evidence from it", async () => {
    const id = await db.createSession(A, { source: "meeting", topic: "Weekly sync", durationSec: 61 });
    expect((await db.getSession(A, id))?.status).toBe("processing");
    await db.completeSession(A, id, sampleReport());
    const s = await db.getSession(A, id);
    expect(s).toMatchObject({ id, status: "done", topic: "Weekly sync", durationSec: 61 });
    expect(s?.report?.coach.estimatedLevel).toBe("B2");
    expect(new Date(s!.createdAt).toISOString()).toBe(s!.createdAt);
    const obs = await db.listObservations(A);
    expect(obs.length).toBeGreaterThan(3);
    expect(obs.every((o) => o.sessionId === id && o.seconds === 61)).toBe(true);
  });

  it("keeps every user's data to themselves", async () => {
    // Everything A has: a finished recording, a lesson, a drill, a voice, state, a plan, chapter work, spending.
    const sid = (await db.listSessions(A))[0].id;
    await db.setLessonStatus(A, sid, 0, "done");
    await db.saveDrill(A, { sessionId: sid, lessonIndex: 0, text: "Think this through", score: 80, result: { words: [] } });
    await db.saveVoiceProfile(A, [0.1, 0.2], 1);
    await db.setAppState(A, "k", "a-value");
    await db.savePlan(A, { version: 1, createdAt: new Date().toISOString(), chapters: [] } as never);
    await db.saveStepProgress(A, "ch1", 0, { ok: true });
    await db.markMomentPractised(A, sid, 2);
    await db.saveChapterContentRow(A, "ch1", { version: 1 });
    const attempt = await db.insertChapterAttempt(A, {
      chapterId: "ch1",
      stepIndex: 1,
      skill: "flu.fillers",
      ok: true,
      seconds: 20,
      opportunities: 10,
      errors: 1,
      score: null,
      result: { ok: true },
      speech: null,
    });
    await db.keepChapterAttempt(A, attempt);
    await db.insertUsageEvent(A, { at: new Date().toISOString(), activity: "analysis", service: "azure-speech", purpose: null, units: { seconds: 60 }, cost: 0.02, sessionId: sid });

    // B sees none of it...
    expect(await db.listSessions(B)).toEqual([]);
    expect(await db.getSession(B, sid)).toBeNull();
    expect(await db.getPending(B, sid)).toBeNull();
    expect((await db.getLessonStatuses(B)).size).toBe(0);
    expect(await db.listDrills(B)).toEqual([]);
    expect(await db.getVoiceProfile(B)).toBeNull();
    expect(await db.getAppState(B, "k")).toBeNull();
    expect(await db.latestPlan(B)).toBeNull();
    expect(await db.listStepProgress(B)).toEqual([]);
    expect((await db.listPractisedMoments(B)).size).toBe(0);
    expect(await db.getChapterContentRow(B, "ch1")).toBeNull();
    expect(await db.getChapterAttempt(B, attempt)).toBeNull();
    expect(await db.listKeptChapterAttempts(B)).toEqual([]);
    expect(await db.listObservations(B)).toEqual([]);
    expect(await db.listUsageEvents(B)).toEqual([]);

    // ...and can't change it by guessing ids.
    await db.failSession(B, sid, "not yours");
    await db.markProcessing(B, sid);
    await db.awaitSpeakerChoice(B, sid, { speakers: [] });
    await db.completeSession(B, sid, sampleReport({ model: "hijacked" }));
    await db.setChapterAttemptReport(B, attempt, sampleReport());
    await db.keepChapterAttempt(B, attempt);
    await db.deleteVoiceProfile(B);
    await db.recordObservations(B, sid);
    const s = await db.getSession(A, sid);
    expect(s).toMatchObject({ status: "done", error: null });
    expect(s?.report?.model).toBe("test");
    expect((await db.getChapterAttempt(A, attempt))?.report).toBeNull();
    expect(await db.getVoiceProfile(A)).not.toBeNull();
    expect((await db.listObservations(A)).length).toBeGreaterThan(3);

    // The same keys for B are B's own rows, side by side with A's.
    await db.setAppState(B, "k", "b-value");
    await db.saveStepProgress(B, "ch1", 0, { ok: false });
    expect(await db.getAppState(A, "k")).toBe("a-value");
    expect(await db.getAppState(B, "k")).toBe("b-value");
    expect((await db.listStepProgress(A, "ch1"))[0].result).toEqual({ ok: true });
  });

  it("keeps one kept try per step and counts it as evidence", async () => {
    const base = { chapterId: "ch2", stepIndex: 0, skill: "flu.fillers", seconds: 30, opportunities: 20, errors: 2, score: null, result: {}, speech: null };
    const first = await db.insertChapterAttempt(A, { ...base, ok: false });
    const second = await db.insertChapterAttempt(A, { ...base, ok: true });
    await db.keepChapterAttempt(A, first);
    await db.keepChapterAttempt(A, second);
    const kept = (await db.listKeptChapterAttempts(A)).filter((a) => a.chapterId === "ch2");
    expect(kept.map((a) => a.id)).toEqual([second]);
    expect((await db.listObservations(A)).some((o) => o.sessionId === "chapter:ch2" && o.source === "chapter")).toBe(true);
  });

  it("keeps one path version when two requests build it at once", async () => {
    const plan = (n: number) => ({ version: 7, createdAt: new Date().toISOString(), chapters: [], reason: `build ${n}` }) as never;
    const [x, y] = await Promise.all([db.savePlan(B, plan(1)), db.savePlan(B, plan(2))]);
    expect((x as { reason: string }).reason).toBe((y as { reason: string }).reason);
    expect(((await db.latestPlan(B)) as { reason: string } | null)?.reason).toBe((x as { reason: string }).reason);
  });

  it("counts lesson steps once a day and recorded talks, but not meetings, towards the daily goal", async () => {
    const before = (await db.listPractice(B, new Date(0))).length;
    await db.logPractice(B, "step:ch1:0:2026-11-25", 0.5, "step");
    await db.logPractice(B, "step:ch1:0:2026-11-25", 0.5, "step");
    await db.logPractice(B, "step:ch1:1:2026-11-25", 1, "step");
    const talk = await db.createSession(B, { source: "practice", topic: null, durationSec: 120 });
    await db.completeSession(B, talk, sampleReport());
    const meeting = await db.createSession(B, { source: "meeting", topic: null, durationSec: 1800 });
    await db.completeSession(B, meeting, sampleReport());
    const entries = (await db.listPractice(B, new Date(0))).slice(before);
    expect(entries.filter((e) => e.kind === "step").map((e) => e.minutes).sort()).toEqual([0.5, 1]);
    expect(entries.filter((e) => e.kind === "talk").map((e) => e.minutes)).toEqual([2]);
    expect(await db.listPractice(A, new Date(0))).toEqual([]);
    // A guest's minutes move into the account they create.
    await db.logPractice(A, "step:ch9:0:2026-11-25", 1, "step");
    await db.moveUserData(A, B);
    expect((await db.listPractice(B, new Date(0))).some((e) => e.minutes === 1 && e.kind === "step")).toBe(true);
    await db.moveUserData(B, A);
  });

  it("removes a person's data with their account, and keeps spending totals without them", async () => {
    const sql = postgres(urlFor(scratch), { max: 1 });
    await sql`DELETE FROM "user" WHERE id = ${A}`;
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM sessions WHERE user_id = ${A}`;
    const [{ spent }] = await sql`SELECT count(*)::int AS spent FROM usage_events WHERE user_id IS NULL`;
    await sql.end();
    expect(n).toBe(0);
    expect(spent).toBe(1);
  });
});
