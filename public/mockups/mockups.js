/* Standalone design prototypes. No analysis requests or production data access. */
"use strict";
const $ = (selector) => document.querySelector(selector);
const main = $("#main");
const dialog = $("#info-dialog");
const state = {
  direction: "replay",
  screen: "home",
  moment: 0,
  step: 0,
  quiet: false,
  revealed: false,
  chosen: "",
  recording: false,
};
const moments = [
  {
    time: "02:14",
    title: "Make the subject agree",
    label: "Grammar",
    text: "The results was better than last week.",
    target: "was",
    fixed: "The results were better than last week.",
    cue: "More than one result. What changes?",
    explanation: "“Results” is plural, so use “were”.",
    context: "How did the new onboarding flow perform?",
    win: "You led with the result. Easy to follow.",
  },
  {
    time: "08:32",
    title: "Land the main point",
    label: "Clarity",
    text: "It is kind of maybe a little bit slower.",
    target: "maybe",
    fixed: "The upload is slower. We are investigating.",
    cue: "What should your teammate remember?",
    explanation: "Name the issue, then say what happens next.",
    context: "What is blocking the release?",
    win: "You noticed the blocker before the release.",
  },
  {
    time: "14:06",
    title: "Give the next step",
    label: "Answering",
    text: "Yes, we talked about that yesterday.",
    target: "yesterday.",
    fixed: "I will send the revised timeline this afternoon.",
    cue: "They asked for an action. What will you do?",
    explanation: "Answer with an action and a time.",
    context: "When can you send the revised timeline?",
    win: "You acknowledged the question directly.",
  },
];
const levels = [
  ["A1", "Start a conversation", "Introduce yourself with a little help.", "○"],
  [
    "A2",
    "Connect with colleagues",
    "Make small talk and share simple information.",
    "✓",
  ],
  [
    "B1",
    "Explain your work",
    "Give updates and explain familiar projects.",
    "◎",
  ],
  [
    "B2",
    "Present your ideas",
    "Make a proposal and handle follow-up questions.",
    "◇",
  ],
  [
    "C1",
    "Lead the discussion",
    "Guide a meeting and handle unexpected questions.",
    "✦",
  ],
  [
    "C2",
    "Navigate nuance",
    "Express subtle ideas flexibly across situations.",
    "✧",
  ],
];
let recorder = null,
  stream = null,
  audioURL = null,
  recordedBlob = null,
  speechTimer = null,
  playbackToken = 0,
  fallbackTimer = null,
  activePlaybackButton = null;
let chunks = [];
const escapeHTML = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const announce = (text) => {
  $("#announcement").textContent = text;
};
function stopSpeech() {
  playbackToken++;
  clearInterval(speechTimer);
  clearTimeout(fallbackTimer);
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  if (activePlaybackButton?.isConnected) {
    activePlaybackButton.textContent =
      activePlaybackButton.dataset.originalLabel;
    activePlaybackButton.setAttribute("aria-pressed", "false");
  }
  activePlaybackButton = null;
  document
    .querySelectorAll(".spoken")
    .forEach((w) => w.classList.remove("spoken"));
}
function discardRecording() {
  if (recorder?.state === "recording") {
    recorder.onstop = null;
    recorder.stop();
  }
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  recorder = null;
  if (audioURL) URL.revokeObjectURL(audioURL);
  audioURL = null;
  recordedBlob = null;
  state.recording = false;
}
function speak(text, button, wordSelector) {
  const wasActive = activePlaybackButton === button;
  stopSpeech();
  if (wasActive) return;
  if (state.quiet) {
    announce("Quiet mode is on. The words are shown on screen.");
    return;
  }
  if (!("speechSynthesis" in window)) {
    announce(
      "Voice playback is unavailable in this browser. Read the visible example instead.",
    );
    return;
  }
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  utterance.rate = 0.88;
  const token = playbackToken;
  const words = wordSelector
    ? [...document.querySelectorAll(wordSelector)]
    : [];
  const finish = () => {
    if (token === playbackToken) stopSpeech();
  };
  let started = false;
  utterance.onstart = () => {
    started = true;
    if (token !== playbackToken) return;
    clearTimeout(fallbackTimer);
    if (words.length) {
      let position = 0;
      speechTimer = setInterval(() => {
        words.forEach((w) => w.classList.remove("spoken"));
        words[position]?.classList.add("spoken");
        position++;
        if (position >= words.length) clearInterval(speechTimer);
      }, 390);
    }
  };
  utterance.onend = finish;
  utterance.onerror = () => {
    if (token === playbackToken) {
      finish();
      announce(
        "Voice playback is unavailable. The full example is visible on screen.",
      );
    }
  };
  button.dataset.originalLabel = button.textContent;
  button.textContent = "■ Stop";
  button.setAttribute("aria-pressed", "true");
  activePlaybackButton = button;
  window.speechSynthesis.speak(utterance);
  fallbackTimer = setTimeout(() => {
    if (!started && token === playbackToken) {
      finish();
      announce(
        "Voice playback did not start. Use the visible transcript or try another browser.",
      );
    }
  }, 6000);
}
function wave(selected = 0, interactive = true) {
  const bars = Array.from({ length: 90 }, (_, i) => {
    const h = 12 + Math.abs(Math.sin(i * 1.72) * Math.cos(i * 0.27)) * 80;
    const x = i * 7 + 5;
    const cls =
      Math.abs(i - [17, 47, 74][selected]) < 5
        ? "selected"
        : i < 25
          ? "accent"
          : "";
    return `<line class="${cls}" x1="${x}" x2="${x}" y1="${(105 - h) / 2}" y2="${(105 + h) / 2}"/>`;
  }).join("");
  return `<div class="wave-wrap"><svg class="wave" viewBox="0 0 640 105" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>${interactive ? moments.map((m, i) => `<button class="wave-mark" style="left:${[20, 53, 83][i]}%" data-moment="${i}" aria-label="Moment ${i + 1}: ${m.title}" aria-pressed="${selected === i}">${i + 1}</button>`).join("") : ""}<div class="timeline-labels"><span>0:00</span><span>Sample meeting timeline</span><span>18:42</span></div></div>`;
}
function levelCompact() {
  return `<button class="level-compact" data-action="levels"><div class="small muted">Your speaking range <span aria-hidden="true">↗</span></div><strong>Independent speaker</strong><div class="mini-scale" aria-hidden="true">${"<i></i>".repeat(6)}</div><span class="small muted">Explore your level and what’s next</span></button>`;
}
function levelLine() {
  return `<div class="full-scale" aria-label="Illustrative B1 position on a six-level scale">${levels.map(() => "<span></span>").join("")}</div><div class="scale-labels"><span>Starting out</span><span>Independent</span><span>Proficient</span></div>`;
}
function upload() {
  return `<div class="upload-link"><div><strong>Bring a meeting with you</strong><p class="small muted">Video or audio. Preview the upload experience.</p></div><button class="secondary" data-action="upload">Choose a recording</button></div>`;
}
function loopVisual() {
  return `<div class="loop-visual" aria-hidden="true">${"<span></span>".repeat(9)}</div>`;
}
function renderHome() {
  if (state.direction === "climb")
    return `<div class="climb-layout"><div class="climb-copy"><div class="eyeline">A little clearer, every day</div><h1>Your next step is within reach.</h1><p class="muted">You can explain your work.<br>Next, make your ideas stand out.</p><button class="secondary" data-action="levels">See the whole journey</button><div class="climb-today"><span class="pill positive">✓ A win from your last meeting</span><h3>Your update had a clear main point.</h3><button class="primary" data-action="start">Take today’s step <span class="small">5 min</span></button><p class="small muted" style="margin-top:12px">Listen, notice, try again.</p></div></div><div class="ladder" aria-label="Illustrative workplace speaking milestones">${levels
      .slice(1, 6)
      .reverse()
      .map(
        (l) =>
          `<button class="step ${l[0] === "B1" ? "current" : l[0] === "A2" ? "done" : ""}" data-action="levels"><span class="level-code">${l[0]}</span><span>${l[0] === "B1" ? '<span class="small">You are here</span>' : ""}<strong>${l[1]}</strong><span class="small">${l[0] === "B2" ? "Your next milestone" : l[2]}</span></span><span class="step-icon" aria-hidden="true">${l[3]}</span></button>`,
      )
      .join("")}</div></div>${upload()}`;
  if (state.direction === "coach")
    return `<div class="coach-home"><div class="eyeline" style="justify-content:center">A few minutes, just for you</div><h1>Let’s find your clearer voice.</h1><p class="muted">One moment from your meeting.<br>One small thing to make it better.</p><div class="voice-orbit" aria-hidden="true"><div class="voice-core">${"<i></i>".repeat(5)}</div><span class="orbit-caption">Your space to practise</span></div><button class="primary" data-action="start">▷ Start my guided session <span class="small">5 min</span></button><div class="coach-steps"><span>◉ Listen</span><span>◇ Notice</span><span>♬ Try again</span></div><button class="text-button" data-screen="review">I’d rather explore my meeting</button><div class="coach-level"><div class="row spread"><strong>Independent speaker</strong><button class="text-button" data-action="levels">See my range</button></div>${levelLine()}</div></div>${upload()}`;
  const m = moments[state.moment];
  return `<div class="intro"><div><div class="eyeline">Your voice. A little clearer.</div><h1>Good work starts<br>with being heard.</h1><p class="muted">Your last meeting has 3 moments worth a second listen.</p></div>${levelCompact()}</div><div class="studio-layout"><section class="meeting-panel" aria-label="Sample meeting"><div class="meeting-heading"><div><span class="small muted">Yesterday, 9:30 am</span><h2>Product team standup</h2><span class="small muted">18 minutes · 3 coaching moments</span></div><span class="pill positive">Ready to explore</span></div>${wave(state.moment)}<div class="moment-inline"><button class="icon-button" data-action="play" aria-label="Play sample reenactment">▷</button><div><p>${escapeHTML(m.text)}</p><div class="small">${m.time} · ${m.label} · Sample reenactment</div></div></div><div style="margin-top:20px"><button class="text-button" data-screen="review">Open this moment</button></div></section><aside class="today-card"><div><span class="small">Today’s practice</span><h2>Small changes.<br>Clearer ideas.</h2><p class="muted small">Three moments. One useful habit.</p></div>${loopVisual()}<button class="primary" data-action="start">Start my 5 minutes</button></aside></div><div class="wins"><div class="win"><span class="win-icon" aria-hidden="true">✓</span><div><strong>You got to the point.</strong><p class="small muted">Your opening made the result easy to follow.</p></div></div><div class="win"><span class="win-icon" aria-hidden="true">◷</span><div><strong>Your pace felt comfortable.</strong><p class="small muted">Keep leaving space between your ideas.</p></div></div></div>${upload()}`;
}
function renderReview() {
  const m = moments[state.moment];
  return `<button class="back" data-screen="home">‹ Back to today</button><div class="page-heading"><div><span class="eyeline">Product team standup · Sample meeting</span><h1>A moment to build on.</h1></div><button class="secondary" data-action="levels">My speaking range</button></div><div class="review-layout"><aside class="moment-list" aria-label="Meeting moments">${moments.map((m, i) => `<button class="moment-choice" data-moment="${i}" aria-pressed="${state.moment === i}"><span class="badge">${i + 1}</span><span><span class="small muted">${m.time} · ${m.label}</span><strong>${m.title}</strong></span></button>`).join("")}</aside><section class="review-player"><span class="pill positive">✓ ${m.win}</span><div class="context"><span class="small muted">Your teammate asked</span><p>${m.context}</p></div><div class="quote" id="review-quote">${m.text
    .split(" ")
    .map(
      (w) =>
        `<span data-word>${state.revealed && w === m.target ? `<mark>${escapeHTML(w)}</mark>` : escapeHTML(w)}</span>`,
    )
    .join(
      " ",
    )}</div><div class="player-actions"><button class="primary" data-action="play-review">▷ Play example</button><span class="small muted">Sample voice reenactment</span></div>${wave(state.moment, false)}${state.revealed ? `<div class="coach-tip"><h3>${m.title}</h3><p>${m.explanation}</p><p style="margin-top:10px"><strong>Try:</strong> ${m.fixed}</p><button class="text-button" data-action="hear-model">Hear the example</button></div>` : `<div class="coach-tip"><h3>Can you spot a small change?</h3><p>${m.cue}</p><button class="text-button" data-action="reveal">Show me a hint</button></div>`}<div class="review-bottom"><span class="small muted">${state.moment + 1} of 3 moments</span><button class="primary" data-action="start">Practise this moment</button><button class="text-button" data-action="next-moment">Next moment</button></div></section></div>`;
}
function coachGuidance() {
  return [
    "Let’s listen to one moment from your meeting. Play the example, then notice what you would change.",
    "Look for one small change. You can ask for a hint any time.",
    "Your turn. Say the clearer version, or use the sample if you cannot speak right now.",
    "Compare the two versions. Notice how the change makes the message easier to follow.",
    "One small step, complete. Try that phrase in your next conversation.",
  ][state.step];
}
function hearCoach() {
  const button = document.querySelector("[data-action=hear-coach]");
  if (button && !state.quiet) speak(coachGuidance(), button);
}
function renderLesson() {
  const m = moments[state.moment];
  let content = "";
  if (state.step === 0)
    content = `<span class="pill">◉ Listen</span><h2>Hear the moment again.</h2><p class="muted">From your product standup. What could be clearer?</p><div class="quote" id="lesson-quote">${m.text
      .split(" ")
      .map((w) => `<span data-word>${escapeHTML(w)}</span>`)
      .join(
        " ",
      )}</div><div class="exercise-actions"><button class="primary" data-action="play-lesson">▷ Play example</button><button class="secondary" data-action="advance">${state.quiet ? "I’ve read it" : "I’m ready"}</button></div><p class="small muted" style="margin-top:18px">Sample reenactment, not an actual meeting recording.</p>`;
  if (state.step === 1)
    content = `<span class="pill">◇ Notice</span><h2>${state.moment === 0 ? "Tap the word you’d change." : "Choose the clearer answer."}</h2><p class="muted">${m.cue}</p>${
      state.moment === 0
        ? `<div class="big-word">${m.text
            .split(" ")
            .map(
              (w) =>
                `<button data-choice="${escapeHTML(w)}" class="${state.chosen === w ? "selected" : ""}">${escapeHTML(w)}</button>`,
            )
            .join(" ")}</div>`
        : `<div class="stack" style="margin-top:28px"><button class="secondary" data-choice="original">${m.text}</button><button class="secondary" data-choice="fixed">${m.fixed}</button></div>`
    }<p id="choice-feedback" class="feedback" role="status">${state.chosen ? (state.chosen === (state.moment === 0 ? "was" : "fixed") ? `That’s it. ${m.explanation}` : "Try another. Or ask for a hint below.") : ""}</p><div class="exercise-actions"><button class="text-button" data-action="hint">Give me a hint</button><button class="primary" data-action="advance" ${state.chosen === (state.moment === 0 ? "was" : "fixed") ? "" : "disabled"}>Try saying it</button></div>`;
  if (state.step === 2)
    content = `<span class="pill">♬ Your turn</span><h2>Say it in your own voice.</h2><p class="muted">${m.explanation}</p><div class="big-word">${m.fixed}</div><div class="exercise-actions"><button class="primary" id="record-button" data-action="record">● Record a retry</button><button class="secondary" data-action="advance">Try the sample instead</button></div><div id="record-result"></div><p class="small muted" style="margin-top:20px">Optional. Recording stays in this browser and is discarded when you leave practice. This prototype does not score speech.</p>`;
  if (state.step === 3)
    content = `<span class="pill">⇄ Compare</span><h2>Hear the difference.</h2><p class="muted">${m.explanation}</p><div class="compare"><div><span class="small muted">${audioURL ? "Your local retry" : "Original sample"}</span><p style="margin-top:12px">${audioURL ? "Listen to what you just said." : m.text}</p>${audioURL ? `<audio class="record-preview" controls src="${audioURL}"></audio>` : '<button class="icon-button" data-action="play" aria-label="Play original sample">▷</button>'}</div><div><span class="small muted">Clearer example</span><p style="margin-top:12px">${m.fixed}</p><button class="icon-button" data-action="hear-model" aria-label="Play clearer example">▷</button></div></div><span class="pill positive">Example feedback: a clearer, more direct answer</span><p class="small muted" style="margin-top:12px">Illustrative feedback only. Your recording has not been analysed.</p><div class="exercise-actions"><button class="primary" data-action="advance">Finish this practice</button><button class="text-button" data-action="retry">Try again</button></div>`;
  if (state.step === 4)
    content = `<div class="complete"><div class="complete-graphic" aria-hidden="true"><span>◉</span><span>◇</span><span>✓</span></div><span class="pill positive">One moment, practised</span><h2>A small change you can use today.</h2><p class="muted">${m.fixed}</p><p class="small muted">In the full experience, this phrase could return for a short review. Your level stays based on meeting evidence.</p><div class="exercise-actions"><button class="primary" data-action="next-practice">Try another moment</button><button class="secondary" data-screen="home">Back to today</button></div><p class="small muted">Prototype complete. Nothing was saved to your profile.</p></div>`;
  return `<div class="practice-wrap"><button class="back" data-screen="home">‹ Back to today</button><div class="row spread"><span class="small muted">${state.direction === "coach" ? "Your guided session" : "Your daily practice"}</span><span class="small muted">${Math.min(state.step + 1, 5)} of 5</span></div><div class="practice-progress" aria-label="Step ${state.step + 1} of 5">${Array.from({ length: 5 }, (_, i) => `<span class="${i <= state.step ? "active" : ""}"></span>`).join("")}</div><section class="exercise">${state.direction === "coach" ? '<div class="row spread" style="margin-bottom:20px"><span class="small muted">Voice guidance · Captions below</span><button class="text-button" data-action="hear-coach">▷ Hear coach</button></div>' : ""}${content}${state.direction === "coach" ? `<p class="small muted" style="margin-top:22px">${coachGuidance()}</p>` : ""}</section><div class="practice-bottom"><button class="text-button" data-action="previous" ${state.step === 0 ? "disabled" : ""}>Previous step</button><span class="muted">${state.step === 2 ? "Can’t speak? Use the sample." : "Go at your own pace."}</span><button class="text-button" data-screen="review">Explore the meeting</button></div></div>`;
}
function render(focusMain = false) {
  stopSpeech();
  main.innerHTML =
    state.screen === "lesson"
      ? renderLesson()
      : state.screen === "review"
        ? renderReview()
        : renderHome();
  document
    .querySelectorAll("[data-direction]")
    .forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(b.dataset.direction === state.direction),
      ),
    );
  document.querySelectorAll(".nav-links [data-screen]").forEach((b) => {
    if (b.dataset.screen === state.screen)
      b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  $("#quiet").textContent = state.quiet ? "◌ Quiet mode" : "♪ Sound on";
  $("#quiet").setAttribute("aria-pressed", String(state.quiet));
  document.title = `Talk · ${{ climb: "The Climb", replay: "Replay Studio", coach: "Coach in Your Ear" }[state.direction]} · ${{ home: "Today", review: "Your moments", lesson: "Practice" }[state.screen]}`;
  if (focusMain) main.focus({ preventScroll: true });
}
function navigate(direction, screen, reset = false) {
  if (
    state.screen === "lesson" &&
    (screen !== "lesson" || direction !== state.direction || reset)
  )
    discardRecording();
  state.direction = direction;
  state.screen = screen;
  if (reset) {
    state.step = 0;
    state.chosen = "";
  }
  history.replaceState(null, "", `#${direction}/${screen}`);
  render(true);
}
function openInfo(kind) {
  stopSpeech();
  const content = $("#dialog-content");
  if (kind === "levels")
    content.innerHTML = `<h2 id="info-title">See where you are.<br>Know what’s next.</h2><p class="muted">Sample speaking range, with the next workplace milestone in view.</p>${levels.map((l) => `<div class="dialog-level ${l[0] === "B1" ? "current" : ""}"><span class="code">${l[0]}</span><div><strong>${l[1]} ${l[0] === "B1" ? "· You are here" : ""}</strong><span class="small">${l[2]}</span></div></div>`).join("")}<p class="notice">Illustrative workplace milestones, inspired by CEFR. This is a design example, not a certified assessment. No single practice changes your level.</p>`;
  else if (kind === "upload")
    content.innerHTML = `<h2 id="info-title">A meeting is all you need.</h2><p class="muted">Choose a video or audio file to preview the first step.</p><label class="stack" style="margin:24px 0"><strong>Meeting recording</strong><input id="video-input" type="file" accept="video/*,audio/*"></label><div id="file-preview" role="status"></div><p class="notice">Preview only. Your file stays on your device. In the full app, Talk would find your voice, analyse your speaking and surface a few moments to practise.</p>`;
  else
    content.innerHTML = `<h2 id="info-title">Three ways to find your voice.</h2><p><strong>The Climb</strong><br>A visual journey through useful workplace skills.</p><p><strong>Replay Studio</strong><br>Your meeting moments become your next practice.</p><p><strong>Coach in Your Ear</strong><br>A voice-led session, one small step at a time.</p><div class="diagram"><span>Play a moment</span><span>Spot a change</span><span>Say it again</span></div><p>Try the tabs at the top, tap a meeting marker, explore the level scale, then complete a practice.</p><p class="notice">All meetings, levels and feedback are fictional. Audio examples use your browser’s synthetic voice. Microphone recording is optional and local. Replay of real meetings would need a separate decision about retaining short clips; no retention setting has changed.</p>`;
  if (!dialog.open) dialog.showModal();
}
async function recordRetry() {
  stopSpeech();
  if (state.recording) {
    recorder?.stop();
    stream?.getTracks().forEach((t) => t.stop());
    state.recording = false;
    return;
  }
  const button = $("#record-button");
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    $("#record-result").textContent =
      "Recording isn’t available here. Use the sample to explore the next step.";
    return;
  }
  button.disabled = true;
  try {
    const requestedDirection = state.direction;
    const input = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (
      state.screen !== "lesson" ||
      state.step !== 2 ||
      state.direction !== requestedDirection
    ) {
      input.getTracks().forEach((t) => t.stop());
      return;
    }
    discardRecording();
    stream = input;
    chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onstop = () => {
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      state.recording = false;
      recordedBlob = new Blob(chunks, { type: recorder.mimeType });
      audioURL = URL.createObjectURL(recordedBlob);
      if (state.screen === "lesson" && state.step === 2) {
        button.disabled = false;
        button.classList.remove("recording");
        button.textContent = "● Record again";
        $("#record-result").innerHTML =
          `<audio class="record-preview" controls src="${audioURL}"></audio><button class="primary" data-action="advance">Compare with the example</button><p class="small muted" style="margin-top:10px">Local playback only. No score was generated.</p>`;
        announce("Recording ready for local playback.");
      }
    };
    recorder.start();
    state.recording = true;
    button.disabled = false;
    button.classList.add("recording");
    button.textContent = "■ Stop recording";
    announce("Recording. Tap stop when you finish.");
  } catch {
    button.disabled = false;
    $("#record-result").textContent =
      "Microphone unavailable or permission declined. You can continue with the sample.";
  }
}
document.addEventListener("click", (event) => {
  const b = event.target.closest("button");
  if (!b || b.disabled) return;
  if (b.dataset.direction) {
    navigate(b.dataset.direction, "home", true);
    return;
  }
  if (b.dataset.screen) {
    navigate(state.direction, b.dataset.screen, b.dataset.screen === "lesson");
    return;
  }
  if (b.dataset.moment !== undefined) {
    state.moment = Number(b.dataset.moment);
    state.revealed = false;
    render();
    return;
  }
  if (b.dataset.choice) {
    state.chosen = b.dataset.choice;
    render();
    const selected = main.querySelector(
      `[data-choice="${CSS.escape(state.chosen)}"]`,
    );
    selected?.focus({ preventScroll: true });
    return;
  }
  const m = moments[state.moment];
  const action = b.dataset.action;
  if (b.id === "about-button" || action === "about") {
    openInfo("about");
    return;
  }
  if (b.id === "quiet") {
    state.quiet = !state.quiet;
    stopSpeech();
    $("#quiet").textContent = state.quiet ? "◌ Quiet mode" : "♪ Sound on";
    $("#quiet").setAttribute("aria-pressed", String(state.quiet));
    announce(
      state.quiet
        ? "Quiet mode on. All guidance stays visible."
        : "Sound on. Tap a play button to hear guidance.",
    );
    $("#quiet").focus();
    return;
  }
  switch (action) {
    case "close":
      dialog.close();
      break;
    case "levels":
      openInfo("levels");
      break;
    case "upload":
      openInfo("upload");
      break;
    case "start":
      navigate(state.direction, "lesson", true);
      hearCoach();
      break;
    case "hear-coach":
      speak(coachGuidance(), b);
      break;
    case "play":
      speak(m.text, b);
      break;
    case "play-review":
      speak(m.text, b, "#review-quote [data-word]");
      break;
    case "play-lesson":
      speak(m.text, b, "#lesson-quote [data-word]");
      break;
    case "hear-model":
      speak(m.fixed, b);
      break;
    case "reveal":
      state.revealed = true;
      render();
      break;
    case "next-moment":
      state.moment = (state.moment + 1) % moments.length;
      state.revealed = false;
      render();
      break;
    case "advance":
      if (state.recording) {
        announce("Stop the recording before continuing.");
        break;
      }
      state.step = Math.min(4, state.step + 1);
      render(true);
      hearCoach();
      break;
    case "previous":
      if (state.recording) discardRecording();
      state.step = Math.max(0, state.step - 1);
      render(true);
      break;
    case "retry":
      discardRecording();
      state.step = 2;
      render(true);
      break;
    case "next-practice":
      discardRecording();
      state.moment = (state.moment + 1) % moments.length;
      state.step = 0;
      state.chosen = "";
      render(true);
      break;
    case "hint":
      $("#choice-feedback").textContent = m.explanation;
      break;
    case "record":
      recordRetry();
      break;
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "video-input") {
    const file = e.target.files[0];
    $("#file-preview").textContent = file
      ? `${file.name} · ${(file.size / 1024 / 1024).toFixed(1)} MB · Selected for preview only. No upload started.`
      : "";
  }
});
function fromHash() {
  const [direction, screen] = location.hash.slice(1).split("/");
  navigate(
    ["climb", "replay", "coach"].includes(direction) ? direction : "replay",
    ["home", "review", "lesson"].includes(screen) ? screen : "home",
    true,
  );
}
window.addEventListener("hashchange", fromHash);
window.addEventListener("pagehide", () => {
  stopSpeech();
  discardRecording();
});
fromHash();
