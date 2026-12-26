import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Accounts against a real PostgreSQL: sign-up with the email check, sign-in, password reset, desktop keys, the
 * sign-in log, and a guest's data moving into their account. Needs DATABASE_URL; skipped without it. Runs in its own
 * scratch database, created and dropped here.
 */
const BASE = process.env.DATABASE_URL;
const scratch = `talk_accounts_${process.pid}_${Date.now()}`;
const urlFor = (db: string) => {
  const u = new URL(BASE!);
  u.pathname = `/${db}`;
  return u.toString();
};
const ORIGIN = "http://localhost:3000";

let sql: postgres.Sql;
let admin: postgres.Sql;
let db: typeof import("../../src/lib/db");
let accounts: typeof import("../../src/lib/accounts/auth");
let email: typeof import("../../src/lib/accounts/email");
let desktop: typeof import("../../src/lib/accounts/desktop");
let requestUserId: typeof import("../../src/lib/auth").requestUserId;

/** Calls Better Auth the way the browser does, keeping its cookies. */
class Browser {
  cookies = new Map<string, string>();
  async call(pathname: string, body?: unknown, method = body === undefined ? "GET" : "POST") {
    const headers = new Headers({ origin: ORIGIN, "x-forwarded-for": "203.0.113.7" });
    if (body !== undefined) headers.set("content-type", "application/json");
    if (this.cookies.size) headers.set("cookie", [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "));
    const res = await accounts.auth().handler(new Request(ORIGIN + "/api/auth" + pathname, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }));
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const [k, ...v] = pair.split("=");
      if (/Max-Age=0/i.test(c) || v.join("=") === "") this.cookies.delete(k);
      else this.cookies.set(k, v.join("="));
    }
    return res;
  }
  async userId() {
    const headers = new Headers({ cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ") });
    return requestUserId(new Request(ORIGIN, { headers }));
  }
}

const lastLink = () => {
  const url = email.sentToLog.at(-1)?.link?.url;
  if (!url) throw new Error("no email link");
  return new URL(url);
};

describe.skipIf(!BASE)("accounts", () => {
  beforeAll(async () => {
    admin = postgres(BASE!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${scratch}"`);
    sql = postgres(urlFor(scratch), { max: 1, onnotice: () => {} });
    await migrate(drizzle(sql), { migrationsFolder: path.join(__dirname, "../../drizzle") });
    process.env.DATABASE_URL = urlFor(scratch);
    process.env.BETTER_AUTH_URL = ORIGIN;
    delete process.env.RESEND_API_KEY;
    delete process.env.TURNSTILE_SECRET_KEY;
    delete process.env.TALK_ALLOW_OPEN;
    process.env.TALK_OWNER_EMAIL = "owner@example.test";
    const storage = await import("../../src/lib/storage");
    const { fileStore } = await import("../../src/lib/storage/store");
    storage.setStore(fileStore(path.join("/tmp", scratch)));
    db = await import("../../src/lib/db");
    accounts = await import("../../src/lib/accounts/auth");
    email = await import("../../src/lib/accounts/email");
    desktop = await import("../../src/lib/accounts/desktop");
    ({ requestUserId } = await import("../../src/lib/auth"));
  });

  afterAll(async () => {
    await sql?.end();
    await db?.closeDb();
    process.env.DATABASE_URL = BASE;
    await admin.unsafe(`DROP DATABASE IF EXISTS "${scratch}" WITH (FORCE)`);
    await admin.end();
  });

  it("signs up, needs the email check, then signs in", async () => {
    const b = new Browser();
    const up = await b.call("/sign-up/email", { email: "Ada@Example.test", password: "correct horse", name: "ada" });
    expect(up.status).toBe(200);
    expect(await b.userId()).toBeNull(); // not signed in until the email is checked
    expect(email.sentToLog.at(-1)?.to).toBe("ada@example.test");

    // Signing in before the check is refused (and sends a new link).
    const early = await b.call("/sign-in/email", { email: "ada@example.test", password: "correct horse" });
    expect(early.status).toBe(403);

    // The link signs them in and lands on the check-email page, which sends them on to Today.
    const link = lastLink();
    const verified = await b.call(link.pathname.replace("/api/auth", "") + link.search);
    expect(verified.status).toBe(302);
    expect(verified.headers.get("location")).toContain("/check-email?verified=1");
    const id = await b.userId();
    expect(id).toBeTruthy();

    const other = new Browser();
    expect((await other.call("/sign-in/email", { email: "ada@example.test", password: "wrong one!" })).status).toBe(401);
    expect((await other.call("/sign-in/email", { email: "ada@example.test", password: "correct horse" })).status).toBe(200);
    expect(await other.userId()).toBe(id);

    // Every attempt is logged with the account it was aimed at, never the password.
    const log = await db.listSignIns(id!);
    expect(log.map((e) => `${e.method}:${e.outcome}`)).toEqual(expect.arrayContaining(["sign-up:ok", "password:unverified", "email-link:ok", "password:failed", "password:ok"]));
    expect(log.every((e) => e.ip === "203.0.113.7")).toBe(true);
  });

  it("resets a password by email and signs out everywhere", async () => {
    const b = new Browser();
    await b.call("/sign-in/email", { email: "ada@example.test", password: "correct horse" });
    expect(await b.userId()).toBeTruthy();
    expect((await b.call("/request-password-reset", { email: "ada@example.test", redirectTo: "/reset-password" })).status).toBe(200);
    const link = lastLink();
    const landing = await new Browser().call(link.pathname.replace("/api/auth", "") + link.search);
    const token = new URL(landing.headers.get("location")!, ORIGIN).searchParams.get("token")!;
    expect(token).toBeTruthy();
    expect((await new Browser().call("/reset-password", { token, newPassword: "battery staple" })).status).toBe(200);
    expect(await b.userId()).toBeNull();
    expect((await new Browser().call("/sign-in/email", { email: "ada@example.test", password: "battery staple" })).status).toBe(200);
    // Asking for a reset for an unknown address looks the same, so it can't be used to find accounts.
    expect((await new Browser().call("/request-password-reset", { email: "nobody@example.test", redirectTo: "/reset-password" })).status).toBe(200);
  });

  it("gives each desktop app its own key through a one-time code", async () => {
    const b = new Browser();
    await b.call("/sign-in/email", { email: "ada@example.test", password: "battery staple" });
    const id = (await b.userId())!;
    const code = await desktop.issueDesktopCode(id);
    const token = await desktop.exchangeDesktopCode(code, "Ada's laptop");
    expect(token).toMatch(/^talk_/);
    expect(await desktop.exchangeDesktopCode(code, "again")).toBeNull(); // works once
    const keyed = new Request(ORIGIN, { headers: { authorization: `Bearer ${token}` } });
    expect(await requestUserId(keyed)).toBe(id);
    expect(await requestUserId(new Request(ORIGIN, { headers: { authorization: "Bearer talk_wrong" } }))).toBeNull();
    const [key] = await db.listDesktopKeys(id);
    expect(key).toMatchObject({ label: "Ada's laptop" });
    expect(key.lastUsedAt).toBeTruthy();
    // The app's own window signs in with the key (lessons open there); a wrong key gets nothing.
    const { POST } = await import("../../src/app/api/desktop/session/route");
    const ask = (key: string) => POST(new Request(`${ORIGIN}/api/desktop/session`, { method: "POST", headers: { authorization: `Bearer ${key}`, "user-agent": "Talk window" } }));
    const refused = await ask("talk_wrong");
    expect(refused.status).toBe(401);
    expect(refused.headers.getSetCookie()).toEqual([]);
    const started = await ask(token!);
    expect(started.status).toBe(200);
    const cookie = started.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const inWindow = () => requestUserId(new Request(ORIGIN, { headers: { cookie } }));
    expect(await inWindow()).toBe(id);
    // Not one of Better Auth's own addresses: nobody can ask for a session there.
    expect((await b.call("/talk/desktop-session", { userId: id, keyId: key.id })).status).toBe(404);
    // Someone else can't remove it; the owner can, and the key and the window's session stop working at once.
    await db.deleteDesktopKey("owner", key.id);
    expect(await requestUserId(keyed)).toBe(id);
    expect(await inWindow()).toBe(id);
    await db.deleteDesktopKey(id, key.id);
    expect(await requestUserId(keyed)).toBeNull();
    expect(await inWindow()).toBeNull();
    expect(await b.userId(), "other sessions of the account stay").toBe(id);
  });

  it("moves a guest's data into the account they sign in to", async () => {
    const b = new Browser();
    expect((await b.call("/sign-in/anonymous", {})).status).toBe(200);
    const guest = (await b.userId())!;
    expect(guest).toBeTruthy();
    const sid = await db.createSession(guest, { source: "practice", topic: "Guest try", durationSec: 30 });
    await db.setAppState(guest, "daily_goal", "10");
    const storage = await import("../../src/lib/storage");
    await storage.store().put(storage.clipKey(guest, sid, 0), Buffer.from("mp3"), "audio/mpeg");

    await b.call("/sign-in/email", { email: "ada@example.test", password: "battery staple" });
    const ada = (await b.userId())!;
    expect(ada).not.toBe(guest);
    expect((await db.getSession(ada, sid))?.topic).toBe("Guest try");
    expect(await db.getAppState(ada, "daily_goal")).toBe("10");
    expect(await storage.store().head(storage.clipKey(ada, sid, 0))).toBeTruthy();
    expect(await storage.store().head(storage.clipKey(guest, sid, 0))).toBeNull();
    // The empty guest is removed after the move.
    expect(await db.getUser(guest)).toBeNull();
  });

  it("remembers the link a new person came through, and moves it only into an account made after", async () => {
    const from = async (id: string) => (await sql`SELECT source, content FROM signup_sources WHERE user_id = ${id}`)[0] ?? null;
    const b = new Browser();
    b.cookies.set("talk_from", encodeURIComponent("utm_source=tiktok&utm_content=video-1"));
    await b.call("/sign-in/anonymous", {});
    const guest = (await b.userId())!;
    expect(await from(guest)).toEqual({ source: "tiktok", content: "video-1" });

    // The label's cookie is gone by the time they make an account: it comes with the guest's data.
    await sql`INSERT INTO "user" (id, name, email, created_at) VALUES ('src-new', 'n', 'src-new@example.test', now()), ('src-old', 'o', 'src-old@example.test', now() - interval '9 days')`;
    await db.moveUserData(guest, "src-old");
    expect(await from("src-old")).toBeNull();
    await db.moveUserData(guest, "src-new");
    expect(await from("src-new")).toEqual({ source: "tiktok", content: "video-1" });
    expect((await db.exportUserData("src-new")).cameFrom).toMatchObject([{ source: "tiktok" }]);

    // Signing up straight from the link.
    const c = new Browser();
    c.cookies.set("talk_from", encodeURIComponent("utm_source=reddit"));
    await c.call("/sign-up/email", { email: "via-reddit@example.test", password: "correct horse", name: "v" });
    expect(await from((await db.findUserIdByEmail("via-reddit@example.test"))!)).toEqual({ source: "reddit", content: null });
  });

  it("signs a guest in to the account they made by email, in the same browser, with their data", async () => {
    const b = new Browser();
    expect((await b.call("/sign-in/anonymous", {})).status).toBe(200);
    const guest = (await b.userId())!;
    const sid = await db.createSession(guest, { source: "practice", topic: "Guest warm-up", durationSec: 30 });

    expect((await b.call("/sign-up/email", { email: "grace@example.test", password: "guest made this", name: "grace" })).status).toBe(200);
    const link = lastLink();
    const verified = await b.call(link.pathname.replace("/api/auth", "") + link.search);
    expect(verified.status).toBe(302);

    // Signed in as the new account (not signed out), with the guest's work, and the guest gone.
    const grace = await b.userId();
    expect(grace).toBeTruthy();
    expect(grace).not.toBe(guest);
    expect((await db.getSession(grace!, sid))?.topic).toBe("Guest warm-up");
    expect(await db.getUser(guest)).toBeNull();
  });

  it("moves a guest's data when the email link is opened in another browser", async () => {
    const b = new Browser();
    expect((await b.call("/sign-in/anonymous", {})).status).toBe(200);
    const guest = (await b.userId())!;
    const sid = await db.createSession(guest, { source: "practice", topic: "Guest on the phone", durationSec: 30 });
    expect((await b.call("/sign-up/email", { email: "hopper@example.test", password: "guest made this", name: "hopper" })).status).toBe(200);

    const laptop = new Browser();
    const link = lastLink();
    expect((await laptop.call(link.pathname.replace("/api/auth", "") + link.search)).status).toBe(302);
    const hopper = await laptop.userId();
    expect(hopper).toBeTruthy();
    expect((await db.getSession(hopper!, sid))?.topic).toBe("Guest on the phone");
    expect(await db.getUser(guest)).toBeNull();
  });

  it("keeps the account's own row when both have one", async () => {
    await sql`INSERT INTO "user" (id, name, email) VALUES ('from-u', 'f', 'f@example.test'), ('to-u', 't', 't@example.test')`;
    await db.setAppState("from-u", "k", "guest");
    await db.setAppState("to-u", "k", "account");
    await db.setAppState("from-u", "only-guest", "yes");
    await db.saveVoiceProfile("from-u", [1], 1);
    // The same desktop upload under both: both recordings stay, and moving doesn't trip over it.
    for (const u of ["from-u", "to-u"]) {
      const id = await db.createSession(u, { source: "meeting", topic: null, durationSec: 60 });
      await db.createAnalysisJob(u, { id: `job-${u}`, kind: "recording", queue: "analysis", sessionId: id, input: {}, uploadKey: "same" }, async () => {});
    }
    await db.moveUserData("from-u", "to-u");
    expect(await db.listSessions("to-u")).toHaveLength(2);
    expect(await db.getAppState("to-u", "k")).toBe("account");
    expect(await db.getAppState("to-u", "only-guest")).toBe("yes");
    expect((await db.getVoiceProfile("to-u"))?.recordings).toBe(1);
  });

  it("gives the built-in user's data to the owner once their email is checked", async () => {
    const sid = await db.createSession("owner", { source: "meeting", topic: "Old data", durationSec: 60 });
    const b = new Browser();
    await b.call("/sign-up/email", { email: "owner@example.test", password: "owner password", name: "owner" });
    expect(await db.getSession("owner", sid)).toBeTruthy(); // not before the check
    const link = lastLink();
    await b.call(link.pathname.replace("/api/auth", "") + link.search);
    const me = (await b.userId())!;
    expect((await db.getSession(me, sid))?.topic).toBe("Old data");
    expect(await db.getSession("owner", sid)).toBeNull();
  });
  it("allows only a few new guests a day from one phone in the app", async () => {
    const phone = () => {
      const b = new Browser();
      b.cookies.set("talk_device", "phone-app-device-id-0123456789");
      return b;
    };
    for (let i = 0; i < 3; i++) expect((await phone().call("/sign-in/anonymous", {})).status).toBe(200);
    const refused = await phone().call("/sign-in/anonymous", {});
    expect(refused.status).toBe(429);
    expect((await refused.json()).message).toBe(accounts.GUEST_REFUSED_DEVICE);
    // Another phone on the same network still starts.
    const other = new Browser();
    other.cookies.set("talk_device", "another-phone-device-id-98765");
    expect((await other.call("/sign-in/anonymous", {})).status).toBe(200);
  });
});
