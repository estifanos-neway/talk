"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { onPageTitles, pageName, pageTitleFor, previousPage, recordVisit } from "@/lib/nav-history";
import { authClient } from "@/lib/accounts/client";
import { setSoundsOn, soundsOn, subscribeSounds } from "@/lib/rewards/sound";
import { saveTimeZone } from "@/app/goal/actions";

/** Main destinations, in the order of the index. */
const DESTINATIONS = [
  { href: "/", label: "Today", note: "Your level and what's next" },
  { href: "/path", label: "Your path", note: "Every stop, in order" },
  { href: "/sessions", label: "Recordings", note: "Meetings, uploads and talks" },
  { href: "/progress", label: "Progress", note: "Minutes spoken and how you're doing" },
];
const SECONDARY = [
  { href: "/goal", label: "Daily goal" },
  { href: "/goals", label: "Goals" },
  { href: "/connect", label: "Connect" },
  { href: "/plan", label: "Your plan" },
  { href: "/settings", label: "Settings" },
];

/** Pages with their own header (the first screen, "Getting to know you"): no site header at all. */
const OWN_HEADER_PAGES = ["/welcome", "/start"];

/** Pages people see before signing in (or while connecting the desktop app): the wordmark only, no menu. */
const SIGNED_OUT_PAGES = ["/login", "/signup", "/check-email", "/forgot-password", "/reset-password", "/desktop/connect", "/privacy", "/terms", "/guides", "/reminders/off"];

/**
 * Where the back chevron goes when there's no earlier page in this tab (the page was opened directly):
 * one level up, ending at Today.
 */
export function parentOf(pathname: string): string {
  const p = pathname.split("?")[0];
  let m;
  if ((m = p.match(/^\/sessions\/([^/]+)\/(moments\/[^/]+|details)$/))) return `/sessions/${m[1]}`;
  if (/^\/sessions\/[^/]+$/.test(p)) return "/sessions";
  if (p === "/practice") return "/sessions";
  if (p.startsWith("/path/") || p === "/goals") return "/path";
  if (p.startsWith("/accent")) return "/goals";
  return "/";
}

export function sectionFor(pathname: string | null): string {
  if (!pathname || pathname === "/") return "Today";
  if (pathname.startsWith("/sessions") || pathname.startsWith("/practice") || pathname.startsWith("/connect")) return "Recordings";
  if (pathname.startsWith("/path") || pathname.startsWith("/goals") || pathname.startsWith("/issues") || pathname.startsWith("/accent")) return "Your path";
  if (pathname.startsWith("/settings")) return "Settings";
  if (pathname.startsWith("/progress")) return "Progress";
  return "Talk";
}

export function Nav() {
  return <NavView pathname={usePathname()} />;
}

/** `talk | Section` header with the two-bar menu. Rendered without the URL while it resolves. */
export function NavView({ pathname }: { pathname: string | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(0);
  const section = sectionFor(pathname);
  const isHome = !pathname || pathname === "/";
  // A guest (someone using Talk without an account) gets a small "Sign in" beside the menu and a box in the menu.
  const session = authClient.useSession();
  const guest = Boolean((session.data?.user as { isAnonymous?: boolean | null } | undefined)?.isAnonymous);

  // Once per tab: tell Talk the browser's time zone, so the daily goal's day ends at the learner's midnight.
  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!tz || sessionStorage.getItem("talk:tz") === tz) return;
      sessionStorage.setItem("talk:tz", tz);
      // Signed out (or failed): try again on the next page.
      const retry = () => sessionStorage.removeItem("talk:tz");
      saveTimeZone(tz).then((saved) => !saved && retry(), retry);
    } catch {}
  }, [pathname]);

  // Close the index whenever the page changes, and remember the visit for back links.
  useEffect(() => {
    dialog.current?.close();
    if (pathname) recordVisit(pathname + window.location.search);
  }, [pathname]);

  if (pathname && OWN_HEADER_PAGES.includes(pathname)) return null;

  // The pricing page is open to visitors: for them, the wordmark and a way to sign in or start.
  if (pathname === "/pricing" && !session.isPending && !session.data) {
    return (
      <header className="mx-auto flex h-[72px] w-full max-w-[640px] lg:max-w-[1240px] lg:px-12 items-center justify-between px-6 lg:h-[88px] sm:px-8">
        <Wordmark />
        <Link href="/login?next=%2Fpricing" className="text-[15px] text-muted underline underline-offset-[5px] hover:text-ink">
          Sign in
        </Link>
      </header>
    );
  }

  // Signed-out pages: no menu, since everything in it needs a sign-in.
  if (pathname && SIGNED_OUT_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return (
      <header className="mx-auto flex h-[72px] w-full max-w-[640px] lg:max-w-[1240px] lg:px-12 items-center px-6 lg:h-[88px] sm:px-8">
        <Wordmark />
      </header>
    );
  }

  return (
    <>
      <header className="mx-auto flex h-[72px] w-full max-w-[640px] lg:max-w-[1240px] lg:px-12 items-center justify-between px-6 lg:h-[88px] sm:px-8">
        {isHome ? <Wordmark /> : <BackTitle pathname={pathname!} />}
        <div className="flex items-center gap-5">
          {guest && (
            <Link href={`/login?next=${encodeURIComponent(pathname ?? "/")}`} className="text-[15px] text-muted underline underline-offset-[5px] hover:text-ink">
              Sign in
            </Link>
          )}
          <MenuButton
            label="Open menu"
            onClick={() => {
              dialog.current?.showModal();
              setOpened((n) => n + 1);
            }}
            expanded={false}
          />
        </div>
      </header>

      <dialog
        ref={dialog}
        aria-labelledby="index-title"
        className="m-0 h-dvh max-h-none w-full max-w-none bg-paper p-0 pt-[env(safe-area-inset-top)] text-ink backdrop:bg-paper"
      >
        <div className="mx-auto max-w-[640px] lg:max-w-[1240px] lg:px-12 px-6 pb-8 sm:px-8">
          <div className="flex h-[72px] items-center justify-between lg:h-[88px]">
            <Wordmark />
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
            {guest && <GuestBox onGo={() => dialog.current?.close()} />}
            {!guest && <MenuMinutes opened={opened} onGo={() => dialog.current?.close()} />}
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
              {SECONDARY.map((d) => (
                <Link key={d.href} href={d.href} onClick={() => dialog.current?.close()} className="text-[15px] underline underline-offset-[5px]">
                  {d.label}
                </Link>
              ))}
              <SoundsToggle />
              <Link href="/privacy" onClick={() => dialog.current?.close()} className="text-[15px] text-muted underline underline-offset-[5px]">
                Privacy
              </Link>
              <Link href="/terms" onClick={() => dialog.current?.close()} className="text-[15px] text-muted underline underline-offset-[5px]">
                Terms
              </Link>
              {/* A guest who signs out can't get back to their work, so they have no Sign out. */}
              {!guest && (
                <form method="post" action="/api/logout">
                  <button className="text-[15px] text-muted underline underline-offset-[5px]">Sign out</button>
                </form>
              )}
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}

/**
 * In the menu: the learner's minutes left this month, so they can always see them, linking to their plan. Looked up
 * each time the menu opens. Hidden for accounts without a limit.
 */
function MenuMinutes({ opened, onGo }: { opened: number; onGo: () => void }) {
  const [line, setLine] = useState<{ text: string; share: number } | null>(null);
  useEffect(() => {
    if (!opened) return;
    let live = true;
    fetch("/api/limits")
      .then((r) => (r.ok ? r.json() : null))
      .then((v: { planMin: number | null; usedMin: number; line: string; renewLine: string | null } | null) => {
        if (!live || !v || v.planMin === null) return;
        const share = v.planMin > 0 ? Math.min(1, Math.max(0, v.planMin - v.usedMin) / v.planMin) : 0;
        setLine({ text: v.renewLine ? `${v.line}. ${v.renewLine}.` : `${v.line}.`, share });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [opened]);
  if (!line) return null;
  return (
    <Link href="/plan" onClick={onGo} className="group mt-8 block max-w-[420px]" aria-label={`${line.text} Your plan`}>
      <span className="block h-[3px] w-full overflow-hidden rounded-full bg-tint-strong" aria-hidden>
        <span className="block h-full rounded-full bg-ink" style={{ width: `${Math.round(line.share * 100)}%` }} />
      </span>
      <span className="mt-2 block text-[14px] text-muted tabular-nums group-hover:text-ink">{line.text}</span>
    </Link>
  );
}

/** In the menu, for a guest: what that means, and the two ways to an account. */
function GuestBox({ onGo }: { onGo: () => void }) {
  return (
    <div className="mt-8 rounded-[14px] bg-tint p-4 sm:max-w-[420px]">
      <p className="font-medium">You&apos;re using Talk without an account</p>
      <p className="mt-0.5 text-[14px] text-muted">Everything you do is kept. Make a free account to keep it safe and use it on any device.</p>
      <div className="mt-3.5 grid grid-cols-2 gap-2.5">
        <Link href="/signup" onClick={onGo} className="inline-flex min-h-11 items-center justify-center rounded-[7px] bg-ink px-4 text-[15px] font-medium text-white hover:bg-[#41413e]">
          Create account
        </Link>
        <Link href="/login" onClick={onGo} className="inline-flex min-h-11 items-center justify-center rounded-[7px] border border-[#b9b6ae] px-4 text-[15px] font-medium hover:bg-paper">
          Sign in
        </Link>
      </div>
    </div>
  );
}

function Wordmark() {
  return (
    <Link href="/" aria-label="Talk, today" className="text-[31px] leading-none font-bold tracking-[-0.065em] sm:text-[34px]">
      talk
    </Link>
  );
}

/**
 * Left of the header on every page but Today: a back chevron and the current page's name. The chevron returns to
 * the page the user came from in this tab, or one level up when the page was opened directly.
 */
function BackTitle({ pathname }: { pathname: string }) {
  const router = useRouter();
  const [hasPrevious, setHasPrevious] = useState(false);
  useEffect(() => {
    // Read after the visit is recorded (the effect above runs first).
    const t = setTimeout(() => setHasPrevious(Boolean(previousPage())), 0);
    return () => clearTimeout(t);
  }, [pathname]);
  // Some pages name themselves once loaded (a chapter's title); re-render when they do.
  const own = useSyncExternalStore(onPageTitles, () => pageTitleFor(pathname), () => null);
  const name = own ?? pageName(pathname);

  return (
    <div className="flex min-w-0 items-center gap-1">
      <Link
        href={parentOf(pathname)}
        onClick={(e) => {
          if (hasPrevious) {
            e.preventDefault();
            router.back(); // keeps the previous page's scroll position and state
          }
        }}
        aria-label="Back"
        className="-ml-3 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-tint"
      >
        <svg width="11" height="19" viewBox="0 0 12 20" aria-hidden className="fill-none stroke-ink stroke-[1.7]">
          <path d="m9.5 2-7.5 8 7.5 8" />
        </svg>
      </Link>
      <span className="truncate text-[19px] font-medium tracking-[-0.01em]">{name}</span>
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

/** Reward sounds on or off, for this device (an office laptop can stay quiet while the phone plays them). */
function SoundsToggle() {
  const on = useSyncExternalStore(subscribeSounds, soundsOn, () => true);
  return (
    <button onClick={() => setSoundsOn(!on)} aria-pressed={on} className="text-[15px] underline underline-offset-[5px]">
      Sounds: {on ? "on" : "off"}
    </button>
  );
}
