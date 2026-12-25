"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { GoogleButton } from "./accounts/forms";

/**
 * What a guest (someone using Talk without an account) sees at good moments, all closable:
 * - the invite to create an account (approved card 27B: Free and Pro side by side, Pro wearing the painting),
 *   after the first fix, after the first full stop, then at most once a day after a win;
 * - the meetings tip, now and then on the path.
 * And when the guest minutes run out: "You've come a long way" (36), the one ask that can't be closed.
 */

export type InviteKind = "first-fix" | "first-stop" | "win";

const LINES: Record<InviteKind, string> = {
  "first-fix": "Create a free account. Upgrade any time.",
  "first-stop": "Your first stop is done. Create a free account to keep it, and everything after it.",
  win: "Create a free account so this path is safe, on any device.",
};

/** The invite, as a sheet over the page. Closing it ("Not now") is as easy as accepting it. */
export function InviteSheet({ kind, onClose, delayMs = 400 }: { kind: InviteKind; onClose?: () => void; /** Let the page (or its reward) show first. */ delayMs?: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (!open) return;
    const el = dialog.current;
    const t = setTimeout(() => {
      if (!el?.open) el?.showModal();
    }, delayMs);
    return () => {
      clearTimeout(t);
      // Next keeps a page you have left in the document, hidden. A modal left open there makes the next page
      // impossible to tap or type in (found by the guest-to-account journey), so it closes as the page goes.
      el?.close();
    };
  }, [open, delayMs]);
  const close = () => {
    dialog.current?.close();
    setOpen(false);
    onClose?.();
  };
  if (!open) return null;
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      aria-labelledby="invite-title"
      className="mx-auto mt-auto mb-0 w-full max-w-[560px] rounded-t-[22px] bg-paper p-0 text-ink shadow-[0_-20px_48px_-24px_rgba(0,0,0,0.45)] backdrop:bg-[#29292966] lg:mb-auto lg:rounded-[22px]"
    >
      <div className="flex flex-col gap-4 px-6 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="invite-title" className="serif text-[36px] italic">
              Keep your path.
            </h2>
            <p className="mt-1 text-[15px] text-muted">{LINES[kind]}</p>
          </div>
          <CloseButton onClick={close} label="Not now" />
        </div>
        <Plans />
        <Link
          href="/signup"
          onClick={() => dialog.current?.close()}
          className="inline-flex min-h-[52px] items-center justify-center rounded-[7px] bg-ink px-[22px] text-[17px] font-medium text-white hover:bg-[#41413e]"
        >
          Create an account
        </Link>
        <button onClick={close} className="self-center py-1 text-[15px] underline underline-offset-[5px]">
          Not now
        </button>
      </div>
    </dialog>
  );
}

/** Free and Pro side by side: Free plain and honest, Pro on the painting with "Most popular". Prices from the pricing decision. */
export function Plans() {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <div className="rounded-[14px] border-[1.5px] border-ink bg-paper p-3.5">
        <p className="text-[15px] font-medium">Free</p>
        <p className="serif mt-1 text-[34px] leading-none">$0</p>
        <p className="mt-2.5 text-[13px] leading-snug text-muted">All of Talk, meetings too. 60 min the first month, then 15 a month</p>
      </div>
      <div className="relative overflow-hidden rounded-[14px] bg-[url(/art/sky-and-fields.png)] bg-cover bg-[50%_40%] p-3.5 text-white">
        <span className="absolute inset-0 bg-gradient-to-b from-black/5 via-black/20 to-black/55" aria-hidden />
        <span className="absolute top-2 right-2 rounded-full bg-paper px-2 py-0.5 text-[10px] font-semibold tracking-[0.08em] text-ink uppercase">Most popular</span>
        <div className="relative">
          <p className="text-[15px] font-medium">Pro</p>
          <p className="serif mt-1 text-[34px] leading-none">
            $9.99<span className="font-sans text-[13px] tracking-normal">/mo</span>
          </p>
          <p className="mt-2.5 text-[13px] leading-snug text-white/90">Everything in Free. 150 min a month</p>
        </div>
      </div>
    </div>
  );
}

function CloseButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} aria-label={label} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-tint hover:bg-tint-strong">
      <svg width="14" height="14" viewBox="0 0 24 24" className="fill-none stroke-current stroke-2" aria-hidden>
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  );
}

/** "Your meetings can be lessons too": now and then, closable; uploading works without an account. */
export function MeetingsTip() {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div className="flex flex-col gap-3 rounded-[14px] bg-tint p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-paper" aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.6]" strokeLinecap="round">
            <path d="M5 6h14v9H5zM3 18h18" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">Your meetings can be lessons too</p>
          <p className="text-[14px] text-muted">Upload a recording of a call and Talk adds stops from your voice only.</p>
        </div>
        <CloseButton
          label="Close"
          onClick={() => {
            setOpen(false);
            void fetch("/api/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "close-tip" }) });
          }}
        />
      </div>
      <Link href="/sessions/new" className="inline-flex min-h-11 items-center justify-center rounded-[7px] bg-ink px-4 text-[15px] font-medium text-white hover:bg-[#41413e]">
        Upload a meeting
      </Link>
    </div>
  );
}

/** The one required ask: the guest minutes are used up (also on a return visit). Everything so far moves with them. */
export function GuestLimit({ google, next = "/", children }: { google: boolean; next?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 py-6 text-center">
      <span className="h-28 w-28 overflow-hidden rounded-full border-[3px] border-olive bg-[url(/art/sky-and-fields.png)] bg-cover bg-[50%_60%] shadow-[0_0_0_5px_var(--paper)]" aria-hidden />
      <div>
        <h1 className="serif text-[clamp(40px,11vw,52px)] italic">You&apos;ve come a long way.</h1>
        <p className="mx-auto mt-3 max-w-[30ch] text-[17px] text-muted">Create a free account to keep going. Everything so far comes with you.</p>
      </div>
      <div className="flex w-full max-w-[400px] flex-col gap-2.5">
        {google && <GoogleButton guest next={next} />}
        <Link href="/signup" className="inline-flex min-h-[52px] items-center justify-center rounded-[7px] border border-ink px-[22px] text-[17px] font-medium hover:bg-tint">
          Continue with email
        </Link>
        <Link href="/login" className="py-1 text-[15px] text-muted underline underline-offset-[5px]">
          I have an account
        </Link>
      </div>
      {children}
    </div>
  );
}
