import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/legal/site";

/**
 * Lets link previews (and everyone else) read the pages. Which pages may appear in search is each page's own `robots`
 * setting (src/lib/public-pages.ts; the layout says noindex for all others), not this file's: a page blocked here could
 * still be listed by its address, because the search engine never gets to read its noindex.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" }, sitemap: `${SITE_URL}/sitemap.xml` };
}
