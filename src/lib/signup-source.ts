/**
 * Where a new person came from: the label on the link they opened (?utm_source=tiktok&utm_content=video-12, or the
 * short ?ref=tiktok). Links are ours, so a label names a channel and a post, never a person. The proxy keeps it in a
 * first-party cookie (the first labelled link wins, for 30 days) and it is stored once, when their guest or account
 * is made (signup_sources). How to label links: docs/marketing-links.md.
 */
export const SOURCE_COOKIE = "talk_from";
export const SOURCE_DAYS = 30;

export interface SignupSource {
  source: string;
  medium: string | null;
  campaign: string | null;
  /** The single post, video or ad. */
  content: string | null;
}

/** Lower case, only a-z 0-9 . _ -, at most 60 characters, so a hand-typed link can't put odd text in the database. */
function label(v: string | null): string | null {
  const s = (v ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return s || null;
}

/** The label on a link, or null when it has none. */
export function sourceFromQuery(q: URLSearchParams): SignupSource | null {
  const source = label(q.get("utm_source")) ?? label(q.get("ref"));
  if (!source) return null;
  return { source, medium: label(q.get("utm_medium")), campaign: label(q.get("utm_campaign")), content: label(q.get("utm_content")) };
}

/** The cookie's value: the same fields as a query string. */
export function encodeSource(s: SignupSource): string {
  const q = new URLSearchParams({ utm_source: s.source });
  if (s.medium) q.set("utm_medium", s.medium);
  if (s.campaign) q.set("utm_campaign", s.campaign);
  if (s.content) q.set("utm_content", s.content);
  return q.toString();
}

/** Reads the label from a request's Cookie header. The cookie is the visitor's to edit, so it is cleaned again. */
export function sourceFromCookies(header: string | null | undefined): SignupSource | null {
  const pair = (header ?? "").split(/;\s*/).find((c) => c.startsWith(`${SOURCE_COOKIE}=`));
  if (!pair) return null;
  try {
    return sourceFromQuery(new URLSearchParams(decodeURIComponent(pair.slice(SOURCE_COOKIE.length + 1))));
  } catch {
    return null;
  }
}
