// Tiny synth sound effects so the game ships with zero audio files.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let verb: GainNode | null = null;
/** Saturation bus: explosions run through it so the low end growls instead of sounding like a test tone. */
let drive: GainNode | null = null;
/** Where tone() and hiss() send their output right now (the drive bus inside heavy()). */
let out: AudioNode | null = null;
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
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 3) / Math.tanh(3);
    }
    shaper.curve = curve;
    shaper.oversample = '2x';
    drive = ctx.createGain();
    drive.gain.value = 1.4;
    const after = ctx.createGain();
    after.gain.value = 0.7;
    drive.connect(shaper).connect(after).connect(master);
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
  src.loop = true;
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
  o.connect(g).connect(out ?? master!);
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
  src.connect(f).connect(g).connect(out ?? master!);
  if (wet > 0 && verb) {
    const send = c.createGain();
    send.gain.value = wet;
    g.connect(send).connect(verb);
  }
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

/** Play a group of sounds through the saturation bus. */
function heavy(play: () => void) {
  out = drive;
  play();
  out = null;
}

const vary = (x: number, amt = 0.08) => x * (1 + (Math.random() * 2 - 1) * amt);

/** Sleigh bells: a quick shake of bright metallic noise. */
function jingle(delay: number, vol = 0.12, shakes = 4) {
  for (let i = 0; i < shakes; i++) hiss(0.09, 'bandpass', vary(7200, 0.1), 5200, 6, vol, delay + i * 0.035 + Math.random() * 0.01, 0.4);
}

export type HitMaterial =
  | 'gift'
  | 'wood'
  | 'barrel'
  | 'adobe'
  | 'stone'
  | 'glass'
  | 'snow'
  | 'cookie'
  | 'metal'
  | 'concrete'
  | 'drywall'
  | 'tile'
  | 'house'
  | 'tnt';

/** Rubble skittering: a few tiny bright ticks just after an impact. */
function grit(v: number, freq: number, count: number, spread: number) {
  for (let i = 0; i < count; i++)
    hiss(0.02 + Math.random() * 0.03, 'bandpass', vary(freq, 0.3), freq * 0.6, 2, v * (0.3 + Math.random() * 0.4), 0.02 + Math.random() * spread);
}

export const sfx = {
  /** Cannon: a sharp crack, a deep boom, a rush of smoke, then the canyon echoing it back. */
  shoot() {
    const k = vary(1, 0.04);
    hiss(0.035, 'highpass', 2600 * k, 1500, 0.7, 0.55);
    heavy(() => {
      tone(68 * k, 32, 0.55, 'sine', 0.95);
      tone(150 * k, 55, 0.16, 'triangle', 0.45);
      hiss(0.7, 'lowpass', 1600 * k, 70, 0.8, 0.55, 0, 0.3);
    });
    hiss(0.5, 'lowpass', 500, 70, 0.7, 0.12, 0.3, 0.6);
    hiss(0.5, 'lowpass', 380, 60, 0.7, 0.06, 0.62, 0.6);
  },
  /** Mega ball: the same cannon, bigger bore, more powder. */
  bigShoot() {
    hiss(0.05, 'highpass', 2000, 1100, 0.7, 0.7);
    heavy(() => {
      tone(52, 24, 0.9, 'sine', 1);
      tone(110, 40, 0.3, 'triangle', 0.55);
      hiss(1.1, 'lowpass', 1300, 50, 0.8, 0.75, 0, 0.35);
    });
    hiss(0.8, 'lowpass', 420, 50, 0.7, 0.2, 0.34, 0.6);
    hiss(0.8, 'lowpass', 300, 45, 0.7, 0.1, 0.7, 0.6);
  },
  /** Something getting hit, by a ball or by another piece. Every material has its own sound. */
  hit(strength = 1, mat: HitMaterial = 'wood') {
    const v = Math.min(1, Math.max(0.12, strength * 0.35));
    switch (mat) {
      case 'gift': // cardboard box with paper wrap: papery thump and a rustle
        tone(vary(115), 70, 0.09, 'sine', 0.4 * v);
        hiss(0.08, 'lowpass', vary(1100), 300, 1, 0.45 * v);
        hiss(0.06, 'highpass', 4500, 3000, 0.7, 0.06 * v, 0.02);
        break;
      case 'wood': // a solid plank: hard "tok"
      case 'tnt':
        tone(vary(240), 150, 0.08, 'triangle', 0.35 * v);
        tone(vary(520), 380, 0.04, 'sine', 0.15 * v);
        hiss(0.05, 'bandpass', vary(1500), 900, 3, 0.4 * v);
        break;
      case 'barrel': // hollow drum that rings
        tone(vary(150), 135, 0.35, 'sine', 0.4 * v, 0, 0.2);
        tone(vary(330), 300, 0.2, 'triangle', 0.12 * v);
        hiss(0.12, 'bandpass', vary(480), 420, 6, 0.3 * v);
        break;
      case 'adobe': // sun-baked brick: dull thud and crumbling bits
        tone(vary(110), 55, 0.12, 'sine', 0.45 * v);
        hiss(0.1, 'bandpass', vary(650), 300, 1.2, 0.45 * v);
        grit(v * 0.25, 2200, 4, 0.15);
        break;
      case 'stone': // stone column: harder and higher than adobe
        tone(vary(170), 90, 0.1, 'sine', 0.4 * v);
        hiss(0.07, 'bandpass', vary(1100), 600, 2, 0.4 * v);
        grit(v * 0.2, 3000, 3, 0.1);
        break;
      case 'glass': // ice and glass: a bright clink
        tone(vary(3100, 0.05), 3050, 0.18, 'sine', 0.12 * v, 0, 0.5);
        tone(vary(4700, 0.05), 4600, 0.12, 'sine', 0.07 * v, 0, 0.5);
        hiss(0.02, 'highpass', 6000, 5000, 0.7, 0.2 * v);
        break;
      case 'snow': // packed snow: soft crunch
        hiss(0.12, 'lowpass', vary(900), 250, 0.7, 0.4 * v);
        grit(v * 0.35, 2600, 6, 0.08);
        break;
      case 'cookie': // gingerbread: a crisp snap
        tone(vary(180), 90, 0.06, 'sine', 0.25 * v);
        for (let i = 0; i < 5; i++) hiss(0.015, 'bandpass', vary(3200, 0.3), 2500, 3, 0.25 * v, i * 0.012);
        break;
      case 'metal': {
        // steel: a clang that rings out, like a 3-gun target
        const f = vary(1250, 0.05);
        tone(f, f * 0.98, 0.7, 'sine', 0.22 * v, 0, 0.5);
        tone(f * 2.76, f * 2.7, 0.4, 'sine', 0.1 * v, 0, 0.5);
        tone(f * 5.4, f * 5.3, 0.15, 'sine', 0.05 * v);
        hiss(0.04, 'highpass', 3000, 2000, 0.7, 0.25 * v);
        break;
      }
      case 'concrete': // office floors: deep, heavy slam
        heavy(() => tone(vary(80), 40, 0.2, 'sine', 0.5 * v));
        hiss(0.15, 'lowpass', vary(700), 150, 1, 0.5 * v);
        grit(v * 0.2, 1800, 5, 0.2);
        break;
      case 'drywall': // dull papery thwack
        tone(vary(200), 120, 0.07, 'triangle', 0.25 * v);
        hiss(0.09, 'lowpass', vary(600), 200, 1.5, 0.45 * v);
        break;
      case 'tile': // ceramic roof tile: clack
        tone(vary(1800), 1600, 0.05, 'triangle', 0.15 * v);
        hiss(0.04, 'bandpass', vary(2600), 2000, 8, 0.4 * v);
        break;
      case 'house': // a hollow wood-frame house: boomy knock
        tone(vary(130), 90, 0.22, 'triangle', 0.4 * v, 0, 0.2);
        hiss(0.12, 'bandpass', vary(850), 500, 2, 0.35 * v);
        break;
    }
  },
  /** A piece knocked off for good: a springy bubble pop. */
  /** A cannonball on steel: a loud whack, then the plate rings like a gong.
   *  Bigger steel rings lower and longer. `far` (0 to 1) arrives late and softer. */
  gong(size: 'big' | 'plate' | 'paddle' = 'big', far = 0) {
    const base = size === 'big' ? 360 : size === 'plate' ? 640 : 860;
    const ring = size === 'big' ? 2.6 : size === 'plate' ? 1.7 : 1.3;
    const f = vary(base, 0.04);
    const v = 1 - far * 0.45;
    const delay = far * 0.16;
    const wet = 0.35 + far * 0.45;
    // The smack of the ball landing
    hiss(0.05, 'highpass', 2600, 1600, 0.8, 0.6 * v, delay);
    heavy(() => tone(f * 0.5, f * 0.45, 0.12, 'triangle', 0.35 * v, delay));
    // Inharmonic partials of a struck plate, the low ones ringing longest.
    // Two close fundamentals beat against each other the way real steel wobbles.
    tone(f, f * 0.995, ring, 'sine', 0.34 * v, delay, wet);
    tone(f * 1.012, f * 1.005, ring * 0.9, 'sine', 0.2 * v, delay, wet);
    tone(f * 2.32, f * 2.3, ring * 0.6, 'sine', 0.16 * v, delay, wet);
    tone(f * 4.25, f * 4.2, ring * 0.35, 'sine', 0.1 * v, delay, wet);
    tone(f * 6.8, f * 6.7, ring * 0.18, 'sine', 0.06 * v, delay);
  },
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
  /** TNT: a crack, a gut-punch of low end, a long rumble, debris raining down and an echo. */
  boom() {
    hiss(0.06, 'highpass', 2400, 1000, 0.7, 0.8);
    heavy(() => {
      tone(50, 22, 1.5, 'sine', 1);
      tone(95, 32, 0.8, 'triangle', 0.6);
      hiss(2.2, 'lowpass', 3200, 45, 0.7, 0.9, 0, 0.3);
    });
    hiss(2.6, 'lowpass', 240, 35, 1, 0.45, 0.15);
    for (let i = 0; i < 16; i++)
      hiss(0.03 + Math.random() * 0.05, 'bandpass', 900 + Math.random() * 3000, 600, 2, 0.08 + Math.random() * 0.1, 0.25 + Math.random() * 1.4);
    hiss(1.2, 'lowpass', 600, 50, 0.7, 0.22, 0.45, 0.6);
    hiss(1.2, 'lowpass', 400, 40, 0.7, 0.1, 0.95, 0.6);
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
