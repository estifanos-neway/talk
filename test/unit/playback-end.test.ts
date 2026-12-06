import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchPlaybackEnd } from "@/lib/audio/playback-end";

/** Just enough of an audio element: position, length, paused, and its events. */
class FakeAudio extends EventTarget {
  currentTime = 0;
  duration = NaN;
  paused = true;
  ended = false;
  play() {
    this.paused = false;
    this.dispatchEvent(new Event("play"));
  }
  fire(name: string) {
    this.dispatchEvent(new Event(name));
  }
}

const watch = () => {
  const a = new FakeAudio();
  const done = vi.fn();
  watchPlaybackEnd(a as unknown as HTMLAudioElement, done);
  return { a, done };
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("a listen step always unlocks when the clip is over", () => {
  it("on the normal ended event, once", () => {
    const { a, done } = watch();
    a.play();
    a.fire("ended");
    a.fire("ended");
    expect(done).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith("end");
  });

  it("when the position reaches the length, even if ended never comes (Safari)", () => {
    const { a, done } = watch();
    a.duration = 2.4;
    a.play();
    a.currentTime = 2.4;
    a.fire("timeupdate");
    expect(done).toHaveBeenCalledWith("end");
  });

  it("when playback sits still at the end, or stalls midway, without any event", () => {
    const end = watch();
    end.a.duration = 3;
    end.a.play();
    end.a.currentTime = 2.7; // the last timeupdate came a bit before the end
    vi.advanceTimersByTime(2000);
    expect(end.done).toHaveBeenCalledWith("stuck");

    const mid = watch(); // length unknown (no byte ranges): Infinity or NaN
    mid.a.duration = Infinity;
    mid.a.play();
    mid.a.currentTime = 1.2;
    vi.advanceTimersByTime(3000);
    expect(mid.done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(mid.done).toHaveBeenCalledWith("stuck");
  });

  it("does not fire while the clip is moving or paused by the learner", () => {
    const { a, done } = watch();
    a.duration = 30;
    a.play();
    for (let i = 0; i < 20; i++) {
      a.currentTime += 0.5;
      vi.advanceTimersByTime(500);
    }
    a.paused = true;
    a.fire("pause");
    vi.advanceTimersByTime(20_000);
    expect(done).not.toHaveBeenCalled();
  });

  it("when the clip can't be played at all", () => {
    const { a, done } = watch();
    a.play();
    a.fire("error");
    expect(done).toHaveBeenCalledWith("error");
  });

  it("again after a replay", () => {
    const { a, done } = watch();
    a.play();
    a.fire("ended");
    a.play();
    a.fire("ended");
    expect(done).toHaveBeenCalledTimes(2);
  });
});
