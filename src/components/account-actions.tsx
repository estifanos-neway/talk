"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { resetRecordingConsent } from "@/lib/consent-client";

const linkClass = "text-[15px] text-muted underline underline-offset-[5px] hover:text-ink";

/** "Withdraw" next to the recording consent: Talk stops recording until the person agrees again. */
export function WithdrawConsent() {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  if (!confirming)
    return (
      <button type="button" onClick={() => setConfirming(true)} className={linkClass}>
        Withdraw
      </button>
    );
  return (
    <span className="flex shrink-0 flex-col items-end gap-1 text-right">
      <button
        type="button"
        onClick={async () => {
          await fetch("/api/consent", { method: "DELETE" }).catch(() => null);
          resetRecordingConsent();
          setConfirming(false);
          router.refresh();
        }}
        className="text-[15px] font-medium underline underline-offset-[5px]"
      >
        Stop recording me
      </button>
      <button type="button" onClick={() => setConfirming(false)} className="text-[13px] text-muted">
        Cancel
      </button>
    </span>
  );
}

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tint" aria-hidden>
      <svg width="18" height="18" viewBox="0 0 24 24" className="fill-none stroke-ink stroke-[1.6]">
        {children}
      </svg>
    </span>
  );
}

/** Download my data, and Delete my account behind a fold-out that asks for the word. */
export function AccountActions({
  confirmWord,
  canDelete,
  guest,
  clipDays,
  backupDays,
}: {
  confirmWord: string;
  canDelete: boolean;
  guest: boolean;
  clipDays: string;
  backupDays: string;
}) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = typed.trim().toLowerCase() === confirmWord;

  async function remove() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/account/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: typed }) }).catch(() => null);
    if (res?.ok) {
      router.replace("/login?deleted=1");
      router.refresh();
      return;
    }
    const json = (await res?.json().catch(() => null)) as { error?: string } | null;
    setError(json?.error ?? "Nothing was deleted. Check your connection and try again.");
    setBusy(false);
  }

  return (
    <>
      <div className="flex items-center gap-4 border-b border-line py-4">
        <Icon>
          <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
        </Icon>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-medium">Download my data</span>
          <span className="block text-[14px] text-muted">Recordings, transcripts, scores and the voice clips from the last {clipDays}, in one file</span>
        </span>
        <a href="/api/account/export" download className="inline-flex min-h-10 shrink-0 items-center rounded-[7px] bg-ink px-4 text-[15px] font-medium text-white hover:bg-[#41413e]">
          Download
        </a>
      </div>

      {canDelete && (
        <details className="group border-b border-line">
          <summary className="flex cursor-pointer list-none items-center gap-4 py-4">
            <Icon>
              <path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />
            </Icon>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-medium">{guest ? "Delete everything" : "Delete my account"}</span>
              <span className="block text-[14px] text-muted">Removes it all, straight away</span>
            </span>
            <svg width="14" height="9" viewBox="0 0 14 9" className="shrink-0 fill-none stroke-ink stroke-[1.5] transition-transform group-open:rotate-180" aria-hidden>
              <path d="m1 1 6 6 6-6" />
            </svg>
          </summary>
          <div className="flex flex-col gap-3 pb-5 sm:pl-[52px]">
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[15px] text-muted">
              <li>{guest ? "Your progress" : "Your account"}, every recording, transcript, score and voice clip, your path and your voice fingerprint are deleted now.</li>
              <li>Connected computers are signed out and stop recording.</li>
              <li>Copies in the backups are gone within {backupDays}. This can&apos;t be undone.</li>
              <li>Want a copy first? Download your data above.</li>
            </ul>
            <label htmlFor="confirm-delete" className="mt-1 text-[14px] text-muted">
              Type <b className="font-medium text-ink">{confirmWord}</b> to confirm
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="confirm-delete"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="min-h-12 flex-1 rounded-[7px] bg-tint px-4 text-[16px] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--ink)]"
              />
              <button
                type="button"
                disabled={!ready || busy}
                onClick={remove}
                className="inline-flex min-h-12 items-center justify-center rounded-[7px] bg-ink px-[22px] font-medium text-white hover:bg-[#41413e] disabled:opacity-35"
              >
                {busy ? "Deleting…" : guest ? "Delete everything" : "Delete my account"}
              </button>
            </div>
            {error && <p className="text-[14px] text-bad">{error}</p>}
          </div>
        </details>
      )}
    </>
  );
}
