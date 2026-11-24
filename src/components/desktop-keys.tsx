"use client";

import { useState, useTransition } from "react";
import { createInviteAction, createKeyAction, revokeKeyAction } from "@/app/connect/actions";
import { CopyField } from "./copy-field";

/** This account's desktop app keys: make one (shown once), see when each was last used, remove one. */
export function DesktopKeys({ keys }: { keys: { id: string; label: string; lastUsedAt: string | null }[] }) {
  const [fresh, setFresh] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3 pb-3">
      {fresh && (
        <div className="flex flex-col gap-1.5">
          <CopyField label="Your new key (shown once: paste it into the app now)" value={fresh} />
        </div>
      )}
      {keys.length > 0 && (
        <ul className="flex flex-col">
          {keys.map((k) => (
            <li key={k.id} className="flex items-center justify-between gap-3 py-1.5 text-[15px]">
              <span>
                {k.label}
                <span className="block text-[13px] text-muted">{k.lastUsedAt ? `Last used ${k.lastUsedAt.slice(0, 10)}` : "Not used yet"}</span>
              </span>
              <button disabled={pending} onClick={() => start(() => revokeKeyAction(k.id))} className="text-[14px] text-muted underline underline-offset-4 hover:text-bad">
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await createKeyAction(`Desktop app ${keys.length + 1}`);
            if (r) setFresh(r.token);
          })
        }
        className="self-start rounded-full bg-ink px-4 py-2 text-[15px] font-medium text-white disabled:opacity-45"
      >
        {keys.length ? "Make another key" : "Make a key"}
      </button>
    </div>
  );
}

/** An invite link for someone new (sign-up by invite). */
export function InviteLink({ origin }: { origin: string }) {
  const [code, setCode] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3 pb-3">
      {code ? (
        <CopyField label="Send this link (it works once)" value={`${origin}/signup?code=${code}`} />
      ) : (
        <button
          disabled={pending}
          onClick={() => start(async () => setCode(await createInviteAction()))}
          className="self-start rounded-full bg-ink px-4 py-2 text-[15px] font-medium text-white disabled:opacity-45"
        >
          Make an invite link
        </button>
      )}
    </div>
  );
}
