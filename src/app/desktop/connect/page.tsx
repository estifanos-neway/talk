import { Suspense } from "react";
import Link from "next/link";
import { paintingViewport } from "@/components/gallery";
import { AuthShell, Submit } from "@/components/auth-form";
import { validPort, validState } from "@/lib/accounts/desktop";
import { currentAccount, currentUserId } from "@/lib/current-user";
import { connectDesktop } from "./actions";

export const metadata = { title: "Connect your computer: Talk" };
export const viewport = paintingViewport;

/** Opened by the desktop app's "Sign in with Talk": one tap to connect this computer to the signed-in account. */
export default function DesktopConnectPage({ searchParams }: PageProps<"/desktop/connect">) {
  return (
    <AuthShell title="Connect this computer?">
      <Suspense fallback={null}>
        <Confirm searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Confirm({ searchParams }: { searchParams: PageProps<"/desktop/connect">["searchParams"] }) {
  await currentUserId(); // signed out: to the sign-in page, which comes back here
  const { port, state } = await searchParams;
  if (!validPort(port) || !validState(state))
    return (
      <p className="text-[16px] text-muted">
        Open this from the Talk app on your computer: choose <b className="font-medium text-ink">Sign in with Talk</b> there.{" "}
        <Link href="/connect" className="text-ink underline underline-offset-4">
          Other ways to connect
        </Link>
      </p>
    );
  const account = await currentAccount();
  // The desktop app signs in to a real account: a guest makes one first, and comes back here.
  if (account?.isGuest) {
    const back = `/desktop/connect?port=${encodeURIComponent(String(port))}&state=${encodeURIComponent(String(state))}`;
    return (
      <div className="flex flex-col gap-4">
        <p className="text-[16px] text-muted">Recording meetings needs an account. Make a free one and everything you&apos;ve done so far comes with you.</p>
        <Link href={`/signup?next=${encodeURIComponent(back)}`} className="inline-flex min-h-12 items-center justify-center rounded-[7px] bg-ink px-[22px] font-medium text-white hover:bg-[#41413e]">
          Make a free account
        </Link>
        <Link href={`/login?next=${encodeURIComponent(back)}`} className="self-start text-[15px] underline underline-offset-[5px]">
          I have an account
        </Link>
      </div>
    );
  }
  return (
    <form action={connectDesktop} className="flex flex-col gap-4">
      <input type="hidden" name="port" value={port} />
      <input type="hidden" name="state" value={state} />
      <p className="text-[16px] text-muted">
        The Talk app on this computer will send your calls and dictation to {account && !account.isGuest ? <b className="font-medium text-ink">{account.email}</b> : "your Talk"}. You can
        disconnect it any time on the Connect page.
      </p>
      <Submit>Connect</Submit>
    </form>
  );
}
