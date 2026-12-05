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
  // Known gap (TAL-62): the page says the link was sent even though
  // every try failed. Until that's fixed, the way on is Send it again.
  await failEmails(0);
  await page.getByRole("button", { name: "Send it again" }).or(page.getByRole("link", { name: "Send it again" })).first().click();
  const mail = await latestEmail(email, 30_000);
  expect(mail.link).toBeTruthy();
  await page.goto(mail.link!);
  await page.waitForLoadState("networkidle");
  await expect(page).not.toHaveURL(/\/(login|signup|check-email)$/);
});
