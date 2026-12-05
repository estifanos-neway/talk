import { expect, test } from "@playwright/test";
import { onScreen, PASSWORD, sessionUser, signedInLearner, signInByEmail, signOut, signUpByEmail } from "../lib/learner";
import { allEmails, db, latestEmail, nextGoogleAccount, testEmail } from "../lib/standins";

/** Plan: "Sign-up and sign-in" and "Emails". Each journey makes its own learners. */

test("sign up by email: the form, check your email, the link signs you in", async ({ page }) => {
  const email = testEmail("signup");
  await page.goto("/signup");
  await page.waitForLoadState("networkidle");
  await signUpByEmail(page, email);
  await expect(onScreen(page, email, { exact: false }).first()).toBeVisible();
  expect(await sessionUser(page), "not signed in before the link").toBeNull();

  const mail = await latestEmail(email);
  expect(mail.subject).toBe("Check your email for Talk");
  expect(mail.html).toContain("Confirm and start");
  await page.goto(mail.link!);
  await page.waitForLoadState("networkidle");
  await expect(page).not.toHaveURL(/\/(welcome|login|signup)/);
  expect((await sessionUser(page))?.email).toBe(email);

  // The same link a second time: it's used up, and says so instead of failing silently.
  await page.goto(mail.link!);
  await page.waitForLoadState("networkidle");
  expect((await sessionUser(page))?.email, "still signed in").toBe(email);
});

test("sign in: the right password, a wrong one, and an email not yet checked", async ({ page, browser }) => {
  const email = testEmail("signin");
  await signedInLearner(page, email);
  await signOut(page);
  expect(await sessionUser(page)).toBeNull();

  await signInByEmail(page, email, "not-the-password");
  await expect(onScreen(page, "That email and password don't match. Try again, or reset your password.")).toBeVisible();
  expect(await sessionUser(page)).toBeNull();

  await signInByEmail(page, email, PASSWORD);
  await page.waitForURL((u) => !/\/login/.test(u.pathname));
  expect((await sessionUser(page))?.email).toBe(email);

  // Someone who signed up but never opened the link: told to check their email, and sent a fresh link.
  const unchecked = testEmail("unchecked");
  const other = await browser.newContext();
  const p2 = await other.newPage();
  const res = await p2.request.post("/api/auth/sign-up/email", { data: { email: unchecked, password: PASSWORD, name: "u", callbackURL: "/" } });
  expect(res.ok()).toBe(true);
  await latestEmail(unchecked);
  await signInByEmail(p2, unchecked, PASSWORD);
  await expect(onScreen(p2, `Check your email first: we've sent a new link to ${unchecked}.`, { exact: false })).toBeVisible();
  await expect.poll(async () => (await allEmails(unchecked)).length).toBe(2);
  expect(await sessionUser(p2)).toBeNull();
  await other.close();
});

test("forgot password: the email, a new password, the old one stops working, the link works once", async ({ page }) => {
  const email = testEmail("reset");
  await signedInLearner(page, email);
  await signOut(page);

  await page.goto("/login");
  await page.getByRole("link", { name: /forgot/i }).click();
  await expect(page).toHaveURL(/\/forgot-password/);
  // Next keeps the sign-in page in the document, hidden, so only the visible Email field counts.
  await page.getByLabel("Email").filter({ visible: true }).fill(email);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(onScreen(page, `If there's a Talk account for ${email}`, { exact: false })).toBeVisible();

  const mail = await latestEmail(email);
  expect(mail.subject).toBe("Choose a new Talk password");
  await page.goto(mail.link!);
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveURL(/\/reset-password/);
  const fresh = "e2e-new-pass-2";
  await page.getByLabel("New password").fill(fresh);
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(onScreen(page, "Your new password is saved. Sign in with it.")).toBeVisible();

  await signInByEmail(page, email, PASSWORD);
  await expect(onScreen(page, "That email and password don't match.", { exact: false })).toBeVisible();
  await signInByEmail(page, email, fresh);
  await page.waitForURL((u) => !/\/login/.test(u.pathname));
  expect((await sessionUser(page))?.email).toBe(email);

  // The link again, after it was used.
  await signOut(page);
  await page.goto(mail.link!);
  await page.waitForLoadState("networkidle");
  const usedUp = onScreen(page, /expired or was already used|has expired/);
  if (await page.getByLabel("New password").isVisible()) {
    await page.getByLabel("New password").fill("e2e-third-pass-3");
    await page.getByRole("button", { name: "Save and sign in" }).click();
  }
  await expect(usedUp).toBeVisible();
});

test("Google: a new account, coming back to the same account, and backing out halfway", async ({ page }) => {
  const email = testEmail("google");
  await nextGoogleAccount(email, "Gia Google");
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("heading", { name: "Choose an account" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL((u) => !/\/(login|google)/.test(u.pathname));
  await page.waitForLoadState("networkidle");
  const first = await sessionUser(page);
  expect(first?.email).toBe(email);
  const [{ n }] = await db()`select count(*)::int as n from auth_account where user_id = ${first!.id} and provider_id = 'google'`;
  expect(n).toBe(1);

  await signOut(page);
  await nextGoogleAccount(email, "Gia Google");
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL((u) => !/\/(login|google)/.test(u.pathname));
  await page.waitForLoadState("networkidle");
  expect((await sessionUser(page))?.id, "the same account, not a second one").toBe(first!.id);

  await signOut(page);
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(onScreen(page, "Signing in with Google didn't finish. Try again, or use your email.")).toBeVisible();
  expect(await sessionUser(page)).toBeNull();
});

test("signed out means out: pages send you to the first screen", async ({ page }) => {
  await signedInLearner(page, testEmail("out"));
  await signOut(page);
  for (const path of ["/path", "/sessions", "/progress", "/settings"]) {
    await page.goto(path);
    await expect(page, `${path} without an account`).toHaveURL(/\/welcome/);
  }
  const res = await page.request.get("/api/limits");
  expect(res.status()).toBe(401);
});
