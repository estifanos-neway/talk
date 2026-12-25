import { devices, expect, test } from "@playwright/test";
import { agreeToRecording, go, onScreen, sessionUser } from "../lib/learner";
import { db, SITE } from "../lib/standins";

/**
 * Someone taps a link in a post and it opens in the app's own browser, which may refuse the microphone and where Google
 * never signs anyone in. They get a way into their normal browser, with the post's label kept. The apps' browsers are
 * played by Chromium with their user agent and, for the last test, a refused microphone (docs/marketing-links.md).
 */
const TIKTOK = "Mozilla/5.0 (Linux; Android 15; Pixel 7 Build/AP4A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 trill_400103 BytedanceWebview/d8a21c6";
const FACEBOOK = "Mozilla/5.0 (Linux; Android 15; Pixel 7 Build/AP4A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/520.0.0.44.99;]";
const LINK = "/?utm_source=tiktok&utm_content=video-1";

test.describe("inside Facebook's browser", () => {
  test.use({ userAgent: FACEBOOK });
  test("Explore Talk and Google both lead to the real browser, with the label", async ({ page }) => {
    await go(page, LINK);
    await page.getByRole("button", { name: "Explore Talk" }).click();
    await expect(page.getByRole("heading", { name: "Open Talk in Chrome." })).toBeVisible();
    const out = page.getByRole("link", { name: "Open in Chrome" });
    await expect(out).toHaveAttribute("href", `intent://${new URL(SITE).host}/?utm_source=tiktok&utm_content=video-1#Intent;scheme=http;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`);
    expect(await sessionUser(page), "no guest is made before they choose").toBeNull();

    await go(page, "/login");
    await page.getByRole("button", { name: "Continue with Google" }).click();
    await expect(page.getByText("Google doesn't sign people in from the browser inside Facebook.")).toBeVisible();
    await expect(out).toHaveAttribute("href", /\/login\?utm_source=tiktok&utm_content=video-1#Intent/);
    await page.getByRole("button", { name: "Use my email here instead" }).click();
    await expect(page.getByLabel("Email")).toBeVisible();
  });
});

test.describe("inside TikTok's browser, which refuses the microphone", () => {
  test.use({ userAgent: TIKTOK, permissions: ["clipboard-read", "clipboard-write"] });
  test("the link can be copied, and staying still leads out when the microphone is refused", async ({ page, context, browser }) => {
    await context.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
    });
    await go(page, LINK);
    await page.getByRole("button", { name: "Explore Talk" }).click();
    // TikTok ignores links that leave it, so there is no button that would do nothing.
    await expect(page.getByRole("link", { name: "Open in Chrome" })).toHaveCount(0);
    await page.getByRole("button", { name: "Copy the link instead" }).click();
    await expect(page.getByText("Now paste it in Chrome.")).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(`${new URL(SITE).origin}${LINK}`);

    await test.step("carry on here, and the microphone is refused", async () => {
      await page.getByRole("button", { name: "Carry on here" }).click();
      await page.getByRole("button", { name: "Meetings at work" }).click();
      await page.getByRole("button", { name: "Start talking" }).click();
      await agreeToRecording(page);
      await expect(page.getByText("The browser inside TikTok doesn't let Talk use your microphone.", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Try the microphone again" }).click();
      await expect(page.getByRole("button", { name: "Start talking" })).toBeVisible();
    });

    await test.step("the copied link, in the normal browser, counts for the same post", async () => {
      const normal = await browser.newContext({ userAgent: devices["Pixel 7"].userAgent }) /* not this test's own */;
      const tab = await normal.newPage();
      await go(tab, copied);
      await tab.getByRole("button", { name: "Explore Talk" }).click();
      await expect(onScreen(tab, "What would you like to speak better for?")).toBeVisible();
      const me = await sessionUser(tab);
      const [row] = await db()`select source, content from signup_sources where user_id = ${me!.id}`;
      expect(row).toEqual({ source: "tiktok", content: "video-1" });
      await normal.close();
    });
  });
});

test("a shared link has a picture and words that say what Talk does", async ({ request }) => {
  const html = await (await request.get("/?ref=x")).text();
  expect(html).toContain('property="og:title" content="Talk better in meetings, interviews and calls"');
  const image = html.match(/property="og:image" content="([^"]+)"/)?.[1];
  expect(image).toBeTruthy();
  const picture = await request.get(new URL(image!).pathname);
  expect(picture.headers()["content-type"]).toBe("image/jpeg");
  expect(await (await request.get("/robots.txt")).text()).toContain("Allow: /");
});
