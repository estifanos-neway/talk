"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Today" },
  { href: "/lessons", label: "Lessons" },
  { href: "/sessions", label: "Recordings" },
  { href: "/connect", label: "Desktop app" },
];

export function Nav() {
  return <NavView pathname={usePathname()} />;
}

/** The nav without the active-page highlight, shown while the current URL is resolved. */
export function NavView({ pathname }: { pathname: string | null }) {
  if (pathname === "/login") {
    return (
      <header className="mx-auto flex w-full max-w-5xl px-4 pt-5 sm:px-6">
        <span className="flex items-center gap-2 font-display text-2xl font-extrabold tracking-tight text-ink">
          <Logo />
          talk
        </span>
      </header>
    );
  }
  const isActive = (href: string) => (pathname === null ? false : href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 pt-5 sm:px-6">
      <Link href="/" className="flex items-center gap-2 font-display text-2xl font-extrabold tracking-tight text-ink">
        <Logo />
        talk
      </Link>
      <nav className="order-3 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto" aria-label="Main">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={isActive(l.href) ? "page" : undefined}
            className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-[15px] font-medium transition-colors ${
              isActive(l.href) ? "bg-ink text-paper" : "text-ink-soft hover:bg-sky-deep hover:text-ink"
            }`}
          >
            {l.label}
          </Link>
        ))}
      </nav>
      <form method="post" action="/api/logout" className="ml-auto">
        <button className="rounded-full px-3 py-1.5 text-[15px] font-medium text-ink-soft hover:bg-sky-deep hover:text-ink">Sign out</button>
      </form>
      <Link
        href="/practice"
        className=" rounded-full bg-ultra px-4 py-2 text-[15px] font-semibold text-paper shadow-[0_3px_0_var(--ultra-deep)] transition-transform hover:-translate-y-0.5 active:translate-y-0"
      >
        Practise now
      </Link>
    </header>
  );
}

/** Three sound bars: the voiceprint in miniature. */
function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
      <rect x="3" y="9" width="5" height="8" rx="2.5" fill="var(--marigold)" />
      <rect x="10.5" y="4" width="5" height="18" rx="2.5" fill="var(--ultra)" />
      <rect x="18" y="7" width="5" height="12" rx="2.5" fill="var(--marigold)" />
    </svg>
  );
}
