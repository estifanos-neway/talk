/**
 * The words people agree to before Talk records them. The screens (Linear TAL-14) show these strings as they are
 * and save POLICY_VERSION with the date when someone agrees. Wording only: no layout here.
 *
 * Rules for the screens:
 * - Nothing is recorded, uploaded or sent anywhere before the person ticks the box and presses the agree button.
 * - No box is ticked in advance. Saying no leaves Talk usable for reading, not for recording.
 * - The same step is shown to people with and without an account. Agreement moves with their data when a guest
 *   creates an account, so they are not asked twice.
 * - Ask again only when POLICY_VERSION changes.
 */

/**
 * Shown once, before the first recording on the web or phone (practice talk, lesson step or upload): a short sheet
 * with one checkbox and the buttons (owner's call, 2026-12-01: no other text). The full detail is on /privacy and /terms, which the checkbox links to.
 */
export const RECORDING_CONSENT = {
  title: "Before you record",
  /** Not ticked in advance; the agree button stays off until it is. "privacy policy and terms" is the link. */
  checkbox: "I agree to the privacy policy and terms",
  checkboxLink: "privacy policy and terms",
  agree: "Continue",
  decline: "Not now",
  /** Shown if the person chose "Not now" and later presses a mic or upload button. */
  declinedNote: "Talk needs your OK before it can record you.",
} as const;

/** Shown on the sign-up screen, under the buttons. "terms" links to /terms, "privacy policy" to /privacy. */
export const SIGN_UP_NOTE = "By creating an account you accept the terms and the privacy policy.";

/**
 * The desktop app records calls, so it has its own step during set-up, before the first call can be recorded,
 * and a reminder each time a call recording starts.
 */
export const DESKTOP_CONSENT = {
  title: "Tell people you are recording",
  points: [
    "Talk records your microphone and the call audio as two separate tracks. Only your voice is scored.",
    "The other people's words are turned into text so Talk knows what you were answering. Their audio is deleted once that is done and is never kept.",
    "In many places everyone on a call has to agree before it is recorded. Tell people at the start of the call, and do not record if anyone says no.",
  ],
  /** Not ticked in advance. Recording calls stays off until it is. */
  checkbox: "I will tell the people on my calls that I am recording",
  agree: "Turn on call recording",
  decline: "Not now",
  /** A sentence the person can copy and say. Shown under the points as "What to say". */
  whatToSayLabel: "What to say",
  whatToSay: "Just so you know, I use a speaking coach that records my calls to help me speak more clearly. It only scores my voice. Is that OK with everyone?",
} as const;

/** The system notification each time the desktop app starts recording a call. No sound, no emoji. */
export const DESKTOP_CALL_REMINDER = {
  title: "Talk is recording this call",
  body: "Let the others know. If anyone would rather not be recorded, stop it from the Talk menu.",
  /** The menu item that stops and throws away the current recording. */
  stopAction: "Stop and delete this recording",
} as const;

/**
 * Dictation (listening while another app uses the microphone) is a separate choice from call recording: asked
 * during set-up, off until the person turns it on.
 */
export const DESKTOP_DICTATION_CONSENT = {
  title: "Learn from your dictation too?",
  points: [
    "When you dictate into another app, or talk to an assistant, Talk can listen as well and use it as practice.",
    "It listens only while that app is using your microphone, and the Talk icon shows a red dot the whole time.",
    "You can pause it, switch it off, or skip certain apps from the Talk menu.",
  ],
  agree: "Turn on dictation",
  decline: "No thanks",
} as const;

/** Reminders (Linear TAL-39). Shown where the person turns the daily reminder on. */
export const REMINDER_NOTE = "One reminder a day at most, and none once you have met your goal. Turn it off here at any time.";
/** The last line of every reminder email, with "Stop these reminders" as a one-step link. */
export const REMINDER_EMAIL_FOOTER = "You get this because you turned on a daily reminder in Talk.";
export const REMINDER_UNSUBSCRIBE = "Stop these reminders";
/** The last line of the "Your feedback is ready" email (TAL-78); its link stops these and the daily reminder. */
export const FEEDBACK_EMAIL_FOOTER = "You get this because you record with the Talk desktop app.";
export const FEEDBACK_UNSUBSCRIBE = "Stop these emails";
