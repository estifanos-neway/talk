/**
 * Talk's current address and the ones it had before. The current one is BETTER_AUTH_URL; as soon as that names a new
 * domain, the addresses below count as former: their pages hand visitors over to the new address (src/proxy.ts,
 * src/app/api/moved), while /api keeps answering on them for installed apps, uploads and webhooks. Until then this
 * does nothing. See .claude/domain-move.md.
 */
const KNOWN = [
  "talk.estifanos.dev", // former address
  "staging.talk.estifanos.dev", // former address
];

const current = (): URL | null => {
  try {
    return new URL(process.env.BETTER_AUTH_URL ?? "");
  } catch {
    return null;
  }
};

/** Staging only ever takes over from staging, and the live site from the live site. */
const staging = (host: string) => host.startsWith("staging.");

/** Where the site lives now, without a slash at the end; null when BETTER_AUTH_URL isn't set (development). */
export const siteOrigin = (): string | null => current()?.origin ?? null;

/** The addresses this site had before the current one. Tests add their own with TALK_FORMER_HOSTS. */
export function formerOrigins(): string[] {
  const now = current();
  if (!now) return [];
  const extra = (process.env.TALK_FORMER_HOSTS ?? "").split(",").map((h) => h.trim()).filter(Boolean);
  // A copy on this machine (plain http) never moved from the live site, so it must not send anyone there.
  const known = now.protocol === "https:" ? KNOWN : [];
  return [...extra, ...known].filter((h) => h !== now.host && staging(h) === staging(now.host)).map((h) => `${now.protocol}//${h}`);
}

/** Whether a request came in on an address the site has moved away from. */
export function onFormerAddress(headers: Headers): boolean {
  const host = headers.get("host")?.toLowerCase();
  return Boolean(host) && formerOrigins().some((o) => new URL(o).host === host);
}

/**
 * Set in the phone app's web view once it has asked the former address for its sign-in, so it asks only once. The
 * phone app's web view belongs to one address, so a new version of the app starts without the old one's cookies.
 */
export const FETCHED_COOKIE = "talk_moved";
