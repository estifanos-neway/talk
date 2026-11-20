import { checkPassword, createSessionToken, misconfigured, SESSION_COOKIE, SESSION_DAYS } from "@/lib/session";

// Slows down password guessing: at most 5 failed attempts per address per 10 minutes.
const failures = new Map<string, { count: number; since: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILURES = 5;

function clientAddress(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}

/** Form post from the login page: password, next. Sets the session cookie and redirects. */
export async function POST(request: Request) {
  const form = await request.formData();
  const next = String(form.get("next") || "/");
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  // Relative redirects: behind the reverse proxy, request.url carries the internal address, not the public one.
  const back = (error: string) => {
    const params = new URLSearchParams({ error });
    if (safeNext !== "/") params.set("next", safeNext);
    return new Response(null, { status: 303, headers: { Location: `/login?${params}` } });
  };

  if (misconfigured()) return back("setup");
  const ip = clientAddress(request);
  const record = failures.get(ip);
  if (record && Date.now() - record.since < WINDOW_MS && record.count >= MAX_FAILURES) return back("locked");

  if (!checkPassword(String(form.get("password") ?? ""))) {
    const fresh = !record || Date.now() - record.since >= WINDOW_MS;
    failures.set(ip, { count: fresh ? 1 : record.count + 1, since: fresh ? Date.now() : record.since });
    return back("wrong");
  }
  failures.delete(ip);

  const secure = request.headers.get("x-forwarded-proto") === "https" || new URL(request.url).protocol === "https:";
  const cookie = [
    `${SESSION_COOKIE}=${createSessionToken()}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_DAYS * 24 * 60 * 60}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
  return new Response(null, { status: 303, headers: { Location: safeNext, "Set-Cookie": cookie } });
}
