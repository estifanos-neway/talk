"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { pageName, previousPage, recordVisit } from "@/lib/nav-history";

/** Main destinations, in the order of the index. */
const DESTINATIONS = [
  { href: "/", label: "Today", note: "Your level and next step" },
  { href: "/sessions", label: "Recordings", note: "Meetings, uploads and practice" },
  { href: "/lessons", label: "Learning", note: "Your lessons" },
];
const SECONDARY = [
  { href: "/practice", label: "Practise" },
  { href: "/connect", label: "Connect" },
];

export function sectionFor(pathname: string | null): string {
  if (!pathname || pathname === "/") return "Today";
  if (pathname.startsWith("/sessions")) return "Recordings";
  if (pathname.startsWith("/lessons")) return "Learning";
  if (pathname.startsWith("/practice")) return "Practice";
  if (pathname.startsWith("/connect")) return "Connect";
  return "Talk";
}

export function Nav() {
  return <NavView pathname={usePathname()} />;
}

/** `talk | Section` header with the two-bar menu. Rendered without the URL while it resolves. */
export function NavView({ pathname }: { pathname: string | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const section = sectionFor(pathname);

  // Close the index whenever the page changes, and remember the visit for back links.
  useEffect(() => {
    dialog.current?.close();
    if (pathname) recordVisit(pathname + window.location.search);
  }, [pathname]);

  if (pathname === "/login") {
    return (
      <header className="mx-auto flex h-[72px] w-full max-w-[640px] lg:max-w-[1240px] lg:px-12 items-center px-6 lg:h-[88px] sm:px-8">
        <Wordmark />
      </header>
    );
  }

  return (
    <>
      <header className="mx-auto flex h-[72px] w-full max-w-[640px] lg:max-w-[1240px] lg:px-12 items-center justify-between px-6 lg:h-[88px] sm:px-8">
        <Brand section={section} />
        <MenuButton label="Open menu" onClick={() => dialog.current?.showModal()} expanded={false} />
      </header>

      <dialog
        ref={dialog}
        aria-labelledby="index-title"
        className="m-0 h-dvh max-h-none w-full max-w-none bg-paper p-0 text-ink backdrop:bg-paper"
      >
        <div className="mx-auto max-w-[640px] lg:max-w-[1240px] lg:px-12 px-6 pb-8 sm:px-8">
          <div className="flex h-[72px] items-center justify-between lg:h-[88px]">
            <Brand section={section} />
            <MenuButton label="Close menu" onClick={() => dialog.current?.close()} expanded />
          </div>
          <div className="relative">
            <h2 id="index-title" className="serif mt-2 mb-6 text-[52px] italic sm:text-[76px]">
              Your space.
            </h2>
            <nav aria-label="Main">
              <ul>
                {DESTINATIONS.map((d) => {
                  const current = sectionFor(d.href) === section;
                  return (
                    <li key={d.href}>
                      <Link
                        href={d.href}
                        aria-current={current ? "page" : undefined}
                        onClick={() => dialog.current?.close()}
                        className="group block py-2.5"
                      >
                        <span className={`serif block text-[40px] sm:text-[56px] ${current ? "italic text-olive" : "group-hover:italic"}`}>
                          {d.label}
                          {current && <span className="ml-2 inline-block h-2 w-2 translate-y-[-0.35em] rounded-full bg-olive align-middle" aria-hidden />}
                        </span>
                        <span className="block text-[15px] text-muted">{d.note}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
              {SECONDARY.map((d) => (
                <Link key={d.href} href={d.href} onClick={() => dialog.current?.close()} className="text-[15px] underline underline-offset-[5px]">
                  {d.label}
                </Link>
              ))}
              <form method="post" action="/api/logout">
                <button className="text-[15px] text-muted underline underline-offset-[5px]">Sign out</button>
              </form>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}

function Wordmark() {
  return (
    <Link href="/" aria-label="Talk, today" className="text-[31px] leading-none font-bold tracking-[-0.065em] sm:text-[34px]">
      talk
    </Link>
  );
}

function Brand({ section }: { section: string }) {
  return (
    <div className="flex min-w-0 items-center gap-[15px]">
      <Wordmark />
      <span className="text-[23px] leading-none font-light text-[#aaa69d]" aria-hidden>
        |
      </span>
      <span className="truncate text-[17px] text-[#56534f]">{section}</span>
    </div>
  );
}

/** Two bars: a long top stroke and a shorter, right-aligned bottom stroke. */
function MenuButton({ label, onClick, expanded }: { label: string; onClick: () => void; expanded: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={expanded}
      className="-mr-[9px] flex h-11 w-11 flex-col items-end justify-center gap-[7px] p-[9px]"
    >
      <span className="h-[1.5px] w-[26px] bg-ink" />
      <span className="h-[1.5px] w-4 bg-ink" />
    </button>
  );
}

/**
 * Footnote-sized return cue ("‹ Today") placed directly under the header. It returns to the page the user came
 * from and is named after it; `href`/`label` are only the fallback when the page was opened directly.
 */
export function BackLink({ href, label }: { href: string; label: string }) {
  const router = useRouter();
  const [previous, setPrevious] = useState<string | null>(null);
  useEffect(() => {
    // Read after the visit is recorded (Nav's effect runs first: it's earlier in the tree).
    const t = setTimeout(() => setPrevious(previousPage()), 0);
    return () => clearTimeout(t);
  }, []);
  const target = previous ?? href;
  const name = previous ? pageName(previous) : label;

  return (
    <Link
      href={target}
      onClick={(e) => {
        if (previous) {
          e.preventDefault();
          router.back(); // keeps the previous page's scroll position and state
        }
      }}
      aria-label={`Back to ${name}`}
      className="relative -mt-3 mb-3 flex min-h-6 w-fit items-center gap-1.5 pr-1 text-[14px] leading-none text-[#56534f] before:absolute before:-inset-x-3 before:-top-2.5 before:-bottom-1 before:content-[''] hover:underline hover:underline-offset-4"
    >
      <svg width="6" height="10" viewBox="0 0 12 20" aria-hidden className="shrink-0 fill-none stroke-current stroke-[1.6]">
        <path d="m9 2-7 8 7 8" />
      </svg>
      {name}
    </Link>
  );
}
