// Simulated voice level (bursts of speech with gaps), driving the blobs like the real mic level will.
const stage = document.getElementById("stage");
const blobs = [...stage.querySelectorAll(".blob")].reverse(); // b1 (inner) first
const scales = [1, 1, 1];
let t = 0, level = 0;
function voice(t) {
  const word = Math.max(0, Math.sin(t * 9) * Math.sin(t * 2.3 + 1));
  const phrase = Math.sin(t * 0.9) > -0.6 ? 1 : 0.05; // a pause now and then
  return Math.min(1, word * phrase * (0.7 + 0.5 * Math.random()));
}
function spark(power) {
  const s = document.createElement("span");
  s.className = "spark";
  const a = Math.random() * Math.PI * 2, d = 90 + power * 70;
  stage.append(s);
  s.animate([{ transform: "translate(0,0) scale(1)", opacity: 0.6 }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px) scale(.3)`, opacity: 0 }], { duration: 700, easing: "cubic-bezier(.2,.8,.3,1)" }).onfinish = () => s.remove();
}
function tick() {
  t += 1 / 60;
  const target = voice(t);
  level += (target - level) * 0.35;
  const goals = [1.25 + level * 0.9, 1.5 + level * 1.4, 1.8 + level * 1.9];
  const ease = [0.3, 0.16, 0.08]; // each ring a beat behind the last
  blobs.forEach((b, i) => {
    scales[i] += (goals[i] - scales[i]) * ease[i];
    b.style.transform = `scale(${scales[i].toFixed(3)})`;
  });
  if (target > 0.8 && Math.random() < 0.25) spark(target);
  requestAnimationFrame(tick);
}
tick();
