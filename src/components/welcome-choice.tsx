"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/accounts/client";
import { currentInAppBrowser, type InAppBrowser } from "@/lib/in-app-browser";
import { OpenInBrowser } from "./open-in-browser";
import { Turnstile } from "./accounts/turnstile";

/**
 * "Explore Talk" makes a guest (an account without an email, Better Auth's anonymous plugin) and goes straight into
 * Talk; everything they do is kept and moves into their account when they make one. "Sign in" and "Create an account"
 * are always in sight too, for people who already know Talk (heard of it from a friend, or have an account).
 */
export function WelcomeChoice({ turnstileSite, next = "/", label = null }: { turnstileSite?: string; next?: string; label?: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const [asking, setAsking] = useState(false);
  // Tapped before Cloudflare's check finished: say so, and carry on by itself once it has.
  const [tapped, setTapped] = useState(false);
  // Opened inside another app (a link in a post): offer the real browser before anything is made here.
  const [outside, setOutside] = useState<InAppBrowser | null>(null);
  const waiting = Boolean(turnstileSite) && !token;

  useEffect(() => {
    if (tapped && token && !busy) start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tapped, token]);

  async function start() {
    if (waiting) {
      setTapped(true);
      if (error) setResetKey((k) => k + 1); // the check failed earlier: run it again
      return;
    }
    setTapped(false);
    setBusy(true);
    setError("");
    const { error: failed } = await authClient.signIn.anonymous(turnstileSite ? { fetchOptions: { headers: { "x-captcha-response": token } } } : undefined);
    if (!failed) {
      router.replace("/start");
      router.refresh();
      return;
    }
    setResetKey((k) => k + 1);
    setBusy(false);
    // No message means the request never got a proper answer (a network or proxy problem): show the code, so a
    // screenshot says what happened.
    setError(failed.message || `That didn't work${failed.status ? ` (error ${failed.status})` : ""}. Try again.`);
  }

  function explore() {
    const where = currentInAppBrowser();
    if (where) setOutside(where);
    else void start();
  }

  const button = "inline-flex min-h-[52px] w-full items-center justify-center rounded-[7px] px-[22px] text-[17px] font-medium";
  return (
    <div className="flex flex-col gap-3">
      {outside && (
        <OpenInBrowser
          where={outside}
          reason="mic"
          path={next}
          label={label}
          onStay={() => {
            setOutside(null);
            void start();
          }}
        />
      )}
      {asking && (
        <p className="rounded-[7px] bg-tint px-4 py-3 text-[15px] text-ink">
          One tap to show you&apos;re a person. It keeps bots from using up the free practice minutes.
        </p>
      )}
      {turnstileSite && (
        <Turnstile
          siteKey={turnstileSite}
          onToken={(t) => {
            setToken(t);
            if (t) setError("");
          }}
          resetKey={resetKey}
          onAsk={setAsking}
          onError={(code) => {
            setTapped(false);
            setError(`Cloudflare's check couldn't run${code ? ` (error ${code})` : ""}. Check your connection and try again.`);
          }}
        />
      )}
      {error && (
        <p className="rounded-[7px] bg-tint px-4 py-3 text-[15px] text-ink" role="alert">
          {error}{" "}
          <Link href="/signup" className="underline underline-offset-4">
            Make a free account
          </Link>
        </p>
      )}
      <p className="text-center text-[14px] text-muted">Free to try, no account needed</p>
      <button onClick={explore} disabled={busy || (tapped && waiting)} aria-live="polite" className={`${button} bg-ink text-white hover:bg-[#41413e] disabled:opacity-80`}>
        {busy ? "Starting…" : tapped && waiting ? (asking ? "Tick the box above to start" : "Getting ready…") : "Explore Talk"}
      </button>
      <Link href={withNext("/login", next)} className={`${button} bg-white text-ink shadow-[inset_0_0_0_1.5px_var(--line)] hover:bg-tint`}>
        Sign in
      </Link>
      {/* The page's olive touch: links are olive on the pages before Today. */}
      <Link href={withNext("/signup", next)} className="mx-auto py-1.5 text-[17px] font-medium text-olive underline underline-offset-[5px]">
        Create an account
      </Link>
    </div>
  );
}

function withNext(path: string, next: string) {
  return next !== "/" ? `${path}?next=${encodeURIComponent(next)}` : path;
}
