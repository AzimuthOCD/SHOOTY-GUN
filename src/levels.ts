// Level layouts are drawn as the FRONT view in ASCII, top row first.
// Every character is extruded backward `depth` blocks, so a 5x3 front with
// depth 2 is a 5 wide, 3 tall, 2 deep tower. The bottom row sits on the rock.
//   C crate    S stone (heavy)    G glass (shatters)    B barrel (upright drum)
//   T TNT      = plank (a run of = becomes one slab across the full depth)
//   O snowball (rolls, poofs when hit)
//   ^ gingerbread roof (a snowy wedge across the full depth)
//   P pillar: a tall column that runs up through every | stacked above it
//   . empty
// A row made only of '=' and '.' is a thin plank row.

export interface LevelDef {
  ammo: number;
  depth: number;
  rows: string[];
  /** A Texas star: five weighted plates on a spinning star. Hit a plate and it
   *  drops off; the leftover weight spins the star unless the gap is on top. */
  star?: boolean;
}

export const LEVELS: LevelDef[] = [
  { ammo: 10, depth: 1, rows: ['..C..', '.CCC.', 'CCCCC'] },
  { ammo: 10, depth: 2, rows: ['.CCC.', 'CCCCC'] },
  { ammo: 11, depth: 2, rows: ['C.C.C', '=====', 'C.C.C', '=====', 'C.C.C'] },
  { ammo: 11, depth: 2, rows: ['^^^^^', '=====', '|.|.|', 'P.P.P', 'CCCCC'] },
  { ammo: 12, depth: 2, rows: ['.GGG.', '.GCG.', '=====', 'CC.CC', 'CC.CC'] },
  { ammo: 12, depth: 2, rows: ['..B..', '.BBB.', '=====', 'C.C.C', 'CCCCC'] },
  { ammo: 12, depth: 2, rows: ['.OOO.', '=====', '|.C.|', 'P.C.P', 'CCCCC'] },
  { ammo: 12, depth: 2, rows: ['.CCC.', '.CTC.', '.CCC.', 'CCCCC'] },
  { ammo: 9, depth: 1, rows: [], star: true },
  { ammo: 14, depth: 2, rows: ['..S..', '.SCS.', '=====', 'S.C.S', 'SCCCS'] },
  {
    ammo: 16,
    depth: 2,
    rows: ['...C...', '..CGC..', '..CTC..', '.=====.', '.C.C.C.', '.CCCCC.', 'CCCCCCC'],
  },
  { ammo: 16, depth: 2, rows: ['B.....B', 'C..T..C', 'C.CCC.C', '=======', 'G.G.G.G', 'GCGCGCG'] },
  {
    ammo: 18,
    depth: 2,
    rows: ['...S...', '..SSS..', '.CCCCC.', '=======', '.C.T.C.', 'CCCCCCC'],
  },
  {
    ammo: 20,
    depth: 2,
    rows: ['.B.B.B.B.', '=========', '.C.C.C.C.', '.CGCGCGC.', '=========', 'C.C.T.C.C', 'CCCCCCCCC'],
  },
  {
    ammo: 22,
    depth: 2,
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
  { ammo: 16, depth: 2, rows: ['..^..', '.===.', '.|.|.', '.P.P.', '=====', '|.|.|', 'P.P.P', 'SSSSS'] },
  { ammo: 18, depth: 2, rows: ['.O.O.O.', '.=====.', '.|.T.|.', '.P.C.P.', '=======', '|C|C|C|', 'PCPCPCP'] },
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
  // Every fourth endless level is a Texas star, with a little less ammo each lap.
  if (index % 4 === 2) return { ammo: Math.max(6, 9 - Math.floor((index - 14) / 8)), depth: 1, rows: [], star: true };
  const rnd = mulberry32(index * 9973 + 17);
  const cols = 5 + Math.floor(rnd() * 3) * 2; // 5, 7 or 9
  const height = 4 + Math.floor(rnd() * 4); // 4..7
  const depth = rnd() < 0.3 ? 3 : 2;
  const rows: string[] = [];
  const pick = (): string => {
    const r = rnd();
    if (r < 0.5) return 'C';
    if (r < 0.65) return 'G';
    if (r < 0.78) return 'S';
    if (r < 0.86) return 'B';
    if (r < 0.93) return 'O';
    return 'T';
  };
  for (let y = 0; y < height; y++) {
    if (y > 0 && y < height - 1 && rnd() < 0.25) {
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
  // Swap some stacked pairs for tall pillars.
  for (let y = 1; y < height; y++) {
    if (/^[=.]+$/.test(rows[y]) || /^[=.]+$/.test(rows[y - 1])) continue;
    for (let x = 0; x < cols; x++) {
      if (rows[y][x] !== '.' && rows[y - 1][x] !== '.' && rows[y - 1][x] !== '|' && rows[y][x] !== '|' && rnd() < 0.12) {
        rows[y] = rows[y].slice(0, x) + 'P' + rows[y].slice(x + 1);
        rows[y - 1] = rows[y - 1].slice(0, x) + '|' + rows[y - 1].slice(x + 1);
      }
    }
  }
  // A gingerbread roof on top now and then.
  if (rnd() < 0.4) rows.unshift(rows[0].replace(/[^.=]/g, '^').replace(/=/g, '^'));
  const front = rows.join('').replace(/[.=|]/g, '').length;
  return { ammo: Math.ceil(front * 0.6) + 6 + depth * 2, depth, rows };
}

export function getLevel(index: number): LevelDef {
  return index < LEVELS.length ? LEVELS[index] : generateLevel(index);
}
