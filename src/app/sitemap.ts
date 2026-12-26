import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/legal/site";
import { SEARCH_PAGES } from "@/lib/public-pages";

export default function sitemap(): MetadataRoute.Sitemap {
  return SEARCH_PAGES.map((p) => ({ url: SITE_URL + p.path, ...(p.updated ? { lastModified: p.updated } : {}) }));
}
