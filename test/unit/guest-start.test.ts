import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { REASONS, warmUpTopics, ANYTHING } from "../../src/lib/onboarding/reasons";
import { cleanGoal } from "../../src/lib/curriculum/goals";
import { pickFix } from "../../src/lib/onboarding/service";
import { decideInvite, tipDue } from "../../src/lib/guest/invites";
import type { Moment } from "../../src/lib/moments";

/** Starting without an account (TAL-38): the reasons, the first fix, when invites show, and guests signing up. */

describe("why you're here", () => {
  it("offers eight reasons and Something else", () => {
    expect(REASONS).toHaveLength(9);
    expect(REASONS.at(-1)).toMatchObject({ id: "other", label: "Something else", goal: null });
  });

  it("turns every reason into a goal with real, measured skills", () => {
    for (const r of REASONS.filter((x) => x.goal)) {
      const kept = cleanGoal(r.goal!);
      expect(Object.keys(kept.skills).sort(), r.id).toEqual(Object.keys(r.goal!.skills).sort());
      expect(kept.situations.length, r.id).toBeGreaterThanOrEqual(4);
      expect(kept.text).toBe(r.goal!.text);
    }
  });

  it("gives three warm-up topics, the reason's own first, and new ones on Other topics", () => {
    const first = warmUpTopics("travel");
    expect(first).toHaveLength(3);
    expect(first[0]).toBe("A trip you'll never forget");
    expect(first).not.toContain(ANYTHING);
    const next = warmUpTopics("travel", 1);
    expect(next.some((t) => first.includes(t))).toBe(false);
  });
});

const moment = (over: Partial<Moment>): Moment => ({
  index: 0,
  kind: "grammar",
  title: "Subject and verb agree",
  kindLabel: "Grammar",
  skill: "gram.agreement",
  atMs: 1000,
  context: null,
  said: "It's a company who make software.",
  better: "It's a company that makes software.",
  why: "A company is one thing, so it makes.",
  choice: { wrong: "who make", right: "that makes" },
  ...over,
});

describe("the first fix", () => {
  it("picks a short slip with a clip of the learner's voice, never an answer", () => {
    const moments = [
      moment({ index: 0, kind: "answer", said: "Well, I think, maybe", choice: { wrong: "Well, I think, maybe", right: "Yes." } }),
      moment({ index: 1, said: "So the long sentence that goes on and on and on about our team who make software.", choice: { wrong: "who make", right: "that makes" } }),
      moment({ index: 2 }),
      moment({ index: 3, kind: "words", said: "It was very big.", choice: { wrong: "very big", right: "huge" } }),
    ];
    const fix = pickFix("s1", moments, (i) => i !== 3);
    expect(fix).toMatchObject({ lessonId: "moment~s1~2", step: 3, clip: "/api/sessions/s1/clips/2", wrong: "who make", right: "that makes" });
    expect(fix?.say).toBe("It's a company that makes software.");
  });

  it("finds nothing to fix when every slip is unusable", () => {
    expect(pickFix("s1", [moment({ choice: { wrong: "not in the sentence", right: "x" } })], () => true)).toBeNull();
    expect(pickFix("s1", [], () => true)).toBeNull();
  });
});

describe("invites to create an account", () => {
  const day1 = new Date("2026-12-01T09:00:00Z");
  it("comes after the first fix, once", () => {
    const a = decideInvite({}, "first-fix", day1);
    expect(a?.kind).toBe("first-fix");
    expect(decideInvite(a!.log, "first-fix", day1)).toBeNull();
  });

  it("comes after the first full stop, even on the same day", () => {
    const a = decideInvite({}, "first-fix", day1)!;
    const b = decideInvite(a.log, "stop", new Date(day1.getTime() + 600_000));
    expect(b?.kind).toBe("first-stop");
  });

  it("then at most once a day after a win", () => {
    let log = decideInvite({}, "stop", day1)!.log;
    expect(decideInvite(log, "stop", new Date(day1.getTime() + 3 * 3600_000))).toBeNull();
    expect(decideInvite(log, "win", new Date(day1.getTime() + 8 * 3600_000))).toBeNull();
    const later = decideInvite(log, "win", new Date(day1.getTime() + 21 * 3600_000));
    expect(later?.kind).toBe("win");
    log = later!.log;
    expect(decideInvite(log, "stop", new Date(day1.getTime() + 22 * 3600_000))).toBeNull();
  });

  it("brings the meetings tip back a few days after it was closed", () => {
    expect(tipDue({}, day1)).toBe(true);
    expect(tipDue({ tipClosed: day1.toISOString() }, new Date(day1.getTime() + 24 * 3600_000))).toBe(false);
    expect(tipDue({ tipClosed: day1.toISOString() }, new Date(day1.getTime() + 4 * 24 * 3600_000))).toBe(true);
  });
});

// --- Guests signing up, against PostgreSQL (skipped without DATABASE_URL) ---------------------------------------------

const BASE = process.env.DATABASE_URL;
const scratch = `talk_guest_${process.pid}_${Date.now()}`;
const urlFor = (db: string) => {
  const u = new URL(BASE!);
  u.pathname = `/${db}`;
  return u.toString();
};

describe.skipIf(!BASE)("guests on PostgreSQL", () => {
  let db: typeof import("../../src/lib/db");
  let onboarding: typeof import("../../src/lib/onboarding/service");
  let admin: postgres.Sql;
  let sql: postgres.Sql;

  beforeAll(async () => {
    admin = postgres(BASE!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${scratch}"`);
    sql = postgres(urlFor(scratch), { max: 1, onnotice: () => {} });
    await migrate(drizzle(sql), { migrationsFolder: path.join(__dirname, "../../drizzle") });
    await sql`INSERT INTO "user" (id, name, email, is_anonymous) VALUES ('guest-1', 'Guest', 'temp-1@guest.test', true), ('guest-2', 'Guest', 'temp-2@guest.test', true), ('acct', 'A', 'a@example.test', false), ('own-1', 'O', 'o1@example.test', false), ('own-2', 'O', 'o2@example.test', false), ('own-3', 'O', 'o3@example.test', false), ('own-4', 'O', 'o4@example.test', false)`;
    process.env.DATABASE_URL = urlFor(scratch);
    db = await import("../../src/lib/db");
    onboarding = await import("../../src/lib/onboarding/service");
  });

  afterAll(async () => {
    await db?.closeDb();
    await sql?.end();
    process.env.DATABASE_URL = BASE;
    await admin.unsafe(`DROP DATABASE IF EXISTS "${scratch}" WITH (FORCE)`);
    await admin.end();
  });

  it("remembers which guest asked for an account, once, until the link lapses", async () => {
    const soon = new Date(Date.now() + 3600_000);
    await db.saveGuestClaim("New@Example.test ", "guest-1", soon);
    expect(await db.takeGuestClaim("new@example.test")).toBe("guest-1");
    expect(await db.takeGuestClaim("new@example.test")).toBeNull();

    await db.saveGuestClaim("late@example.test", "guest-1", new Date(Date.now() - 1000));
    expect(await db.takeGuestClaim("late@example.test")).toBeNull();

    // A claim for someone who is no longer a guest is ignored.
    await db.saveGuestClaim("x@example.test", "acct", soon);
    expect(await db.takeGuestClaim("x@example.test")).toBeNull();
  });

  it("moves a guest's start into the account and removes the empty guest", async () => {
    expect(await onboarding.chooseReason("guest-2", "meetings")).toBe(true);
    const id = await db.createSession("guest-2", { source: "practice", topic: null, durationSec: 60 });
    expect(await onboarding.addWarmUp("guest-2", id)).toBe(true);
    expect(await onboarding.addWarmUp("guest-2", "someone-elses")).toBe(false);
    await onboarding.markStartDone("guest-2");

    await db.moveUserData("guest-2", "acct");
    await db.deleteGuestUser("guest-2");
    await db.deleteGuestUser("acct"); // never removes a real account

    expect((await db.getSession("acct", id))?.id).toBe(id);
    const state = await onboarding.getStartState("acct");
    expect(state).toMatchObject({ reason: "meetings", sessions: [id], done: true });
    expect(await onboarding.needsStart("acct")).toBe(false);
    const users = await sql`SELECT id FROM "user" WHERE id IN ('guest-2', 'acct') ORDER BY id`;
    expect(users.map((u) => u.id)).toEqual(["acct"]);
  });

  it("keeps their own words under Something else, cleaned, and nothing when they skip", async () => {
    expect(await onboarding.chooseReason("own-1", "other", "  Talking to my\n kids' teachers  ")).toBe(true);
    expect(await onboarding.getStartState("own-1")).toMatchObject({ reason: "other", own: "Talking to my kids' teachers" });
    expect(await onboarding.chooseReason("own-2", "other", "x".repeat(300))).toBe(true);
    expect((await onboarding.getStartState("own-2")).own).toHaveLength(120);
    expect(await onboarding.chooseReason("own-3", "other")).toBe(true);
    expect(await onboarding.getStartState("own-3")).toMatchObject({ reason: "other", own: null });
    expect(await onboarding.chooseReason("own-4", "meetings", "ignored")).toBe(true);
    expect((await onboarding.getStartState("own-4")).own).toBeNull();
  });

  it("skips every step at once: an account gets the default daily goal, a guest is asked when they sign up", async () => {
    const goal = await import("../../src/lib/goal/service");
    expect(await onboarding.needsStart("own-3")).toBe(true);
    await onboarding.skipStart("own-3", false);
    expect(await onboarding.needsStart("own-3")).toBe(false);
    expect(await goal.chosenGoal("own-3")).toBe(10);

    await goal.setGoal("own-4", 20);
    await onboarding.skipStart("own-4", false);
    expect(await goal.chosenGoal("own-4")).toBe(20); // a goal already picked stays

    await onboarding.skipStart("guest-1", true);
    expect(await onboarding.needsStart("guest-1")).toBe(false);
    expect(await goal.chosenGoal("guest-1")).toBeNull();
  });

  it("keeps a reason as the learner's first goal, without an AI call", async () => {
    const prefs = JSON.parse((await db.getAppState("acct", "curriculum_preferences")) ?? "{}");
    expect(prefs.goals?.[0]).toMatchObject({ text: "Speak up in meetings", by: "you" });
  });

  it("sends someone new through Getting to know you, and not someone who already recorded", async () => {
    await sql`INSERT INTO "user" (id, name, email, is_anonymous) VALUES ('fresh', 'F', 'f@example.test', false), ('old', 'O', 'o@example.test', false)`;
    expect(await onboarding.needsStart("fresh")).toBe(true);
    await db.createSession("old", { source: "meeting", topic: "Sync", durationSec: 60 });
    expect(await onboarding.needsStart("old")).toBe(false);
  });
});
