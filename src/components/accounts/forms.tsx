"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/accounts/client";
import { safeNext } from "@/lib/accounts/safe-next";
import { AltLine, Field, FormMessage, Submit } from "../auth-form";
import { messageFor } from "./messages";
import { currentInAppBrowser, type InAppBrowser } from "@/lib/in-app-browser";
import { OpenInBrowser } from "../open-in-browser";
import { Turnstile } from "./turnstile";

type Common = { turnstileSite?: string | null; /** The post they came from (src/lib/post-label.ts). */ label?: string | null; /** Already using Talk here without an account. */ guest?: boolean };

/** The bot check's token, sent with the request when the server has Turnstile turned on. */
function useCaptcha(site?: string | null) {
  const [token, setToken] = useState("");
  const [resetKey, setResetKey] = useState(0);
  return {
    widget: site ? <Turnstile siteKey={site} onToken={setToken} resetKey={resetKey} /> : null,
    fetchOptions: site ? { headers: { "x-captcha-response": token } } : undefined,
    waiting: Boolean(site && !token),
    used: () => setResetKey((k) => k + 1),
  };
}


export function SignInForm({ next, label, guest, google, turnstileSite, notice }: Common & { next: string; google: boolean; notice?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState(notice ?? "");
  const [unverified, setUnverified] = useState(false);
  const captcha = useCaptcha(turnstileSite);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNote("");
    const { error } = await authClient.signIn.email({ email, password, callbackURL: verifiedLanding(next) }, captcha.fetchOptions);
    captcha.used();
    if (!error) {
      // A full load, so every server component sees the new session.
      window.location.assign(safeNext(next));
      return;
    }
    setBusy(false);
    if (error.code === "EMAIL_NOT_VERIFIED") {
      setNote(`Check your email first: we've sent a new link to ${email}. Open it on this device to finish.`);
      setUnverified(true);
      emailAsked();
    } else setError(messageFor(error));
  }

  return (
    <div className="flex flex-col gap-4">
      {google && <GoogleButton next={next} from={label} guest={guest} page="/login" />}
      {google && <Divider />}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus={!google} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {captcha.widget}
        <FormMessage>{error}</FormMessage>
        <FormMessage tone="note">{note}</FormMessage>
        {unverified && <EmailTrouble action="Sign in" />}
        <Submit disabled={busy || captcha.waiting}>{busy ? "Signing in…" : "Sign in"}</Submit>
      </form>
      <div className="flex flex-wrap justify-between gap-x-6 gap-y-1">
        <AltLine>
          New here?{" "}
          <Link href="/welcome" className="text-ink underline underline-offset-[5px]">
            Try Talk first
          </Link>{" "}
          or{" "}
          <Link href={next !== "/" ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} className="text-ink underline underline-offset-[5px]">
            make an account
          </Link>
        </AltLine>
        <AltLine>
          <Link href="/forgot-password" className="underline underline-offset-[5px]">
            Forgot your password?
          </Link>
        </AltLine>
      </div>
    </div>
  );
}

/**
 * Where the email check link lands: the check-email page signs them in and sends them on. From the phone app the link
 * opens in the phone's browser, so `app=1` makes that page offer "Open the Talk app", which signs the app in too.
 */
const verifiedLanding = (next: string) => `/check-email?verified=1${next !== "/" ? `&next=${encodeURIComponent(next)}` : ""}${inPhoneApp() ? "&app=1" : ""}`;

type CapacitorGlobal = { isNativePlatform?: () => boolean; Plugins?: { WebAuth?: WebAuth } };
const capacitor = () => (typeof window === "undefined" ? undefined : (window as { Capacitor?: CapacitorGlobal }).Capacitor);
/** True inside Talk's iPhone or Android app (mobile/), false on the website. */
const inPhoneApp = () => Boolean(capacitor()?.isNativePlatform?.());

export function SignUpForm({ next, label, guest, google, turnstileSite, minPassword, note }: Common & { next: string; google: boolean; minPassword: number; note: React.ReactNode }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const captcha = useCaptcha(turnstileSite);
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    // The name is required by Better Auth; Talk doesn't ask for one, so it starts as the part before the @.
    const { error } = await authClient.signUp.email({ email, password, name: email.split("@")[0].slice(0, 60), callbackURL: verifiedLanding(next) }, captcha.fetchOptions);
    captcha.used();
    if (!error) {
      router.push(`/check-email?email=${encodeURIComponent(email)}`);
      return;
    }
    setBusy(false);
    setError(messageFor(error));
  }

  return (
    <div className="flex flex-col gap-4">
      {google && <GoogleButton next={next} from={label} guest={guest} page="/signup" label="Sign up with Google" />}
      {google && <Divider />}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus={!google} />
        <Field
          label="Password"
          hint={`At least ${minPassword} characters`}
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={minPassword}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {captcha.widget}
        <FormMessage>{error}</FormMessage>
        <Submit disabled={busy || captcha.waiting}>{busy ? "Making your account…" : "Make my account"}</Submit>
        <p className="text-[13px] text-muted">{note}</p>
      </form>
      <AltLine>
        Have an account?{" "}
        <Link href={next !== "/" ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="text-ink underline underline-offset-[5px]">
          Sign in
        </Link>
      </AltLine>
    </div>
  );
}

export function ForgotForm({ turnstileSite }: Common) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const captcha = useCaptcha(turnstileSite);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" }, captcha.fetchOptions);
    captcha.used();
    setBusy(false);
    if (error) setError(messageFor(error));
    else {
      setSent(true);
      emailAsked();
    }
  }

  if (sent)
    return (
      <div className="flex flex-col gap-4">
        <p className="text-[17px]">If there&apos;s a Talk account for {email}, a link to choose a new password is on its way. It works for an hour.</p>
        <EmailTrouble />
        {/* No bot check on this screen: when one is turned on, sending again goes back to the form. */}
        <button
          type="button"
          disabled={busy}
          onClick={() => (turnstileSite ? setSent(false) : submit())}
          className="self-start text-[15px] underline underline-offset-[5px] disabled:no-underline disabled:opacity-70"
        >
          {busy ? "Sending…" : "Send it again"}
        </button>
        <FormMessage>{error}</FormMessage>
        <AltLine>
          <Link href="/login" className="text-ink underline underline-offset-[5px]">
            Back to sign in
          </Link>
        </AltLine>
      </div>
    );
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <p className="text-[16px] text-muted">Enter the email you signed up with. We&apos;ll send a link to choose a new password.</p>
      <Field label="Email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
      {captcha.widget}
      <FormMessage>{error}</FormMessage>
      <Submit disabled={busy || captcha.waiting}>{busy ? "Sending…" : "Send the link"}</Submit>
      <AltLine>
        <Link href="/login" className="underline underline-offset-[5px]">
          Back to sign in
        </Link>
      </AltLine>
    </form>
  );
}

export function ResetForm({ token, minPassword }: { token: string; minPassword: number }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await authClient.resetPassword({ newPassword: password, token });
    if (!error) {
      router.push("/login?reset=1");
      return;
    }
    setBusy(false);
    setError(messageFor(error));
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field
        label="New password"
        hint={`At least ${minPassword} characters`}
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={minPassword}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoFocus
      />
      <FormMessage>{error}</FormMessage>
      <Submit disabled={busy}>{busy ? "Saving…" : "Save and sign in"}</Submit>
    </form>
  );
}

/** "Send it again" on the check-email page. */
export function ResendLink({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  return (
    <button
      type="button"
      disabled={state === "busy" || state === "sent"}
      onClick={async () => {
        setState("busy");
        const { error } = await authClient.sendVerificationEmail({ email, callbackURL: verifiedLanding("/") });
        setState(error ? "error" : "sent");
        emailAsked();
        // Can be pressed again after a while: when email was down, the first press may not get through either.
        if (!error) setTimeout(() => setState("idle"), 20_000);
      }}
      className="self-start text-[15px] underline underline-offset-[5px] disabled:no-underline disabled:opacity-70"
    >
      {state === "sent" ? "Sent. Check your inbox again." : state === "error" ? "That didn't work. Try again in a minute." : state === "busy" ? "Sending…" : "Send it again"}
    </button>
  );
}

export function GoogleButton({ next, page = "/signup", from = null, guest = false, label = "Continue with Google" }: { next: string; page?: "/login" | "/signup"; from?: string | null; guest?: boolean; label?: string }) {
  const [busy, setBusy] = useState(false);
  // Google refuses to sign anyone in inside another app's browser, so say where it works instead of its error page.
  const [outside, setOutside] = useState<InAppBrowser | null>(null);
  // Someone who has already done something here would leave it behind in this browser: their email takes it along.
  if (outside && guest)
    return (
      <p className="rounded-[7px] bg-tint px-4 py-3 text-[15px] text-ink" role="alert">
        Google doesn&apos;t work inside {outside.app ?? "this app"}.{" "}
        <Link href={`/signup${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="underline underline-offset-4">
          Use your email
        </Link>{" "}
        and everything you&apos;ve done comes with you.
      </p>
    );
  if (outside) return <OpenInBrowser where={outside} reason="google" path={next !== "/" ? `${page}?next=${encodeURIComponent(next)}` : page} label={from} onStay={() => setOutside(null)} stay="Use my email here instead" />;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        const where = currentInAppBrowser();
        if (where) return setOutside(where);
        setBusy(true);
        if (await googleInApp(next)) return;
        // A new account goes to the first steps, unless it came from somewhere it must return to (e.g. the desktop app's Connect).
        const { error } = await authClient.signIn.social({ provider: "google", callbackURL: safeNext(next), newUserCallbackURL: safeNext(next), errorCallbackURL: "/login?error=google" });
        if (error) setBusy(false);
      }}
      // Google's light-theme button: white, #747775 outline, Roboto Medium in #1F1F1F, the full-colour G.
      className="inline-flex min-h-12 items-center justify-center gap-3 rounded-[4px] border border-[#747775] bg-white px-3 font-[family-name:var(--font-roboto)] text-[16px] font-medium text-[#1f1f1f] hover:bg-[#f8f9fa] disabled:opacity-60"
    >
      <GoogleMark />
      {label}
    </button>
  );
}

type WebAuth = { start(o: { url: string; scheme: string }): Promise<{ url: string }> };

/**
 * In the phone apps Google refuses to sign in inside the app's web view, so the Google step runs in Apple's sign-in
 * sheet (iPhone) or a Chrome Custom Tab (Android) and comes back with a one-time token (src/lib/accounts/app-auth.ts). Returns false outside the app.
 */
async function googleInApp(next: string): Promise<boolean> {
  const webAuth = inPhoneApp() ? capacitor()?.Plugins?.WebAuth : undefined;
  if (!webAuth) return false;
  const start = `${window.location.origin}/api/app-auth/google?next=${encodeURIComponent(safeNext(next))}`;
  try {
    const { url } = await webAuth.start({ url: start, scheme: "talkapp" });
    const back = new URL(url).searchParams;
    const token = back.get("token");
    window.location.assign(token ? `/api/app-auth/claim?${new URLSearchParams({ token, next: back.get("next") ?? "/" })}` : "/login?error=google");
  } catch {
    window.location.reload(); // closed the sheet: back to the same page, ready to try again
  }
  return true;
}

function Divider() {
  return (
    <div className="flex items-center gap-3 text-[13px] text-muted" aria-hidden>
      <span className="h-px flex-1 bg-line" />
      or with email
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

/** Google's own full-colour "G", as on Google's sign-in buttons. */
function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Tell the email notice that an email was just asked for, so it watches again (TAL-62). */
const EMAIL_ASKED = "talk:email-asked";
const emailAsked = () => window.dispatchEvent(new Event(EMAIL_ASKED));

/**
 * Under a "we sent you an email" line: for a minute after the email was asked for, checks whether Talk's email is
 * failing (/api/email-status), and if so says so plainly with what to do, instead of letting the person wait for an
 * email that isn't coming. Says nothing about whether an account exists: the check is about the email service (TAL-62).
 */
export function EmailTrouble({ action = "Send it again" }: { action?: string }) {
  const [down, setDown] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    const again = () => setRound((r) => r + 1);
    window.addEventListener(EMAIL_ASKED, again);
    return () => window.removeEventListener(EMAIL_ASKED, again);
  }, []);
  useEffect(() => {
    let stop = false;
    const until = Date.now() + 60_000;
    const check = async () => {
      if (stop) return;
      const res = await fetch("/api/email-status", { cache: "no-store" }).catch(() => null);
      const json = res?.ok ? ((await res.json().catch(() => null)) as { down?: boolean } | null) : null;
      if (stop) return;
      if (json) setDown(Boolean(json.down));
      if (Date.now() < until) timer = setTimeout(check, 3000);
    };
    let timer = setTimeout(check, round ? 1500 : 500);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [round]);
  if (!down) return null;
  return (
    <p className="rounded-[7px] bg-tint px-4 py-3 text-[15px] text-ink" role="alert">
      We couldn&apos;t send the email just now. Try {action} in a minute.
    </p>
  );
}
