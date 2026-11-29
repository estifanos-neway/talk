import "server-only";
import { POLICY_VERSION } from "./legal/site";
import { RECORDING_CONSENT } from "./legal/consent";
import { hasConsent } from "./db";

/**
 * The consent step before recording (wording in src/lib/legal/consent.ts, rules in docs/legal.md). The browser asks
 * first (components/recording-consent.tsx); the routes that take audio check again here, so nothing is uploaded or
 * analysed for someone who hasn't agreed to the current policy version.
 *
 * The desktop app (a request with its key) is let through: it asks for its own consent during set-up, on the
 * computer, before it records any call (desktop/src/consent.cjs).
 */
export async function hasRecordingConsent(userId: string): Promise<boolean> {
  return hasConsent(userId, "recording", POLICY_VERSION);
}

/** null when the request may carry audio; otherwise the 403 answer to send back. */
export async function recordingConsentRequired(request: Request, userId: string): Promise<Response | null> {
  if (request.headers.get("authorization")) return null;
  if (await hasRecordingConsent(userId)) return null;
  return Response.json({ error: RECORDING_CONSENT.declinedNote, consent: "required" }, { status: 403 });
}
