/** The words of the recording line at the bottom of Talk's window (app.html). */
function recordingLine({ recording, listeningIn, autoRecords, dictation, pending, freePaused, now }) {
  if (recording) {
    const s = Math.max(0, Math.floor((now - recording.startedAt) / 1000));
    const call = recording.source === "meeting";
    return {
      live: true,
      title: call ? "Recording your call" : "Recording your voice",
      time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`,
      note: call ? "Tell the others you're recording" : "",
    };
  }
  const kept = pending ? `${pending} recording${pending > 1 ? "s" : ""} ${freePaused ? "kept here: free recordings are paused" : "waiting to upload"}` : "";
  if (listeningIn) return { live: false, title: `Listening to your dictation in ${listeningIn}`, note: kept };
  if (autoRecords) return { live: false, title: "Your next call is recorded for you", note: kept || "Meet, Zoom, Teams, Slack huddles" };
  return { live: false, title: "Your calls aren't recorded", note: kept || (dictation ? "Talk still learns from your dictation" : "Turn it on and lessons come from how you really talk") };
}

module.exports = { recordingLine };
