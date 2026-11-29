"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { pricingHref } from "@/lib/billing/paths";
import { upgradeOffer, type MinutesView, type UpgradeOffer } from "@/lib/limits/words";
import { BuyButton } from "./buy-button";

/** Once a prompt has shown in this browser tab's session, no other prompt shows until the next session. */
export const PROMPT_SEEN_KEY = "talk:upgrade-prompt";

function seen(): boolean {
  try {
    return sessionStorage.getItem(PROMPT_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    sessionStorage.setItem(PROMPT_SEEN_KEY, "1");
  } catch {}
}

/**
 * One answer per page: a page may render the prompt twice (Today lays its actions out once for phones and once for
 * desktop, one of them hidden), and both copies must agree, or the hidden one would use up the session's prompt.
 * Forgotten when the last copy leaves the page.
 */
let shared: { path: string; users: number; offer: Promise<UpgradeOffer | null> } | null = null;

function offerFor(path: string): Promise<UpgradeOffer | null> {
  if (shared?.path === path) {
    shared.users++;
    return shared.offer;
  }
  const offer = seen()
    ? Promise.resolve(null)
    : fetch("/api/limits")
        .then((r) => (r.ok ? r.json() : null))
        .then((v: MinutesView | null) => {
          const o = v ? upgradeOffer(v) : null;
          if (o) markSeen();
          return o;
        })
        .catch(() => null);
  shared = { path, users: 1, offer };
  return offer;
}

function release(path: string) {
  if (shared?.path === path && --shared.users <= 0) shared = null;
}

/**
 * The calm upgrade prompt, for screens between lessons (Today, a lesson's ending), never inside one. It shows when
 * minutes run low or have run out, at most once per session, and can be closed. Its button goes straight to checkout:
 * Pro for free accounts, 75 minutes for Pro learners. After paying, the learner comes back to this page.
 */
export function UpgradePrompt({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  const pathname = usePathname() ?? "/";
  const [offer, setOffer] = useState<UpgradeOffer | null>(null);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    let live = true;
    offerFor(pathname).then((o) => live && setOffer(o));
    return () => {
      live = false;
      release(pathname);
    };
  }, [pathname]);

  if (!offer || closed) return null;
  return (
    <aside
      aria-label={offer.state === "out" ? "Your minutes are used" : "Your minutes are running low"}
      className={`step-in relative rounded-[14px] border border-line bg-white ${compact ? "px-4 py-3.5" : "px-5 py-4"} ${className}`}
    >
      <button
        onClick={() => setClosed(true)}
        aria-label="Close"
        className="absolute top-1.5 right-1.5 grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-tint hover:text-ink"
      >
        <svg width="12" height="12" viewBox="0 0 12 12" className="fill-none stroke-current stroke-[1.6]" aria-hidden>
          <path d="m1.5 1.5 9 9m0-9-9 9" />
        </svg>
      </button>
      <p className="pr-8 text-[17px] font-semibold tracking-[-0.01em]">{offer.title}</p>
      <p className={`mt-1 text-[14px] leading-[1.45] text-muted ${compact ? "" : "max-w-[46ch]"}`}>{offer.message}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <BuyButton item={offer.buy.item} label={offer.buy.label} from={pathname} />
        <Link href={pricingHref(pathname)} className="text-[15px] underline underline-offset-[5px]">
          See plans
        </Link>
      </div>
    </aside>
  );
}
