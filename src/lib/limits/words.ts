/** How the site and the desktop app say someone's minutes, in one place. Pure: used on the server and in the browser. */

export interface MinutesView {
  plan: "guest" | "free" | "pro" | "unlimited";
  planMin: number | null;
  usedMin: number;
  leftMin: number | null;
  creditsMin: number;
  renews: string | null;
  firstMonth: boolean;
  /** True when nothing worth analysing is left. */
  out: boolean;
}

const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/** "42 of 60 free minutes left this month", "3 of 5 minutes left without an account", "120 Pro minutes left". */
export function minutesLine(v: MinutesView): string {
  if (v.plan === "unlimited" || v.leftMin === null || v.planMin === null) return "No limit on your minutes";
  const extra = v.creditsMin > 0 ? `, plus ${v.creditsMin} extra` : "";
  const planLeft = Math.max(0, v.planMin - v.usedMin);
  switch (v.plan) {
    case "guest":
      return `${planLeft} of ${v.planMin} minutes left without an account`;
    case "pro":
      return `${planLeft} of ${v.planMin} Pro minutes left${extra}`;
    default:
      return `${planLeft} of ${v.planMin} free minutes left this month${extra}`;
  }
}

/** "New minutes on 12 December", or null. */
export function renewLine(v: MinutesView): string | null {
  if (!v.renews || v.plan === "guest" || v.plan === "unlimited") return null;
  return `New minutes on ${date(v.renews)}`;
}
