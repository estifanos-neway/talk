import { Suspense } from "react";
import { headers } from "next/headers";
import { CopyField } from "@/components/copy-field";
import { ForgetVoiceButton } from "@/components/forget-voice";
import { SectionTitle } from "@/components/ui";
import { getVoiceProfile } from "@/lib/db";
import { isVoiceRecognitionAvailable } from "@/lib/speech/voiceprint";

export default function ConnectPage() {
  return (
    <div className="flex flex-col gap-10">
      <div className="max-w-2xl">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Connect your meetings</h1>
        <p className="mt-2 text-lg text-ink-soft">
          The Talk desktop app sits in your menu bar. Set it up once and it records your calls in the background, so your progress stays up to date
          without you doing anything.
        </p>
      </div>
      <Suspense fallback={null}>
        <Setup />
      </Suspense>
    </div>
  );
}

const STEPS = [
  { title: "Install Talk on your computer", body: "Open the app once. It lives in your menu bar (Mac) or system tray (Windows) from then on, and starts when you log in." },
  { title: "Paste your connection details", body: "Open Talk from the menu bar, choose Settings, and paste the server address and key below." },
  { title: "Allow microphone and screen audio", body: "Your computer asks once. Talk needs the microphone for your voice and screen audio to hear the other people on the call." },
  { title: "Join a call as usual", body: "Talk starts recording when it sees a Google Meet, Zoom or Teams call and stops when it ends. Results appear here about a minute later." },
];

async function Setup() {
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  const token = process.env.TALK_API_TOKEN;

  return (
    <>
      <ol className="grid gap-4">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-4 rounded-3xl bg-paper p-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ultra font-display text-lg font-bold text-paper">{i + 1}</span>
            <span>
              <span className="block font-display text-lg font-bold leading-snug">{s.title}</span>
              <span className="mt-1 block text-[15px] text-ink-soft">{s.body}</span>
            </span>
          </li>
        ))}
      </ol>

      <section className="max-w-xl">
        <SectionTitle>Connection details</SectionTitle>
        {token ? (
          <div className="flex flex-col gap-4 rounded-3xl bg-paper p-5">
            <CopyField label="Server address" value={`${proto}://${host}`} />
            <CopyField label="Key" value={token} secret />
          </div>
        ) : (
          <p className="rounded-3xl bg-amber-soft p-5">
            The server has no desktop-app key yet. Add <code className="font-semibold">TALK_API_TOKEN</code> to <code className="font-semibold">.env.local</code> and restart the
            server.
          </p>
        )}
      </section>

      <section className="max-w-xl">
        <SectionTitle>Your voice</SectionTitle>
        <VoiceStatus />
      </section>

      <section className="max-w-2xl rounded-3xl bg-marigold-soft p-6">
        <SectionTitle>What gets recorded</SectionTitle>
        <ul className="flex flex-col gap-2 text-[15px]">
          <li>Your microphone and the call audio are recorded as two separate tracks, so Talk always knows which voice is yours.</li>
          <li>Only your voice is scored. The others are transcribed so the coach knows what you were asked.</li>
          <li>Short clips of your own voice are kept around each moment worth revisiting, so you can replay them. The rest of the audio, including other people, is deleted once analysed.</li>
          <li>Let people know you use a speaking coach on calls. In some places, recording others requires their consent.</li>
        </ul>
      </section>
    </>
  );
}

function VoiceStatus() {
  if (!isVoiceRecognitionAvailable()) {
    return (
      <p className="rounded-3xl bg-paper p-5 text-ink-soft">
        Voice recognition isn&apos;t set up on this server, so you&apos;ll pick your voice in uploaded recordings yourself. Run{" "}
        <code className="font-semibold text-ink">npm run voice-model</code> to enable it.
      </p>
    );
  }
  const profile = getVoiceProfile();
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-paper p-5">
      <p>
        {profile
          ? `Talk knows your voice, learned from ${profile.recordings} recording${profile.recordings === 1 ? "" : "s"}. In uploaded recordings with several people, it picks you out automatically.`
          : "Talk learns your voice from your practice sessions and meetings. Until then, you pick your voice in uploaded recordings yourself."}
      </p>
      {profile && <ForgetVoiceButton />}
    </div>
  );
}
