import Link from "next/link";
import { LegalPage, Mail, Points, Rows, type LegalSection } from "@/components/legal";
import { PROCESSORS, TURNSTILE_PRIVACY_URL } from "@/lib/legal/processors";
import { CALL_HOLD_HOURS, RETENTION, days, hours } from "@/lib/legal/retention";
import { CONTACT_EMAIL, MINIMUM_AGE } from "@/lib/legal/site";
import { SOURCE_DAYS } from "@/lib/signup-source";
import { searchable } from "@/lib/public-pages";

export const metadata = searchable({
  path: "/privacy",
  title: "Privacy policy: Talk",
  description: "What Talk records, how long it is kept, who handles it, and how to download or delete it.",
});

const link = "underline underline-offset-[5px]";

const SHORT = [
  "Talk records your voice only when you record, upload, or have the desktop app set up to record your calls.",
  `The full recording is deleted once it has been analysed. Short clips of your own voice stay for ${days(RETENTION.voiceClipDays)}, and transcripts and scores for ${days(RETENTION.transcriptDays)}.`,
  "Your speech is sent to Microsoft and OpenAI to be turned into text and scored. They do not train their models on it.",
  "The people who run Talk can hear your clips and read your transcripts, to fix problems and make the coaching better.",
  "No advertising, no selling of data, no tracking across other sites.",
  "You can download or delete everything at any time.",
];

const SECTIONS: LegalSection[] = [
  {
    id: "who",
    title: "Who runs Talk",
    body: (
      <>
        <p>
          Talk is a speaking coach. Talk is responsible for your data (in legal words, the data controller). There is no advertising network behind it.
        </p>
        <p>
          Questions and requests go to <Mail address={CONTACT_EMAIL} />. A person reads that inbox and answers within {days(RETENTION.requestDays)}.
        </p>
      </>
    ),
  },
  {
    id: "collects",
    title: "What Talk collects",
    body: (
      <>
        <Rows
          rows={[
            {
              label: "Your voice",
              note: "Practice talks, lesson steps, recordings you upload, and calls and dictation recorded by the desktop app if you set it up.",
              value: "Audio",
            },
            {
              label: "What was said",
              note: "The transcript of your speech, with scores for sounds, flow, rhythm, grammar and word choice, and the feedback and lessons made from them.",
              value: "Text and scores",
            },
            {
              label: "Other people on a call",
              note: "Their words, as text, so Talk knows what you were answering. Their voices are never scored or kept.",
              value: "Text only",
            },
            {
              label: "Your voice fingerprint",
              note: "A set of numbers describing how your voice sounds, so Talk can find you in a recording with several people. Made and kept on Talk's own server.",
              value: "Numbers",
            },
            {
              label: "Your account",
              note: "Email address, name, how you sign in, your plan, your goal and reminder settings, and your time zone (so your daily goal follows your own day). If you use Talk without an account, a random ID in your browser instead.",
              value: "Details you give",
            },
            {
              label: "The link you came from",
              note: "If you open Talk from a link in one of our posts, which post it was, so we know what brings people to Talk. It names the post, not you.",
              value: "A label",
            },
            {
              label: "An email address you leave",
              note: "Only if free recordings are paused and you ask us to tell you when they are back, without an account. Used for that one email.",
              value: "Your email",
            },
            {
              label: "Your progress",
              note: "Your level, your path, minutes spoken and lessons finished.",
              value: "Numbers",
            },
            {
              label: "Payments",
              note: "What you bought and when. Card details go straight to Stripe and never reach Talk.",
              value: "Receipts",
            },
            {
              label: "Technical records",
              note: "IP address, browser and device type, times of requests and errors, and how many minutes of analysis you have used. Without an account, the minutes are stored with a scrambled form of your network address, and in the iPhone and Android apps with a scrambled form of an ID for your phone, so the free minutes can't be claimed again and again from one place or by installing the app again.",
              value: "Logs",
            },
          ]}
        />
        <p>
          Talk uses one cookie to keep you signed in (or to remember you if you have no account) and small notes in your browser to remember where you were. If you
          come from a link in one of our posts, a second cookie remembers which post for {days(SOURCE_DAYS)}. It holds no ID and only Talk reads it. There are no advertising cookies and no outside
          analytics.
        </p>
      </>
    ),
  },
  {
    id: "uses",
    title: "What it is used for",
    body: (
      <>
        <Points>
          {[
            "To coach you: transcribe and score your speech, show you what to work on, and build your lessons.",
            "To let you hear yourself: the short clips are played back to you in lessons.",
            "To keep Talk working: find and fix errors, stop abuse of the free plan, and keep track of what the service costs.",
            "To take payment if you buy Pro or extra minutes.",
            "To send the reminders and emails described below.",
          ]}
        </Points>
        <p>
          Talk does not use your recordings to train AI models, and does not sell or rent your data to anyone. The level and feedback you see are produced automatically by software. They are there to help you
          practise and decide nothing about you beyond Talk.
        </p>
        <p>
          For readers who need the legal grounds: recording and analysing your voice, and the voice fingerprint, rest on the consent you give before your first recording, which you can take back at any time.
          Running your account and payments rests on the agreement between you and Talk. Security, fixing errors and stopping abuse rest on Talk&apos;s legitimate interest in keeping the service working.
        </p>
      </>
    ),
  },
  {
    id: "others",
    title: "Other companies that handle it",
    body: (
      <>
        <p>
          Talk cannot do everything itself. These companies handle your data only to do the job named here, under their own terms for business services. Microsoft, OpenAI and Anthropic state that they do not
          train their models on data sent this way. They may hold it for a short time, up to about 30 days, to check for misuse.
        </p>
        <Rows rows={PROCESSORS.map((p) => ({ label: p.name, note: `${p.does}. Gets: ${p.gets}. Where: ${p.where}.` }))} />
        <p>
          Cloudflare&apos;s bot check runs in the background without showing you anything. How Cloudflare handles the data it collects for that check is set out in its{" "}
          <a href={TURNSTILE_PRIVACY_URL} target="_blank" rel="noopener noreferrer" className={link}>
            Turnstile Privacy Addendum
          </a>
          .
        </p>
        <p>
          This means your data leaves your country and is handled in the United States and the European Union, among other places. Data may also be shared when the law requires it, and only as far as it
          requires.
        </p>
      </>
    ),
  },
  {
    id: "who-sees",
    title: "Who can hear and read your recordings",
    body: (
      <>
        <p>
          You can. The people who run Talk can too: they can listen to your voice clips and read your transcripts, scores and feedback through a private admin page. They do this to fix problems, answer your
          questions and check that the coaching is right. Nobody else is given access, and your recordings are never made public.
        </p>
        <p>The other people who were on a call cannot see anything in your Talk account.</p>
      </>
    ),
  },
  {
    id: "how-long",
    title: "How long things are kept",
    body: (
      <>
        <Rows
          rows={[
            { label: "The full audio of a recording", note: "Including the call audio with other people's voices.", value: `Deleted after analysis, ${hours(RETENTION.fullAudioHours)} at most` },
            { label: "Short clips of your own voice", value: days(RETENTION.voiceClipDays) },
            { label: "Transcripts, scores and feedback", note: "Counted from the day of the recording.", value: days(RETENTION.transcriptDays) },
            { label: "Recordings you mark Keep", note: "Their clips, transcript and scores.", value: "Until you remove them" },
            { label: "Your voice fingerprint", value: "Until you tell Talk to forget it" },
            { label: "The address you leave while free recordings are paused", value: "Until that one email is sent" },
            { label: "Your account and your progress", value: "Until you delete your account" },
            { label: "Technical records", value: days(RETENTION.logDays) },
            { label: "Backups", note: "Encrypted. Deleted data leaves the backups within this time.", value: days(RETENTION.backupDays) },
            { label: "Payment records", value: "As long as tax law requires" },
          ]}
        />
        <p>These times are the same whether or not you have an account. Nothing is deleted just because you have not signed up.</p>
      </>
    ),
  },
  {
    id: "your-data",
    title: "Download or delete your data",
    body: (
      <>
        <Points>
          {[
            <>
              <strong className="font-semibold">Download.</strong> Download my data in Talk&apos;s settings gives you your list of recordings, transcripts, scores, feedback and the voice clips still kept.
            </>,
            <>
              <strong className="font-semibold">Delete one recording.</strong> Open it and delete it. Its clips, transcript and scores go with it.
            </>,
            <>
              <strong className="font-semibold">Forget my voice.</strong> Removes your voice fingerprint. Talk will ask you to pick your voice in uploads again.
            </>,
            <>
              <strong className="font-semibold">Delete my account.</strong> Removes your account and everything in it from Talk straight away, and from the backups within {days(RETENTION.backupDays)}.
            </>,
          ]}
        </Points>
        <p>
          You can also write to <Mail address={CONTACT_EMAIL} /> and it will be done for you within {days(RETENTION.requestDays)}. Receipts that tax law requires are the only thing kept after you delete your
          account.
        </p>
      </>
    ),
  },
  {
    id: "no-account",
    title: "Using Talk without an account",
    body: (
      <>
        <p>
          You can start learning before you create an account. Talk asks for the same consent before your first recording, treats your data in the same way, and keeps it for the same times. It is not deleted
          on a timer because you have not signed up.
        </p>
        <p>
          Without an account, Talk knows you only by a random ID stored in your browser. When you create an account, everything you have done moves into it. If you clear your browser or change device before
          creating one, Talk can no longer tell that the data is yours, so it cannot show it to you again. Delete and download work from the browser you used.
        </p>
        <p>
          In the iPhone and Android apps, the app also sends an ID for your phone that stays the same if you delete the app and install it again. Talk keeps only a scrambled form of it, with the minutes you
          used without an account, so the free minutes go with the phone and not with each install. It is never used for anything else and is not shared.
        </p>
      </>
    ),
  },
  {
    id: "reminders",
    title: "Reminders and email",
    body: (
      <>
        <p>
          With an account, the daily reminder is on from the start, by email: at most one a day, and none once you have met your goal. You can switch it to a notification, or turn it off. A notification passes through your browser or phone maker&apos;s
          notification service. You can turn reminders off in one step in Talk, or with the link at the bottom of any reminder email.
        </p>
        <p>
          If you record with the desktop app, Talk emails you when your feedback is ready, at most once a day and never at night. The link at the bottom of that email stops it, together with the daily
          reminder.
        </p>
        <p>If you ask to be told when free recordings are open again, Talk sends one email and then deletes the address from that list.</p>
        <p>Emails about your account itself, such as sign-in links, receipts and notices of changes to this policy, are sent whenever they are needed. Talk sends no marketing email.</p>
      </>
    ),
  },
  {
    id: "calls",
    title: "Other people on your calls",
    body: (
      <>
        <p>
          The desktop app records your microphone and the call audio as two separate tracks. Your track is scored. The call track is turned into text by OpenAI or Microsoft so Talk knows what you were
          answering, then deleted. The text stays with your recording for as long as its transcript does.
        </p>
        <p>
          A call recording waits {hours(CALL_HOLD_HOURS)} after the call ends before anything is checked. Until then you can remove it from the desktop app, the phone app or this site: its
          audio is deleted at once, nothing is sent to anyone and no minutes are used.
        </p>
        <p>
          In many places everyone on a call has to agree before it is recorded. You are responsible for telling the people you talk to and for not recording when someone says no. The desktop app reminds you
          each time it starts.
        </p>
        <p>
          If the desktop app&apos;s dictation setting is on, it also listens while another app is using your microphone, shows a red dot the whole time, and treats what it hears like any other recording. It is
          off until you turn it on.
        </p>
        <p>
          If you were on a call that someone recorded with Talk and you want your words removed, write to <Mail address={CONTACT_EMAIL} />.
        </p>
      </>
    ),
  },
  {
    id: "safe",
    title: "How it is kept safe",
    body: (
      <p>
        Everything travels over encrypted connections. Voice clips are private files reached only through short-lived links made for you. Backups are encrypted before they leave the server. Access to the server
        and the admin page is limited to the people who run Talk and the tools they use to operate it. No system is perfectly safe: if something goes wrong that puts your data at risk, Talk will tell you and
        the authorities who must be told, without delay.
      </p>
    ),
  },
  {
    id: "rights",
    title: "Your rights",
    body: (
      <>
        <p>Wherever you live, Talk gives you these rights over your data:</p>
        <Points>
          {[
            "See it and get a copy of it.",
            "Have it corrected or deleted.",
            "Take back your consent to recording. Talk then stops recording you, and you can delete what is there.",
            "Object to a use of it, or ask for that use to be paused.",
            "Take it to another service, in a format a computer can read.",
          ]}
        </Points>
        <p>
          Use the buttons in Talk or write to <Mail address={CONTACT_EMAIL} />. It costs nothing. If you are unhappy with the answer, you can complain to the data protection authority where you live.
        </p>
      </>
    ),
  },
  {
    id: "age",
    title: "Children",
    body: (
      <p>
        Talk is for people aged {MINIMUM_AGE} and over. It does not knowingly collect data from anyone younger. If you believe a child has used Talk, write to <Mail address={CONTACT_EMAIL} /> and the data will be
        deleted.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <p>
        When this policy changes in a way that matters, the date at the top changes, Talk tells you in the app or by email before the change takes effect, and asks for your consent again where the change
        touches recording. The <Link href="/terms" className={link}>terms of use</Link> sit beside this policy.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return <LegalPage title="Privacy policy" short={SHORT} sections={SECTIONS} other={{ href: "/terms", label: "Terms of use" }} />;
}
