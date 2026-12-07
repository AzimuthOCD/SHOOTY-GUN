// Tiny synth sound effects so the game ships with zero audio files.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let verb: GainNode | null = null;
let enabled = true;

export function setSoundEnabled(on: boolean) {
  enabled = on;
}

/** iOS only allows audio after a user gesture, so call this from a touch handler. */
export function unlockAudio() {
  if (!ctx) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    // Everything goes through a gentle compressor so stacked hits stay punchy, not clipped.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.15;
    comp.connect(ctx.destination);
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(comp);
    // A short, bright room so chimes and pops have a little sparkle after them.
    const conv = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 0.9);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    conv.buffer = ir;
    verb = ctx.createGain();
    verb.gain.value = 0.22;
    verb.connect(conv).connect(comp);
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

function ready(): boolean {
  return enabled && !!ctx && !!master;
}

let noiseBuffer: AudioBuffer | null = null;
function noise(c: AudioContext) {
  if (!noiseBuffer) {
    noiseBuffer = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  return src;
}

function tone(freq: number, endFreq: number, dur: number, type: OscillatorType, vol: number, delay = 0, wet = 0) {
  if (!ready()) return;
  const c = ctx!;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
  // A 3 ms fade-in avoids clicks; then a quick exponential decay.
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master!);
  if (wet > 0 && verb) {
    const send = c.createGain();
    send.gain.value = wet;
    g.connect(send).connect(verb);
  }
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** A slice of filtered noise: the body of thuds, cracks, swooshes and sleigh bells. */
function hiss(dur: number, type: BiquadFilterType, freq: number, endFreq: number, q: number, vol: number, delay = 0, wet = 0) {
  if (!ready()) return;
  const c = ctx!;
  const t = c.currentTime + delay;
  const src = noise(c);
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(master!);
  if (wet > 0 && verb) {
    const send = c.createGain();
    send.gain.value = wet;
    g.connect(send).connect(verb);
  }
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

const vary = (x: number, amt = 0.08) => x * (1 + (Math.random() * 2 - 1) * amt);

/** Sleigh bells: a quick shake of bright metallic noise. */
function jingle(delay: number, vol = 0.12, shakes = 4) {
  for (let i = 0; i < shakes; i++) hiss(0.09, 'bandpass', vary(7200, 0.1), 5200, 6, vol, delay + i * 0.035 + Math.random() * 0.01, 0.4);
}

export type HitMaterial = 'wood' | 'stone' | 'soft' | 'metal';

export const sfx = {
  // Arcade pop: a bassy thoomp, a bright little pop on top and a puff of air.
  shoot() {
    const k = vary(1, 0.05);
    tone(190 * k, 48, 0.2, 'sine', 0.55);
    tone(140 * k, 60, 0.12, 'triangle', 0.3);
    tone(900 * k, 320, 0.05, 'triangle', 0.16);
    hiss(0.08, 'lowpass', 2200, 400, 0.7, 0.2);
  },
  // Mega ball: same pop, but a huge sub drop and a long whoosh behind it.
  bigShoot() {
    tone(150, 32, 0.45, 'sine', 0.7);
    tone(95, 40, 0.3, 'triangle', 0.35);
    tone(600, 180, 0.08, 'square', 0.1);
    hiss(0.35, 'lowpass', 1800, 200, 0.8, 0.35);
  },
  /** A ball smacking into something. Each material has its own knock. */
  hit(strength = 1, mat: HitMaterial = 'wood') {
    const v = Math.min(1, Math.max(0.15, strength * 0.35));
    if (mat === 'wood') {
      tone(vary(230), 120, 0.09, 'triangle', 0.32 * v);
      hiss(0.06, 'bandpass', vary(1400), 700, 3, 0.4 * v);
    } else if (mat === 'stone') {
      tone(vary(130), 60, 0.14, 'sine', 0.45 * v);
      hiss(0.1, 'bandpass', vary(700), 300, 1.5, 0.45 * v);
    } else if (mat === 'soft') {
      hiss(0.12, 'lowpass', vary(900), 200, 0.7, 0.45 * v);
    } else {
      // Steel plate: a clang that rings out, like a 3-gun target
      const f = vary(1250, 0.05);
      tone(f, f * 0.98, 0.6, 'sine', 0.22 * v, 0, 0.5);
      tone(f * 2.76, f * 2.7, 0.35, 'sine', 0.1 * v, 0, 0.5);
      tone(f * 5.4, f * 5.3, 0.15, 'sine', 0.05 * v);
      hiss(0.04, 'highpass', 3000, 2000, 0.7, 0.25 * v);
    }
  },
  /** A piece knocked off for good: a springy bubble pop. */
  pop() {
    const f = vary(520, 0.15);
    tone(f, f * 2.4, 0.11, 'sine', 0.24, 0, 0.3);
    tone(f * 2, f * 3.5, 0.05, 'triangle', 0.06);
  },
  glass() {
    hiss(0.25, 'highpass', 5000, 2500, 0.8, 0.22, 0, 0.3);
    for (let i = 0; i < 6; i++) {
      const f = 2400 + Math.random() * 3200;
      tone(f, f * 0.97, 0.12 + Math.random() * 0.15, 'sine', 0.05, i * 0.025 + Math.random() * 0.02, 0.5);
    }
  },
  boom() {
    tone(110, 28, 0.8, 'sine', 0.75);
    tone(70, 30, 0.5, 'triangle', 0.4);
    hiss(0.9, 'lowpass', 2400, 90, 0.7, 0.7, 0, 0.25);
    // Crackle as the debris lands
    for (let i = 0; i < 8; i++) hiss(0.03, 'bandpass', 1500 + Math.random() * 2500, 1000, 2, 0.12, 0.12 + Math.random() * 0.4);
  },
  win() {
    // A festive run up the scale with sleigh bells shaking along
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      tone(f, f, 0.45, 'triangle', 0.16, i * 0.09, 0.35);
      tone(f * 2, f * 2, 0.2, 'sine', 0.05, i * 0.09, 0.35);
    });
    tone(1568, 1568, 0.9, 'sine', 0.14, 0.5, 0.6);
    tone(2093, 2093, 0.9, 'sine', 0.08, 0.5, 0.6);
    for (let i = 0; i < 4; i++) jingle(0.05 + i * 0.18);
  },
  lose() {
    // Sad trombone, three steps down with a wobble on the last one
    [392, 370, 349].forEach((f, i) => tone(f, f * 0.97, 0.28, 'sawtooth', 0.08, i * 0.3));
    for (let i = 0; i < 6; i++) tone(330, 320, 0.12, 'sawtooth', 0.07, 0.9 + i * 0.1);
    hiss(1.4, 'lowpass', 800, 300, 1, 0.04);
  },
  click() {
    tone(vary(1100, 0.03), 700, 0.04, 'triangle', 0.12);
    hiss(0.02, 'highpass', 4000, 3000, 0.7, 0.05);
  },
  coin() {
    tone(1319, 1319, 0.08, 'square', 0.07, 0, 0.3);
    tone(1976, 1976, 0.25, 'square', 0.07, 0.07, 0.4);
    tone(3952, 3952, 0.2, 'sine', 0.03, 0.07, 0.4);
  },
};
