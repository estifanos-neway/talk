import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BigWords, RotatingPlace, TalkSteps, WordStrip } from "@/components/big-words";
import { WelcomeChoice } from "@/components/welcome-choice";
import { turnstileKeys } from "@/lib/accounts/config";
import { maybeUserId } from "@/lib/current-user";
import { safeNext } from "@/lib/accounts/safe-next";
import { searchable } from "@/lib/public-pages";
import { postLabel } from "@/lib/post-label";

export const metadata = searchable({
  path: "/welcome",
  title: "Talk: a speaking coach for meetings, interviews and calls",
  shared: "Talk better in meetings, interviews and calls",
  description: "Talk for a minute. Hear what to fix, in your own voice, then say it better. Free to try, no account needed.",
});

const WORDS = ["Talk", "better"];
const FOOTER = [["/guides", "Speaking guides"], ["/pricing", "Prices"], ["/privacy", "Privacy"], ["/terms", "Terms"]] as const;

/**
 * The first screen (owner's pick, 8 December 2026): giant TALK BETTER running into a strip of the painting, the place
 * it helps with changing underneath, three steps, and the three ways in: Explore Talk (start straight away as a guest),
 * Sign in and Create an account, which go back to the page first opened.
 *
 * Phones: the strip hangs from the top right edge. Computers: it stands between the words and the actions.
 * --f is the words' size; BETTER is 2.569 of it wide, so the strip starts at 2.089 of it to catch the last letters.
 */
export default function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  return (
    <>
      <section className="relative flex min-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col [--f:min(33vw,200px,17dvh)] lg:min-h-[calc(100dvh-2rem)] lg:[--f:min(230px,17vw)]">
        <p className="flex h-[72px] items-center text-[34px] leading-none font-bold tracking-[-0.065em] lg:h-[88px]">talk</p>
        <BigWords lines={WORDS} className="mt-[calc(var(--f)*0.08)] lg:mt-[10dvh]" />
        <WordStrip
          words={WORDS}
          sizes="(min-width: 1024px) 160px, 34vw"
          className="top-0 right-[calc(50%-50vw)] left-[calc(var(--f)*2.089)] h-[calc(72px+var(--f)*3.15+3rem)] lg:right-auto lg:h-dvh lg:w-[calc(var(--f)*0.7)]"
          wordsClassName="top-[calc(72px+var(--f)*0.08)] left-[calc(var(--f)*-2.089)] lg:top-[calc(88px+10dvh)]"
        />
        <RotatingPlace className="mt-[calc(var(--f)*0.1)] text-[calc(var(--f)*0.27)] lg:mt-6 lg:text-[44px]" />
        <div className="flex flex-1 flex-col lg:absolute lg:top-[calc(88px+10dvh+var(--f)*0.3)] lg:left-[calc(var(--f)*2.789+80px)] lg:w-[360px]">
          <TalkSteps className="mt-[calc(var(--f)*0.2)] max-w-[calc(var(--f)*2.089-16px)] text-[clamp(15px,calc(var(--f)*0.13),19px)] lg:mt-0 lg:max-w-none lg:text-[21px]" />
          <div className="min-h-5 flex-1 lg:min-h-12 lg:flex-none" />
          <div className="pb-4 lg:pb-6">
            <Suspense fallback={<WelcomeChoice />}>
              <Choice searchParams={searchParams} />
            </Suspense>
          </div>
        </div>
      </section>
      {/* Below the first screen, for people (and search engines) who want to read first. */}
      <footer className="flex flex-wrap gap-x-6 gap-y-2 border-t border-line py-6 text-[15px] text-muted lg:mt-8">
        {FOOTER.map(([href, label]) => (
          <Link key={href} href={href} className="underline underline-offset-[5px] hover:text-ink">
            {label}
          </Link>
        ))}
      </footer>
    </>
  );
}

async function Choice({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  if (await maybeUserId()) redirect(next);
  return <WelcomeChoice turnstileSite={turnstileKeys()?.site} next={next} label={await postLabel(params)} />;
}
