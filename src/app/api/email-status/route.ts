import { connection } from "next/server";
import { emailDown } from "@/lib/accounts/email";

/**
 * { down }: whether Talk's last email failed to send (within the last few minutes) with none working since. Pages that
 * just asked for an email ask this for a minute, so nobody waits for an email that isn't coming (TAL-62). It says
 * nothing about any address or account.
 */
export async function GET() {
  await connection();
  return Response.json({ down: emailDown() }, { headers: { "Cache-Control": "no-store" } });
}
