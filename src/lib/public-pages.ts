import type { Metadata } from "next";
import { GUIDES } from "./guides";
import { POLICY_VERSION } from "./legal/site";

/**
 * The pages search engines may show, in one place: the sitemap lists exactly these, and each page's metadata comes from
 * `searchable`. Every other page keeps the layout's noindex. Addresses are relative: SITE_URL (src/lib/legal/site.ts)
 * completes them, so a domain move changes one line. See docs/search.md.
 */
export const SEARCH_PAGES: { path: string; updated?: string }[] = [
  { path: "/welcome" },
  { path: "/guides" },
  ...GUIDES.map((g) => ({ path: `/guides/${g.slug}`, updated: g.updated })),
  { path: "/pricing" },
  { path: "/privacy", updated: POLICY_VERSION },
  { path: "/terms", updated: POLICY_VERSION },
];

/**
 * Metadata for a page open to search: its own title and description, one address, and the usual share picture.
 * `shared` is the title on a shared link, when it should differ from the one in search results.
 */
export function searchable({ path, title, description, shared = title }: { path: string; title: string; description: string; shared?: string }): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: { index: true, follow: true },
    openGraph: { type: "website", siteName: "Talk", title: shared, description, url: path, images: ["/opengraph-image.jpg"] },
  };
}
