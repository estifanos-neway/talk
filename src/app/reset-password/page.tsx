import { Suspense } from "react";
import Link from "next/link";
import { paintingViewport } from "@/components/gallery";
import { AltLine, AuthShell } from "@/components/auth-form";
import { ResetForm } from "@/components/accounts/forms";
import { MIN_PASSWORD } from "@/lib/accounts/config";

export const metadata = { title: "Choose a new password: Talk" };
export const viewport = paintingViewport;

/** Where the reset email's link lands (Better Auth checks the token first and passes it on, or an error). */
export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <AuthShell title="Choose a new password.">
      <Suspense fallback={null}>
        <Reset searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Reset({ searchParams }: { searchParams: PageProps<"/reset-password">["searchParams"] }) {
  const { token, error } = await searchParams;
  if (typeof token !== "string" || error)
    return (
      <div className="flex flex-col gap-4">
        <p className="text-[17px]">That link has expired or was already used.</p>
        <AltLine>
          <Link href="/forgot-password" className="text-ink underline underline-offset-[5px]">
            Send a new link
          </Link>
        </AltLine>
      </div>
    );
  return <ResetForm token={token} minPassword={MIN_PASSWORD} />;
}
