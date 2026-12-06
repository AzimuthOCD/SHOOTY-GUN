// Tiny synth sound effects so the game ships with zero audio files.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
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
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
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

function tone(freq: number, endFreq: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
  if (!ready()) return;
  const c = ctx!;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function burst(dur: number, filterFreq: number, vol: number) {
  if (!ready()) return;
  const c = ctx!;
  const t = c.currentTime;
  const src = noise(c);
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(filterFreq, t);
  f.frequency.exponentialRampToValueAtTime(80, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(master!);
  src.start(t);
  src.stop(t + dur);
}

export const sfx = {
  // Arcade pop: a bassy thoomp, a bright little pop on top and a puff of air.
  shoot() {
    tone(190, 48, 0.2, 'sine', 0.55);
    tone(140, 60, 0.12, 'triangle', 0.3);
    tone(900, 320, 0.05, 'triangle', 0.16);
    burst(0.07, 1400, 0.18);
  },
  bigShoot() {
    tone(260, 60, 0.3, 'sawtooth', 0.25);
    burst(0.25, 1500, 0.4);
  },
  hit(strength = 1) {
    tone(180 + Math.random() * 80, 90, 0.07, 'triangle', Math.min(0.25, 0.08 * strength));
  },
  pop() {
    const f = 500 + Math.random() * 300;
    tone(f, f * 2.2, 0.12, 'sine', 0.2);
  },
  glass() {
    tone(1800, 2600, 0.08, 'triangle', 0.12);
    burst(0.18, 6000, 0.18);
  },
  boom() {
    tone(120, 30, 0.6, 'sine', 0.5);
    burst(0.7, 1200, 0.6);
  },
  win() {
    // Bright rising chime with a shimmer of bells
    [784, 988, 1175, 1568].forEach((f, i) => {
      tone(f, f, 0.5, 'sine', 0.16, i * 0.11);
      tone(f * 2.76, f * 2.76, 0.25, 'sine', 0.05, i * 0.11);
    });
    for (let i = 0; i < 6; i++) tone(4200 + i * 150, 3800, 0.06, 'triangle', 0.04, 0.05 + i * 0.07);
  },
  lose() {
    [392, 330, 262].forEach((f, i) => tone(f, f * 0.95, 0.3, 'triangle', 0.18, i * 0.18));
  },
  click() {
    tone(700, 900, 0.05, 'square', 0.08);
  },
  coin() {
    tone(988, 988, 0.06, 'square', 0.08);
    tone(1319, 1319, 0.12, 'square', 0.08, 0.06);
  },
};
