import Link from "next/link";
import { LegalPage, Mail, Points, type LegalSection } from "@/components/legal";
import { RETENTION, days } from "@/lib/legal/retention";
import { CONTACT_EMAIL, MINIMUM_AGE, OPERATOR } from "@/lib/legal/site";

export const metadata = {
  title: "Terms of use: Talk",
  description: "The agreement between you and Talk, in plain words.",
  robots: { index: true, follow: true },
};

const link = "underline underline-offset-[5px]";

const SHORT = [
  "Talk is a practice tool. Its feedback comes from software and can be wrong. It is not a test result or a certificate.",
  "Your recordings stay yours. Talk uses them only to coach you.",
  "Record only what you are allowed to record, and tell the people on your calls.",
  "The free plan and Pro are measured in minutes of your own speaking. You can cancel Pro at any time.",
  `You must be ${MINIMUM_AGE} or older.`,
];

const SECTIONS: LegalSection[] = [
  {
    id: "agreement",
    title: "This agreement",
    body: (
      <>
        <p>
          These terms are the agreement between you and {OPERATOR.name}, who runs Talk. By using Talk, on the web, on a phone or through the desktop app, you accept them. If you do not accept them, please do
          not use Talk.
        </p>
        <p>
          The <Link href="/privacy" className={link}>privacy policy</Link> explains what happens to your recordings and is part of this agreement.
        </p>
      </>
    ),
  },
  {
    id: "who",
    title: "Who can use Talk",
    body: (
      <p>
        You must be {MINIMUM_AGE} or older. You can start without an account. If you create one, give a real email address, keep your sign-in to yourself, and use one account per person. You are responsible for
        what happens in your account.
      </p>
    ),
  },
  {
    id: "what",
    title: "What Talk is, and is not",
    body: (
      <>
        <p>
          Talk listens to how you speak and helps you practise. Its transcripts, scores, level and feedback are made automatically by speech and AI software. They are usually helpful and sometimes wrong: a word
          can be misheard, and a correct sentence can be marked as a mistake.
        </p>
        <p>
          Treat Talk as a coach, not a judge. Its level is an estimate, not an exam result, a certificate or a professional assessment, and it should not be used to make decisions about anyone&apos;s job,
          studies or visa.
        </p>
      </>
    ),
  },
  {
    id: "recordings",
    title: "Your recordings",
    body: (
      <>
        <p>
          What you record and upload stays yours. You give Talk permission to store it, send it to the services named in the privacy policy, and analyse it, for one purpose: coaching you and keeping the service
          working. That permission ends when the data is deleted.
        </p>
        <p>The lessons, exercises, artwork and software in Talk belong to Talk. You may use them for your own learning, and may not copy or resell them.</p>
      </>
    ),
  },
  {
    id: "recording-others",
    title: "Recording other people",
    body: (
      <>
        <p>
          When you record a call or upload a recording with other people in it, you are the one making that recording. You are responsible for following the law where you and they are. In many places that
          means everyone has to agree first.
        </p>
        <Points>
          {[
            "Tell the people on a call that you are recording, at the start.",
            "Do not record if anyone says no, or where your workplace or the law forbids it.",
            "Upload only recordings you have the right to share.",
          ]}
        </Points>
      </>
    ),
  },
  {
    id: "rules",
    title: "Fair use",
    body: (
      <>
        <p>Please do not:</p>
        <Points>
          {[
            "Record or upload anything unlawful, or anything meant to harm or harass someone.",
            "Create several accounts, or use other tricks, to get around the limits of the free plan.",
            "Break into Talk, overload it, or collect data from it with automated tools.",
            "Resell Talk or offer it to others as your own service.",
          ]}
        </Points>
      </>
    ),
  },
  {
    id: "plans",
    title: "Free plan, Pro and extra minutes",
    body: (
      <>
        <p>
          Talk measures use in speaking minutes: the minutes of your own voice that it analyses. The free plan includes a number of minutes each month. Pro and extra minutes give you more. The current amounts
          and prices are shown in Talk before you buy.
        </p>
        <Points>
          {[
            "Pro is a monthly subscription. It renews each month until you cancel, and is charged through Stripe.",
            "You can cancel at any time in Talk. Pro stays active until the end of the month you paid for, and your recordings and progress stay when you return to the free plan.",
            "Minutes are for the month they belong to and do not carry over, unless Talk says otherwise where you buy them.",
            "Payments are not refunded for time already used, unless the law where you live gives you that right. If you were charged by mistake, write and it will be put right.",
            "If a price changes, Talk tells you at least 30 days before it applies to you, and you can cancel first.",
          ]}
        </Points>
      </>
    ),
  },
  {
    id: "changes",
    title: "Changes and availability",
    body: (
      <p>
        Talk is run by one person and is still growing. Features will change, and the service may be unavailable at times for repairs or for reasons outside Talk&apos;s control. If Talk ever has to close, you
        will be told in advance and given time to download your data. When these terms change in a way that matters, Talk tells you in the app or by email before the change takes effect.
      </p>
    ),
  },
  {
    id: "ending",
    title: "Ending",
    body: (
      <p>
        You can stop using Talk and delete your account at any time. Talk may pause or close an account that breaks these terms, puts other people or the service at risk, or abuses the free plan. Where
        possible you will be told why and given the chance to download your data first.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Responsibility",
    body: (
      <>
        <p>
          Talk is provided as it is. It is offered with care, but without a promise that it will be free of errors, always available, or that using it will produce a particular result, such as passing an exam
          or getting a job.
        </p>
        <p>
          As far as the law allows, Talk is not liable for indirect losses, such as lost income or opportunities, and its total liability to you is limited to what you paid Talk in the 12 months before the
          problem. Nothing in these terms takes away rights that the law where you live gives you as a consumer and that cannot be signed away.
        </p>
      </>
    ),
  },
  {
    id: "law",
    title: "Law and disputes",
    body: (
      <p>
        If something goes wrong, write first: most problems can be solved by a person within {days(RETENTION.requestDays)}. These terms are governed by the law of {OPERATOR.country}. If you live in a country
        whose consumer law protects you regardless, you keep that protection and may bring a claim in your own courts.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    body: (
      <p>
        Write to <Mail address={CONTACT_EMAIL} />.
      </p>
    ),
  },
];

export default function TermsPage() {
  return <LegalPage title="Terms of use" short={SHORT} sections={SECTIONS} other={{ href: "/privacy", label: "Privacy policy" }} />;
}
