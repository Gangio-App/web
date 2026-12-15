/**
 * Little touches for the board: sounds made on the fly with WebAudio (no
 * files to load) and particle bursts drawn with the Web Animations API.
 */

let ctx: AudioContext | undefined;
function audio() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return undefined;
  }
}

/** A short knock: filtered noise with a fast decay, like wood on wood */
function knock(at: number, freq: number, gain: number, length = 0.09) {
  const a = audio();
  if (!a) return;
  const buffer = a.createBuffer(1, Math.ceil(a.sampleRate * length), a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
  const src = a.createBufferSource();
  src.buffer = buffer;
  const filter = a.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = 1.4;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(a.destination);
  src.start(a.currentTime + at);
}

function tone(at: number, freq: number, gain: number, length = 0.18, type: OscillatorType = "sine") {
  const a = audio();
  if (!a) return;
  const osc = a.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const g = a.createGain();
  const t = a.currentTime + at;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

export const sounds = {
  move: () => knock(0, 1400, 0.5),
  capture: () => {
    knock(0, 700, 0.7, 0.12);
    knock(0.03, 1800, 0.35);
  },
  check: () => {
    knock(0, 1400, 0.45);
    tone(0.05, 880, 0.08, 0.16, "triangle");
    tone(0.13, 1175, 0.08, 0.22, "triangle");
  },
  start: () => {
    tone(0, 523, 0.07, 0.2, "triangle");
    tone(0.1, 784, 0.07, 0.3, "triangle");
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(i * 0.09, f, 0.08, 0.35, "triangle")),
  lose: () => [392, 330, 262].forEach((f, i) => tone(i * 0.12, f, 0.07, 0.35, "triangle")),
  draw: () => [523, 523].forEach((f, i) => tone(i * 0.14, f, 0.06, 0.25, "triangle")),
};

/** Pieces flying apart from a point inside host (pixels) */
export function burst(host: HTMLElement, x: number, y: number, colour: string, count = 12) {
  for (let i = 0; i < count; i++) {
    const p = document.createElement("span");
    const size = 4 + Math.random() * 5;
    Object.assign(p.style, {
      position: "absolute",
      left: `${x - size / 2}px`,
      top: `${y - size / 2}px`,
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: Math.random() < 0.5 ? "50%" : "2px",
      background: colour,
      boxShadow: "0 0 0 1px rgba(0,0,0,0.25)",
      pointerEvents: "none",
      zIndex: "5",
    });
    host.appendChild(p);
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const dist = 26 + Math.random() * 34;
    p.animate(
      [
        { transform: "translate(0, 0) scale(1) rotate(0deg)", opacity: 1 },
        {
          transform: `translate(${Math.cos(angle) * dist}px, ${Math.sin(angle) * dist + 18}px) scale(0.3) rotate(${Math.random() * 360}deg)`,
          opacity: 0,
        },
      ],
      { duration: 520 + Math.random() * 200, easing: "cubic-bezier(.2,.8,.3,1)" },
    ).onfinish = () => p.remove();
  }
}

/** A ring that grows out of a square: shows check */
export function ring(host: HTMLElement, x: number, y: number, size: number, colour: string) {
  const r = document.createElement("span");
  Object.assign(r.style, {
    position: "absolute",
    left: `${x - size / 2}px`,
    top: `${y - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: "50%",
    boxShadow: `0 0 0 3px ${colour}`,
    pointerEvents: "none",
    zIndex: "4",
  });
  host.appendChild(r);
  r.animate(
    [
      { transform: "scale(0.6)", opacity: 0.9 },
      { transform: "scale(1.5)", opacity: 0 },
    ],
    { duration: 650, easing: "ease-out", iterations: 2 },
  ).onfinish = () => r.remove();
}

const CONFETTI = ["#7c5cff", "#10b981", "#f5c542", "#f0407f", "#4f6bff", "#ffffff"];

/** Confetti raining over the board when a game is won */
export function confetti(host: HTMLElement) {
  const w = host.clientWidth;
  for (let i = 0; i < 70; i++) {
    const p = document.createElement("span");
    const size = 5 + Math.random() * 6;
    Object.assign(p.style, {
      position: "absolute",
      left: `${Math.random() * w}px`,
      top: "-12px",
      width: `${size}px`,
      height: `${size * (0.4 + Math.random() * 0.8)}px`,
      borderRadius: "2px",
      background: CONFETTI[i % CONFETTI.length],
      pointerEvents: "none",
      zIndex: "6",
    });
    host.appendChild(p);
    const drift = (Math.random() - 0.5) * 120;
    p.animate(
      [
        { transform: "translate(0, 0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${drift}px, ${host.clientHeight * (0.7 + Math.random() * 0.4)}px) rotate(${360 + Math.random() * 540}deg)`, opacity: 0 },
      ],
      { duration: 1400 + Math.random() * 1200, delay: Math.random() * 300, easing: "cubic-bezier(.25,.6,.4,1)" },
    ).onfinish = () => p.remove();
  }
}
