// Background tunes, played by little synth voices so there are still no audio files.
// Out in the desert: a slow original tune in A minor. Kid mode: old carols (all public domain)
// on a music box, with sleigh bells.
import { audioOut } from './audio';

type Theme = 'desert' | 'xmas';
interface Song {
  /** Beats a minute. */
  bpm: number;
  /** Beats in a bar: one chord each. */
  bar: number;
  /** note:beats, '-' rests. */
  melody: string;
  chords: string;
  bells?: boolean;
}

const SONGS: Record<Theme, Song[]> = {
  desert: [
    {
      bpm: 84,
      bar: 4,
      melody:
        'A4:1.5 C5:.5 E5:2 D5:1 C5:.5 A4:.5 G4:2 A4:1.5 C5:.5 D5:1 E5:1 A4:3 -:1 ' +
        'E5:1.5 G5:.5 A5:2 G5:1 E5:.5 D5:.5 C5:2 D5:1 E5:.5 D5:.5 C5:1 G4:1 A4:3 -:1 ' +
        '-:4 E4:1 A4:.5 B4:.5 C5:2 B4:1 G4:.5 E4:.5 G4:2 A4:3 -:1',
      chords: 'Am G F Am Am C G Am Am F G Am',
    },
  ],
  xmas: [
    {
      // Jingle Bells (1857)
      bpm: 168,
      bar: 4,
      bells: true,
      melody:
        'E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 ' +
        'F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2 ' +
        'E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 ' +
        'F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 G5:1 G5:1 F5:1 D5:1 C5:4',
      chords: 'C C C C F C G G C C C C F C G C',
    },
    {
      // Deck the Halls (traditional)
      bpm: 144,
      bar: 4,
      bells: true,
      melody:
        'G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2 ' +
        'G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2 ' +
        'D5:1.5 E5:.5 F5:1 D5:1 E5:1.5 F5:.5 G5:1 D5:1 E5:.5 F#5:.5 G5:1 A5:.5 B5:.5 C6:1 B5:1 A5:1 G5:2 ' +
        'G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5 E5:1 D5:1 C5:2',
      chords: 'C C G C C C G C G C G G C C F C',
    },
    {
      // We Wish You a Merry Christmas (traditional)
      bpm: 160,
      bar: 3,
      bells: true,
      melody:
        '-:2 G4:1 C5:1 C5:.5 D5:.5 C5:.5 B4:.5 A4:1 A4:1 A4:1 D5:1 D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1 G4:1 ' +
        'E5:1 E5:.5 F5:.5 E5:.5 D5:.5 C5:1 A4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:2 -:1',
      chords: 'C C F D G E Am F C',
    },
  ],
};

const CHORDS: Record<string, string[]> = {
  C: ['C3', 'E4', 'G4'],
  F: ['F2', 'F4', 'A4'],
  G: ['G2', 'D4', 'G4'],
  D: ['D3', 'F#4', 'A4'],
  E: ['E2', 'E4', 'G#4'],
  Am: ['A2', 'C4', 'E4'],
};

const STEPS: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
function hz(note: string) {
  const oct = Number(note.slice(-1));
  return 440 * 2 ** ((STEPS[note.slice(0, -1)] + (oct - 4) * 12 - 9) / 12);
}

interface Note {
  at: number;
  dur: number;
  hz: number;
  voice: 'lead' | 'chord' | 'bass' | 'bell';
}
/** The whole song as timed notes, in seconds from its start. */
function score(song: Song) {
  const beat = 60 / song.bpm;
  const notes: Note[] = [];
  let t = 0;
  for (const word of song.melody.split(' ')) {
    const [n, len] = word.split(':');
    const dur = Number(len) * beat;
    if (n !== '-') notes.push({ at: t, dur, hz: hz(n), voice: 'lead' });
    t += dur;
  }
  song.chords.split(' ').forEach((c, i) => {
    const at = i * song.bar * beat;
    const [bass, ...rest] = CHORDS[c];
    notes.push({ at, dur: song.bar * beat, hz: hz(bass), voice: 'bass' });
    for (let b = 1; b < song.bar; b += song.bar === 4 ? 2 : 1) rest.forEach((r, k) => notes.push({ at: at + b * beat + k * 0.02, dur: beat, hz: hz(r), voice: 'chord' }));
    if (song.bells) for (let b = 0; b < song.bar; b++) notes.push({ at: at + b * beat, dur: 0.06, hz: 0, voice: 'bell' });
  });
  notes.sort((a, b) => a.at - b.at);
  return { notes, length: Math.max(t, song.chords.split(' ').length * song.bar * beat) };
}

let on = true;
let theme: Theme = 'desert';
let quiet = false;
let bus: GainNode | null = null;
let hush: AudioBuffer | null = null;
let songNo = 0;
let playing: ReturnType<typeof score> | null = null;
let startAt = 0;
let nextNote = 0;
let played = 0;

const LEVEL = 0.2;
/** Seconds of quiet between songs, so it never wears you out. */
const REST = 6;

function play(c: AudioContext, n: Note, at: number) {
  const g = c.createGain();
  g.connect(bus!);
  played++;
  if (n.voice === 'bell') {
    if (!hush) {
      hush = c.createBuffer(1, c.sampleRate * 0.1, c.sampleRate);
      const d = hush.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = hush;
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7500;
    g.gain.setValueAtTime(0.12, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.07);
    src.connect(f).connect(g);
    src.start(at);
    src.onended = () => g.disconnect();
    return;
  }
  const o = c.createOscillator();
  const [type, vol, ring]: [OscillatorType, number, number] =
    n.voice === 'lead' ? ['triangle', 0.5, 1.1] : n.voice === 'bass' ? ['triangle', 0.5, 1.4] : ['sine', 0.16, 0.6];
  o.type = type;
  o.frequency.value = n.hz;
  const end = at + Math.max(n.dur, 0.25) * ring;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, end);
  o.connect(g);
  o.start(at);
  o.stop(end + 0.02);
  o.onended = () => g.disconnect();
}

/** Lines up the next half second or so of notes. */
function pump() {
  const a = audioOut();
  if (!a || !on || a.ctx.state !== 'running') return;
  const c = a.ctx;
  if (!bus) {
    bus = c.createGain();
    bus.gain.value = quiet ? LEVEL * 0.4 : LEVEL;
    bus.connect(a.out);
  }
  if (!playing) {
    const list = SONGS[theme];
    playing = score(list[songNo++ % list.length]);
    startAt = c.currentTime + 0.3;
    nextNote = 0;
  }
  // Came back after a long gap (the timer stops in the background): pick up from here.
  const late = c.currentTime - startAt - (playing.notes[nextNote]?.at ?? Infinity);
  if (late > 0.5) startAt += late;
  while (nextNote < playing.notes.length && startAt + playing.notes[nextNote].at < c.currentTime + 0.7) {
    const n = playing.notes[nextNote++];
    play(c, n, Math.max(c.currentTime, startAt + n.at));
  }
  if (c.currentTime > startAt + playing.length + REST) playing = null;
}
setInterval(pump, 200);

/** Fades out whatever's lined up and lets go of it. */
function cut() {
  playing = null;
  const old = bus;
  bus = null;
  if (!old) return;
  const t = old.context.currentTime;
  old.gain.setTargetAtTime(0, t, 0.08);
  setTimeout(() => old.disconnect(), 700);
}

export function setMusic(want: boolean) {
  if (on === want) return;
  on = want;
  if (!on) cut();
}
export function setMusicTheme(t: Theme) {
  if (t === theme) return;
  theme = t;
  songNo = 0;
  cut();
}
/** Softer behind a menu. */
export function setMusicQuiet(q: boolean) {
  if (q === quiet) return;
  quiet = q;
  bus?.gain.setTargetAtTime(q ? LEVEL * 0.4 : LEVEL, bus.context.currentTime, 0.2);
}
/** For tests: how many notes have been played, and whether every song's melody fills its bars. */
export function musicInfo() {
  const off = Object.values(SONGS)
    .flat()
    .filter((s) => {
      const beats = s.melody.split(' ').reduce((n, w) => n + Number(w.split(':')[1]), 0);
      return Math.abs(beats - s.chords.split(' ').length * s.bar) > 0.01;
    }).length;
  return { played, on, theme, off };
}
