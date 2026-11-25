import { multiUser, verifyLogin } from "@/lib/accounts";
import { keyFor } from "@/lib/desktop-link";
import { checkPassword, OWNER_ID } from "@/lib/session";

// Same guard as the web sign-in: at most 5 failed attempts per address per 10 minutes.
const failures = new Map<string, { count: number; since: number }>();
const WINDOW_MS = 10 * 60 * 1000;

/** GET: what the app should ask for. POST: sign in from the desktop app itself (the fallback to the browser). */
export async function GET() {
  return Response.json({ app: "talk", accounts: multiUser() });
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const r = failures.get(ip);
  if (r && Date.now() - r.since < WINDOW_MS && r.count >= 5) return Response.json({ error: "Too many tries. Wait 10 minutes." }, { status: 429 });
  const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown; label?: unknown } | null;
  const password = typeof body?.password === "string" ? body.password : "";
  const userId = multiUser() ? (verifyLogin(String(body?.email ?? ""), password)?.id ?? null) : checkPassword(password) ? OWNER_ID : null;
  const token = userId ? keyFor(userId, typeof body?.label === "string" ? body.label.slice(0, 60) : "Desktop app") : null;
  if (!token) {
    const fresh = !r || Date.now() - r.since >= WINDOW_MS;
    failures.set(ip, { count: fresh ? 1 : r.count + 1, since: fresh ? Date.now() : r.since });
    return Response.json({ error: "That didn't match. Try again." }, { status: 401 });
  }
  failures.delete(ip);
  return Response.json({ token });
}
