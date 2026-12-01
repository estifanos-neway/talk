/**
 * Every outside company that handles people's data for Talk. The privacy policy prints this list.
 * Adding a service that receives personal data? Add it here in the same pull request and bump POLICY_VERSION.
 */
export interface Processor {
  name: string;
  /** What it does for Talk, in a few words. */
  does: string;
  /** What it receives. */
  gets: string;
  where: string;
}

/**
 * Cloudflare's Turnstile Privacy Addendum. The bot check runs in Invisible mode, and Cloudflare's condition for that
 * mode is that the privacy policy links this page.
 */
export const TURNSTILE_PRIVACY_URL = "https://www.cloudflare.com/turnstile-privacy-policy/";

export const PROCESSORS: Processor[] = [
  {
    name: "Microsoft Azure Speech",
    does: "Turns your speech into text and scores your pronunciation",
    gets: "The audio of your voice from each recording",
    where: "United States",
  },
  {
    name: "OpenAI",
    does: "Writes your feedback and lessons, transcribes the other side of a call, and speaks example sentences",
    gets: "Your transcripts, the call audio from meetings, and the text of example sentences",
    where: "United States",
  },
  {
    name: "Anthropic",
    does: "A second AI model that can write feedback instead of OpenAI, and the assistant that helps look after the server",
    gets: "Transcripts when it writes feedback. Technical records while a problem is being fixed",
    where: "United States",
  },
  {
    name: "Resend",
    does: "Sends Talk's emails",
    gets: "Your email address and the emails Talk sends you",
    where: "United States",
  },
  {
    name: "Google",
    does: "Signs you in, if you choose Sign in with Google",
    gets: "Nothing from Talk. Google tells Talk your name, email address and profile picture",
    where: "United States",
  },
  {
    name: "Stripe",
    does: "Takes payments for Pro and extra minutes",
    gets: "Your email address and payment details. Your card number never reaches Talk",
    where: "United States",
  },
  {
    name: "Cloudflare",
    does: "Checks that sign-ups come from people and not from bots",
    gets: "Your IP address and browser details at the moment of the check",
    where: "Worldwide",
  },
  {
    name: "Hostinger",
    does: "Rents out the server Talk runs on",
    gets: "Everything Talk stores sits on this server. Hostinger does not look inside it",
    where: "The server's data centre",
  },
  {
    name: "Backblaze",
    does: "Stores encrypted backups",
    gets: "Encrypted copies of Talk's database and voice clips, which only Talk can open",
    where: "European Union",
  },
];
