import { connection } from "next/server";
import { emailDown } from "@/lib/accounts/email";
import { emailQueueFailing } from "@/lib/db";
import { EMAIL_QUEUE } from "@/lib/jobs/config";

/**
 * { down }: whether Talk's account emails are failing right now: the worker's email queue has an email that failed in
 * the last few minutes with none sent since, or the site's own last direct send failed (when the queue can't be
 * reached). Pages that just asked for an email ask this for a minute, so nobody waits for an email that isn't coming
 * (TAL-62). It says nothing about any address or account.
 */
export async function GET() {
  await connection();
  const queued = await emailQueueFailing(EMAIL_QUEUE, 600).catch(() => false);
  return Response.json({ down: queued || emailDown() }, { headers: { "Cache-Control": "no-store" } });
}
