import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

/** The painted sky-and-fields artwork, cropped to fit its frame. */
export function Artwork({ className = "", sizes, priority = false, position = "center" }: { className?: string; sizes: string; priority?: boolean; position?: string }) {
  return (
    <figure className={`relative m-0 overflow-hidden ${className}`}>
      <Image src="/art/sky-and-fields.png" alt="" fill sizes={sizes} priority={priority} className="object-cover" style={{ objectPosition: position }} />
    </figure>
  );
}

const button = "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-[7px] px-[22px] py-[11px] font-medium";

/** Charcoal primary action. One per screen. */
export function PrimaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={`${button} bg-ink text-white hover:bg-[#41413e]`}>
      {children}
    </Link>
  );
}

export function PrimaryButton({ children, className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...props} className={`${button} bg-ink text-white hover:bg-[#41413e] disabled:opacity-45 ${className}`}>
      {children}
    </button>
  );
}

/** Quiet outlined action, for a second choice next to the primary one. */
export function SecondaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={`${button} border border-[#b9b6ae] hover:bg-tint`}>
      {children}
    </Link>
  );
}

/** Underlined text action, for tertiary choices. */
export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="py-2 text-[15px] underline underline-offset-[5px] hover:text-olive">
      {children}
    </Link>
  );
}

/** Two-part editorial title: a serif line and a lighter line, e.g. "Your / recordings." */
export function PageTitle({ first, second, italic = "second" }: { first: string; second?: string; italic?: "first" | "second" }) {
  return (
    <h1 className="serif text-[52px] sm:text-[72px]">
      <span className={`block ${italic === "first" ? "italic" : ""}`}>{first}</span>
      {second && <span className={`block ${italic === "second" ? "italic" : ""}`}>{second}</span>}
    </h1>
  );
}
