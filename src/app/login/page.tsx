import { Suspense } from "react";
import Link from "next/link";
import { multiUser, signupMode } from "@/lib/accounts";
import { AuthShell, Field, Submit } from "@/components/auth-form";

export const metadata = { title: "Sign in: Talk" };

const ERRORS: Record<string, string> = {
  wrong: "That didn't match. Try again.",
  locked: "Too many wrong attempts. Wait 10 minutes, then try again.",
  setup: "Sign-in isn't set up on the server yet: add TALK_PASSWORD (or TALK_SESSION_SECRET) to .env.local and restart.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell title="Welcome back.">
      <Suspense fallback={null}>
        <LoginForm searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function LoginForm({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { error, next } = await searchParams;
  const accounts = multiUser();
  const message = typeof error === "string" ? ERRORS[error] : undefined;
  return (
    <form method="post" action="/api/login" className="flex flex-col gap-4">
      <input type="hidden" name="next" value={typeof next === "string" ? next : "/"} />
      {accounts && <Field label="Email" name="email" type="email" autoComplete="email" autoFocus />}
      <Field label="Password" name="password" type="password" autoComplete="current-password" autoFocus={!accounts} />
      {message && (
        <p className="text-[15px] text-bad" role="alert">
          {message}
        </p>
      )}
      <Submit>Sign in</Submit>
      {signupMode() !== "closed" && (
        <p className="text-[15px] text-muted">
          New here?{" "}
          <Link href="/signup" className="text-ink underline underline-offset-[5px]">
            Make an account
          </Link>
        </p>
      )}
    </form>
  );
}
