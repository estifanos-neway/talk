/**
 * Stand-ins for the outside services, for end-to-end tests only (e2e/README.md): speech scoring, email, Google sign-in
 * and the clock. The AI has its own (LLM_PROVIDER=fake with TALK_FAKE_LLM=1, src/lib/llm/fake.ts).
 *
 * Switched on with TALK_STANDINS=1, and refused unless the site's own address (BETTER_AUTH_URL) is this machine or a
 * private network address (an Android emulator reaches the host at 10.0.2.2). So a stray setting can never put them on
 * the live site or staging: they would stop the server from starting instead.
 */

export const standInsOn = () => process.env.TALK_STANDINS === "1";

/** Loopback, private ranges and the emulator's host alias. */
export function isLocalAddress(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (h === "localhost" || h === "::1" || h.endsWith(".localhost")) return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

/** Why the stand-ins may not run here, or null when they may. */
export function standInRefusal(env: NodeJS.ProcessEnv = process.env): string | null {
  const site = env.BETTER_AUTH_URL;
  if (!site) return "TALK_STANDINS=1 needs BETTER_AUTH_URL set to this machine's address (for example http://127.0.0.1:3200).";
  let host: string;
  try {
    host = new URL(site).hostname;
  } catch {
    return `BETTER_AUTH_URL is not an address: ${site}`;
  }
  if (!isLocalAddress(host)) return `TALK_STANDINS=1 is refused: the site's address ${host} is not this machine or a private network.`;
  if (/^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY ?? "")) return "TALK_STANDINS=1 is refused next to a live Stripe key.";
  if (!env.TALK_STANDIN_URL) return "TALK_STANDINS=1 needs TALK_STANDIN_URL, the stand-in server (e2e/standins/server.mjs).";
  return null;
}

/** Throws when stand-ins are switched on where they must not be. Call before using any of them. */
export function assertStandInsAllowed() {
  const why = standInRefusal();
  if (why) throw new Error(why);
}

/** Address of the stand-in server for the server's own calls (emails, Google's token exchange). */
export function standInUrl(path: string): string {
  assertStandInsAllowed();
  return new URL(path, process.env.TALK_STANDIN_URL).toString();
}

/** Address of the stand-in server as the browser or app sees it (the Google sign-in page). */
export function standInPublicUrl(path: string): string {
  assertStandInsAllowed();
  return new URL(path, process.env.TALK_STANDIN_PUBLIC_URL || process.env.TALK_STANDIN_URL).toString();
}
