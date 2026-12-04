import crypto from "node:crypto";
import { findUserIdByEmail } from "@/lib/db";
import { chargeSpeech, minutesStatus, resetLimitsCache } from "@/lib/limits";
import { standInRefusal, standInsOn } from "@/lib/standins/guard";

/**
 * End-to-end tests only (TALK_STANDINS=1 on a local test stack; a 404 everywhere else): uses up a learner's speaking
 * minutes until `leftSec` remain, through the same booking a real recording makes. For journeys that start at a limit,
 * such as "out of minutes, then Get Pro". Body: { email } or { userId }, and { leftSec }.
 */
export async function POST(request: Request) {
  if (!standInsOn() || standInRefusal()) return new Response("Not found", { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { email?: string; userId?: string; leftSec?: number };
  const userId = body.userId ?? (body.email ? await findUserIdByEmail(body.email) : null);
  if (!userId) return Response.json({ error: "No such learner." }, { status: 404 });
  const target = Math.max(0, Number(body.leftSec ?? 0));
  const before = await minutesStatus(userId);
  if (!Number.isFinite(before.leftSec)) return Response.json({ error: "This learner has no limit." }, { status: 400 });
  const use = before.leftSec - target;
  if (use > 0) await chargeSpeech(userId, { kind: "recording", ref: `standin-${crypto.randomUUID()}`, seconds: use, meter: null });
  resetLimitsCache();
  const after = await minutesStatus(userId);
  return Response.json({ userId, leftSec: after.leftSec, usedSec: after.usedSec, plan: after.plan });
}
