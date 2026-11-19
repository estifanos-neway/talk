"use client";

import { useState } from "react";

export function CopyField({ label, value, secret = false }: { label: string; value: string; secret?: boolean }) {
  const [shown, setShown] = useState(!secret);
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <p className="text-sm font-semibold text-ink-soft">{label}</p>
      <div className="mt-1 flex items-center gap-2 rounded-2xl bg-sky px-4 py-2.5">
        <code className="min-w-0 flex-1 truncate font-sans text-[15px]">{shown ? value : "•".repeat(Math.min(value.length, 24))}</code>
        {secret && (
          <button onClick={() => setShown((s) => !s)} className="text-sm font-semibold text-ultra hover:underline">
            {shown ? "Hide" : "Show"}
          </button>
        )}
        <button
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="rounded-full bg-ultra px-3 py-1 text-sm font-semibold text-paper"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
