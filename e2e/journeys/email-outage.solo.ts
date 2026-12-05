import { expect, test } from "@playwright/test";
import { go } from "../lib/learner";
import { allEmails, failEmails, latestEmail, testEmail } from "../lib/standins";

/**
 * Plan: "Outages", email. A short email outage is ridden out by retrying; a long one tells the person plainly and lets
 * them try again. Solo: the stand-in email refuses everyone's mail while it lasts.
 */
test.afterEach(async () => {
  await failEmails(0);
});

async function startSignUp(page: import("@playwright/test").Page, email: string) {
  await go(page, "/signup");
  await page.getByLabel("Email").filter({ visible: true }).fill(email);
  await page.getByLabel("Password").filter({ visible: true }).fill("e2e-test-pass-1");
  await page.getByRole("button", { name: "Make my account" }).click();
}

test("a short email outage: the sign-up email still arrives", async ({ page }) => {
  const email = testEmail("mail-blip");
  await failEmails(2, 503);
  await startSignUp(page, email);
  await page.waitForURL(/\/check-email/, { timeout: 30_000 });
  const mail = await latestEmail(email);
  expect(mail.link).toBeTruthy();
});

test("a long email outage: once email works again, Send it again delivers the link", async ({ page }) => {
  const email = testEmail("mail-down");
  await failEmails(50, 503);
  await startSignUp(page, email);
  await page.waitForURL(/\/check-email/, { timeout: 60_000 });
  expect(await allEmails(email), "nothing got through during the outage").toHaveLength(0);
  // TAL-62: once every try has failed, the page says so and what to do, instead of leaving them waiting.
  const trouble = page.getByText("We couldn't send the email just now. Try Send it again in a minute.");
  await expect(trouble).toBeVisible({ timeout: 45_000 });
  await failEmails(0);
  await page.getByRole("button", { name: "Send it again" }).or(page.getByRole("link", { name: "Send it again" })).first().click();
  const mail = await latestEmail(email, 30_000);
  await expect(trouble, "the notice goes once an email gets through").toBeHidden({ timeout: 15_000 });
  expect(mail.link).toBeTruthy();
  await page.goto(mail.link!);
  await page.waitForLoadState("networkidle");
  await expect(page).not.toHaveURL(/\/(login|signup|check-email)$/);
});

test("a long email outage on Forgot password: the screen says the link couldn't be sent", async ({ page }) => {
  const email = testEmail("reset-down");
  // An account made while email works (its email check arrives), then the outage starts.
  const made = await page.request.post("/api/auth/sign-up/email", { data: { email, password: "e2e-test-pass-1", name: "reset", callbackURL: "/" } });
  expect(made.ok()).toBe(true);
  await latestEmail(email);
  await failEmails(50, 503);
  await go(page, "/forgot-password");
  await page.getByLabel("Email").filter({ visible: true }).fill(email);
  await page.getByRole("button", { name: "Send the link" }).click();
  // Talk keeps trying for about 15 seconds before it gives up on the email.
  await expect(page.getByText("is on its way", { exact: false })).toBeVisible({ timeout: 60_000 });
  // The notice is about the email service, never about this address, so it can't tell anyone the account exists.
  await expect(page.getByText("We couldn't send the email just now.", { exact: false })).toBeVisible({ timeout: 45_000 });
});
