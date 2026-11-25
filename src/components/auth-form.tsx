import type { ReactNode } from "react";
import { Artwork } from "./gallery";

/**
 * Sign-in and sign-up: the painting fills the page, and the short form sits on a warm-white card near the bottom
 * on phones (where thumbs are), centred on desktops.
 */
export function AuthShell({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="screen relative flex flex-col justify-end pb-2 lg:items-center lg:justify-center">
      <div className="fixed inset-0 -z-10" aria-hidden>
        <Artwork className="h-full w-full" sizes="100vw" priority position="40% 45%" />
      </div>
      <div className="-mx-2 flex w-[calc(100%+1rem)] flex-col gap-5 rounded-[20px] bg-paper/95 p-6 shadow-[0_24px_48px_-24px_rgba(0,0,0,0.55)] backdrop-blur-sm sm:mx-0 sm:w-full lg:max-w-[440px] lg:p-8">
        <h1 className="serif text-[clamp(38px,10vw,46px)] italic lg:text-[52px]">{title}</h1>
        {children}
      </div>
    </section>
  );
}

export function Field({ label, name, type = "text", autoComplete, autoFocus, defaultValue, minLength }: { label: string; name: string; type?: string; autoComplete?: string; autoFocus?: boolean; defaultValue?: string; minLength?: number }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[14px] text-muted">{label}</span>
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        defaultValue={defaultValue}
        minLength={minLength}
        required
        className="rounded-[7px] bg-tint px-4 py-3 text-[17px] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--olive)]"
      />
    </label>
  );
}

export function Submit({ children }: { children: ReactNode }) {
  return <button className="mt-1 inline-flex min-h-12 items-center justify-center rounded-[7px] bg-ink px-[22px] font-medium text-white hover:bg-[#41413e]">{children}</button>;
}
