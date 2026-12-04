/** Account settings that pages and the auth server both read. Server-side only (reads the environment). */
export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 128;

/**
 * A Google OAuth client ID looks like `<number>-<letters>.apps.googleusercontent.com`. Anything else (above all a client
 * secret, which starts with `GOCSPX-`) would be sent to Google in the address bar and fail with "OAuth client was not
 * found", so it must never reach the button.
 */
export function googleClientIdLooksRight(id: string | undefined, secret: string | undefined): boolean {
  if (!id || !secret) return false;
  if (id === secret || id.startsWith("GOCSPX-")) return false;
  return /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(id);
}

let warned = false;

/** Sign in with Google shows only when the server has a Google client whose ID looks like one. */
export const googleEnabled = () => {
  if (process.env.TALK_STANDINS === "1") return true; // the stand-in Google (src/lib/standins/google.ts)
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  const ok = googleClientIdLooksRight(id, secret);
  if (!ok && id && secret && !warned) {
    warned = true;
    console.error("[accounts] GOOGLE_CLIENT_ID is not a Google client ID (ends in .apps.googleusercontent.com); Google sign-in is off.");
  }
  return ok;
};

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
