/**
 * Facts the legal pages and the consent step state about Talk. One place, so a change here changes every page.
 * Careful drafts, not legal advice: the owner reads them (Linear TAL-31). See docs/legal.md.
 */

/*
 * The pages name the service ("Talk"), never the owner personally: no name, no "he", no country or address
 * (owner's call, 2026-12-01).
 */

/** Where privacy questions and requests go. Must be an inbox someone reads. */
export const CONTACT_EMAIL = "hello@talk.estifanos.dev";

/**
 * The live site's address, for link previews: they need a full address for the picture, and the pages are built before
 * the server's own settings are known.
 */
export const SITE_URL = "https://talk.estifanos.dev";

/** People must be at least this old to use Talk. */
export const MINIMUM_AGE = 16;

/**
 * The version people agree to. Change it (to the day of the change) whenever the meaning of the privacy policy,
 * the terms or the consent step changes, not for spelling fixes. The consent step saves this with the date, and
 * asks again when it no longer matches.
 */
export const POLICY_VERSION = "2026-12-25";

/** POLICY_VERSION as shown on the pages: "29 November 2026". */
export function policyDate(version: string = POLICY_VERSION): string {
  const [y, m, d] = version.split("-").map(Number);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${d} ${months[m - 1]} ${y}`;
}
