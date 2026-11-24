import { Suspense } from "react";
import Link from "next/link";
import { inviteIsOpen, MIN_PASSWORD, signupMode } from "@/lib/accounts";
import { AuthShell, Field, Submit } from "@/components/auth-form";

export const metadata = { title: "Make an account: Talk" };

const ERRORS: Record<string, string> = {
  closed: "Talk isn't taking new accounts yet.",
  invite: "That invite isn't valid any more. Ask for a new one.",
  slow: "Too many new accounts from here. Try again in an hour.",
  email: "Enter a valid email address.",
  password: `Use at least ${MIN_PASSWORD} characters for the password.`,
  taken: "There's already an account with that email. Sign in instead.",
  failed: "Something went wrong. Try again.",
};

export default function SignupPage({ searchParams }: PageProps<"/signup">) {
  return (
    <AuthShell title="Start talking.">
      <Suspense fallback={null}>
        <SignupForm searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function SignupForm({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  const { error, code } = await searchParams;
  const invite = typeof code === "string" ? code : "";
  const mode = signupMode();
  const message = typeof error === "string" ? ERRORS[error] : undefined;
  const open = mode === "open" || (mode === "invite" && invite && inviteIsOpen(invite));
  if (!open)
    return (
      <div className="flex flex-col gap-4">
        <p className="max-w-[34ch] text-[18px] text-muted">{mode === "invite" ? "You need an invite link from someone who uses Talk." : ERRORS.closed}</p>
        <Link href="/login" className="text-[15px] underline underline-offset-[5px]">
          Sign in
        </Link>
      </div>
    );
  return (
    <form method="post" action="/api/signup" className="flex flex-col gap-4">
      {invite && <input type="hidden" name="code" value={invite} />}
      <Field label="Email" name="email" type="email" autoComplete="email" autoFocus />
      <Field label={`Password (${MIN_PASSWORD}+ characters)`} name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} />
      {message && (
        <p className="text-[15px] text-bad" role="alert">
          {message}
        </p>
      )}
      <Submit>Make my account</Submit>
      <p className="text-[15px] text-muted">
        Have one?{" "}
        <Link href="/login" className="text-ink underline underline-offset-[5px]">
          Sign in
        </Link>
      </p>
    </form>
  );
}
