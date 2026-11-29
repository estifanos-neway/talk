"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { BillingError, billingEnabled, openPortal, startCheckout, type Item } from "@/lib/billing";
import { currentUserId } from "@/lib/current-user";
import { rateLimit } from "@/lib/limits/rate";

/**
 * The buttons that start paying: "Get Pro", "Add 75 minutes" and "Manage payments". Each sends the person to Stripe.
 * Any page can use them in a <form action={...}> with a hidden `item` ("pro" or "top-up") and, optionally, `back`:
 * the path to return to if they cancel (the pricing page, say), and `next`: the page to offer once they have paid (where
 * they were before the prompt). Problems come back to /plan?notice=<code>.
 */

async function origin() {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3000"}`;
}

async function go(userId: string, make: () => Promise<string>): Promise<never> {
  if (!billingEnabled()) redirect("/plan?notice=unavailable");
  if (!(await rateLimit("billing", `u:${userId}`)).ok) redirect("/plan?notice=busy");
  let url: string;
  try {
    url = await make();
  } catch (err) {
    if (err instanceof BillingError) redirect(err.action?.href === "/signup" ? "/signup?next=/plan" : "/plan?notice=no-payments");
    console.error("[billing] could not start:", err);
    redirect("/plan?notice=failed");
  }
  redirect(url);
}

export async function checkout(form: FormData) {
  const userId = await currentUserId();
  const item: Item = form.get("item") === "top-up" ? "top-up" : "pro";
  const back = typeof form.get("back") === "string" ? (form.get("back") as string) : null;
  const next = typeof form.get("next") === "string" ? (form.get("next") as string) : null;
  const o = await origin();
  await go(userId, () => startCheckout(userId, item, { back, next, origin: o }));
}

export async function managePayments(form: FormData) {
  const userId = await currentUserId();
  const back = typeof form.get("back") === "string" ? (form.get("back") as string) : null;
  const o = await origin();
  await go(userId, () => openPortal(userId, { back, origin: o }));
}
