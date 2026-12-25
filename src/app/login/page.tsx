import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-form";
import { LegalLinks } from "@/components/accounts/legal-links";
import { SignInForm } from "@/components/accounts/forms";
import { safeNext } from "@/lib/accounts/safe-next";
import { postLabel } from "@/lib/post-label";
import { googleEnabled, turnstileKeys } from "@/lib/accounts/config";
import { currentAccount } from "@/lib/current-user";

export const metadata = { title: "Sign in: Talk" };

const NOTICES: Record<string, string> = {
  reset: "Your new password is saved. Sign in with it.",
  google: "Signing in with Google didn't finish. Try again, or use your email.",
  deleted: "Your account and everything in it are deleted.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell title={"Welcome\nback."}>
      <Suspense fallback={null}>
        <Login searchParams={searchParams} />
      </Suspense>
      <LegalLinks />
    </AuthShell>
  );
}

async function Login({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  const account = await currentAccount();
  if (account && !account.isGuest) redirect(next);
  const notice = params.reset ? NOTICES.reset : params.deleted ? NOTICES.deleted : params.error ? NOTICES.google : undefined;
  return <SignInForm next={next} label={await postLabel(params)} guest={Boolean(account?.isGuest)} google={googleEnabled()} turnstileSite={turnstileKeys()?.site} notice={notice} />;
}
