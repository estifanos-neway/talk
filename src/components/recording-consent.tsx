"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { RECORDING_CONSENT } from "@/lib/legal/consent";
import { registerConsentStep } from "@/lib/consent-client";

/** One drawn icon per point, in the order of RECORDING_CONSENT.points: mic, two services, clock, download. */
const ICONS = [
  <path key="m" d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />,
  <path key="s" d="M4 8h9M10 5l3 3-3 3M20 16h-9M14 13l-3 3 3 3" />,
  <path key="c" d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2" />,
  <path key="d" d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
];

/**
 * "Before you record": shown once, before the first recording or upload, and again only when the policy version
 * changes. Mounted once in the root layout; opened by ensureRecordingConsent(). The wording is
 * src/lib/legal/consent.ts, shown as it is. Nothing is ticked in advance; "Not now" records nothing.
 */
export function RecordingConsent() {
  const dialog = useRef<HTMLDialogElement>(null);
  const answer = useRef<((yes: boolean) => void) | null>(null);
  const [declinedBefore, setDeclinedBefore] = useState(false);

  useEffect(() => {
    registerConsentStep(
      (declined) =>
        new Promise<boolean>((resolve) => {
          answer.current?.(false);
          answer.current = resolve;
          setDeclinedBefore(declined);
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
  return (
    <dialog
      ref={dialog}
      aria-labelledby="consent-title"
      onCancel={(e) => {
        e.preventDefault();
        close(false);
      }}
      className="m-auto max-h-[100dvh] w-full max-w-[520px] overflow-y-auto bg-paper p-0 text-ink backdrop:bg-ink/40 max-sm:h-dvh max-sm:max-w-none sm:rounded-[14px]"
    >
      <div className="flex min-h-full flex-col px-6 pt-[max(20px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] sm:px-8 sm:pt-8 sm:pb-6">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-olive" aria-hidden>
          <svg width="17" height="17" viewBox="0 0 24 24" className="fill-none stroke-white stroke-[1.7]">
            {ICONS[0]}
          </svg>
        </span>
        <h2 id="consent-title" className="serif mt-3 text-[34px] leading-[1.05] italic sm:text-[44px]">
          {c.title}
        </h2>
        {declinedBefore && <p className="mt-2 text-[15px] text-muted">{c.declinedNote}</p>}

        <ul className="mt-3 flex flex-col sm:mt-5">
          {c.points.map((point, i) => (
            <li key={i} className="flex gap-3.5 border-b border-line py-2.5 last:border-b-0 sm:py-3.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-tint" aria-hidden>
                <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-ink stroke-[1.6]">
                  {ICONS[i]}
                </svg>
              </span>
              <span className="pt-1 text-[15px] leading-snug sm:text-[16px]">{point}</span>
            </li>
          ))}
        </ul>

        <details className="group mt-1 border-t border-line">
          <summary className="flex cursor-pointer list-none items-center justify-between py-2.5 text-[15px] font-medium">
            {c.moreLabel}
            <svg width="14" height="9" viewBox="0 0 14 9" className="fill-none stroke-ink stroke-[1.5] transition-transform group-open:rotate-180" aria-hidden>
              <path d="m1 1 6 6 6-6" />
            </svg>
          </summary>
          <ul className="flex flex-col gap-2 pb-3 text-[15px] text-muted">
            {c.more.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </details>

        <div className="mt-auto flex flex-col gap-1 pt-3">
          <button
            type="button"
            autoFocus
            onClick={() => close(true)}
            className="inline-flex min-h-12 items-center justify-center rounded-[7px] bg-ink px-[22px] font-medium text-white hover:bg-[#41413e]"
          >
            {c.agree}
          </button>
          <button type="button" onClick={() => close(false)} className="min-h-10 text-[15px] text-muted underline underline-offset-[5px] hover:text-ink">
            {c.decline}
          </button>
          <p className="text-center text-[12px] leading-snug text-muted sm:text-[13px]">
            <Footnote />
          </p>
        </div>
      </div>
    </dialog>
  );
}

/** The footnote with "privacy policy" and "terms" as links, wherever they fall in the sentence. */
function Footnote() {
  const parts = RECORDING_CONSENT.footnote.split(/(privacy policy|terms)/);
  return (
    <>
      {parts.map((part, i) =>
        part === "privacy policy" ? (
          <Link key={i} href="/privacy" target="_blank" className="underline underline-offset-4">
            privacy policy
          </Link>
        ) : part === "terms" ? (
          <Link key={i} href="/terms" target="_blank" className="underline underline-offset-4">
            terms
          </Link>
        ) : (
          part
        ),
      )}
    </>
  );
}
