import { recordAppError } from "@/lib/db";
import { guardRate } from "@/lib/limits/rate";

/**
 * Errors the browser caught (Talk's error screens, src/app/error.tsx and global-error.tsx), written to app_errors with
 * kind "client" so the admin dashboard shows them next to the server's. JSON { message, digest?, stack?, path?, where? }.
 * Open to everyone (a broken page may have lost its session), rate-limited per address, and every field is cut short.
 * No account id or page content is stored, as with server errors.
 */
export async function POST(request: Request) {
  const limited = await guardRate(request, "errors", null);
  if (limited) return limited;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.slice(0, max) : null);
  const message = str(body?.message, 1000);
  if (!message) return Response.json({ error: "Send 'message'." }, { status: 400 });
  const where = body?.where === "global" ? "client-global" : "client";
  await recordAppError({ method: "GET", path: str(body?.path, 300), kind: where, message, digest: str(body?.digest, 100), stack: str(body?.stack, 4000) });
  return new Response(null, { status: 204 });
}
