import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { paintingViewport } from "@/components/gallery";
import { AltLine, AuthShell } from "@/components/auth-form";
import { EmailTrouble, ResendLink } from "@/components/accounts/forms";
import { safeNext } from "@/lib/accounts/safe-next";
import { currentAccount } from "@/lib/current-user";

export const metadata = { title: "Check your email: Talk" };
export const viewport = paintingViewport;

/**
 * After sign-up: "check your email". Also where the email's link lands: signed in by then, so it sends them on to
 * Today, which opens on the first steps for someone new.
 */
export default function CheckEmailPage({ searchParams }: PageProps<"/check-email">) {
  return (
    <Suspense fallback={null}>
      <CheckEmail searchParams={searchParams} />
    </Suspense>
  );
}

async function CheckEmail({ searchParams }: { searchParams: PageProps<"/check-email">["searchParams"] }) {
  const params = await searchParams;
  const account = await currentAccount();
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  // Signed up in the phone app: this page is in the phone's browser, so hand the session to the app
  // (/api/app-auth/done makes a one-time token and opens talkapp://auth, src/lib/accounts/app-auth.ts).
  if (params.verified && account && !account.isGuest && !params.error && params.app === "1")
    return (
      <AuthShell title="You're in.">
        <div className="flex flex-col gap-4">
          <p className="text-[17px]">Your email is confirmed. Go back to the app to carry on.</p>
          <a
            href={`/api/app-auth/done?next=${encodeURIComponent(next)}`}
            className="inline-flex min-h-12 items-center justify-center rounded-[7px] bg-ink px-[22px] font-medium text-white hover:bg-[#41413e]"
          >
            Open the Talk app
          </a>
          <AltLine>
            Or{" "}
            <Link href={next} className="text-ink underline underline-offset-[5px]">
              keep going here
            </Link>
          </AltLine>
        </div>
      </AuthShell>
    );
  if (params.verified && account && !account.isGuest && !params.error) redirect(next);
  if (params.verified || params.error)
    return (
      <AuthShell title="Check your email.">
        <div className="flex flex-col gap-4">
          <p className="text-[17px]">That link has expired or was already used.</p>
          <p className="text-[16px] text-muted">
            Sign in with your email and password, and we&apos;ll send you a fresh one.
          </p>
          <AltLine>
            <Link href="/login" className="text-ink underline underline-offset-[5px]">
              Sign in
            </Link>
          </AltLine>
        </div>
      </AuthShell>
    );
  const email = typeof params.email === "string" ? params.email.slice(0, 200) : "";
  return (
    <AuthShell title="Check your email.">
      <div className="flex flex-col gap-4">
        <p className="text-[17px]">
          We sent a link to {email ? <b className="font-medium">{email}</b> : "your email"}. Open it on this device, and
          you&apos;re in.
        </p>
        <p className="text-[15px] text-muted">
          It can take a minute to arrive. Check your spam folder if it doesn&apos;t.
        </p>
        <EmailTrouble />
        {email && <ResendLink email={email} />}
        <AltLine>
          Wrong address?{" "}
          <Link href="/signup" className="text-ink underline underline-offset-[5px]">
            Start again
          </Link>
        </AltLine>
      </div>
    </AuthShell>
  );
}
