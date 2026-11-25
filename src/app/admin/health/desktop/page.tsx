import { Suspense } from "react";
import Link from "next/link";
import { healthSub } from "@/components/admin/health";
import { ago, int, NotConnected, Shell, when } from "@/components/admin/ui";
import { adminContext, rangeQuery, timeZone } from "@/lib/admin";
import { NEEDS } from "@/lib/admin/not-connected";

/** Admin, health: every desktop app connection, with when it last reached the server. */
export default function AdminDesktop(props: PageProps<"/admin/health/desktop">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

async function Page({ searchParams }: PageProps<"/admin/health/desktop">) {
  const { range, now, accounts, multiUser } = await adminContext(searchParams);
  const tz = timeZone();
  const q = rangeQuery(range);
  type Row = { a: (typeof accounts)[number]; label: string; created: string | null; last: string | null };
  const rows = accounts.flatMap((a): Row[] => {
    const keys: Row[] = a.desktopKeys.map((k) => ({ a, label: k.label, created: k.createdAt, last: k.lastUsedAt }));
    if (!keys.length && a.desktopLastSeen) return [{ a, label: multiUser ? "Server key" : "Desktop app", created: null, last: a.desktopLastSeen }];
    return keys;
  });
  rows.sort((x, y) => (y.last ?? "").localeCompare(x.last ?? ""));
  const day = 86_400_000;

  return (
    <Shell range={range} active="/admin/health" path="/admin/health/desktop" sub={healthSub("/admin/health/desktop")}>
      <p className="text-[13px] text-muted">
        Right now. {int(rows.length)} desktop connection{rows.length === 1 ? "" : "s"}; {int(rows.filter((r) => r.last && now.getTime() - new Date(r.last).getTime() < day).length)} checked in during the last 24
        hours.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[14px]">
          <thead className="border-b border-ink text-muted">
            <tr>
              <th className="py-1.5 pr-3 font-normal">Person</th>
              <th className="py-1.5 pr-3 font-normal">Key</th>
              <th className="py-1.5 pr-3 font-normal">Made</th>
              <th className="py-1.5 pr-3 font-normal">Last checked in</th>
              <th className="py-1.5 font-normal">App version</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const age = r.last ? now.getTime() - new Date(r.last).getTime() : Infinity;
              return (
                <tr key={i} className="border-b border-line">
                  <td className="py-2 pr-3">
                    <Link href={`/admin/people/${encodeURIComponent(r.a.id)}?${q}`} className="hover:underline">
                      {r.a.email}
                    </Link>
                  </td>
                  <td className="py-2 pr-3">{r.label}</td>
                  <td className="py-2 pr-3 text-muted">{r.created ? when(r.created, tz) : "–"}</td>
                  <td className={`py-2 pr-3 ${age < day ? "text-good" : age < 7 * day ? "text-warn" : "text-bad"}`} title={when(r.last, tz)}>
                    {ago(r.last, now)}
                  </td>
                  <td className="py-2">
                    <NotConnected needs="Needs the desktop app to send its version when it checks in." />
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center text-muted">
                  Nobody has connected the desktop app yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
        Recording failures on the desktop side (no mic, call audio missing) <NotConnected needs={NEEDS.serverErrors} />
      </p>
    </Shell>
  );
}
