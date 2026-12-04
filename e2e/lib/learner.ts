import fs from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

/** Steps a learner takes on many screens. Text is matched the way a person reads it, not by test ids. */

export async function sessionUser(page: Page): Promise<{ id: string; email: string; isAnonymous?: boolean } | null> {
  // Through the browser's own cookies, so it holds while the page is still navigating.
  const res = await page.request.get("/api/auth/get-session");
  const s = res.ok() ? await res.json().catch(() => null) : null;
  return s?.user ?? null;
}

/** The consent sheet before the first recording: tick the box, then Continue. */
export async function agreeToRecording(page: Page) {
  await expect(page.getByText("Before you record")).toBeVisible();
  const agree = page.getByRole("button", { name: "Continue", exact: true });
  await expect(agree).toBeDisabled();
  // The box sits inside its label, which draws it: tick it where a person would.
  await page.locator("label", { hasText: "I agree to the privacy policy and terms" }).click({ position: { x: 12, y: 16 } });
  await expect(page.getByRole("checkbox")).toBeChecked();
  await agree.click();
}

/** Talks into the fake microphone until the screen lets them finish, then taps Finish. */
export async function talkThenFinish(page: Page, atLeastSec: number) {
  await page.waitForTimeout(atLeastSec * 1000);
  await page.getByRole("button", { name: "Finish" }).click();
}

export async function signUpByEmail(page: Page, email: string, password = "e2e-test-pass-1") {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Make my account" }).click();
  await page.waitForURL(/\/check-email/);
}

/** Text on screen, leaving out Next's hidden route announcer (it repeats each new page's heading for screen readers). */
export function onScreen(page: Page, text: string | RegExp, opts: { exact?: boolean } = {}) {
  return page.getByText(text, opts).and(page.locator(":not(#__next-route-announcer__)"));
}

export const PASSWORD = "e2e-test-pass-1";

/**
 * A checked account, signed in on this page, made the quick way (the sign-up request and the email link) for journeys
 * that are about something else. The sign-up journey itself goes through the form.
 */
export async function signedInLearner(page: Page, email: string, password = PASSWORD) {
  const { latestEmail } = await import("./standins");
  const res = await page.request.post("/api/auth/sign-up/email", { data: { email, password, name: email.split("@")[0], callbackURL: "/" } });
  if (!res.ok()) throw new Error(`Sign-up refused: HTTP ${res.status()} ${await res.text()}`);
  const mail = await latestEmail(email);
  await go(page, mail.link!);
  const user = await sessionUser(page);
  if (user?.email !== email) throw new Error(`Not signed in as ${email} after the email link (at ${page.url()}).`);
  return user;
}

/**
 * Opens a page. A page that sends the browser on by itself (the first screen, onboarding) can cut an earlier
 * navigation short; that is the app working, so the open is tried again once.
 */
export async function go(page: Page, url: string) {
  try {
    await page.goto(url);
  } catch (err) {
    if (!/ERR_ABORTED|interrupted by another navigation/.test(String(err))) throw err;
    await page.waitForLoadState("load").catch(() => {});
    await page.goto(url);
  }
  await page.waitForLoadState("networkidle");
}

/** Sign out the way a person does: the menu, then Sign out. */
export async function signOut(page: Page) {
  await go(page, "/path");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/(welcome|login)/);
}

export async function signInByEmail(page: Page, email: string, password = PASSWORD) {
  await go(page, "/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

/** The upload page: picks a file (the input behind "Choose audio or video"), then Upload and analyse. */
export async function uploadFile(page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }) {
  await go(page, "/sessions/new");
  await page.locator('input[type="file"]').setInputFiles(file);
  await page.getByRole("button", { name: "Upload and analyse" }).click();
}

/** A WAV of silence (16 kHz mono), for the "nothing heard" journeys. */
export function silentWav(seconds: number): Buffer {
  return wav(Buffer.alloc(seconds * 16000 * 2));
}

/** The first `seconds` of the test voice, as its own WAV. */
export function voiceWav(seconds: number): Buffer {
  const file = fs.readFileSync(path.resolve(__dirname, "../fixtures/voice.wav"));
  const at = file.indexOf("data") + 8;
  return wav(file.subarray(at, at + seconds * 16000 * 2));
}

/** The test voice repeated to `seconds` long, as one WAV: for journeys that need minutes of speech. */
export function longVoiceWav(seconds: number): Buffer {
  const file = fs.readFileSync(path.resolve(__dirname, "../fixtures/voice.wav"));
  const pcm = file.subarray(file.indexOf("data") + 8);
  const out = Buffer.alloc(seconds * 16000 * 2);
  for (let at = 0; at < out.length; at += pcm.length) pcm.copy(out, at, 0, Math.min(pcm.length, out.length - at));
  return wav(out);
}

/** 16 kHz mono 16-bit PCM wrapped in a WAV header. */
export function wav(data: Buffer): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(16000, 24);
  h.writeUInt32LE(32000, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
