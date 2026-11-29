"use client";

/** Shown when a page can't load its data, most often because the database can't be reached. */
export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex max-w-[640px] flex-col gap-4 px-4 py-16">
      <h1 className="serif text-[34px] leading-tight">The dashboard can&apos;t read Talk&apos;s data right now</h1>
      <p className="text-[15px] text-muted">
        Usually the database is restarting or unreachable. Check that the postgres container is running and that ADMIN_DATABASE_URL is set in
        /etc/talk/admin.env. The site itself is not affected.
      </p>
      <button onClick={reset} className="w-fit border border-ink bg-ink px-4 py-2 text-[14px] font-medium text-white">
        Try again
      </button>
    </main>
  );
}
