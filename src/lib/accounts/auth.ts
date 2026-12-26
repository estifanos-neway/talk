import "server-only";
import { randomBytes } from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, getSessionFromCtx, isAPIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { anonymous } from "better-auth/plugins/anonymous";
import { captcha } from "better-auth/plugins/captcha";
import { oneTimeToken } from "better-auth/plugins/one-time-token";
import { desktopSession } from "./desktop-session";
import { getDb } from "../db/client";
import * as schema from "../db/schema";
import { deleteGuestUser, findUserIdByEmail, logSignIn, settleSignIn, markTestUser, moveUserData, reminderOnByDefault, saveGuestClaim, saveSignupSource, takeGuestClaim } from "../db";
import { DEFAULT_MINUTE } from "../reminders/schedule";
import { meterFrom } from "../limits/meter";
import { rateLimit } from "../limits/rate";
import { RETENTION } from "../legal/retention";
import { moveUserAudio } from "../storage";
import { formerOrigins } from "../site-address";
import { BUILT_IN_USER_ID } from "../user";
import { sourceFromCookies } from "../signup-source";
import { sendEmail, type Email } from "./email";
import { gatedPassword } from "./password-gate";
import { enqueueEmail } from "../jobs/enqueue";
import { googleEnabled, MAX_PASSWORD, MIN_PASSWORD, turnstileKeys } from "./config";
import { checkSignUp } from "./signup-guard";
import { isTestEmail } from "./test-accounts";
import { standInsOn } from "../standins/guard";
import { STANDIN_GOOGLE, routeGoogleToStandIn } from "../standins/google";


/**
 * Account emails go through the worker's email queue (paced to Resend's rate, retried), so a burst of sign-ups never
 * waits on Resend inside the site (TAL-49). Without Resend (development, unit tests) they go straight to the log; if
 * the queue can't be reached, the site sends the email itself.
 */
async function sendAccountEmail(email: Email) {
  if (!process.env.RESEND_API_KEY && !standInsOn()) return sendEmail(email);
  try {
    await enqueueEmail(email);
  } catch (err) {
    console.error("[email] queue not reached, sending directly:", (err as Error).message);
    await sendEmail(email);
  }
}

/**
 * Accounts, on Better Auth with sessions in PostgreSQL (tables in src/lib/db/schema.ts, migration drizzle/0002).
 *
 * - Email and password, with an email check before the first sign-in and password reset by email.
 * - Google, when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set (the button hides otherwise).
 * - Guests: Better Auth's anonymous plugin. A visitor can be a user without an account; when they sign up or sign in,
 *   all their data moves into the account (moveUserData) and the empty guest is removed. Nothing removes a guest on
 *   a timer. "Explore Talk" (/welcome) makes one, at most a few per network a day. A guest who signs up by email has
 *   their data follow them when the link is opened, in this browser or another (claimGuestData).
 * - The built-in user: until accounts, everything belonged to "owner". When the address in TALK_OWNER_EMAIL is
 *   checked (email link or Google), that data moves into the owner's real account, once.
 * - Turnstile bot check on sign-up, sign-in and reset requests when TURNSTILE_SECRET_KEY is set.
 * - Google from the phone app: runs in Apple's sign-in sheet and comes back with a one-time token (app-auth.ts).
 * - Every sign-in attempt is written to sign_in_events for the admin dashboard.
 *
 * Built lazily so `next build` never needs the secret.
 */
function build() {
  const secret = process.env.BETTER_AUTH_SECRET || process.env.TALK_SESSION_SECRET;
  if (!secret && process.env.NODE_ENV === "production" && process.env.TALK_ALLOW_OPEN !== "1") {
    throw new Error("BETTER_AUTH_SECRET is not set. Generate one with `openssl rand -base64 32`.");
  }
  const turnstile = turnstileKeys();
  const google = googleEnabled();

  const instance = betterAuth({
    appName: "Talk",
    secret: secret || "talk-development-secret-not-for-production",
    baseURL: process.env.BETTER_AUTH_URL || undefined,
    // Former addresses still serve installed phone apps and pages that were open during a move.
    trustedOrigins: [...(process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean), ...formerOrigins()],
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: { user: schema.user, session: schema.authSession, account: schema.authAccount, verification: schema.authVerification },
    }),
    user: { additionalFields: {} },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 days, as before
      updateAge: 60 * 60 * 24,
    },
    account: {
      // Signing in with Google to an email that already has a password joins the two (Google checked the address).
      accountLinking: { enabled: true, trustedProviders: ["google"] },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: MIN_PASSWORD,
      maxPasswordLength: MAX_PASSWORD,
      revokeSessionsOnPasswordReset: true,
      password: gatedPassword,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user, url }) => {
        await sendAccountEmail({
          to: user.email,
          subject: "Choose a new Talk password",
          text: "Someone asked to reset the password for your Talk account. If it was you, choose a new one below. The link works for an hour.\n\nIf it wasn't you, ignore this email: your password stays the same.",
          link: { label: "Choose a new password", url },
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: VERIFY_EMAIL_SEC,
      sendVerificationEmail: async ({ user, url }) => {
        // Land on the check-email page, which says what happened (or that the link expired) and sends them on.
        const link = new URL(url);
        const back = link.searchParams.get("callbackURL");
        if (!back || back === "/") link.searchParams.set("callbackURL", "/check-email?verified=1");
        url = link.toString();
        await sendAccountEmail({
          to: user.email,
          subject: "Check your email for Talk",
          text: "Tap the button to confirm this is your email address, and you're in. The link works for a day.\n\nIf you didn't make a Talk account, ignore this email.",
          link: { label: "Confirm and start", url },
        });
      },
      afterEmailVerification: async (user, request) => {
        await claimBuiltInData(user);
        await claimGuestData(user, request);
      },
    },
    socialProviders: standInsOn()
      ? { google: { ...STANDIN_GOOGLE, prompt: "select_account" } }
      : google
        ? { google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET!, prompt: "select_account" } }
        : {},
    databaseHooks: {
      user: {
        create: {
          // Google accounts arrive already checked.
          after: async (user, ctx) => {
            const test = isTestEmail(user.email);
            if (test) await markTestUser(user.id);
            const from = sourceFromCookies((ctx?.request?.headers ?? ctx?.headers)?.get("cookie"));
            if (from) await saveSignupSource(user.id, from).catch((err) => console.error("[accounts] couldn't save where a sign-up came from:", (err as Error).message));
            if (user.emailVerified) await claimBuiltInData(user);
            // The daily reminder starts on for accounts, by email (owner's decision, 2026-12-19). It goes out only
            // once the address is checked (remindersOn), and one step in any reminder turns it off.
            if (!test && !(user as { isAnonymous?: boolean | null }).isAnonymous) {
              await reminderOnByDefault(user.id, DEFAULT_MINUTE, () => randomBytes(24).toString("base64url")).catch((err) =>
                console.error("[reminder] couldn't turn the default reminder on:", (err as Error).message),
              );
            }
          },
        },
      },
    },
    rateLimit: {
      // A local end-to-end stack signs up many learners from one address; its rate-limit journeys set TALK_E2E_RATE_LIMITS=1.
      enabled: process.env.NODE_ENV === "production" && (!standInsOn() || process.env.TALK_E2E_RATE_LIMITS === "1"),
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 600, max: 10 },
        "/sign-up/email": { window: 3600, max: 10 },
        "/request-password-reset": { window: 3600, max: 5 },
        "/send-verification-email": { window: 3600, max: 5 },
        "/sign-in/anonymous": { window: 3600, max: 20 },
      },
    },
    advanced: {
      ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
      // The local end-to-end stack is plain http (an Android emulator reaches it at 10.0.2.2), so its cookies can't be Secure.
      useSecureCookies: process.env.NODE_ENV === "production" && process.env.TALK_ALLOW_OPEN !== "1" && !standInsOn(),
    },
    hooks: {
      // Throwaway email domains and too many sign-ups from one network are refused (see signup-guard.ts).
      // A new guest: at most a few per network (and per phone, in the apps) a day; their minutes are capped there too.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-in/anonymous") {
          const { network, device } = meterFrom(ctx.request?.headers ?? ctx.headers ?? new Headers());
          // The phone apps also send a device ID that survives a reinstall: a few new guests per phone a day.
          if (device && !(await rateLimit("guestDevice", `dev:${device}`)).ok) {
            throw new APIError("TOO_MANY_REQUESTS", { message: GUEST_REFUSED_DEVICE, code: "TOO_MANY_GUESTS" });
          }
          if (network && !(await rateLimit("guest", `net:${network}`)).ok) {
            throw new APIError("TOO_MANY_REQUESTS", { message: GUEST_REFUSED, code: "TOO_MANY_GUESTS" });
          }
          return;
        }
        if (ctx.path !== "/sign-up/email") return;
        const email = (ctx.body as { email?: unknown } | undefined)?.email;
        if (typeof email !== "string") return;
        const { refusal, reservation } = await checkSignUp(email, ctx.request?.headers ?? ctx.headers);
        if (reservation !== null && ctx.request) reservedSignUps.set(ctx.request, reservation);
        if (refusal) throw new APIError("BAD_REQUEST", { message: refusal.message, code: refusal.code });
        // A guest making an account: remember who they were, so their data follows them even if the email link is
        // opened in another browser (claimGuestData). Lapses with the link.
        const current = await getSessionFromCtx(ctx, { disableRefresh: true }).catch(() => null);
        if ((current?.user as { isAnonymous?: boolean } | undefined)?.isAnonymous) {
          await saveGuestClaim(email, current!.user.id, new Date(Date.now() + VERIFY_EMAIL_SEC * 1000));
        }
      }),
      after: createAuthMiddleware(async (ctx) => recordAttempt(ctx)),
    },
    plugins: [
      anonymous({
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          await moveEverything(anonymousUser.user.id, newUser.user.id);
        },
      }),
      ...(turnstile
        ? [captcha({ provider: "cloudflare-turnstile", secretKey: turnstile.secret, endpoints: ["/sign-up/email", "/sign-in/email", "/request-password-reset", "/sign-in/anonymous"] })]
        : []),
      // Google sign-in from the phone app hands its session to the app's web view with a one-time token, made only by
      // the server (src/lib/accounts/app-auth.ts).
      oneTimeToken({ expiresIn: 2, disableClientRequest: true }),
      desktopSession(),
      nextCookies(), // last: lets server actions set the session cookie
    ],
  });
  // End-to-end tests only: Google's pages and token exchange go to the stand-in server (src/lib/standins/google.ts).
  routeGoogleToStandIn(instance.$context as never);
  return instance;
}

/** How long an email link works: a day. */
const VERIFY_EMAIL_SEC = 60 * 60 * 24;

export const GUEST_REFUSED = "Many people have started Talk from this network today. Make a free account to start, or try again tomorrow.";
export const GUEST_REFUSED_DEVICE = "Talk has been started without an account several times on this phone today. Make a free account to start, or try again tomorrow.";

type Auth = ReturnType<typeof build>;
const g = globalThis as unknown as { talkAuth?: Auth };

export function auth(): Auth {
  return (g.talkAuth ??= build());
}

/** For tests: build again (after changing the environment). */
export function resetAuth() {
  g.talkAuth = undefined;
}

/** Moves one user's data and audio into another (a guest into their account, or the built-in user into the owner). */
export async function moveEverything(fromUserId: string, toUserId: string) {
  await moveUserData(fromUserId, toUserId);
  await moveUserAudio(fromUserId, toUserId);
}

/**
 * The email link was opened: if a guest asked for this account, their data moves in and the empty guest goes.
 * When the link is opened in the guest's own browser, the guest is left for the anonymous plugin to remove after it
 * signs the account in: deleting it here would delete the session that browser still presents, and Better Auth then
 * clears the new account's cookie along with it, leaving the person signed out on /welcome.
 */
async function claimGuestData(user: { id: string; email: string }, request?: Request) {
  const guest = await takeGuestClaim(user.email);
  if (!guest || guest === user.id) return;
  await moveEverything(guest, user.id);
  const sameBrowser = request ? (await auth().api.getSession({ headers: request.headers }).catch(() => null))?.user.id === guest : false;
  if (!sameBrowser) await deleteGuestUser(guest);
}

async function claimBuiltInData(user: { id: string; email: string; emailVerified?: boolean }) {
  const owner = process.env.TALK_OWNER_EMAIL?.trim().toLowerCase();
  if (!owner || user.email.toLowerCase() !== owner || user.id === BUILT_IN_USER_ID) return;
  await moveEverything(BUILT_IN_USER_ID, user.id);
}

// --- Sign-in log --------------------------------------------------------------------------------------

const METHODS: Record<string, string> = {
  "/sign-in/email": "password",
  "/sign-up/email": "sign-up",
  "/verify-email": "email-link",
  "/reset-password": "reset",
};

/** Sign-ups that took a place in the log in the before hook (checkSignUp), to settle in the after hook. */
const reservedSignUps = new WeakMap<Request, number>();

type HookCtx = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

async function recordAttempt(ctx: HookCtx) {
  const path = ctx.path ?? "";
  const method = METHODS[path] ?? (path.startsWith("/callback/") ? path.slice("/callback/".length) : null);
  if (!method) return;
  const returned = ctx.context.returned;
  const newSession = ctx.context.newSession;
  let outcome = "ok";
  let userId: string | null = newSession?.user.id ?? null;
  // Redirects (email links, Google's callback) arrive as a 302 "error"; they worked when a session was made.
  const redirected = isAPIError(returned) && returned.statusCode === 302;
  if (redirected) outcome = newSession ? "ok" : "failed";
  else if (isAPIError(returned)) {
    const code = (returned as { body?: { code?: string } }).body?.code;
    outcome = code === "EMAIL_NOT_VERIFIED" ? "unverified" : returned.statusCode === 429 ? "blocked" : "failed";
  } else if (!newSession && method !== "sign-up" && method !== "reset") {
    outcome = "failed";
  }
  if (!userId && method !== "reset") {
    const email = typeof (ctx.body as { email?: unknown } | undefined)?.email === "string" ? (ctx.body as { email: string }).email : null;
    userId = email ? await findUserIdByEmail(email).catch(() => null) : null;
  }
  const reserved = ctx.request ? reservedSignUps.get(ctx.request) : undefined;
  if (reserved !== undefined) {
    reservedSignUps.delete(ctx.request!);
    // A sign-up that didn't make an account (say, the email was taken) gives its place back: only "ok" counts.
    await settleSignIn(reserved, { userId, outcome }).catch((err) => console.error("[accounts] could not log a sign-in:", (err as Error).message));
    return;
  }
  const ip = ctx.request?.headers.get("x-forwarded-for")?.split(",")[0].trim() || ctx.request?.headers.get("x-real-ip") || null;
  await logSignIn({ userId, method, outcome, ip }, RETENTION.logDays).catch((err) => console.error("[accounts] could not log a sign-in:", (err as Error).message));
}
