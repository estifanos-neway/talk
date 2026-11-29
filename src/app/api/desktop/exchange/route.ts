import { exchangeDesktopCode } from "@/lib/accounts/desktop";
import { guardRate } from "@/lib/limits/rate";

/** The desktop app swaps its one-time code (from "Sign in with Talk" in the browser) for its own key. */
export async function POST(request: Request) {
  const limited = await guardRate(request, "exchange", null);
  if (limited) return limited;
  const body = (await request.json().catch(() => null)) as { code?: unknown; label?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code : "";
  const label = typeof body?.label === "string" ? body.label.slice(0, 60) : "Desktop app";
  const token = code ? await exchangeDesktopCode(code, label) : null;
  if (!token) return Response.json({ error: "That sign-in link expired. Try again." }, { status: 400 });
  return Response.json({ token }, { headers: { "Cache-Control": "no-store" } });
}
