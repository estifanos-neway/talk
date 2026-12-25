import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { PaintingPageMark } from "./painting-page-mark";

/**
 * The sky colour along the painting's top edge (as cropped on a phone). Full-painting pages use it as their
 * theme colour, so the iPhone status bar above them is sky, not a paper strip.
 */
export const PAINTING_TOP = "#89a7c1";

/** For pages where the painting fills the screen: the status bar (installed app, older Safari) takes the sky colour. */
export const paintingViewport = { themeColor: PAINTING_TOP };

/**
 * The painting behind a whole page. With `drift` it moves in and out very slowly (still for reduce motion). Its top edge fades into the sky colour, so where the phone draws a flat
 * status bar above the page, bar and painting meet without a seam.
 */
export function PageArtwork({ drift = false }: { drift?: boolean }) {
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      <PaintingPageMark />
      <Artwork className={`h-full w-full ${drift ? "painting-drift" : ""}`} sizes="100vw" priority position="40% 45%" />
      <div className="absolute inset-x-0 top-0 h-[calc(env(safe-area-inset-top)+28px)]" style={{ background: `linear-gradient(${PAINTING_TOP}, transparent)` }} />
    </div>
  );
}

/** The painted sky-and-fields artwork, cropped to fit its frame. */
export function Artwork({ className = "", sizes, priority = false, position = "center" }: { className?: string; sizes: string; priority?: boolean; position?: string }) {
  return (
    <figure className={`relative m-0 overflow-hidden ${className}`}>
      <Image src="/art/sky-and-fields.png" alt="" fill sizes={sizes} priority={priority} className="object-cover" style={{ objectPosition: position }} />
    </figure>
  );
}

/** The size and shape of every button; the colours are added per kind. */
export const buttonClass = "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-[7px] px-[22px] py-[11px] font-medium";

const button = buttonClass;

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
