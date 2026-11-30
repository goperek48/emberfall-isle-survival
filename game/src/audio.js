// WebAudio sound effects for Emberfall Isle: every sound is synthesised with
// oscillators and filtered noise, so the game ships no audio files at all.
let audioCtx = null;
let muted = false;
let musicTimer = null;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

/** Create (or resume) the shared AudioContext on first user gesture. */
export function ensureAudio() {
  if (audioCtx === null) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(freqStart, freqEnd, seconds, type, gainValue, delay = 0) {
  if (muted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + seconds);
  gain.gain.setValueAtTime(gainValue, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.02);
}

function noiseBurst(seconds, gainValue, filterFreq, delay = 0) {
  if (muted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainValue, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(t0);
}

/** Axe chop: a woody knock. */
export function playChop() {
  noiseBurst(0.09, 0.5, 900);
  tone(180, 70, 0.08, 'triangle', 0.35);
}

/** Rock strike: a hard clack. */
export function playStoneHit() {
  noiseBurst(0.06, 0.45, 2400);
  tone(320, 140, 0.06, 'square', 0.15);
}

/** Pickup blip when a resource lands in the inventory. */
export function playPickup() {
  tone(660, 990, 0.09, 'sine', 0.25);
}

/** Crafting chime: two warm notes. */
export function playCraft() {
  tone(523, 523, 0.12, 'triangle', 0.3);
  tone(784, 784, 0.18, 'triangle', 0.3, 0.1);
}

/** Player hurt: a low thud. */
export function playHurt() {
  tone(140, 55, 0.22, 'sawtooth', 0.35);
  noiseBurst(0.12, 0.3, 500);
}

/** Wolf bite snap. */
export function playBite() {
  noiseBurst(0.08, 0.5, 1800);
  tone(220, 90, 0.1, 'sawtooth', 0.25);
}

/** Eating: two soft munches. */
export function playEat() {
  noiseBurst(0.07, 0.3, 700);
  noiseBurst(0.07, 0.3, 600, 0.12);
}

/** Wolf howl at nightfall: a rising, falling sine. */
export function playHowl() {
  tone(420, 700, 0.7, 'sine', 0.12);
  tone(700, 380, 0.9, 'sine', 0.1, 0.65);
}

/** Campfire crackle loop tick (called sparsely by the game). */
export function playCrackle() {
  noiseBurst(0.05, 0.12, 1400);
}

/** Win fanfare: a rising arpeggio. */
export function playWin() {
  const notes = [523, 659, 784, 1047];
  notes.forEach((n, i) => tone(n, n, 0.35, 'triangle', 0.3, i * 0.14));
}

/** Lose drone: a slow falling note. */
export function playLose() {
  tone(330, 110, 1.1, 'triangle', 0.3);
  tone(165, 55, 1.4, 'sine', 0.25, 0.2);
}

/** A soft dawn bird chirp at sunrise. */
export function playDawn() {
  tone(1800, 2600, 0.12, 'sine', 0.08);
  tone(2200, 3000, 0.1, 'sine', 0.06, 0.15);
}

/** Start a quiet ambient pad that drifts while the game runs. */
export function startAmbience() {
  if (musicTimer !== null) return;
  musicTimer = window.setInterval(() => {
    if (muted || document.hidden) return;
    tone(196, 196, 2.4, 'sine', 0.03);
    tone(294, 293, 2.4, 'sine', 0.02, 0.4);
  }, 5000);
}
