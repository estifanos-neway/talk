import { Suspense } from "react";
import { paintingViewport } from "@/components/gallery";
import { AuthShell } from "@/components/auth-form";
import { ReminderOff } from "@/components/reminder-setting";

export const metadata = { title: "Reminders off: Talk" };
export const viewport = paintingViewport;

/**
 * Behind "Stop these reminders" in every reminder email: turns the daily reminder off in one step, without signing
 * in. The page does it as it opens (in the browser, so a mail scanner that only fetches the link changes nothing).
 */
export default function RemindersOffPage({ searchParams }: PageProps<"/reminders/off">) {
  return (
    <AuthShell title="Reminders off.">
      <Suspense fallback={null}>
        <Off searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Off({ searchParams }: { searchParams: PageProps<"/reminders/off">["searchParams"] }) {
  const t = (await searchParams).t;
  return <ReminderOff token={typeof t === "string" ? t.slice(0, 100) : ""} />;
}
