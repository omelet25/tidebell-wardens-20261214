// Synthesised sound only: short WebAudio tones for moves, strikes, bells and
// the tide. No audio files, nothing loaded. Starts on first user gesture.

let context = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === "suspended") context.resume();
  return context;
}

function tone(freq, seconds, type = "sine", gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.02);
}

export const sounds = {
  select() { tone(660, 0.07, "triangle", 0.06); },
  move() { tone(330, 0.12, "sine", 0.07, 440); },
  hit() { tone(180, 0.16, "square", 0.1, 90); tone(720, 0.08, "triangle", 0.05, null, 0.02); },
  crit() { tone(980, 0.22, "triangle", 0.13, 1400); tone(180, 0.2, "square", 0.1, 80); },
  miss() { tone(520, 0.14, "sine", 0.06, 260); },
  heal() { tone(523, 0.18, "sine", 0.09); tone(784, 0.24, "sine", 0.09, null, 0.1); },
  surge() { tone(140, 0.5, "sine", 0.14, 420); tone(90, 0.5, "triangle", 0.1, 200, 0.05); },
  bell() { tone(392, 0.9, "sine", 0.16); tone(587, 0.7, "sine", 0.07, null, 0.01); tone(784, 0.5, "sine", 0.04, null, 0.02); },
  toll() { tone(196, 1.1, "sine", 0.18); tone(294, 0.9, "sine", 0.08, null, 0.02); },
  defeat() { tone(392, 0.4, "triangle", 0.11); tone(311, 0.5, "triangle", 0.11, null, 0.28); tone(233, 0.8, "triangle", 0.11, null, 0.6); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, "triangle", 0.11, null, i * 0.14)); },
};
