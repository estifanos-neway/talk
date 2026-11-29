import { turnOffByToken } from "@/lib/reminders/service";

/**
 * Turns the daily reminder off from an email, without signing in: the reminder's secret is in the link (`?t=`).
 * POSTed by the "Stop these reminders" page, and by mail apps' own unsubscribe button (RFC 8058 one-click).
 */
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("t") ?? "";
  const ok = await turnOffByToken(token);
  return Response.json({ off: ok }, { status: ok ? 200 : 404 });
}
