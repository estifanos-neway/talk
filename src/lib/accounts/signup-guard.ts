import "server-only";
import { reserveSignUp } from "../db";
import { clientIp, networkPrefix } from "../limits/meter";
import DISPOSABLE from "./disposable-domains.json";

/**
 * Checks on a new email sign-up, besides the bot check (Turnstile) and Better Auth's per-address rate limit:
 * - throwaway email domains are refused (list from disposable-email-domains, refreshed by
 *   `node scripts/update-disposable-domains.mjs`), including their subdomains;
 * - at most SIGNUPS_PER_NETWORK new accounts per network a day (the first three parts of an IPv4 address, the first
 *   four groups of an IPv6 one), counted from the sign-in log. The check takes a place in the log at once ("pending",
 *   settled by the sign-up's after hook), so a burst from one network can't all slip through together (TAL-65).
 * Google sign-ups skip both: Google has already checked the person.
 */

const BLOCKED = new Set<string>(DISPOSABLE as string[]);

export const SIGNUPS_PER_NETWORK = Number(process.env.TALK_SIGNUPS_PER_NETWORK_DAILY) || 5;

export function isThrowawayEmail(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@")[1];
  if (!domain) return false;
  const parts = domain.split(".");
  for (let i = 0; i < parts.length - 1; i++) if (BLOCKED.has(parts.slice(i).join("."))) return true;
  return false;
}

export type SignUpRefusal = { code: "THROWAWAY_EMAIL" | "TOO_MANY_SIGNUPS"; message: string };

export interface SignUpCheck {
  refusal: SignUpRefusal | null;
  /** The pending sign-in log entry this sign-up took, to settle when it finishes (null when none was taken). */
  reservation: number | null;
}

export async function checkSignUp(email: string, headers: Headers | undefined, now = new Date()): Promise<SignUpCheck> {
  if (isThrowawayEmail(email)) {
    return { refusal: { code: "THROWAWAY_EMAIL", message: "Please use an email address you keep. Temporary email addresses can't be used for Talk." }, reservation: null };
  }
  const ip = headers ? clientIp(headers) : null;
  // The sign-in log stores IPv6 addresses as written, so the prefix is matched on the address as given.
  const prefix = ip ? (ip.includes(":") && !ip.startsWith("::ffff:") ? ipv6Prefix(ip) : networkPrefix(ip)) : null;
  if (!ip || !prefix) return { refusal: null, reservation: null };
  // If the database can't be asked, the sign-up goes ahead (as before): the per-address rate limit still holds.
  const reservation = await reserveSignUp(prefix, ip, new Date(now.getTime() - 24 * 3600 * 1000), SIGNUPS_PER_NETWORK).catch(() => undefined);
  if (reservation === null) {
    return { refusal: { code: "TOO_MANY_SIGNUPS", message: "Too many new accounts were made from this network today. Please try again tomorrow, or sign in with Google." }, reservation: null };
  }
  return { refusal: null, reservation: reservation ?? null };
}

/** The first four groups of an IPv6 address exactly as written (no expansion), for matching the log by prefix. */
function ipv6Prefix(ip: string): string | null {
  const groups = ip.split("::")[0].split(":");
  return groups.length >= 4 ? groups.slice(0, 4).join(":") + ":" : null;
}
