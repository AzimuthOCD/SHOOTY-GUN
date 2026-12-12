// Level layouts are drawn as the FRONT view in ASCII, top row first.
// Every character is extruded backward `depth` blocks, so a 5x3 front with
// depth 2 is a 5 wide, 3 tall, 2 deep tower. The bottom row sits on the rock.
//   C crate    S stone (heavy)    G glass (shatters)    B barrel (upright drum)
//   T TNT      = plank (a run of = becomes one slab across the full depth)
//   O snowball (rolls, poofs when hit)
//   ^ gingerbread roof (a snowy wedge across the full depth)
//   P pillar: a tall column that runs up through every | stacked above it
//   W one-ton iron weight: shotproof, crushes whatever it falls on, doesn't count as a target
//   I ice: never breaks from a shot, just skates away; whatever sits on it slides too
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
   *  and `exact` means the ammo is exactly `ammo`, with no cushion added. */
  name?: string;
  tip?: string;
  exact?: boolean;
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

// Faux USPSA / 3-gun stages: steel on rocks, Christmas in the desert.
const STAGES: LevelDef[] = [
  {
    stage: 'JINGLE STEEL',
    ammo: 18,
    depth: 1,
    rows: [],
    platforms: [
      { x: -4.6, w: 3.4, d: 1.6, steel: [{ type: 'ipsc', x: -0.8 }, { type: 'ipsc', x: 0.8 }] },
      { x: 0, z: 2, y: 0.6, w: 3.8, d: 1.4, steel: [{ type: 'rack', x: 0 }] },
      { x: 4.6, w: 3.4, d: 1.6, steel: [{ type: 'ipsc', x: -0.8 }, { type: 'ipsc', x: 0.8 }] },
      { x: 7, yards: 200, steel: [{ type: 'ipsc', x: 0 }] },
    ],
  },
  {
    stage: 'DUELING REINDEER',
    ammo: 28,
    depth: 1,
    rows: [],
    platforms: [
      { x: -3.6, w: 3, d: 1.6, steel: [{ type: 'tree', x: 0 }] },
      { x: 3.6, w: 3, d: 1.6, steel: [{ type: 'tree', x: 0 }] },
      { x: 0, z: 6, y: 1.2, w: 3.3, d: 1.6, steel: [{ type: 'star', x: 0 }] },
      { x: -7, yards: 300, steel: [{ type: 'ipsc', x: 0 }] },
    ],
  },
  {
    stage: 'TRIPLE STAR RODEO',
    ammo: 22,
    depth: 1,
    rows: [],
    platforms: [
      { x: -3.7, w: 3, d: 1.6, steel: [{ type: 'star', x: 0 }] },
      { x: 3.7, w: 3, d: 1.6, steel: [{ type: 'star', x: 0 }] },
      { x: 0, z: 9, y: 4.2, w: 3, d: 1.6, steel: [{ type: 'star', x: 0 }] },
    ],
  },
  {
    stage: 'THREE-GUN CHRISTMAS',
    ammo: 34,
    depth: 2,
    rows: [],
    platforms: [
      { x: -4.4, w: 3.3, rows: ['.C.', 'CTC', 'CCC'] },
      { x: 0, w: 3.4, d: 1.6, steel: [{ type: 'ipsc', x: -0.8 }, { type: 'ipsc', x: 0.8 }] },
      { x: 4.4, w: 3.3, d: 1.6, steel: [{ type: 'tree', x: 0 }] },
      { x: -2.6, z: 6, y: 2, w: 3.8, d: 1.4, steel: [{ type: 'rack', x: 0 }] },
      { x: 3, z: 7, y: 2.4, w: 3.3, d: 1.6, steel: [{ type: 'star', x: 0, kind: 'polish' }] },
      { x: 7, yards: 300, steel: [{ type: 'ipsc', x: 0 }] },
    ],
  },
  {
    stage: 'LONG RANGE SANTA',
    ammo: 20,
    depth: 1,
    rows: [],
    platforms: [
      { x: -2.5, w: 3.6, d: 1.6, steel: [{ type: 'ipsc', x: -0.9 }, { type: 'ipsc', x: 0.9 }] },
      { x: 2.5, w: 3.6, d: 1.6, steel: [{ type: 'ipsc', x: -0.9 }, { type: 'ipsc', x: 0.9 }] },
      { x: -9, yards: 200, steel: [{ type: 'ipsc', x: 0 }] },
      { x: 8, yards: 400, steel: [{ type: 'ipsc', x: 0 }] },
      { x: -1, yards: 600, steel: [{ type: 'ipsc', x: 0 }] },
    ],
  },
  {
    stage: 'EL PRESIDENTE NAVIDAD',
    ammo: 12,
    depth: 1,
    rows: [],
    platforms: [
      { x: -3.8, w: 2.2, d: 1.6, steel: [{ type: 'ipsc', x: 0 }] },
      { x: 0, w: 2.2, d: 1.6, steel: [{ type: 'ipsc', x: 0 }] },
      { x: 3.8, w: 2.2, d: 1.6, steel: [{ type: 'ipsc', x: 0 }] },
      { x: -6, yards: 200, steel: [{ type: 'ipsc', x: 0 }] },
    ],
  },
  {
    stage: 'TREE LOT SHOWDOWN',
    ammo: 40,
    depth: 1,
    rows: [],
    platforms: [
      { x: -3.8, w: 3, d: 1.6, steel: [{ type: 'tree', x: 0 }] },
      { x: 3.8, w: 3, d: 1.6, steel: [{ type: 'tree', x: 0 }] },
      { x: 0, z: -1, w: 2.2, d: 1.4, steel: [{ type: 'spinner', x: 0 }] },
      { x: -2.2, z: 6, y: 1.8, w: 3, d: 1.6, steel: [{ type: 'tree', x: 0 }] },
      { x: 2.2, z: 6, y: 1.8, w: 3, d: 1.6, steel: [{ type: 'tree', x: 0 }] },
    ],
  },
  {
    stage: 'PLATE RACK PARTY',
    ammo: 34,
    depth: 1,
    rows: [],
    platforms: [
      { x: -2.4, w: 3.8, d: 1.4, steel: [{ type: 'rack', x: 0 }] },
      { x: 2.4, z: 4, y: 1.4, w: 3.8, d: 1.4, steel: [{ type: 'rack', x: 0 }] },
      { x: -1, z: 8, y: 2.9, w: 3.8, d: 1.4, steel: [{ type: 'rack', x: 0 }] },
      { x: -6, z: 4, y: 1, w: 2.4, d: 1.6, steel: [{ type: 'spinner', x: 0 }] },
      { x: 7, yards: 300, steel: [{ type: 'ipsc', x: 0 }] },
    ],
  },
  {
    stage: 'STAR SPANGLED SLEIGH',
    ammo: 42,
    depth: 1,
    rows: [],
    platforms: [
      { x: -4.6, w: 3, d: 1.6, steel: [{ type: 'star', x: 0 }] },
      { x: 0, w: 2.4, d: 1.6, steel: [{ type: 'spinner', x: 0 }] },
      { x: 4.6, w: 3, d: 1.6, steel: [{ type: 'star', x: 0, kind: 'propeller' }] },
      { x: 0, z: 10, y: 5.6, w: 3.3, d: 1.6, steel: [{ type: 'star', x: 0, kind: 'polish' }] },
    ],
  },
  {
    stage: 'CANYON CROSSING',
    ammo: 28,
    depth: 1,
    rows: [],
    platforms: [
      { x: -3.4, w: 3.4, d: 1.6, steel: [{ type: 'ipsc', x: -0.8 }, { type: 'ipsc', x: 0.8 }] },
      { x: 3.4, w: 3.4, d: 1.6, steel: [{ type: 'ipsc', x: -0.8 }, { type: 'ipsc', x: 0.8 }] },
      { x: 3, z: 6, y: 2.2, w: 3.8, d: 1.4, steel: [{ type: 'rack', x: 0 }] },
      { x: -9, yards: 300, steel: [{ type: 'ipsc', x: 0 }] },
      { x: 8, yards: 450, steel: [{ type: 'ipsc', x: 0 }] },
      { x: -1, yards: 600, steel: [{ type: 'ipsc', x: 0 }] },
    ],
    bridges: [{ a: 0, b: 1, rows: ['C', 'C'] }],
  },
  {
    stage: "SANTA'S SUPER SQUAD",
    ammo: 48,
    depth: 2,
    rows: [],
    platforms: [
      { x: -4.6, w: 3, d: 1.6, steel: [{ type: 'tree', x: 0 }] },
      { x: 0, w: 3.4, d: 1.6, steel: [{ type: 'ipsc', x: -0.8 }, { type: 'ipsc', x: 0.8 }] },
      { x: 4.6, w: 3.3, rows: ['.T.', 'CGC', 'CCC'] },
      { x: -2.6, z: 6, y: 2, w: 3.8, d: 1.4, steel: [{ type: 'rack', x: 0 }] },
      { x: 3, z: 7, y: 2.6, w: 3, d: 1.6, steel: [{ type: 'star', x: 0 }] },
      { x: -3, z: 12, y: 4, w: 2.4, d: 1.6, steel: [{ type: 'spinner', x: 0 }] },
      { x: -8, yards: 400, steel: [{ type: 'ipsc', x: 0 }] },
      { x: 6, yards: 500, steel: [{ type: 'ipsc', x: 0 }] },
    ],
  },  {
    stage: 'THE LONG WALK',
    tip: 'Real drop now. Scope in, read the sign, and hold on the BDC bar for that distance.',
    ammo: 20,
    depth: 1,
    rows: [],
    platforms: [
      { x: -4, w: 3.4, d: 1.6, steel: [{ type: 'ipsc', x: -0.8 }, { type: 'ipsc', x: 0.8 }] },
      { x: -10, yards: 100, steel: [{ type: 'ipsc', x: 0 }] },
      { x: 10, yards: 200, steel: [{ type: 'ipsc', x: 0 }] },
      { x: -7, yards: 300, steel: [{ type: 'ipsc', x: 0 }] },
      { x: 7, yards: 400, steel: [{ type: 'ipsc', x: 0 }] },
      { x: -4, yards: 500, steel: [{ type: 'ipsc', x: 0 }] },
      { x: 1, yards: 600, steel: [{ type: 'ipsc', x: 0 }] },
    ],
  },
  {
    stage: 'SPINNER SALOON',
    tip: 'Spinners only count when they go over the top. Hit the big paddle low and keep hitting it before it swings back.',
    ammo: 24,
    depth: 1,
    rows: [],
    platforms: [
      { x: -4.4, w: 2.4, d: 1.6, steel: [{ type: 'spinner', x: 0 }] },
      { x: 0, w: 2.4, d: 1.6, steel: [{ type: 'ipsc', x: 0 }] },
      { x: 4.4, w: 2.4, d: 1.6, steel: [{ type: 'spinner', x: 0 }] },
      { x: -2.2, z: 6, y: 2, w: 2.4, d: 1.6, steel: [{ type: 'spinner', x: 0 }] },
      { x: 2.6, z: 7, y: 2.6, w: 3.3, d: 1.6, steel: [{ type: 'tree', x: 0 }] },
      { x: 7, yards: 250, steel: [{ type: 'ipsc', x: 0 }] },
    ],
  },
];

// Puzzle levels: each one has a right way in, and the ammo to match. Every one is built
// around a weak point: find the leg, the layer or the charge that holds it all up.
const PUZZLES: LevelDef[] = [
  {
    name: 'LINTEL',
    tip: 'Concrete is heavy. Take out what holds it up and let it fall.',
    ammo: 2,
    exact: true,
    depth: 1,
    rows: ['SCS', 'SCS', '###', '|.|', '|.|', 'P.P'],
  },
  {
    name: 'POWDER KEG',
    tip: 'A long fall breaks anything. TNT most of all.',
    ammo: 2,
    exact: true,
    depth: 1,
    rows: ['.T.', '.G.', '.G.', 'SGS'],
  },
  {
    name: 'HEAVY TOP',
    tip: "A one-ton weight crushes whatever it lands on. It doesn't count, and you can't break it.",
    ammo: 4,
    exact: true,
    depth: 1,
    rows: ['WWW', 'GGG', 'CCC', 'CCC', 'CCC'],
  },
  { name: 'TNT CORE', tip: 'Stone is tough. Find the soft middle.', ammo: 3, exact: true, depth: 1, rows: ['SSS', 'STS', 'SSS', '###', '|.|', 'P.P'] },
  { name: 'DEAD WEIGHT', ammo: 3, exact: true, depth: 1, rows: ['W.W', 'G.G', 'S.S', 'S.S'] },
  {
    name: 'ICE SHELF',
    tip: 'Ice never breaks. It slides. Knock the legs out and watch it skate.',
    ammo: 4,
    exact: true,
    depth: 1,
    rows: ['SSSS', 'IIII', '####', 'G..G', 'G..G'],
  },
  { name: 'BALANCE', tip: 'One post. Tip it.', ammo: 3, exact: true, depth: 1, rows: ['S...S', '#####', '..|..', '..|..', '..P..'] },
  { name: 'LOG ROLL', ammo: 4, exact: true, depth: 1, rows: ['L.L.L', '#####', 'G...G', 'G...G'] },
  { name: 'LOAD BEARING', ammo: 4, exact: true, depth: 1, rows: ['SSSSS', 'IIIII', '#####', 'W...G', 'W...G', 'W...G'] },
  {
    name: 'COUNTING HOUSE',
    ammo: 6,
    exact: true,
    depth: 1,
    rows: [],
    platforms: [
      { x: -2.6, depth: 1, rows: ['.T.', '.G.', '.G.', 'SGS'] },
      { x: 2.4, z: 4, y: 2.4, depth: 1, rows: ['SSS', 'III', '###', 'G.G'] },
    ],
  },
];

export const LEVELS: LevelDef[] = [
  { ammo: 10, depth: 1, rows: ['C.C.C', 'C.C.C', 'C.C.C'] },
  { ammo: 10, depth: 2, rows: ['.C.', '.C.', 'CCC', 'CCC'] },
  // A table: knock a leg out and the load comes down
  { ammo: 9, depth: 2, rows: ['CCC', 'CCC', '###', '|.|', 'P.P'] },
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
  { ammo: 11, depth: 1, rows: ['SCS', 'CGC', '###', 'G.G', 'G.G', 'CCC'] },
  { ammo: 7, depth: 2, rows: [], width: 5, structures: [{ type: 'house', x: 0, w: 3.5, d: 2 }] },
  // Twin rocks with a bridge
  {
    ammo: 12,
    depth: 2,
    rows: [],
    platforms: [
      { x: -3.1, rows: ['.C.', 'CCC', 'CCC'] },
      { x: 3.1, rows: ['.C.', 'CCC', 'CCC'] },
    ],
    bridges: [{ a: 0, b: 1, rows: ['C', 'C'] }],
  },
  { ammo: 12, depth: 2, rows: ['.B.', 'BBB', '###', '|.|', '|.|', 'P.P', 'CCC'] },
  { ammo: 12, depth: 2, rows: ['.O.', '.C.', 'OCO', '|C|', 'PCP', 'CCC'] },
  { ammo: 12, depth: 1, rows: ['.C.', 'CTC', 'SSS', '###', '|.|', 'P.P', 'CCC'] },
  // Two tiers: a low wall in front, a tower up high behind it
  {
    ammo: 14,
    depth: 2,
    rows: [],
    platforms: [
      { x: 0, rows: ['C.C.C', 'CCCCC'] },
      { x: 0, z: 5, y: 2.6, rows: ['.B.', 'CGC', 'CCC', 'CTC', 'CCC'] },
    ],
    bridges: [{ a: 0, b: 1 }],
  },
  { ammo: 9, depth: 1, rows: [], star: true },
  STAGES[0],
  { ammo: 10, depth: 2, rows: [], width: 5, structures: [{ type: 'office', x: 0, w: 3, d: 2, floors: 3 }] },
  // Balanced on one post
  { ammo: 12, depth: 1, rows: ['S...S', 'SS.SS', '#####', '..|..', '..|..', '..P..'] },
  // Two stories: a small frame standing on a big one
  { ammo: 16, depth: 1, rows: ['..L..', '.SCS.', '.###.', '.G.G.', 'CCSCC', '#####', '|...|', 'P...P'] },
  { ammo: 16, depth: 2, rows: ['B...B', 'C...C', 'C.T.C', 'G.C.G', 'GCCCG', 'GCGCG'] },
  { ammo: 9, depth: 2, rows: [], width: 5, structures: [{ type: 'tower', x: 0, w: 1.8, d: 1.8, floors: 7 }] },
  { ammo: 12, depth: 1, rows: [], star: 'polish' },
  STAGES[1],
  // Across the canyon: a house and an office joined by a bridge
  {
    ammo: 14,
    depth: 2,
    rows: [],
    platforms: [
      { x: -3.4, w: 3.8, structures: [{ type: 'house', x: 0, w: 3, d: 2 }] },
      { x: 3.4, w: 3.8, structures: [{ type: 'office', x: 0, w: 3, d: 2, floors: 3 }] },
    ],
    bridges: [{ a: 0, b: 1, rows: ['B', 'C', 'C'] }],
  },
  // Three tiers climbing away from you
  {
    ammo: 18,
    depth: 2,
    rows: [],
    platforms: [
      { x: 0, rows: ['C...C', 'CC.CC'] },
      { x: 0, z: 4.5, y: 2.2, depth: 1, rows: ['.C.', 'CGC'] },
      { x: 0, z: 9, y: 4.4, depth: 1, rows: ['^.^', 'C.C', '|.|', 'P.P', 'CCC'] },
    ],
    bridges: [
      { a: 0, b: 1 },
      { a: 1, b: 2 },
    ],
  },
  { ammo: 16, depth: 1, rows: ['LL.LL', 'IIIII', '#####', '|.|.|', 'P.P.P', 'SCCCS'] },
  { ammo: 16, depth: 1, rows: ['L.L.L', 'CCSCC', 'CTCTC', '#####', '|.|.|', 'P.P.P'] },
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
  { ammo: 18, depth: 1, rows: ['..T..', '.CSC.', '.###.', '.G.G.', 'CCSCC', 'IIIII', '#####', '|...|', 'P...P'] },
  { ammo: 16, depth: 2, rows: ['.^.^.', '.C.C.', '.|.|.', '.P.P.', '.C.C.', '.|.|.', '.P.P.', 'SSSSS'] },
  { ammo: 10, depth: 1, rows: [], star: 'propeller' },
  STAGES[2],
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
  // The big one: a wide, deep fort with a keep up high behind it
  {
    ammo: 24,
    depth: 2,
    rows: [],
    platforms: [
      { x: 0, depth: 3, rows: ['B.C.C.B', 'CCCGCCC'] },
      { x: -3.4, z: 6, y: 2.6, rows: ['.C.', 'CGC', 'CCC'] },
      { x: 0.6, z: 6.5, y: 3.8, w: 3.3, rows: ['.^.', '.C.', 'CTC', 'C|C', 'CPC', 'CCC'] },
    ],
    bridges: [
      { a: 0, b: 2 },
      { a: 1, b: 2 },
    ],
  },
  STAGES[4],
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
  STAGES[3],
  // A full Christmas match: six more stages back to back
  STAGES[5],
  STAGES[6],
  STAGES[7],
  STAGES[8],
  STAGES[9],
  STAGES[10],
  STAGES[11],
  STAGES[12],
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

/** Builds endless levels once the hand-made ones run out. */
function generateLevel(index: number): LevelDef {
  // Every fourth endless level is a Texas star, with a little less ammo each lap.
  // Every eighth endless level is a steel stage, and every eighth (offset) a puzzle.
  if (index % 8 === 6) return STAGES[(Math.floor(index / 8) + 1) % STAGES.length];
  // And every eighth, offset from those, is one of the puzzles again.
  if (index % 8 === 4) return PUZZLES[Math.floor(index / 8) % PUZZLES.length];
  if (index % 4 === 2) {
    const kind = (['texas', 'polish', 'propeller'] as const)[Math.floor(index / 4) % 3];
    const plates = kind === 'texas' ? 5 : kind === 'polish' ? 8 : 6;
    return { ammo: plates + Math.max(2, 5 - Math.floor((index - 14) / 8)), depth: 1, rows: [], star: kind };
  }
  const rnd = mulberry32(index * 9973 + 17);
  if (index % 4 === 3) return multiRock(rnd);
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
  const cols = rnd() < 0.4 ? 3 : 5;
  const depth = rnd() < 0.5 ? 1 : 2;
  const rows = rnd() < 0.8 ? frame(rnd, cols) : tower(rnd, cols, 5 + Math.floor(rnd() * 5));
  const front = rows.join('').replace(/[.=|]/g, '').length;
  return { ammo: Math.ceil(front * 0.6) + 6 + depth * 2, depth, rows };
}

/** Endless levels on several rocks: twins with a bridge, tiers climbing away, or three in a row. */
function multiRock(rnd: () => number): LevelDef {
  const kind = Math.floor(rnd() * 4);
  const base = { ammo: 14, depth: 2, rows: [] as string[] };
  const bridgeRows = () => (rnd() < 0.5 ? ['C', 'C'] : rnd() < 0.5 ? ['O', 'C'] : ['B', 'C']);
  if (kind === 0) {
    return {
      ...base,
      platforms: [
        { x: -3.1, rows: frame(rnd, 3) },
        { x: 3.1, rows: frame(rnd, 3) },
      ],
      bridges: [{ a: 0, b: 1, rows: bridgeRows() }],
    };
  }
  if (kind === 1) {
    return {
      ...base,
      platforms: [
        { x: 0, w: 5.3, rows: tower(rnd, 5, 2) },
        { x: 0, z: 5, y: 2.6, rows: frame(rnd, 3) },
      ],
      bridges: [{ a: 0, b: 1 }],
    };
  }
  if (kind === 2) {
    return {
      ...base,
      platforms: [
        { x: 0, w: 5.3, rows: tower(rnd, 5, 2) },
        { x: 0, z: 4.5, y: 2.2, depth: 1, rows: tower(rnd, 3, 2) },
        { x: 0, z: 9, y: 4.4, depth: 1, rows: tower(rnd, 3, 4 + Math.floor(rnd() * 2)) },
      ],
      bridges: [
        { a: 0, b: 1 },
        { a: 1, b: 2 },
      ],
    };
  }
  return {
    ...base,
    platforms: [
      { x: -4.7, rows: tower(rnd, 3, 3 + Math.floor(rnd() * 2)) },
      { x: 0, w: 5.3, rows: frame(rnd, 5) },
      { x: 4.7, rows: tower(rnd, 3, 3 + Math.floor(rnd() * 2)) },
    ],
    bridges: [
      { a: 0, b: 1, rows: bridgeRows() },
      { a: 1, b: 2, rows: bridgeRows() },
    ],
  };
}

/** A built structure with weak points: a load up top, a concrete lintel under it, and legs
 *  under that. Find the leg or the layer that holds it all, and the load comes down hard.
 *  Sometimes the lintel balances on one post, sometimes the load rides on ice, sometimes a
 *  second, smaller frame stands on the first. Rows come out top first, all `cols` wide. */
function frame(rnd: () => number, cols: number, tiers = rnd() < 0.35 ? 2 : 1): string[] {
  const out: string[] = [];
  const pad = (row: string) => {
    const l = Math.floor((cols - row.length) / 2);
    return '.'.repeat(l) + row + '.'.repeat(cols - row.length - l);
  };
  let w = cols;
  for (let t = 0; t < tiers && w >= 3; t++) {
    const tier: string[] = [];
    const balance = w >= 5 && rnd() < 0.25;
    const legsAt = balance ? [Math.floor(w / 2)] : w >= 5 && rnd() < 0.5 ? [0, Math.floor(w / 2), w - 1] : [0, w - 1];
    const legH = 1 + Math.floor(rnd() * (t === 0 ? 3 : 2));
    const r = rnd();
    // Pillars are the usual legs; glass gives way at a touch; stone and crates stand firm.
    const legKind = balance ? 'P' : r < 0.45 ? 'P' : r < 0.7 ? 'G' : r < 0.85 ? 'S' : 'C';
    for (let y = 0; y < legH; y++) {
      let row = '';
      for (let x = 0; x < w; x++) {
        if (!legsAt.includes(x)) row += '.';
        else if (legKind === 'P') row += y === 0 ? 'P' : '|';
        else row += legKind;
      }
      tier.push(row); // bottom first for now
    }
    tier.push('#'.repeat(w));
    // Now and then the load rides on a layer of ice: knock it out and everything skates.
    if (rnd() < 0.3) tier.push('I'.repeat(w));
    const loadRows = 1 + Math.floor(rnd() * 3);
    let lw = w;
    for (let y = 0; y < loadRows && lw > 0; y++) {
      let row = '';
      for (let x = 0; x < lw; x++) {
        const q = rnd();
        const top = y === loadRows - 1;
        row += q < 0.38 ? 'S' : q < 0.62 ? 'C' : q < 0.72 ? 'T' : q < 0.8 ? 'G' : top && q < 0.9 ? 'L' : top ? 'W' : 'S';
      }
      // A balanced beam needs a little weight out at both ends, nothing in the middle.
      if (balance && y === 0) row = row[0] + '.'.repeat(lw - 2) + row[lw - 1];
      tier.push(row);
      if (balance) break;
      if (rnd() < 0.5) lw -= 2;
    }
    out.push(...tier.map(pad));
    if (balance) break;
    w -= 2;
  }
  // A roof of logs or a gingerbread roof can't sit on nothing: only the last row may hold logs.
  return out.reverse();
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
  return rows;
}

export function getLevel(index: number): LevelDef {
  return index < LEVELS.length ? LEVELS[index] : generateLevel(index);
}
