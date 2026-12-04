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
