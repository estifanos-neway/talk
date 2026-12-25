import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-form";
import { SignUpForm } from "@/components/accounts/forms";
import { safeNext } from "@/lib/accounts/safe-next";
import { postLabel } from "@/lib/post-label";
import { googleEnabled, MIN_PASSWORD, turnstileKeys } from "@/lib/accounts/config";
import { currentAccount } from "@/lib/current-user";

export const metadata = { title: "Make an account: Talk" };

export default function SignupPage({ searchParams }: PageProps<"/signup">) {
  return (
    <AuthShell title={"Let's get\nyou started."}>
      <Suspense fallback={null}>
        <Signup searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Signup({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  const account = await currentAccount();
  if (account && !account.isGuest) redirect(next);
  const note = (
    <>
      By making an account you accept the{" "}
      <Link href="/terms" className="underline underline-offset-4">
        terms
      </Link>{" "}
      and the{" "}
      <Link href="/privacy" className="underline underline-offset-4">
        privacy policy
      </Link>
      .
    </>
  );
  return (
    <>
      {account?.isGuest && <p className="-mt-2 text-[16px] text-muted">Everything you&apos;ve done so far comes with you: your path, your recordings and your minutes.</p>}
      <SignUpForm next={next} label={await postLabel(params)} guest={Boolean(account?.isGuest)} google={googleEnabled()} turnstileSite={turnstileKeys()?.site} minPassword={MIN_PASSWORD} note={note} />
    </>
  );
}
