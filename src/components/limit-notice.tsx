"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { pricingHref } from "@/lib/billing/paths";
import type { LimitAction } from "@/lib/limits/messages";
import { BuyButton } from "./buy-button";

export interface LimitInfo {
  code: string;
  action: LimitAction | null;
}

/**
 * A limit stopped something: what happened, in a sentence, and the one thing to do about it. When minutes ran out the
 * button goes straight to checkout (Pro, or 75 minutes for someone already on Pro), with the plans one tap away;
 * after paying the learner comes back to this page.
 */
export function LimitNotice({ message, action }: { message: string; action?: LimitInfo["action"] }) {
  const pathname = usePathname() ?? "/";
  const href = !action ? null : action.href === "/pricing" ? pricingHref(pathname) : action.href === "/signup" ? `/signup?next=${encodeURIComponent(pathname)}` : action.href;
  return (
    <div className="max-w-sm rounded-[7px] bg-tint px-5 py-4 text-left" role="alert">
      <p className="text-[15px] leading-[1.45] text-ink">{message}</p>
      {action?.buy ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
          <BuyButton item={action.buy.item} label={action.buy.label} from={pathname} />
          <Link href={href!} className="text-[15px] underline underline-offset-[5px]">
            {action.label}
          </Link>
        </div>
      ) : (
        action && (
          <Link href={href!} className="mt-3 inline-block rounded-[7px] bg-ink px-4 py-2 text-[15px] font-medium text-white hover:bg-[#41413e]">
            {action.label}
          </Link>
        )
      )}
    </div>
  );
}
