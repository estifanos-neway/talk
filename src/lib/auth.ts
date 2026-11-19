import "server-only";
import crypto from "node:crypto";

/**
 * Phase 1 access control (single user, no accounts yet):
 * - Requests from the web app itself (same-origin browser requests) are allowed.
 * - Other clients (the desktop app) must send `Authorization: Bearer <TALK_API_TOKEN>`.
 * - If TALK_API_TOKEN isn't set, everything is allowed (local development).
 * Real user accounts replace this before the app is deployed publicly.
 */
export function isAuthorized(request: Request): boolean {
  const token = process.env.TALK_API_TOKEN;
  if (!token) return true;
  if (request.headers.get("sec-fetch-site") === "same-origin") return true;
  const header = request.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export const unauthorized = () => Response.json({ error: "Missing or invalid API token." }, { status: 401 });
