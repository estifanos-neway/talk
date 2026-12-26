import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_MINUTE, dueDay, isMinuteOfDay, localMinute, parseUnanswered, quietReason, stayingAway, usualMinute } from "../../src/lib/reminders/schedule";
import { goalNoteText, reminderText } from "../../src/lib/reminders/wording";
import { sampleReport } from "./helpers";

// Emoji and other pictographs: never in a reminder.
const EMOJI = /\p{Extended_Pictographic}/u;
const stop = { label: "Pause at the end of a thought", minutes: 4 };

describe("when the daily reminder is due", () => {
  it("comes at the learner's local time, once a day", () => {
    // 16:05 UTC is 19:05 in Addis Ababa (UTC+3).
    const now = new Date("2026-11-27T16:05:00Z");
    expect(localMinute(now, "Africa/Addis_Ababa")).toBe(19 * 60 + 5);
    expect(dueDay({ minuteOfDay: 19 * 60, lastSentDay: null }, "Africa/Addis_Ababa", now)).toBe("2026-11-27");
    expect(dueDay({ minuteOfDay: 19 * 60, lastSentDay: "2026-11-27" }, "Africa/Addis_Ababa", now)).toBeNull();
    // Same moment, but the learner in London wants it at 19:00 their time: not yet.
    expect(dueDay({ minuteOfDay: 19 * 60, lastSentDay: null }, "Europe/London", now)).toBeNull();
  });

  it("drops a reminder that would arrive more than two hours late", () => {
    const late = new Date("2026-11-27T18:30:00Z"); // 21:30 in Addis Ababa
    expect(dueDay({ minuteOfDay: 19 * 60, lastSentDay: null }, "Africa/Addis_Ababa", late)).toBeNull();
  });

  it("stays quiet once the goal is met, and on rest days", () => {
    expect(quietReason({ met: true, daysThisWeek: 1 })).toBe("met");
    expect(quietReason({ met: false, daysThisWeek: 5 })).toBe("rest");
    expect(quietReason({ met: false, daysThisWeek: 4 })).toBeNull();
  });

  it("starts at the time the learner usually practises, never at night", () => {
    const at = (iso: string) => ({ at: iso });
    // Practice at 08:10 and 08:20 Addis time (05:10, 05:20 UTC) and once at 23:00 local.
    expect(usualMinute([at("2026-11-20T05:10:00Z"), at("2026-11-21T05:20:00Z"), at("2026-11-22T20:00:00Z")], "Africa/Addis_Ababa")).toBe(8 * 60);
    expect(usualMinute([], "UTC")).toBe(DEFAULT_MINUTE);
    expect(isMinuteOfDay(19 * 60 + 30)).toBe(true);
    expect(isMinuteOfDay(19 * 60 + 10)).toBe(false);
    expect(isMinuteOfDay(24 * 60)).toBe(false);
  });
});

describe("someone who stays away", () => {
  it("is daily for 7, weekly for 4, then over", () => {
    const got: string[] = [];
    let u = parseUnanswered(null);
    for (let i = 0; i < 90; i++) {
      const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
      if (stayingAway(u, day)) continue;
      got.push(day);
      u = { count: (u?.count ?? 0) + 1, lastDay: day };
    }
    expect(got).toHaveLength(11);
    expect(got.slice(6)).toEqual(["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04"]);
    expect(parseUnanswered("8 2026-12-04")).toEqual({ count: 8, lastDay: "2026-12-04" });
    expect(parseUnanswered(null)).toBeNull();
  });
});

describe("what the reminder says", () => {
  it("leaves the goal's minutes out for someone who only records calls, and says when it's the last one", () => {
    const status = { goal: 10, today: 0, left: 10 };
    for (const n of [0, 1]) {
      const { title, body } = reminderText(stop, status, n, { outside: true });
      expect(`${title} ${body}`).toMatch(/pause at the end of a thought/i);
      expect(`${title} ${body}`).not.toMatch(/goal|10 min/);
    }
    expect(reminderText(stop, status, 0, { last: true }).body).toMatch(/last reminder for now/);
  });

  it("names the next stop and its minutes, changes from day to day, and has no emoji", () => {
    const status = { goal: 10, today: 6, left: 4 };
    const days = [0, 1, 2].map((n) => reminderText(stop, status, n));
    expect(days[0]).toEqual({ title: "4 minutes to today's goal", body: "Pause at the end of a thought is next. About 4 min." });
    expect(new Set(days.map((d) => d.title)).size).toBe(3);
    for (const d of days) {
      expect(`${d.title} ${d.body}`).toMatch(/minute|min/);
      expect(`${d.title}${d.body}`).not.toMatch(EMOJI);
      expect(`${d.title}${d.body}`).not.toContain("!");
    }
    expect(reminderText(null, { goal: 10, today: 0, left: 10 }, 0).title).toBe("10 minutes to today's goal");
    expect(goalNoteText({ today: 10, daysThisWeek: 3 })).toEqual({ title: "Today's goal, done", body: "10 minutes today. 3 days this week." });
  });
});

/**
 * Sending, against a real PostgreSQL (skipped without DATABASE_URL, like the other database tests): at most one a
 * day, none when the goal is met, push with email as the fallback, and the unsubscribe link turns it off.
 */
const BASE = process.env.DATABASE_URL;
const scratch = `talk_test_rem_${process.pid}_${Date.now()}`;
const urlFor = (db: string) => {
  const u = new URL(BASE!);
  u.pathname = `/${db}`;
  return u.toString();
};

describe.skipIf(!BASE)("sending reminders", () => {
  type Svc = typeof import("../../src/lib/reminders/service");
  type Db = typeof import("../../src/lib/db");
  let svc: Svc;
  let db: Db;
  let admin: postgres.Sql;
  let sent: { kind: string; to: string; title: string; url?: string }[] = [];
  const senders = {
    push: async (sub: { endpoint: string }, msg: { title: string; url: string }) => {
      if (sub.endpoint.includes("gone")) return "gone" as const;
      sent.push({ kind: "push", to: sub.endpoint, title: msg.title, url: msg.url });
      return "sent" as const;
    },
    email: async (e: { to: string; subject: string; link?: { url: string } }) => {
      sent.push({ kind: "email", to: e.to, title: e.subject, url: e.link?.url });
    },
  };
  // 19:05 in Addis Ababa on Friday 27 November.
  const NOW = new Date("2026-11-27T16:05:00Z");

  beforeAll(async () => {
    admin = postgres(BASE!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${scratch}"`);
    const sql = postgres(urlFor(scratch), { max: 1, onnotice: () => {} });
    await migrate(drizzle(sql), { migrationsFolder: path.join(__dirname, "../../drizzle") });
    await sql`INSERT INTO "user" (id, name, email, is_anonymous, email_verified) VALUES ('ana', 'Ana', 'ana@example.test', false, true), ('guest', 'G', 'guest@anon.test', true, false), ('met', 'M', 'met@example.test', false, true), ('dee', 'D', 'dee@example.test', false, true), ('una', 'U', 'una@example.test', false, false), ('neu', 'N', 'neu@example.test', false, true)`;
    // Long before the days below, so nobody counts as having just signed up.
    await sql`UPDATE "user" SET created_at = '2026-11-01T00:00:00Z'`;
    await sql.end();
    process.env.DATABASE_URL = urlFor(scratch);
    process.env.VAPID_PUBLIC_KEY = "test-public";
    process.env.VAPID_PRIVATE_KEY = "test-private";
    db = await import("../../src/lib/db");
    svc = await import("../../src/lib/reminders/service");
    for (const u of ["ana", "guest", "met", "dee"]) await db.setAppState(u, "time_zone", "Africa/Addis_Ababa");
  });

  afterAll(async () => {
    await db?.closeDb();
    process.env.DATABASE_URL = BASE;
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    await admin.unsafe(`DROP DATABASE IF EXISTS "${scratch}" WITH (FORCE)`);
    await admin.end();
  });

  beforeEach(() => {
    sent = [];
  });

  it("only allows email reminders for people with an account", async () => {
    await expect(svc.setReminder("guest", { enabled: true, minuteOfDay: 19 * 60, channel: "email" })).rejects.toThrow(/account/);
    await expect(svc.setReminder("ana", { enabled: true, minuteOfDay: 19 * 60 + 10, channel: "email" })).rejects.toThrow();
  });

  it("sends at most one a day, at the learner's time, and opens Talk on Continue", async () => {
    await svc.setReminder("ana", { enabled: true, minuteOfDay: 19 * 60, channel: "email" });
    expect(await svc.runReminders(new Date("2026-11-27T15:55:00Z"), senders)).toEqual({}); // 18:55 local: not yet
    expect(await svc.runReminders(NOW, senders)).toEqual({ ana: "email" });
    expect(await svc.runReminders(new Date("2026-11-27T16:10:00Z"), senders)).toEqual({});
    // Two runs at once still send one.
    await svc.setReminder("ana", { enabled: true, minuteOfDay: 19 * 60, channel: "email" });
    const next = new Date("2026-11-28T16:05:00Z");
    const both = await Promise.all([svc.runReminders(next, senders), svc.runReminders(next, senders)]);
    expect(both.filter((r) => r.ana).length).toBe(1);
    expect(sent.map((s) => s.kind)).toEqual(["email", "email"]);
    expect(sent[0]).toMatchObject({ to: "ana@example.test", title: "10 minutes to today's goal" });
    expect(sent[0].url).toMatch(/\/continue\?from=reminder$/);
    expect(sent[1].title).not.toBe(sent[0].title);
  });

  it("stays quiet when today's goal is met", async () => {
    // Practice is logged at the real time, so the reminder is set for the half hour we're in now.
    const now = new Date();
    const m = localMinute(now, "Africa/Addis_Ababa");
    await svc.setReminder("met", { enabled: true, minuteOfDay: m - (m % 30), channel: "email" });
    await db.logPractice("met", "step:x:0:today", 10, "step");
    const r = await svc.runReminders(now, senders);
    expect(r.met).toBe("met");
    expect(sent.filter((s) => s.to.startsWith("met"))).toEqual([]);
  });

  it("sends notifications to the learner's browsers, forgets gone ones, and falls back to email", async () => {
    await db.savePushSubscription("guest", { endpoint: "https://push.example/a", p256dh: "k", auth: "a" });
    await db.savePushSubscription("guest", { endpoint: "https://push.example/gone", p256dh: "k", auth: "a" });
    await svc.setReminder("guest", { enabled: true, minuteOfDay: 19 * 60, channel: "push" });
    expect((await svc.runReminders(new Date("2026-11-29T16:05:00Z"), senders)).guest).toBe("push");
    expect(sent.filter((s) => s.kind === "push")).toEqual([expect.objectContaining({ to: "https://push.example/a" })]);
    expect((await db.listPushSubscriptions("guest")).map((s) => s.endpoint)).toEqual(["https://push.example/a"]);

    // Ana picks notifications, but her only browser has gone: the email still reaches her.
    await svc.setReminder("ana", { enabled: true, minuteOfDay: 19 * 60, channel: "push" });
    await db.savePushSubscription("ana", { endpoint: "https://push.example/gone-too", p256dh: "k", auth: "a" });
    sent = [];
    expect(await svc.runReminders(new Date("2026-11-30T16:05:00Z"), senders)).toMatchObject({ ana: "email" });
  });

  it("leaves someone who just signed up, or can't practise now, alone", async () => {
    const { chargeSpeech, minutesStatus } = await import("../../src/lib/limits");
    const signedUp = async (id: string, at: string) => {
      const sql = postgres(urlFor(scratch), { max: 1, onnotice: () => {} });
      await sql`INSERT INTO "user" (id, name, email, is_anonymous, email_verified, created_at) VALUES (${id}, 'N', ${id + "@example.test"}, false, true, ${at})`;
      await sql.end();
      await db.setAppState(id, "time_zone", "Africa/Addis_Ababa");
      await db.reminderOnByDefault(id, 19 * 60, () => `tok-${id}`);
    };
    await signedUp("fresh", "2026-12-04T15:50:00Z"); // 18:50, ten minutes before the reminder's time
    expect((await svc.runReminders(new Date("2026-12-04T16:05:00Z"), senders)).fresh).toBe("new");
    expect(await svc.runReminders(new Date("2026-12-04T17:55:00Z"), senders)).not.toHaveProperty("fresh");
    expect((await svc.runReminders(new Date("2026-12-05T16:05:00Z"), senders)).fresh).toBe("email");

    await signedUp("spent", new Date(Date.now() - 86_400_000).toISOString());
    const { leftSec } = await minutesStatus("spent");
    await chargeSpeech("spent", { kind: "recording", ref: "r1", seconds: leftSec, meter: null });
    const evening = new Date();
    evening.setUTCHours(16, 5, 0, 0);
    expect((await svc.runReminders(evening, senders)).spent).toBe("limit");
    expect(sent.map((s) => s.to)).not.toContain("spent@example.test");
  });

  it("slows down for someone who doesn't open Talk, and is daily again when they do", async () => {
    const sql = postgres(urlFor(scratch), { max: 1, onnotice: () => {} });
    await sql`INSERT INTO "user" (id, name, email, is_anonymous, email_verified, created_at) VALUES ('gone', 'N', 'gone@example.test', false, true, '2026-11-01T00:00:00Z')`;
    await sql.end();
    await db.setAppState("gone", "time_zone", "Africa/Addis_Ababa");
    await db.reminderOnByDefault("gone", 19 * 60, () => "tok-gone");
    const on = async (i: number) => (await svc.runReminders(new Date(Date.UTC(2027, 0, 1 + i, 16, 5)), senders)).gone;
    const days: number[] = [];
    for (let i = 0; i < 50; i++) if ((await on(i)) === "email") days.push(i);
    expect(days).toEqual([0, 1, 2, 3, 4, 5, 6, 13, 20, 27, 34]);
    await svc.cameBack("gone");
    expect([await on(50), await on(51)]).toEqual(["email", "email"]);
    await svc.setReminder("gone", { enabled: false, minuteOfDay: 19 * 60, channel: "email" });
  });

  it("turns off from the email's link without signing in, and the email carries it", async () => {
    const row = await db.getReminder("ana");
    const email = svc.reminderEmail("ana@example.test", { title: "t", body: "b" }, row!.token);
    expect(email.footer?.link.url).toContain(`/reminders/off?t=${row!.token}`);
    expect(email.headers?.["List-Unsubscribe"]).toContain("/api/reminders/off?t=");
    expect(await svc.turnOffByToken("nope")).toBe(false);
    expect(await svc.turnOffByToken(row!.token)).toBe(true);
    expect((await db.getReminder("ana"))?.enabled).toBe(false);
    expect(await svc.runReminders(new Date("2026-12-01T16:05:00Z"), senders)).not.toHaveProperty("ana");
  });

  it("sends one short note when a talk recorded in the desktop app meets the goal", async () => {
    await svc.setReminder("dee", { enabled: true, minuteOfDay: 19 * 60, channel: "push" });
    await db.savePushSubscription("dee", { endpoint: "https://push.example/dee", p256dh: "k", auth: "a" });
    const id = await db.createSession("dee", { source: "dictation", topic: null, durationSec: 660 });
    expect(await svc.goalNoteAfterRecording("dee", id, new Date(), senders)).toBe(false); // still processing
    await db.completeSession("dee", id, sampleReport());
    expect(await svc.goalNoteAfterRecording("dee", id, new Date(), senders)).toBe(true);
    expect(await svc.goalNoteAfterRecording("dee", id, new Date(), senders)).toBe(false); // once a day
    expect(sent).toEqual([expect.objectContaining({ kind: "push", title: "Today's goal, done" })]);
  });

  it("starts on for a new account, by email, but never overrides a choice", async () => {
    await db.reminderOnByDefault("neu", 19 * 60, () => "tok-neu");
    expect(await db.getReminder("neu")).toMatchObject({ enabled: true, channel: "email", minuteOfDay: 19 * 60 });
    await svc.setReminder("neu", { enabled: false, minuteOfDay: 19 * 60, channel: "email" });
    await db.reminderOnByDefault("neu", 19 * 60, () => "tok-neu-2");
    expect((await db.getReminder("neu"))?.enabled).toBe(false);
  });

  it("never emails an address that wasn't checked", async () => {
    await db.reminderOnByDefault("una", 19 * 60, () => "tok-una");
    expect((await db.remindersOn()).map((r) => r.userId)).not.toContain("una");
  });

  it("moves with a guest's data into their account, and is part of their download", async () => {
    await db.moveUserData("guest", "met");
    expect((await db.getReminder("met"))?.channel).toBe("email"); // the account's own setting wins
    expect((await db.listPushSubscriptions("met")).length).toBe(1);
    const data = await db.exportUserData("met");
    expect(data.dailyReminder[0]).not.toHaveProperty("token");
    expect(data.notificationDevices).toEqual([expect.objectContaining({ service: "push.example" })]);
  });
});
