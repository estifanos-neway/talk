import "server-only";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import * as z from "zod";
import { desktopSessionMark } from "../db";

/**
 * Signs the desktop app's own window in, so lessons open there without a second sign-in. The app already holds its
 * key ("Sign in with Talk", desktop.ts); /api/desktop/session checks that key and calls this to start an ordinary
 * session for the same account, whose cookie lands in the app's window only.
 *
 * The session's user agent ends with the key's id: disconnecting the computer (deleteDesktopKey) ends it too.
 * Never reachable from outside: SERVER_ONLY keeps it out of Better Auth's own routes.
 */
export const desktopSession = () => ({
  id: "talk-desktop-session" as const,
  endpoints: {
    startDesktopSession: createAuthEndpoint(
      "/talk/desktop-session",
      { method: "POST", body: z.object({ userId: z.string(), keyId: z.string() }), metadata: { SERVER_ONLY: true } },
      async (ctx) => {
        const user = await ctx.context.internalAdapter.findUserById(ctx.body.userId);
        if (!user) throw ctx.error("NOT_FOUND", { message: "No such account" });
        const agent = (ctx.headers?.get("user-agent") ?? "").slice(0, 400);
        const session = await ctx.context.internalAdapter.createSession(user.id, false, { userAgent: agent + desktopSessionMark(ctx.body.keyId) });
        await setSessionCookie(ctx, { session, user });
        return ctx.json({ ok: true });
      },
    ),
  },
});
