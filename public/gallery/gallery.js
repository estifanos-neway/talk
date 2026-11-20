"use strict";
const $ = (selector) => document.querySelector(selector);
const main = $("#main");
const state = {
  screen: "home",
  moment: 0,
  selected: "",
  quiet: false,
  complete: new Set(),
  hint: false,
  reviewParent: "recordings",
  practiceParent: "learning",
  practiceSection: "Learning",
  recordingQuery: "",
};
const moments = [
  {
    title: "One subject, one small change",
    area: "Grammar",
    time: "02:14",
    question: "What did you find in the onboarding data?",
    excerpt: "The users was dropping off after the first screen.",
    before: "The users",
    after: "dropping off after the first screen.",
    choices: ["was", "were"],
    answer: "were",
    fixed:
      "Users were dropping off after the first screen, so we made the steps shorter.",
    hint: "More than one user. Which verb goes with “users”?",
    why: "“Users” is plural, so pair it with “were”.",
    positive: "You named a specific point in the user journey.",
  },
  {
    title: "A little less is more",
    area: "Word choice",
    time: "02:22",
    question: "What did you change in the onboarding flow?",
    excerpt: "So we decided to make the steps more shorter.",
    before: "We made the steps",
    after: ".",
    choices: ["more shorter", "shorter"],
    answer: "shorter",
    fixed:
      "Users were dropping off after the first screen, so we made the steps shorter.",
    hint: "“Shorter” already means “more short”.",
    why: "Use “shorter” on its own. Adding “more” repeats the comparison.",
    positive: "You explained the action your team took.",
  },
];
const transcript =
  "Yes, so, basically the onboarding project is going good. Last week we was looking at the data and the users was dropping off after the first screen. So we decided to make the steps more shorter and we added a progress bar.";
const levels = [
  ["C2", "Advanced"],
  ["C1", ""],
  ["B2", "Independent"],
  ["B1", ""],
  ["A2", ""],
  ["A1", "Starting"],
];
const practiceScreens = new Set(["listen", "change", "retry", "compare"]);
const routes = new Set([
  "home",
  "review",
  "listen",
  "change",
  "retry",
  "compare",
  "complete",
  "recordings",
  "learning",
  "progress",
  "connect",
  "settings",
]);
const audio = new Audio();
audio.preload = "metadata";
let activePlayer = null,
  playbackKey = null,
  playbackVersion = 0;
let waveforms = {},
  recorder = null,
  micStream = null,
  recording = false,
  recordedURL = null;
let permissionPending = false,
  routeVersion = 0,
  recordingTimer = null;
const chunks = [];
const playIcon =
  '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2l13 8-13 8z"/></svg>';
const stopIcon =
  '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 3h4v14H4zm8 0h4v14h-4z"/></svg>';
const micIcon =
  '<svg viewBox="0 0 30 40" aria-hidden="true"><rect x="9" y="2" width="12" height="24" rx="6"/><path d="M4 18v4a11 11 0 0022 0v-4M15 33v5M8 38h14"/></svg>';
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const say = (text) => {
  $("#status").textContent = text;
};
const time = (n) =>
  `${Math.floor((n || 0) / 60)}:${String(Math.floor((n || 0) % 60)).padStart(2, "0")}`;
const art = (cls) =>
  `<figure class="artwork ${cls}"><img src="./assets/sky-and-fields.png" alt="" decoding="async"></figure>`;
function waveform(kind = "original") {
  const bars = waveforms[kind]?.bars || Array(90).fill(0.08);
  return `<svg viewBox="0 0 540 55" preserveAspectRatio="none" aria-hidden="true">${bars.map((v, i) => `<line x1="${i * 6 + 3}" x2="${i * 6 + 3}" y1="${27 - v * 23}" y2="${27 + v * 23}"/>`).join("")}</svg>`;
}
function player(kind = "original", compact = false) {
  const duration = waveforms[kind]?.duration || 0;
  if (compact)
    return `<button class="play" data-play="${kind}" aria-label="Play ${kind === "original" ? "sample meeting" : "example"}" aria-pressed="false">${playIcon}</button><span class="small muted">${kind === "original" ? "Sample meeting clip" : "Computer-voiced example"}</span>`;
  return `<div class="player"><button class="play" data-play="${kind}" aria-label="Play ${kind === "original" ? "sample meeting" : "example"}" aria-pressed="false">${playIcon}</button><div class="track" data-track="${kind}">${waveform(kind)}<div class="cursor"></div><input type="range" min="0" max="${duration || 20}" step="0.05" value="0" aria-label="Seek ${kind === "original" ? "sample meeting" : "example"}" data-seek="${kind}"></div><span class="time" data-time="${kind}">0:00 / ${time(duration)}</span></div>`;
}
function stopPlayback(except = null) {
  playbackVersion++;
  audio.pause();
  if (activePlayer?.isConnected) {
    activePlayer.innerHTML = activePlayer.dataset.idleHtml || playIcon;
    activePlayer.setAttribute("aria-pressed", "false");
    activePlayer.setAttribute(
      "aria-label",
      activePlayer.dataset.play === "example"
        ? "Play example"
        : "Play sample meeting",
    );
  }
  document.querySelectorAll("audio").forEach((a) => {
    if (a !== except) a.pause();
  });
  activePlayer = null;
}
async function play(kind, button) {
  if (state.quiet) {
    say("Quiet mode is on. The transcript stays visible.");
    return;
  }
  if (recording) {
    say("Stop your recording before playing audio.");
    return;
  }
  if (activePlayer === button && !audio.paused) {
    stopPlayback();
    return;
  }
  const same = playbackKey === kind;
  stopPlayback();
  if (!same) {
    audio.src = `./audio/${kind}.mp3`;
    playbackKey = kind;
  }
  if (audio.ended) audio.currentTime = 0;
  button.dataset.idleHtml ||= button.innerHTML;
  activePlayer = button;
  const version = playbackVersion;
  try {
    await audio.play();
    if (version !== playbackVersion) return;
    button.innerHTML = stopIcon;
    button.setAttribute("aria-pressed", "true");
    button.setAttribute("aria-label", "Pause playback");
  } catch {
    if (version === playbackVersion) {
      stopPlayback();
      say("Audio could not play. Read the transcript or try playback again.");
    }
  }
}
function updatePlayback() {
  const duration = Number.isFinite(audio.duration)
    ? audio.duration
    : waveforms[playbackKey]?.duration || 0;
  document
    .querySelectorAll(`[data-track="${playbackKey}"]`)
    .forEach((track) => {
      const ratio = duration ? audio.currentTime / duration : 0;
      track.querySelector(".cursor").style.left =
        `${Math.min(100, ratio * 100)}%`;
      track
        .querySelectorAll("line")
        .forEach((line, i) => line.classList.toggle("past", i / 90 < ratio));
      const range = track.querySelector("input");
      range.max = duration || 20;
      range.value = audio.currentTime;
      range.setAttribute(
        "aria-valuetext",
        `${time(audio.currentTime)} of ${time(duration)}`,
      );
    });
  document
    .querySelectorAll(`[data-time="${playbackKey}"]`)
    .forEach(
      (e) => (e.textContent = `${time(audio.currentTime)} / ${time(duration)}`),
    );
}
audio.addEventListener("timeupdate", updatePlayback);
audio.addEventListener("loadedmetadata", updatePlayback);
audio.addEventListener("ended", () => {
  stopPlayback();
  say("Playback finished.");
});
audio.addEventListener("error", () =>
  say("Sample audio is unavailable. You can continue using the transcript."),
);
function discardRetry() {
  clearTimeout(recordingTimer);
  if (recorder?.state === "recording") {
    recorder.onstop = null;
    recorder.stop();
  }
  micStream?.getTracks().forEach((t) => t.stop());
  micStream = null;
  recorder = null;
  recording = false;
  if (recordedURL) URL.revokeObjectURL(recordedURL);
  recordedURL = null;
  chunks.length = 0;
}
const scrollPositions = new Map();
const sectionNames = {
  home: "Today",
  recordings: "Recordings",
  learning: "Learning",
  progress: "Progress",
  connect: "Connect",
  settings: "Settings",
};
const backIcon =
  '<svg viewBox="0 0 12 20" aria-hidden="true"><path d="m9 2-7 8 7 8"/></svg>';
function currentSection() {
  if (state.screen === "review") return "Recordings";
  if (practiceScreens.has(state.screen) || state.screen === "complete")
    return state.practiceSection;
  return sectionNames[state.screen] || "Today";
}
function contextBack(target, label, accessibleLabel) {
  return `<div class="context-heading"><a class="context-back" href="#${target}" data-return="true" aria-label="${escape(accessibleLabel)}">${backIcon}</a><span>${escape(label)}</span></div>`;
}
function updateHeader() {
  const section = currentSection();
  $("#current-section").textContent = section;
  $("#index-section").textContent = section;
  $("#index-context").textContent =
    state.screen === "review" ||
    practiceScreens.has(state.screen) ||
    state.screen === "complete"
      ? state.practiceSection === "Learning" && state.screen !== "review"
        ? moments[state.moment].title
        : "Product standup"
      : "";
  const entries = [
    ["home", "Today", "Your level and next step"],
    ["recordings", "Recordings", "Meetings and practice"],
    ["learning", "Learning", "Your lessons"],
    ["progress", "Progress", "Your improvement"],
  ];
  $("#index-nav").innerHTML = entries
    .map(
      ([route, title, caption]) =>
        `<a href="#${route}" ${section === title ? 'aria-current="page"' : ""}><span class="index-name">${title}${section === title ? '<span class="index-current" aria-hidden="true"></span>' : ""}</span><span class="index-caption">${caption}</span></a>`,
    )
    .join("");
  document.querySelectorAll(".index-secondary a").forEach((a) => {
    if (sectionNames[a.hash.slice(1)] === section)
      a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}
function sectionPreview() {
  if (state.screen === "recordings")
    return `<section class="section-preview"><div class="section-intro"><h1>Your<br><em>recordings.</em></h1>${art("section-art")}</div><p class="section-note">Library preview · One sample meeting</p><label class="sr-only" for="recording-search">Search recordings</label><input id="recording-search" class="library-search" type="search" placeholder="Search recordings" value="${escape(state.recordingQuery)}"><div id="recording-results">${recordingResults()}</div></section>`;
  if (state.screen === "learning")
    return `<section class="section-preview"><div class="section-intro"><h1>Your next<br><em>small step.</em></h1>${art("section-art")}</div><p class="section-note">Sample lessons · A focused practice from your recordings</p><div class="section-list">${moments.map((m, i) => `<a href="#listen" data-lesson="${i}"><span><strong>${escape(m.title)}</strong><span class="small muted">${m.area} · Product standup${state.complete.has(i) ? " · Practised" : ""}</span></span><span class="row-disclosure" aria-hidden="true">›</span></a>`).join("")}</div></section>`;
  if (state.screen === "progress")
    return `<section class="section-preview"><div class="section-intro"><h1>Hear how far<br><em>you’ve come.</em></h1>${art("section-art")}</div><p class="section-note">Progress preview</p><div class="preview-copy"><h2>Evidence over time.</h2><p>Your meeting history will show how your speaking changes. This prototype has sample clips, so there is no personal trend to measure yet.</p><a class="primary" href="#home">Explore the sample level</a><a class="text-button" href="#recordings">Revisit a recording</a></div></section>`;
  if (state.screen === "connect")
    return `<section class="section-preview"><div class="section-intro"><h1>Let meetings<br><em>come to you.</em></h1>${art("section-art")}</div><p class="section-note">Connection preview · No device connected here</p><div class="preview-copy"><p>The desktop companion brings recordings from your calls into Talk. This mobile preview demonstrates navigation; it does not capture calls or change your connections.</p><a class="primary" href="#recordings">Explore sample recordings</a></div></section>`;
  return `<section class="section-preview"><div class="section-intro"><h1>Your space,<br><em>your choice.</em></h1>${art("section-art")}</div><p class="section-note">Preferences for this preview</p><div class="settings-line"><div><strong>Sound and guidance</strong><p class="small muted">Pause playback and read the visible transcript.</p></div><button id="settings-quiet" data-quiet class="secondary" aria-pressed="${state.quiet}">${state.quiet ? "Quiet mode" : "Sound on"}</button></div><div class="preview-copy"><h2>Your recordings stay yours.</h2><p>Microphone retries stay in browser memory and are discarded when you leave practice. Nothing is uploaded or scored.</p><button class="text-button" data-action="about">About this preview</button></div></section>`;
}
function recordingResults() {
  if (
    !"product standup sample meeting".includes(
      state.recordingQuery.trim().toLowerCase(),
    )
  )
    return '<p class="library-empty">No matching recordings. Try another word.</p>';
  return '<div class="section-list"><a href="#review"><span><strong>Product standup</strong><span class="small muted">Sample meeting · 2 moments to revisit</span></span><span class="row-disclosure" aria-hidden="true">›</span></a></div>';
}
function home() {
  return `<section class="home-heading"><span class="label">Speaking level</span><h1>Independent<span>speaker</span></h1></section><div class="home-composition"><div class="home-left"><div class="level-index" aria-label="Illustrative B1 position on the full A1 to C2 speaking scale">${levels.map(([code, label]) => `<button class="level-row ${code === "B1" ? "current" : ""}" data-level="${code}" aria-label="${code}${code === "B1" ? ", current illustrative level" : ""}"><span class="category">${label}</span><span class="code">${code}${code === "B1" ? '<span class="current-label">Current level</span>' : ""}</span></button>`).join("")}</div></div>${art("home-art")}</div><div class="home-bottom"><div><strong>Clear on familiar ground.</strong><p class="muted">New discussions take more effort.</p><a class="primary" href="#listen">Practise next</a><p class="note">Illustrative estimate. Your real level is unchanged.</p>${state.complete.size ? `<p class="completed-note">✓ ${state.complete.size} sample ${state.complete.size === 1 ? "moment" : "moments"} practised</p>` : ""}</div><aside class="meeting-peek"><span class="small muted">From your meetings</span><p><strong>Product team standup</strong></p><span class="small muted">2 moments to revisit · Computer-voiced sample</span><a class="text-button" href="#review">Explore the meeting</a></aside></div>`;
}
function review() {
  const m = moments[state.moment];
  return `<div class="review-title"><div>${contextBack(state.reviewParent, "Product standup · Sample meeting", `Back to ${sectionNames[state.reviewParent] || "Recordings"}`)}<h1>A moment worth<br><em>another listen.</em></h1></div>${art("review-art")}</div><div class="review-layout"><button id="moment-chooser" class="moment-chooser" data-action="choose-moment" aria-haspopup="dialog" aria-controls="moments-dialog"><span><span class="chooser-position">Moment ${state.moment + 1} of ${moments.length}</span><strong>${m.title}</strong><span class="chooser-meta">${m.time} · ${m.area}</span></span><svg viewBox="0 0 20 12" aria-hidden="true"><path d="m2 2 8 8 8-8"/></svg></button><section><div class="context"><span class="muted">Your teammate asked</span><p>${m.question}</p></div><p class="quote context-rule">${m.excerpt}</p>${player()}<p class="player-caption">Full sample clip · Synthetic voice</p><details style="margin-top:22px"><summary class="small muted">Read the full clip</summary><p class="small" style="margin-top:12px">${transcript}</p></details><p class="small muted" style="margin-top:22px">${m.positive}</p><div class="review-actions"><a class="primary" href="#listen">Practise this moment</a><button class="text-button" data-action="next-moment">Next moment</button></div><p class="note">${state.moment + 1} of ${moments.length} moments · Excerpts share one sample clip.</p></section></div>`;
}
function title(first, second = "") {
  return `<div class="practice-title"><h1>${first}${second ? `<br><span>${second}</span>` : ""}</h1>${art("practice-art")}</div>`;
}
function practice() {
  const m = moments[state.moment];
  const stage = ["listen", "change"].includes(state.screen)
    ? state.screen
    : "retry";
  const header = `<div class="practice"><div class="stages" aria-label="Practice stages">${["listen", "change", "retry"].map((s, i) => `<span class="stage ${stage === s ? "active" : ""}" ${stage === s ? 'aria-current="step"' : ""}>${["Listen", "Change", "Retry"][i]}</span>`).join("")}</div>${contextBack(state.practiceParent, state.practiceSection === "Learning" ? `${moments[state.moment].title} · Lesson` : "Product standup · Sample meeting", state.practiceParent === "review" ? "Back to meeting" : `Back to ${sectionNames[state.practiceParent] || "Learning"}`)}`;
  let content = "";
  if (state.screen === "listen")
    content = `${title("A moment worth", "another listen.")}<div class="exercise-body"><div class="context"><span class="muted">Your teammate asked</span><p>${m.question}</p></div><p class="quote context-rule">${m.excerpt}</p>${player()}<p class="player-caption">Full clip · Computer-voiced sample</p><p style="margin-top:26px">What would you change?</p><div class="practice-actions"><a href="#change" class="primary">Try a change</a><button class="text-button" data-action="replay">Hear it again</button></div><p class="note">${state.moment + 1} of 2 moments</p></div>`;
  if (state.screen === "change")
    content = `${title("One small", "change.")}<div class="exercise-body"><p class="quote">${m.before} <span class="blank">${state.selected ? escape(state.selected) : '<span class="sr-only">Missing word</span>'}</span> ${m.after}</p><div class="choices" role="group" aria-label="Choose a correction">${m.choices.map((c) => `<button class="choice" data-choice="${escape(c)}" aria-pressed="${state.selected === c}">${c}${state.selected === c ? ' <span aria-hidden="true">✓</span>' : ""}</button>`).join("")}</div><p class="hint" id="choice-hint" role="status">${state.selected ? (state.selected === m.answer ? "That works. " + m.why : "Try another choice, or open the explanation below.") : m.hint}</p><button class="secondary" data-play="original" aria-label="Play sample meeting" aria-pressed="false">${playIcon.replace("<svg", '<svg width="15" height="15"')} Hear the moment</button><div class="practice-actions"><button class="primary" data-action="to-retry" ${state.selected === m.answer ? "" : "disabled"}>Say it again</button><button class="text-button" data-action="why">${state.hint ? "Hide explanation" : "Show me why"}</button></div>${state.hint ? `<p class="small muted" style="margin-top:18px">${m.why}</p>` : ""}</div>`;
  if (state.screen === "retry")
    content = `${title("Make it yours.")}<div class="exercise-body"><p class="quote">${m.fixed}</p><div class="mic-row"><button class="mic" id="record-button" data-action="record" aria-label="Record your retry">${micIcon}</button><div class="mic-copy"><strong id="record-label">${recordedURL ? "Your retry is ready" : "Record your retry"}</strong><p class="small muted" id="record-note">${recordedURL ? "Listen below or record again." : "Tap to start · Up to 60 seconds"}</p></div></div><div id="record-feedback" class="small" role="status"></div><div class="comparison"><div class="audio-row"><span>Your retry</span><div id="retry-audio" style="grid-column:2 / -1">${recordedURL ? `<audio class="local-audio" controls src="${recordedURL}" aria-label="Your local retry"></audio>` : '<span class="small muted">Record first</span>'}</div></div><div class="audio-row"><span>Example</span>${player("example", true)}</div></div><div class="practice-actions"><button class="primary" id="compare-button" data-action="compare" ${recordedURL ? "" : "disabled"}>Compare my retry</button><button class="text-button" data-action="skip">Can’t speak now</button></div>${recordedURL ? '<button class="text-button" data-action="delete-retry">Delete my retry</button>' : ""}<p class="disclaimer">Local recording only. Nothing is uploaded or scored. Leaving practice discards your retry.</p></div>`;
  if (state.screen === "compare")
    content = `${title(recordedURL ? "Listen for the change." : "Hear the example.")}<div class="exercise-body"><p class="quote">${m.fixed}</p><div class="comparison"><div class="audio-row"><span>Your retry</span>${recordedURL ? `<audio class="local-audio" controls src="${recordedURL}" aria-label="Your local retry"></audio>` : '<span class="small muted" style="grid-column:2 / -1">Speaking skipped</span>'}</div><div class="audio-row"><span>Example</span>${player("example", true)}</div></div><p class="hint">${m.why}</p><div class="practice-actions"><button class="primary" data-action="finish">Finish practice</button><a class="text-button" href="#retry">Try again</a></div><p class="disclaimer">Compare by listening. This prototype does not evaluate your recording or award a score.</p></div>`;
  return header + content + "</div>";
}
function completed() {
  return `<section class="complete">${contextBack(state.practiceParent, state.practiceSection === "Learning" ? `${moments[state.moment].title} · Lesson` : "Product standup", state.practiceParent === "review" ? "Back to meeting" : "Back to your practice source")}${art("")}<span class="completion-mark">✓ Sample practice complete</span><h1>A small change.<br>A clearer thought.</h1><p class="quote">${moments[state.moment].fixed}</p><p class="muted">Try it in your next conversation. Your level stays based on evidence from your meetings.</p><div class="practice-actions"><button class="primary" data-action="next-practice">Try another moment</button><a href="#home" class="text-button">Back to your level</a></div><p class="note">Preview session only. No profile or recording was saved.</p></section>`;
}
function render(focus = false) {
  stopPlayback();
  main.innerHTML =
    sectionNames[state.screen] && state.screen !== "home"
      ? sectionPreview()
      : state.screen === "home"
        ? home()
        : state.screen === "review"
          ? review()
          : state.screen === "complete"
            ? completed()
            : practice();
  updateHeader();
  document.title = `Talk · ${currentSection()} · Preview`;
  if (focus) main.focus({ preventScroll: true });
}
let returnNavigation = false;
let hasRouted = false;
function route() {
  const requested = location.hash.slice(1) || "home";
  const next = routes.has(requested) ? requested : "home";
  const previous = state.screen;
  scrollPositions.set(previous, window.scrollY);
  if (hasRouted && next === "review" && sectionNames[previous])
    state.reviewParent = previous;
  if (
    hasRouted &&
    practiceScreens.has(next) &&
    !practiceScreens.has(previous) &&
    previous !== "complete"
  ) {
    state.practiceParent = ["review", "learning", "home"].includes(previous)
      ? previous
      : "learning";
    state.practiceSection = previous === "review" ? "Recordings" : "Learning";
  }
  routeVersion++;
  if (!practiceScreens.has(next) || recording || permissionPending)
    discardRetry();
  permissionPending = false;
  state.screen = next;
  if (next === "change" && previous !== "retry" && previous !== "compare") {
    state.selected = "";
    state.hint = false;
  }
  $("#menu").close();
  $("#moments-dialog").close();
  render(true);
  window.scrollTo({
    top: returnNavigation ? scrollPositions.get(next) || 0 : 0,
    behavior: "instant",
  });
  returnNavigation = false;
  hasRouted = true;
}
async function record() {
  stopPlayback();
  const button = $("#record-button");
  if (recording) {
    clearTimeout(recordingTimer);
    recorder.stop();
    micStream?.getTracks().forEach((t) => t.stop());
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    $("#record-feedback").textContent =
      "Recording is unavailable in this browser. Continue with the example.";
    return;
  }
  const version = routeVersion;
  permissionPending = true;
  button.disabled = true;
  $("#record-note").textContent = "Allow microphone access to continue.";
  let input;
  try {
    input = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (version !== routeVersion || state.screen !== "retry") {
      input.getTracks().forEach((t) => t.stop());
      return;
    }
    discardRetry();
    micStream = input;
    recorder = new MediaRecorder(input);
    chunks.length = 0;
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onstop = () => {
      clearTimeout(recordingTimer);
      micStream?.getTracks().forEach((t) => t.stop());
      micStream = null;
      recording = false;
      const blob = new Blob(chunks, { type: recorder.mimeType });
      if (version !== routeVersion || state.screen !== "retry") return;
      if (!blob.size) {
        render();
        $("#record-feedback").textContent =
          "No audio was captured. Try again or use the example.";
        return;
      }
      recordedURL = URL.createObjectURL(blob);
      render();
      say("Your retry is ready for local playback.");
    };
    recorder.start();
    recording = true;
    button.disabled = false;
    button.classList.add("recording");
    button.setAttribute("aria-label", "Stop recording");
    button.innerHTML =
      '<span aria-hidden="true" style="font-size:26px">■</span>';
    $("#record-label").textContent = "Your turn.";
    $("#record-note").textContent = "Recording · Tap to stop";
    $("#compare-button").disabled = true;
    recordingTimer = setTimeout(() => {
      if (recorder?.state === "recording") {
        recorder.stop();
        micStream?.getTracks().forEach((t) => t.stop());
      }
    }, 60000);
    say("Recording started. Tap stop when you finish.");
  } catch {
    input?.getTracks().forEach((t) => t.stop());
    if (version === routeVersion && state.screen === "retry") {
      button.disabled = false;
      $("#record-feedback").textContent =
        "Microphone unavailable or permission declined. You can still continue with the example.";
      $("#record-note").textContent = "Try again or skip speaking.";
      say("Microphone unavailable. You can use the example instead.");
    }
  } finally {
    if (version === routeVersion) permissionPending = false;
  }
}
function showLevel(code) {
  const descriptions = {
    A1: "Use familiar words and short phrases, with support.",
    A2: "Handle simple, routine conversations about familiar things.",
    B1: "Explain familiar ideas and keep a conversation going. New discussions take more effort.",
    B2: "Discuss a wider range of subjects and explain your views in more detail.",
    C1: "Handle complex discussion with flexible, well-structured speech.",
    C2: "Express nuanced ideas precisely across demanding situations.",
  };
  const info = $("#info");
  $("#info-title").textContent =
    `${code} · ${code === "B1" ? "Your sample level" : "Explore the range"}`;
  $("#info")
    .querySelectorAll("p")
    .forEach((p) => p.remove());
  info.insertAdjacentHTML(
    "beforeend",
    `<p>${descriptions[code]}</p><p class="small muted">Plain-language illustration inspired by CEFR. This preview is not a certified assessment and does not estimate your actual level.</p>`,
  );
  info.showModal();
}
function renderMomentOptions(query = "") {
  const term = query.trim().toLocaleLowerCase();
  const matches = moments
    .map((moment, index) => ({ moment, index }))
    .filter(({ moment }) =>
      `${moment.title} ${moment.area} ${moment.time}`
        .toLocaleLowerCase()
        .includes(term),
    );
  $("#moment-results").textContent =
    `${matches.length} ${matches.length === 1 ? "moment" : "moments"}${term ? " found" : " in this meeting"}`;
  $("#moment-options").innerHTML = matches.length
    ? matches
        .map(
          ({ moment: m, index: i }) =>
            `<button class="sheet-option" data-moment="${i}" aria-pressed="${i === state.moment}"><span><span class="small muted">${m.time} · ${m.area}</span><strong>${escape(m.title)}</strong><span class="small muted">${state.complete.has(i) ? "Practised" : "Ready to revisit"}</span></span><span class="sheet-selection" aria-hidden="true">${i === state.moment ? "✓" : ""}</span></button>`,
        )
        .join("")
    : '<p class="sheet-empty">No matching moments. Try another word.</p>';
}
function openMomentChooser() {
  stopPlayback();
  $("#moment-search").value = "";
  renderMomentOptions();
  $("#moments-dialog").showModal();
  const selected = $("#moment-options [aria-pressed=true]");
  selected?.focus({ preventScroll: true });
  selected?.scrollIntoView({ block: "nearest" });
}
const originalInfo = $("#info").innerHTML;
document.addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (link) {
    returnNavigation = link.hasAttribute("data-return");
    if (link.dataset.lesson !== undefined) {
      discardRetry();
      state.moment = Number(link.dataset.lesson);
      state.selected = "";
      state.hint = false;
    }
    if (
      link.hash === location.hash ||
      (!location.hash && link.hash === "#home")
    ) {
      $("#menu").close();
      if (link.closest("#menu")) main.focus({ preventScroll: true });
    }
    return;
  }
  const b = event.target.closest("button");
  if (!b || b.disabled) return;
  if (b.dataset.close) {
    $("#" + b.dataset.close).close();
    return;
  }
  if (b.id === "menu-button") {
    stopPlayback();
    $("#menu").showModal();
    return;
  }
  if (b.hasAttribute("data-quiet")) {
    state.quiet = !state.quiet;
    stopPlayback();
    document.querySelectorAll("[data-quiet]").forEach((control) => {
      control.textContent = state.quiet ? "Quiet mode" : "Sound on";
      control.setAttribute("aria-pressed", String(state.quiet));
    });
    say(
      state.quiet
        ? "Quiet mode on. Audio is paused; transcripts remain visible."
        : "Sound on. Tap play when you want to listen.",
    );
    return;
  }
  if (b.dataset.level) {
    stopPlayback();
    showLevel(b.dataset.level);
    return;
  }
  if (b.dataset.play) {
    play(b.dataset.play, b);
    return;
  }
  if (b.dataset.moment !== undefined) {
    const index = Number(b.dataset.moment);
    if (!Number.isInteger(index) || !moments[index]) return;
    $("#moments-dialog").close();
    discardRetry();
    state.moment = index;
    state.selected = "";
    state.hint = false;
    render();
    $("#moment-chooser")?.focus({ preventScroll: true });
    say(`Moment ${index + 1} selected: ${moments[index].title}`);
    return;
  }
  if (b.dataset.choice) {
    state.selected = b.dataset.choice;
    render();
    main
      .querySelector(`[data-choice="${CSS.escape(state.selected)}"]`)
      ?.focus({ preventScroll: true });
    return;
  }
  switch (b.dataset.action) {
    case "choose-moment":
      openMomentChooser();
      break;
    case "about":
      stopPlayback();
      $("#info").innerHTML = originalInfo;
      $("#info").showModal();
      break;
    case "next-moment":
      discardRetry();
      state.moment = (state.moment + 1) % moments.length;
      render();
      break;
    case "replay":
      play("original", main.querySelector('[data-play="original"]'));
      break;
    case "why":
      state.hint = !state.hint;
      render();
      break;
    case "to-retry":
      if (state.selected === moments[state.moment].answer)
        location.hash = "retry";
      break;
    case "record":
      record();
      break;
    case "delete-retry":
      discardRetry();
      render();
      say("Your local retry was deleted.");
      break;
    case "compare":
      if (recordedURL && !recording) location.hash = "compare";
      break;
    case "skip":
      discardRetry();
      location.hash = "compare";
      break;
    case "finish":
      state.complete.add(state.moment);
      location.hash = "complete";
      break;
    case "next-practice":
      discardRetry();
      state.moment = (state.moment + 1) % moments.length;
      location.hash = "listen";
      break;
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "recording-search") {
    state.recordingQuery = e.target.value;
    $("#recording-results").innerHTML = recordingResults();
    return;
  }
  if (e.target.id === "moment-search") {
    renderMomentOptions(e.target.value);
    return;
  }
  if (!e.target.matches("[data-seek]")) return;
  const kind = e.target.dataset.seek;
  if (playbackKey !== kind) {
    stopPlayback();
    playbackKey = kind;
    audio.src = `./audio/${kind}.mp3`;
  }
  const seek = Number(e.target.value);
  if (audio.readyState >= 1) {
    audio.currentTime = seek;
    updatePlayback();
  } else
    audio.addEventListener(
      "loadedmetadata",
      () => {
        if (playbackKey === kind) {
          audio.currentTime = seek;
          updatePlayback();
        }
      },
      { once: true },
    );
});
document.addEventListener(
  "play",
  (e) => {
    if (e.target.tagName === "AUDIO") {
      if (state.quiet || recording) {
        e.target.pause();
        say(
          state.quiet
            ? "Quiet mode is on."
            : "Stop recording before playing audio.",
        );
      } else {
        stopPlayback(e.target);
      }
    }
  },
  true,
);
window.addEventListener("hashchange", route);
window.addEventListener("pagehide", () => {
  routeVersion++;
  stopPlayback();
  discardRetry();
});
fetch("./audio/waveforms.json")
  .then((r) => {
    if (!r.ok) throw Error("Waveform unavailable");
    return r.json();
  })
  .then((data) => {
    waveforms = data;
    document.querySelectorAll("[data-track]").forEach((track) => {
      track.querySelector("svg").outerHTML = waveform(track.dataset.track);
      const input = track.querySelector("input");
      input.max = waveforms[track.dataset.track]?.duration || 20;
    });
    document.querySelectorAll("[data-time]").forEach((e) => {
      const kind = e.dataset.time;
      e.textContent = `0:00 / ${time(waveforms[kind]?.duration)}`;
    });
  })
  .catch(() =>
    say("Waveform preview unavailable. Audio playback is still available."),
  );
route();
