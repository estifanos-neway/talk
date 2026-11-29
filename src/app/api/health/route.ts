import { connection } from "next/server";
import { requestUserId } from "@/lib/auth";
import { runHealthChecks } from "@/lib/health";

/**
 * Public health page: 200 when every dependency answers, 503 otherwise. Used by the outside uptime check and the
 * server's health script. It shows only check names and timings, never data.
 *
 * The desktop app also calls it with its key to test its server address and key: a request that carries an
 * Authorization header with a wrong key still gets 401, so the app can tell a wrong key from a wrong address.
 */
export async function GET(request: Request) {
  await connection(); // always answer live, never from a prerendered copy
  if (request.headers.get("authorization") && !(await requestUserId(request))) {
    return Response.json({ ok: false, error: "Invalid key" }, { status: 401 });
  }
  const health = await runHealthChecks();
  return Response.json({ ...health, app: "talk" }, { status: health.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
