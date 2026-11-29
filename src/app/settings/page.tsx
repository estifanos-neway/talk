import { Suspense } from "react";
import Link from "next/link";
import { AccountActions, WithdrawConsent } from "@/components/account-actions";
import { getConsent } from "@/lib/db";
import { CONFIRM_WORD } from "@/lib/account-data";
import { currentAccount, currentUserId } from "@/lib/current-user";
import { RETENTION, days } from "@/lib/legal/retention";
import { POLICY_VERSION, policyDate } from "@/lib/legal/site";
import { BUILT_IN_USER_ID } from "@/lib/user";
import { ReminderSetting } from "@/components/reminder-setting";
import { getReminderSettings } from "@/lib/reminders/service";
import { vapidPublicKey } from "@/lib/reminders/push";

export const metadata = { title: "Settings: Talk" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Settings />
    </Suspense>
  );
}

const dateOf = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/**
 * Settings: who you are, what you agreed to, the daily reminder, and your data (download it, delete it). The privacy policy sends
 * people here for "Download my data" and "Delete my account".
 */
async function Settings() {
  const userId = await currentUserId();
  const [account, consent, reminder] = await Promise.all([currentAccount(), getConsent(userId, "recording"), getReminderSettings(userId)]);
  const agreed = consent?.policyVersion === POLICY_VERSION;
  const builtIn = userId === BUILT_IN_USER_ID;

  return (
    <div className="screen flex flex-col gap-6 pt-2 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-20 lg:pt-4">
      <div className="flex flex-col gap-5">
        <h1 className="serif text-[clamp(44px,12vw,60px)] lg:text-[84px]">
          <span className="block italic">Your data,</span>
          <span className="block italic">your say.</span>
        </h1>
        <div>
          {account && !account.isGuest ? (
            <>
              <p className="text-[18px] font-medium break-all">{account.email}</p>
              <p className="text-[14px] text-muted">Signed in</p>
            </>
          ) : (
            <>
              <p className="text-[18px] font-medium">{builtIn ? "This server's own user" : "No account yet"}</p>
              <p className="text-[14px] text-muted">
                {builtIn ? (
                  "Everything recorded before accounts"
                ) : (
                  <>
                    Your progress lives in this browser.{" "}
                    <Link href="/signup" className="text-ink underline underline-offset-4">
                      Make an account
                    </Link>{" "}
                    to keep it everywhere.
                  </>
                )}
              </p>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col">
        <Row
          title="Recording"
          detail={agreed ? `You agreed on ${dateOf(consent!.agreedAt)}` : consent ? "The policy changed: Talk asks again before your next recording" : "Talk asks before your first recording"}
          mark={agreed}
        >
          {agreed && <WithdrawConsent />}
        </Row>

        <ReminderSetting initial={reminder} vapidKey={vapidPublicKey()} guest={!account || account.isGuest} />

        <AccountActions confirmWord={CONFIRM_WORD} canDelete={!builtIn} guest={!account || account.isGuest} clipDays={days(RETENTION.voiceClipDays)} backupDays={days(RETENTION.backupDays)} />

        <div className="flex flex-wrap gap-x-6 gap-y-2 pt-5 text-[15px]">
          <Link href="/privacy" className="underline underline-offset-[5px]">
            Privacy policy
          </Link>
          <Link href="/terms" className="underline underline-offset-[5px]">
            Terms
          </Link>
          <span className="text-muted">Version of {policyDate()}</span>
        </div>
      </div>
    </div>
  );
}

/** A settings row: title and one line, with an olive check when something is on. */
function Row({ title, detail, mark = false, children }: { title: string; detail: string; mark?: boolean; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 border-b border-line py-4">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${mark ? "bg-olive" : "bg-tint"}`} aria-hidden>
        {mark ? (
          <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-white stroke-2">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" className="fill-none stroke-ink stroke-[1.6]">
            <path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
          </svg>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-medium">{title}</span>
        <span className="block text-[14px] text-muted">{detail}</span>
      </span>
      {children}
    </div>
  );
}
