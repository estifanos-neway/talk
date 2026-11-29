import { Suspense } from "react";
import Link from "next/link";
import { ago, int, Shell, STATUS, StatusPill, usd, when } from "@/components/dash/ui";
import { adminContext, personRow, rangeQuery, sortPeople, timeZone, type SortKey } from "@/lib/dash";

/** Admin, everyone: one row per account, searchable and sortable, each opening a detail page. */
export default function AdminPeople(props: PageProps<"/people">) {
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

async function Page({ searchParams }: PageProps<"/people">) {
  const { params, range, now, accounts } = await adminContext(searchParams);
  const tz = timeZone();
  const one = (k: string) => (Array.isArray(params[k]) ? params[k][0] : params[k]) ?? "";
  const sort = (one("sort") || "last") as SortKey;
  const q = one("q");
  const status = one("status");
  const who = one("who");
  const everyone = accounts.map((a) => personRow(a, range, now));
  const all = everyone.filter((r) => !who || (who === "guests" ? r.role === "guest" : r.role !== "guest"));
  const rows = sortPeople(all, sort, q).filter((r) => !status || r.status === status);
  const guests = everyone.filter((r) => r.role === "guest").length;
  const unverified = new Set(accounts.filter((a) => a.role === "member" && !a.emailVerified).map((a) => a.id));
  const base = `/people?${rangeQuery(range)}`;
  const link = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}), ...(who ? { who } : {}), sort, ...extra });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `${base}&${p.toString()}`;
  };

  return (
    <Shell range={range} active="/people" path="/people">
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <form action="/people" className="flex flex-1 flex-wrap items-center gap-2">
            {Object.entries({ range: range.key, from: range.fromDay, to: range.toDay, day: range.fromDay, sort, status, who }).map(([k, v]) =>
              v ? <input key={k} type="hidden" name={k} value={v} /> : null,
            )}
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Search by email"
              aria-label="Search by email"
              className="min-w-[220px] flex-1 border border-line bg-paper px-3 py-2 text-[15px] sm:max-w-[340px]"
            />
            <button className="border border-ink bg-ink px-4 py-2 text-[14px] font-medium text-white">Search</button>
          </form>
          <p className="text-[13px] text-muted">
            {int(rows.length)} shown · {int(everyone.length - guests)} with an account, {int(guests)} guest{guests === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex flex-wrap gap-1 text-[13px]">
          {[
            { k: "", label: "Accounts and guests" },
            { k: "accounts", label: "Accounts" },
            { k: "guests", label: "Guests" },
          ].map((w) => (
            <Link key={w.k} href={link({ who: w.k })} className={`border px-3 py-1 ${who === w.k ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}>
              {w.label}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap gap-1 text-[13px]">
          <Link href={link({ status: "" })} className={`border px-3 py-1 ${!status ? "border-olive bg-olive text-white" : "border-line hover:border-ink"}`}>
            Everyone
          </Link>
          {Object.entries(STATUS).map(([k, s]) => (
            <Link key={k} href={link({ status: k })} className={`border px-3 py-1 ${status === k ? "border-olive bg-olive text-white" : "border-line hover:border-ink"}`}>
              {s.label} ({all.filter((r) => r.status === k).length})
            </Link>
          ))}
        </div>
        <p className="text-[13px] text-muted">Minutes, practice and cost count the selected period. Status is as of today: active means something done in the last 7 days.</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[14px]">
            <thead className="border-b border-ink text-muted">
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
                    <Link href={`/people/${encodeURIComponent(r.id)}?${rangeQuery(range)}`} className="font-medium underline-offset-4 hover:underline">
                      {r.email}
                    </Link>
                    {r.role === "owner" && <span className="ml-2 text-[12px] text-muted">owner</span>}
                    {r.role === "guest" && <span className="ml-2 text-[12px] text-muted">no account yet</span>}
                    {unverified.has(r.id) && <span className="ml-2 text-[12px] text-warn">email not checked</span>}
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
