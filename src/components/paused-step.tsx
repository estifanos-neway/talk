"use client";

import { useState } from "react";
import { PrimaryButton } from "./gallery";

/**
 * Free recordings are paused (a provider's month is spent, docs/limits.md): said before someone talks, never after,
 * with the day they come back and one email if they want it.
 */
export function PausedStep({ until, email: known }: { until: string; email: string | null }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");
  const day = new Date(until).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setState("busy");
    setError("");
    const res = await fetch("/api/reopen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }).catch(() => null);
    const json = (await res?.json().catch(() => null)) as { ok?: boolean; open?: boolean; error?: string } | null;
    if (json?.open) return window.location.reload(); // open again already: straight on
    if (json?.ok) return setState("done");
    setState("idle");
    setError(json?.error || "That didn't save. Try again.");
  }

  return (
    <div className="flex flex-1 flex-col gap-8">
      <div>
        <p className="mb-2 text-[13px] font-semibold tracking-[0.12em] text-olive uppercase">Back by {day}</p>
        <h1 className="serif text-[clamp(36px,10vw,46px)] italic lg:text-[56px]">Free recordings are full this month.</h1>
        <p className="mt-4 text-[17px] text-muted">Talk gives away a set amount of free practice each month, and this month&apos;s is used up. New free minutes start by {day}.</p>
      </div>
      {state === "done" ? (
        <p className="rounded-[14px] bg-tint px-4 py-4 text-[17px]" role="status">
          Done. We&apos;ll email {known ?? email} when it&apos;s open. You can close this page.
        </p>
      ) : (
        <form onSubmit={save} className="flex flex-col gap-3">
          {!known && (
            <input
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              aria-label="Your email"
              placeholder="Your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-[54px] rounded-[14px] bg-white px-4 text-[16px] shadow-[inset_0_0_0_1.5px_var(--line)] outline-none placeholder:text-muted focus:shadow-[inset_0_0_0_1.5px_var(--ink)]"
            />
          )}
          <PrimaryButton disabled={state === "busy"} className="w-full">
            {state === "busy" ? "Saving…" : "Email me when it's open"}
          </PrimaryButton>
          {error && (
            <p className="text-[15px] text-bad" role="alert">
              {error}
            </p>
          )}
          <p className="text-[14px] text-muted">{known ? `One email, to ${known}.` : "One email, then we delete your address."}</p>
        </form>
      )}
    </div>
  );
}
