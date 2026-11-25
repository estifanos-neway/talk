import { ADMIN_COOKIE } from "@/lib/auth";

/** The "Sign out" button posts here. */
export async function POST() {
  return new Response(null, { status: 303, headers: { Location: "/login", "Set-Cookie": `${ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0` } });
}
