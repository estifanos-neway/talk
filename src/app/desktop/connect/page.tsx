import { Suspense } from "react";
import Link from "next/link";
import { AuthShell, Submit } from "@/components/auth-form";
import { validPort, validState } from "@/lib/desktop-link";
import { maybeAccount } from "@/lib/user-context";
import { connectDesktop } from "./actions";

export const metadata = { title: "Connect your computer: Talk" };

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
  const account = maybeAccount();
  return (
    <form action={connectDesktop} className="flex flex-col gap-4">
      <input type="hidden" name="port" value={String(port)} />
      <input type="hidden" name="state" value={String(state)} />
      <p className="text-[16px] text-muted">
        The Talk app on this computer will record your calls and dictation{account?.email ? ` into ${account.email}'s Talk` : " into your Talk"}. You can disconnect it any time on the
        Connect page.
      </p>
      <Submit>Connect</Submit>
    </form>
  );
}
