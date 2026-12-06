import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end journeys (e2e/README.md). Start the stack first: `node scripts/e2e-stack.mjs up`, then
 * `npx playwright test -c e2e`. A test voice plays into a fake microphone; every outside service is a stand-in.
 */
const voice = path.resolve(__dirname, "fixtures/voice.wav");

export default defineConfig({
  testDir: "./journeys",
  outputDir: "./test-results",
  timeout: 4 * 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 2,
  // A journey that passes only on its second try is reported as flaky in the summary, never hidden.
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["github"], ["html", { outputFolder: "report", open: "never" }]] : [["list"], ["html", { outputFolder: "report", open: "never" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://127.0.0.1:3200",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    permissions: ["microphone"],
    launchOptions: {
      args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${voice}`, "--autoplay-policy=no-user-gesture-required"],
    },
  },
  projects: [
    // The admin dashboard and the deploy's live check have no phone layout: they run at desktop size only.
    { name: "phone", testIgnore: /(admin|live-check)\.spec\.ts$/, use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 860 } } },
    // Journeys that disturb the whole stack (stopping the worker, moving the clock) run one at a time, after the others.
    { name: "solo", workers: 1, testMatch: /\.solo\.ts$/, dependencies: ["phone", "desktop"], use: { ...devices["Desktop Chrome"] } },
    // Safari's engine at iPhone size, for the journeys about playing audio (E2E_WEBKIT=1; needs `playwright install webkit`).
    ...(process.env.E2E_WEBKIT === "1" ? [{ name: "iphone", testMatch: /listen\.spec\.ts$/, use: { ...devices["iPhone 15"], permissions: [], launchOptions: { args: [] } } }] : []),
    // The real desktop app on a virtual screen and sound card (Linux with Xvfb and PulseAudio): E2E_DESKTOP_APP=1.
    ...(process.env.E2E_DESKTOP_APP === "1" ? [{ name: "desktop-app", testMatch: /\.desktop\.ts$/, workers: 1, use: { ...devices["Desktop Chrome"] } }] : []),
  ],
});
