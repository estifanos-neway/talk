/** Return links around paying. Pure, so pages and the browser can use it too. */

/** Only paths on this site, so a return link can't send someone elsewhere. */
export function safePath(path: string | null | undefined, fallback: string): string {
  return path && /^\/(?!\/)[\w\-/?=&.%]*$/.test(path) ? path : fallback;
}

/** Same, or null when there's no usable path. */
export const sitePath = (path: unknown): string | null => (typeof path === "string" && safePath(path, "") ? path : null);

/** Where Stripe sends someone after paying: /plan/done, which then offers the page they came from (`next`). */
export function doneUrl(base: string, next?: string | null): string {
  const n = sitePath(next);
  return `${base}/plan/done?session_id={CHECKOUT_SESSION_ID}${n ? `&next=${encodeURIComponent(n)}` : ""}`;
}

/** The pricing page, remembering the page the learner came from so paying can bring them back to it. */
export const pricingHref = (from?: string | null) => {
  const f = sitePath(from);
  return f && f !== "/pricing" ? `/pricing?from=${encodeURIComponent(f)}` : "/pricing";
};
