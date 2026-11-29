import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sampleReport } from "./helpers";
import { crc32, zip } from "../../src/lib/zip";

/**
 * Consent, download, delete and the clean-up job (TAL-14) against a real PostgreSQL and a file store. Needs
 * DATABASE_URL; skipped without it. Runs in its own scratch database, created and dropped here.
 */
const BASE = process.env.DATABASE_URL;
const scratch = `talk_privacy_${process.pid}_${Date.now()}`;
const storeDir = path.join(os.tmpdir(), scratch);
const urlFor = (db: string) => {
  const u = new URL(BASE!);
  u.pathname = `/${db}`;
  return u.toString();
};
const DAY = 24 * 60 * 60 * 1000;

let sql: postgres.Sql;
let admin: postgres.Sql;
let db: typeof import("../../src/lib/db");
let storage: typeof import("../../src/lib/storage");
let data: typeof import("../../src/lib/account-data");
let consent: typeof import("../../src/lib/consent");
let retention: typeof import("../../src/lib/retention");
let POLICY_VERSION: string;

async function user(id: string) {
  await sql`INSERT INTO "user" (id, name, email) VALUES (${id}, ${id}, ${id + "@example.test"})`;
}

/** A finished recording made `ageDays` ago, with two clips. */
async function recording(userId: string, ageDays: number, opts: { keep?: boolean } = {}) {
  const id = await db.createSession(userId, { source: "meeting", topic: `${ageDays} days ago`, durationSec: 60 });
  await db.completeSession(userId, id, sampleReport());
  await db.recordObservations(userId, id);
  const at = new Date(Date.now() - ageDays * DAY).toISOString();
  await sql`UPDATE sessions SET created_at = ${at}, keep = ${opts.keep ?? false} WHERE id = ${id}`;
  await sql`UPDATE observations SET at = ${at} WHERE session_id = ${id}`;
  for (const n of [0, 1]) await storage.store().put(storage.clipKey(userId, id, n), Buffer.from(`clip ${n} of ${id}`), "audio/mpeg");
  return id;
}

const clipsOf = async (userId: string, id: string) => (await storage.store().list(storage.sessionClipsPrefix(userId, id))).length;

describe("zip", () => {
  it("writes an archive unzip can read", () => {
    expect(crc32(new TextEncoder().encode("hello"))).toBe(0x3610a686);
    const file = path.join(os.tmpdir(), `talk-zip-${process.pid}.zip`);
    fs.writeFileSync(file, zip([{ name: "a.txt", data: "hello" }, { name: "audio/clips/x/0.mp3", data: new Uint8Array([1, 2, 3]) }]));
    const listing = execFileSync("unzip", ["-l", file]).toString();
    expect(listing).toContain("a.txt");
    expect(listing).toContain("audio/clips/x/0.mp3");
    expect(execFileSync("unzip", ["-p", file, "a.txt"]).toString()).toBe("hello");
    execFileSync("unzip", ["-tq", file]);
    fs.rmSync(file);
  });
});

describe.skipIf(!BASE)("consent, download, delete and clean-up", () => {
  beforeAll(async () => {
    admin = postgres(BASE!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${scratch}"`);
    sql = postgres(urlFor(scratch), { max: 1, onnotice: () => {} });
    await migrate(drizzle(sql), { migrationsFolder: path.join(__dirname, "../../drizzle") });
    process.env.DATABASE_URL = urlFor(scratch);
    storage = await import("../../src/lib/storage");
    const { fileStore } = await import("../../src/lib/storage/store");
    storage.setStore(fileStore(storeDir));
    db = await import("../../src/lib/db");
    data = await import("../../src/lib/account-data");
    consent = await import("../../src/lib/consent");
    retention = await import("../../src/lib/retention");
    ({ POLICY_VERSION } = await import("../../src/lib/legal/site"));
  });

  afterAll(async () => {
    await sql?.end();
    await db?.closeDb();
    process.env.DATABASE_URL = BASE;
    await admin?.unsafe(`DROP DATABASE IF EXISTS "${scratch}" WITH (FORCE)`);
    await admin?.end();
    fs.rmSync(storeDir, { recursive: true, force: true });
  });

  it("refuses audio from the browser until the person agrees, and asks again when the policy changes", async () => {
    await user("c1");
    const browser = new Request("http://localhost/api/sessions", { method: "POST" });
    expect((await consent.recordingConsentRequired(browser, "c1"))?.status).toBe(403);
    // The desktop app asks on the computer, during set-up.
    const desktop = new Request("http://localhost/api/sessions", { method: "POST", headers: { authorization: "Bearer k" } });
    expect(await consent.recordingConsentRequired(desktop, "c1")).toBeNull();

    await db.recordConsent("c1", "recording", POLICY_VERSION);
    expect(await consent.recordingConsentRequired(browser, "c1")).toBeNull();
    expect((await db.getConsent("c1", "recording"))?.policyVersion).toBe(POLICY_VERSION);
    expect(await db.hasConsent("c1", "recording", "2099-01-01")).toBe(false);

    await db.withdrawConsent("c1", "recording");
    expect((await consent.recordingConsentRequired(browser, "c1"))?.status).toBe(403);
  });

  it("moves a guest's consent into their account, so they aren't asked twice", async () => {
    await user("guest1");
    await user("acct1");
    await db.recordConsent("guest1", "recording", POLICY_VERSION);
    await db.moveUserData("guest1", "acct1");
    expect(await consent.hasRecordingConsent("acct1")).toBe(true);
  });

  it("downloads everything one person has, and nothing of anyone else's", async () => {
    // The other person's id has letters no UUID or date can contain, so "not in the export" can't match by chance.
    const other = "other-person-zq";
    await user("d1");
    await user(other);
    const mine = await recording("d1", 2);
    const theirs = await recording(other, 2);
    await db.recordConsent("d1", "recording", POLICY_VERSION);
    const { filename, body } = await data.buildExport("d1");
    expect(filename).toMatch(/^talk-data-\d{4}-\d\d-\d\d\.zip$/);
    const file = path.join(os.tmpdir(), `${scratch}-export.zip`);
    fs.writeFileSync(file, body);
    const listing = execFileSync("unzip", ["-l", file]).toString();
    expect(listing).toContain("README.txt");
    expect(listing).toContain(`audio/clips/${mine}/0.mp3`);
    const json = JSON.parse(execFileSync("unzip", ["-p", file, "talk-data.json"]).toString());
    fs.rmSync(file);
    expect(json.account.id).toBe("d1");
    expect(json.recordings.map((r: { id: string }) => r.id)).toEqual([mine]);
    expect(json.recordings[0].report.pronunciation.transcript).toBe("this sheet");
    expect(json.recordings[0].userId).toBeUndefined();
    expect(json.consents[0].policyVersion).toBe(POLICY_VERSION);
    expect(json.evidence.length).toBeGreaterThan(0);
    expect(JSON.stringify(json)).not.toContain(other);
    expect(JSON.stringify(json)).not.toContain(theirs);
  });

  it("deletes an account with every row and every clip, keeping spending totals without the person", async () => {
    await user("x1");
    await user("x2");
    const id = await recording("x1", 1);
    const other = await recording("x2", 1);
    await db.recordConsent("x1", "recording", POLICY_VERSION);
    await db.insertUsageEvent("x1", { at: new Date().toISOString(), activity: "analysis", service: "openai", purpose: null, units: { tokens: 1 }, cost: 0.01, sessionId: id });

    await data.deleteAccount("x1");
    expect(await db.getUser("x1")).toBeNull();
    expect(await db.listSessions("x1")).toEqual([]);
    expect(await db.listObservations("x1")).toEqual([]);
    expect(await db.getConsent("x1", "recording")).toBeNull();
    expect(await storage.listUserAudio("x1")).toEqual([]);
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM usage_events WHERE session_id = ${id} AND user_id IS NULL`;
    expect(n).toBe(1);
    // Someone else's data is untouched.
    expect((await db.listSessions("x2")).map((s) => s.id)).toEqual([other]);
    expect(await clipsOf("x2", other)).toBe(2);
    // The built-in user (data from before accounts) can't be deleted from the site.
    await expect(data.deleteAccount("owner")).rejects.toBeInstanceOf(data.CannotDelete);
  });

  it("deletes one recording with its clips and the evidence it gave", async () => {
    await user("r1");
    const id = await recording("r1", 1);
    const keep = await recording("r1", 1);
    expect(await db.setSessionKeep("r1", keep, true)).toBe(true);
    expect((await db.getSession("r1", keep))?.keep).toBe(true);
    expect(await db.setSessionKeep("r2", keep, true)).toBe(false);
    await storage.store().deletePrefix(storage.sessionClipsPrefix("r1", id));
    expect(await db.deleteSession("r1", id)).toBe(true);
    expect(await db.getSession("r1", id)).toBeNull();
    expect((await db.listObservations("r1")).some((o) => o.sessionId === id)).toBe(false);
    expect(await clipsOf("r1", id)).toBe(0);
    expect(await db.deleteSession("other", keep)).toBe(false);
  });

  it("removes clips after 90 days and words after a year, but leaves kept recordings and recent ones alone", async () => {
    await user("t1");
    const fresh = await recording("t1", 10);
    const oldClips = await recording("t1", 100);
    const keptOld = await recording("t1", 400, { keep: true });
    const ancient = await recording("t1", 400);
    // A clip folder whose recording is gone (and has been for a while): removed. A brand-new one: left for now.
    await storage.store().put(storage.clipKey("t1", "orphan-new", 0), Buffer.from("x"), "audio/mpeg");
    await storage.store().put(storage.clipKey("t1", "orphan-old", 0), Buffer.from("x"), "audio/mpeg");
    const old = new Date(Date.now() - 2 * DAY);
    fs.utimesSync(path.join(storeDir, storage.clipKey("t1", "orphan-old", 0)), old, old);
    await db.saveDrill("t1", { sessionId: ancient, lessonIndex: 0, text: "old words", score: 50, result: {} });
    await sql`UPDATE drills SET created_at = ${new Date(Date.now() - 400 * DAY).toISOString()} WHERE session_id = ${ancient}`;
    await sql`INSERT INTO sign_in_events (at, user_id, method, outcome) VALUES (${new Date(Date.now() - 40 * DAY).toISOString()}, 't1', 'password', 'ok'), (now(), 't1', 'password', 'ok')`;

    const r = await retention.runRetention();
    expect(r).not.toBeNull();

    expect(await clipsOf("t1", fresh)).toBe(2);
    expect(await clipsOf("t1", oldClips)).toBe(0);
    expect((await db.getSession("t1", oldClips))?.report).toBeTruthy(); // transcript stays for a year
    expect(await clipsOf("t1", keptOld)).toBe(2);
    expect((await db.getSession("t1", keptOld))?.report).toBeTruthy();
    expect(await db.getSession("t1", ancient)).toBeNull();
    expect(await clipsOf("t1", ancient)).toBe(0); // went with its recording
    expect(await clipsOf("t1", "orphan-new")).toBe(1);
    expect(await clipsOf("t1", "orphan-old")).toBe(0);
    expect((await db.listDrills("t1")).length).toBe(0);
    const quotes = await sql`SELECT session_id, examples FROM observations WHERE user_id = 't1' AND at < ${new Date(Date.now() - 365 * DAY).toISOString()}`;
    expect(quotes.every((q) => q.session_id === keptOld || JSON.stringify(q.examples) === "[]")).toBe(true);
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM sign_in_events WHERE user_id = 't1'`;
    expect(n).toBe(1);
    expect(r!.words.recordings).toBe(1);
  });
});
