/**
 * Tells when a clip has finished playing, even where the browser never says "ended".
 *
 * Steps that ask the learner to listen unlock Next when the clip ends, so a missed end traps them on the step. Safari
 * (and iPhone apps built on it) can play a clip to the last sound and then sit there: when the server didn't send
 * byte ranges, when an MP3's length was guessed wrong, or after a network hiccup. So a clip also counts as finished
 * when it reaches its length, when it stops moving for a few seconds while meant to be playing, or when it fails to
 * play at all. Nothing here stops the sound early; it only decides when the step may go on.
 *
 * Returns a function that stops watching.
 */
export function watchPlaybackEnd(a: HTMLAudioElement, onDone: (why: PlaybackEnd) => void, opts: { stuckMs?: number; neverStartsMs?: number } = {}) {
  const stuckMs = opts.stuckMs ?? 4000;
  const neverStartsMs = opts.neverStartsMs ?? 10_000;
  let done = false;
  let lastTime = -1;
  let still = 0;
  let timer: ReturnType<typeof setInterval> | null = null;

  const finish = (why: PlaybackEnd) => {
    if (done) return;
    done = true;
    stopTimer();
    onDone(why);
  };
  const stopTimer = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
  const onPlay = () => {
    done = false;
    lastTime = -1;
    still = 0;
    stopTimer();
    timer = setInterval(tick, 500);
  };
  // Playing, but the position hasn't moved: stuck at the end (or never got going).
  const tick = () => {
    if (a.paused) return stopTimer();
    if (a.currentTime !== lastTime) {
      lastTime = a.currentTime;
      still = 0;
      return;
    }
    still += 500;
    const nearEnd = Number.isFinite(a.duration) && a.duration > 0 && a.currentTime >= a.duration - 0.5;
    if ((nearEnd && still >= 1000) || (a.currentTime > 0 && still >= stuckMs) || still >= neverStartsMs) finish("stuck");
  };
  const onTime = () => {
    if (Number.isFinite(a.duration) && a.duration > 0 && a.currentTime >= a.duration - 0.05) finish("end");
  };
  const onEnded = () => finish("end");
  const onError = () => finish("error");
  const onPause = () => {
    if (a.ended) finish("end");
    else stopTimer();
  };

  a.addEventListener("play", onPlay);
  a.addEventListener("timeupdate", onTime);
  a.addEventListener("ended", onEnded);
  a.addEventListener("error", onError);
  a.addEventListener("pause", onPause);
  return () => {
    stopTimer();
    a.removeEventListener("play", onPlay);
    a.removeEventListener("timeupdate", onTime);
    a.removeEventListener("ended", onEnded);
    a.removeEventListener("error", onError);
    a.removeEventListener("pause", onPause);
  };
}

export type PlaybackEnd = "end" | "stuck" | "error";

/** A play() that was refused for good (not merely interrupted by another clip starting or by a pause). */
export const playFailedForGood = (e: unknown) => !(e instanceof DOMException && e.name === "AbortError");
