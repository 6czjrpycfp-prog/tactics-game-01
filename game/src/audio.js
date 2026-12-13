// WebAudio synth for ASHBANNER: no audio files, every sound is a few
// oscillators and filtered noise shaped into strikes, shoves and chimes.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.1, filterFreq = 900, delay = 0) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buffer;
  const filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = filterFreq;
  const amp = ac.createGain(); amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  move() { noise(0.12, 0.04, 500); tone(220, 0.1, 'sine', 0.03, 180); },
  strike(crit) { noise(0.14, 0.16, 1800); tone(crit ? 180 : 140, 0.18, 'square', 0.07, 60); if (crit) tone(880, 0.22, 'triangle', 0.1, 1320, 0.03); },
  miss() { noise(0.16, 0.06, 2600); tone(520, 0.14, 'sine', 0.04, 300); },
  push() { noise(0.22, 0.12, 700); tone(110, 0.24, 'sawtooth', 0.05, 55); },
  blast() { noise(0.5, 0.24, 420); tone(70, 0.5, 'sine', 0.2, 34); },
  heal() { tone(523, 0.18, 'sine', 0.07); tone(659, 0.2, 'sine', 0.07, null, 0.09); tone(784, 0.26, 'sine', 0.07, null, 0.18); },
  shield() { tone(392, 0.2, 'triangle', 0.08); tone(587, 0.24, 'triangle', 0.06, null, 0.07); },
  rally() { tone(440, 0.14, 'square', 0.05); tone(554, 0.14, 'square', 0.05, null, 0.1); tone(659, 0.3, 'square', 0.06, null, 0.2); },
  death() { tone(300, 0.4, 'sawtooth', 0.07, 60); noise(0.3, 0.08, 600); },
  turn() { tone(494, 0.1, 'triangle', 0.06); tone(740, 0.14, 'triangle', 0.06, null, 0.08); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.1, null, i * 0.13)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, null, i * 0.16)); },
  click() { tone(740, 0.05, 'triangle', 0.05); },
};
