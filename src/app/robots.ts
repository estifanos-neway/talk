import type { MetadataRoute } from "next";

/**
 * Lets link previews (and everyone else) read the pages. Which pages may appear in search is each page's own `robots`
 * setting (src/app/layout.tsx), not this file's.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" } };
}
