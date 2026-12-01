"use client";

import { useRef } from "react";
import { AccountBadge } from "@/components/account-badge";
import { Icons, RowLink } from "@/components/next-step";

/** The three ways to add a recording: talk now, upload a meeting, or record meetings with the desktop app. */
export function AddOptions({ guest, onPick }: { guest: boolean; onPick?: () => void }) {
  return (
    <div className="flex flex-col" onClick={onPick}>
      <RowLink href="/practice" icon={Icons.mic} title="Talk about something" detail="Speak for a minute about anything" />
      <RowLink href="/sessions/new" icon={Icons.upload} title="Upload a meeting" detail="A recording of a call you were in" />
      {/* Uploading works without an account; recording meetings needs one, because the desktop app signs in to it. */}
      <RowLink href="/connect" icon={Icons.computer} title="Record your meetings" detail="With the desktop app" badge={guest ? <AccountBadge /> : undefined} />
    </div>
  );
}

/**
 * "Add recording": one black button that stays at the bottom of the screen while the list scrolls, and opens the
 * three ways to add one (a bottom sheet on phones).
 */
export function AddRecording({ guest }: { guest: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  return (
    <>
      <button
        onClick={() => dialog.current?.showModal()}
        aria-haspopup="dialog"
        className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-[10px] bg-ink text-[17px] font-medium text-white hover:bg-[#41413e]"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
        Add recording
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="add-recording-title"
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-auto mb-0 w-full max-w-none rounded-t-[16px] bg-paper p-0 text-ink backdrop:bg-ink/35 sm:mb-auto sm:max-w-[480px] sm:rounded-[12px]"
      >
        {/* Padding lives inside, so a tap on the dimmed backdrop (the dialog itself) is the only thing that closes it. */}
        <div className="p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="add-recording-title" className="serif text-[30px]">
              Add a recording
            </h2>
            <button onClick={close} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-tint">
              <svg width="12" height="12" viewBox="0 0 12 12" className="stroke-ink stroke-[1.5]" aria-hidden>
                <path d="m1 1 10 10M11 1 1 11" />
              </svg>
            </button>
          </div>
          <AddOptions guest={guest} onPick={close} />
        </div>
      </dialog>
    </>
  );
}
