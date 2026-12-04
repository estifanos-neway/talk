import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import { go, signedInLearner } from "../lib/learner";
import { db, SITE, testEmail } from "../lib/standins";

/**
 * Plan: "Deploy and live site". The live check script the deploy runs after every switch (scripts/live-check.mjs),
 * run here against the test stack: a test learner's key sends one recording, feedback arrives, the recording is
 * deleted. A wrong key fails it.
 */
const run = promisify(execFile);
const ROOT = path.resolve(__dirname, "../..");
const DB_URL = process.env.E2E_DATABASE_URL || "postgres://talk:talk@127.0.0.1:5432/talk_e2e";

test("the live check passes against a working site and cleans up after itself", async ({ page }) => {
  const me = await signedInLearner(page, testEmail("live-check"));
  await go(page, "/connect");
  await page.getByText("Use a key instead").filter({ visible: true }).click();
  await page.getByRole("button", { name: "Make a key" }).click();
  const key = (await page.locator("code").filter({ hasText: /^talk_\S{20,}$/ }).filter({ visible: true }).first().innerText()).trim();

  const { stdout } = await run(process.execPath, ["scripts/live-check.mjs", "--site", SITE, "--timeout", "90", "--db", DB_URL, "--expect", "project"], {
    cwd: ROOT,
    env: { ...process.env, TALK_LIVE_CHECK_KEY: key },
  });
  const result = JSON.parse(stdout.trim().split("\n").pop()!);
  expect(result.ok, stdout).toBe(true);
  expect(result.steps.map((s: { name: string }) => s.name)).toContain("the feedback is about what was said");
  expect(stdout).not.toContain(key);
  const [{ n }] = await db()`select count(*)::int as n from sessions where user_id = ${me.id}`;
  expect(n, "the check leaves no recording behind").toBe(0);
});

test("the live check fails with a wrong key", async () => {
  const err = await run(process.execPath, ["scripts/live-check.mjs", "--site", SITE], {
    cwd: ROOT,
    env: { ...process.env, TALK_LIVE_CHECK_KEY: "talk_wrongwrongwrongwrongwrongwrong" },
  }).then(() => null, (e: { code: number; stdout: string }) => e);
  expect(err?.code).toBe(1);
  expect(err?.stdout).toContain("the key was refused");
});

test("the live check's own learner: made by the setup script, its key passes the check", async () => {
  const { stdout: key } = await run(process.execPath, ["scripts/live-check-account.mjs"], { cwd: ROOT, env: { ...process.env, DATABASE_URL: DB_URL } });
  expect(key).toMatch(/^talk_[A-Za-z0-9_-]{20,}$/);
  const [u] = await db()`select is_test, email from "user" where id = 'live-check'`;
  expect(u).toEqual({ is_test: true, email: "live-check@talk.test" });
  const { stdout } = await run(process.execPath, ["scripts/live-check.mjs", "--site", SITE, "--timeout", "90"], { cwd: ROOT, env: { ...process.env, TALK_LIVE_CHECK_KEY: key } });
  expect(JSON.parse(stdout.trim().split("\n").pop()!).ok, stdout).toBe(true);
  // Running the setup again replaces the key: the old one stops working.
  await run(process.execPath, ["scripts/live-check-account.mjs"], { cwd: ROOT, env: { ...process.env, DATABASE_URL: DB_URL } });
  const old = await run(process.execPath, ["scripts/live-check.mjs", "--site", SITE], { cwd: ROOT, env: { ...process.env, TALK_LIVE_CHECK_KEY: key } }).then(() => 0, (e: { code: number }) => e.code);
  expect(old).toBe(1);
});
