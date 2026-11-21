/** Plain-language guides for the US English phonemes Azure reports (its SAPI-style symbols). */
export const PHONEME_GUIDE: Record<string, { sound: string; tip: string }> = {
  th: { sound: "the soft 'th' in think, three", tip: "Rest the tip of your tongue lightly between your teeth and blow air out gently. Don't let it turn into 't', 's' or 'f'." },
  dh: { sound: "the buzzing 'th' in this, the", tip: "Same tongue position as 'think', but switch your voice on so it buzzes. Don't let it become 'd' or 'z'." },
  r: { sound: "the 'r' in right, very", tip: "Curl your tongue tip up and back without touching the roof of your mouth, and round your lips slightly. Don't tap or roll it." },
  l: { sound: "the 'l' in light, feel", tip: "Touch the ridge just behind your top teeth with your tongue tip and let air flow around the sides." },
  v: { sound: "the 'v' in very, have", tip: "Rest your top teeth on your lower lip and buzz. Keep it from turning into 'w' or 'b'." },
  w: { sound: "the 'w' in we, would", tip: "Round your lips tightly, then open them quickly. Your teeth don't touch your lip." },
  z: { sound: "the 'z' in is, was", tip: "Like 's', but with your voice on. At the end of words like 'is' and 'was' it should buzz." },
  s: { sound: "the 's' in see, this", tip: "Keep your tongue tip close to the ridge behind your top teeth and push air through a narrow gap." },
  sh: { sound: "the 'sh' in she, should", tip: "Pull your tongue a little further back than for 's' and push your lips forward." },
  ae: { sound: "the short 'a' in cat, have", tip: "Open your mouth wide and spread your lips, with your tongue low and forward. It's between 'e' in 'bed' and 'a' in 'father'." },
  ih: { sound: "the short 'i' in sit, this", tip: "Keep it short and relaxed. Don't stretch it into 'ee' as in 'seat'." },
  iy: { sound: "the long 'ee' in see, need", tip: "Spread your lips into a slight smile and hold the sound a little longer than 'i' in 'sit'." },
  uh: { sound: "the short 'oo' in good, could", tip: "Keep your lips loosely rounded and the sound short, unlike the long 'oo' in 'food'." },
  uw: { sound: "the long 'oo' in food, you", tip: "Round your lips tightly and hold the sound." },
  ah: { sound: "the 'u' in but, up", tip: "Relax your mouth, open it a little and keep the sound short." },
  ax: { sound: "the weak 'uh' in about, the", tip: "This is the most common English sound: very short and relaxed. Don't give unstressed syllables a full vowel." },
  er: { sound: "the 'er' in her, work", tip: "Hold your tongue in the 'r' position for the whole vowel." },
  eh: { sound: "the short 'e' in bed, said", tip: "Open your mouth a little more than for 'i' in 'sit', and keep it short." },
  ey: { sound: "the 'ay' in day, make", tip: "Glide from 'e' to 'ee' within the vowel." },
  ow: { sound: "the 'oh' in go, know", tip: "Start with an open 'o' and finish with rounded lips, like a small 'w'." },
  aa: { sound: "the open 'a' in father, hot", tip: "Drop your jaw and keep your tongue low and back." },
  ao: { sound: "the 'aw' in thought, call", tip: "Round your lips slightly with your jaw open." },
  ng: { sound: "the 'ng' in sing, working", tip: "Raise the back of your tongue to close off your mouth so the sound goes through your nose. Don't add a 'g' after it." },
  t: { sound: "the 't' in time, but", tip: "Tap the ridge behind your top teeth and release a small puff of air." },
  d: { sound: "the 'd' in day, need", tip: "Like 't', but with your voice on and no puff of air." },
  k: { sound: "the 'k' in can, make", tip: "Lift the back of your tongue to the soft roof of your mouth and release with a puff of air." },
  p: { sound: "the 'p' in put, help", tip: "Close your lips, build up air, and release it with a small puff." },
  b: { sound: "the 'b' in but, job", tip: "Like 'p', with your voice on and no puff of air." },
};

export function describePhoneme(p: string) {
  return PHONEME_GUIDE[p] ?? { sound: `the /${p}/ sound`, tip: "Listen to a native speaker say the example words, then copy them slowly before speeding up." };
}

/** Short, readable name for a sound, e.g. "ee" or "th", taken from its guide ("the long 'ee' in see, need"). */
export function soundName(p: string) {
  return describePhoneme(p).sound.match(/'([^']+)'/)?.[1] ?? p;
}

/** Example words for a sound, e.g. "see, need". */
export function soundExamples(p: string) {
  return describePhoneme(p).sound.match(/ in (.+)$/)?.[1] ?? null;
}
