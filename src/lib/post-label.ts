import "server-only";
import { cookies } from "next/headers";
import { encodeSource, SOURCE_COOKIE, sourceFromCookies, sourceFromQuery } from "./signup-source";

/**
 * The label of the post this visitor came from, as a query string ("utm_source=tiktok&utm_content=video-12"), or
 * null. Pages hand it to "Open Talk in Safari", so the visit still counts for that post in the other browser. The
 * cookie wins; `params` covers the very first request, before the browser has the cookie.
 */
export async function postLabel(params: Record<string, string | string[] | undefined> = {}): Promise<string | null> {
  const cookie = (await cookies()).get(SOURCE_COOKIE)?.value;
  const kept = cookie ? sourceFromCookies(`${SOURCE_COOKIE}=${encodeURIComponent(cookie)}`) : null;
  const query = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const source = kept ?? sourceFromQuery(query);
  return source ? encodeSource(source) : null;
}
