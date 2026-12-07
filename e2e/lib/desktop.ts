import { createRequire } from "node:module";
import { expect, type Page } from "@playwright/test";
import { SITE } from "./standins";

const { signInWithBrowser } = createRequire(__filename)("../../desktop/src/signin.cjs") as {
  signInWithBrowser(server: string, open: (url: string) => void): Promise<{ ok: boolean; token?: string; message?: string }>;
};

/**
 * A desktop key for the learner signed in on this page, got the only way the app gets one: "Sign in with Talk"
 * (the app's own desktop/src/signin.cjs opens /desktop/connect, the learner taps Connect).
 */
export async function desktopKey(page: Page): Promise<string> {
  let opened: (url: string) => void;
  const url = new Promise<string>((resolve) => (opened = resolve));
  const result = signInWithBrowser(SITE, (u) => opened(u));
  await page.goto(await url);
  await expect(page.getByRole("heading", { name: "Connect this computer?" })).toBeVisible();
  await page.getByRole("button", { name: "Connect" }).click();
  await expect(page.getByText("You're connected.")).toBeVisible();
  const got = await result;
  expect(got.ok, got.message).toBe(true);
  expect(got.token).toMatch(/^talk_[A-Za-z0-9_-]{20,}$/);
  return got.token!;
}
