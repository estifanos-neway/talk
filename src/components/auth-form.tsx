import type { ReactNode } from "react";
import { Artwork } from "./gallery";

/**
 * Sign-in, sign-up and the other account screens: the painting fills the page, and the short form sits on a paper
 * card near the bottom on phones (where thumbs are), centred on desktops. The title's full stop is the screen's one
 * olive touch.
 */
export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  const stop = /[.?]$/.test(title) ? title.slice(-1) : "";
  return (
    <section className="screen relative flex flex-col justify-end pb-2 lg:items-center lg:justify-center">
      <div className="fixed inset-0 -z-10" aria-hidden>
        <Artwork className="h-full w-full" sizes="100vw" priority position="40% 45%" />
      </div>
      <div className="-mx-2 flex w-[calc(100%+1rem)] flex-col gap-5 rounded-[20px] bg-paper/95 p-6 shadow-[0_24px_48px_-24px_rgba(0,0,0,0.55)] backdrop-blur-sm sm:mx-0 sm:w-full lg:max-w-[440px] lg:p-8">
        <h1 className="serif text-[clamp(38px,10vw,46px)] italic lg:text-[52px]">
          {stop ? title.slice(0, -1) : title}
          {stop && <span className="text-olive">{stop}</span>}
        </h1>
        {children}
      </div>
    </section>
  );
}

type FieldProps = { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>;

export function Field({ label, hint, ...input }: FieldProps) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[14px] text-muted">{label}</span>
      <input required {...input} className="rounded-[7px] bg-tint px-4 py-3 text-[17px] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--ink)]" />
      {hint && <span className="text-[13px] text-muted">{hint}</span>}
    </label>
  );
}

export function Submit({ children, disabled }: { children: ReactNode; disabled?: boolean }) {
  return (
    <button disabled={disabled} className="mt-1 inline-flex min-h-12 items-center justify-center rounded-[7px] bg-ink px-[22px] font-medium text-white hover:bg-[#41413e] disabled:opacity-45">
      {children}
    </button>
  );
}

/** What went wrong, or what to do next, under a form. */
export function FormMessage({ children, tone = "bad" }: { children: ReactNode; tone?: "bad" | "note" }) {
  if (!children) return null;
  return (
    <p className={`text-[15px] ${tone === "bad" ? "text-bad" : "text-ink"}`} role={tone === "bad" ? "alert" : "status"}>
      {children}
    </p>
  );
}

/** "New here? Make an account" and the like, under a form. */
export function AltLine({ children }: { children: ReactNode }) {
  return <p className="text-[15px] text-muted">{children}</p>;
}
