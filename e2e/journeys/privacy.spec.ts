import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { agreeToRecording, go, onScreen, PASSWORD, signedInLearner, signInByEmail, uploadFile } from "../lib/learner";
import { db, recordingsOf, testEmail } from "../lib/standins";
import { readStoredZip } from "../lib/zip";

/** Plan: "Privacy and data". Checked against what the test learner actually did. */

const VOICE = path.resolve(__dirname, "../fixtures/voice.wav");
const STORE = path.join(process.env.E2E_DIR || path.resolve(__dirname, "../../.e2e"), "data", "store", "users");

async function learnerWithARecording(page: import("@playwright/test").Page, what: string) {
  const email = testEmail(what);
  const me = await signedInLearner(page, email);
  await uploadFile(page, VOICE);
  await agreeToRecording(page);
  await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 90_000 });
  const [rec] = await recordingsOf(me.id);
  return { email, me, recordingId: rec.id as string };
}

test("Download my data holds the account, the recording and its voice clips", async ({ page }) => {
  const { email, recordingId } = await learnerWithARecording(page, "export");
  await go(page, "/settings");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download" }).click()]);
  const file = await download.path();
  const zip = readStoredZip(fs.readFileSync(file!));
  const json = zip.get("talk-data.json");
  expect(json, "talk-data.json is in the file").toBeTruthy();
  const text = json!.toString("utf8");
  expect(text).toContain(email);
  expect(text).toContain(recordingId);
  const clips = [...zip.keys()].filter((k) => k.endsWith(".mp3"));
  expect(clips.length, "voice clips are included").toBeGreaterThan(0);
});

test("Delete my account removes the account, its recordings and its audio, and signing in stops working", async ({ page }) => {
  const { email, me } = await learnerWithARecording(page, "delete-me");
  expect(fs.existsSync(path.join(STORE, me.id)), "audio was stored").toBe(true);

  await go(page, "/settings");
  await page.getByText("Delete my account").first().click();
  const word = (await page.locator('label[for="confirm-delete"] b').innerText()).trim();
  const button = page.getByRole("button", { name: "Delete my account" });
  await expect(button).toBeDisabled();
  await page.locator("#confirm-delete").fill(word);
  await button.click();
  await page.waitForURL(/\/login\?deleted=1/);
  await expect(onScreen(page, "Your account and everything in it are deleted.")).toBeVisible();

  const sql = db();
  expect((await sql`select count(*)::int as n from "user" where id = ${me.id}`)[0].n).toBe(0);
  for (const table of ["sessions", "speech_usage", "analysis_jobs", "consents", "auth_session"]) {
    expect((await sql.unsafe(`select count(*)::int as n from ${table} where user_id = $1`, [me.id]))[0].n, table).toBe(0);
  }
  const left = fs.existsSync(path.join(STORE, me.id)) ? fs.readdirSync(path.join(STORE, me.id), { recursive: true }).filter((f) => fs.statSync(path.join(STORE, me.id, String(f))).isFile()) : [];
  expect(left, "no audio left").toHaveLength(0);

  await signInByEmail(page, email, PASSWORD);
  await expect(onScreen(page, "That email and password don't match.", { exact: false })).toBeVisible();
});
