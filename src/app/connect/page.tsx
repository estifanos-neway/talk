import { Suspense } from "react";
import { connection } from "next/server";
import { headers } from "next/headers";
import { CopyField } from "@/components/copy-field";
import { ForgetVoiceButton } from "@/components/forget-voice";
import { DesktopKeys, InviteLink } from "@/components/desktop-keys";
import { listApiTokens, multiUser, signupMode } from "@/lib/accounts";
import { getAppState, getVoiceProfile } from "@/lib/db";
import { currentAccount } from "@/lib/user-context";
import { isVoiceRecognitionAvailable } from "@/lib/speech/voiceprint";

export default function ConnectPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Connect />
    </Suspense>
  );
}

/** "3 minutes ago", "2 days ago". */
function ago(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 2) return "just now";
  if (min < 60) return `${min} minutes ago`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} hour${h === 1 ? "" : "s"} ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** The desktop app checks in every 5 minutes; seen in the last 15 counts as connected. */
function recentlySeen(iso: string | null) {
  return Boolean(iso && Date.now() - new Date(iso).getTime() < 15 * 60 * 1000);
}

async function Connect() {
  await connection();
  const h = await headers();
  const server = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3000"}`;
  const accounts = multiUser();
  const account = currentAccount();
  // Multi-user: each account makes its own keys. Single-user: the server's one key.
  const keys = accounts ? listApiTokens(account.id) : [];
  const token = accounts ? null : process.env.TALK_API_TOKEN;
  const lastSeen = getAppState("desktop_last_seen");
  const connected = recentlySeen(lastSeen);
  const voiceReady = isVoiceRecognitionAvailable();
  const profile = voiceReady ? getVoiceProfile() : null;

  return (
    <div className="screen flex flex-col gap-6 pt-2 lg:grid lg:grid-cols-2 lg:gap-20 lg:pt-4">
      <div className="flex flex-col gap-7 lg:justify-between">
        <h1 className="serif text-[clamp(44px,12vw,60px)] lg:text-[84px]">
          <span className="block italic">Let meetings</span>
          <span className="block italic">come to you.</span>
        </h1>
        <div className="flex items-center gap-5">
          <Laptop connected={connected} />
          <div>
            <p className="text-[18px] font-medium">{connected ? "Desktop app connected" : lastSeen ? "Desktop app offline" : "No computer connected yet"}</p>
            <p className="text-[14px] text-muted">
              {connected ? "Your calls are recorded automatically" : lastSeen ? `Last seen ${ago(lastSeen)}` : "Set it up once, then forget about it"}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1 lg:justify-center">
        {!connected && (
          <ol className="mb-2 grid grid-cols-3 gap-3 text-center" aria-label="Set up in three steps">
            {[
              ["Install", <path key="i" d="M12 4v11M7 10l5 5 5-5M5 20h14" />],
              ["Sign in", <path key="k" d="M10 17l5-5-5-5M15 12H3M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5" />],
              ["Join a call", <path key="c" d="M3 6h12v12H3zM15 10l6-3v10l-6-3" />],
            ].map(([label, icon], i) => (
              <li key={i} className="relative flex flex-col items-center gap-2">
                <span className="relative grid h-12 w-12 place-items-center rounded-full bg-tint">
                  <svg width="20" height="20" viewBox="0 0 24 24" className="fill-none stroke-ink stroke-[1.7]" aria-hidden>
                    {icon}
                  </svg>
                  <span className="absolute -top-1 -left-1 grid h-5 w-5 place-items-center rounded-full bg-ink text-[11px] font-semibold text-white" aria-hidden>
                    {i + 1}
                  </span>
                </span>
                <span className="text-[13px] leading-tight">{label}</span>
                {/* Steps, in order: a chevron leads from each to the next. */}
                {i < 2 && (
                  <svg width="10" height="16" viewBox="0 0 10 16" className="absolute top-4 -right-1.5 translate-x-1/2 fill-none stroke-rule stroke-[1.6]" aria-hidden>
                    <path d="m2 2 6 6-6 6" />
                  </svg>
                )}
              </li>
            ))}
          </ol>
        )}

        {!connected && (
          <p className="mb-2 text-[14px] text-muted">
            Open the app and choose <b className="font-medium text-ink">Sign in with Talk</b>. Your browser asks you to confirm, and the app connects itself.
          </p>
        )}

        <Disclosure title="Use a key instead" detail="For setups where signing in from the app isn't possible">
          {accounts ? (
            <div className="flex flex-col gap-3">
              <CopyField label="Server address" value={server} />
              <DesktopKeys keys={keys} />
            </div>
          ) : token ? (
            <div className="flex flex-col gap-3 pb-3">
              <CopyField label="Server address" value={server} />
              <CopyField label="Key" value={token} secret />
            </div>
          ) : (
            <p className="pb-3 text-[15px] text-muted">Add TALK_API_TOKEN to the server&apos;s .env.local and restart it.</p>
          )}
        </Disclosure>

        <Disclosure title="Your voice" detail={!voiceReady ? "Not set up on this server" : profile ? `Ready, learned from ${profile.recordings} recording${profile.recordings === 1 ? "" : "s"}` : "Learned from your next recordings"}>
          <p className="pb-3 text-[15px] text-muted">
            Talk recognises your voice in recordings with several people, so it coaches only you.{" "}
            {!voiceReady && "Run npm run voice-model on the server to turn this on."}
          </p>
          {profile && (
            <div className="pb-3">
              <ForgetVoiceButton />
            </div>
          )}
        </Disclosure>

        {signupMode() === "invite" && (
          <Disclosure title="Invite someone" detail="They get their own private Talk">
            <InviteLink origin={server} />
          </Disclosure>
        )}

        <Disclosure title="What gets recorded" detail="Your voice, and the call for context">
          <ul className="flex list-disc flex-col gap-1.5 pb-3 pl-5 text-[15px] text-muted">
            <li>Your microphone and the call audio are separate tracks, so Talk always knows which voice is yours.</li>
            <li>Only you are coached. Others are transcribed so the coach knows what you were asked.</li>
            <li>Short clips of your voice are kept for practice. Other people&apos;s audio is deleted once analysed.</li>
            <li>Let people know you use a speaking coach on calls; some places require their consent.</li>
          </ul>
        </Disclosure>
      </div>
    </div>
  );
}

function Disclosure({ title, detail, open = false, children }: { title: string; detail: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group border-b border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3.5">
        <span>
          <span className="block text-[16px] font-medium">{title}</span>
          <span className="block text-[13px] text-muted">{detail}</span>
        </span>
        <svg width="14" height="9" viewBox="0 0 14 9" className="shrink-0 fill-none stroke-ink stroke-[1.5] transition-transform group-open:rotate-180" aria-hidden>
          <path d="m1 1 6 6 6-6" />
        </svg>
      </summary>
      {children}
    </details>
  );
}

/** Line drawing of a laptop with a status mark: an olive check when connected, a dashed ring when not. */
function Laptop({ connected }: { connected: boolean }) {
  return (
    <svg width="96" height="72" viewBox="0 0 96 72" className="shrink-0" aria-hidden>
      <rect x="14" y="8" width="62" height="40" rx="3" className="fill-none stroke-ink stroke-[1.6]" />
      <path d="M6 54h78l-4 6H10z" className="fill-none stroke-ink stroke-[1.6]" />
      <path d="M26 38c6-10 12-12 18-6s12 4 20-6" className="fill-none stroke-[#c6c3bc] stroke-[1.6]" />
      {connected ? (
        <>
          <circle cx="78" cy="14" r="12" fill="var(--olive)" stroke="var(--paper)" strokeWidth="3" />
          <path d="m72.5 14 4 4 7-8" className="fill-none stroke-white stroke-2" />
        </>
      ) : (
        <circle cx="78" cy="14" r="11" fill="var(--paper)" stroke="var(--rule)" strokeWidth="1.6" strokeDasharray="3 3" />
      )}
    </svg>
  );
}
