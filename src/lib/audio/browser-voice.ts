/**
 * Says a sentence with the browser's own voice (free, on the device). `onDone` is always called once: when it ends, when
 * it fails, when there is no voice at all, or when the browser never says it finished (some don't). Returns a function
 * that stops it without calling `onDone`.
 */
export function sayInBrowser(text: string, onDone: () => void): () => void {
  let over = false;
  const synth = typeof window === "undefined" ? undefined : window.speechSynthesis;
  const finish = () => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    onDone();
  };
  // Slow speech is about 10 characters a second; a second of patience is enough where nothing can speak.
  const timer = setTimeout(finish, synth?.getVoices().length ? 3000 + text.length * 120 : 1000);
  if (synth) {
    synth.cancel();
    const said = new SpeechSynthesisUtterance(text);
    said.lang = "en-US";
    said.rate = 0.95;
    said.onend = said.onerror = finish;
    synth.speak(said);
  }
  return () => {
    over = true;
    clearTimeout(timer);
    synth?.cancel();
  };
}
