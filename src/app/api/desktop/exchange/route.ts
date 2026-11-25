import { exchangeDesktopCode } from "@/lib/desktop-link";

/** The desktop app swaps its one-time code (from signing in in the browser) for its own key. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { code?: unknown; label?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code : "";
  const label = typeof body?.label === "string" ? body.label.slice(0, 60) : "Desktop app";
  const token = code ? exchangeDesktopCode(code, label) : null;
  if (!token) return Response.json({ error: "That sign-in link expired. Try again." }, { status: 400 });
  return Response.json({ token });
}
