import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Artwork } from "@/components/gallery";
import { WelcomeChoice } from "@/components/welcome-choice";
import { turnstileKeys } from "@/lib/accounts/config";
import { maybeUserId } from "@/lib/current-user";
import { safeNext } from "@/lib/accounts/safe-next";

export const metadata = { title: "Talk" };

/**
 * The first screen (approved screen 18): the painting, the wordmark and two buttons, nothing else. "I'm new here"
 * starts Talk straight away as a guest; "I have an account" goes to sign-in, then back to the page they first opened.
 */
export default function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  return (
    <section className="relative -mx-6 flex min-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col justify-between px-6 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
      <div className="fixed inset-0 -z-10" aria-hidden>
        <Artwork className="h-full w-full" sizes="100vw" priority position="40% 45%" />
      </div>
      <p className="flex h-[72px] items-center text-[34px] leading-none font-bold tracking-[-0.065em] text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.25)] lg:h-[88px] lg:text-[40px]">
        talk
      </p>
      <div className="pb-6 lg:mx-auto lg:w-full lg:max-w-[400px] lg:pb-16">
        <Suspense fallback={<WelcomeChoice />}>
          <Choice searchParams={searchParams} />
        </Suspense>
      </div>
    </section>
  );
}

async function Choice({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  if (await maybeUserId()) redirect(next);
  return <WelcomeChoice turnstileSite={turnstileKeys()?.site} next={next} />;
}
