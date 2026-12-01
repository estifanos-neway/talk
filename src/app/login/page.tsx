import { Suspense } from "react";
import { redirect } from "next/navigation";
import { paintingViewport } from "@/components/gallery";
import { AuthShell } from "@/components/auth-form";
import { LegalLinks } from "@/components/accounts/legal-links";
import { SignInForm } from "@/components/accounts/forms";
import { safeNext } from "@/lib/accounts/safe-next";
import { googleEnabled, turnstileKeys } from "@/lib/accounts/config";
import { currentAccount } from "@/lib/current-user";

export const metadata = { title: "Sign in: Talk" };
export const viewport = paintingViewport;

const NOTICES: Record<string, string> = {
  reset: "Your new password is saved. Sign in with it.",
  google: "Signing in with Google didn't finish. Try again, or use your email.",
  deleted: "Your account and everything in it are deleted.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell title="Welcome back.">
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
  return <SignInForm next={next} google={googleEnabled()} turnstileSite={turnstileKeys()?.site} notice={notice} />;
}
