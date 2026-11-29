/**
 * Runs once when a Next.js server starts. Starts the clean-up job that enforces the privacy policy's retention
 * numbers (src/lib/retention.ts); Node.js only, never in the Edge runtime.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { scheduleRetention } = await import("./lib/retention");
    scheduleRetention();
  }
}
