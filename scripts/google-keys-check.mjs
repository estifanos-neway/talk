#!/usr/bin/env node
/**
 * Asks Google whether Talk's Google sign-in keys work, with nobody signing in: a token request with a made-up code.
 * Google answers "invalid_grant" when the client id and secret are right (only the code is wrong), and
 * "invalid_client" or "unauthorized_client" when they are not. This would have caught the broken sign-in of
 * 30 November (the secret saved in place of the client id). Run inside the web container, so the keys never leave it:
 *
 *   docker compose -p talk -f infra/compose.yml exec -T web node scripts/google-keys-check.mjs
 *
 * Prints one line; exit 0 the keys work, 1 Google refused them, 2 no keys set, 3 Google couldn't be reached.
 */
const id = (process.env.GOOGLE_CLIENT_ID || "").trim();
const secret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();
if (!id || !secret) {
  console.log("[google-keys] no Google keys set");
  process.exit(2);
}
if (!/\.apps\.googleusercontent\.com$/.test(id)) {
  console.log("[google-keys] GOOGLE_CLIENT_ID doesn't look like a client id (it should end in .apps.googleusercontent.com)");
  process.exit(1);
}
const site = (process.env.BETTER_AUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
let res;
try {
  res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code: "talk-keys-check", client_id: id, client_secret: secret, redirect_uri: `${site}/api/auth/callback/google`, grant_type: "authorization_code" }),
    signal: AbortSignal.timeout(15_000),
  });
} catch (err) {
  console.log(`[google-keys] couldn't reach Google: ${err.message}`);
  process.exit(3);
}
const body = await res.json().catch(() => ({}));
if (body.error === "invalid_grant") {
  console.log("[google-keys] ok: Google accepts the client id and secret");
  process.exit(0);
}
console.log(`[google-keys] Google refused the keys: ${body.error ?? res.status}${body.error_description ? ` (${body.error_description})` : ""}`);
process.exit(1);
