// Tiny synth sound effects so the game ships with zero audio files.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let mix: AudioNode | null = null;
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
    mix = comp;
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

/** Where the music plugs in, once sound has been unlocked. */
export function audioOut() {
  return ctx && mix ? { ctx, out: mix } : null;
}
/** Silence everything while the game is in the background. */
export function sleepAudio(asleep: boolean) {
  if (!ctx) return;
  if (asleep) void ctx.suspend().catch(() => {});
  else void ctx.resume().catch(() => {});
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

/** A slice of filtered noise: the body of thuds, cracks and swooshes. */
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

export type HitMaterial =
  | 'wood'
  | 'barrel'
  | 'adobe'
  | 'stone'
  | 'glass'
  | 'brush'
  | 'grump'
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
  /** A 9mm pistol outdoors: a few milliseconds of hard blast, the ground bouncing it
   *  back right behind it, a short punch of body, then the berms and canyon answering. */
  shoot() {
    const k = vary(1, 0.05);
    // The blast itself: broadband, loudest around 0.5 to 2 kHz, over in a handful of ms
    hiss(0.012, 'highpass', 900 * k, 700, 0.5, 0.95);
    hiss(0.03, 'bandpass', 1300 * k, 800, 0.7, 0.8);
    // Ground reflection a few ms later
    hiss(0.014, 'bandpass', 1700 * k, 1000, 0.8, 0.45, 0.006);
    // A little chest thump, much less than a rifle or a cannon
    heavy(() => tone(170 * k, 70, 0.07, 'sine', 0.5));
    // The crack hanging in the air, then the berm and the canyon wall slapping it back
    hiss(0.22, 'bandpass', 900, 300, 0.6, 0.16, 0.01, 0.7);
    hiss(0.12, 'bandpass', 800, 400, 0.8, 0.07, 0.11, 0.6);
    hiss(0.18, 'lowpass', 650, 200, 0.7, 0.05, 0.38, 0.7);
  },
  /** Mega round: a big-bore magnum, deeper and with more push. */
  bigShoot() {
    hiss(0.016, 'highpass', 700, 500, 0.5, 1);
    hiss(0.05, 'bandpass', 900, 500, 0.7, 0.9);
    hiss(0.018, 'bandpass', 1300, 800, 0.8, 0.5, 0.007);
    heavy(() => {
      tone(110, 45, 0.16, 'sine', 0.8);
      hiss(0.2, 'lowpass', 1400, 120, 0.8, 0.5, 0, 0.3);
    });
    hiss(0.3, 'bandpass', 700, 250, 0.6, 0.2, 0.01, 0.7);
    hiss(0.2, 'lowpass', 600, 150, 0.7, 0.1, 0.14, 0.6);
    hiss(0.25, 'lowpass', 500, 150, 0.7, 0.06, 0.45, 0.7);
  },
  /** Something getting hit, by a ball or by another piece. Every material has its own sound. */
  hit(strength = 1, mat: HitMaterial = 'wood') {
    const v = Math.min(1, Math.max(0.12, strength * 0.35));
    switch (mat) {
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
      case 'grump': // a Grumpkin gets bonked: a grumbly "hmph!"
        tone(vary(210, 0.12), 120, 0.22, 'sawtooth', 0.09 * v);
        tone(vary(140, 0.1), 95, 0.25, 'triangle', 0.18 * v, 0.03);
        hiss(0.12, 'lowpass', vary(900), 300, 1, 0.25 * v);
        break;
      case 'brush': // a dry tumbleweed: soft twiggy crunch
        hiss(0.12, 'lowpass', vary(900), 250, 0.7, 0.4 * v);
        grit(v * 0.35, 2600, 6, 0.08);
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
  /** A round on steel: the bright "ting" of hardened plate. A tiny smack, then inharmonic
   *  plate modes ringing out, two of them close enough to beat. Smaller steel rings higher.
   *  `far` (0 to 1) softens it; `delay` is the time the sound takes to come back. */
  gong(size: 'big' | 'plate' | 'paddle' | 'spinner' = 'big', far = 0, delay = 0) {
    const base = size === 'big' ? 820 : size === 'spinner' ? 1050 : size === 'plate' ? 1500 : 1750;
    const ring = size === 'big' ? 1.3 : size === 'spinner' ? 1.1 : 0.9;
    const f = vary(base, 0.04);
    const v = 1 - far * 0.4;
    const wet = 0.3 + far * 0.5;
    // Lead on steel: a hard, short tick before the ring
    hiss(0.008, 'highpass', 4000, 3000, 0.7, 0.55 * v, delay);
    hiss(0.03, 'bandpass', f * 1.8, f * 1.5, 1.5, 0.3 * v, delay);
    // Plate modes. The fundamental rings longest; the upper ones sparkle and die fast.
    tone(f, f * 0.997, ring, 'sine', 0.3 * v, delay, wet);
    tone(f * 1.009, f * 1.006, ring * 0.85, 'sine', 0.18 * v, delay, wet);
    tone(f * 1.59, f * 1.585, ring * 0.6, 'sine', 0.16 * v, delay, wet);
    tone(f * 2.14, f * 2.13, ring * 0.45, 'sine', 0.12 * v, delay, wet);
    tone(f * 2.92, f * 2.9, ring * 0.3, 'sine', 0.08 * v, delay);
    tone(f * 4.1, f * 4.05, ring * 0.16, 'sine', 0.05 * v, delay);
  },
  /** Knocked steel landing: a dull clunk against the stop or the rock, a short choked ring, a rattle. */
  steelFall(size: 'big' | 'plate' | 'paddle' = 'big', delay = 0, strength = 1) {
    const v = strength;
    const f = vary(size === 'big' ? 210 : size === 'plate' ? 380 : 440, 0.06);
    heavy(() => tone(f * 0.5, f * 0.35, 0.1, 'triangle', 0.4 * v, delay));
    hiss(0.05, 'bandpass', vary(1100), 600, 1.2, 0.45 * v, delay);
    // Steel touching steel: it rings, but it's damped by whatever it's lying on
    tone(f * 3.1, f * 3.08, 0.22, 'sine', 0.12 * v, delay, 0.3);
    tone(f * 5.3, f * 5.25, 0.14, 'sine', 0.07 * v, delay, 0.3);
    // The plate chattering against its stop
    for (let i = 0; i < 3; i++) hiss(0.015, 'bandpass', vary(2400, 0.2), 1800, 3, 0.18 * v * (1 - i * 0.25), delay + 0.03 + i * 0.028);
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
    // A bright run up the scale
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      tone(f, f, 0.45, 'triangle', 0.16, i * 0.09, 0.35);
      tone(f * 2, f * 2, 0.2, 'sine', 0.05, i * 0.09, 0.35);
    });
    tone(1568, 1568, 0.9, 'sine', 0.14, 0.5, 0.6);
    tone(2093, 2093, 0.9, 'sine', 0.08, 0.5, 0.6);
  },
  lose() {
    // Sad trombone, three steps down with a wobble on the last one
    [392, 370, 349].forEach((f, i) => tone(f, f * 0.97, 0.28, 'sawtooth', 0.08, i * 0.3));
    for (let i = 0; i < 6; i++) tone(330, 320, 0.12, 'sawtooth', 0.07, 0.9 + i * 0.1);
    hiss(1.4, 'lowpass', 800, 300, 1, 0.04);
  },
  /** A Grumpkin snickering at you. */
  giggle(deep = false) {
    const k = deep ? 0.55 : 1;
    for (let i = 0; i < 4; i++) tone(vary(430 * k) * (1 - i * 0.05), 330 * k, 0.09, 'square', 0.05, i * 0.1, 0.2);
  },
  /** Boing: a Grumpkin on the hop. */
  hop() {
    tone(vary(180), 420, 0.16, 'sine', 0.16);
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
