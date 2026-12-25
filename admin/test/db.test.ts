import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/**
 * Reads a real PostgreSQL database built from the site's own migrations (../drizzle), so a change to the site's
 * tables that breaks the dashboard fails here. Runs when DATABASE_URL is set (CI has a PostgreSQL service), in a
 * scratch database it creates and drops.
 */
const BASE = process.env.DATABASE_URL;
const NAME = `talk_admin_test_${process.pid}`;
const MIGRATIONS = path.resolve(__dirname, "../../drizzle");

describe.skipIf(!BASE)("reading PostgreSQL", () => {
  let admin: ReturnType<typeof postgres>;
  let url: string;

  beforeAll(async () => {
    admin = postgres(BASE!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`drop database if exists ${NAME}`);
    await admin.unsafe(`create database ${NAME}`);
    const u = new URL(BASE!);
    u.pathname = `/${NAME}`;
    url = u.toString();
    const setup = postgres(url, { max: 1, onnotice: () => {} });
    const journal = JSON.parse(fs.readFileSync(path.join(MIGRATIONS, "meta/_journal.json"), "utf8")) as { entries: { tag: string }[] };
    for (const { tag } of journal.entries) {
      for (const stmt of fs.readFileSync(path.join(MIGRATIONS, `${tag}.sql`), "utf8").split("--> statement-breakpoint")) {
        if (stmt.trim()) await setup.unsafe(stmt);
      }
    }
    await setup.unsafe(`
      insert into "user" (id, name, email, email_verified, created_at) values ('u1', 'A', 'a@example.com', true, '2026-11-20T10:00:00Z');
      insert into sessions (id, user_id, created_at, source, topic, status, duration_sec, report)
        values ('s1', 'u1', now() - interval '1 hour', 'meeting', 'Sync', 'done', 90, '{"skills":{"grammar":80,"fluency":60},"pronunciation":{"transcript":"hello"},"coach":{"summary":"Nice"}}');
      insert into usage_events (user_id, at, activity, service, units, cost, session_id) values ('u1', now(), 'analysis', 'azure-pronunciation', '{"seconds":90}', 0.12, 's1');
      insert into usage_events (user_id, at, activity, service, units, cost) values (null, now(), 'analysis', 'llm', '{}', 0.5);
      insert into plans (user_id, version, created_at, plan) values ('u1', 1, now(), '{"chapters":[]}'), ('u1', 2, now(), '{"chapters":[{"id":"c1","title":"Pauses","skill":"fluency","state":"current","steps":[1,2]}]}');
      insert into step_progress (user_id, chapter_id, step_index, status, updated_at) values ('u1', 'c1', 0, 'done', now());
      insert into desktop_keys (id, user_id, label, token_hash, last_used_at) values ('k1', 'u1', 'MacBook', 'hash', now());
      insert into sign_in_events (user_id, method, outcome, ip) values ('u1', 'password', 'ok', '1.1.1.1'), (null, 'password', 'failed', '9.9.9.9');
      insert into auth_session (id, user_id, token, expires_at, user_agent, ip_address) values ('as1', 'u1', 't1', now() + interval '1 day', 'Mozilla/5.0 (Macintosh) Chrome/131.0 Safari/537.36', '1.1.1.1');
      insert into billing_plan (user_id, plan, period_start, period_end, status, cancel_at_period_end) values ('u1', 'pro', now() - interval '1 day', now() + interval '29 days', 'active', false);
      insert into payments (id, user_id, kind, status, amount, currency, payment_intent, at) values ('in_1', 'u1', 'pro', 'paid', 999, 'usd', 'pi_1', now()), ('cs_1', 'u1', 'top-up', 'refunded', 500, 'usd', 'pi_2', now());
      insert into signup_sources (user_id, source, campaign, content) values ('u1', 'tiktok', 'launch', 'video-1');
      update payments set refunded = 500 where id = 'cs_1';
    `);
    await setup.end();
  });

  afterAll(async () => {
    const { db } = await import("../src/lib/dash/db");
    await db()?.end();
    if (admin) {
      await admin.unsafe(`drop database if exists ${NAME} with (force)`);
      await admin.end();
    }
  });

  it("reads everyone's rows and groups them per person", async () => {
    process.env.ADMIN_DATABASE_URL = url;
    const { db, readRaw, databaseInfo } = await import("../src/lib/dash/db");
    const { buildAccounts } = await import("../src/lib/dash/data");
    const sql = db()!;
    const raw = await readRaw(sql);
    const { accounts, signIns, unattributedUsage } = buildAccounts(raw);
    const a = accounts.find((x) => x.id === "u1")!;
    expect(accounts.map((x) => x.id).sort()).toEqual(["owner", "u1"]);
    expect(a.sessions[0]).toMatchObject({ id: "s1", score: 70, transcript: "hello", summary: "Nice", durationSec: 90 });
    expect(a.usage[0]).toMatchObject({ cost: 0.12, seconds: 90, service: "azure-pronunciation" });
    expect(a.path).toEqual([{ title: "Pauses", state: "current", steps: 2, done: 1 }]);
    expect(a.desktopKeys[0].label).toBe("MacBook");
    expect(a.devices[0]).toMatchObject({ active: true, ip: "1.1.1.1" });
    expect(a.dbBytes).toBeGreaterThan(0);
    expect(a.billing).toMatchObject({ plan: "pro", status: "active", cancelAtPeriodEnd: false });
    expect(a.payments).toHaveLength(2);
    expect(a.payments![0]).toMatchObject({ kind: "pro", status: "paid", amount: 999, livemode: false });
    expect(a.cameFrom).toEqual({ source: "tiktok", medium: null, campaign: "launch", content: "video-1" });
    expect(signIns).toHaveLength(2);
    expect(unattributedUsage).toHaveLength(1);
    expect(typeof a.sessions[0].at).toBe("string");
    // The worker's table may not exist yet: it reads as no jobs.
    expect(Array.isArray(a.jobs)).toBe(true);
    const info = await databaseInfo(sql);
    expect(info.bytes).toBeGreaterThan(0);
    expect(info.startedAt).not.toBeNull();
  });

  it("can't write, even with a login that could", async () => {
    const { db } = await import("../src/lib/dash/db");
    await expect(db()!`delete from sessions`).rejects.toThrow(/read-only/);
    const [{ n }] = await db()!<{ n: number }[]>`select count(*)::int as n from sessions`;
    expect(n).toBe(1);
  });
});
