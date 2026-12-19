import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { feedbackNoteText, localHour } from "../../src/lib/reminders/feedback";
import { sampleReport } from "./helpers";

const EMOJI = /\p{Extended_Pictographic}/u;

// TAL-78: someone who set up the desktop app and forgot it hears when there is feedback waiting.
describe("what the feedback email says", () => {
  it("says what was heard, how long, and the coach's summary, calmly", () => {
    const n = feedbackNoteText({ source: "dictation", durationSec: 25 * 60, summary: "You explained the plan clearly." });
    expect(n.title).toBe("Your feedback is ready");
    expect(n.body).toContain("(25 min)");
    expect(n.body).toContain("You explained the plan clearly.");
    expect(`${n.title}${n.body}`).not.toMatch(EMOJI);
    expect(`${n.title}${n.body}`).not.toContain("!");
    expect(feedbackNoteText({ source: "meeting", durationSec: null, summary: null }).body).toMatch(/^Talk listened to your call and/);
  });

  it("knows the learner's local hour", () => {
    expect(localHour(new Date("2026-12-19T06:00:00Z"), "Africa/Addis_Ababa")).toBe(9);
    expect(localHour(new Date("2026-12-19T06:00:00Z"), "Not/AZone")).toBe(6);
  });
});

const BASE = process.env.DATABASE_URL;
const scratch = `talk_test_fb_${process.pid}_${Date.now()}`;
const urlFor = (db: string) => {
  const u = new URL(BASE!);
  u.pathname = `/${db}`;
  return u.toString();
};

describe.skipIf(!BASE)("sending the feedback email", () => {
  type Fb = typeof import("../../src/lib/reminders/feedback");
  type Svc = typeof import("../../src/lib/reminders/service");
  type Db = typeof import("../../src/lib/db");
  let fb: Fb;
  let svc: Svc;
  let db: Db;
  let admin: postgres.Sql;
  let sent: { to: string; subject: string; text: string; link?: { url: string }; footer?: { link: { url: string } } }[] = [];
  const send = async (e: (typeof sent)[number]) => {
    sent.push(e);
  };
  // 10:00 in Addis Ababa.
  const DAY = new Date("2026-12-19T07:00:00Z");

  beforeAll(async () => {
    admin = postgres(BASE!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${scratch}"`);
    const sql = postgres(urlFor(scratch), { max: 1, onnotice: () => {} });
    await migrate(drizzle(sql), { migrationsFolder: path.join(__dirname, "../../drizzle") });
    await sql`INSERT INTO "user" (id, name, email, is_anonymous) VALUES ('ana', 'Ana', 'ana@example.test', false), ('guest', 'G', 'guest@anon.test', true)`;
    await sql.end();
    process.env.DATABASE_URL = urlFor(scratch);
    db = await import("../../src/lib/db");
    fb = await import("../../src/lib/reminders/feedback");
    svc = await import("../../src/lib/reminders/service");
    for (const u of ["ana", "guest"]) await db.setAppState(u, "time_zone", "Africa/Addis_Ababa");
  });

  afterAll(async () => {
    await db?.closeDb();
    process.env.DATABASE_URL = BASE;
    await admin.unsafe(`DROP DATABASE IF EXISTS "${scratch}" WITH (FORCE)`);
    await admin.end();
  });

  beforeEach(() => {
    sent = [];
  });

  const done = async (userId: string, source: "dictation" | "meeting" | "practice") => {
    const id = await db.createSession(userId, { source, topic: null, durationSec: 600 });
    await db.completeSession(userId, id, sampleReport());
    return id;
  };

  it("emails once a day for desktop recordings, with a link to the feedback and a stop link", async () => {
    const first = await done("ana", "dictation");
    expect(await fb.feedbackNoteAfterRecording("ana", first, DAY, send)).toBe("sent");
    expect(await fb.feedbackNoteAfterRecording("ana", await done("ana", "meeting"), new Date(DAY.getTime() + 3600_000), send)).toBe("already-today");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: "ana@example.test", subject: "Your feedback is ready" });
    expect(sent[0].link?.url).toContain(`/sessions/${first}`);
    expect(sent[0].footer?.link.url).toContain("/reminders/off?t=");
    // The next day, another one.
    expect(await fb.feedbackNoteAfterRecording("ana", await done("ana", "dictation"), new Date(DAY.getTime() + 86_400_000), send)).toBe("sent");
  });

  it("stays quiet for recordings made on the site, for guests, and at night", async () => {
    expect(await fb.feedbackNoteAfterRecording("ana", await done("ana", "practice"), DAY, send)).toBe("not-outside");
    expect(await fb.feedbackNoteAfterRecording("guest", await done("guest", "dictation"), DAY, send)).toBe("no-email");
    // 01:00 in Addis Ababa.
    expect(await fb.feedbackNoteAfterRecording("ana", await done("ana", "dictation"), new Date("2026-12-24T22:00:00Z"), send)).toBe("night");
    const processing = await db.createSession("ana", { source: "dictation", topic: null, durationSec: 600 });
    expect(await fb.feedbackNoteAfterRecording("ana", processing, new Date("2026-12-25T07:00:00Z"), send)).toBe("not-outside");
    expect(sent).toEqual([]);
  });

  it("stops with the email's link, and comes back when the reminder is turned on in Settings", async () => {
    const token = (await db.getReminder("ana"))!.token;
    expect((await db.getReminder("ana"))!.enabled).toBe(false); // the stop link needed a row; the reminder stays off
    expect(await svc.turnOffByToken(token)).toBe(true);
    expect(await fb.feedbackNoteAfterRecording("ana", await done("ana", "dictation"), new Date("2026-12-26T07:00:00Z"), send)).toBe("off");
    await svc.setReminder("ana", { enabled: true, minuteOfDay: 19 * 60, channel: "email" });
    expect(await fb.feedbackNoteAfterRecording("ana", await done("ana", "dictation"), new Date("2026-12-27T07:00:00Z"), send)).toBe("sent");
  });
});
