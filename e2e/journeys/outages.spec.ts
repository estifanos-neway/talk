import path from "node:path";
import { expect, test } from "@playwright/test";
import { agreeToRecording, onScreen, signedInLearner, uploadFile } from "../lib/learner";
import { allEmails, db, recordingsOf, setFault, slackMessages, testEmail, usedSeconds } from "../lib/standins";

/**
 * Plan: "Provider outages". The stand-in AI and speech fail for one learner at a time, the way OpenAI and Azure do
 * (src/lib/standins/faults.ts), so these run beside the other journeys without disturbing them.
 */

const VOICE = path.resolve(__dirname, "../fixtures/voice.wav");
const PAUSED = "Our checking is paused on our side right now. Your recording is safe and will be checked as soon as it's back.";

async function uploadAndOpen(page: import("@playwright/test").Page, consent = true) {
  await uploadFile(page, VOICE);
  if (consent) await agreeToRecording(page);
  await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
  return page.url().match(/\/sessions\/([0-9a-f-]{36})/)![1];
}

test("the AI is out of credit: the recording waits, the learner is told, the owner is alerted, it finishes by itself", async ({ page }) => {
  const me = await signedInLearner(page, testEmail("ai-quota"));
  await setFault(me.id, { llm: "quota" });
  const first = await uploadAndOpen(page);
  await expect(onScreen(page, PAUSED)).toBeVisible({ timeout: 60_000 });
  await expect.poll(async () => (await db()`select status from analysis_jobs where session_id = ${first} order by queued_at desc limit 1`)[0]?.status, { timeout: 30_000 }).toBe("paused");

  // The owner hears about it once, by email and in Slack, in plain words with what to do.
  await expect.poll(async () => (await allEmails("owner@talk.test")).some((e) => e.subject === "Talk: OpenAI is refusing requests, recordings are waiting"), { timeout: 30_000 }).toBe(true);
  await expect.poll(async () => (await slackMessages()).some((m) => m.text?.includes("is refusing requests")), { timeout: 30_000 }).toBe(true);

  // The service works again. The next recording that goes through brings the waiting one back in line.
  await setFault(me.id, { llm: null });
  await uploadAndOpen(page, false);
  await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 90_000 });
  await expect.poll(async () => (await recordingsOf(me.id)).map((r) => r.status).join(","), { timeout: 90_000 }).toBe("done,done");
  await page.goto(`/sessions/${first}`);
  await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible();
  // Each recording is charged once.
  const [{ n }] = await db()`select count(*)::int as n from speech_usage where user_id = ${me.id}`;
  expect(n).toBe(2);
});

test("speech scoring can't be reached: tried again, then a plain apology, and nothing charged", async ({ page }) => {
  const me = await signedInLearner(page, testEmail("speech-down"));
  await setFault(me.id, { speech: "down" });
  await uploadAndOpen(page);
  await expect(onScreen(page, "We couldn't finish checking this recording because of a problem on our side, not anything you did.", { exact: false })).toBeVisible({ timeout: 90_000 });
  const [job] = await db()`select attempts from analysis_jobs where user_id = ${me.id} order by queued_at desc limit 1`;
  expect(job.attempts, "it was tried more than once").toBeGreaterThan(1);
  expect(await usedSeconds(me.id)).toBe(0);
  await setFault(me.id, { speech: null });
});

test("speech scoring is very slow: the page keeps saying it's checking, never shows half a report", async ({ page }) => {
  const me = await signedInLearner(page, testEmail("speech-slow"));
  await setFault(me.id, { speech: "slow" });
  await uploadAndOpen(page);
  await page.waitForTimeout(8000);
  await expect(onScreen(page, "A moment worth", { exact: false })).toHaveCount(0);
  await expect(onScreen(page, /Checking|Ready in|Listening/).first()).toBeVisible();
  await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 90_000 });
  await setFault(me.id, { speech: null });
});
