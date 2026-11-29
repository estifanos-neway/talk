/**
 * What the desktop app asks before it records, and the reminder each time it records a call. The words are copied
 * from the website's src/lib/legal/consent.ts (DESKTOP_CONSENT, DESKTOP_CALL_REMINDER, DESKTOP_DICTATION_CONSENT):
 * the app shares no code with the site, so change both together. See docs/legal.md.
 *
 * Rules: nothing is ticked or switched on in advance. Call recording stays off until the person ticks the box and
 * turns it on; dictation stays off until they turn it on.
 */

const CALL = {
  title: "Tell people you are recording",
  points: [
    "Talk records your microphone and the call audio as two separate tracks. Only your voice is scored.",
    "The other people's words are turned into text so Talk knows what you were answering. Their audio is deleted once that is done and is never kept.",
    "In many places everyone on a call has to agree before it is recorded. Tell people at the start of the call, and do not record if anyone says no.",
  ],
  checkbox: "I will tell the people on my calls that I am recording",
  agree: "Turn on call recording",
  decline: "Not now",
  whatToSayLabel: "What to say",
  whatToSay: "Just so you know, I use a speaking coach that records my calls to help me speak more clearly. It only scores my voice. Is that OK with everyone?",
};

const CALL_REMINDER = {
  title: "Talk is recording this call",
  body: "Let the others know. If anyone would rather not be recorded, stop it from the Talk menu.",
  stopAction: "Stop and delete this recording",
};

const DICTATION = {
  title: "Learn from your dictation too?",
  points: [
    "When you dictate into another app, or talk to an assistant, Talk can listen as well and use it as practice.",
    "It listens only while that app is using your microphone, and the Talk icon shows a red dot the whole time.",
    "You can pause it, switch it off, or skip certain apps from the Talk menu.",
  ],
  agree: "Turn on dictation",
  decline: "No thanks",
};

/** Calls are recorded only after the person agreed to tell others, and while automatic recording is on. */
const mayRecordCalls = (s) => Boolean(s.callConsent);
const autoRecordsCalls = (s) => mayRecordCalls(s) && Boolean(s.autoRecord);
/** Dictation listens only after the person turned it on through its own question. */
const dictationOn = (s) => Boolean(s.dictation && s.dictationConsent);

/** The question the settings window should show now, if any: during set-up, each is asked once. */
function nextQuestion(s) {
  if (!s.serverUrl || !s.token) return null;
  if (!s.callConsentAsked) return "call";
  if (!s.dictationAsked) return "dictation";
  return null;
}

module.exports = { CALL, CALL_REMINDER, DICTATION, mayRecordCalls, autoRecordsCalls, dictationOn, nextQuestion };
