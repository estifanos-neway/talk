// The line at the bottom of Talk's window: what the recorder is doing, and how to stop it.
const $ = (id) => document.getElementById(id);
let sure = false;

function text(id, value) {
  if ($(id).textContent !== value) $(id).textContent = value; // unchanged words aren't read out again
}

function render(line) {
  $("line").classList.toggle("live", line.live);
  $("icon").toggleAttribute("hidden", line.live);
  $("dot").hidden = !line.live;
  text("title", line.title);
  $("time").hidden = !line.time;
  text("time", line.time ?? "");
  text("note", line.note);
  $("stop").hidden = $("discard").hidden = !line.live;
  $("open").hidden = line.live;
  if (!line.live) askAgain(false);
}

/** Deleting takes a second tap: a recording can't be brought back. */
function askAgain(on) {
  sure = on;
  $("discard").textContent = on ? "Delete this recording?" : "Delete it";
}

$("discard").addEventListener("click", () => (sure ? window.talk.stopRecording(true) : askAgain(true)));
$("discard").addEventListener("blur", () => askAgain(false));
$("stop").addEventListener("click", () => window.talk.stopRecording(false));
$("open").addEventListener("click", () => window.talk.openRecordingSettings());
$("retry").addEventListener("click", () => window.talk.retry());

function showOffline(offline) {
  $("offline").hidden = !offline;
  $("blank").hidden = offline;
}
window.talk.onLine(render);
window.talk.onOffline(showOffline);
window.talk.getLine().then(({ line, offline }) => {
  render(line);
  showOffline(offline);
});
