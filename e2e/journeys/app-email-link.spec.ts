import { expect, test } from "@playwright/test";
import { sessionUser, signUpByEmail } from "../lib/learner";
import { latestEmail, testEmail } from "../lib/standins";

/**
 * Made an account by email in the phone app: the email's link opens in the phone's browser, not the app. That page
 * offers "Open the Talk app", which hands the session to the app with a one-time token (src/lib/accounts/app-auth.ts),
 * and the app's web view comes back signed in. Here a page that looks like the app (window.Capacitor) plays the app;
 * the real apps walk the same path in mobile/e2e/stack/email-link.yaml.
 */
test("an account made in the phone app is signed in there from the email link", async ({ browser, page }) => {
  await page.addInitScript(() => {
    (window as unknown as { Capacitor: object }).Capacitor = { isNativePlatform: () => true, Plugins: {} };
  });
  const email = testEmail("app-email");

  await test.step("make an account in the app", async () => {
    await page.goto("/signup");
    await page.waitForLoadState("networkidle");
    await signUpByEmail(page, email);
  });

  const mail = await latestEmail(email);
  expect(mail.link, "the email has a link").toBeTruthy();

  const openApp = await test.step("the link opens in the phone's browser, which offers to open the app", async () => {
    const phoneBrowser = await browser.newContext();
    const tab = await phoneBrowser.newPage();
    await tab.goto(mail.link!);
    await expect(tab.getByRole("heading", { name: "You're in." })).toBeVisible();
    const href = await tab.getByRole("link", { name: "Open the Talk app" }).getAttribute("href");
    const res = await tab.request.get(href!, { maxRedirects: 0 });
    await phoneBrowser.close();
    expect(res.status()).toBe(307);
    return new URL(res.headers()["location"]);
  });

  await test.step("the app is signed in", async () => {
    expect(openApp.protocol).toBe("talkapp:");
    const token = openApp.searchParams.get("token");
    expect(token, "the app address carries a one-time token").toBeTruthy();
    await page.goto(`/api/app-auth/claim?token=${token}&next=${encodeURIComponent(openApp.searchParams.get("next") ?? "/")}`);
    await expect(page).not.toHaveURL(/\/(welcome|login|signup|check-email)/);
    expect((await sessionUser(page))?.email).toBe(email);
  });
});
