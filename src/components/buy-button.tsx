"use client";

import { usePathname } from "next/navigation";
import { useFormStatus } from "react-dom";
import { checkout } from "@/app/plan/actions";
import { pricingHref } from "@/lib/billing/paths";
import type { BuyItem } from "@/lib/limits/words";

const styles = {
  primary: "bg-ink text-white hover:bg-[#41413e]",
  secondary: "border border-[#b9b6ae] hover:bg-tint",
};

/**
 * Goes straight to Stripe Checkout for Pro or 75 extra minutes. If the learner cancels they come back to the pricing
 * page; once they've paid, /plan/done offers the page they were on (`from`, this page by default).
 */
export function BuyButton({
  item,
  label,
  from,
  kind = "primary",
  className = "",
}: {
  item: BuyItem;
  label: string;
  from?: string;
  kind?: keyof typeof styles;
  className?: string;
}) {
  const pathname = usePathname();
  const here = from ?? pathname ?? "/";
  return (
    <form action={checkout} className={className}>
      <input type="hidden" name="item" value={item} />
      <input type="hidden" name="back" value={pricingHref(here)} />
      <input type="hidden" name="next" value={here} />
      <Submit label={label} kind={kind} />
    </form>
  );
}

function Submit({ label, kind }: { label: string; kind: keyof typeof styles }) {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className={`inline-flex min-h-11 w-full items-center justify-center rounded-[7px] px-5 py-2.5 text-[15px] font-medium disabled:opacity-60 sm:w-auto ${styles[kind]}`}
    >
      {pending ? "Opening checkout…" : label}
    </button>
  );
}
