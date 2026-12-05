/**
 * Test accounts: sign-ups made by release proofs and load tests, marked `is_test` so the admin dashboard's numbers
 * stay honest. An address counts as a test when its domain is one nobody receives real mail at:
 *
 * - `resend.dev`: Resend's test inboxes (`delivered+<label>@resend.dev` accepts mail and shows it in Resend's log)
 * - `*.resend.app`: Resend's receiving addresses, the nightly email check's test inbox (scripts/email-check.mjs)
 * - the reserved example and test domains (RFC 2606): `example.com`, `example.net`, `example.org`, `*.test`
 *
 * Accounts can also be marked by hand: `UPDATE "user" SET is_test = true WHERE id = '...'` (or `markTestUser`).
 */
const TEST_DOMAINS = new Set(["resend.dev", "example.com", "example.net", "example.org"]);

export function isTestEmail(email: string | null | undefined): boolean {
  const domain = (email ?? "").trim().toLowerCase().split("@")[1];
  if (!domain) return false;
  return TEST_DOMAINS.has(domain) || domain.endsWith(".test") || domain.endsWith(".resend.app");
}
