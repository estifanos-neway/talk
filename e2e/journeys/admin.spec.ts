import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { agreeToRecording, onScreen, signedInLearner, uploadFile } from "../lib/learner";
import { testEmail } from "../lib/standins";

/**
 * Plan: "Admin". The dashboard is its own app with its own password. It shows a learner made in this run, every page
 * opens, and its database login cannot change anything. Needs the stack started with E2E_ADMIN=1.
 */
const ADMIN = process.env.E2E_ADMIN_URL || "http://127.0.0.1:3300";
const PASSWORD = process.env.E2E_ADMIN_PASSWORD || "e2e-admin-pass";
const VOICE = path.resolve(__dirname, "../fixtures/voice.wav");

test.use({ baseURL: ADMIN });

test.beforeAll(async () => {
  const up = await fetch(`${ADMIN}/login`).then((r) => r.ok, () => false);
  if (!up) throw new Error(`The admin dashboard isn't running at ${ADMIN}. Start the stack with E2E_ADMIN=1 (after npm ci in admin/).`);
});

async function signIn(page: Page, password: string) {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Admin password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("the admin dashboard: its own password, a learner from this run, every page opens", async ({ page, browser }) => {
  // An address the site doesn't treat as a test account (those are left out of the dashboard on purpose).
  const email = testEmail("seen-by-admin").replace("@talk.test", "@e2e.invalid");
  const hidden = testEmail("hidden-from-admin");
  await test.step("a learner records on the site", async () => {
    const site = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || "http://127.0.0.1:3200" });
    const p = await site.newPage();
    await signedInLearner(p, email);
    await uploadFile(p, VOICE);
    await agreeToRecording(p);
    await p.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
    await expect(onScreen(p, "A moment worth", { exact: false })).toBeVisible({ timeout: 90_000 });
    await site.close();
    const other = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || "http://127.0.0.1:3200" });
    await signedInLearner(await other.newPage(), hidden);
    await other.close();
  });

  await test.step("a wrong password is refused, the right one lets you in", async () => {
    await signIn(page, "not-the-password");
    await expect(page.getByText("That password isn't right.")).toBeVisible();
    await signIn(page, PASSWORD);
    await expect(page).not.toHaveURL(/\/login/);
  });

  await test.step("People lists the learner, and their page shows the recording", async () => {
    await page.goto("/people");
    const row = page.getByRole("link").filter({ hasText: email.split("@")[0] }).first();
    await expect(row).toBeVisible();
    await expect(page.getByText(hidden.split("@")[0]), "test accounts are left out").toHaveCount(0);
    await row.click();
    await expect(page).toHaveURL(/\/people\/[^/]+$/);
    await expect(page.getByText(/1 recording|Recordings/i).first()).toBeVisible();
  });

  await test.step("every page opens", async () => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
    for (const url of ["/", "/people", "/usage", "/cost", "/stats", "/health", "/health/jobs", "/health/calls", "/health/errors", "/health/server", "/health/desktop"]) {
      const res = await page.goto(url);
      expect(res?.status(), `${url} opens`).toBeLessThan(400);
      await expect(page, `${url} stays signed in`).not.toHaveURL(/\/login/);
      await expect(page.getByText(/Application error|Something went wrong|Internal Server Error/i), `${url} shows no crash`).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
});

test("the dashboard's database login can only read", async () => {
  const base = new URL(process.env.E2E_DATABASE_URL || "postgres://talk:talk@127.0.0.1:5432/talk_e2e");
  base.username = "talk_admin_e2e";
  base.password = "talk_admin_e2e";
  const sql = postgres(base.toString(), { max: 1, onnotice: () => {} });
  try {
    const [{ n }] = await sql`select count(*)::int as n from "user"`;
    expect(n).toBeGreaterThanOrEqual(0);
    await expect(sql`update "user" set name = name where false`).rejects.toThrow(/permission denied/);
  } finally {
    await sql.end();
  }
});

test("signed out, the dashboard shows nothing", async ({ page }) => {
  for (const url of ["/", "/people", "/cost"]) {
    await page.goto(url);
    await expect(page).toHaveURL(/\/login/);
  }
  const res = await page.request.get("/people", { maxRedirects: 0 });
  expect([302, 303, 307, 308, 401, 403]).toContain(res.status());
});
