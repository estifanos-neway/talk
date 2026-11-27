import { Suspense } from "react";

export const metadata = { title: "Sign in: Talk admin" };

const ERRORS: Record<string, string> = {
  wrong: "That password isn't right.",
  locked: "Too many wrong attempts. Wait 15 minutes, then try again.",
  setup: "Sign-in isn't set up yet: set TALK_ADMIN_PASSWORD for the admin service and restart it.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6 py-20">
      <div className="flex flex-col gap-1">
        <h1 className="serif text-[40px] leading-none">Admin</h1>
        <p className="text-[14px] text-muted">Talk&apos;s dashboard. This is a separate sign-in from the app.</p>
      </div>
      <Suspense fallback={<LoginForm />}>
        <WithParams searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function WithParams({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { error, next } = await searchParams;
  return <LoginForm error={typeof error === "string" ? ERRORS[error] : undefined} next={typeof next === "string" ? next : "/"} />;
}

function LoginForm({ error, next = "/" }: { error?: string; next?: string }) {
  return (
    <form method="post" action="/api/login" className="flex flex-col gap-3 border border-line p-6">
      <input type="hidden" name="next" value={next} />
      <label htmlFor="password" className="text-[14px] font-medium">
        Admin password
      </label>
      <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus className="border border-line bg-paper px-3 py-2 outline-none focus:border-ink" />
      {error && <p className="text-[14px] text-bad">{error}</p>}
      <button className="mt-1 bg-ink px-4 py-2 text-[15px] font-medium text-white">Sign in</button>
    </form>
  );
}
