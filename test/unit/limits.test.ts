import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

/**
 * Plans and spending limits against a real PostgreSQL, in a scratch database created and dropped here. Needs
 * DATABASE_URL (CI sets it); skipped without it.
 */
const BASE = process.env.DATABASE_URL;
const scratch = `talk_limits_${process.pid}_${Date.now()}`;
const urlFor = (db: string) => {
  const u = new URL(BASE!);
  u.pathname = `/${db}`;
  return u.toString();
};

type Limits = typeof import("../../src/lib/limits");
type Db = typeof import("../../src/lib/db");
let limits: Limits;
let db: Db;
let sql: postgres.Sql;
let admin: postgres.Sql;
const NOW = new Date();
const meter = { network: "net-a" };

async function makeUser(id: string, opts: { guest?: boolean; createdAt?: Date; email?: string } = {}) {
  await sql`INSERT INTO "user" (id, name, email, is_anonymous, created_at)
            VALUES (${id}, ${id}, ${opts.email ?? `${id}@example.test`}, ${opts.guest ?? false}, ${(opts.createdAt ?? new Date(NOW.getTime() - 3600_000)).toISOString()})`;
}

async function spend(userId: string | null, cost: number, service = "azure-pronunciation") {
  await sql`INSERT INTO usage_events (user_id, at, activity, service, units, cost) VALUES (${userId}, now(), 'analysis', ${service}, '{}'::jsonb, ${cost})`;
}

describe.skipIf(!BASE)("plans and limits on PostgreSQL", () => {
  beforeAll(async () => {
    admin = postgres(BASE!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${scratch}"`);
    sql = postgres(urlFor(scratch), { max: 2, onnotice: () => {} });
    await migrate(drizzle(sql), { migrationsFolder: path.join(__dirname, "../../drizzle") });
    process.env.DATABASE_URL = urlFor(scratch);
    process.env.TALK_OWNER_EMAIL = "boss@example.test";
    db = await import("../../src/lib/db");
    limits = await import("../../src/lib/limits");
  });

  beforeEach(async () => {
    await sql`DELETE FROM usage_events`;
    await sql`DELETE FROM limit_alerts`;
    limits.resetLimitsCache();
    process.env.TALK_BUDGET_MONTHLY_USD = "0"; // the budget warnings have their own tests below
  });

  afterAll(async () => {
    await db?.closeDb();
    await sql?.end();
    process.env.DATABASE_URL = BASE;
    delete process.env.TALK_OWNER_EMAIL;
    delete process.env.TALK_BUDGET_MONTHLY_USD;
    await admin.unsafe(`DROP DATABASE IF EXISTS "${scratch}" WITH (FORCE)`);
    await admin.end();
  });

  it("counts a free account's minutes and stops at the limit with a clear message", async () => {
    await makeUser("free1");
    const first = await limits.checkCanAnalyse("free1", null);
    expect(first.leftSec).toBe(3600);
    expect(await limits.chargeSpeech("free1", { kind: "recording", ref: "s1", seconds: 3000, meter: null })).toBe(true);
    // The same recording booked again (a retried job) costs nothing more.
    expect(await limits.chargeSpeech("free1", { kind: "recording", ref: "s1", seconds: 3000, meter: null })).toBe(false);
    expect((await limits.checkCanAnalyse("free1", null)).leftSec).toBe(600);
    await limits.chargeSpeech("free1", { kind: "drill", ref: "d1", seconds: 598, meter: null });
    const err = await limits.checkCanAnalyse("free1", null).catch((e) => e);
    expect(limits.isLimitError(err)).toBe(true);
    expect(err.code).toBe("minutes");
    expect(err.status).toBe(402);
    expect(err.message).toContain("60 free minutes");
    expect(err.action).toEqual({ label: "See plans", href: "/pricing", buy: { item: "pro", label: "Get Pro" } });
    const res = limits.limitResponse(err);
    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ error: err.message, limit: { code: "minutes" } });
  });

  it("uses top-up minutes after the plan's, and keeps what's left of them", async () => {
    await makeUser("topup1");
    await limits.chargeSpeech("topup1", { kind: "recording", ref: "t1", seconds: 3600, meter: null });
    expect(await db.addMinuteCredits("topup1", { seconds: 75 * 60, source: "top-up", ref: "pay_1" })).toBe(true);
    expect(await db.addMinuteCredits("topup1", { seconds: 75 * 60, source: "top-up", ref: "pay_1" })).toBe(false);
    let s = await limits.minutesStatus("topup1");
    expect(s.creditsSec).toBe(4500);
    expect(s.leftSec).toBe(4500);
    await limits.chargeSpeech("topup1", { kind: "recording", ref: "t2", seconds: 600, meter: null });
    s = await limits.minutesStatus("topup1");
    expect(s.creditsSec).toBe(3900);
    expect(s.usedSec).toBe(3600); // plan minutes used; the 600 came from the top-up
  });

  it("gives Pro 150 minutes while the billing period lasts", async () => {
    await makeUser("pro1");
    await db.setBillingPlan("pro1", { plan: "pro", periodStart: new Date(NOW.getTime() - 86400_000), periodEnd: new Date(NOW.getTime() + 20 * 86400_000) });
    const s = await limits.minutesStatus("pro1");
    expect(s.plan).toBe("pro");
    expect(s.leftSec).toBe(9000);
    await db.setBillingPlan("pro1", { plan: "pro", periodStart: new Date(NOW.getTime() - 40 * 86400_000), periodEnd: new Date(NOW.getTime() - 3600_000) });
    expect((await limits.minutesStatus("pro1")).plan).toBe("free");
  });

  it("never limits the owner or the built-in user", async () => {
    await makeUser("boss", { email: "boss@example.test" });
    await spend("boss", 50);
    expect((await limits.checkCanAnalyse("boss", null)).leftSec).toBe(Infinity);
    expect((await limits.checkCanAnalyse("owner", null)).leftSec).toBe(Infinity);
  });

  it("gives a guest 5 minutes, and caps guests on one network per day", async () => {
    await makeUser("guest1", { guest: true });
    expect((await limits.checkCanAnalyse("guest1", meter)).leftSec).toBe(300);
    await limits.chargeSpeech("guest1", { kind: "recording", ref: "g1", seconds: 298, meter });
    expect(await limits.checkCanAnalyse("guest1", meter).catch((e) => e.action)).toEqual({ label: "Create a free account", href: "/signup" });
    // Two more guests from the same network use up its 15 minutes for the day.
    for (const g of ["guest2", "guest3"]) {
      await makeUser(g, { guest: true });
      const { leftSec } = await limits.checkCanAnalyse(g, meter);
      await limits.chargeSpeech(g, { kind: "recording", ref: `r-${g}`, seconds: leftSec, meter });
    }
    await makeUser("guest5", { guest: true });
    expect(await limits.checkCanAnalyse("guest5", meter).catch((e) => e.code)).toBe("guest-network");
    expect((await limits.checkCanAnalyse("guest5", { network: "net-b" })).leftSec).toBe(300);
    const [row] = await sql`SELECT guest, network FROM speech_usage WHERE ref = 'g1'`;
    expect(row).toEqual({ guest: true, network: "net-a" });
  });

  it("shares one guest's minutes among all guests on one phone, ever, whatever the network", async () => {
    const phone = { network: "net-p1", device: "phone-1" };
    await makeUser("pguest1", { guest: true });
    await limits.chargeSpeech("pguest1", { kind: "recording", ref: "p1", seconds: 200, meter: phone });
    // The app deleted and installed again: a new guest on the same phone, on another network, has what's left.
    await makeUser("pguest2", { guest: true });
    const moved = { network: "net-p2", device: "phone-1" };
    expect((await limits.checkCanAnalyse("pguest2", moved)).leftSec).toBe(100);
    expect((await limits.minutesStatus("pguest2", NOW, moved)).leftSec).toBe(100);
    expect((await limits.minutesStatus("pguest2")).leftSec).toBe(300);
    await limits.chargeSpeech("pguest2", { kind: "recording", ref: "p2", seconds: 98, meter: moved });
    await makeUser("pguest3", { guest: true });
    expect(await limits.checkCanAnalyse("pguest3", { network: "net-p3", device: "phone-1" }).catch((e) => e.code)).toBe("guest-device");
    expect(await limits.checkCanAnalyse("pguest3", { network: "net-p3", device: "phone-1" }).catch((e) => e.status)).toBe(402);
    // Another phone, and the website (no device), are untouched.
    expect((await limits.checkCanAnalyse("pguest3", { network: "net-p3", device: "phone-2" })).leftSec).toBe(300);
    expect((await limits.checkCanAnalyse("pguest3", { network: "net-p3" })).leftSec).toBe(300);
    const [row] = await sql`SELECT device FROM speech_usage WHERE ref = 'p1'`;
    expect(row.device).toBe("phone-1");
  });

  it("stops one account that spends too much in a day", async () => {
    await makeUser("busy1");
    await spend("busy1", 1.6);
    const err = await limits.checkCanAnalyse("busy1", null).catch((e) => e);
    expect(err.code).toBe("daily");
    expect(err.status).toBe(429);
  });

  it("has no daily pool: many free accounts spending in one day stop nobody", async () => {
    await makeUser("f-a");
    await makeUser("f-b");
    for (let i = 0; i < 4; i++) {
      await makeUser(`f-many${i}`);
      await spend(`f-many${i}`, 1.1); // $4.40 today across free accounts, far past the old $0.30 pool
    }
    limits.resetLimitsCache();
    expect((await limits.checkCanAnalyse("f-b", null)).leftSec).toBe(3600);
  });

  it("tells the owner at 50%, 80% and 100% of a provider's month, once each, and pauses free checks only at 100%", async () => {
    const { sentToLog } = await import("../../src/lib/accounts/email");
    sentToLog.length = 0;
    const old = new Date(Date.now() - 2 * 3600_000).toISOString(); // not in the last hour, so no "fast" warning
    const spendOld = (cost: number) => sql`INSERT INTO usage_events (user_id, at, activity, service, units, cost) VALUES (null, ${old}, 'analysis', 'openai-transcribe', '{}'::jsonb, ${cost})`;
    const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
    if (new Date(old) < monthStart) return; // the first two hours of a month: the old spend would fall in last month
    await makeUser("f-c");
    await spendOld(5.2);
    let o = await limits.overview(new Date(), true);
    expect(o.alerts.map((a) => a.kind)).toEqual(["openai-month-50"]);
    expect(sentToLog.map((e) => e.subject)).toEqual(["Talk: OpenAI is at 50% of this month's limit"]);
    expect(sentToLog[0].to).toBe("boss@example.test");
    expect(sentToLog[0].text).toContain("$5.20");
    expect(sentToLog[0].text).toContain("TALK_OPENAI_MONTHLY_USD");
    // Looking again sends nothing new.
    await limits.overview(new Date(), true);
    expect(sentToLog).toHaveLength(1);
    await spendOld(3);
    o = await limits.overview(new Date(), true);
    expect(o.alerts.map((a) => a.kind).sort()).toEqual(["openai-month-50", "openai-month-80"]);
    expect((await limits.checkCanAnalyse("f-c", null)).leftSec).toBe(3600); // 82%: still open
    await spendOld(2);
    limits.resetLimitsCache();
    const err = await limits.checkCanAnalyse("f-c", null).catch((e) => e);
    expect(err.code).toBe("busy");
    expect(err.message).not.toContain("tomorrow");
    expect(sentToLog.map((e) => e.subject)).toContain("Talk: OpenAI has reached this month's limit");
    expect(sentToLog).toHaveLength(3);
    // Pro isn't paused.
    await makeUser("pro2");
    await db.setBillingPlan("pro2", { plan: "pro", periodStart: new Date(NOW.getTime() - 86400_000), periodEnd: new Date(NOW.getTime() + 86400_000) });
    expect((await limits.checkCanAnalyse("pro2", null)).leftSec).toBe(9000);
  });

  it("tells the owner once a day when an hour spends unusually fast, and posts to Slack when a webhook is set", async () => {
    const { sentToLog } = await import("../../src/lib/accounts/email");
    sentToLog.length = 0;
    const posts: { url: string; body: string }[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      posts.push({ url: String(url), body: String(init.body) });
      return new Response("ok");
    }) as typeof fetch;
    process.env.TALK_ALERT_SLACK_WEBHOOK = "https://hooks.slack.test/abc";
    try {
      await spend(null, 0.6, "azure-pronunciation"); // $0.60 in the last hour: 6% of Azure's $10 month
      const o = await limits.overview(new Date(), true);
      expect(o.alerts.map((a) => a.kind)).toEqual(["azure-fast"]);
      await spend(null, 0.6, "azure-pronunciation");
      await limits.overview(new Date(), true);
      expect(sentToLog.map((e) => e.subject)).toEqual(["Talk: Azure Speech spending is unusually fast"]);
      expect(posts).toHaveLength(1);
      expect(posts[0].url).toBe("https://hooks.slack.test/abc");
      expect(JSON.parse(posts[0].body).text).toContain("unusually fast");
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.TALK_ALERT_SLACK_WEBHOOK;
    }
  });

  /** Spending on a given day, for tests that look at a month from a fixed "now". */
  const spendAt = (at: string, cost: number, service = "azure-pronunciation", userId: string | null = null) =>
    sql`INSERT INTO usage_events (user_id, at, activity, service, units, cost) VALUES (${userId}, ${at}, 'analysis', ${service}, '{}'::jsonb, ${cost})`;

  it("tells the owner early, once each, that Azure and OpenAI together will pass the month's budget, his own recordings included", async () => {
    const { sentToLog } = await import("../../src/lib/accounts/email");
    sentToLog.length = 0;
    delete process.env.TALK_BUDGET_MONTHLY_USD; // $50, $10 of it for promotion
    Object.assign(process.env, { LLM_PROVIDER: "openai", TALK_AZURE_MONTHLY_USD: "1000", TALK_OPENAI_MONTHLY_USD: "1000" });
    const budget = () => sentToLog.filter((e) => e.subject.includes("budget"));
    try {
      await spendAt("2031-03-05T10:00:00Z", 6, "azure-pronunciation", "boss");
      await limits.overview(new Date("2031-03-06T12:00:00Z"), true);
      expect(budget()).toHaveLength(0); // under a fifth of the budget: too early to call it a trend
      await spendAt("2031-03-07T10:00:00Z", 6, "llm");
      const o = await limits.overview(new Date("2031-03-08T00:00:00Z"), true);
      expect(o.alerts.map((a) => a.kind)).toEqual(["budget-pace"]);
      expect(budget()).toHaveLength(1);
      expect(budget()[0].subject).toBe("Talk: this month is on course to pass the budget");
      expect(budget()[0].text).toContain("$12.00 this month: $6.00 on Azure Speech and $6.00 on OpenAI");
      expect(budget()[0].text).toContain("the $40.00 that Talk's $50.00 budget leaves");
      expect(budget()[0].text).toContain("ends at about $53.14"); // 12 + 12/7 a day for 24 days
      expect(budget()[0].text).toContain("$6.00 of it is your own recordings");
      await limits.overview(new Date("2031-03-08T01:00:00Z"), true);
      expect(budget()).toHaveLength(1);
      await spendAt("2031-03-08T02:00:00Z", 21);
      await limits.overview(new Date("2031-03-08T12:00:00Z"), true);
      await spendAt("2031-03-08T13:00:00Z", 8);
      await limits.overview(new Date("2031-03-08T14:00:00Z"), true);
      await limits.overview(new Date("2031-03-08T15:00:00Z"), true);
      expect(budget().map((e) => e.subject).slice(1)).toEqual(["Talk: 80% of this month's budget for voice and AI checks is spent", "Talk: this month's budget for voice and AI checks is spent"]);
      // It only warns: the owner and everyone else carry on.
      await makeUser("f-budget");
      expect((await limits.checkCanAnalyse("boss", null)).leftSec).toBe(Infinity);
      expect((await limits.checkCanAnalyse("f-budget", null)).leftSec).toBe(3600);
    } finally {
      for (const k of ["LLM_PROVIDER", "TALK_AZURE_MONTHLY_USD", "TALK_OPENAI_MONTHLY_USD"]) delete process.env[k];
    }
  });

  it("tells the owner once per top-up that OpenAI's credit is running low", async () => {
    const { sentToLog } = await import("../../src/lib/accounts/email");
    sentToLog.length = 0;
    Object.assign(process.env, { LLM_PROVIDER: "openai", TALK_OPENAI_CREDIT: "10@2031-03-01", TALK_OPENAI_OTHER_DAILY_USD: "0.5" });
    const credit = () => sentToLog.filter((e) => e.subject === "Talk: OpenAI's credit is running low");
    try {
      await spendAt("2031-02-20T10:00:00Z", 5, "llm"); // before the balance was read
      await limits.overview(new Date("2031-03-05T00:00:00Z"), true);
      expect(credit()).toHaveLength(0); // $8 left at $0.50 a day
      await spendAt("2031-03-05T10:00:00Z", 1.4, "llm");
      const o = await limits.overview(new Date("2031-03-09T00:00:00Z"), true); // 10 - 1.4 - 8 x 0.5 = 4.6, at 0.7 a day
      expect(o.alerts.map((a) => a.kind)).toEqual(["openai-credit-low"]);
      expect(credit()).toHaveLength(1);
      expect(credit()[0].text).toContain("About $4.60 of OpenAI credit is left. At the recent pace it lasts about 6 days.");
      await limits.overview(new Date("2031-03-10T00:00:00Z"), true);
      expect(credit()).toHaveLength(1);
      // Topped up: quiet again, and able to warn again.
      process.env.TALK_OPENAI_CREDIT = "20@2031-03-10";
      await limits.overview(new Date("2031-03-10T12:00:00Z"), true);
      expect(credit()).toHaveLength(1);
      await limits.overview(new Date("2031-04-20T00:00:00Z"), true);
      expect(credit()).toHaveLength(2);
    } finally {
      for (const k of ["LLM_PROVIDER", "TALK_OPENAI_CREDIT", "TALK_OPENAI_OTHER_DAILY_USD"]) delete process.env[k];
    }
  });

  it("counts requests for rate limits", async () => {
    const { rateLimit, RULES } = await import("../../src/lib/limits/rate");
    const t = Date.UTC(2026, 10, 29, 12, 5, 0);
    for (let i = 0; i < RULES.upload.max; i++) expect((await rateLimit("upload", "u:x", t)).ok).toBe(true);
    const over = await rateLimit("upload", "u:x", t);
    expect(over.ok).toBe(false);
    expect(!over.ok && over.retryAfterSec).toBe(55 * 60);
    expect((await rateLimit("upload", "u:y", t)).ok).toBe(true);
    expect((await rateLimit("upload", "u:x", t + 3600_000)).ok).toBe(true);
  });

  it("moves a guest's minutes into their account and counts sign-ups per network", async () => {
    await makeUser("guest9", { guest: true });
    await makeUser("acct9");
    await limits.chargeSpeech("guest9", { kind: "recording", ref: "g9", seconds: 120, meter });
    await db.moveUserData("guest9", "acct9");
    const [row] = await sql`SELECT user_id, guest FROM speech_usage WHERE ref = 'g9'`;
    expect(row).toEqual({ user_id: "acct9", guest: true });
    for (const ip of ["198.51.100.7", "198.51.100.9"]) await db.logSignIn({ userId: null, method: "sign-up", outcome: "ok", ip }, 30);
    await db.logSignIn({ userId: null, method: "sign-up", outcome: "failed", ip: "198.51.100.10" }, 30);
    expect(await db.signUpsFromNetwork("198.51.100.", new Date(Date.now() - 86400_000))).toBe(2);
    expect(await db.signUpsFromNetwork("198.51.10.", new Date(Date.now() - 86400_000))).toBe(0);
  });

  it("lets exactly the network's limit through when 60 sign-ups from one network arrive at once (TAL-65)", async () => {
    const since = new Date(Date.now() - 86400_000);
    const ids = await Promise.all(Array.from({ length: 60 }, (_, i) => db.reserveSignUp("203.0.113.", `203.0.113.${i}`, since, 50)));
    expect(ids.filter((id) => id !== null)).toHaveLength(50);
    expect(await db.signUpsFromNetwork("203.0.113.", since)).toBe(50);
    // A sign-up that didn't make an account gives its place back; one that did keeps it, now with its person.
    const [failed, made] = ids.filter((id): id is number => id !== null);
    await makeUser("burst1");
    await db.settleSignIn(failed, { userId: null, outcome: "failed" });
    await db.settleSignIn(made, { userId: "burst1", outcome: "ok" });
    expect(await db.signUpsFromNetwork("203.0.113.", since)).toBe(49);
    const [row] = await sql`SELECT user_id, outcome FROM sign_in_events WHERE id = ${made}`;
    expect(row).toEqual({ user_id: "burst1", outcome: "ok" });
    expect(await db.reserveSignUp("203.0.113.", "203.0.113.99", since, 50)).not.toBeNull();
    expect(await db.reserveSignUp("203.0.113.", "203.0.113.98", since, 50)).toBeNull();
    // Another network is untouched.
    expect(await db.reserveSignUp("203.0.114.", "203.0.114.1", since, 50)).not.toBeNull();
  });

  it("shows minutes and spend per account for the admin dashboard", async () => {
    await makeUser("view1");
    await limits.chargeSpeech("view1", { kind: "recording", ref: "v1", seconds: 600, meter: null });
    await spend("view1", 0.42);
    const [row] = await sql`SELECT plan, speech_min_today, speech_min_30d, spend_today, credits_min_left FROM account_usage WHERE user_id = 'view1'`;
    expect(row).toEqual({ plan: "free", speech_min_today: 10, speech_min_30d: 10, spend_today: 0.42, credits_min_left: 0 });
  });

  it("says free recordings are paused before anyone talks, and tells who asked once they are open again", async () => {
    const { sendReopenNotes } = await import("../../src/lib/limits/reopen");
    await makeUser("late-guest", { guest: true });
    await makeUser("late-pro");
    await db.setBillingPlan("late-pro", { plan: "pro", periodStart: new Date(NOW.getTime() - 86400_000), periodEnd: new Date(NOW.getTime() + 86400_000) });
    expect(await limits.refusalNow("late-guest", null)).toBeNull();
    await spend(null, 10);
    limits.resetLimitsCache();
    const refusal = await limits.refusalNow("late-guest", null);
    expect(refusal?.code).toBe("busy");
    expect(refusal?.until).toBe(new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth() + 1, 1)).toISOString());
    expect(await limits.freeChecksPaused("late-guest")).toBe(true);
    expect(await limits.freeChecksPaused("late-pro")).toBe(false);

    await db.saveSignupSource("late-guest", { source: "tiktok", medium: null, campaign: null, content: "video-1" });
    await db.putReopenNote("late-guest", "wrong@example.test");
    await db.putReopenNote("late-guest", "late@example.test");
    const mails: { to: string; link?: { url: string } }[] = [];
    const send = async (e: { to: string; link?: { url: string } }) => void mails.push(e);
    expect(await sendReopenNotes(send, "https://talk.test"), "still paused").toBe(0);

    await sql`DELETE FROM usage_events`;
    // The email service is down: the address stays for the next run.
    expect(await sendReopenNotes(async () => Promise.reject(new Error("down")), "https://talk.test")).toBe(0);
    expect(await sendReopenNotes(send, "https://talk.test")).toBe(1);
    expect(mails).toMatchObject([{ to: "late@example.test", link: { url: "https://talk.test/?utm_source=tiktok&utm_content=video-1" } }]);
    expect(await sql`SELECT * FROM reopen_notes`, "the address is gone once it was used").toHaveLength(0);
    expect(await sendReopenNotes(send, "https://talk.test")).toBe(0);
  });

  it("moves the address left while paused into the account, and gives it back in the download", async () => {
    await makeUser("note-guest", { guest: true });
    await makeUser("note-account");
    await db.putReopenNote("note-guest", "note@example.test");
    await db.moveUserData("note-guest", "note-account");
    expect((await db.exportUserData("note-account")).waitingForFreeMinutes).toMatchObject([{ email: "note@example.test" }]);
    await sql`DELETE FROM reopen_notes`;
  });
});
