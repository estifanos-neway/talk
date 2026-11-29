import Link from "next/link";
import { Suspense } from "react";

export const metadata = { title: "Sign in: Talk" };

const ERRORS: Record<string, string> = {
  wrong: "That password isn't right. Try again.",
  locked: "Too many wrong attempts. Wait 10 minutes, then try again.",
  setup: "Sign-in isn't set up on the server yet: add TALK_PASSWORD to .env.local and restart.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="mx-auto flex max-w-sm flex-col gap-6 py-16">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">Sign in</h1>
      <Suspense fallback={<LoginForm />}>
        <LoginWithParams searchParams={searchParams} />
      </Suspense>
      <p className="text-[15px] text-muted">
        <Link href="/privacy" className="underline underline-offset-[5px]">
          Privacy policy
        </Link>
        <span className="mx-2" aria-hidden>
          /
        </span>
        <Link href="/terms" className="underline underline-offset-[5px]">
          Terms of use
        </Link>
      </p>
    </div>
  );
}

async function LoginWithParams({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { error, next } = await searchParams;
  return <LoginForm error={typeof error === "string" ? ERRORS[error] : undefined} next={typeof next === "string" ? next : "/"} />;
}

function LoginForm({ error, next = "/" }: { error?: string; next?: string }) {
  return (
    <form method="post" action="/api/login" className="flex flex-col gap-4 rounded-3xl bg-paper p-6">
      <input type="hidden" name="next" value={next} />
      <label htmlFor="password" className="font-semibold">
        Password
      </label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        autoFocus
        className="rounded-2xl border-2 border-line bg-paper px-4 py-3 text-lg outline-none focus:border-ultra"
      />
      {error && <p className="text-[15px] font-semibold text-rose">{error}</p>}
      <button className="rounded-full bg-ultra px-6 py-3 font-semibold text-paper shadow-[0_3px_0_var(--ultra-deep)]">Sign in</button>
    </form>
  );
}
