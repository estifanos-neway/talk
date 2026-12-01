"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { RECORDING_CONSENT } from "@/lib/legal/consent";
import { registerConsentStep } from "@/lib/consent-client";

const MIC = <path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />;

/**
 * "Before you record": shown once, before the first recording or upload, and again only when the policy version
 * changes. Mounted once in the root layout; opened by ensureRecordingConsent(). The wording is
 * src/lib/legal/consent.ts, shown as it is. A short sheet (bottom of the screen on phones): one checkbox
 * linking to /privacy and /terms, and the buttons. The box is never ticked in advance and the agree button stays off
 * until it is; "Not now" records nothing.
 */
export function RecordingConsent() {
  const dialog = useRef<HTMLDialogElement>(null);
  const answer = useRef<((yes: boolean) => void) | null>(null);
  const [declinedBefore, setDeclinedBefore] = useState(false);
  const [ticked, setTicked] = useState(false);

  useEffect(() => {
    registerConsentStep(
      (declined) =>
        new Promise<boolean>((resolve) => {
          answer.current?.(false);
          answer.current = resolve;
          setDeclinedBefore(declined);
          setTicked(false);
          dialog.current?.showModal();
        }),
    );
    return () => registerConsentStep(null);
  }, []);

  const close = (yes: boolean) => {
    const resolve = answer.current;
    answer.current = null;
    dialog.current?.close();
    resolve?.(yes);
  };

  const c = RECORDING_CONSENT;
  const [before, after] = c.checkbox.split(c.checkboxLink);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="consent-title"
      onCancel={(e) => {
        e.preventDefault();
        close(false);
      }}
      className="m-auto w-full max-w-[460px] bg-paper p-0 text-ink backdrop:bg-ink/40 max-sm:mb-0 max-sm:max-w-none max-sm:rounded-t-[16px] sm:rounded-[14px]"
    >
      <div className="flex flex-col px-6 pt-7 pb-[max(16px,env(safe-area-inset-bottom))] sm:px-8 sm:pt-8 sm:pb-6">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-olive" aria-hidden>
          <svg width="17" height="17" viewBox="0 0 24 24" className="fill-none stroke-white stroke-[1.7]">
            {MIC}
          </svg>
        </span>
        <h2 id="consent-title" className="serif mt-3 text-[34px] leading-[1.05] italic sm:text-[40px]">
          {c.title}
        </h2>
        {declinedBefore && <p className="mt-2 text-[15px] text-ink">{c.declinedNote}</p>}

        <label className="mt-4 flex cursor-pointer items-start gap-3 py-2 text-[16px] leading-snug">
          <input
            type="checkbox"
            checked={ticked}
            onChange={(e) => setTicked(e.target.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden
            className="mt-px grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[5px] border-[1.5px] border-ink bg-white peer-checked:bg-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
          >
            {ticked && (
              <svg width="14" height="14" viewBox="0 0 24 24" className="fill-none stroke-white stroke-[3]">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            )}
          </span>
          <span>
            {before}
            <Link href="/privacy" target="_blank" className="underline underline-offset-4" onClick={(e) => e.stopPropagation()}>
              {c.checkboxLink}
            </Link>
            {after}
          </span>
        </label>

        <div className="mt-3 flex flex-col gap-1">
          <button
            type="button"
            disabled={!ticked}
            onClick={() => close(true)}
            className="inline-flex min-h-12 items-center justify-center rounded-[7px] bg-ink px-[22px] font-medium text-white hover:bg-[#41413e] disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
          >
            {c.agree}
          </button>
          <button type="button" onClick={() => close(false)} className="min-h-10 text-[15px] text-muted underline underline-offset-[5px] hover:text-ink">
            {c.decline}
          </button>
        </div>
      </div>
    </dialog>
  );
}
