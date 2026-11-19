"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ForgetVoiceButton() {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "confirm" | "saving">("idle");
  if (state === "confirm")
    return (
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-[15px]">Forget your voice?</span>
        <button
          onClick={async () => {
            setState("saving");
            await fetch("/api/voice", { method: "DELETE" });
            setState("idle");
            router.refresh();
          }}
          className="rounded-full bg-rose px-4 py-1.5 text-sm font-semibold text-paper"
        >
          Forget my voice
        </button>
        <button onClick={() => setState("idle")} className="text-sm font-semibold text-ultra">
          Keep it
        </button>
      </span>
    );
  return (
    <button onClick={() => setState("confirm")} disabled={state === "saving"} className="text-sm font-semibold text-ultra hover:underline">
      Forget my voice
    </button>
  );
}
