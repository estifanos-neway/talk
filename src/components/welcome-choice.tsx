"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/accounts/client";
import { Turnstile } from "./accounts/turnstile";

/**
 * "I'm new here" makes a guest (an account without an email, Better Auth's anonymous plugin) and goes straight into
 * Talk; everything they do is kept and moves into their account when they make one. "I have an account" signs in.
 */
export function WelcomeChoice({ turnstileSite, next = "/" }: { turnstileSite?: string; next?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const waiting = Boolean(turnstileSite) && !token;

  async function start() {
    setBusy(true);
    setError("");
    const { error } = await authClient.signIn.anonymous(turnstileSite ? { fetchOptions: { headers: { "x-captcha-response": token } } } : undefined);
    if (!error) {
      router.replace("/start");
      router.refresh();
      return;
    }
    setResetKey((k) => k + 1);
    setBusy(false);
    setError(error.message || "That didn't work. Try again.");
  }

  const button = "inline-flex min-h-[52px] w-full items-center justify-center rounded-[7px] px-[22px] text-[17px] font-medium";
  return (
    <div className="flex flex-col gap-3">
      {turnstileSite && <Turnstile siteKey={turnstileSite} onToken={setToken} resetKey={resetKey} />}
      {error && (
        <p className="rounded-[7px] bg-paper/95 px-4 py-3 text-[15px] text-ink" role="alert">
          {error}{" "}
          <Link href="/signup" className="underline underline-offset-4">
            Make a free account
          </Link>
        </p>
      )}
      <button onClick={start} disabled={busy || waiting} className={`${button} bg-ink text-white hover:bg-[#41413e] disabled:opacity-60`}>
        {busy ? "Starting…" : "I'm new here"}
      </button>
      <Link href={next !== "/" ? `/login?next=${encodeURIComponent(next)}` : "/login"} className={`${button} bg-paper text-ink hover:bg-white`}>
        I have an account
      </Link>
    </div>
  );
}
