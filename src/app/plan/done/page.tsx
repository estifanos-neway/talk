import { Suspense } from "react";
import Link from "next/link";
import { confirmCheckout } from "@/lib/billing";
import { sitePath } from "@/lib/billing/paths";
import { currentUserId } from "@/lib/current-user";
import { StillWaiting } from "./still-waiting";

export const metadata = { title: "Thank you: Talk" };

/**
 * Where Stripe Checkout sends the person after paying. Applies the payment at once (the webhook does the same, and
 * doing it twice is harmless), so their new minutes are there when they go back to recording. `next` is the page they
 * were on when they chose to pay (a lesson, Today, a recording): the main button takes them straight back to it.
 */
export default function DonePage({ searchParams }: PageProps<"/plan/done">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Done searchParams={searchParams} />
    </Suspense>
  );
}

async function Done({ searchParams }: { searchParams: PageProps<"/plan/done">["searchParams"] }) {
  const params = await searchParams;
  const userId = await currentUserId();
  const sessionId = typeof params.session_id === "string" ? params.session_id : "";
  const next = sitePath(params.next);
  const back = next && next !== "/" && !next.startsWith("/plan") && !next.startsWith("/pricing") ? next : null;
  const result = sessionId ? await confirmCheckout(userId, sessionId).catch((err) => (console.error("[billing] confirm:", err), null)) : null;

  const title = !result?.paid ? "Almost there." : result.kind === "pro" ? "You're on Pro." : "75 minutes added.";
  const line = !result?.paid
    ? "Stripe is still confirming your payment. Your minutes appear here as soon as it does, usually within a minute."
    : result.kind === "pro"
      ? "150 speaking minutes are ready for this month. Thank you for supporting Talk."
      : "They're on your account now and never expire. Thank you for supporting Talk.";

  return (
    <div className="screen flex flex-col gap-6 pt-2 lg:pt-4">
      <h1 className="serif text-[clamp(44px,12vw,60px)] lg:text-[84px]">
        <span className="block italic">{title}</span>
      </h1>
      <p className="max-w-md text-[17px]">{line}</p>
      {!result?.paid && <StillWaiting />}
      <div className="flex items-center gap-5">
        <Link href={back ?? "/"} className="inline-block rounded-[7px] bg-ink px-5 py-2.5 text-[15px] font-medium text-white hover:bg-[#41413e]">
          {back ? "Keep going" : "Back to today"}
        </Link>
        <Link href="/plan" className="text-[15px] underline underline-offset-[5px]">
          Your plan
        </Link>
      </div>
    </div>
  );
}
