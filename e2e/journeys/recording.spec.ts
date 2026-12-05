import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { agreeToRecording, onScreen, signedInLearner, silentWav, uploadFile, voiceWav } from "../lib/learner";
import { recordingsOf, testEmail, usedSeconds } from "../lib/standins";

/** Plan: "Recording and scoring". A learner with an account records, uploads, and deletes. */

const FIXTURES = path.resolve(__dirname, "../fixtures");
const recordingId = (url: string) => url.match(/\/sessions\/([0-9a-f-]{36})/)?.[1] ?? null;

test("record in the browser: consent first, feedback arrives, its clip plays, minutes are booked", async ({ page }) => {
  const me = await signedInLearner(page, testEmail("record"));
  await page.goto("/practice");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Start recording" }).click();
  await agreeToRecording(page);
  await expect(onScreen(page, /more for a useful analysis/)).toBeVisible();
  await page.waitForTimeout(31_000);
  await page.getByRole("button", { name: "Finish recording" }).click();

  await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/);
  const id = recordingId(page.url())!;
  await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 90_000 });
  await expect(onScreen(page, /Moment 1 of \d/)).toBeVisible();

  // "Listen to this bit": the moment's clip is real audio.
  const clip = await page.request.get(`/api/sessions/${id}/clips/0`);
  expect(clip.status()).toBe(200);
  expect(clip.headers()["content-type"]).toMatch(/audio/);
  expect((await clip.body()).length).toBeGreaterThan(1000);

  const used = await usedSeconds(me.id);
  expect(used, "speaking time is booked").toBeGreaterThan(20);
  expect(used).toBeLessThan(40);

  // Consent was asked once: the next recording starts straight away.
  await page.goto("/practice");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Start recording" }).click();
  await expect(page.getByRole("button", { name: "Finish recording" })).toBeVisible();
  await expect(onScreen(page, "Before you record")).toBeHidden();
});

for (const file of ["voice.wav", "voice.mp3", "voice.m4a"]) {
  test(`upload a recording (${path.extname(file).slice(1).toUpperCase()}) and get feedback`, async ({ page }) => {
    const me = await signedInLearner(page, testEmail("upload"));
    await uploadFile(page, path.join(FIXTURES, file));
    await agreeToRecording(page);
    await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
    await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 90_000 });
    const [rec] = await recordingsOf(me.id);
    expect(rec.status).toBe("done");
  });
}

test("silence, a too-short clip and a broken file each get a clear message, and no minutes are charged", async ({ page }) => {
  const me = await signedInLearner(page, testEmail("bad-audio"));

  await uploadFile(page, { name: "silence.wav", mimeType: "audio/wav", buffer: silentWav(30) });
  await agreeToRecording(page);
  await expect(onScreen(page, "No speech from you was detected. Check your microphone and try again.").first()).toBeVisible({ timeout: 60_000 });

  await uploadFile(page, { name: "short.wav", mimeType: "audio/wav", buffer: voiceWav(5) });
  await expect(onScreen(page, "This recording is too short. Upload at least 20 seconds of speech.")).toBeVisible();

  await uploadFile(page, { name: "broken.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("this is not audio at all ".repeat(400)) });
  await expect(onScreen(page, "Couldn't read this audio file. Try another one", { exact: false })).toBeVisible({ timeout: 30_000 });
  await expect(onScreen(page, /\[\w+ @ 0x/), "no ffmpeg jargon on the page").toHaveCount(0);

  expect(await usedSeconds(me.id), "nothing was charged").toBe(0);
});

test("delete a recording: gone from Recordings, and its audio gone from storage", async ({ page }) => {
  const me = await signedInLearner(page, testEmail("delete"));
  await uploadFile(page, path.join(FIXTURES, "voice.wav"));
  await agreeToRecording(page);
  await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
  const id = recordingId(page.url())!;
  await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 90_000 });
  const store = path.join(process.env.E2E_DIR || path.resolve(__dirname, "../../.e2e"), "data", "store", "users", me.id);
  const audioBefore = fs.existsSync(store) ? fs.readdirSync(store, { recursive: true }).filter((f) => String(f).includes(id)) : [];
  expect(audioBefore.length, "clips were saved").toBeGreaterThan(0);

  await page.goto(`/sessions/${id}/details`);
  await page.getByRole("button", { name: "Delete this recording" }).click();
  await page.getByRole("button", { name: "Delete recording" }).click();
  await page.waitForURL(/\/sessions$/);
  await expect(onScreen(page, "Nothing here yet.")).toBeVisible();
  expect(await recordingsOf(me.id)).toHaveLength(0);
  const audioAfter = fs.existsSync(store) ? fs.readdirSync(store, { recursive: true }).filter((f) => String(f).includes(id)) : [];
  expect(audioAfter, "its audio is gone").toHaveLength(0);
  expect((await page.request.get(`/api/sessions/${id}`)).status()).toBe(404);
});

test("nobody sees another learner's recording", async ({ page, browser }) => {
  await signedInLearner(page, testEmail("owner-of"));
  await uploadFile(page, path.join(FIXTURES, "voice.wav"));
  await agreeToRecording(page);
  await page.waitForURL(/\/sessions\/[0-9a-f-]{36}/, { timeout: 30_000 });
  const id = recordingId(page.url())!;
  await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible({ timeout: 90_000 });

  const other = await browser.newContext();
  const p2 = await other.newPage();
  await signedInLearner(p2, testEmail("snoop"));
  for (const url of [`/api/sessions/${id}`, `/api/sessions/${id}/clips/0`, `/api/sessions/${id}/word-clips/0`]) {
    expect((await p2.request.get(url)).status(), url).toBe(404);
  }
  expect((await p2.request.delete(`/api/sessions/${id}`)).status()).toBe(404);
  await p2.goto(`/sessions/${id}`);
  await expect(onScreen(p2, "A moment worth", { exact: false })).toHaveCount(0);
  await other.close();
  // Still there for its owner.
  expect((await page.request.get(`/api/sessions/${id}`)).status()).toBe(200);
});
