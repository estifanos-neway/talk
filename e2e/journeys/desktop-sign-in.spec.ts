import { createRequire } from "node:module";
import { expect, test, type Page } from "@playwright/test";
import { latestEmail, nextGoogleAccount, SITE, testEmail } from "../lib/standins";

/**
 * The desktop app's "Sign in with Talk" (desktop/src/signin.cjs, the app's own code): it opens /desktop/connect in the
 * browser, the person signs in there (Google or a new account by email) and taps Connect, and the app gets its own key.
 * The browser here plays the person's browser; the key must then work for the app's requests (Bearer).
 * Plan: "Desktop Sign in with Talk". Runs at desktop size only.
 */
const { signInWithBrowser } = createRequire(__filename)("../../desktop/src/signin.cjs") as {
  signInWithBrowser(server: string, open: (url: string) => void): Promise<{ ok: boolean; token?: string; message?: string }>;
};

test.skip(({ isMobile }) => isMobile, "the desktop app runs on computers");

/** Signed out, Connect sends them to sign in (through the first screen), keeping where to come back to. */
async function toSignIn(page: Page) {
  await expect(page).toHaveURL(/\/(welcome|login)\?next=%2Fdesktop%2Fconnect/);
  await page.waitForLoadState("networkidle");
  if (page.url().includes("/welcome")) {
    await page.getByRole("button", { name: "I have an account" }).or(page.getByRole("link", { name: "I have an account" })).first().click();
  }
  await expect(page).toHaveURL(/\/login\?next=%2Fdesktop%2Fconnect/);
  await page.waitForLoadState("networkidle");
}

/** Starts the app's sign-in; the page it opens goes to this browser tab. */
function startAppSignIn(page: Page) {
  let opened: (url: string) => void;
  const url = new Promise<string>((resolve) => (opened = resolve));
  const result = signInWithBrowser(SITE, (u) => opened(u));
  return { result, open: async () => page.goto(await url) };
}

async function keyWorks(token: string) {
  const res = await fetch(`${SITE}/api/limits`, { headers: { Authorization: `Bearer ${token}` } });
  return res.status;
}

test("the desktop app signs in with Google in the browser", async ({ page }) => {
  const email = testEmail("desktop-google");
  await nextGoogleAccount(email, "Desktop Tester");
  const app = startAppSignIn(page);
  await app.open();
  await toSignIn(page); // signed out: sign in first, then back to Connect
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByRole("button", { name: "Continue" }).click(); // the stand-in Google's account chooser
  await expect(page.getByRole("heading", { name: "Connect this computer?" })).toBeVisible();
  await page.getByRole("button", { name: "Connect" }).click();
  await expect(page.getByText("You're connected.")).toBeVisible();
  const got = await app.result;
  expect(got.ok, got.message).toBe(true);
  expect(await keyWorks(got.token!)).toBe(200);
});

test("the desktop app signs in with a new account made by email", async ({ page }) => {
  const email = testEmail("desktop-email");
  const app = startAppSignIn(page);
  await app.open();
  await toSignIn(page);
  await page.getByRole("link", { name: "make an account" }).click();
  await expect(page).toHaveURL(/\/signup/);
  await page.locator("input[type=email]:visible").fill(email);
  await page.locator("input[type=password]:visible").fill("e2e-test-pass-1");
  await page.getByRole("button", { name: "Make my account" }).click();
  await page.waitForURL(/\/check-email/);
  const mail = await latestEmail(email);
  await page.goto(mail.link!);
  await expect(page.getByRole("heading", { name: "Connect this computer?" })).toBeVisible();
  await page.getByRole("button", { name: "Connect" }).click();
  await expect(page.getByText("You're connected.")).toBeVisible();
  const got = await app.result;
  expect(got.ok, got.message).toBe(true);
  expect(await keyWorks(got.token!)).toBe(200);
});
