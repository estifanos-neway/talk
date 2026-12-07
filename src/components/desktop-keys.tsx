"use client";

import { useTransition } from "react";
import { revokeKeyAction } from "@/app/connect/actions";

/** The computers connected to this account (each signed in with "Sign in with Talk"): when each was last seen, and Disconnect. */
export function DesktopKeys({ keys }: { keys: { id: string; label: string; lastUsedAt: string | null }[] }) {
  const [pending, start] = useTransition();
  return (
    <ul className="flex flex-col pb-3">
      {keys.map((k) => (
        <li key={k.id} className="flex items-center justify-between gap-3 py-1.5 text-[15px]">
          <span>
            {k.label}
            <span className="block text-[13px] text-muted">{k.lastUsedAt ? `Last used ${new Date(k.lastUsedAt).toLocaleDateString()}` : "Not used yet"}</span>
          </span>
          <button disabled={pending} onClick={() => start(() => revokeKeyAction(k.id))} className="text-[14px] text-muted underline underline-offset-4 hover:text-bad">
            Disconnect
          </button>
        </li>
      ))}
    </ul>
  );
}
