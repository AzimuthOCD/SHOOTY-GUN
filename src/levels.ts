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

/** Real buildings, built from studs, drywall, glass and concrete. x is the
 *  centre along the rock; w is width, d is depth (front to back). */
export type Structure =
  | { type: 'house'; x: number; w: number; d: number }
  | { type: 'wall'; x: number; w: number; h: number }
  | { type: 'office'; x: number; w: number; d: number; floors: number }
  | { type: 'tower'; x: number; w: number; d: number; floors: number };

export interface LevelDef {
  ammo: number;
  depth: number;
  rows: string[];
  /** Rock width for structure levels (block levels size the rock from the rows). */
  width?: number;
  structures?: Structure[];
  /** A spinning steel target. Texas star: five plates on a star. Polish star: a bar with
   *  plates above and below. Propeller: a bar with a little star turning on each end.
   *  Hit a plate and it unclips; the weight left decides how it all spins. */
  star?: true | 'texas' | 'polish' | 'propeller';
}

export const LEVELS: LevelDef[] = [
  { ammo: 10, depth: 1, rows: ['C.C.C', 'C.C.C', 'C.C.C'] },
  { ammo: 10, depth: 2, rows: ['.C.', '.C.', 'CCC', 'CCC'] },
  { ammo: 11, depth: 2, rows: ['C...C', 'C...C', 'C.C.C', 'C.C.C', 'CCCCC'] },
  // Drywall on studs
  {
    ammo: 6,
    depth: 1,
    rows: [],
    width: 5,
    structures: [
      { type: 'wall', x: -1.2, w: 2, h: 1.8 },
      { type: 'wall', x: 1.2, w: 2, h: 2.4 },
    ],
  },
  { ammo: 11, depth: 2, rows: ['^.^.^', 'C.C.C', '|.|.|', 'P.P.P', 'CCCCC'] },
  { ammo: 12, depth: 2, rows: ['.G.', 'GCG', 'GCG', 'CGC', 'CGC', 'CCC'] },
  { ammo: 7, depth: 2, rows: [], width: 5, structures: [{ type: 'house', x: 0, w: 3.5, d: 2 }] },
  { ammo: 12, depth: 2, rows: ['.B.', '.B.', 'BCB', 'BCB', 'CCC', 'CCC'] },
  { ammo: 12, depth: 2, rows: ['.O.', '.C.', 'OCO', '|C|', 'PCP', 'CCC'] },
  { ammo: 12, depth: 2, rows: ['.C.', 'CTC', 'CCC', 'CCC', 'CTC', 'CCC'] },
  { ammo: 9, depth: 1, rows: [], star: true },
  { ammo: 10, depth: 2, rows: [], width: 5, structures: [{ type: 'office', x: 0, w: 3, d: 2, floors: 3 }] },
  { ammo: 14, depth: 2, rows: ['.S.', 'SCS', 'SCS', 'SGS', 'SCS', 'SSS'] },
  { ammo: 16, depth: 2, rows: ['..C..', '..G..', '.CTC.', '.CGC.', '.CCC.', 'CCCCC', 'CCCCC'] },
  { ammo: 16, depth: 2, rows: ['B...B', 'C...C', 'C.T.C', 'G.C.G', 'GCCCG', 'GCGCG'] },
  { ammo: 9, depth: 2, rows: [], width: 5, structures: [{ type: 'tower', x: 0, w: 1.8, d: 1.8, floors: 7 }] },
  { ammo: 12, depth: 1, rows: [], star: 'polish' },
  { ammo: 16, depth: 2, rows: ['.S.', 'SSS', 'CCC', 'CTC', 'CCC', 'SCS', 'SSS'] },
  { ammo: 18, depth: 2, rows: ['B.B.B', 'C.C.C', 'CGCGC', 'CCCCC', 'CCTCC', 'CCCCC'] },
  {
    ammo: 11,
    depth: 2,
    rows: [],
    width: 8,
    structures: [
      { type: 'house', x: -2.1, w: 3, d: 2 },
      { type: 'house', x: 2.1, w: 3, d: 2 },
    ],
  },
  { ammo: 20, depth: 2, rows: ['..T..', '.CCC.', '.BBB.', '.GCG.', 'CCGCC', 'CCSCC', 'SCTCS', 'SSCSS'] },
  { ammo: 16, depth: 2, rows: ['.^.^.', '.C.C.', '.|.|.', '.P.P.', '.C.C.', '.|.|.', '.P.P.', 'SSSSS'] },
  { ammo: 10, depth: 1, rows: [], star: 'propeller' },
  { ammo: 18, depth: 2, rows: ['.O.O.', '.C.C.', '.|T|.', '.PCP.', 'C|C|C', 'CPCPC'] },
  // Downtown
  {
    ammo: 16,
    depth: 2,
    rows: [],
    width: 9,
    structures: [
      { type: 'house', x: -3.2, w: 2.4, d: 2 },
      { type: 'tower', x: 0, w: 1.8, d: 1.8, floors: 7 },
      { type: 'office', x: 3.2, w: 2.4, d: 2, floors: 4 },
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
  // Every fourth endless level is a Texas star, with a little less ammo each lap.
  if (index % 4 === 2) {
    const kind = (['texas', 'polish', 'propeller'] as const)[Math.floor(index / 4) % 3];
    const plates = kind === 'texas' ? 5 : kind === 'polish' ? 8 : 6;
    return { ammo: plates + Math.max(2, 5 - Math.floor((index - 14) / 8)), depth: 1, rows: [], star: kind };
  }
  const rnd = mulberry32(index * 9973 + 17);
  // Every fourth endless level is a bit of town.
  if (index % 4 === 0) {
    const pick = Math.floor(rnd() * 4);
    const floors = 4 + Math.floor(rnd() * 4);
    const towns: LevelDef[] = [
      { ammo: 12, depth: 2, rows: [], width: 8, structures: [{ type: 'house', x: -2.1, w: 3, d: 2 }, { type: 'office', x: 2.1, w: 3, d: 2, floors: 3 }] },
      { ammo: 12, depth: 2, rows: [], width: 7, structures: [{ type: 'tower', x: -1.6, w: 1.8, d: 1.8, floors }, { type: 'tower', x: 1.6, w: 1.8, d: 1.8, floors: Math.max(3, floors - 2) }] },
      { ammo: 12, depth: 2, rows: [], width: 9, structures: [{ type: 'house', x: -3.2, w: 2.4, d: 2 }, { type: 'house', x: 0, w: 2.4, d: 2 }, { type: 'house', x: 3.2, w: 2.4, d: 2 }] },
      { ammo: 16, depth: 2, rows: [], width: 9, structures: [{ type: 'office', x: -3, w: 2.6, d: 2, floors: 4 }, { type: 'tower', x: 0.4, w: 1.8, d: 1.8, floors }, { type: 'wall', x: 3.3, w: 2, h: 1.8 }] },
    ];
    return towns[pick];
  }
  // Tall and narrow: 3 or 5 wide, 5 to 9 high. Built from the bottom up so every
  // block has something under it.
  const cols = rnd() < 0.5 ? 3 : 5;
  const height = 5 + Math.floor(rnd() * 5);
  const depth = rnd() < 0.3 ? 1 : 2;
  const pick = (): string => {
    const r = rnd();
    if (r < 0.5) return 'C';
    if (r < 0.65) return 'G';
    if (r < 0.78) return 'S';
    if (r < 0.86) return 'B';
    if (r < 0.93) return 'O';
    return 'T';
  };
  const bottomUp: string[] = [];
  for (let y = 0; y < height; y++) {
    let row = '';
    for (let x = 0; x < cols; x++) {
      const below = y === 0 ? 'S' : bottomUp[y - 1][x];
      // Nothing on top of an empty cell or a rolling snowball; thin out toward the top.
      const open = below === '.' || below === 'O' || rnd() < (y / height) * 0.45;
      row += y === 0 ? (rnd() < 0.3 ? 'S' : 'C') : open ? '.' : pick();
    }
    if (!/[^.]/.test(row)) break;
    bottomUp.push(row);
  }
  const rows = bottomUp.reverse();
  const tall = rows.length;
  // Swap some stacked pairs for tall pillars.
  for (let y = 1; y < tall; y++) {
    for (let x = 0; x < cols; x++) {
      const ok = (c: string) => c !== '.' && c !== '|' && c !== 'O';
      if (ok(rows[y][x]) && ok(rows[y - 1][x]) && rnd() < 0.12) {
        rows[y] = rows[y].slice(0, x) + 'P' + rows[y].slice(x + 1);
        rows[y - 1] = rows[y - 1].slice(0, x) + '|' + rows[y - 1].slice(x + 1);
      }
    }
  }
  // A gingerbread roof on top now and then.
  if (rnd() < 0.4) rows.unshift(rows[0].replace(/[^.]/g, (c) => (c === 'O' || c === '|' ? '.' : '^')));
  const front = rows.join('').replace(/[.=|]/g, '').length;
  return { ammo: Math.ceil(front * 0.6) + 6 + depth * 2, depth, rows };
}

export function getLevel(index: number): LevelDef {
  return index < LEVELS.length ? LEVELS[index] : generateLevel(index);
}
