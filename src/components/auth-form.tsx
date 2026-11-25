import type { ReactNode } from "react";
import { Artwork } from "./gallery";

/**
 * Sign-in and sign-up: one centred column. The painting sits on top like a framed print, then the serif title and the
 * short form, so the page balances on phones and desktops alike.
 */
export function AuthShell({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="screen flex flex-col items-center justify-center pt-2 pb-6 lg:pt-0">
      <div className="flex w-full max-w-[420px] flex-col gap-6 lg:gap-7">
        <Artwork
          className="aspect-[16/9] w-full border-[8px] border-white shadow-[0_1px_0_var(--line),0_18px_40px_-22px_rgba(0,0,0,0.45)] lg:aspect-[3/2]"
          sizes="420px"
          priority
          position="50% 62%"
        />
        <h1 className="serif text-[clamp(40px,11vw,52px)] italic lg:text-[60px]">{title}</h1>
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
