/** Account settings that pages and the auth server both read. Server-side only (reads the environment). */
export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 128;

/** Sign in with Google shows only when the server has a Google client. */
export const googleEnabled = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/** Cloudflare Turnstile (the bot check on sign-up and sign-in), when both keys are set. */
export function turnstileKeys(): { site: string; secret: string } | null {
  const site = process.env.TURNSTILE_SITE_KEY;
  const secret = process.env.TURNSTILE_SECRET_KEY;
  return site && secret ? { site, secret } : null;
}

/**
 * TALK_ALLOW_OPEN=1 runs without sign-in, as the built-in user (local test servers and screenshots only; never on a
 * public server).
 */
export const openMode = () => process.env.TALK_ALLOW_OPEN === "1";
