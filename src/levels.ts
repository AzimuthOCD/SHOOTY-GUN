// Level layouts are drawn as ASCII, top row first. The bottom row sits on the rock.
//   C crate    S stone (heavy)    G glass (shatters)    B barrel (rolls)
//   T TNT      = plank (a run of = becomes one plank)   . empty
// A row made only of '=' and '.' is a thin plank row.

export interface LevelDef {
  ammo: number;
  rows: string[];
}

export const LEVELS: LevelDef[] = [
  { ammo: 10, rows: ['..C..', '.CCC.', 'CCCCC'] },
  { ammo: 9, rows: ['C.C.C', '=====', 'C.C.C', '=====', 'C.C.C'] },
  { ammo: 12, rows: ['.GGG.', '.GCG.', '=====', 'CC.CC', 'CC.CC'] },
  { ammo: 12, rows: ['..B..', '.BBB.', '=====', 'C.C.C', 'CCCCC'] },
  { ammo: 11, rows: ['.CCC.', '.CTC.', '.CCC.', 'CCCCC'] },
  { ammo: 12, rows: ['..S..', '.SCS.', '=====', 'S.C.S', 'SCCCS'] },
  {
    ammo: 15,
    rows: ['...C...', '..CGC..', '..CTC..', '.=====.', '.C.C.C.', '.CCCCC.', 'CCCCCCC'],
  },
  { ammo: 14, rows: ['B.....B', 'C..T..C', 'C.CCC.C', '=======', 'G.G.G.G', 'GCGCGCG'] },
  { ammo: 16, rows: ['...S...', '..SSS..', '.CCCCC.', '=======', '.C.T.C.', 'CCCCCCC', 'SSSSSSS'] },
  {
    ammo: 18,
    rows: ['.B.B.B.B.', '=========', '.C.C.C.C.', '.CGCGCGC.', '=========', 'C.C.T.C.C', 'CCCCCCCCC'],
  },
  {
    ammo: 18,
    rows: ['G...G...G', 'C...C...C', 'C.=====.C', 'C.C.T.C.C', '=========', 'SCCCSCCCS', 'SSSSSSSSS'],
  },
  {
    ammo: 20,
    rows: [
      '....T....',
      '...CCC...',
      '..BBBBB..',
      '.=======.',
      '.GCGCGCG.',
      '.C.C.C.C.',
      '=========',
      'CCCCSCCCC',
      'SSCCTCCSS',
    ],
  },
];

// Seeded RNG so generated levels are the same every time you replay them.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Builds endless levels once the hand-made ones run out. */
function generateLevel(index: number): LevelDef {
  const rnd = mulberry32(index * 9973 + 17);
  const cols = 5 + Math.floor(rnd() * 3) * 2; // 5, 7 or 9
  const height = 5 + Math.floor(rnd() * 4); // 5..8
  const rows: string[] = [];
  const pick = (): string => {
    const r = rnd();
    if (r < 0.5) return 'C';
    if (r < 0.65) return 'G';
    if (r < 0.78) return 'S';
    if (r < 0.9) return 'B';
    return 'T';
  };
  for (let y = 0; y < height; y++) {
    const fromTop = y;
    if (fromTop > 0 && fromTop < height - 1 && rnd() < 0.25) {
      rows.push('='.repeat(cols));
      continue;
    }
    // Narrow toward the top to make a rough pyramid.
    const inset = Math.max(0, Math.floor(((height - 1 - y) / height) * (cols / 2) * rnd()));
    let row = '';
    for (let x = 0; x < cols; x++) {
      if (x < inset || x >= cols - inset) row += '.';
      else row += y === height - 1 ? (rnd() < 0.3 ? 'S' : 'C') : rnd() < 0.15 ? '.' : pick();
    }
    rows.push(row);
  }
  const blocks = rows.join('').replace(/[.=]/g, '').length;
  return { ammo: Math.ceil(blocks * 0.55) + 6, rows };
}

export function getLevel(index: number): LevelDef {
  return index < LEVELS.length ? LEVELS[index] : generateLevel(index);
}
