import crypto from "node:crypto";
import { createUser, finishInviteClaim, inviteIsOpen, releaseInviteClaim, signupMode, redeemInvite } from "@/lib/accounts";
import { createSessionToken, isSecure, sessionCookie } from "@/lib/session";

// Slows down account farming: at most 5 sign-ups per address per hour.
const recent = new Map<string, { count: number; since: number }>();
const WINDOW_MS = 60 * 60 * 1000;

/**
 * Form post from the sign-up page: email, password, code (when sign-up is by invite). Only works when TALK_SIGNUP
 * is "open" or "invite"; closed by default, so the live site doesn't open to the public until the owner decides.
 */
export async function POST(request: Request) {
  const form = await request.formData();
  const code = String(form.get("code") ?? "").trim();
  const back = (error: string) => {
    const params = new URLSearchParams({ error });
    if (code) params.set("code", code);
    return new Response(null, { status: 303, headers: { Location: `/signup?${params}` } });
  };

  const mode = signupMode();
  if (mode === "closed") return back("closed");
  if (mode === "invite" && !(code && inviteIsOpen(code))) return back("invite");
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const r = recent.get(ip);
  if (r && Date.now() - r.since < WINDOW_MS && r.count >= 5) return back("slow");

  // Claim the invite before creating the account, so one code makes one account even with two tabs.
  const claim = `pending:${crypto.randomUUID()}`;
  if (mode === "invite" && !redeemInvite(code, claim)) return back("invite");

  let id: string;
  try {
    id = createUser(String(form.get("email") ?? ""), String(form.get("password") ?? "")).id;
  } catch (e) {
    if (mode === "invite") releaseInviteClaim(code, claim);
    const m = (e as Error).message;
    return back(m.includes("email address") ? "email" : m.includes("characters") ? "password" : m.includes("already") ? "taken" : "failed");
  }
  if (mode === "invite") finishInviteClaim(code, claim, id);
  const fresh = !r || Date.now() - r.since >= WINDOW_MS;
  recent.set(ip, { count: fresh ? 1 : r.count + 1, since: fresh ? Date.now() : r.since });
  return new Response(null, { status: 303, headers: { Location: "/", "Set-Cookie": sessionCookie(createSessionToken(id), isSecure(request)) } });
}
