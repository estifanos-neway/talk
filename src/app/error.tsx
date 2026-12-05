"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/errors/report";

const button = "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-[7px] px-[22px] py-[11px] font-medium";

/**
 * Any page that fails to load or breaks while showing (a dropped connection on the way to the next screen, a bug): one
 * calm screen inside the usual menu, with Try again and the way back to Today, instead of Next.js's bare default.
 * The error is reported to the admin dashboard (app_errors, kind "client"). TAL-50.
 */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    reportClientError(error, "page");
  }, [error]);
  return (
    <div className="screen flex flex-col justify-center gap-5 lg:max-w-[560px]">
      <h1 className="serif text-[clamp(42px,11.5vw,56px)] italic lg:text-[84px]">
        That didn&rsquo;t load<span className="text-olive">.</span>
      </h1>
      <p className="max-w-[34ch] text-[18px] text-muted">
        Probably a dropped connection. What you did so far is saved. Try again, or go back to Today.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button onClick={() => retry()} className={`${button} bg-ink text-white hover:bg-[#41413e]`}>
          Try again
        </button>
        {/* A full page load, not the app's own navigation, which may be what just failed. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load on purpose */}
        <a href="/" className={`${button} border border-[#b9b6ae] hover:bg-tint`}>
          Back to Today
        </a>
      </div>
    </div>
  );
}
