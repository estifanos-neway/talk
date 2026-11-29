import { ADMIN_COOKIE, checkPassword, clearFailures, createAdminToken, isLockedOut, noteFailure, notSetUp, safeNext, SESSION_HOURS } from "@/lib/auth";

// Behind Caddy the first address is the visitor's; without a proxy in front, everyone shares one bucket.
const clientAddress = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";

/** The login form posts here: password, next. Sets the admin cookie and redirects. */
export async function POST(request: Request) {
  const form = await request.formData();
  const next = safeNext(form.get("next"));
  // Relative redirects: behind the reverse proxy, request.url carries the internal address, not the public one.
  const back = (error: string) => {
    const params = new URLSearchParams({ error });
    if (next !== "/") params.set("next", next);
    return new Response(null, { status: 303, headers: { Location: `/login?${params}` } });
  };

  if (notSetUp()) return back("setup");
  const ip = clientAddress(request);
  if (isLockedOut(ip)) return back("locked");
  if (!checkPassword(String(form.get("password") ?? ""))) {
    noteFailure(ip);
    await new Promise((r) => setTimeout(r, 400));
    return back("wrong");
  }
  clearFailures(ip);

  const secure = request.headers.get("x-forwarded-proto") === "https" || new URL(request.url).protocol === "https:";
  const cookie = [`${ADMIN_COOKIE}=${createAdminToken()}`, "Path=/", "HttpOnly", "SameSite=Strict", `Max-Age=${SESSION_HOURS * 3600}`, secure ? "Secure" : ""]
    .filter(Boolean)
    .join("; ");
  return new Response(null, { status: 303, headers: { Location: next, "Set-Cookie": cookie } });
}
