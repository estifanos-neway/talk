import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { agreeToRecording, go, onScreen, sessionUser, signedInLearner, uploadFile } from "../lib/learner";
import { db, setMinutesLeft, testEmail, usedSeconds } from "../lib/standins";

/** Plan: "Limits". Minutes count speaking time; a limit gives the right words and the way on. */

const VOICE = path.resolve(__dirname, "../fixtures/voice.wav");

test("a learner with 15 seconds left: only 15 seconds are analysed, then the next try is refused with the way to Pro", async ({ page }) => {
  const email = testEmail("limit");
  const me = await signedInLearner(page, email);
  const set = await setMinutesLeft({ email }, 15);
  expect(set.leftSec).toBe(15);
  const before = await usedSeconds(me.id);

  await uploadFile(page, VOICE);
  await agreeToRecording(page);
  await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 90_000 });
  expect(Math.round((await usedSeconds(me.id)) - before), "exactly the 15 seconds left were booked").toBe(15);

  const usageBefore = (await db()`select count(*)::int as n from usage_events where user_id = ${me.id}`)[0].n;
  await go(page, "/sessions/new");
  await expect(onScreen(page, "This month's minutes are used.", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "See plans" }).or(page.getByRole("button", { name: "Get Pro" })).first()).toBeVisible();
  // Trying anyway is refused by the server too, and costs nothing.
  const res = await page.request.post("/api/uploads", { multipart: { file: { name: "voice.wav", mimeType: "audio/wav", buffer: fs.readFileSync(VOICE) } } });
  expect(res.status()).toBeGreaterThanOrEqual(400);
  expect((await db()`select count(*)::int as n from usage_events where user_id = ${me.id}`)[0].n, "no paid call after the refusal").toBe(usageBefore);
});

test("a guest who has used the 5 free minutes is asked to make a free account", async ({ page }) => {
  await go(page, "/welcome");
  await page.getByRole("button", { name: "Explore Talk" }).click();
  await expect(page.getByRole("heading", { name: "What would you like to speak better for?" })).toBeVisible();
  const guest = await sessionUser(page);
  expect(guest?.isAnonymous).toBe(true);
  await setMinutesLeft({ userId: guest!.id }, 0);

  await go(page, "/practice");
  await expect(onScreen(page, "You've used the free minutes you get without an account.", { exact: false }).first()).toBeVisible();
  const create = page.getByRole("link", { name: "Create a free account" }).or(page.getByRole("button", { name: "Create a free account" })).filter({ visible: true }).first();
  await expect(create).toBeVisible();
  await create.click();
  await expect(page).toHaveURL(/\/signup/);
});
