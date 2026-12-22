// Level layouts are drawn as the FRONT view in ASCII, top row first.
// Every character is extruded backward `depth` blocks, so a 5x3 front with
// depth 2 is a 5 wide, 3 tall, 2 deep tower. The bottom row sits on the rock.
//   C crate    S stone (heavy)    G glass (shatters)    B barrel (upright drum)
//   T TNT      = plank (a run of = becomes one slab across the full depth)
//   O tumbleweed (rolls, poofs when hit)
//   ^ tin roof (a corrugated wedge across the full depth)
//   P pillar: a tall column that runs up through every | stacked above it
//   H brick wall: a section of wall standing on end, as tall as the | stacked above it. Wide
//     and thin front to back, so a hit tips it over backward into the next one.
//   W one-ton iron weight: shotproof, crushes whatever it falls on, doesn't count as a target
//   I sheet steel: never breaks from a shot, just skates away; whatever sits on it slides too
//   L log: lies front to back, rolls once it's loose
//   # concrete beam: a run of # is one heavy lintel across the whole run (a row of its own)
// Anything that falls more than about a metre takes damage, and heavy pieces crush what
// they land on, so the way in is usually the leg or layer that holds the load up.
//   . empty
// A row made only of '=' and '.' is a thin plank row.

/** Real buildings, built from studs, drywall, glass and concrete. x is the
 *  centre along the rock; w is width, d is depth (front to back). */
export type Structure =
  | { type: 'house'; x: number; w: number; d: number }
  | { type: 'wall'; x: number; w: number; h: number }
  | { type: 'office'; x: number; w: number; d: number; floors: number }
  | { type: 'tower'; x: number; w: number; d: number; floors: number };

/** A floating rock of its own. x is its centre left to right, z how far it sits
 *  behind the front rock, y how much higher its top is. w and d size the rock
 *  (they default to fit the rows). Everything else works like a one-rock level. */
/** Practical-shooting steel, standing on a platform. x (and z, forward and back) are
 *  offsets from the platform's middle.
 *   ipsc: a steel silhouette on a stand; takes `hits` (2) to knock over.
 *   rack: six round plates in a row; each falls with one hit.
 *   tree: a dueling tree; each paddle pops off with one hit.
 *   star: a Texas star (or Polish star or propeller) on its own post. */
export type SteelDef =
  | { type: 'ipsc'; x: number; z?: number; hits?: number }
  | { type: 'rack'; x: number; z?: number }
  | { type: 'tree'; x: number; z?: number }
  /** Close range only: at distance you can't hit it fast enough to spin it. */
  | { type: 'spinner'; x: number; z?: number }
  | { type: 'star'; x: number; z?: number; kind?: 'texas' | 'polish' | 'propeller' };

export interface Platform {
  /** Long range: steel standing on the ground this many yards from the gun, with a distance sign. */
  yards?: number;
  x: number;
  z?: number;
  y?: number;
  w?: number;
  d?: number;
  depth?: number;
  rows?: string[];
  structures?: Structure[];
  steel?: SteelDef[];
  /** A long-range rock: left out of the camera framing, with an arrow over its steel. */
  far?: boolean;
}

/** Joins two platforms (by index). Level ones get a wooden bridge you can knock
 *  out, with `rows` stacked on its middle; ones at different heights stand apart. */
export interface Bridge {
  a: number;
  b: number;
  rows?: string[];
}

export interface LevelDef {
  ammo: number;
  /** Puzzle levels: the name shows as the level starts, the tip in a banner under it,
   *  and `par` fixes the par (the known solution); the ammo is then exactly `ammo`. */
  name?: string;
  tip?: string;
  par?: number;
  depth: number;
  rows: string[];
  /** A practical-shooting stage: its name shows when it starts. */
  stage?: string;
  /** Several rocks: when set, rows/structures above are ignored. */
  platforms?: Platform[];
  bridges?: Bridge[];
  /** Rock width for structure levels (block levels size the rock from the rows). */
  width?: number;
  structures?: Structure[];
  /** A spinning steel target. Texas star: five plates on a star. Polish star: a bar with
   *  plates above and below. Propeller: a bar with a little star turning on each end.
   *  Hit a plate and it unclips; the weight left decides how it all spins. */
  star?: true | 'texas' | 'polish' | 'propeller';
}

// Puzzle levels: each one has a right way in, and the ammo to match. Every one is built
// around a weak point: find the leg, the layer or the charge that holds it all up.
const PUZZLES: LevelDef[] = [
  { name: 'DOMINOES', tip: 'Tip the front one and watch.', ammo: 6, par: 4, depth: 5, rows: ['|.|.|.|', '|.|.|.|', 'H.H.H.H'] },
  { name: 'POWDER KEG', tip: 'Drop the TNT.', ammo: 10, par: 6, depth: 1, rows: ['CCCCC', 'CCTCC', 'CSGSC', 'CSGSC', 'SSGSS'] },
  { name: 'HEAVY TOP', tip: 'Those weights are a ton each. Let them through.', ammo: 6, par: 3, depth: 1, rows: ['WWWWW', 'GGGGG', 'CCCCC', 'CCCCC', 'CCCCC', 'CCCCC'] },
  { name: 'TNT CORE', tip: 'Stone is tough. Find the soft middle.', ammo: 11, par: 7, depth: 1, rows: ['SSSSS', 'SSSSS', 'SSTSS', 'SSSSS', 'GGGGG'] },
  { name: 'DEAD WEIGHT', tip: 'A falling ton crushes stone.', ammo: 9, par: 5, depth: 1, rows: ['W...W', 'G...G', 'SCCCS', 'SCCCS', 'SCCCS', 'SCCCS', 'SCCCS'] },
  { name: 'SLICK SHELF', tip: 'Sheet steel is slick. Pull the glass out from under it.', ammo: 12, par: 7, depth: 2, rows: ['|.|.|', 'H.H.H', 'IIIII', 'GGGGG'] },
  { name: 'TIMBER', tip: 'Glass legs. Kick them out.', ammo: 11, par: 6, depth: 3, rows: ['|.|.|.|', '|.|.|.|', 'H.H.H.H', 'G.G.G.G'] },
  { name: 'LOG ROLL', tip: 'Logs roll. Give them a slope.', ammo: 21, par: 14, depth: 1, rows: ['L.L.L.L', 'CCCCCCC', 'CSCSCSC', 'GGGGGGG'] },
  { name: 'LOAD BEARING', tip: 'Iron on one side, glass on the other.', ammo: 16, par: 10, depth: 1, rows: ['CCCCC', 'SCSCS', 'CCCCC', 'IIIII', 'WWGGG'] },
  {
    name: 'COUNTING HOUSE',
    tip: 'Two vaults. Each has a weak spot.',
    ammo: 26,
    par: 18,
    depth: 1,
    rows: [],
    platforms: [
      { x: -3, depth: 1, rows: ['CCTCC', 'CSGSC', 'CSGSC', 'SSGSS'] },
      { x: 3, depth: 1, rows: ['CSCSC', 'SCSCS', 'IIIII', 'GGGGG'] },
    ],
  },
];

// Brick walls (H) stand on end and tip over backward: lined up front to back they go down
// like dominoes, so one good shot can take a whole row.
const twin = (rows: string[], depth = 2, bridge: string[] = ['C', 'C']): LevelDef => ({
  ammo: 12,
  depth,
  rows: [],
  platforms: [
    // A little room at the edges, so the bridge's ends don't lean on the walls.
    { x: -2.35, w: 3.8, depth, rows },
    { x: 2.35, w: 3.8, depth, rows },
  ],
  bridges: [{ a: 0, b: 1, rows: bridge }],
});

// Every block level has at least 20 targets, and they get bigger as you go.
export const LEVELS: LevelDef[] = [
  { ammo: 10, depth: 1, rows: ['CCCCC', 'CCCCC', 'CCCCC', 'CCCCC'] },
  // A ranch shack: adobe walls, two windows, a tin roof
  { ammo: 10, depth: 2, rows: ['^^^^^', 'SGCGS', 'SCCCS'] },
  // The first brick walls: knock one over backward
  { ammo: 9, depth: 2, rows: ['|.|.|', 'H.H.H', 'CCCCC', 'CCCCC'] },
  // A water tank: oil drums on a plank deck, up on crates
  { ammo: 10, depth: 2, rows: ['.BBB.', '=====', 'C.C.C', 'C.C.C', 'SSSSS'] },
  { ammo: 11, depth: 2, rows: ['^.^.^', 'C.C.C', '|.|.|', 'P.P.P', 'CCCCC', 'CCCCC'] },
  { ammo: 11, depth: 3, rows: ['|.|.|', '|.|.|', 'H.H.H', 'SCSCS'] },
  // A skyline: the middle one stands tallest
  { ammo: 10, depth: 3, rows: ['..|..', '|.|.|', '|.|.|', 'H.H.H', 'CCCCC', 'CCCCC'] },
  // Twin rocks with a bridge
  {
    ammo: 12,
    depth: 2,
    rows: [],
    platforms: [
      { x: -3.4, rows: ['.CC.', 'CCCC', 'CGCC'] },
      { x: 3.4, rows: ['.CC.', 'CCCC', 'CCGC'] },
    ],
    bridges: [{ a: 0, b: 1, rows: ['C', 'C'] }],
  },
  { ammo: 12, depth: 3, rows: ['|.B.|', '|.B.|', 'H.B.H', 'CCCCC'] },
  { ammo: 12, depth: 2, rows: ['.O.O.', '.C.C.', 'OCOCO', '|C|C|', 'PCPCP', 'CCCCC'] },
  { ammo: 12, depth: 2, rows: ['....T..', '|.|.CCC', '|.|.CCC', 'H.H.CCC'] },
  // Two rocks: a low wall in front, a tower off to the side behind it
  {
    ammo: 14,
    depth: 2,
    rows: [],
    platforms: [
      { x: 0, rows: ['C.C.C', 'CCCCC'] },
      { x: 0, z: 5, rows: ['.B.', 'CGC', 'CCC', 'CTC', 'CCC'] },
    ],
  },
  // Dominoes, five deep
  { ammo: 9, depth: 5, rows: ['|.|.|.|', '|.|.|.|', 'H.H.H.H'] },
  twin(['|.|', '|.|', 'H.H', 'CCC'], 3),
  { ammo: 10, depth: 2, rows: ['|.|.|.|', '|.|.|.|', 'H.H.H.H', 'GCGCGCG'] },
  { ammo: 12, depth: 3, rows: ['|...|', 'H.T.H', 'CCCCC', 'CCCCC'] },
  // Two stories: a brick wall standing on a crate between two more
  { ammo: 16, depth: 2, rows: ['..|..', '.|H|.', '.HCH.', 'CCCCC', 'CCCCC'] },
  // A brick wall with windows
  { ammo: 16, depth: 2, rows: ['|G|G|G|', 'HGHGHGH', 'SSSSSSS'] },
  { ammo: 9, depth: 2, rows: ['|.....|', '|.|.|.|', 'H.H.H.H', 'SSSSSSS'] },
  { ammo: 12, depth: 4, rows: ['.|.|.', '.H.H.', 'CCCCC'] },
  // A low wall in front, a row of brick walls behind it
  {
    ammo: 14,
    depth: 2,
    rows: [],
    platforms: [
      { x: 0, rows: ['C.C.C', 'CCCCC'] },
      { x: 0, z: 5, depth: 3, rows: ['|.|.|', '|.|.|', 'H.H.H'] },
    ],
  },
  twin(['|.|', '|.|', 'H.H', 'CCC', 'CCC'], 2, ['B', 'C', 'C']),
  // Three rocks
  {
    ammo: 18,
    depth: 2,
    rows: [],
    platforms: [
      { x: 0, rows: ['C...C', 'CC.CC', 'CCCCC'] },
      { x: 0, z: 4.5, rows: ['.C.', 'CGC', 'CCC'] },
      { x: 0, z: 9, rows: ['^.^', 'C.C', '|.|', 'P.P', 'CCC'] },
    ],
  },
  // Brick walls on sheet steel: they skate as they fall
  { ammo: 16, depth: 3, rows: ['|.|.|', 'H.H.H', 'IIIII', 'SCCCS'] },
  { ammo: 16, depth: 2, rows: ['|.T.|', '|.C.|', 'H.C.H', 'CCCCC'] },
  { ammo: 11, depth: 3, rows: ['|.|.|.|', 'H.H.H.H', 'GGGGGGG'] },
  { ammo: 18, depth: 2, rows: ['...|...', '.|.|.|.', '.H.H.H.', 'SSCTCSS', 'SCCCCCS'] },
  // A pueblo: stepped adobe with windows
  { ammo: 16, depth: 2, rows: ['..SS...', '.SSSS..', 'SSGSSGS', 'SCSSSCS'] },
  { ammo: 10, depth: 4, rows: ['|...|', 'H.T.H', 'CCCCC'] },
  // Two brick-wall rocks, and a row of brick walls behind them
  {
    ammo: 16,
    depth: 2,
    rows: [],
    platforms: [
      { x: -2.35, rows: ['|.|', 'H.H', 'CCC'] },
      { x: 2.35, rows: ['|.|', 'H.H', 'CCC'] },
      { x: 0, z: 5, w: 7.3, rows: ['|.|.|.|', '|.|.|.|', 'H.H.H.H'] },
    ],
  },
  // Three rocks in a row, two bridges, a tall tower in the middle
  {
    ammo: 20,
    depth: 2,
    rows: [],
    platforms: [
      { x: -4.7, rows: ['C.C', 'CGC', 'CCC'] },
      { x: 0, rows: ['.T.', '.C.', 'CGC', 'CSC', 'CCC', 'SCS'] },
      { x: 4.7, rows: ['C.C', 'CGC', 'CCC'] },
    ],
    bridges: [
      { a: 0, b: 1, rows: ['O', 'C'] },
      { a: 1, b: 2, rows: ['O', 'C'] },
    ],
  },
  { ammo: 18, depth: 2, rows: ['.W.W.', '.C.C.', '.|T|.', '.PCP.', 'C|C|C', 'CPCPC'] },
  // The big one: a wide, deep fort with two keeps behind it
  {
    ammo: 24,
    depth: 2,
    rows: [],
    platforms: [
      { x: 0, depth: 3, rows: ['B.C.C.B', 'CCCGCCC'] },
      { x: -2.35, z: 6, rows: ['.C.', 'CGC', 'CCC'] },
      { x: 2.35, z: 6.5, w: 3.3, rows: ['.^.', '.C.', 'CTC', 'C|C', 'CPC', 'CCC'] },
    ],
    bridges: [{ a: 1, b: 2 }],
  },
  { ammo: 16, depth: 2, rows: ['|.|.|.|', '|.|.|.|', 'H.H.H.H', 'CTCCCTC', 'CCCCCCC'] },
  // Downtown: brick walls of different heights
  {
    ammo: 16,
    depth: 3,
    rows: [],
    platforms: [
      { x: -2.35, depth: 3, rows: ['..|', '|.|', 'H.H', 'SSS'] },
      { x: 2.35, depth: 3, rows: ['|..', '|.|', 'H.H', 'SSS'] },
    ],
  },
  { ammo: 14, depth: 3, rows: ['|.|.|', '|.|.|', 'H.H.H', 'G.G.G', 'CCCCC'] },
  // A run of big ones to finish
  { ammo: 10, depth: 5, rows: ['|.|.|.|', '|.|.|.|', '|.|.|.|', 'H.H.H.H'] },
  twin(['|.|', 'H.H', 'TCT', 'CCC'], 2, ['B', 'C']),
  { ammo: 14, depth: 3, rows: ['.|.|.', '.H.H.', 'CGCGC', 'CCCCC'] },
  { ammo: 14, depth: 2, rows: ['|.|.|.|', 'H.H.H.H', 'IIIIIII', 'SSSSSSS'] },
  {
    ammo: 20,
    depth: 2,
    rows: [],
    platforms: [
      { x: 0, rows: ['|.|.|.|', 'H.H.H.H'] },
      { x: 0, z: 4.5, rows: ['|.|.|.|', '|.|.|.|', 'H.H.H.H', 'CCCCCCC'] },
      { x: 0, z: 9, rows: ['|.|.|.|', '|.|.|.|', '|.|.|.|', 'H.H.H.H'] },
    ],
  },
  { ammo: 16, depth: 4, rows: ['..|..', '.|H|.', '.HCH.', 'CCCCC'] },
  { ammo: 16, depth: 2, rows: ['|.|.|.|', '|.|.|.|', 'H.H.H.H', 'B.B.B.B', 'CCCCCCC'] },
  {
    ammo: 24,
    depth: 2,
    rows: [],
    platforms: [
      { x: -2.35, rows: ['|.|', 'H.H', 'CCC'] },
      { x: 2.35, rows: ['|.|', 'H.H', 'CCC'] },
      { x: 0, z: 5, w: 7.3, depth: 3, rows: ['|.|.|.|', '|.|.|.|', 'H.H.H.H', 'CTCCCTC'] },
    ],
  },
];

// Each puzzle slots in after one of the levels above (counted before any go in),
// so a new idea turns up every few levels.
const PUZZLE_AFTER = [5, 7, 10, 13, 16, 19, 23, 26, 31, 35];
for (let i = PUZZLE_AFTER.length - 1; i >= 0; i--) LEVELS.splice(PUZZLE_AFTER[i], 0, PUZZLES[i]);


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

/** How many targets a level has: every block that counts toward clearing it.
 *  Weights don't count. Steel stages and spinners have none. */
export function countTargets(def: LevelDef): number {
  const plats: Platform[] = def.platforms ?? [{ x: 0, depth: def.depth, rows: def.rows, structures: def.structures }];
  let n = 0;
  for (const p of plats) {
    n += countRows(p.rows ?? [], p.depth ?? 2);
    for (const st of p.structures ?? []) n += countStructure(st);
  }
  for (const br of def.bridges ?? []) n += (br.rows ?? []).join('').replace(/[.W]/g, '').length;
  return n;
}

function countRows(rows: string[], depth: number): number {
  let n = 0;
  for (const row of rows) {
    // Runs of # or = are one piece each; roofs and logs one per cell across the depth.
    n += (row.match(/#+|=+/g) ?? []).length;
    n += (row.match(/[\^L]/g) ?? []).length;
    n += (row.match(/[CSGBTOIPH]/g) ?? []).length * depth;
  }
  return n;
}

function countStructure(st: Structure): number {
  if (st.type === 'house') return 2;
  if (st.type === 'wall') return Math.max(1, Math.round(st.w));
  return st.floors * 2 + (st.type === 'office' ? 2 : 0);
}

/** The fewest targets an endless level may have: 40 to start, growing to 90. */
function minTargets(index: number) {
  return Math.min(90, 40 + Math.floor(Math.max(0, index - LEVELS.length) / 6));
}

/** Two front views side by side, bottoms lined up, a gap between. */
function beside(a: string[], b: string[], gap = 1): string[] {
  const h = Math.max(a.length, b.length);
  const wa = width(a);
  const wb = width(b);
  const lift = (rows: string[], w: number) => [...Array(h - rows.length).fill('.'.repeat(w)), ...rows.map((r) => r.padEnd(w, '.'))];
  const A = lift(a, wa);
  const B = lift(b, wb);
  return A.map((r, i) => r + '.'.repeat(gap) + B[i]);
}

function width(rows: string[]) {
  return Math.max(...rows.map((r) => r.length));
}

/** Builds endless levels once the hand-made ones run out. */
function generateLevel(index: number): LevelDef {
  // Every eighth endless level is a puzzle.
  if (index % 8 === 4) return PUZZLES[Math.floor(index / 8) % PUZZLES.length];
  const rnd = mulberry32(index * 9973 + 17);
  const need = minTargets(index);
  if (index % 8 === 6) return dominoes(rnd, need);
  if (index % 4 === 3) return multiRock(rnd, need);
  if (index % 4 === 0 || index % 4 === 2) return skyline(rnd, need);
  // A compound: walls, buildings and towers on narrow rocks (so it all fits an upright phone),
  // deeper and then more rocks until there's enough to knock down.
  const piece = () => {
    const r = rnd();
    const cols = rnd() < 0.5 ? 5 : 7;
    return r < 0.45 ? walls(rnd, cols) : r < 0.75 ? building(rnd, cols) : tower(rnd, rnd() < 0.5 ? 3 : 5, 5 + Math.floor(rnd() * 4));
  };
  const rocks: string[][] = [piece()];
  let depth = 2;
  const total = () => rocks.reduce((n, r) => n + countRows(r, depth), 0);
  for (let tries = 0; total() < need && tries < 12; tries++) {
    const last = rocks[rocks.length - 1];
    const next = piece();
    if (width(last) + 1 + width(next) <= ROCK_COLS) rocks[rocks.length - 1] = beside(last, next);
    else if (depth < 4) depth++;
    else if (rocks.length < 2) rocks.push(next);
  }
  // Not too much either: an iPhone has to run it.
  while (depth > 2 && rocks.reduce((n, r) => n + countRows(r, depth - 1), 0) >= need) depth--;
  if (rocks.length === 1) return { ammo: 10, depth, rows: rocks[0] };
  return { ammo: 10, depth, rows: [], platforms: rocks.map((rows, i) => ({ x: 0, z: i * 5, depth, rows })) };
}

/** The widest a rock's rows may be: wider won't fit an upright phone. */
const ROCK_COLS = 7;

/** Rows of brick walls lined up front to back, deep enough to make the count: knock the
 *  front one and the row goes down behind it. Now and then on glass or sheet steel. */
function dominoes(rnd: () => number, need: number): LevelDef {
  const tall = 2 + Math.floor(rnd() * 3);
  const r = rnd();
  const base = r < 0.3 ? 'GGGGGGG' : r < 0.5 ? 'IIIIIII' : r < 0.8 ? 'CCCCCCC' : '';
  const rows = [...Array(tall - 1).fill('|.|.|.|'), 'H.H.H.H', ...(base ? [base] : [])];
  let depth = 4;
  while (depth < 8 && countRows(rows, depth) < need) depth++;
  return { ammo: 10, depth, rows };
}

/** A skyline on two or three rocks: brick walls of different heights on solid bases. */
function skyline(rnd: () => number, need: number): LevelDef {
  let def: LevelDef = { ammo: 12, depth: 2, rows: [] };
  for (let tries = 0; tries < 10; tries++) {
    const depth = 2 + Math.floor(tries / 3);
    const three = tries % 2 === 1;
    const rock = () => walls(rnd, 3);
    def = three
      ? {
          ammo: 12,
          depth,
          rows: [],
          platforms: [
            { x: -2.35, depth, rows: rock() },
            { x: 2.35, depth, rows: rock() },
            { x: 0, z: 5, w: 7.3, depth, rows: walls(rnd, 7) },
          ],
        }
      : { ammo: 12, depth, rows: [], platforms: [{ x: -2.35, depth, rows: rock() }, { x: 2.35, depth, rows: rock() }] };
    if (countTargets(def) >= need) break;
  }
  return def;
}

/** Endless levels on several rocks: twins with a bridge, two rows, or three in a row. */
function multiRock(rnd: () => number, need: number): LevelDef {
  const kind = Math.floor(rnd() * 3);
  // No tumbleweeds on the bridge: one rolls off by itself and knocks the walls over.
  const bridgeRows = () => (rnd() < 0.6 ? ['C', 'C'] : ['B', 'C']);
  // Try a few layouts and keep the first that's big enough without being huge.
  let best: LevelDef | null = null;
  let bestOff = Infinity;
  for (let attempt = 0; attempt < 8; attempt++) {
    const depth = attempt < 4 ? 2 : 3;
    let def: LevelDef;
    if (kind === 0) {
      def = {
        ammo: 14,
        depth,
        rows: [],
        platforms: [
          { x: -2.35, w: 3.8, depth, rows: walls(rnd, 3) },
          { x: 2.35, w: 3.8, depth, rows: walls(rnd, 3) },
        ],
        bridges: [{ a: 0, b: 1, rows: bridgeRows() }],
      };
    } else if (kind === 1) {
      def = {
        ammo: 14,
        depth,
        rows: [],
        platforms: [
          { x: 0, w: 7.3, depth, rows: tower(rnd, 7, 3) },
          { x: 0, z: 5, depth, rows: walls(rnd, 7) },
        ],
      };
    } else {
      def = {
        ammo: 14,
        depth,
        rows: [],
        platforms: [
          { x: -2.35, w: 3.8, depth, rows: tower(rnd, 3, 4 + Math.floor(rnd() * 3)) },
          { x: 2.35, w: 3.8, depth, rows: tower(rnd, 3, 4 + Math.floor(rnd() * 3)) },
          { x: 0, z: 5, w: 7.3, depth, rows: walls(rnd, 7) },
        ],
        bridges: [{ a: 0, b: 1, rows: bridgeRows() }],
      };
    }
    const n = countTargets(def);
    const off = n < need ? need - n : n > need * 2 ? n - need * 2 : 0;
    if (off < bestOff) {
      best = def;
      bestOff = off;
    }
    if (off === 0) break;
  }
  return best!;
}

/** Brick walls standing on a solid base: every other column a wall two to four high,
 *  sometimes with TNT or a barrel between them, on one or two rows of crates, adobe or
 *  glass. Glass under a wall gives way at a touch and drops it. Rows come out top first,
 *  all `cols` wide. */
function walls(rnd: () => number, cols: number): string[] {
  const baseRows = 1 + Math.floor(rnd() * 2);
  const base: string[] = [];
  for (let y = 0; y < baseRows; y++) {
    let row = '';
    for (let x = 0; x < cols; x++) {
      const q = rnd();
      // No lone steel sheet: a wall standing on one slides off by itself.
      row += y === 0 && q < 0.25 ? 'S' : q < 0.6 ? 'C' : q < 0.78 ? 'S' : q < 0.92 ? 'G' : 'T';
    }
    base.push(row);
  }
  const heights = Array.from({ length: cols }, (_, x) => (x % 2 === 0 ? 2 + Math.floor(rnd() * 3) : 0));
  // Between the walls, now and then a short stack: TNT, a barrel or a crate or two.
  const between = Array.from({ length: cols }, (_, x) => (x % 2 === 1 && rnd() < 0.45 ? (rnd() < 0.3 ? 'T' : rnd() < 0.5 ? 'B' : 'C') : ''));
  const top = Math.max(...heights);
  const rows: string[] = [];
  for (let y = top - 1; y >= 0; y--) {
    let row = '';
    for (let x = 0; x < cols; x++) {
      if (heights[x] > y) row += y === 0 ? 'H' : '|';
      else if (between[x] && y < (between[x] === 'C' ? 2 : 1)) row += between[x];
      else row += '.';
    }
    rows.push(row);
  }
  return [...rows, ...base];
}

/** A real-looking building, `cols` wide: a ranch shack, a brick wall with windows, a water
 *  tank up on crates, or a stepped adobe pueblo. Rows come out top first. */
function building(rnd: () => number, cols: number): string[] {
  const five = cols === 5;
  const pick = Math.floor(rnd() * 4);
  if (pick === 0) return five ? ['^^^^^', 'SGCGS', 'SCCCS'] : ['^^^^^^^', 'SGCTCGS', 'SCCCCCS', 'SSSSSSS'];
  if (pick === 1) return five ? ['|G|G|', 'HGHGH', 'SSSSS'] : ['|G|G|G|', 'HGHGHGH', 'CCCCCCC'];
  if (pick === 2) return five ? ['.BBB.', '=====', 'C.C.C', 'C.C.C'] : ['.BBBBB.', '=======', 'C.C.C.C', 'C.C.C.C', 'SSSSSSS'];
  return five ? ['.SS..', 'SSSS.', 'SGSGS', 'SCSCS'] : ['..SS...', '.SSSS..', 'SSGSSGS', 'SCSSSCS'];
}

/** A tall, narrow stack, built from the bottom up so every block has something under it. */
function tower(rnd: () => number, cols: number, height: number): string[] {
  const pick = (): string => {
    const r = rnd();
    if (r < 0.42) return 'C';
    if (r < 0.55) return 'G';
    if (r < 0.72) return 'S';
    if (r < 0.79) return 'B';
    if (r < 0.85) return 'O';
    if (r < 0.92) return 'I';
    return 'T';
  };
  const bottomUp: string[] = [];
  for (let y = 0; y < height; y++) {
    let row = '';
    for (let x = 0; x < cols; x++) {
      const below = y === 0 ? 'S' : bottomUp[y - 1][x];
      // Nothing on top of an empty cell or a rolling tumbleweed; thin out toward the top.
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
      // Nothing may rest on a pillar's narrow top: it would roll off by itself.
      const clear = y < 2 || rows[y - 2][x] === '.';
      if (clear && ok(rows[y][x]) && ok(rows[y - 1][x]) && rnd() < 0.12) {
        rows[y] = rows[y].slice(0, x) + 'P' + rows[y].slice(x + 1);
        rows[y - 1] = rows[y - 1].slice(0, x) + '|' + rows[y - 1].slice(x + 1);
      }
    }
  }
  // A tin roof on top now and then.
  if (rnd() < 0.4) rows.unshift(rows[0].replace(/[^.]/g, (c) => (c === 'O' || c === '|' ? '.' : '^')));
  return rows;
}

export function getLevel(index: number): LevelDef {
  return index < LEVELS.length ? LEVELS[index] : generateLevel(index);
}

/** The fewest shots it took to clear each hand-made level (1 to 54), measured by playing every one
 *  three ways without boosters. Block counts turned out to be a poor guess at how hard a level is.
 *  Changed a layout? Measure it again. Puzzles set their own ammo and ignore these. */
const FEWEST = [
  7, 9, 10, 9, 7, 4, 10, 11, 7, 16, 8, 8, 2, 7, 9, 4, 7, 9, 9, 11, 7, 11, 11, 9, 8, 10, 13,
  12, 15, 8, 11, 6, 11, 8, 12, 16, 8, 14, 21, 10, 3, 19, 9, 14, 15, 9, 4, 8, 10, 15, 16, 13, 9, 13,
];
/** Ammo and par from those measurements: roomy while you learn, then a shot or two to spare. */
export function shotBudget(index: number): { ammo: number; par: number } | null {
  const best = FEWEST[index];
  if (!best) return null;
  const spare = index < 2 ? 5 : index < 5 ? 3 : index < 10 ? 2 : 1;
  const ammo = Math.max(6, Math.ceil(best * 1.2) + spare);
  return { ammo, par: Math.min(best + (index < 10 ? 2 : 1), ammo - 1) };
}
