"use client";

import { useEffect, useState } from "react";
import type { MinutesView } from "@/lib/limits/words";
import { LimitNotice } from "./limit-notice";

type View = MinutesView & { line: string; renewLine: string | null };

/**
 * The learner's speaking minutes under a record button: a thin bar and one line ("42 of 60 free minutes left this
 * month"). When none are left it says so before they record, with the one thing to do. Hidden for unlimited accounts
 * and while loading.
 */
export function MinutesLeft({ className = "", onOut }: { className?: string; onOut?: (out: boolean) => void }) {
  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/limits")
      .then((r) => (r.ok ? r.json() : null))
      .then((v: View | null) => {
        if (!live) return;
        setView(v);
        onOut?.(!!v?.out);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // Fetch once per mount; onOut is a setter from the parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!view || view.plan === "unlimited" || view.planMin === null) return null;
  if (view.out) {
    const message =
      view.plan === "guest"
        ? "You've used the free minutes you get without an account. Create a free account to get 60 more minutes this month."
        : view.plan === "pro"
          ? `You've used this month's Pro minutes.${view.renewLine ? ` ${view.renewLine}.` : ""} You can add 75 minutes now.`
          : `You've used this month's free minutes.${view.renewLine ? ` ${view.renewLine}.` : ""} Pro gives you 150 minutes a month.`;
    const action = view.plan === "guest" ? { label: "Create a free account", href: "/signup" } : { label: view.plan === "pro" ? "Add minutes" : "See plans", href: "/pricing" };
    return (
      <div className={className}>
        <LimitNotice message={message} action={action} />
      </div>
    );
  }

  const planLeft = Math.max(0, view.planMin - view.usedMin);
  const share = view.planMin > 0 ? Math.min(1, planLeft / view.planMin) : 0;
  return (
    <div className={`w-full max-w-[260px] ${className}`}>
      <div className="h-[3px] w-full overflow-hidden rounded-full bg-tint-strong" aria-hidden>
        <div className="h-full rounded-full bg-olive" style={{ width: `${Math.round(share * 100)}%` }} />
      </div>
      <p className="mt-2 text-center text-[13px] text-muted tabular-nums">
        {view.line}
        {view.renewLine && <span className="block">{view.renewLine}</span>}
      </p>
    </div>
  );
}
