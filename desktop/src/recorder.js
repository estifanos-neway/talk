// Runs in a hidden window. Records two tracks at the same time:
//   mic    - the user's microphone
//   others - the call audio (system audio, or a chosen input device such as BlackHole / a PulseAudio monitor)
// and hands both to the main process when stopped.

let session = null;

window.talk.onCommand(async (cmd) => {
  try {
    if (cmd.type === "start") await start(cmd);
    else if (cmd.type === "stop") await stop();
    else if (cmd.type === "dict-resume") await dictResume(cmd);
    else if (cmd.type === "dict-pause") dictPause();
    else if (cmd.type === "dict-finish") await dictFinish(cmd);
  } catch (err) {
    if (cmd.type.startsWith("dict-")) {
      dictCleanup();
      window.talk.dictationFailed(err && err.message ? err.message : String(err));
      return;
    }
    cleanup();
    window.talk.recordingFailed(err && err.message ? err.message : String(err));
  }
});

async function deviceIdFor(label) {
  if (!label) return undefined;
  const devices = await navigator.mediaDevices.enumerateDevices();
  const match = devices.find((d) => d.kind === "audioinput" && d.label.toLowerCase().includes(label.toLowerCase()));
  if (!match) throw new Error(`Audio device "${label}" wasn't found. Check it in Settings.`);
  return match.deviceId;
}

async function getCallAudio(cmd) {
  if (!cmd.recordCallAudio) return null;
  if (cmd.callAudioDeviceLabel) {
    const deviceId = await deviceIdFor(cmd.callAudioDeviceLabel);
    return navigator.mediaDevices.getUserMedia({
      audio: { deviceId: { exact: deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  }
  // System audio through screen capture. The main process answers with the system-audio loopback.
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    stream.getVideoTracks().forEach((t) => t.stop());
    if (!stream.getAudioTracks().length) {
      window.talk.log("system audio isn't available on this computer; recording your microphone only");
      return null;
    }
    return new MediaStream(stream.getAudioTracks());
  } catch (err) {
    window.talk.log(`system audio capture failed (${err.message}); recording your microphone only`);
    return null;
  }
}

function recordStream(stream) {
  const chunks = [];
  const recorder = new MediaRecorder(stream, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 48000 });
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((resolve) => (recorder.onstop = () => resolve(new Blob(chunks, { type: "audio/webm" }))));
  return { recorder, done };
}

async function start(cmd) {
  if (session) return;
  // Asking for the default mic first also unlocks device labels for matching.
  const micId = cmd.micLabel ? await deviceIdFor(cmd.micLabel) : undefined;
  const mic = await navigator.mediaDevices.getUserMedia({
    audio: { deviceId: micId ? { exact: micId } : undefined, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const others = await getCallAudio(cmd);

  const micRec = recordStream(mic);
  const othersRec = others ? recordStream(others) : null;
  // Start both together so the two tracks share one timeline.
  micRec.recorder.start(5000);
  othersRec?.recorder.start(5000);
  session = { mic, others, micRec, othersRec, startedAt: Date.now() };
  window.talk.recordingStarted({ callAudio: Boolean(others) });
}

async function stop() {
  if (!session) return;
  const s = session;
  session = null;
  s.micRec.recorder.stop();
  s.othersRec?.recorder.stop();
  const [micBlob, othersBlob] = await Promise.all([s.micRec.done, s.othersRec ? s.othersRec.done : null]);
  s.mic.getTracks().forEach((t) => t.stop());
  s.others?.getTracks().forEach((t) => t.stop());
  window.talk.recordingFinished({
    mic: await micBlob.arrayBuffer(),
    others: othersBlob ? await othersBlob.arrayBuffer() : null,
    durationSec: (Date.now() - s.startedAt) / 1000,
    startedAt: new Date(s.startedAt).toISOString(),
  });
}

function cleanup() {
  if (!session) return;
  session.mic.getTracks().forEach((t) => t.stop());
  session.others?.getTracks().forEach((t) => t.stop());
  session = null;
}

// --- Always-on dictation ------------------------------------------------------------------------------
// One recording per hour, paused between snippets. The mic is opened only while a snippet lasts (so the system's
// mic indicator is on only then); a Web Audio node feeds whichever mic stream is current into one recorder.

let dict = null;

async function dictResume(cmd) {
  if (!dict) {
    const ctx = new AudioContext();
    const dest = ctx.createMediaStreamDestination();
    const rec = recordStream(dest.stream);
    rec.recorder.start(5000);
    rec.recorder.pause();
    dict = { ctx, dest, rec, mic: null, source: null, startedAt: Date.now() };
  }
  if (dict.mic) return;
  await dict.ctx.resume();
  const micId = cmd.micLabel ? await deviceIdFor(cmd.micLabel) : undefined;
  const mic = await navigator.mediaDevices.getUserMedia({
    audio: { deviceId: micId ? { exact: micId } : undefined, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  dict.mic = mic;
  dict.source = dict.ctx.createMediaStreamSource(mic);
  dict.source.connect(dict.dest);
  if (dict.rec.recorder.state === "paused") dict.rec.recorder.resume();
  window.talk.log("dictation: listening");
}

function dictPause() {
  if (!dict || !dict.mic) return;
  if (dict.rec.recorder.state === "recording") dict.rec.recorder.pause();
  dict.source.disconnect();
  dict.mic.getTracks().forEach((t) => t.stop());
  dict.mic = null;
  dict.source = null;
  window.talk.log("dictation: paused");
}

async function dictFinish(cmd) {
  if (!dict) return;
  dictPause();
  const d = dict;
  dict = null;
  d.rec.recorder.stop();
  const blob = await d.rec.done;
  await d.ctx.close();
  if (cmd.discard) return window.talk.log("dictation: discarded");
  window.talk.dictationFinished({ mic: await blob.arrayBuffer(), startedAt: new Date(d.startedAt).toISOString() });
}

function dictCleanup() {
  if (!dict) return;
  dict.mic?.getTracks().forEach((t) => t.stop());
  try {
    dict.rec.recorder.stop();
  } catch {}
  void dict.ctx.close();
  dict = null;
}
