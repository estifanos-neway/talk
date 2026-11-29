import { isAuthorized } from "@/lib/auth";

/** Lets the desktop app check its server address and key: 200 when both are right, 401 for a wrong key. */
export async function GET(request: Request) {
  if (!isAuthorized(request)) return Response.json({ ok: false, error: "Invalid key" }, { status: 401 });
  return Response.json({ ok: true, app: "talk" });
}
