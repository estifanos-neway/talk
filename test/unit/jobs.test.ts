import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { PgBoss } from "pg-boss";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { forkExecutor, type Executor, type Outcome } from "@/lib/jobs/worker";
import { sampleReport } from "./helpers";

/**
 * The background worker against a real PostgreSQL and pg-boss: jobs wait in order and run one at a time, failures on
 * our side are retried, recording problems and time-outs fail with words a learner can read, a worker that dies
 * mid-job loses nothing, and the clean-up settles what's left behind. Needs DATABASE_URL; skipped without it.
 * The analysis itself is replaced by a fake (each real one costs money); the child-process runner is tested with a
 * stand-in script.
 */

const fake = path.join(__dirname, "fixtures/fake-child.mjs");
const never = new AbortController().signal;

describe("child-process runner", () => {
  const run = forkExecutor(fake, []);
  const job = (mode: string) => ({ userId: "u", jobId: mode });

  it("reports success, a recording problem, and a crash", async () => {
    expect(await run(job("ok"), 10, never)).toEqual({ ok: true });
    expect(await run(job("learner"), 10, never)).toEqual({ ok: false, learner: true, message: "No speech from you was detected." });
    expect(await run(job("crash"), 10, never)).toMatchObject({ ok: false, learner: false, message: expect.stringContaining("exit 3") });
  });

  it("kills a try that runs past its time limit", async () => {
    const t = Date.now();
    expect(await run(job("hang"), 1, never)).toMatchObject({ ok: false, timedOut: true });
    expect(Date.now() - t).toBeLessThan(5000);
  });

  it("kills a try when the worker loses the job", async () => {
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 200);
    expect(await run(job("hang"), 60, ac.signal)).toMatchObject({ ok: false, learner: false, message: expect.stringContaining("lost this job") });
  });
});

const BASE = process.env.DATABASE_URL;
const scratch = `talk_jobs_${process.pid}_${Date.now()}`;
const urlFor = (db: string) => {
  const u = new URL(BASE!);
  u.pathname = `/${db}`;
  return u.toString();
};
const A = "user-a";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "talk-jobs-"));
/** 16 kHz mono 16-bit samples as a WAV file. */
const wav = (pcm: Buffer) => {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(16000, 24);
  h.writeUInt32LE(32000, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
};
const second = (n = 1) => Buffer.alloc(32000 * n); // n seconds of silent 16 kHz audio

type Mods = {
  db: typeof import("@/lib/db");
  enqueue: typeof import("@/lib/jobs/enqueue");
  boss: typeof import("@/lib/jobs/boss");
  worker: typeof import("@/lib/jobs/worker");
  cleanup: typeof import("@/lib/jobs/cleanup");
  storage: typeof import("@/lib/storage");
  errors: typeof import("@/lib/jobs/errors");
};
let m: Mods;
let sql: postgres.Sql;

const until = async (check: () => Promise<boolean>, ms = 30_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Timed out waiting.");
};

async function startWorker(execute: Executor) {
  const boss = new PgBoss({ ...m.boss.bossOptions("worker"), superviseIntervalSeconds: 1, monitorIntervalSeconds: 2 });
  boss.on("error", () => {});
  await boss.start();
  await m.worker.startWorking(boss, execute, async () => {}, { pollingIntervalSeconds: 0.5 });
  return boss;
}

async function newRecording(seconds = 1) {
  const id = await m.db.createSession(A, { source: "practice", topic: null, durationSec: seconds });
  const jobId = await m.enqueue.enqueueRecording(A, id, { source: "practice", topic: null, mic: { pcm: second(seconds), durationSec: seconds }, others: null });
  return { id, jobId };
}

/** A fake analysis: finishes the recording like the real one does. */
const finish = async (jobId: string): Promise<Outcome> => {
  const job = await m.db.getAnalysisJob(A, jobId);
  await m.db.completeSession(A, job!.sessionId!, sampleReport());
  return { ok: true };
};

describe.skipIf(!BASE)("background worker on PostgreSQL", () => {
  beforeAll(async () => {
    const admin = postgres(BASE!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${scratch}"`);
    await admin.end();
    sql = postgres(urlFor(scratch), { max: 1, onnotice: () => {} });
    await migrate(drizzle(sql), { migrationsFolder: path.join(__dirname, "../../drizzle") });
    await sql`INSERT INTO "user" (id, name, email) VALUES (${A}, 'A', 'a@example.test')`;
    Object.assign(process.env, { DATABASE_URL: urlFor(scratch), TALK_DATA_DIR: tmp, JOB_RETRY_DELAY_SEC: "1", JOB_HEARTBEAT_SEC: "10" });
    delete process.env.S3_ENDPOINT;
    m = {
      db: await import("@/lib/db"),
      enqueue: await import("@/lib/jobs/enqueue"),
      boss: await import("@/lib/jobs/boss"),
      worker: await import("@/lib/jobs/worker"),
      cleanup: await import("@/lib/jobs/cleanup"),
      storage: await import("@/lib/storage"),
      errors: await import("@/lib/jobs/errors"),
    };
  });

  afterAll(async () => {
    await m?.boss.stopSiteBoss();
    await m?.db.closeDb();
    await sql?.end();
    process.env.DATABASE_URL = BASE;
    const admin = postgres(BASE!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`DROP DATABASE IF EXISTS "${scratch}" WITH (FORCE)`);
    await admin.end();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("installs pg-boss through the migrations, at the version the package expects", async () => {
    // migrate is off: start() refuses a schema that doesn't match. After bumping pg-boss, add a migration
    // with `node scripts/pgboss-sql.mjs --from <old version>` (see that script).
    const boss = new PgBoss(m.boss.bossOptions("worker"));
    await boss.start();
    expect(await boss.schemaVersion()).toBeGreaterThan(0);
    await boss.stop({ graceful: false });
  });

  it("with 10 recordings at once: says honestly where each waits, runs them in order, three at a time, and all finish", async () => {
    const recs: { id: string; jobId: string }[] = [];
    for (let i = 0; i < 10; i++) recs.push(await newRecording(30));

    // Before anything runs: the n-th recording has n ahead of it, and a wait that grows with its place.
    const waits = await Promise.all(recs.map((r) => m.enqueue.analysisStatus(A, r.id)));
    expect(waits.map((w) => w!.wait!.ahead)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(waits.every((w) => w!.peaks!.length > 0)).toBe(true);
    const starts = waits.map((w) => w!.wait!.startsInSec);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(waits[9]!.wait!.doneInSec).toBeLessThan(3 * 60); // three at a time: a few minutes at most, even last in line
    expect(waits[3]!.wait!.startsInSec).toBeGreaterThan(0); // the fourth waits for a free slot
    expect(waits[2]!.wait!.startsInSec).toBe(0);

    let running = 0;
    let most = 0;
    const order: string[] = [];
    const boss = await startWorker(async ({ jobId }) => {
      running++;
      most = Math.max(most, running);
      order.push(jobId);
      await new Promise((r) => setTimeout(r, 150));
      const out = await finish(jobId);
      running--;
      return out;
    });
    try {
      await until(async () => (await Promise.all(recs.map((r) => m.db.getSession(A, r.id)))).every((s) => s?.status === "done"));
    } finally {
      await boss.stop({ graceful: false });
    }
    expect(most).toBe(3);
    // Taken from the line in order: three workers race for each free slot, so a job starts at most two places off.
    expect([...order].sort()).toEqual(recs.map((r) => r.jobId).sort());
    recs.forEach((r, i) => expect(Math.abs(order.indexOf(r.jobId) - i)).toBeLessThanOrEqual(2));
    for (const r of recs) {
      const job = await m.db.getAnalysisJob(A, r.jobId);
      expect(job).toMatchObject({ status: "done", attempts: 1 });
      expect(job!.startedAt!.getTime()).toBeGreaterThanOrEqual(job!.queuedAt.getTime());
      expect(job!.finishedAt!.getTime()).toBeGreaterThanOrEqual(job!.startedAt!.getTime());
      // The audio is gone once the analysis is done.
      expect(await m.storage.store().list(m.storage.queuedAudioPrefix(A, r.id))).toEqual([]);
      expect(await m.enqueue.analysisStatus(A, r.id)).toMatchObject({ wait: null });
    }
  }, 60_000);

  it("puts a short recording ahead of a long meeting that was queued first", async () => {
    process.env.ANALYSIS_CONCURRENCY = "1";
    try {
      const long = await newRecording(20 * 60);
      const short = await newRecording(30);
      // The waiting screen agrees with the line: the short one is next.
      expect((await m.enqueue.analysisStatus(A, short.id))!.wait).toMatchObject({ ahead: 0, startsInSec: 0 });
      expect((await m.enqueue.analysisStatus(A, long.id))!.wait!.ahead).toBe(1);
      const order: string[] = [];
      const boss = await startWorker(async ({ jobId }) => {
        order.push(jobId);
        return finish(jobId);
      });
      try {
        await until(async () => order.length === 2 && (await m.db.getSession(A, long.id))?.status === "done");
      } finally {
        await boss.stop({ graceful: false });
      }
      expect(order).toEqual([short.jobId, long.jobId]);
    } finally {
      delete process.env.ANALYSIS_CONCURRENCY;
    }
  }, 60_000);

  it("holds a call recording for its hour: not in line, not run, and removing it takes it off the queue with its audio", async () => {
    const meeting = async (holdSec: number) => {
      const id = await m.db.createSession(A, { source: "meeting", topic: "Weekly call", durationSec: 30 });
      const jobId = await m.enqueue.enqueueRecording(A, id, { source: "meeting", topic: "Weekly call", mic: { pcm: second(30), durationSec: 30 }, others: { pcm: second(30), durationSec: 30 }, holdSec });
      return { id, jobId };
    };
    const held = await meeting(3600);
    const later = await meeting(2);
    const practice = await newRecording(30);

    // Held: says when checking starts, and doesn't stand in line ahead of anyone.
    const status = await m.enqueue.analysisStatus(A, held.id);
    expect(status!.wait).toMatchObject({ state: "held", ahead: 0 });
    expect(status!.wait!.startsInSec).toBeGreaterThan(3590);
    expect(status!.wait!.doneInSec).toBeGreaterThan(status!.wait!.startsInSec);
    expect((await m.enqueue.analysisStatus(A, practice.id))!.wait).toMatchObject({ state: "queued", ahead: 0, startsInSec: 0 });
    expect([...(await m.db.heldSessions(A)).keys()].sort()).toEqual([held.id, later.id].sort());

    const ran: string[] = [];
    const boss = await startWorker(async ({ jobId }) => {
      ran.push(jobId);
      return finish(jobId);
    });
    try {
      // The practice recording goes at once; the 2-second hold starts once it's over; the hour's hold doesn't.
      await until(async () => (await m.db.getSession(A, practice.id))?.status === "done");
      expect(ran).not.toContain(later.jobId);
      await until(async () => (await m.db.getSession(A, later.id))?.status === "done", 20_000);
      expect(ran).not.toContain(held.jobId);
      expect((await m.db.getSession(A, held.id))?.status).toBe("processing");

      // Removed during its hour: off the queue, its job forgotten, its audio gone, so it is never checked.
      expect((await m.storage.store().list(m.storage.queuedAudioPrefix(A, held.id))).length).toBe(2);
      await m.enqueue.removeSessionJobs(A, held.id);
      await m.db.deleteSession(A, held.id);
      expect(await m.db.getAnalysisJob(A, held.jobId)).toBeNull();
      expect(await sql`SELECT 1 FROM pgboss.job WHERE id::text = ${held.jobId}`).toHaveLength(0);
      expect(await m.storage.store().list(m.storage.queuedAudioPrefix(A, held.id))).toEqual([]);
      expect(await m.db.getSession(A, held.id)).toBeNull();
    } finally {
      await boss.stop({ graceful: false });
    }
    expect(ran).not.toContain(held.jobId);
  }, 60_000);

  it("keeps a desktop upload once when its answer was lost and the app sends it again, also while the first is still arriving", async () => {
    const { POST } = await import("@/app/api/sessions/route");
    const { createDesktopKey } = await import("@/lib/accounts/desktop");
    const { token } = await createDesktopKey(A, "Test computer");
    const clip = (level: number) => new Blob([new Uint8Array(wav(Buffer.alloc(32000 * 5, level)))], { type: "audio/wav" });
    const send = async (level: number, extra: Record<string, string> = {}) => {
      const body = new FormData();
      body.append("audio", clip(level), "mic.wav");
      body.append("others", clip(level + 1), "others.wav");
      body.append("source", "meeting");
      for (const [k, v] of Object.entries(extra)) body.append(k, v);
      const res = await POST(new Request("http://localhost/api/sessions", { method: "POST", headers: { authorization: `Bearer ${token}` }, body }) as never);
      return { status: res.status, ...((await res.json()) as { id: string; startsAt?: string }) };
    };
    const count = async () => (await sql`SELECT count(*)::int AS n FROM sessions WHERE user_id = ${A}`)[0].n as number;
    const before = await count();

    // Sent again later: the first one's answer, with the same end of its hour.
    const first = await send(1);
    expect(first.status).toBe(202);
    const again = await send(1);
    expect(again.id).toBe(first.id);
    expect(Math.abs(Date.parse(again.startsAt!) - Date.parse(first.startsAt!))).toBeLessThan(5000);
    expect(await count()).toBe(before + 1);

    // Sent again while the first is still being read: one is kept, with one job and one copy of the audio.
    const both = await Promise.all([send(3), send(3), send(3)]);
    expect(new Set(both.map((r) => r.id)).size).toBe(1);
    expect(await count()).toBe(before + 2);
    expect(await sql`SELECT 1 FROM analysis_jobs WHERE session_id = ${both[0].id}`).toHaveLength(1);
    expect((await m.storage.store().list(`users/${A}/queue/`)).filter((o) => JSON.stringify(o).includes(both[0].id))).toHaveLength(2);

    // Another recording is its own, and test scripts may send the same clip on purpose.
    expect((await send(5)).id).not.toBe(first.id);
    expect((await send(1, { start: "now" })).id).not.toBe(first.id);

    // A first try that never got queued doesn't stop the next one.
    const lost = await m.db.createSession(A, { source: "meeting", topic: null, durationSec: 5 });
    const mic = { pcm: second(5), durationSec: 5 };
    await expect(m.db.createAnalysisJob(A, { id: "lost", kind: "recording", queue: "analysis", sessionId: lost, input: {}, uploadKey: "k1" }, async () => { throw new Error("queue down"); })).rejects.toThrow();
    expect(await m.db.findUploadedSession(A, "k1")).toBeNull();
    await m.enqueue.enqueueRecording(A, lost, { source: "meeting", topic: null, mic, others: null, uploadKey: "k1", holdSec: 3600 });
    expect(await m.db.findUploadedSession(A, "k1")).toBe(lost);

    for (const [id] of await m.db.heldSessions(A)) {
      await m.enqueue.removeSessionJobs(A, id);
      await m.db.deleteSession(A, id);
    }
    await sql`DELETE FROM pgboss.job WHERE state = 'created'`;
    await sql`DELETE FROM analysis_jobs WHERE status = 'queued'`;
  }, 60_000);

  it("sends a burst of account emails one at a time, a little apart, and tries a refused one again", async () => {
    process.env.EMAIL_GAP_MS = "50";
    const sent: { to: string; at: number }[] = [];
    let busy = 0;
    let most = 0;
    let refused = false;
    const boss = new PgBoss({ ...m.boss.bossOptions("worker"), superviseIntervalSeconds: 1, monitorIntervalSeconds: 2 });
    boss.on("error", () => {});
    await boss.start();
    await m.worker.startWorking(boss, async () => ({ ok: true }), async () => {}, {
      pollingIntervalSeconds: 0.5,
      sendEmail: async (e) => {
        busy++;
        most = Math.max(most, busy);
        await new Promise((r) => setTimeout(r, 20));
        busy--;
        // Resend refuses the third email once (429 after its own retries): the queue tries it again later.
        if (e.to === "p2@example.test" && !refused) {
          refused = true;
          throw new Error("HTTP 429");
        }
        sent.push({ to: e.to, at: Date.now() });
      },
    });
    try {
      for (let i = 0; i < 6; i++) await m.enqueue.enqueueEmail({ to: `p${i}@example.test`, subject: "Check your email", text: "x" });
      await until(async () => sent.length === 6, 45_000);
    } finally {
      await boss.stop({ graceful: false });
      delete process.env.EMAIL_GAP_MS;
    }
    expect(most).toBe(1);
    expect(new Set(sent.map((s) => s.to)).size).toBe(6);
    for (let i = 1; i < sent.length; i++) expect(sent[i].at - sent[i - 1].at).toBeGreaterThanOrEqual(50);
  }, 60_000);

  it("tries again after a failure on our side, and the second try succeeds", async () => {
    const r = await newRecording();
    let tries = 0;
    const boss = await startWorker(async ({ jobId }) => (++tries === 1 ? { ok: false, learner: false, message: "Azure: 503" } : finish(jobId)));
    try {
      await until(async () => (await m.db.getSession(A, r.id))?.status === "done");
    } finally {
      await boss.stop({ graceful: false });
    }
    expect(await m.db.getAnalysisJob(A, r.jobId)).toMatchObject({ status: "done", attempts: 2, detail: "Azure: 503" });
  });

  it("fails a recording problem at once, with the learner's message", async () => {
    const r = await newRecording();
    const boss = await startWorker(async () => ({ ok: false, learner: true, message: "No speech from you was detected." }));
    try {
      await until(async () => (await m.db.getSession(A, r.id))?.status === "failed");
    } finally {
      await boss.stop({ graceful: false });
    }
    expect(await m.db.getSession(A, r.id)).toMatchObject({ error: "No speech from you was detected." });
    expect(await m.db.getAnalysisJob(A, r.jobId)).toMatchObject({ status: "failed", attempts: 1 });
    expect(await m.storage.store().list(m.storage.queuedAudioPrefix(A, r.id))).toEqual([]);
  });

  it("stops a try past its time limit and says so", async () => {
    const r = await newRecording();
    const boss = await startWorker(async () => ({ ok: false, learner: false, timedOut: true, message: "Stopped after 300 s (time limit)." }));
    try {
      await until(async () => (await m.db.getSession(A, r.id))?.status === "failed");
    } finally {
      await boss.stop({ graceful: false });
    }
    expect((await m.db.getSession(A, r.id))?.error).toBe(m.errors.MESSAGES.tooLong);
    expect(await m.db.getAnalysisJob(A, r.jobId)).toMatchObject({ attempts: 1, detail: "Stopped after 300 s (time limit)." });
  });

  it("after the last try fails on our side, tells the learner it wasn't them", async () => {
    const r = await newRecording();
    const boss = await startWorker(async () => ({ ok: false, learner: false, message: "OpenAI: 500" }));
    try {
      await until(async () => (await m.db.getSession(A, r.id))?.status === "failed");
    } finally {
      await boss.stop({ graceful: false });
    }
    expect((await m.db.getSession(A, r.id))?.error).toBe(m.errors.MESSAGES.ours);
    expect(await m.db.getAnalysisJob(A, r.jobId)).toMatchObject({ status: "failed", attempts: 3, detail: "OpenAI: 500" });
  }, 30_000);

  it("pauses a recording while OpenAI has no credits, keeps its audio, and finishes it once OpenAI works again", async () => {
    const r = await newRecording();
    let credits = false;
    const noCredits = "429 You have no credits remaining. Add credits to continue using the API at https://platform.openai.com/settings/organization/billing/.";
    const boss = await startWorker(async ({ jobId }) => (credits ? finish(jobId) : { ok: false, learner: false, message: noCredits }));
    try {
      await until(async () => (await m.db.getAnalysisJob(A, r.jobId))?.status === "paused");
      // Not failed, not counted against the learner, audio kept, and the waiting screen says so.
      expect(await m.db.getSession(A, r.id)).toMatchObject({ status: "processing" });
      expect(await m.db.getAnalysisJob(A, r.jobId)).toMatchObject({ attempts: 1, detail: noCredits });
      expect((await m.storage.store().list(m.storage.queuedAudioPrefix(A, r.id))).length).toBe(1);
      expect((await m.enqueue.analysisStatus(A, r.id))?.wait).toMatchObject({ state: "paused" });
      // The clean-up's probe waits its turn (10 minutes after the first try)...
      expect(await m.worker.resumePaused(boss)).toBe(0);
      // ...then the oldest paused job goes back in line, and runs.
      credits = true;
      expect(await m.worker.resumePaused(boss, { now: Date.now() + 11 * 60_000 })).toBe(1);
      await until(async () => (await m.db.getSession(A, r.id))?.status === "done");
    } finally {
      await boss.stop({ graceful: false });
    }
    expect(await m.db.getAnalysisJob(A, r.jobId)).toMatchObject({ status: "done", attempts: 2 });
  }, 30_000);

  it("loses nothing when the worker dies in the middle of an analysis", async () => {
    const r = await newRecording();
    // A worker claims the job, starts it, and dies without a word (like a crash or a kill -9): nothing is
    // reported and its heartbeat stops.
    const dead = new PgBoss(m.boss.bossOptions("worker"));
    await dead.start();
    const [claimed] = await dead.fetch("analysis");
    expect(claimed.id).toBe(r.jobId);
    await m.db.startAnalysisJob(A, r.jobId);
    await dead.stop({ graceful: false, close: true });
    expect((await m.db.getAnalysisJob(A, r.jobId))?.status).toBe("running");
    // A new worker picks it up again once the dead one's heartbeat is missed, and finishes it.
    const t = Date.now();
    const next = await startWorker(async ({ jobId }) => finish(jobId));
    try {
      await until(async () => (await m.db.getSession(A, r.id))?.status === "done", 45_000);
    } finally {
      await next.stop({ graceful: false });
    }
    expect(Date.now() - t).toBeGreaterThan(5000); // it really waited for the missed heartbeat
    expect((await m.db.getAnalysisJob(A, r.jobId))?.attempts).toBe(2);
  }, 60_000);

  it("cleans up: old waiting audio, jobs the queue gave up on, and recordings left processing", async () => {
    const later = Date.now() + 2 * 60_000;
    // Audio that waited more than 24 hours: deleted, and its recording failed with the reason.
    const old = await newRecording();
    const file = path.join(tmp, "store", m.storage.queuedAudioKey(A, old.id, "mic"));
    const dayAgo = new Date(Date.now() - 25 * 3600_000);
    fs.utimesSync(file, dayAgo, dayAgo);
    // A job pg-boss no longer has (its worker died on the last try): settled as failed.
    const lost = await newRecording();
    await sql`DELETE FROM pgboss.job WHERE id = ${lost.jobId}`;
    // A recording "processing" for hours with no job at all.
    const orphan = await m.db.createSession(A, { source: "practice", topic: null, durationSec: 5 });
    await sql`UPDATE sessions SET created_at = now() - interval '7 hours' WHERE id = ${orphan}`;

    const r = await m.cleanup.cleanUp(later);
    expect(r).toMatchObject({ queuedAudio: 1, settledJobs: 1, orphanedSessions: 1 });
    expect(fs.existsSync(file)).toBe(false);
    expect(await m.db.getSession(A, old.id)).toMatchObject({ status: "failed", error: m.errors.MESSAGES.expired });
    expect(await m.db.getSession(A, lost.id)).toMatchObject({ status: "failed", error: m.errors.MESSAGES.ours });
    expect(await m.storage.store().list(m.storage.queuedAudioPrefix(A, lost.id))).toEqual([]);
    expect(await m.db.getSession(A, orphan)).toMatchObject({ status: "failed", error: m.errors.MESSAGES.interrupted });
    // A finished recording is never touched.
    expect(await m.cleanup.cleanUp(later)).toMatchObject({ queuedAudio: 0, settledJobs: 0, orphanedSessions: 0 });
  });
});
