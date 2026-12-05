import path from "node:path";
import { expect, test } from "@playwright/test";
import { agreeToRecording, onScreen, signedInLearner, uploadFile } from "../lib/learner";
import { db, recordingsOf, restartWorker, setFault, testEmail } from "../lib/standins";

/**
 * Plan: "The worker stops in the middle of a recording". Runs on its own after the other journeys (the "solo"
 * project), because stopping the worker would interrupt their recordings too.
 */
test("the worker stops in the middle of a recording: after a restart it's finished once and charged once", async ({ page }) => {
  const me = await signedInLearner(page, testEmail("worker-stop"));
  await setFault(me.id, { speech: "slow" });
  await uploadFile(page, path.resolve(__dirname, "../fixtures/voice.wav"));
  await agreeToRecording(page);
  await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await expect.poll(async () => (await db()`select status from analysis_jobs where user_id = ${me.id} order by queued_at desc limit 1`)[0]?.status, { timeout: 30_000 }).toBe("running");

  restartWorker(1000);
  await setFault(me.id, { speech: null });

  await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 120_000 });
  expect((await recordingsOf(me.id)).map((r) => r.status)).toEqual(["done"]);
  const [{ n }] = await db()`select count(*)::int as n from speech_usage where user_id = ${me.id}`;
  expect(n, "charged once").toBe(1);
});
