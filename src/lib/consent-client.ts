"use client";

/**
 * The browser side of the recording consent (server side: src/lib/consent.ts). Every way of recording or uploading
 * calls `ensureRecordingConsent()` before it touches the microphone or sends a file: it resolves true straight away
 * once the person has agreed to the current policy version, and otherwise opens the "Before you record" step
 * (components/recording-consent.tsx, mounted once in the root layout) and resolves with their answer.
 */
type Opener = (declinedBefore: boolean) => Promise<boolean>;

let agreed: boolean | null = null;
let declined = false;
let opener: Opener | null = null;

/** The consent step registers itself here when it mounts. */
export function registerConsentStep(open: Opener | null) {
  opener = open;
}

/** Forget the cached answer (after withdrawing on the account page, or when the server says consent is missing). */
export function resetRecordingConsent() {
  agreed = null;
}

async function checkServer(): Promise<boolean> {
  try {
    const res = await fetch("/api/consent", { cache: "no-store" });
    if (!res.ok) return false;
    return Boolean(((await res.json()) as { agreed?: boolean }).agreed);
  } catch {
    return false;
  }
}

export async function ensureRecordingConsent(): Promise<boolean> {
  if (agreed) return true;
  agreed = await checkServer();
  if (agreed) return true;
  // Without the step on the page (shouldn't happen), say no: the server would refuse the audio anyway.
  if (!opener) return false;
  const yes = await opener(declined);
  if (!yes) {
    declined = true;
    return false;
  }
  const res = await fetch("/api/consent", { method: "POST" }).catch(() => null);
  agreed = Boolean(res?.ok);
  return agreed;
}

/** True when an API answer means "agree first" (the 403 from recordingConsentRequired). */
export function isConsentRequired(status: number, body: unknown): boolean {
  return status === 403 && (body as { consent?: string } | null)?.consent === "required";
}
