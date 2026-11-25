import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ago, int, Shell, STATUS, StatusPill, usd, when } from "@/components/admin/ui";
import { isAdmin, loadDashboard, parseRange, personRow, rangeQuery, sortPeople, timeZone, type SortKey } from "@/lib/admin";

/** Admin, everyone: one row per account, searchable and sortable, each opening a detail page. */
export default function AdminPeople(props: PageProps<"/admin/people">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

const COLUMNS: { key: SortKey; label: string; right?: boolean }[] = [
  { key: "email", label: "Person" },
  { key: "joined", label: "Joined" },
  { key: "last", label: "Last activity" },
  { key: "minutes", label: "Minutes", right: true },
  { key: "practice", label: "Practice tries", right: true },
  { key: "cost", label: "Cost", right: true },
];

async function Page({ searchParams }: PageProps<"/admin/people">) {
  await connection(); // per request: the page reads the clock and live data
  if (!isAdmin()) notFound();
  const now = new Date();
  const tz = timeZone();
  const params = await searchParams;
  const range = parseRange(params, now, tz);
  const one = (k: string) => (Array.isArray(params[k]) ? params[k][0] : params[k]) ?? "";
  const sort = (one("sort") || "last") as SortKey;
  const q = one("q");
  const status = one("status");
  const { accounts, multiUser } = await loadDashboard();
  const all = accounts.map((a) => personRow(a, range, now));
  const rows = sortPeople(all, sort, q).filter((r) => !status || r.status === status);
  const base = `/admin/people?${rangeQuery(range)}`;
  const link = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}), sort, ...extra });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `${base}&${p.toString()}`;
  };

  return (
    <Shell range={range} active="/admin/people" path="/admin/people">
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <form action="/admin/people" className="flex flex-1 flex-wrap items-center gap-2">
            {Object.entries({ range: range.key, from: range.fromDay, to: range.toDay, day: range.fromDay, sort, status }).map(([k, v]) =>
              v ? <input key={k} type="hidden" name={k} value={v} /> : null,
            )}
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Search by email"
              aria-label="Search by email"
              className="min-w-[220px] flex-1 rounded-full bg-tint px-4 py-2 text-[15px] sm:max-w-[340px]"
            />
            <button className="rounded-full bg-ink px-4 py-2 text-[14px] font-medium text-white">Search</button>
          </form>
          <p className="text-[13px] text-muted">
            {int(rows.length)} of {int(all.length)} {multiUser ? "accounts" : "account (accounts aren't switched on yet)"}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[13px]">
          <Link href={link({ status: "" })} className={`rounded-full px-3 py-1 ${!status ? "bg-ink text-white" : "bg-tint"}`}>
            Everyone
          </Link>
          {Object.entries(STATUS).map(([k, s]) => (
            <Link key={k} href={link({ status: k })} className={`rounded-full px-3 py-1 ${status === k ? "bg-ink text-white" : "bg-tint"}`}>
              {s.label} ({all.filter((r) => r.status === k).length})
            </Link>
          ))}
        </div>
        <p className="text-[13px] text-muted">Minutes, practice and cost count the selected period. Status is as of today: active means something done in the last 7 days.</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[14px]">
            <thead className="text-muted">
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.key} className={`py-1.5 pr-3 font-normal ${c.right ? "text-right" : ""}`}>
                    <Link href={link({ sort: c.key })} className={sort === c.key ? "font-medium text-ink" : "hover:text-ink"} aria-sort={sort === c.key ? "descending" : undefined}>
                      {c.label}
                    </Link>
                  </th>
                ))}
                <th className="py-1.5 font-normal">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-line hover:bg-tint/60">
                  <td className="py-2 pr-3">
                    <Link href={`/admin/people/${encodeURIComponent(r.id)}?${rangeQuery(range)}`} className="font-medium underline-offset-4 hover:underline">
                      {r.email}
                    </Link>
                    {r.role === "owner" && <span className="ml-2 text-[12px] text-muted">owner</span>}
                  </td>
                  <td className="py-2 pr-3 text-muted">{r.joinedAt ? when(r.joinedAt, tz).split(",")[0] : "–"}</td>
                  <td className="py-2 pr-3 text-muted" title={when(r.lastActivity, tz)}>
                    {ago(r.lastActivity, now)}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">{int(r.minutes)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{int(r.practice)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{usd(r.cost)}</td>
                  <td className="py-2">
                    <StatusPill status={r.status} />
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-muted">
                    Nobody matches. Clear the search or pick Everyone.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </Shell>
  );
}
