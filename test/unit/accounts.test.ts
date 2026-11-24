import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Server code awaits next/server's connection() before reading; outside a request it's a no-op.
vi.mock("next/server", () => ({ connection: async () => {} }));

import * as accounts from "../../src/lib/accounts";
import * as db from "../../src/lib/db";
import { clipFile } from "../../src/lib/clips";
import { createSessionToken, isValidSessionToken, userFromSessionToken } from "../../src/lib/session";
import { currentAccount, NoUserError, runAsUser } from "../../src/lib/user-context";
import { ACCOUNTS_SCHEMA as SCRIPT_SCHEMA, hashPassword as scriptHash, migrate, rollback } from "../../scripts/migrate-multi-user.mjs";
import type { Plan } from "../../src/lib/curriculum/planner";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "talk-accounts-"));
const env = { ...process.env };

beforeAll(() => {
  process.env.TALK_DATA_DIR = root;
  process.env.TALK_SESSION_SECRET = "test-secret";
  delete process.env.DATABASE_PATH;
  delete process.env.TALK_ALLOW_OPEN;
  delete process.env.TALK_PASSWORD;
});

afterAll(() => {
  db.closeDatabasesForTests();
  accounts.resetAccountsForTests();
  process.env = env;
  fs.rmSync(root, { recursive: true, force: true });
});

const plan = (reason: string): Plan => ({ version: 1, createdAt: new Date().toISOString(), recordings: 0, reason, chapters: [], graduated: [] });

describe("single-user data before the migration", () => {
  it("runs as the owner, in the data folder itself", () => {
    expect(accounts.multiUser()).toBe(false);
    expect(currentAccount().id).toBe("owner");
    expect(currentAccount().dir).toBe(root);
    db.createSession({ source: "practice", topic: "owner's first", durationSec: 30 });
    expect(fs.existsSync(path.join(root, "talk.db"))).toBe(true);
  });

  it("accepts only the owner's cookies", () => {
    expect(isValidSessionToken(createSessionToken("owner"))).toBe(true);
    expect(isValidSessionToken(createSessionToken("someone-else"))).toBe(false);
  });
});

describe("the migration", () => {
  it("refuses without an owner email or password", () => {
    expect(() => migrate({ dataDir: root, ownerEmail: "nope", ownerPassword: "long enough password" })).toThrow();
    expect(() => migrate({ dataDir: root, ownerEmail: "o@example.com", ownerPassword: "short" })).toThrow();
    expect(fs.existsSync(path.join(root, "accounts.db"))).toBe(false);
  });

  it("backs up, makes the owner account in place, and is safe to run twice", () => {
    const out = migrate({ dataDir: root, ownerEmail: "o@example.com", ownerPassword: "owner password 1" });
    expect(out).toContain("Backup of talk.db");
    expect(fs.readdirSync(path.join(root, "backups")).some((f) => f.startsWith("talk-before-multi-user-"))).toBe(true);
    expect(migrate({ dataDir: root, ownerEmail: "o@example.com", ownerPassword: "owner password 1" })).toContain("Already done");
    expect(accounts.multiUser()).toBe(true);
    const owner = accounts.verifyLogin("O@example.com", "owner password 1")!;
    expect(owner.id).toBe("owner");
    expect(owner.dir).toBe(root);
    expect(accounts.verifyLogin("o@example.com", "wrong password")).toBeNull();
    // The owner's data is still theirs.
    return runAsUser(owner, async () => expect((await db.listSessions()).map((s) => s.topic)).toEqual(["owner's first"]));
  });

  it("uses the same schema and password format as the app", () => {
    expect(SCRIPT_SCHEMA.replace(/\s+/g, " ")).toBe(accounts.ACCOUNTS_SCHEMA.replace(/\s+/g, " "));
    expect(accounts.verifyPassword("abc", scriptHash("abc"))).toBe(true);
  });
});

describe("data isolation between accounts", () => {
  let a: accounts.Account;
  let b: accounts.Account;
  let aSession: string;

  beforeAll(() => {
    a = accounts.createUser("a@example.com", "password for a");
    b = accounts.createUser("b@example.com", "password for b");
  });

  it("gives each account its own folder inside the data folder", () => {
    expect(a.dir).not.toBe(b.dir);
    expect(a.dir.startsWith(path.join(root, "users"))).toBe(true);
    expect(() => accounts.createUser("A@example.com", "another password")).toThrow(/already/);
  });

  it("keeps recordings apart", async () => {
    aSession = runAsUser(a, () => db.createSession({ source: "meeting", topic: "a's meeting", durationSec: 60 }));
    expect(await runAsUser(b, () => db.getSession(aSession))).toBeNull();
    expect((await runAsUser(b, () => db.listSessions())).length).toBe(0);
    expect((await runAsUser(a, () => db.listSessions())).map((s) => s.topic)).toEqual(["a's meeting"]);
    expect((await runAsUser(accounts.findUser("owner")!, () => db.listSessions())).map((s) => s.topic)).toEqual(["owner's first"]);
  });

  it("keeps clips apart", () => {
    const fa = runAsUser(a, () => clipFile(aSession, 0));
    const fb = runAsUser(b, () => clipFile(aSession, 0));
    expect(fa.startsWith(a.dir)).toBe(true);
    expect(fb.startsWith(b.dir)).toBe(true);
    expect(fa).not.toBe(fb);
  });

  it("keeps plans, preferences and spending apart", () => {
    runAsUser(a, () => db.savePlan(plan("a's plan")));
    expect(runAsUser(b, () => db.latestPlan())).toBeNull();
    expect(runAsUser(a, () => db.latestPlan())?.reason).toBe("a's plan");
    runAsUser(a, () => db.setAppState("curriculum_preferences", "a"));
    expect(runAsUser(b, () => db.getAppState("curriculum_preferences"))).toBeNull();
    runAsUser(a, () => db.insertUsageEvent({ at: new Date().toISOString(), activity: "goals", service: "openai", purpose: null, units: {}, cost: 0.01, sessionId: null }));
    return runAsUser(b, async () => expect(await db.listUsageEvents()).toEqual([]));
  });

  it("follows the account into later async work", async () => {
    const topic = await runAsUser(a, async () => {
      await new Promise((r) => setTimeout(r, 5));
      return (await db.listSessions())[0]?.topic;
    });
    expect(topic).toBe("a's meeting");
  });

  it("refuses to guess when no one is signed in", () => {
    expect(() => currentAccount()).toThrow(NoUserError);
  });

  it("signs sessions per account, and rejects forged ones", () => {
    const t = createSessionToken(a.id);
    expect(userFromSessionToken(t)).toBe(a.id);
    expect(isValidSessionToken(t)).toBe(true);
    const [, expires, mac] = t.split(".");
    expect(userFromSessionToken(`${b.id}.${expires}.${mac}`)).toBeNull();
    // Cookies from before accounts belong to the owner.
    const exp = String(Date.now() + 60_000);
    const legacyMac = crypto.createHmac("sha256", "test-secret").update(exp).digest("base64url");
    expect(userFromSessionToken(`${exp}.${legacyMac}`)).toBe("owner");
  });

  it("gives each account its own desktop keys", () => {
    const { id, token } = accounts.createApiToken(a.id, "Laptop");
    expect(accounts.userForApiToken(token)?.id).toBe(a.id);
    expect(accounts.userForApiToken("talk_not-a-key")).toBeNull();
    accounts.revokeApiToken(b.id, id); // someone else's key: nothing happens
    expect(accounts.userForApiToken(token)?.id).toBe(a.id);
    accounts.revokeApiToken(a.id, id);
    expect(accounts.userForApiToken(token)).toBeNull();
  });

  it("uses an invite once", () => {
    const code = accounts.createInvite("owner");
    expect(accounts.inviteIsOpen(code)).toBe(true);
    expect(accounts.redeemInvite(code, a.id)).toBe(true);
    expect(accounts.redeemInvite(code, b.id)).toBe(false);
  });
});

describe("rollback", () => {
  it("turns accounts off without touching anyone's data", () => {
    accounts.resetAccountsForTests();
    expect(rollback({ dataDir: root })).toContain("single-user again");
    expect(accounts.multiUser()).toBe(false);
    expect(fs.existsSync(path.join(root, "users"))).toBe(true);
    expect(currentAccount().id).toBe("owner");
    expect(isValidSessionToken(createSessionToken("someone-else"))).toBe(false);
  });
});
