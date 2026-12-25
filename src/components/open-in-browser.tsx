"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { browserName, escapeLink, outsideUrl, type InAppBrowser } from "@/lib/in-app-browser";
import { buttonClass } from "./gallery";

/**
 * Shown inside another app's browser (src/lib/in-app-browser.ts) when Talk needs something that browser may refuse:
 * the microphone, or Google sign-in. One button out where the app allows it, the app's own menu, and a link to copy.
 */
export function OpenInBrowser({ where, reason, path = "/", label, onStay, stay = "Carry on here" }: {
  where: InAppBrowser;
  reason: "mic" | "mic-blocked" | "google";
  /** The page to open there. */
  path?: string;
  /** The post's label (?utm_source=...), so the visit still counts for that post. */
  label: string | null;
  onStay?: () => void;
  stay?: string;
}) {
  const [copied, setCopied] = useState<"no" | "yes" | "by-hand">("no");
  const url = outsideUrl(window.location.origin, path, label);
  const link = escapeLink(where, url);
  const browser = browserName(where);
  const app = where.app ?? "this app";
  const why = {
    mic: `Talk needs to hear you, and the browser inside ${app} may not let it use your microphone.`,
    "mic-blocked": `The browser inside ${app} doesn't let Talk use your microphone.`,
    google: `Google doesn't sign people in from the browser inside ${app}.`,
  }[reason];

  // It covers the page, so the page behind it stays put.
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("yes");
    } catch {
      setCopied("by-hand"); // the app refuses that too: show the link to press and hold
    }
  }

  return createPortal(
    <section role="dialog" aria-modal="true" aria-labelledby="open-outside" className="fixed inset-0 z-50 overflow-y-auto bg-paper px-6 pt-[env(safe-area-inset-top)] pb-[calc(env(safe-area-inset-bottom)+1rem)]">
      <div className="mx-auto flex min-h-full max-w-[480px] flex-col gap-6">
      <p className="flex h-[72px] shrink-0 items-center text-[34px] leading-none font-bold tracking-[-0.065em]">talk</p>
      <div>
        <h2 id="open-outside" className="serif text-[clamp(36px,10vw,46px)] leading-[1.05] italic">
          Open Talk in {browser}
          <span className="text-olive">.</span>
        </h2>
        <p className="mt-4 text-[17px] text-muted">{why}</p>
      </div>
      {link && (
        <a href={link} className={`${buttonClass} w-full bg-ink text-white hover:bg-[#41413e]`}>
          Open in {browser}
        </a>
      )}
      <div className="flex flex-col gap-3">
        {link && <p className="text-[15px] text-muted">If nothing happens:</p>}
        <ol className="dot-steps text-[17px] leading-[1.25]">
          <li>Tap the menu (three dots) at the edge of this screen</li>
          <li>Choose to open it in {where.os === "other" ? browser : `${browser} or your browser`}</li>
        </ol>
      </div>
      <div className="mt-auto flex flex-col gap-3">
        <button type="button" onClick={copy} className={`${buttonClass} w-full ${link ? "bg-white text-ink shadow-[inset_0_0_0_1.5px_var(--line)] hover:bg-tint" : "bg-ink text-white hover:bg-[#41413e]"}`}>
          {copied === "yes" ? "Link copied" : "Copy the link instead"}
        </button>
        <p role="status" className="min-h-5 text-center text-[15px] break-all text-muted select-text">
          {copied === "yes" ? `Now paste it in ${browser}.` : copied === "by-hand" ? `Press and hold to copy: ${url}` : ""}
        </p>
        {onStay && (
          <button type="button" onClick={onStay} className="self-center py-1 text-[16px] underline underline-offset-[5px]">
            {stay}
          </button>
        )}
      </div>
      </div>
    </section>,
    document.body,
  );
}
