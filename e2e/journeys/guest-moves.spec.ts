import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { agreeToRecording, go, onScreen, sessionUser, signedInLearner, uploadFile } from "../lib/learner";
import { db, nextGoogleAccount, recordingsOf, testEmail } from "../lib/standins";

/**
 * Plan: "Guest into account". A guest's work moves into the account however they get one: a new account by Google,
 * or signing in to an account they already had. (By email is the guest-to-account journey.)
 */
const VOICE = path.resolve(__dirname, "../fixtures/voice.wav");

async function guestWithRecording(page: Page) {
  await go(page, "/welcome");
  await page.getByRole("button", { name: "I'm new here" }).click();
  await expect(onScreen(page, "What would you like to speak better for?")).toBeVisible();
  const guest = (await sessionUser(page))!;
  expect(guest.isAnonymous).toBe(true);
  await uploadFile(page, VOICE);
  await agreeToRecording(page);
  await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 90_000 });
  const [rec] = await recordingsOf(guest.id);
  expect(rec?.status).toBe("done");
  return { guest, recordingId: rec.id as string };
}

async function expectMoved(guestId: string, recordingId: string, accountId: string) {
  const sql = db();
  await expect.poll(async () => (await sql`select user_id from sessions where id = ${recordingId}`)[0]?.user_id, { message: "the guest's recording is in the account" }).toBe(accountId);
  await expect.poll(async () => (await sql`select count(*)::int as n from "user" where id = ${guestId}`)[0].n, { message: "the empty guest is removed" }).toBe(0);
}

test("a guest makes an account with Google and keeps their recording", async ({ page }) => {
  const { guest, recordingId } = await guestWithRecording(page);
  const email = testEmail("guest-google");
  await nextGoogleAccount(email, "Guest Google");
  await page.getByRole("link", { name: "Sign in" }).filter({ visible: true }).first().click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL((u) => !/\/(login|signup|google)/.test(u.pathname));
  await page.waitForLoadState("networkidle");
  const user = (await sessionUser(page))!;
  expect(user.email).toBe(email);
  expect(user.isAnonymous ?? false).toBe(false);
  await expectMoved(guest.id, recordingId, user.id);
  await go(page, `/sessions/${recordingId}`);
  await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible();
});

test("a guest signs in to the account they already had, and the recording joins it", async ({ page, browser }) => {
  const email = testEmail("returning");
  const before = await browser.newContext();
  const account = await signedInLearner(await before.newPage(), email);
  await before.close();

  const { guest, recordingId } = await guestWithRecording(page);
  await page.getByRole("link", { name: "Sign in" }).filter({ visible: true }).first().click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").filter({ visible: true }).fill(email);
  await page.getByLabel("Password").filter({ visible: true }).fill("e2e-test-pass-1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => !/\/(login|welcome)/.test(u.pathname));
  await page.waitForLoadState("networkidle");
  expect((await sessionUser(page))?.id).toBe(account.id);
  await expectMoved(guest.id, recordingId, account.id);
  await go(page, "/sessions");
  await expect(page.locator(`a[href^='/sessions/${recordingId}']`).filter({ visible: true }).first()).toBeVisible();
});
