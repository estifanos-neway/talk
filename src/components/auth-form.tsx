import type { ReactNode } from "react";
import { Artwork } from "./gallery";

/** Sign-in and sign-up: a serif title and a short form on the left, the painting on the right (a slim strip on phones). */
export function AuthShell({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="screen grid grid-cols-[1fr_72px] items-stretch gap-6 pt-2 lg:grid-cols-[minmax(0,440px)_1fr] lg:gap-[72px] lg:pt-4">
      <div className="flex flex-col justify-center gap-7">
        <h1 className="serif text-[clamp(44px,12vw,60px)] italic lg:text-[84px]">{title}</h1>
        {children}
      </div>
      <Artwork className="h-full min-h-[300px]" sizes="(min-width: 1024px) 700px, 72px" priority position="35% 50%" />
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
