import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import '@fontsource/lilita-one/latin-400.css';
import './style.css';
import './fitui';
import { type HitMaterial, sfx, setSoundEnabled, sleepAudio, unlockAudio } from './audio';
import { musicInfo, setMusic, setMusicQuiet, setMusicTheme } from './music';
import { SHOP, skinColor, type ShopItem } from './shop';
import { getLevel as getLevelDef, countTargets, shotBudget, type LevelDef, type Structure, type Platform, type Bridge, type SteelDef } from './levels';
import {
  BLOCK_COLORS,
  GUN_PIVOT,
  ROCK_TOP,
  ROCK_Z,
  CAM_POS,
  type BlockKind,
  addShake,
  burst,
  camera,
  scene,
  clearEffects,
  confetti,
  disposeMesh,
  fireball,
  makeBallMesh,
  makeBlockMesh,
  setXmas,
  setSkins,
  BOSS_POSE,
  poseGrump,
  giveLoot,
  makeChunkMesh,
  roofPoints,
  pick,
  poseGun,
  gunMuzzle,
  setMuzzleY,
  setFrameFloor,
  framingInfo,
  setKillCam,
  gunRig,
  render,
  resize,
  setRock,
  clearSightLines,
  IPSC,
  RACK_R,
  PADDLE,
  makeIpscMesh,
  addIpscStand,
  makeRackPlate,
  addRackFrame,
  makePaddle,
  makeSpinnerMesh,
  makeTracer,
  scopeSight,
  rangeScale,
  blowFlags,
  addSpinnerFrame,
  SPINNER,
  addTreeFrame,
  chipPaint,
  dentBlock,
  bruiseBlock,
  makeRope,
  setRope,
  addBridgePost,
  makeSlat,
  makeStarPost,
  makePlateMesh,
  PLATE_R,
  clampSpan,
  spinnerGroup,
  addArm,
  addHub,
  addBar,
  updateCamera,
  setFraming,
  scopeOpen,
  scopeClose,
  scopeZoom,
  scopePan,
  scopeLookAt,
  scopeMoving,
  viewSize,
  SCOPE_MIN,
  SCOPE_MAX,
  updateEffects,
} from './scene';
import { type BoosterId, load, save, switchMode } from './storage';
import { BUILD_ID, latestBuild, reloadInto } from './update';

// ---------------------------------------------------------------- tuning

const GRAVITY = 20;
/** The game's old cannonball speed. Hits are still judged on this scale so towers
 *  break the way they always have; the round itself flies like a real .223. */
const FEEL_SPEED = 48;
// .223, 75 gr match BTHP loaded hot: 2900 fps at the muzzle, about 1890 fps left at 600 yards.
const MUZZLE_V = 884;
const DRAG_K = 0.00077; // per meter, tuned to a G1 BC of about 0.395
const BULLET_G = 9.81;
const FEEL = FEEL_SPEED / MUZZLE_V;
const YARD = 0.9144;
const ZERO_YARDS = 100;
const SIGHT_H = 0.066; // 2.6 inches of scope over the bore
// A small, heavy round. Same momentum as the old cannonball, a fraction of the size.
const BALL_R = 0.1;
const MEGA_R = 0.2;
/** How fat a normal round is when it sweeps through the air: a .223 is under 6 mm, so this stays tiny. */
const BULLET_SWEEP = 0.004;
// Just enough to swallow a double-registered tap; you can fire as fast as you tap.
const FIRE_COOLDOWN = 0.04;
const RAPID_COOLDOWN = 0.07;
const RAPID_TIME = 6;
const BOOSTER_PRICE = 40;
const AMMO_PRICE = 30;
const STEP = 1 / 60;
const BLOCK = 0.96;
const PLANK_T = 0.25;
// A concrete beam row is this tall, a log this thick.
const BEAM_T = 0.45;
const LOG_D = 0.9;

interface Props {
  density: number;
  friction: number;
  restitution: number;
}
// Grippy: wood, brick and adobe grab each other, so a stack holds together and
// topples as a piece instead of sliding apart. Only sheet steel is slippery.
const PROPS: Record<BlockKind, Props> = {
  crate: { density: 1, friction: 0.9, restitution: 0.03 },
  plank: { density: 0.8, friction: 0.9, restitution: 0.02 },
  stone: { density: 1.8, friction: 0.95, restitution: 0.02 },
  glass: { density: 0.6, friction: 0.7, restitution: 0.08 },
  barrel: { density: 0.9, friction: 0.8, restitution: 0.06 },
  tnt: { density: 1, friction: 0.9, restitution: 0.03 },
  pillar: { density: 1.2, friction: 0.9, restitution: 0.02 },
  snowball: { density: 0.7, friction: 0.8, restitution: 0.15 },
  roof: { density: 0.9, friction: 0.9, restitution: 0.02 },
  // Buildings are big hollow blocks: light for their size, so you can shove them off.
  house: { density: 0.5, friction: 0.5, restitution: 0.05 },
  office: { density: 0.6, friction: 0.5, restitution: 0.05 },
  tower: { density: 0.55, friction: 0.5, restitution: 0.05 },
  wallpanel: { density: 0.8, friction: 0.5, restitution: 0.05 },
  steel: { density: 1.5, friction: 0.5, restitution: 0.05 },
  shingle: { density: 0.6, friction: 0.5, restitution: 0.05 },
  // Weights are heavy, though not so heavy the stacks under them go wobbly.
  // Rounds only nudge them (see shrugOff): they come down by other means.
  weight: { density: 6, friction: 0.9, restitution: 0 },
  // A log rolls once it's loose. A concrete beam is the heaviest thing a shot will move.
  log: { density: 1.1, friction: 0.9, restitution: 0.04 },
  beam: { density: 2.4, friction: 0.7, restitution: 0 },
  ice: { density: 0.9, friction: 0.02, restitution: 0.05 },
  grump: { density: 0.5, friction: 0.9, restitution: 0.05 },
  // Light for its size and standing on a narrow edge: one good hit tips it over.
  tall: { density: 0.6, friction: 0.9, restitution: 0.02 },
};
// What each kind of block sounds like when something smacks it.
const HIT_MAT: Record<BlockKind, HitMaterial> = {
  crate: 'wood',
  plank: 'wood',
  stone: 'adobe',
  glass: 'glass',
  barrel: 'barrel',
  tnt: 'tnt',
  pillar: 'wood',
  snowball: 'brush',
  roof: 'metal',
  house: 'house',
  office: 'concrete',
  tower: 'metal',
  wallpanel: 'drywall',
  steel: 'metal',
  shingle: 'tile',
  weight: 'metal',
  ice: 'metal',
  log: 'wood',
  beam: 'concrete',
  tall: 'adobe',
  grump: 'grump',
};
// Pieces that break apart when a ball hits them.
const BREAKS: Partial<Record<BlockKind, { impact: number; how: 'shatter' | 'poof' }>> = {
  glass: { impact: 4.5, how: 'shatter' },
  snowball: { impact: 6, how: 'poof' },
  // A Grumpkin goes poof at the first good knock
  grump: { impact: 2.5, how: 'poof' },
};


// How much battering each kind takes before it breaks apart. A solid full-speed hit
// is worth about 3, so wrapping paper gives out on the second, adobe and steel hold longer.
const TOUGHNESS: Record<BlockKind, number> = {
  crate: 5,
  plank: 4.5,
  stone: 9,
  glass: 1,
  barrel: 6,
  tnt: 1,
  pillar: 7,
  snowball: 1,
  roof: 4.5,
  house: 9,
  office: 10,
  tower: 10,
  wallpanel: 4,
  steel: 12,
  shingle: 5,
  // Shots never break the weight: it's a tool.
  weight: Infinity,
  // Ice never breaks from a shot: it skates away instead. Knock it off the rock.
  ice: 99,
  grump: 1,
  log: 7,
  beam: 16,
  tall: 6,
};
// A falling weight crushes whatever it lands on from about half a metre up.
const CRUSH_SPEED = 4.2;

// Every target is this much heavier than its base density, so a heavy iron ball
// shoves solid blocks instead of swatting cardboard boxes.
const TARGET_WEIGHT = 2.5;

const KIND_BY_CHAR: Record<string, BlockKind> = {
  C: 'crate',
  S: 'stone',
  G: 'glass',
  B: 'barrel',
  T: 'tnt',
  O: 'snowball',
  W: 'weight',
  I: 'ice',
  L: 'log',
};
/** The weight is a tool, never a target: it doesn't count toward clearing the level. */
const isTarget = (b: { kind: BlockKind }) => b.kind !== 'weight';
const PILLAR_D = 0.5;
const TALL_D = 0.42;
const ROOF_H = 0.62;

// ---------------------------------------------------------------- state

/** A level handed in by the test hook, played in place of the real one. */
let testLevel: LevelDef | null = null;
const getLevel = (i: number) => testLevel ?? getLevelDef(i);

interface Block {
  body: RAPIER.RigidBody;
  mesh: THREE.Mesh;
  kind: BlockKind;
  dead: boolean;
  prevSpeed: number;
  spawn: THREE.Vector3;
  lastSound: number;
  /** How battered it is; it breaks apart at TOUGHNESS[kind]. */
  damage: number;
  /** Up-down speed last step, so a piece knows how hard it landed and a weight how hard it fell. */
  prevVy: number;
  /** Weights: their motion before the last step, so a cannonball's shove can be undone. */
  prevVel?: THREE.Vector3;
  prevAng?: THREE.Vector3;
  /** Only on Grumpkins: what this one's up to. */
  grump?: GrumpBrain;
}

interface Ball {
  body: RAPIER.RigidBody;
  mesh: THREE.Mesh;
  r: number;
  bomb: boolean;
  age: number;
  slowFor: number;
  dead: boolean;
  prevSpeed: number;
  lastKick: number;
  /** Blocks this ball has already dented: a ball rattling against one block is one hit. */
  battered: Set<object>;
  tracer: THREE.Mesh;
  /** Real velocity while the round is in flight; null once it has struck something. */
  fly: THREE.Vector3 | null;
  /** The trigger pull it came from (a triple shot is three balls, one shot). */
  shot: Shot;
}

/** One pull of the trigger and everything it brings down in the next few seconds. */
interface Shot {
  t: number;
  /** Targets cleared so far. */
  count: number;
  /** Targets standing when it was fired. */
  standing: number;
  /** First block it struck, and how many targets were resting above it right then. */
  struck: Block | null;
  above: number;
  weak: boolean;
  slowmo: boolean;
  /** Where the action is: the average of what came down. */
  at: THREE.Vector3;
}

interface PendingBlast {
  pos: THREE.Vector3;
  delay: number;
  radius: number;
  power: number;
}

type Phase = 'loading' | 'title' | 'playing' | 'paused' | 'won' | 'lost';

const saveData = load();
setSoundEnabled(saveData.sound);
setMusic(saveData.music);

let world: RAPIER.World;
let events: RAPIER.EventQueue;
let rockBodies: RAPIER.RigidBody[] = [];

/** A rope bridge: slats hung on rope joints between two rocks. */
interface RopeBridge {
  slats: { body: RAPIER.RigidBody; mesh: THREE.Mesh }[];
  /** Ropes under the slats: these carry the load, and a blast can snap them. */
  deck: { mesh: THREE.Mesh; a: () => THREE.Vector3; b: () => THREE.Vector3; joint: RAPIER.ImpulseJoint | null }[];
  /** Hand ropes along the top, just for looks. hand[i] spans the same gap as deck[i]. */
  hand: { mesh: THREE.Mesh; a: () => THREE.Vector3; b: () => THREE.Vector3 }[];
}
let ropeBridges: RopeBridge[] = [];
/** Blocks below this height have fallen off every rock. */
let fallY = ROCK_TOP - 1.2;

/** The flat top of one floating rock: centre of its top face and its size. */
interface Top {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  /** Long range steel on the ground this many yards out, scaled up to match. */
  yards?: number;
}

let phase: Phase = 'loading';
let levelIndex = saveData.level;
let ammo = 0;
/** Shots a sharp player needs. Stars are your shot count against it. */
let par = 0;
let shotsFired = 0;
let blocks: Block[] = [];
let balls: Ball[] = [];
let blasts: PendingBlast[] = [];
let totalBlocks = 0;
let cleared = 0;
let pendingBooster: BoosterId | null = null;
let rapidUntil = 0;
let cooldown = 0;
let loseWait = 0;
let loseSettled = 0;
let winTimer = -1;
let time = 0;
let blinkTimer = 3;

const blockByCollider = new Map<number, Block>();

// Texas star: a spinning frame on an axle with weighted plates welded to each arm.
interface Plate {
  body: RAPIER.RigidBody;
  mesh: THREE.Object3D;
  joint: RAPIER.ImpulseJoint | null;
  attached: boolean;
  age: number;
}
/** A spinning steel target: a fixed anchor, one or more turning parts, and the post. */
interface StarRig {
  anchor: RAPIER.RigidBody;
  parts: { body: RAPIER.RigidBody; mesh: THREE.Object3D }[];
  post: THREE.Object3D;
  top: number;
  axle: THREE.Vector3;
}
/** Every spinner in the level; `starRig` is the one being built. */
let starRigs: StarRig[] = [];
let starRig: StarRig | null = null;

/** A piece of practical-shooting steel. Fixed until it's had enough hits, then it falls. */
interface Steel {
  body: RAPIER.RigidBody;
  mesh: THREE.Mesh;
  size: 'big' | 'plate' | 'paddle';
  need: number;
  hits: number;
  down: boolean;
  far: boolean;
  /** The front face, in the steel's own frame, for paint chips. */
  faceZ: number;
  /** Rocks back on its stand after a hit that doesn't drop it. */
  wobble: number;
  /** Which way it goes when it drops. */
  push: THREE.Vector3;
  arrow: THREE.Object3D | null;
  arrowY: number;
  /** A spinner swings on its axle instead of falling over. theta is about x, 0 hanging down. */
  spin?: { theta: number; omega: number; done: boolean };
  /** Long range steel is built bigger. */
  scale: number;
  /** Plates and paddles swing back on a hinge and stay there. */
  fall?: { theta: number; omega: number; target: number; axis: THREE.Vector3; pivot: THREE.Vector3; off: THREE.Vector3; rests: number; done: boolean };
  /** Which side of its tree a paddle hangs on. */
  side?: number;
}
let steels: Steel[] = [];
const steelByCollider = new Map<number, Steel>();
let plates: Plate[] = [];
const plateByCollider = new Map<number, Plate>();
const STAR_GROUP = (0x0004 << 16) | 0xfffb; // star parts never collide with each other
// Plates don't touch balls in the physics at all: a hit is detected by hand and the
// plate pops off cleanly, so none of the ball's push ever reaches the star's arms.
const PLATE_GROUP = (0x0004 << 16) | 0xfff9;
// Blocks touch everything; the bit is so rubble can leave them out.
const BLOCK_GROUPS = (0x0008 << 16) | 0xffff;
const PLATE_T = 0.12;
const ballByCollider = new Map<number, Ball>();

const gun = {
  yaw: 0,
  pitch: 0.25,
  targetYaw: 0,
  targetPitch: 0.25,
  recoil: 0,
  blink: 0,
  look: new THREE.Vector2(),
  tint: null as string | null,
};

const aim = { active: false, pointerId: -1, target: new THREE.Vector3(0, 5, ROCK_Z) };

// ---------------------------------------------------------------- level building

function v3(b: RAPIER.RigidBody) {
  const t = b.translation();
  return new THREE.Vector3(t.x, t.y, t.z);
}

function addBlock(kind: BlockKind, x: number, y: number, z: number, w: number, h: number, d: number, variant = 0) {
  const p = PROPS[kind];
  const body = world.createRigidBody(
    // Tumbleweeds get rolling drag, or one nudged on top of a stack would roll off by itself.
    RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setSleeping(true).setAngularDamping(kind === 'snowball' ? 2.5 : 0.3),
  );
  const shape =
    kind === 'barrel' || kind === 'pillar'
      ? RAPIER.ColliderDesc.cylinder(h / 2, w / 2)
      : kind === 'log'
        ? RAPIER.ColliderDesc.cylinder(d / 2, w / 2).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 })
      : kind === 'snowball'
        ? RAPIER.ColliderDesc.ball(w / 2)
        : kind === 'roof'
          ? RAPIER.ColliderDesc.convexHull(roofPoints(w, h, d))!
          : RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2);
  shape.setDensity(p.density * TARGET_WEIGHT).setFriction(p.friction).setRestitution(p.restitution);
  // Ice stays slippery whatever sits on it.
  if (kind === 'ice') shape.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
  // Every piece reports collisions so it can make a sound when it lands or gets knocked.
  shape.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
  shape.setCollisionGroups(BLOCK_GROUPS);
  const collider = world.createCollider(shape, body);
  const mesh = makeBlockMesh(kind, w, h, d, variant);
  mesh.position.set(x, y, z);
  const b: Block = { body, mesh, kind, dead: false, prevSpeed: 0, spawn: new THREE.Vector3(x, y, z), lastSound: 0, damage: 0, prevVy: 0 };
  blocks.push(b);
  blockByCollider.set(collider.handle, b);
  return b;
}

// ---------------------------------------------------------------- buildings

const GAP = 0.006;

/** A house: one big walled block with a tile roof, a wreath and lights. */
function buildHouse(o: Top, cx: number, W: number, D: number) {
  const H = 1.4;
  addBlock('house', cx, o.y + H / 2 + GAP, o.z, W, H, D);
  const rw = W + 0.3;
  const rh = 0.85;
  const rd = D + 0.3;
  addBlock('shingle', cx, o.y + H + GAP * 2 + rh / 2, o.z, rw, rh, rd);
}

/** Office and skyscraper: each floor is two halves, side by side. The skyscraper has a star on top. */
function buildHighRise(o: Top, cx: number, W: number, D: number, floors: number, tower: boolean) {
  const fh = tower ? 0.95 : 1.0;
  let y = o.y;
  for (let f = 0; f < floors; f++) {
    for (const s of [-1, 1]) addBlock(tower ? 'tower' : 'office', cx + (s * W) / 4, y + fh / 2 + GAP, o.z, W / 2 - GAP, fh, D);
    y += fh + GAP * 2;
  }
  if (tower) {
    addBlock('steel', cx, y + 0.4 + GAP, o.z, 0.32, 0.8, 0.32);
  } else {
    for (const x of [-W / 4, W / 4]) addBlock('crate', cx + x, y + 0.3 + GAP, o.z, 0.6, 0.6, 0.6);
  }
}

/** Drywall on studs, in tall one-metre panels that tip over easily. */
function buildWall(o: Top, cx: number, W: number, H: number) {
  const n = Math.max(1, Math.round(W));
  const pw = W / n;
  for (let i = 0; i < n; i++) addBlock('wallpanel', cx - W / 2 + pw * (i + 0.5), o.y + H / 2 + GAP, o.z, pw - GAP * 2, H, 0.3);
}

function buildStructure(o: Top, st: Structure) {
  if (st.type === 'house') buildHouse(o, o.x + st.x, st.w, st.d);
  else if (st.type === 'wall') buildWall(o, o.x + st.x, st.w, st.h);
  else buildHighRise(o, o.x + st.x, st.w, st.d, st.floors, st.type === 'tower');
}

function clearWorld() {
  grumpFront = [];
  grumpTotal = grumpGone = grumpQueue = 0;
  bubbleEl.classList.add('hidden');
  bridgeLoads.clear();
  shot = null;
  endKillCam();
  for (const b of blocks) {
    // Dead ones are already gone, or lying in the desert as rubble.
    if (b.dead) continue;
    world.removeRigidBody(b.body);
    disposeMesh(b.mesh);
  }
  for (const b of balls) {
    world.removeRigidBody(b.body);
    disposeMesh(b.mesh);
    disposeMesh(b.tracer);
  }
  for (const br of ropeBridges) {
    for (const sl of br.slats) {
      world.removeRigidBody(sl.body);
      disposeMesh(sl.mesh);
    }
    for (const r of [...br.deck, ...br.hand]) disposeMesh(r.mesh);
  }
  ropeBridges = [];
  for (const r of rockBodies) world.removeRigidBody(r);
  rockBodies = [];
  for (const p of plates) {
    world.removeRigidBody(p.body);
    disposeMesh(p.mesh);
  }
  plates = [];
  plateByCollider.clear();
  for (const rig of starRigs) {
    for (const part of rig.parts) {
      world.removeRigidBody(part.body);
      disposeMesh(part.mesh);
    }
    world.removeRigidBody(rig.anchor);
    disposeMesh(rig.post);
  }
  starRigs = [];
  starRig = null;
  for (const st of steels) {
    world.removeRigidBody(st.body);
    disposeMesh(st.mesh);
    if (st.arrow) disposeMesh(st.arrow);
  }
  steels = [];
  steelByCollider.clear();
  for (const rb of rubble) {
    world.removeRigidBody(rb.body);
    disposeMesh(rb.mesh);
  }
  rubble = [];
  blocks = [];
  balls = [];
  blasts = [];
  blockByCollider.clear();
  ballByCollider.clear();
  clearEffects();
}

/** Stacks an ASCII front view onto a rock top. */
function buildRows(o: Top, rowsIn: string[], depth: number) {
  if (!rowsIn.length) return;
  const cols = Math.max(...rowsIn.map((r) => r.length));
  const colX = (c: number) => o.x + c - (cols - 1) / 2;
  const rowZ = (k: number) => o.z + k - (depth - 1) / 2;
  // Work out where each row's floor is first, so a pillar knows how tall to be.
  const rows = rowsIn.map((r) => r.padEnd(cols, '.'));
  const rowH = rows.map((row) =>
    /^[=.]+$/.test(row) && row.includes('=') ? PLANK_T : /^[#.]+$/.test(row) && row.includes('#') ? BEAM_T : /^[\^.]+$/.test(row) ? ROOF_H : BLOCK,
  );
  const floors: number[] = [];
  let f = o.y;
  for (let r = rows.length - 1; r >= 0; r--) {
    floors[r] = f;
    // Rows sit flush, so nothing starts out floating over the row below.
    f += rowH[r] + 0.004;
  }
  for (let r = rows.length - 1; r >= 0; r--) {
    const row = rows[r];
    const floor = floors[r];
    for (let c = 0; c < cols; c++) {
      const ch = row[c];
      if (ch === 'P') {
        // A pillar runs up through every '|' stacked above it.
        let top = r;
        while (top - 1 >= 0 && rows[top - 1][c] === '|') top--;
        const h = floors[top] + rowH[top] - floor - 0.02;
        for (let k = 0; k < depth; k++) addBlock('pillar', colX(c), floor + h / 2 + 0.005, rowZ(k), PILLAR_D, h, PILLAR_D);
      } else if (ch === 'H') {
        // A brick wall section on end, as high as the '|' stacked above it: wide, thin front to
        // back, so a hit tips it over backward into whatever stands behind.
        let top = r;
        while (top - 1 >= 0 && rows[top - 1][c] === '|') top--;
        const h = floors[top] + rowH[top] - floor - 0.02;
        for (let k = 0; k < depth; k++) addBlock('tall', colX(c), floor + h / 2 + 0.005, rowZ(k), BLOCK - 0.06, h, TALL_D);
      } else if (ch === '^') {
        addBlock('roof', colX(c), floor + ROOF_H / 2 + 0.005, o.z, BLOCK, ROOF_H, depth - 0.06);
      } else if (ch === '=') {
        let end = c;
        while (end + 1 < cols && row[end + 1] === '=') end++;
        const x = (colX(c) + colX(end)) / 2;
        addBlock('plank', x, floor + PLANK_T / 2 + 0.005, o.z, end - c + 1 - 0.06, PLANK_T, depth - 0.06);
        c = end;
      } else if (ch === '#') {
        // A run of # is one concrete beam across the whole run, full depth.
        let end = c;
        while (end + 1 < cols && row[end + 1] === '#') end++;
        const x = (colX(c) + colX(end)) / 2;
        const t = BEAM_T;
        addBlock('beam', x, floor + t / 2 + 0.005, o.z, end - c + 1 - 0.04, t, depth - 0.04);
        c = end;
      } else if (ch === 'L') {
        // A log lies on its side, front to back, one per cell.
        addBlock('log', colX(c), floor + LOG_D / 2 + 0.005, o.z, LOG_D, LOG_D, depth - 0.06);
      } else if (KIND_BY_CHAR[ch]) {
        for (let k = 0; k < depth; k++) {
          addBlock(KIND_BY_CHAR[ch], colX(c), floor + BLOCK / 2 + 0.005, rowZ(k), BLOCK, BLOCK, BLOCK);
        }
      }
    }
  }
}

/** Where a platform's rock sits and how big it is. */
function platformTop(p: Platform): Top {
  const cols = p.rows?.length ? Math.max(...p.rows.map((r) => r.length)) : 3;
  const depth = p.depth ?? 2;
  if (p.yards) {
    const s = rangeScale(p.yards);
    return { x: p.x, y: 0, z: GUN_PIVOT.z - p.yards * YARD, w: (p.w ?? 2.2) * s, d: (p.d ?? 1.6) * s, yards: p.yards };
  }
  return {
    x: p.x,
    y: ROCK_TOP + (p.y ?? 0),
    z: ROCK_Z - (p.z ?? 0),
    w: p.w ?? cols + 0.3,
    d: p.d ?? depth + 0.3,
  };
}

const SLAT_T = 0.12;
const RAIL_H = 0.62;

/** A rope bridge: an odd number of slats hanging in a sagging curve, each tied to the
 *  next by a rope at either side, the end ones tied to the rocks. It sags under load,
 *  swings when you hit it, and a blast can snap it. */
function buildRopeBridge(
  n: Top,
  f: Top,
  nBody: RAPIER.RigidBody,
  fBody: RAPIER.RigidBody,
  alongX: boolean,
  e0: number,
  e1: number,
  across: number,
  width: number,
  br: Bridge,
) {
  const span = Math.abs(e1 - e0);
  const count = Math.max(5, Math.round(span / 0.45)) | 1;
  const sag = 0.12 + span * 0.1;
  const top = n.y - SLAT_T / 2;
  const hw = width / 2 - 0.05;
  // World point on the curve at t (0 = near rock edge, 1 = far), `side` across, `lift` up.
  const at = (t: number, side = 0, lift = 0) => {
    const u = e0 + (e1 - e0) * t;
    const y = top - 4 * sag * t * (1 - t) + lift;
    return alongX ? new THREE.Vector3(u, y, across + side) : new THREE.Vector3(across + side, y, u);
  };
  // Slat axes: "along" runs from the near rock to the far one.
  const alongAxis = alongX ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, -1);
  const L = (a: number, upY: number, side: number) => (alongX ? new THREE.Vector3(a, upY, side) : new THREE.Vector3(side, upY, -a));
  const chord = at(0).distanceTo(at(1 / count));
  const half = (chord * 0.9) / 2;
  const sx = alongX ? half * 2 : width;
  const sz = alongX ? width : half * 2;

  const rb: RopeBridge = { slats: [], deck: [], hand: [] };
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const c = at(t);
    const tangent = at(t + 0.001).sub(at(t - 0.001)).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(alongAxis, tangent);
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(c.x, c.y, c.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
        // A sleeping slat lets whatever stands on it drop straight through, so slats never sleep.
        .setCanSleep(false)
        // Damped enough to come to rest under a load instead of rocking it off.
        .setLinearDamping(1.2)
        .setAngularDamping(2.5),
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, SLAT_T / 2, sz / 2).setDensity(7).setFriction(0.9), body);
    const mesh = makeSlat(sx, SLAT_T, sz, (sd) => L(0, SLAT_T / 2, sd * hw), RAIL_H);
    mesh.position.copy(c);
    mesh.quaternion.copy(q);
    rb.slats.push({ body, mesh });
  }

  // A point on slat i in its own frame, as world space follows it around.
  const onSlat = (i: number, local: THREE.Vector3) => () => rb.slats[i].mesh.localToWorld(local.clone());
  const fixedPt = (p: THREE.Vector3) => () => p;
  const bodyLocal = (body: RAPIER.RigidBody, w: THREE.Vector3) => {
    const tr = body.translation();
    return { x: w.x - tr.x, y: w.y - tr.y, z: w.z - tr.z };
  };
  // Posts on each rock edge hold the ends of the ropes.
  for (const [t, side] of [[0, -1], [0, 1], [1, -1], [1, 1]]) {
    const p = at(t, side * (hw + 0.04));
    addBridgePost(p.x, p.y - 0.25, p.z, RAIL_H + 0.45);
  }
  for (let i = 0; i <= count; i++) {
    for (const sd of [-1, 1]) {
      // Deck rope: from the far end of slat i-1 (or the near rock) to the near end of slat i (or the far rock).
      const aLocal = L(half, 0, sd * hw);
      const bLocal = L(-half, 0, sd * hw);
      const aWorld = i === 0 ? at(0, sd * hw) : rb.slats[i - 1].mesh.localToWorld(aLocal.clone());
      const bWorld = i === count ? at(1, sd * hw) : rb.slats[i].mesh.localToWorld(bLocal.clone());
      const body1 = i === 0 ? nBody : rb.slats[i - 1].body;
      const body2 = i === count ? fBody : rb.slats[i].body;
      const anchor1 = i === 0 ? bodyLocal(nBody, aWorld) : aLocal;
      const anchor2 = i === count ? bodyLocal(fBody, bWorld) : bLocal;
      const joint = world.createImpulseJoint(RAPIER.JointData.rope(aWorld.distanceTo(bWorld) + 0.01, anchor1, anchor2), body1, body2, true);
      rb.deck.push({
        mesh: makeRope(),
        a: i === 0 ? fixedPt(aWorld) : onSlat(i - 1, aLocal),
        b: i === count ? fixedPt(bWorld) : onSlat(i, bLocal),
        joint,
      });
      // Hand rope along the tops of the hangers.
      const ha = L(0, SLAT_T / 2 + RAIL_H, sd * hw);
      rb.hand.push({
        mesh: makeRope(),
        a: i === 0 ? fixedPt(at(0, sd * (hw + 0.04), RAIL_H + 0.1)) : onSlat(i - 1, ha),
        b: i === count ? fixedPt(at(1, sd * (hw + 0.04), RAIL_H + 0.1)) : onSlat(i, ha),
      });
    }
  }
  ropeBridges.push(rb);
  syncRopes();

  if (br.rows?.length) {
    const mid = at(0.5, 0, SLAT_T / 2 + 0.005);
    const before = blocks.length;
    buildRows({ x: mid.x, y: mid.y, z: mid.z, w: 1, d: 1 }, br.rows, 1);
    for (const b of blocks.slice(before)) bridgeLoads.add(b);
  }
}

/** Moves slat meshes to their bodies and redraws every rope. */
function syncRopes() {
  for (const rb of ropeBridges) {
    for (const sl of rb.slats) {
      const t = sl.body.translation();
      const r = sl.body.rotation();
      sl.mesh.position.set(t.x, t.y, t.z);
      sl.mesh.quaternion.set(r.x, r.y, r.z, r.w);
      sl.mesh.updateMatrixWorld();
    }
    for (const r of [...rb.deck, ...rb.hand]) if (r.mesh.visible) setRope(r.mesh, r.a(), r.b());
  }
}

/** A blast snaps any bridge rope close to it, and shoves the slats. */
function blastBridges(pos: THREE.Vector3, radius: number, power: number) {
  for (const rb of ropeBridges) {
    rb.deck.forEach((d, i) => {
      if (!d.joint) return;
      const mid = d.a().add(d.b()).multiplyScalar(0.5);
      if (mid.distanceTo(pos) > radius * 0.75) return;
      world.removeImpulseJoint(d.joint, true);
      d.joint = null;
      d.mesh.visible = false;
      rb.hand[i].mesh.visible = false;
      burst(mid, '#c9a36b', 6, 4, 0.12);
    });
    for (const sl of rb.slats) {
      const dir = v3(sl.body).sub(pos);
      const d = dir.length();
      if (d > radius) continue;
      const k = (1 - d / radius) * sl.body.mass();
      dir.normalize();
      sl.body.applyImpulse({ x: dir.x * power * k, y: (dir.y * power + 3) * k, z: dir.z * power * k }, true);
    }
  }
}

/** Joins two rocks at the same height with a rope bridge, maybe with blocks on it.
 *  Rocks at different heights stay apart: stairs only got in the way of shots at the back rock. */
function buildBridge(a: Top, b: Top, br: Bridge, bodyA: RAPIER.RigidBody, bodyB: RAPIER.RigidBody) {
  const gapX = Math.abs(a.x - b.x) - (a.w + b.w) / 2;
  const gapZ = Math.abs(a.z - b.z) - (a.d + b.d) / 2;
  const alongX = gapX >= gapZ;
  const [n, f] = alongX ? (a.x < b.x ? [a, b] : [b, a]) : a.z > b.z ? [a, b] : [b, a];
  // Edges facing each other, and the middle of the span.
  const e0 = alongX ? n.x + n.w / 2 : n.z - n.d / 2;
  const e1 = alongX ? f.x - f.w / 2 : f.z + f.d / 2;
  // Run down the middle of where the two rocks overlap side to side.
  const lo0 = alongX ? Math.max(n.z - n.d / 2, f.z - f.d / 2) : Math.max(n.x - n.w / 2, f.x - f.w / 2);
  const hi0 = alongX ? Math.min(n.z + n.d / 2, f.z + f.d / 2) : Math.min(n.x + n.w / 2, f.x + f.w / 2);
  const across = hi0 > lo0 ? (lo0 + hi0) / 2 : alongX ? (n.z + f.z) / 2 : (n.x + f.x) / 2;
  const width = THREE.MathUtils.clamp(hi0 - lo0 - 0.5, 1.1, 1.6);
  if (Math.abs(n.y - f.y) >= 0.05) return;
  buildRopeBridge(n, f, n === a ? bodyA : bodyB, n === a ? bodyB : bodyA, alongX, e0, e1, across, width, br);
}

/** Several rocks all stand at the same height, so every shot is level or a little downhill.
 *  A rock that would now hide behind a nearer one slides sideways, to whichever side is the
 *  shorter move, until it stands clear. Bridges stay only between rocks that didn't move. */
function evenOut(plats: Platform[], bridges: Bridge[]) {
  const isNear = (p: Platform) => !p.yards && !p.far;
  if (plats.filter(isNear).length < 2) return { plats, bridges };
  const out = plats.map((p) => (isNear(p) ? { ...p, y: 0 } : p));
  const order = out.map((p, i) => ({ p, i })).filter(({ p }) => isNear(p)).sort((a, b) => (a.p.z ?? 0) - (b.p.z ?? 0));
  const placed: Platform[] = [];
  const moved = new Set<number>();
  // Compare as the camera sees them: farther rocks shrink toward the middle of the view.
  const viewDist = CAM_POS.z - ROCK_Z;
  const scale = (p: Platform) => viewDist / (viewDist + (p.z ?? 0));
  const half = (p: Platform) => (platformTop(p).w / 2) * scale(p);
  const blocked = (p: Platform, x: number) => placed.some((q) => Math.abs(x * scale(p) - q.x * scale(q)) < half(p) + half(q) + 0.4);
  for (const { p, i } of order) {
    let x = p.x;
    if (blocked(p, x)) {
      let best = Infinity;
      for (const q of placed) {
        for (const side of [-1, 1]) {
          const nx = (q.x * scale(q) + side * (half(p) + half(q) + 0.5)) / scale(p);
          if (!blocked(p, nx) && Math.abs(nx - p.x) < Math.abs(best - p.x)) best = nx;
        }
      }
      x = best;
      moved.add(i);
    }
    out[i] = { ...out[i], x };
    placed.push(out[i]);
  }
  const kept = bridges.filter((br) => {
    if (moved.has(br.a) || moved.has(br.b)) return false;
    const lo = Math.min(out[br.a].x, out[br.b].x);
    const hi = Math.max(out[br.a].x, out[br.b].x);
    return !order.some(({ i }) => i !== br.a && i !== br.b && out[i].x > lo && out[i].x < hi && Math.abs((out[i].z ?? 0) - (out[br.a].z ?? 0)) < 2);
  });
  return { plats: out, bridges: kept };
}

/** Roughly how tall what stands on a rock is, in metres above its top. */
function contentHeight(p: Platform) {
  let h = 0;
  for (const row of p.rows ?? []) h += /^[#.]+$/.test(row) ? BEAM_T : /^[=.]+$/.test(row) ? 0.15 : BLOCK;
  for (const st of p.structures ?? []) {
    h = Math.max(h, st.type === 'house' ? 2.4 : st.type === 'wall' ? st.h : st.floors * (st.type === 'tower' ? 0.95 : 1) + 0.9);
  }
  const steelH = { ipsc: 1.9, rack: 1.3, tree: 2.3, spinner: 2, star: 2.6 } as const;
  for (const sd of p.steel ?? []) h = Math.max(h, steelH[sd.type]);
  return h;
}

/** Every level has to fit an upright phone without scrolling. Rocks that won't fit side by
 *  side in this width go in rows, one behind the other like stadium seats: each row stands
 *  far enough back and high enough up to show over the one in front. */
const MAX_ROW_W = 8;
// Roughly where the camera stands, side on (world z).
const SIGHT_Z = 11;
/** The rifle always stands at least this far above the highest rock top, so no shot at a
 *  rock ever has to climb: every target sits a little below the gun. */
const EYE_OVER = 2.4;
/** How far under the camera the muzzle sits (about; it depends on the screen). */
const MUZZLE_DROP = 1.3;
const ROW_GAP = 0.6;
function arrange(given: Platform[], givenBridges: Bridge[]) {
  const ev = evenOut(given, givenBridges);
  const isNear = (p: Platform) => !p.yards && !p.far;
  const near = ev.plats.map((p, i) => i).filter((i) => isNear(ev.plats[i]));
  const span = (idx: number[], pl: Platform[]) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const i of idx) {
      const t = platformTop(pl[i]);
      lo = Math.min(lo, t.x - t.w / 2);
      hi = Math.max(hi, t.x + t.w / 2);
    }
    return { lo, hi };
  };
  const all = span(near, ev.plats);
  if (near.length < 2 || all.hi - all.lo <= MAX_ROW_W + 0.01) return ev;
  // Front to back, then left to right, as the level was drawn.
  const order = near.slice().sort((a, b) => (given[a].z ?? 0) - (given[b].z ?? 0) || given[a].x - given[b].x);
  const bridged = (a: number, b: number) => givenBridges.some((br) => (br.a === a && br.b === b) || (br.a === b && br.b === a));
  const rows: number[][] = [];
  let cur: number[] = [];
  let curW = 0;
  for (const i of order) {
    const w = platformTop(given[i]).w;
    const gap = cur.length && bridged(cur[cur.length - 1], i) ? 1.4 : ROW_GAP;
    if (cur.length && curW + gap + w > MAX_ROW_W) {
      rows.push(cur);
      cur = [];
      curW = 0;
    }
    curW += (cur.length ? (bridged(cur[cur.length - 1], i) ? 1.4 : ROW_GAP) : 0) + w;
    cur.push(i);
  }
  if (cur.length) rows.push(cur);
  const out = ev.plats.slice();
  // The camera stands above the highest rock, which lets the rows behind sit lower, which
  // lets the camera come down: settle on where they agree.
  let eye = EYE_OVER;
  for (let pass = 0; pass < 8; pass++) {
    let z = 0;
    let y = 0;
    let highest = 0;
    for (const row of rows) {
      // Keep the spacing as drawn when it already fits and nothing overlaps; else pack them.
      const drawn = row.map((i) => ({ i, x: given[i].x, w: platformTop(given[i]).w })).sort((a, b) => a.x - b.x);
      const clear = drawn.every((d, k) => k === 0 || d.x - d.w / 2 >= drawn[k - 1].x + drawn[k - 1].w / 2 + 0.3);
      const width = drawn[drawn.length - 1].x + drawn[drawn.length - 1].w / 2 - (drawn[0].x - drawn[0].w / 2);
      let xs: number[];
      if (clear && width <= MAX_ROW_W) {
        const mid = (drawn[0].x - drawn[0].w / 2 + drawn[drawn.length - 1].x + drawn[drawn.length - 1].w / 2) / 2;
        xs = drawn.map((d) => d.x - mid);
      } else {
        const order2 = row.map((i) => ({ i, w: platformTop(given[i]).w }));
        const total = order2.reduce((n, d, k) => n + d.w + (k ? (bridged(order2[k - 1].i, d.i) ? 1.4 : ROW_GAP) : 0), 0);
        let x = -total / 2;
        const placed = new Map<number, number>();
        order2.forEach((d, k) => {
          if (k) x += bridged(order2[k - 1].i, d.i) ? 1.4 : ROW_GAP;
          placed.set(d.i, x + d.w / 2);
          x += d.w;
        });
        xs = drawn.map((d) => placed.get(d.i)!);
      }
      drawn.forEach((d, k) => (out[d.i] = { ...given[d.i], x: xs[k], z, y }));
      // The next row stands just high enough for the camera to see it over this one's top.
      const deep = Math.max(...row.map((i) => platformTop(given[i]).d));
      const top = y + Math.max(...row.map((i) => contentHeight(given[i])));
      const back = z + deep / 2;
      z = back + 1.4 + deep / 2;
      const toCam = SIGHT_Z - (ROCK_Z - back);
      // Clear for the rounds too: they leave the muzzle, a little under the camera.
      const fire = eye - MUZZLE_DROP;
      y = Math.max(y, top + ((top - fire) * 1.4) / toCam + 0.35);
    }
    for (const row of rows) for (const i of row) highest = Math.max(highest, out[i].y ?? 0);
    if (highest + EYE_OVER <= eye + 0.05) break;
    eye = highest + EYE_OVER;
  }
  // Long-range steel would hide behind the raised rows: stand it off to one side, but not
  // so far that it leaves an upright phone's screen.
  out.forEach((p, i) => {
    if (!p.yards) return;
    const side = p.x === 0 ? (i % 2 ? 1 : -1) : Math.sign(p.x);
    out[i] = { ...p, x: side * Math.max(Math.abs(p.x), p.yards * YARD * 0.22) };
  });
  // Bridges only between neighbours left in the same row.
  const rowOf = new Map<number, number>();
  rows.forEach((r, k) => r.forEach((i) => rowOf.set(i, k)));
  const bridges = givenBridges.filter((br) => {
    if (!rowOf.has(br.a) || rowOf.get(br.a) !== rowOf.get(br.b)) return false;
    const lo = Math.min(out[br.a].x, out[br.b].x);
    const hi = Math.max(out[br.a].x, out[br.b].x);
    return !rows[rowOf.get(br.a)!].some((i) => i !== br.a && i !== br.b && out[i].x > lo && out[i].x < hi);
  });
  return { plats: out, bridges };
}

/** Every body wakes the first time it touches another, so a freshly built level would
 *  spend its first second settling in front of you, and a shaky one would tip over
 *  and pay out. Run that second now, out of sight and without any of the game's rules
 *  (no breaking, no TNT, no coins), drop whatever ends up off the rock, and put the
 *  rest to sleep. */
/** Blocks standing on rope bridges: put to sleep there, they drop through the slats. */
const bridgeLoads = new Set<Block>();
const SETTLE_MIN = 45;
const SETTLE_MAX = 240;
const vlen = (v: { x: number; y: number; z: number }) => Math.hypot(v.x, v.y, v.z);
function settleQuietly(lowestTop: number) {
  // Blocks are made asleep, so wake them all: anything left asleep would hang where it was put.
  for (const b of blocks) b.body.wakeUp();
  for (let i = 0; i < SETTLE_MAX; i++) {
    stepSpinners(STEP);
    world.step(events);
    events.drainCollisionEvents(() => {});
    // Done once nothing is still moving.
    if (i >= SETTLE_MIN && blocks.every((b) => b.body.isSleeping() || vlen(b.body.linvel()) < 0.05)) break;
  }
  for (const b of blocks) {
    const p = b.body.translation();
    // Below the lowest rock top means it came off a rock; still moving means it's on its way.
    const moving = !b.body.isSleeping() && vlen(b.body.linvel()) > 0.3;
    if (p.y < lowestTop || moving || Math.abs(p.x) > 30 || Math.abs(p.z - ROCK_Z) > 30) {
      b.dead = true;
      for (const [h, x] of blockByCollider) if (x === b) blockByCollider.delete(h);
      world.removeRigidBody(b.body);
      disposeMesh(b.mesh);
      continue;
    }
    const r = b.body.rotation();
    b.mesh.position.set(p.x, p.y, p.z);
    b.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    if (!bridgeLoads.has(b)) b.body.sleep();
  }
  blocks = blocks.filter((b) => !b.dead);
  // Rope bridges stay awake: a slept slat lets whatever stands on it drop straight through.
}

// ---------------------------------------------------------------- Grumpkins (kid mode)
// Busy stealing Christmas up on the highest free tops. They're the whole job in kid mode: bonk
// the last one and the level's done. They hop about, duck, tease you when you miss, and now and
// then one makes off with a present. A few more come out as you knock them off, and every tenth
// level has a big one with a crown.
const GRUMP = { w: 0.92, h: 1.5, d: 0.7 };
const BOSS = { w: 1.5, h: 2.5, d: 1.1, hits: 6, coins: 20 };
const GRUMP_LEDGE = 1.3;
const GRUMP_STANDS = new Set<BlockKind>(['crate', 'stone', 'glass', 'barrel', 'tnt', 'plank', 'ice']);
/** On the hop, only cannonballs can touch them. */
const HOP_GROUPS = (0x0008 << 16) | 0x0002;
const DUCK = 0.6;

type Spot = { x: number; y: number; z: number };
interface GrumpBrain {
  mode: 'idle' | 'hop' | 'duck' | 'taunt' | 'flee';
  t: number;
  dur: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  arc: number;
  /** Seconds till it thinks of something to do. */
  next: number;
  boss: boolean;
  hits: number;
  hurt: number;
}
let grumpFront: Top[] = [];
let grumpTotal = 0;
let grumpGone = 0;
/** Still to come out. */
let grumpQueue = 0;
let grumpWait = 0;
let grumpStole = false;
let grumpSeed = 0;
let teased = 0;
let teasedShot: Shot | null = null;
/** Tests that need them to stand still turn this off. */
let grumpsLively = true;
const pickOne = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const standing = (b: Block) => {
  const r = b.body.rotation();
  return 1 - 2 * (r.x * r.x + r.z * r.z) > 0.97;
};

/** Everywhere a Grumpkin could stand right now: on top of a steady block, or on the ledge. */
function grumpSpots(margin = 0) {
  const boxes = blocks
    .filter((b) => !b.dead)
    .map((b) => {
      const p = b.grump?.mode === 'hop' ? { x: b.grump.to.x, y: b.grump.to.y, z: b.grump.to.z } : b.body.translation();
      let [w, h, d] = b.mesh.userData.size as number[];
      const up = standing(b);
      if (!up) {
        // Tipped over: the room it takes up the way it's lying now.
        const e = new THREE.Matrix4().makeRotationFromQuaternion(qInv.copy(b.body.rotation() as THREE.Quaternion)).elements;
        const span = (r: number) => Math.abs(e[r]) * w + Math.abs(e[r + 4]) * h + Math.abs(e[r + 8]) * d;
        [w, h, d] = [span(0), span(1), span(2)];
      }
      return { b, up, x: p.x, y: p.y, z: p.z, w, h, d };
    });
  const free = (s: Spot, under: (typeof boxes)[number] | null) =>
    !boxes.some(
      (o) =>
        o !== under &&
        Math.abs(o.x - s.x) < o.w / 2 + GRUMP.w / 2 - 0.02 + margin &&
        Math.abs(o.z - s.z) < o.d / 2 + GRUMP.d / 2 - 0.02 + margin &&
        o.y + o.h / 2 > s.y + 0.05 &&
        o.y - o.h / 2 < s.y + GRUMP.h + 0.1,
    );
  const cols = new Map<number, Spot>();
  for (const c of boxes) {
    if (!c.up || !GRUMP_STANDS.has(c.b.kind) || bridgeLoads.has(c.b) || c.w < 0.6 || c.d < 0.5) continue;
    if (!c.b.body.isSleeping() && vlen(c.b.body.linvel()) > 0.15) continue;
    const s = { x: c.x, y: c.y + c.h / 2, z: c.z };
    if (s.y < fallY + 0.4 || !free(s, c)) continue;
    const key = Math.round(c.x * 2);
    const was = cols.get(key);
    if (!was || s.y > was.y + 0.05 || (Math.abs(s.y - was.y) <= 0.05 && c.z > was.z)) cols.set(key, s);
  }
  const ledge: Spot[] = [];
  for (const t of grumpFront) {
    const n = Math.floor((t.w - 1) / 1.05) + 1;
    for (let i = 0; i < n; i++) {
      const s = { x: t.x - ((n - 1) * 1.05) / 2 + i * 1.05, y: t.y, z: ledgeZ(t) };
      if (free(s, null)) ledge.push(s);
    }
  }
  return { ups: [...cols.values()].sort((a, b) => a.x - b.x), ledge: ledge.sort((a, b) => a.x - b.x) };
}
const ledgeZ = (t: Top) => t.z + t.d / 2 + GRUMP_LEDGE / 2 - 0.05;

function addGrump(s: Spot) {
  const b = addBlock('grump', s.x, s.y + GRUMP.h / 2 + 0.005, s.z, GRUMP.w, GRUMP.h, GRUMP.d, grumpSeed++);
  b.grump = { mode: 'idle', t: 0, dur: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), arc: 1, next: 2 + Math.random() * 4, boss: false, hits: 1, hurt: 0 };
  return b;
}

function addGrumps(index: number, front: Top[]) {
  grumpFront = front;
  grumpSeed = index * 3;
  grumpStole = false;
  teasedShot = null;
  grumpWait = 1;
  if (!front.length) return;
  const isBoss = index % 10 === 9;
  if (isBoss) {
    // The big one takes the middle of the widest ledge, and never budges for a mere block.
    const t = front.reduce((a, b) => (b.w > a.w ? b : a));
    const b = addBlock('grump', t.x, t.y + BOSS.h / 2 + 0.005, ledgeZ(t), BOSS.w, BOSS.h, BOSS.d, BOSS_POSE);
    b.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, false);
    b.grump = { mode: 'idle', t: 0, dur: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), arc: 1, next: 3, boss: true, hits: BOSS.hits, hurt: 0 };
  }
  const want = Math.min(3 + Math.floor(index / 8), 6);
  const { ups, ledge } = grumpSpots();
  const picked: Spot[] = [];
  const nUp = Math.min(ups.length, want);
  for (let i = 0; i < nUp; i++) picked.push(ups[nUp === 1 ? 0 : Math.round((i * (ups.length - 1)) / (nUp - 1))]);
  // Not enough room up top: the rest stand on the ledge out front. Never more than three in all
  // once the ledge is in play, spread out so they don't wall off the blocks behind them.
  const nDown = isBoss ? 0 : Math.min(ledge.length, Math.max(0, 3 - picked.length));
  for (let i = 0; i < nDown; i++) picked.push(ledge[nDown === 1 ? Math.floor(ledge.length / 2) : Math.round((i * (ledge.length - 1)) / (nDown - 1))]);
  picked.forEach(addGrump);
  grumpQueue = Math.min(3 + Math.floor(index / 4), 8);
}

const grumpsUp = () => blocks.filter((b) => b.grump && !b.dead);
const grumpsLeft = () => Math.max(0, grumpTotal - grumpGone);

const bubbleEl = document.getElementById('bubble') as HTMLElement;
let bubbleTimer = 0;
/** A little speech bubble over its head. */
function say(b: Block, text: string) {
  const p = v3(b.body);
  p.y += (b.mesh.userData.size as number[])[1] / 2 + 0.55;
  p.project(camera);
  const box = canvas.getBoundingClientRect();
  bubbleEl.style.left = `${box.left + THREE.MathUtils.clamp((p.x + 1) / 2, 0.18, 0.82) * box.width}px`;
  bubbleEl.style.top = `${box.top + THREE.MathUtils.clamp((1 - p.y) / 2, 0.16, 0.8) * box.height}px`;
  bubbleEl.textContent = text;
  bubbleEl.classList.remove('hidden');
  bubbleEl.style.animation = 'none';
  void bubbleEl.offsetWidth;
  bubbleEl.style.animation = '';
  clearTimeout(bubbleTimer);
  bubbleTimer = window.setTimeout(() => bubbleEl.classList.add('hidden'), 1300);
}

function grumpBox(b: Block, squash: number) {
  const [w, h, d] = b.mesh.userData.size as number[];
  const c = b.body.collider(0);
  c.setHalfExtents({ x: w / 2, y: (h * squash) / 2, z: d / 2 });
  c.setTranslationWrtParent({ x: 0, y: (-h * (1 - squash)) / 2, z: 0 });
}

function startHop(b: Block, to: Spot, mode: 'hop' | 'flee' = 'hop', from?: Spot) {
  const g = b.grump!;
  if (g.mode === 'duck') grumpBox(b, 1);
  const h = (b.mesh.userData.size as number[])[1];
  const p = b.body.translation();
  g.mode = mode;
  g.t = 0;
  g.from.set(from?.x ?? p.x, from?.y ?? p.y, from?.z ?? p.z);
  g.to.set(to.x, to.y + h / 2 + 0.005, to.z);
  const span = g.from.distanceTo(g.to);
  g.dur = mode === 'flee' ? 1.9 : 0.5 + span * 0.08;
  g.arc = Math.max(0.9, Math.abs(g.to.y - g.from.y) * 0.5 + 0.6);
  b.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
  b.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
  b.body.setTranslation({ x: g.from.x, y: g.from.y, z: g.from.z }, true);
  b.body.collider(0).setCollisionGroups(HOP_GROUPS);
  sfx.hop();
}

function endHop(b: Block) {
  const g = b.grump!;
  g.mode = 'idle';
  g.next = 2 + Math.random() * 3;
  b.body.setTranslation({ x: g.to.x, y: g.to.y, z: g.to.z }, true);
  b.body.collider(0).setCollisionGroups(BLOCK_GROUPS);
  if (g.boss) {
    addShake(0.12);
    return;
  }
  b.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  b.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  b.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
}

/** Snatches a loose present and runs for it. Bonk it on the way out to save the present. */
function steal(b: Block) {
  const p = b.body.translation();
  const up = blocks.filter((o) => !o.dead && !o.grump);
  const loose = up.filter((c) => {
    if (c.kind !== 'crate' || !standing(c) || bridgeLoads.has(c)) return false;
    const q = c.body.translation();
    return !blocks.some((o) => {
      if (o === c || o.dead) return false;
      const r = o.body.translation();
      const [w, , d] = o.mesh.userData.size as number[];
      return r.y > q.y + 0.2 && Math.abs(r.x - q.x) < w / 2 + 0.5 && Math.abs(r.z - q.z) < d / 2 + 0.5;
    });
  });
  if (!loose.length) return false;
  const near = loose.reduce((a, c) => (v3(c.body).distanceTo(p as THREE.Vector3) < v3(a.body).distanceTo(p as THREE.Vector3) ? c : a));
  const at = v3(near.body);
  near.dead = true;
  for (const [h, x] of blockByCollider) if (x === near) blockByCollider.delete(h);
  world.removeRigidBody(near.body);
  disposeMesh(near.mesh);
  burst(at, '#ffd23f', 12, 4, 0.12);
  giveLoot(b.mesh);
  grumpStole = true;
  const side = p.x < 0 ? -1 : 1;
  startHop(b, { x: p.x + side * 6.5, y: p.y - 3, z: p.z + 0.8 }, 'flee');
  b.grump!.arc = 2.2;
  say(b, 'MINE NOW!');
  sfx.giggle();
  return true;
}

/** Off it goes, still in the running: it'll be back out in a moment. */
function slipAway(b: Block) {
  b.dead = true;
  for (const [h, x] of blockByCollider) if (x === b) blockByCollider.delete(h);
  world.removeRigidBody(b.body);
  disposeMesh(b.mesh);
  grumpQueue++;
  grumpWait = 1.5;
}

function hitBoss(b: Block, hurt: number) {
  const g = b.grump!;
  if (b.dead || g.hurt > 0.35) return;
  g.hits -= hurt;
  g.hurt = 0.6;
  addShake(0.2);
  const at = v3(b.body);
  burst(at, '#ffd23f', 14, 6, 0.14);
  sfx.hit(3, 'grump');
  if (g.hits <= 0) {
    if (g.mode === 'duck') grumpBox(b, 1);
    removeBlock(b, 'poof');
    saveData.coins += BOSS.coins;
    callout('BOSS BONKED!', `+${BOSS.coins}`, at);
    updateHud();
    return;
  }
  say(b, pickOne(['OUCH!', 'HEY!', 'OOF!', 'MY CROWN!']));
  updateHud();
  if (g.mode === 'idle' || g.mode === 'taunt') bossHop(b);
}

/** Bounces to another spot along the ledges, or on the spot if there's nowhere to go. */
function bossHop(b: Block) {
  const p = b.body.translation();
  const spots: Spot[] = [];
  for (const t of grumpFront) {
    const room = Math.max(0, t.w / 2 - BOSS.w / 2);
    for (const k of [-1, -0.5, 0, 0.5, 1]) {
      const s = { x: t.x + room * k, y: t.y, z: ledgeZ(t) };
      const clash = blocks.some((o) => {
        if (o === b || o.dead) return false;
        const q = o.body.translation();
        return Math.abs(q.x - s.x) < 1.25 && Math.abs(q.z - s.z) < 0.95 && q.y < s.y + BOSS.h + 0.5;
      });
      if (!clash && Math.abs(s.x - p.x) > 0.5) spots.push(s);
    }
  }
  startHop(b, spots.length ? pickOne(spots) : { x: p.x, y: p.y - BOSS.h / 2 - 0.005, z: p.z });
}

function updateGrumpkins(dt: number) {
  if (!grumpTotal) return;
  const busy = phase === 'playing' && winTimer < 0 && grumpsLively;
  // More come hopping out from behind the rock.
  if (busy && grumpQueue > 0 && grumpsUp().length < 5) {
    grumpWait -= dt;
    // Early on they come one at a time, as others get bonked; an empty stage always gets another.
    if (grumpWait <= 0 && (grumpGone > 0 || grumpsUp().length < 2)) {
      const { ups, ledge } = grumpSpots(0.05);
      const s = ups.length && Math.random() < 0.75 ? pickOne(ups) : pickOne(ledge.length ? ledge : ups);
      if (s) {
        const side = s.x < 0 ? -1 : 1;
        const b = addGrump(s);
        startHop(b, s, 'hop', { x: s.x + side * 3.5, y: Math.max(1, fallY - 0.5), z: s.z });
        b.grump!.arc = 2.6;
        b.grump!.dur = 0.9;
        grumpQueue--;
        grumpWait = 1.2;
      } else {
        // Fallen blocks everywhere: come down on the ledge regardless and smash whatever's there.
        const t = pickOne(grumpFront);
        const at = { x: t.x + (Math.random() - 0.5) * Math.max(0, t.w - 1), y: t.y, z: ledgeZ(t) };
        for (const o of [...blocks]) {
          if (o.dead || o.grump) continue;
          const box = new THREE.Box3().setFromObject(o.mesh);
          if (box.max.y > at.y + 0.05 && box.min.x < at.x + 0.5 && box.max.x > at.x - 0.5 && box.min.z < at.z + 0.4 && box.max.z > at.z - 0.4) removeBlock(o, 'poof');
        }
        grumpWait = 0.3;
      }
    }
  }
  // A miss gets you teased.
  if (busy && shot && shot !== teasedShot && time - shot.t > 1 && time - shot.t < 3) {
    teasedShot = shot;
    if (!shot.count && time - teased > 4) {
      const b = pickOne(grumpsUp().filter((q) => q.grump!.mode === 'idle' && standing(q)));
      if (b) {
        teased = time;
        b.grump!.mode = 'taunt';
        b.grump!.t = 0;
        b.grump!.dur = 1;
        say(b, pickOne(['NYAH NYAH!', 'MISSED ME!', 'TOO SLOW!', 'HEE HEE!', 'NOPE!']));
        sfx.giggle(b.grump!.boss);
      }
    }
  }
  const hopping = grumpsUp().some((b) => b.grump!.mode === 'hop' || b.grump!.mode === 'flee');
  let moved = hopping;
  for (const b of [...blocks]) {
    const g = b.grump;
    if (!g || b.dead) continue;
    g.t += dt;
    g.hurt = Math.max(0, g.hurt - dt);
    const puff = 1 + Math.sin(Math.min(1, g.hurt / 0.6) * Math.PI) * 0.16;
    const k = g.dur ? Math.min(1, g.t / g.dur) : 1;
    if (g.mode === 'hop' || g.mode === 'flee') {
      b.body.setTranslation(
        { x: g.from.x + (g.to.x - g.from.x) * k, y: g.from.y + (g.to.y - g.from.y) * k + g.arc * 4 * k * (1 - k), z: g.from.z + (g.to.z - g.from.z) * k },
        true,
      );
      poseGrump(b.mesh, 1 + Math.sin(k * Math.PI) * 0.12, 0, puff);
      if (k >= 1) {
        if (g.mode === 'flee') slipAway(b);
        else endHop(b);
      }
      continue;
    }
    if (g.mode === 'duck') {
      const down = Math.min(1, g.t / 0.12, Math.max(0, (g.dur - g.t) / 0.12));
      poseGrump(b.mesh, 1 - (1 - DUCK) * down, 0, puff);
      if (k >= 1) {
        grumpBox(b, 1);
        g.mode = 'idle';
        g.next = 1.5 + Math.random() * 3;
      }
      continue;
    }
    if (g.mode === 'taunt') {
      poseGrump(b.mesh, 1 + Math.sin(k * Math.PI * 6) * 0.12, Math.sin(k * Math.PI * 4) * 0.5, puff);
      if (k >= 1) g.mode = 'idle';
      continue;
    }
    poseGrump(b.mesh, 1, 0, puff);
    if (!busy) continue;
    g.next -= dt;
    if (g.next > 0) continue;
    g.next = 2.5 + Math.random() * 3.5;
    if (!g.boss && vlen(b.body.linvel()) > 0.4) continue;
    if (g.boss) {
      if (!moved) bossHop(b);
      moved = true;
      continue;
    }
    const roll = Math.random();
    // Knocked flat but not off: it picks itself up and finds somewhere better.
    const flat = !standing(b);
    if (!flat && roll < 0.3) {
      g.mode = 'duck';
      g.t = 0;
      g.dur = 1;
      grumpBox(b, DUCK);
    } else if (!flat && roll < 0.42 && levelIndex >= 2 && !grumpStole && !moved) {
      moved = steal(b) || moved;
    } else if ((flat || roll < 0.85) && !moved) {
      const p = v3(b.body);
      const { ups, ledge } = grumpSpots(0.05);
      const near = [...ups, ...ledge].filter((s) => Math.hypot(s.x - p.x, s.z - p.z) > 0.6 && Math.hypot(s.x - p.x, s.z - p.z) < 4.5);
      if (near.length) {
        startHop(b, pickOne(near));
        moved = true;
      }
    }
  }
}

function buildLevel(index: number) {
  clearWorld();
  const def = getLevel(index);
  const given: Platform[] = def.platforms ?? [
    {
      x: 0,
      w: (def.width ?? (def.rows.length ? Math.max(...def.rows.map((r) => r.length)) : 5)) + 0.3,
      depth: def.depth,
      rows: def.rows,
      structures: def.structures,
    },
  ];
  const { plats, bridges } = arrange(given, def.bridges ?? []);
  const tops = plats.map(platformTop);
  // Kid mode: the front rocks get a ledge out front where Grumpkins can stand.
  const frontZ = Math.max(...tops.filter((t) => !t.yards).map((t) => t.z), -Infinity);
  const rockTops = saveData.kidMode
    ? tops.map((t) => (!t.yards && t.z > frontZ - 0.1 ? { ...t, z: t.z + GRUMP_LEDGE / 2, d: t.d + GRUMP_LEDGE } : t))
    : tops;
  setRock(rockTops);
  for (const t of rockTops) {
    const rb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(t.x, t.y - 0.3, t.z));
    world.createCollider(RAPIER.ColliderDesc.cuboid(t.w / 2, 0.3, t.d / 2).setFriction(0.9), rb);
    rockBodies.push(rb);
  }
  const nearTops = rockTops.filter((t) => !t.yards);
  // Anything this far under the lowest rock top is off it, even if it's wedged against the
  // rock's side where no shot can reach it.
  fallY = nearTops.length ? Math.min(...nearTops.map((t) => t.y)) - 0.5 : -1;
  rubbleTops = nearTops;
  plats.forEach((p, i) => {
    buildRows(tops[i], p.rows ?? [], p.depth ?? 2);
    for (const st of p.structures ?? []) buildStructure(tops[i], st);
    for (const sd of p.steel ?? []) buildSteel(tops[i], sd, !!(p.far || p.yards));
  });
  for (const br of bridges) buildBridge(tops[br.a], tops[br.b], br, rockBodies[br.a], rockBodies[br.b]);
  if (saveData.kidMode) addGrumps(index, tops.filter((t) => !t.yards && t.z > frontZ - 0.1));

  if (def.star) buildSpinner(def.star === true ? 'texas' : def.star);
  settleQuietly(nearTops.length ? Math.min(...nearTops.map((t) => t.y)) : -1);

  // Any that didn't survive the settling don't count.
  grumpTotal = grumpsUp().length ? grumpsUp().length + grumpQueue : 0;
  pickWind(index, tops.some((t) => t.yards));
  totalBlocks = blocks.filter(isTarget).length + plates.length + steels.length;
  // Frame the camera on everything in the level, except the long-range rocks way downrange.
  const frame = new THREE.Box3();
  tops.forEach((t, i) => {
    if (plats[i].far || plats[i].yards) return;
    frame.expandByPoint(new THREE.Vector3(t.x - t.w / 2, t.y - 0.6, t.z + t.d / 2)).expandByPoint(new THREE.Vector3(t.x + t.w / 2, t.y, t.z - t.d / 2));
  });
  for (const rig of starRigs) frame.expandByPoint(new THREE.Vector3(rig.axle.x, rig.top, rig.axle.z));
  for (const b of blocks) frame.union(new THREE.Box3().setFromObject(b.mesh));
  for (const st of steels) if (!st.far) frame.union(new THREE.Box3().setFromObject(st.mesh));
  if (frame.isEmpty()) frame.set(new THREE.Vector3(-2.5, ROCK_TOP, ROCK_Z - 1), new THREE.Vector3(2.5, ROCK_TOP + 3, ROCK_Z + 1));
  // With several rocks, look down on them a little from higher up.
  // The rifle stands above every rock top, so no shot at a rock has to climb.
  const eyeY = (nearTops.length ? Math.max(...nearTops.map((t) => t.y)) : ROCK_TOP) + EYE_OVER;
  setFraming(frame, plats.filter((p) => !p.yards && !p.far).length > 1, plats.some((p) => p.yards || p.far), eyeY);
  // Trees and mesas in front of far steel step aside for the level.
  const farSpots = steels.filter((st) => st.far).map((st) => steelAimPoint(st).clone());
  tops.forEach((t, i) => {
    if (plats[i].far || plats[i].yards) farSpots.push(new THREE.Vector3(t.x, t.y + 0.5, t.z));
  });
  clearSightLines(new THREE.Vector3(0, eyeY, CAM_POS.z), farSpots);
  // Bigger towers need more shots: at least one per ~2.6 blocks, plus a cushion,
  // plus extra for heavy adobe.
  const adobe = blocks.filter((b) => b.kind === 'stone').length;
  // Each extra rock is more aiming, so a couple more shots for each. The first ten
  // levels are generous while you learn. Building floors topple without leaving the
  // rock, so they cost a little more each.
  const perBlock = (tops.length > 1 ? 0.4 : 0.33) + Math.max(0, 10 - index) * 0.025;
  const floorsOf = blocks.filter((b) => b.kind === 'tower' || b.kind === 'office' || b.kind === 'house' || b.kind === 'shingle').length;
  ammo = Math.max(def.ammo, Math.ceil(totalBlocks * perBlock + adobe * 0.3 + floorsOf * 0.2 + 3)) + (tops.length - 1) * 2;
  // The deeper you get, the less slack: from level 7 a little less ammo each level,
  // down to three quarters. Puzzles, steel and spinners set their own.
  if (!steels.length && !def.star) ammo = Math.ceil(ammo * (1 - THREE.MathUtils.clamp((index - 6) * 0.01, 0, 0.25)));
  // Puzzles: the ammo is the puzzle. No cushion.
  if (def.par !== undefined) ammo = def.ammo;
  // Steel stages: every hit it takes (three fast ones for a spinner), a few spare, plus
  // a little for any blocks on the stage.
  if (steels.length) {
    const steelHits = steels.reduce((n, st) => n + (st.spin ? 3 : st.need), 0) + plates.length;
    ammo = Math.ceil(steelHits * 1.2) + 2 + Math.ceil(blocks.filter(isTarget).length * 0.35);
  }
  // Par: every hit the steel takes (three fast ones for a spinner) and every star plate,
  // plus a smart player's count for the blocks. A puzzle's par is its ammo.
  const blockPar = Math.ceil((blocks.filter(isTarget).length * perBlock + adobe * 0.3 + floorsOf * 0.2) * 0.7);
  const steelPar = steels.reduce((n, st) => n + (st.spin ? 3 : st.need), 0) + plates.length;
  par = def.par ?? Math.max(1, steelPar + (steels.length || plates.length ? Math.ceil(blocks.filter(isTarget).length * 0.25) : blockPar));
  // Leave some spare past par on anything that isn't a puzzle.
  if (def.par === undefined && !steels.length) par = Math.min(par, Math.max(1, Math.floor(ammo * 0.8)));
  // The hand-made levels have been measured, which beats guessing from the block count.
  const budget = def.par === undefined && !steels.length && !def.star && !testLevel ? shotBudget(index) : null;
  if (budget) {
    ammo = Math.min(ammo + 2, budget.ammo);
    par = Math.min(budget.par, ammo - 1);
  }
  shotsFired = 0;
  cleared = 0;
  pendingBooster = null;
  rapidUntil = 0;
  cooldown = 0;
  loseWait = 0;
  loseSettled = 0;
  winTimer = -1;
  gun.tint = null;
  updateHud();
}

// ---------------------------------------------------------------- practical-shooting steel

const STEEL_GROUP_EVENTS = RAPIER.ActiveEvents.COLLISION_EVENTS;

function addSteel(
  mesh: THREE.Mesh,
  pos: THREE.Vector3,
  collider: RAPIER.ColliderDesc,
  opts: { size: Steel['size']; need: number; far: boolean; faceZ: number; push: THREE.Vector3; arrowY?: number; scale?: number },
  kinematic = false,
) {
  const desc = kinematic ? RAPIER.RigidBodyDesc.kinematicPositionBased() : RAPIER.RigidBodyDesc.fixed();
  const body = world.createRigidBody(desc.setTranslation(pos.x, pos.y, pos.z));
  const c = world.createCollider(collider.setDensity(5).setFriction(0.6).setRestitution(0.1).setActiveEvents(STEEL_GROUP_EVENTS), body);
  mesh.position.copy(pos);
  const st: Steel = {
    body,
    mesh,
    size: opts.size,
    need: opts.need,
    hits: 0,
    down: false,
    far: opts.far,
    faceZ: opts.faceZ,
    wobble: 0,
    push: opts.push,
    arrow: null,
    arrowY: 0,
    scale: opts.scale ?? 1,
  };
  steels.push(st);
  steelByCollider.set(c.handle, st);
  return st;
}

/** The IPSC body below the head, shoulders clipped, matching the painted steel. */
function ipscTorso(sc: number) {
  const e = 0.015;
  const hw = IPSC.w / 2 + e;
  const body = IPSC.h * 0.74;
  const outline = [[-hw, -e], [hw, -e], [hw, body * 0.78], [(IPSC.w / 2) * 0.62 + e, body + e], [-(IPSC.w / 2) * 0.62 - e, body + e], [-hw, body * 0.78]];
  const zt = IPSC.t / 2 + e;
  const pts: number[] = [];
  for (const z of [-zt, zt]) for (const [x, y] of outline) pts.push(x * sc, y * sc, z * sc);
  return new Float32Array(pts);
}

function buildSteel(o: Top, sd: SteelDef, far: boolean) {
  const x = o.x + sd.x;
  const z = o.z + (sd.z ?? 0);
  const sc = o.yards ? rangeScale(o.yards) : 1;
  if (sd.type === 'star') {
    buildSpinner(sd.kind ?? 'texas', new THREE.Vector3(x, o.y, z));
    return;
  }
  if (sd.type === 'ipsc') {
    addIpscStand(x, o.y, z, sc);
    // The body's origin is the hinge at the top of the stand, so it tips over backward from there.
    const pos = new THREE.Vector3(x, o.y + IPSC.stand * sc, z);
    const mesh = makeIpscMesh(steels.length);
    mesh.scale.setScalar(sc);
    const steel = addSteel(
      mesh,
      pos,
      RAPIER.ColliderDesc.convexHull(ipscTorso(sc))!,
      { size: 'big', need: sd.hits ?? 2, far, faceZ: IPSC.t / 2 + 0.016, push: new THREE.Vector3(0, 0, -1), arrowY: (IPSC.h + 1.2) * sc, scale: sc },
    );
    // The head is its own box, so the empty corners beside it don't count.
    const hb = IPSC.h * 0.74;
    const head = world.createCollider(
      RAPIER.ColliderDesc.cuboid((0.21 + 0.015) * sc, ((IPSC.h - hb) / 2 + 0.015) * sc, (IPSC.t / 2 + 0.015) * sc)
        .setTranslation(0, ((IPSC.h + hb) / 2) * sc, 0)
        .setDensity(5)
        .setActiveEvents(STEEL_GROUP_EVENTS),
      steel.body,
    );
    steelByCollider.set(head.handle, steel);
    return steel;
  }
  if (sd.type === 'spinner') {
    addSpinnerFrame(x, o.y, z, sc);
    const S = SPINNER;
    const pos = new THREE.Vector3(x, o.y + S.axle * sc, z);
    const mesh = makeSpinnerMesh(steels.length);
    mesh.scale.setScalar(sc);
    const st = addSteel(
      mesh,
      pos,
      RAPIER.ColliderDesc.cuboid((S.bigW / 2) * sc, (S.bigH / 2) * sc, (S.t / 2 + 0.02) * sc).setTranslation(0, S.bigY * sc, 0),
      { size: 'big', need: 1, far, faceZ: S.t / 2, push: new THREE.Vector3(0, 0, -1), arrowY: 1.1 * sc, scale: sc },
      true,
    );
    const c2 = world.createCollider(
      RAPIER.ColliderDesc.cuboid((S.smallW / 2) * sc, (S.smallH / 2) * sc, (S.t / 2 + 0.02) * sc)
        .setTranslation(0, S.smallY * sc, 0)
        .setActiveEvents(STEEL_GROUP_EVENTS),
      st.body,
    );
    steelByCollider.set(c2.handle, st);
    st.spin = { theta: 0, omega: 0, done: false };
    return st;
  }
  if (sd.type === 'rack') {
    const gap = 0.56;
    const plateY = o.y + 1.05;
    addRackFrame(x, o.y, z, gap * 5 + RACK_R * 2, plateY - o.y);
    for (let i = 0; i < 6; i++) {
      const px = x + (i - 2.5) * gap;
      addSteel(makeRackPlate(i), new THREE.Vector3(px, plateY, z), RAPIER.ColliderDesc.cylinder(0.03, RACK_R).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }), {
        size: 'plate',
        need: 1,
        far,
        faceZ: 0.026,
        push: new THREE.Vector3(0, 0.2, -1),
        arrowY: 0.9,
      });
    }
    return;
  }
  // Dueling tree: six round paddles on arms out to alternate sides, low to high.
  // Hit one and it swings back on the post, edge-on behind it.
  const reach = 0.68 + PADDLE.r;
  const postZ = z - 0.12;
  addTreeFrame(x, o.y, postZ, 0.8 + 5 * 0.5 + 0.3);
  for (let i = 0; i < 6; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const pos = new THREE.Vector3(x + side * reach, o.y + 0.8 + i * 0.5, postZ);
    const st = addSteel(makePaddle(i, side, reach), pos, RAPIER.ColliderDesc.cylinder(PADDLE.t / 2 + 0.01, PADDLE.r).setRotation(faceCamera), {
      size: 'paddle',
      need: 1,
      far,
      faceZ: PADDLE.t / 2,
      push: new THREE.Vector3(0, 0, -1),
      arrowY: 0.9,
    });
    st.side = side;
  }
}

const steelInv = new THREE.Quaternion();
/** A ball rang the steel: gong, a chip of paint knocked off, and down it goes once it's had enough. */
function hitSteel(st: Steel, ball: Ball | null) {
  if (st.down && !st.spin) return;
  if (ball) {
    if (ball.battered.has(st)) return;
    ball.battered.add(st);
  }
  st.hits += ball && ball.r > BALL_R ? 2 : 1;
  const p = v3(st.body);
  if (st.spin && ball) {
    // Hit below the axle and the big paddle swings back and up; hit the little top paddle and it goes the other way.
    const lever = (p.y - ball.body.translation().y) / st.scale;
    const punch = Math.min(1.3, Math.max(0.5, ball.prevSpeed / FEEL_SPEED)) * (ball.r > BALL_R ? 2 : 1);
    st.spin.omega += SPIN_KICK * lever * punch;
  }
  const dist = p.distanceTo(GUN_PIVOT);
  sfx.gong(st.spin ? 'spinner' : st.size, THREE.MathUtils.clamp((dist - 15) / 30, 0, 1), soundDelay(dist));
  if (ball) {
    // Chip the paint where the ball struck.
    const bp = v3(ball.body);
    const r = st.body.rotation();
    steelInv.set(r.x, r.y, r.z, r.w).invert();
    const local = bp.clone().sub(p).applyQuaternion(steelInv).divideScalar(st.scale);
    chipPaint(st.mesh, local, st.size === 'big' ? 0.09 : 0.06, st.faceZ);
    burst(bp, '#fff4c2', 8, 6, 0.08, 10);
    // Steel stops the ball dead and drops it.
    const v = ball.body.linvel();
    ball.body.setLinvel({ x: v.x * 0.15, y: Math.min(v.y, 0) * 0.2, z: Math.abs(v.z) * 0.12 }, true);
  }
  if (st.spin) return;
  if (st.hits >= st.need) knockDown(st);
  else st.wobble = 1;
}

/** How hard a ball shoves a spinner per unit of lever below the axle. */
const SPIN_KICK = 4.0;
const SPIN_G = 12; // g over the paddle's effective length
const SPIN_DRAG = 0.55;

/** Swing every spinner on its axle. Over the top once and it counts. */
function stepSpinners(dt: number) {
  for (const st of steels) {
    const sp = st.spin;
    if (!sp) continue;
    if (Math.abs(sp.omega) < 1e-3 && Math.abs(sp.theta) < 1e-3) continue;
    sp.omega += (-SPIN_G * Math.sin(sp.theta) - (sp.done ? 0.25 : SPIN_DRAG) * sp.omega) * dt;
    sp.theta += sp.omega * dt;
    if (!sp.done && Math.abs(sp.theta) > Math.PI) spunOver(st);
    // Keep the angle near zero so it settles back cleanly after a few loops
    if (sp.theta > Math.PI) sp.theta -= Math.PI * 2;
    else if (sp.theta < -Math.PI) sp.theta += Math.PI * 2;
    st.body.setNextKinematicRotation({ x: Math.sin(sp.theta / 2), y: 0, z: 0, w: Math.cos(sp.theta / 2) });
  }
}

/** Swing knocked plates and paddles back on their hinges, with a little bounce off the stop. */
function stepFalls(dt: number) {
  for (const st of steels) {
    const f = st.fall;
    if (!f || f.done) continue;
    const sgn = Math.sign(f.target);
    f.omega += sgn * 34 * dt;
    f.theta += f.omega * dt;
    if (f.theta * sgn >= f.target * sgn) {
      f.theta = f.target;
      if (Math.abs(f.omega) > 2.5 && f.rests < 3) {
        const d = v3(st.body).distanceTo(GUN_PIVOT);
        sfx.steelFall(st.size, soundDelay(d), f.rests === 0 ? 1 : 0.35);
        f.omega = -f.omega * 0.28;
        f.rests++;
      } else {
        f.omega = 0;
        f.done = true;
      }
    }
    const q = new THREE.Quaternion().setFromAxisAngle(f.axis, f.theta);
    const pos = f.off.clone().applyQuaternion(q).add(f.pivot);
    st.body.setNextKinematicTranslation({ x: pos.x, y: pos.y, z: pos.z });
    st.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
  }
}
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** How long the ring takes to get back to you at the speed of sound. */
function soundDelay(dist: number) {
  return dist / 343;
}

function spunOver(st: Steel) {
  st.spin!.done = true;
  st.down = true;
  if (st.arrow) {
    disposeMesh(st.arrow);
    st.arrow = null;
  }
  cleared++;
  saveData.coins += st.far ? 4 : 2;
  toast(st.far ? 'LONG SPIN!' : 'SPUN!');
  burst(v3(st.body), '#ffe14d', 14, 7, 0.1, 12);
  updateHud();
}

function knockDown(st: Steel) {
  if (st.down) return;
  st.down = true;
  const dist = v3(st.body).distanceTo(GUN_PIVOT);
  if (st.size !== 'big') {
    // Plates and paddles hinge back and lie there, still on the rack or tree.
    const c = v3(st.body);
    const plate = st.size === 'plate';
    if (plate) {
      const off = new THREE.Vector3(0, RACK_R, 0);
      st.fall = { theta: 0, omega: 0, target: -1.32, axis: X_AXIS, pivot: c.clone().sub(off), off, rests: 0, done: false };
    } else {
      // A paddle swings in toward the post and around behind it, ending edge-on.
      const side = st.side ?? 1;
      const off = new THREE.Vector3(side * (0.68 + PADDLE.r), 0, 0);
      st.fall = { theta: 0, omega: 0, target: side * (Math.PI / 2), axis: Y_AXIS, pivot: c.clone().sub(off), off, rests: 0, done: false };
    }
    st.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
  } else {
    st.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    // The silhouette slaps down onto the rock a moment later.
    sfx.steelFall('big', soundDelay(dist) + 0.5);
  }
  if (st.fall) {
    finishKnockDown(st);
    return;
  }
  const m = st.body.mass();
  const top = v3(st.body).add(new THREE.Vector3(0, st.size === 'big' ? IPSC.h * 0.8 * st.scale : 0, 0));
  const k = st.size === 'big' ? 2.2 : 3.2;
  st.body.applyImpulseAtPoint({ x: st.push.x * k * m, y: st.push.y * k * m, z: st.push.z * k * m }, { x: top.x, y: top.y, z: top.z }, true);
  finishKnockDown(st);
}

function finishKnockDown(st: Steel) {
  if (st.arrow) {
    disposeMesh(st.arrow);
    st.arrow = null;
  }
  cleared++;
  saveData.coins += st.far ? 3 : 1;
  if (st.far) toast('LONG SHOT!');
  updateHud();
}

function steelLeft() {
  return steels.filter((st) => !st.down).length;
}

function zQuat(angle: number) {
  return { x: 0, y: 0, z: Math.sin(angle / 2), w: Math.cos(angle / 2) };
}

const faceCamera = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }; // cylinder axis y -> z
const ID_Q = { x: 0, y: 0, z: 0, w: 1 };

/** A turning part on a revolute joint about z. */
function spinPart(pos: THREE.Vector3, parent: RAPIER.RigidBody, parentLocal: { x: number; y: number; z?: number }) {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setAngularDamping(0.2).setCanSleep(false),
  );
  world.createImpulseJoint(
    RAPIER.JointData.revolute({ x: parentLocal.x, y: parentLocal.y, z: parentLocal.z ?? 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }),
    parent,
    body,
    true,
  );
  const mesh = spinnerGroup();
  starRig!.parts.push({ body, mesh });
  return { body, mesh, pos };
}

/** An arm from (ox, oy) on a part, at angle a, with a plate clamped at `reach`. */
function armWithPlate(part: { body: RAPIER.RigidBody; mesh: THREE.Object3D; pos: THREE.Vector3 }, ox: number, oy: number, a: number, reach: number) {
  const { c0, c1 } = clampSpan(reach);
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  // You can hit the arm and its clamp; they end where the plate begins.
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(c0 / 2, 0.11, 0.08)
      .setTranslation(ox + (dx * c0) / 2, oy + (dy * c0) / 2, 0)
      .setRotation(zQuat(a))
      .setDensity(4)
      .setCollisionGroups(STAR_GROUP),
    part.body,
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid((c1 - c0) / 2, 0.21, 0.12)
      .setTranslation(ox + (dx * (c0 + c1)) / 2, oy + (dy * (c0 + c1)) / 2, 0)
      .setRotation(zQuat(a))
      .setDensity(4)
      .setCollisionGroups(STAR_GROUP),
    part.body,
  );
  addArm(part.mesh, ox, oy, a, reach);

  // The plate: a steel disc whose tab sits in the clamp, held by the spring pin.
  const local = { x: ox + dx * reach, y: oy + dy * reach, z: 0 };
  const pb = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(part.pos.x + local.x, part.pos.y + local.y, part.pos.z)
      .setRotation(zQuat(a))
      .setCanSleep(false),
  );
  world.createCollider(
    RAPIER.ColliderDesc.cylinder(PLATE_T / 2, PLATE_R).setRotation(faceCamera).setDensity(4).setFriction(0.5).setCollisionGroups(PLATE_GROUP),
    pb,
  );
  const joint = world.createImpulseJoint(RAPIER.JointData.fixed(local, zQuat(a), { x: 0, y: 0, z: 0 }, ID_Q), part.body, pb, true);
  plates.push({ body: pb, mesh: makePlateMesh(plates.length), joint, attached: true, age: 0 });
}

/** Texas star, Polish star or propeller: steel plates clamped to arms that turn on an axle. */
function buildSpinner(kind: 'texas' | 'polish' | 'propeller', base = new THREE.Vector3(0, ROCK_TOP, ROCK_Z)) {
  const axleY = base.y + (kind === 'propeller' ? 3.95 : 3.6);
  const axle = new THREE.Vector3(base.x, axleY, base.z);
  const anchor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(axle.x, axle.y, axle.z));
  starRig = { anchor, parts: [], post: makeStarPost(axle, base.y), top: axleY, axle };
  starRigs.push(starRig);
  const main = spinPart(axle, anchor, { x: 0, y: 0 });

  if (kind === 'texas') {
    const R = 2.7;
    world.createCollider(RAPIER.ColliderDesc.ball(0.35).setDensity(4).setCollisionGroups(STAR_GROUP), main.body);
    addHub(main.mesh);
    for (let i = 0; i < 5; i++) armWithPlate(main, 0, 0, Math.PI / 2 + (i / 5) * Math.PI * 2, R);
    starRig.top = axleY + R + PLATE_R;
  } else if (kind === 'polish') {
    // A long bar with plates clamped above and below it
    const half = 3.1;
    const R = 1.12;
    world.createCollider(RAPIER.ColliderDesc.cuboid(half, 0.16, 0.08).setDensity(4).setCollisionGroups(STAR_GROUP), main.body);
    addBar(main.mesh, half);
    addHub(main.mesh, 0.45);
    for (const x of [-2.7, -1.3, 1.3, 2.7]) armWithPlate(main, x, 0, Math.PI / 2, R);
    for (const x of [-2.0, -0.6, 0.6, 2.0]) armWithPlate(main, x, 0, -Math.PI / 2, R);
    starRig.top = axleY + R + PLATE_R;
  } else {
    // Propeller: a bar spinning on the post, with a little three-plate star turning on each end
    const half = 1.75;
    const R = 1.25;
    world.createCollider(RAPIER.ColliderDesc.cuboid(half, 0.16, 0.08).setDensity(4).setCollisionGroups(STAR_GROUP), main.body);
    addBar(main.mesh, half);
    addHub(main.mesh, 0.5);
    [-1, 1].forEach((side, k) => {
      const pos = new THREE.Vector3(axle.x + side * half, axle.y, axle.z + 0.3);
      // Sits just in front of the main bar so the two never overlap
      const sub = spinPart(pos, main.body, { x: side * half, y: 0, z: 0.3 });
      world.createCollider(RAPIER.ColliderDesc.ball(0.25).setDensity(4).setCollisionGroups(STAR_GROUP), sub.body);
      addHub(sub.mesh, 0.4);
      for (let i = 0; i < 3; i++) armWithPlate(sub, 0, 0, Math.PI / 2 + k * (Math.PI / 3) + (i / 3) * Math.PI * 2, R);
    });
    starRig.top = axleY + R + PLATE_R + 0.2;
  }
}

/** A hit plate unclips off the back of its arm like a magnet letting go. The star
 *  feels none of the hit; only the weight that's left decides how it spins. */
function dropPlate(p: Plate, push?: THREE.Vector3) {
  if (!p.attached) return;
  p.attached = false;
  if (p.joint) world.removeImpulseJoint(p.joint, true);
  p.joint = null;
  // Keep the star's motion, then slide straight back off the arm.
  const v = p.body.linvel();
  const kick = push ?? new THREE.Vector3(0, 0, -4);
  p.body.setLinvel({ x: v.x + kick.x, y: v.y + kick.y, z: v.z + kick.z }, true);
  p.body.setAngvel({ x: (Math.random() - 0.5) * 3, y: (Math.random() - 0.5) * 3, z: 0 }, true);
  cleared++;
  saveData.coins += 1;
  sfx.gong('plate', THREE.MathUtils.clamp((v3(p.body).distanceTo(GUN_PIVOT) - 15) / 30, 0, 1));
  burst(v3(p.body), '#ffd23f', 10, 5, 0.14);
  updateHud();
}

function platesLeft() {
  return plates.filter((p) => p.attached).length;
}

function wakeAll() {
  for (const b of blocks) if (!b.dead) b.body.wakeUp();
}

// ---------------------------------------------------------------- blocks + blasts

let lastPop = 0;
// ---- Shot callouts: WEAK POINT!, chains and the slow-mo kill cam.
/** What comes down this long after a shot still counts for it. */
const SHOT_WINDOW = 5;
const ONE_SHOT_BONUS = 10;
/** Real seconds of slow motion, and how slow. */
const KILL_CAM_TIME = 2.2;
const KILL_CAM_SPEED = 0.25;
let shot: Shot | null = null;
let killCam = 0;
let killCamAllowed = true; // tests that play many levels turn it off

function noteStruck(s: Shot, b: Block) {
  if (s.struck || !isTarget(b)) return;
  s.struck = b;
  const p = b.body.translation();
  // Resting on it: targets higher up and roughly over it (a lintel reaches across).
  s.above = blocks.filter((o) => {
    if (o === b || o.dead || !isTarget(o)) return false;
    const q = o.body.translation();
    return q.y > p.y + 0.3 && Math.abs(q.x - p.x) < 1.7;
  }).length;
}

function noteClear(s: Shot, pos: THREE.Vector3) {
  s.count++;
  s.at.lerp(pos, 1 / s.count);
  if (s.count < 3) return;
  // A chain pays a coin for each piece past the second, on top of the usual one.
  saveData.coins += 1;
  if (!s.weak && s.struck && s.above >= 2) {
    s.weak = true;
    sfx.coin();
  }
  callout(s.weak ? 'WEAK POINT!' : `x${s.count} CHAIN`, s.weak ? `x${s.count} CHAIN  +${s.count - 2}` : `+${s.count - 2}`, s.at);
  // Most of what was standing, in one go: slow it down and swing in to watch.
  if (!s.slowmo && !scopeMode && killCamAllowed && s.count >= Math.max(4, Math.ceil(s.standing * 0.5))) {
    s.slowmo = true;
    killCam = KILL_CAM_TIME;
  }
  if (killCam > 0 && s === shot) setKillCam(s.at);
}

function endKillCam() {
  killCam = 0;
  setKillCam(null);
}

const calloutEl = document.getElementById('callout') as HTMLElement;
const calloutMain = document.getElementById('callout-main') as HTMLElement;
const calloutSub = document.getElementById('callout-sub') as HTMLElement;
let calloutTimer = 0;
const calloutPos = new THREE.Vector3();
/** Big text over the action, right where it happened. */
function callout(main: string, sub: string, at: THREE.Vector3 | null) {
  const box = canvas.getBoundingClientRect();
  let x = 0.5;
  let y = 0.35;
  if (at) {
    calloutPos.copy(at).project(camera);
    x = THREE.MathUtils.clamp((calloutPos.x + 1) / 2, 0.22, 0.78);
    y = THREE.MathUtils.clamp((1 - calloutPos.y) / 2 - 0.12, 0.2, 0.6);
  }
  calloutEl.style.left = `${box.left + x * box.width}px`;
  calloutEl.style.top = `${box.top + y * box.height}px`;
  const fresh = calloutMain.textContent !== main || calloutEl.classList.contains('hidden');
  calloutMain.textContent = main;
  calloutSub.textContent = sub;
  srLive.textContent = `${main} ${sub}`.toLowerCase();
  calloutEl.classList.remove('hidden');
  if (fresh) {
    calloutEl.style.animation = 'none';
    void calloutEl.offsetWidth;
    calloutEl.style.animation = '';
  } else bump(calloutSub);
  clearTimeout(calloutTimer);
  calloutTimer = window.setTimeout(() => calloutEl.classList.add('hidden'), 1600);
}

/** Clear the big text away so it doesn't sit over a card. */
function hideCallouts() {
  calloutEl.classList.add('hidden');
  bubbleEl.classList.add('hidden');
}

function removeBlock(b: Block, how: 'fell' | 'shatter' | 'boom' | 'poof') {
  if (b.dead) return;
  b.dead = true;
  const pos = v3(b.body);
  for (const [h, x] of blockByCollider) if (x === b) blockByCollider.delete(h);
  if (how === 'fell') {
    // Off the rock: it's cleared, but it keeps tumbling down and lies in the desert.
    keepAsRubble(b.body, b.mesh);
  } else {
    breakIntoRubble(b, pos, how);
    world.removeRigidBody(b.body);
    disposeMesh(b.mesh);
  }
  if (!isTarget(b)) {
    // The weight just drops away: nothing to collect.
    wakeAll();
    return;
  }
  cleared++;
  if (b.grump) {
    grumpGone++;
    if (b.grump.mode === 'flee') {
      saveData.coins += 5;
      callout('PRESENT SAVED!', '+5', pos);
    }
  }
  const color = (b.mesh.userData.color as string | undefined) ?? BLOCK_COLORS[b.kind];
  const bits = how === 'shatter' || how === 'poof' ? 22 : 14;
  burst(pos, color, bits, how === 'shatter' ? 5 : 6);
  if (b.kind === 'crate' || b.kind === 'tall') burst(pos, '#ffd23f', 6, 5, 0.12);
  // A whole building can come down at once: don't stack fifty pops on top of each other.
  if (how === 'shatter') sfx.glass();
  else if (time - lastPop > 0.06) {
    sfx.pop();
    lastPop = time;
  }
  saveData.coins += 1;
  if (shot && time - shot.t < SHOT_WINDOW) noteClear(shot, pos);
  wakeAll();
  updateHud();
  if (b.kind === 'tnt' && how !== 'boom') queueBlast(pos, 0);
}

// ---------------------------------------------------------------- rubble

/** Everything knocked off or broken stays on the ground as rubble. It's scenery:
 *  it doesn't count, cannonballs pass through it, and the oldest goes once there's a lot. */
interface Rubble {
  body: RAPIER.RigidBody;
  mesh: THREE.Mesh;
  /** Counting up once it's landed on a rock: it shrinks away so it can't hide anything. */
  fade?: number;
}
/** The rock tops of the level being played (not the long-range ones). */
let rubbleTops: Top[] = [];
const RUBBLE_FADE = 0.35;
/** Rubble on the ground stays as scenery; rubble that comes to rest on a rock goes. */
function tidyRubble(dt: number) {
  rubble = rubble.filter((rb) => {
    if (rb.fade === undefined) {
      const p = rb.body.translation();
      const v = rb.body.linvel();
      const onRock = rubbleTops.some((t) => Math.abs(p.x - t.x) < t.w / 2 + 0.15 && Math.abs(p.z - t.z) < t.d / 2 + 0.15 && p.y > t.y - 0.2 && p.y < t.y + 0.8);
      if (onRock && (rb.body.isSleeping() || Math.hypot(v.x, v.y, v.z) < 2)) {
        rb.fade = 0;
        rb.mesh.userData.full = rb.mesh.scale.clone();
      }
      return true;
    }
    rb.fade += dt;
    const k = 1 - rb.fade / RUBBLE_FADE;
    if (k <= 0) {
      world.removeRigidBody(rb.body);
      disposeMesh(rb.mesh);
      return false;
    }
    rb.mesh.scale.copy(rb.mesh.userData.full as THREE.Vector3).multiplyScalar(k);
    return true;
  });
}
let rubble: Rubble[] = [];
const RUBBLE_MAX = 280;
// Rubble has a group of its own. It lands on rocks, the ground and other rubble, but
// cannonballs and live pieces go straight through it, so it never changes a shot.
const RUBBLE_GROUPS = (0x0010 << 16) | 0xfff5;

function keepAsRubble(body: RAPIER.RigidBody, mesh: THREE.Mesh) {
  for (let i = 0; i < body.numColliders(); i++) {
    const c = body.collider(i);
    c.setCollisionGroups(RUBBLE_GROUPS);
    c.setActiveEvents(RAPIER.ActiveEvents.NONE);
  }
  body.setAngularDamping(0.6);
  rubble.push({ body, mesh });
  while (rubble.length > RUBBLE_MAX) {
    const old = rubble.shift()!;
    world.removeRigidBody(old.body);
    disposeMesh(old.mesh);
  }
}

const RUBBLE_LOOK: Partial<Record<BlockKind, { colors?: string[]; rocky?: boolean; clear?: boolean; flat?: boolean }>> = {
  crate: { colors: ['#a8875f', '#7d6142'] },
  stone: { rocky: true },
  pillar: { colors: ['#8f6d47', '#6e5032'] },
  glass: { clear: true, flat: true },
  ice: { flat: true, colors: ['#aab3bb'] },
  snowball: { colors: ['#a8875a', '#7a5f3c'] },
  plank: { flat: true },
  roof: { colors: ['#a9b0b6', '#9b7b55'] },
  log: { colors: ['#8a5a2b', '#e8b878'] },
  tall: { rocky: true, colors: ['#a4472f', '#9a3f2a', '#b8ab98'] },
  grump: { rocky: true, colors: ['#1fd6c8', '#b8fff2', '#ff8a1f'] },
  beam: { rocky: true, colors: ['#b9b4ab', '#8f8a82'] },
  house: { colors: ['#f3e6cf', '#c1502e'] },
  office: { rocky: true, colors: ['#cfc8bb', '#7fc0ee'] },
  tower: { colors: ['#7fc0ee', '#6b7c8f'] },
  wallpanel: { colors: ['#efede6', '#d9a066'], flat: true },
  shingle: { colors: ['#c1502e'] },
};

/** A broken piece leaves chunks of itself that tumble down and stay. */
function breakIntoRubble(b: Block, pos: THREE.Vector3, how: 'shatter' | 'boom' | 'poof' | 'crack') {
  const [w, h, d] = (b.mesh.userData.size as number[]) ?? [BLOCK, BLOCK, BLOCK];
  const look = RUBBLE_LOOK[b.kind] ?? {};
  const own = (b.mesh.userData.color as string | undefined) ?? BLOCK_COLORS[b.kind];
  const colors = [own, ...(look.colors ?? [])];
  const vol = w * h * (b.kind === 'barrel' || b.kind === 'pillar' ? w : d);
  const n = THREE.MathUtils.clamp(Math.round(vol * 5), 3, 10);
  const size = Math.cbrt(vol / n) * 0.85;
  const v = b.body.linvel();
  const burnt = how === 'boom';
  for (let i = 0; i < n; i++) {
    const sx = size * (0.6 + Math.random() * 0.7);
    const sy = size * (look.flat ? 0.25 + Math.random() * 0.2 : 0.5 + Math.random() * 0.6);
    const sz = size * (0.6 + Math.random() * 0.7);
    const off = new THREE.Vector3((Math.random() - 0.5) * w * 0.6, (Math.random() - 0.5) * h * 0.6, (Math.random() - 0.5) * d * 0.6);
    const at = pos.clone().add(off);
    const spread = burnt ? 7 : how === 'shatter' ? 3 : 2;
    const out = off.clone().normalize().multiplyScalar(spread * (0.4 + Math.random() * 0.6));
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(at.x, at.y, at.z)
        .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 3, Math.random() * 3, Math.random() * 3)))
        .setLinvel(v.x + out.x, v.y + out.y + (burnt ? 3 : 1), v.z + out.z)
        .setAngvel({ x: (Math.random() - 0.5) * 8, y: (Math.random() - 0.5) * 8, z: (Math.random() - 0.5) * 8 }),
    );
    const shape = look.rocky ? RAPIER.ColliderDesc.ball(sx * 0.5) : RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2);
    world.createCollider(shape.setDensity(1.5).setFriction(0.8).setRestitution(0.1).setCollisionGroups(RUBBLE_GROUPS), body);
    const color = burnt ? (Math.random() < 0.6 ? '#3a2a2a' : colors[0]) : colors[i % colors.length];
    const mesh = makeChunkMesh(color, sx, look.rocky ? sx : sy, look.rocky ? sx : sz, { rocky: look.rocky, clear: look.clear });
    keepAsRubble(body, mesh);
  }
}

function queueBlast(pos: THREE.Vector3, delay: number, radius = 3.2, power = 9) {
  blasts.push({ pos, delay, radius, power });
}

function explode(bl: PendingBlast) {
  const { pos, radius, power } = bl;
  sfx.boom();
  addShake(0.5);
  fireball(pos, radius);
  for (const pl of plates) {
    if (pl.attached && v3(pl.body).distanceTo(pos) < radius) dropPlate(pl);
  }
  blastBridges(pos, radius, power);
  for (const rb of rubble) {
    const p = v3(rb.body);
    const d = p.distanceTo(pos);
    if (d > radius) continue;
    const dir = p.sub(pos).normalize();
    const k = (1 - d / radius) * rb.body.mass();
    rb.body.applyImpulse({ x: dir.x * power * k, y: (dir.y * power + 3) * k, z: dir.z * power * k }, true);
  }
  for (const st of steels) {
    if (st.down || v3(st.body).distanceTo(pos) >= radius) continue;
    if (st.spin) st.spin.omega += pos.z > st.body.translation().z ? 14 : -14;
    else knockDown(st);
  }
  for (const b of [...blocks]) {
    if (b.dead) continue;
    const p = v3(b.body);
    const dir = p.clone().sub(pos);
    const d = dir.length();
    if (d > radius + (b.grump?.boss ? 0.7 : 0)) continue;
    if (b.grump?.boss) {
      hitBoss(b, 3);
      continue;
    }
    if (b.kind === 'tnt' && d > 0.05) {
      removeBlock(b, 'boom');
      queueBlast(p, 0.12);
      continue;
    }
    const brk = BREAKS[b.kind];
    if (brk && d < radius * 0.6) {
      removeBlock(b, brk.how);
      continue;
    }
    const k = (1 - d / radius) * (b.kind === 'weight' ? 0.35 : 1);
    if (d < 0.01) dir.set(0, 1, 0);
    dir.normalize();
    const m = b.body.mass();
    b.body.applyImpulse({ x: dir.x * power * k * m, y: (dir.y * power + 3) * k * m, z: dir.z * power * k * m }, true);
    b.body.applyTorqueImpulse(
      { x: (Math.random() - 0.5) * k * m, y: (Math.random() - 0.5) * k * m, z: (Math.random() - 0.5) * k * m },
      true,
    );
  }
  wakeAll();
}

const qInv = new THREE.Quaternion();
/** A ball hit dents the block where it landed, scuffs it, and breaks it once it's taken enough. */
function batter(b: Block, ball: Ball, impact: number) {
  if (ball.battered.has(b)) return;
  ball.battered.add(b);
  if (TOUGHNESS[b.kind] === Infinity) {
    // Shots spark off steel and iron without a mark.
    if (impact > 8) burst(v3(ball.body), '#ffe7a0', 8, 5, 0.08);
    if (!shotproofTold) {
      shotproofTold = true;
      toast('TOO HEAVY! DROP IT');
    }
    return;
  }
  if (b.kind === 'ice') {
    // Ice doesn't chip: the shot just sends it skating.
    if (impact > 6) burst(v3(ball.body), '#e6f9ff', 6, 3, 0.08);
    return;
  }
  const dmg = THREE.MathUtils.clamp((impact - 6) / 14, 0, 3) * (ball.r > BALL_R ? 2 : 1);
  if (dmg <= 0.05) return;
  b.damage += dmg;
  if (b.damage >= TOUGHNESS[b.kind] && !BREAKS[b.kind] && b.kind !== 'tnt') {
    removeBlock(b, 'poof');
    return;
  }
  // Where the ball touched, in the block's own frame.
  const t = b.body.translation();
  const r = b.body.rotation();
  qInv.set(r.x, r.y, r.z, r.w).invert();
  const local = v3(ball.body).sub(new THREE.Vector3(t.x, t.y, t.z)).applyQuaternion(qInv);
  const [w, h, d] = b.mesh.userData.size as number[];
  if (b.kind === 'log') {
    bruiseBlock(b.mesh, 0.07 * dmg);
    return;
  }
  const round = b.kind === 'barrel' || b.kind === 'pillar';
  const half = new THREE.Vector3(w / 2, h / 2, round ? w / 2 : d / 2);
  const surf = local.clone().clamp(half.clone().negate(), half);
  const inward = surf.clone().sub(local);
  if (inward.lengthSq() < 1e-6) {
    // The ball sank in: push in along the face it's nearest.
    const ax = (['x', 'y', 'z'] as const).reduce((m, k) => (Math.abs(local[k]) / half[k] > Math.abs(local[m]) / half[m] ? k : m));
    inward.set(0, 0, 0)[ax] = -Math.sign(local[ax]) || -1;
    surf[ax] = Math.sign(local[ax]) * half[ax];
  }
  inward.normalize();
  dentBlock(b.mesh, b.kind, surf, inward, 0.06 + 0.07 * dmg, ball.r * (1 + 0.25 * dmg));
  bruiseBlock(b.mesh, 0.07 * dmg);
}

let shotproofTold = false;

// A fall from more than about a metre starts to do damage.
const LAND_SPEED = 6;
const LAND_DMG = 1.8;
function landHit(b: Block, dmg: number) {
  if (dmg <= 0 || b.dead || TOUGHNESS[b.kind] >= 99) return;
  b.damage += dmg;
  if (b.damage < TOUGHNESS[b.kind]) {
    bruiseBlock(b.mesh, 0.05 * dmg);
    return;
  }
  const brk = BREAKS[b.kind];
  if (b.kind === 'tnt') {
    const p = v3(b.body);
    removeBlock(b, 'boom');
    queueBlast(p, 0);
  } else removeBlock(b, brk ? brk.how : 'poof');
}

/** Steel and iron shrug off a cannonball: keep only a sliver of the shove (enough to
 *  slide on ice), and the ball bounces away instead of leaning on it. */
function shrugOff(b: Block, ball: Ball) {
  const pv = b.prevVel ?? new THREE.Vector3();
  const pa = b.prevAng ?? new THREE.Vector3();
  const v = b.body.linvel();
  const a = b.body.angvel();
  const k = 0.12;
  b.body.setLinvel({ x: pv.x + (v.x - pv.x) * k, y: pv.y + (v.y - pv.y) * k, z: pv.z + (v.z - pv.z) * k }, true);
  b.body.setAngvel({ x: pa.x + (a.x - pa.x) * k, y: pa.y + (a.y - pa.y) * k, z: pa.z + (a.z - pa.z) * k }, true);
  const bv = ball.body.linvel();
  ball.body.setLinvel({ x: bv.x * 0.3, y: bv.y * 0.3, z: bv.z * 0.3 }, true);
}

/** A falling weight lands on a piece and flattens it, then keeps going. */
function crush(b: Block, w: Block) {
  const v = w.body.linvel();
  const vy = w.prevVy;
  const at = v3(b.body);
  removeBlock(b, 'poof');
  // The shock of a ton landing cracks whatever stands right beside it, too.
  for (const n of blocks) {
    if (n.dead || !isTarget(n)) continue;
    const p = n.body.translation();
    if (Math.abs(p.y - at.y) < 0.5 && Math.hypot(p.x - at.x, p.z - at.z) < 1.2) {
      if (TOUGHNESS[n.kind] <= 5) removeBlock(n, 'poof');
    }
  }
  // Carry on down through the stack instead of stopping dead on the first piece.
  w.body.setLinvel({ x: v.x, y: Math.min(v.y, vy * 0.75), z: v.z }, true);
  addShake(0.2);
  sfx.hit(1, 'metal');
}

let impactsThisFrame = 0;
let impactFrame = -1;
function impactSound(b: Block, impact: number) {
  if (time - b.lastSound < 0.15) return;
  // Cap it so a whole tower coming down is a clatter, not a wall of noise.
  if (impactFrame !== frameNo) {
    impactFrame = frameNo;
    impactsThisFrame = 0;
  }
  if (impactsThisFrame >= 3) return;
  impactsThisFrame++;
  b.lastSound = time;
  sfx.hit((impact / 10) * 0.7, HIT_MAT[b.kind]);
}

function handleCollisions() {
  // Collect first: removing bodies inside Rapier's callback would corrupt its state.
  const started: [number, number][] = [];
  events.drainCollisionEvents((h1, h2, begin) => {
    if (begin) started.push([h1, h2]);
  });
  for (const [h1, h2] of started) {
    for (const [self, other] of [
      [h1, h2],
      [h2, h1],
    ]) {
      const ball = ballByCollider.get(self);
      const otherBall = ballByCollider.get(other);
      const plate = plateByCollider.get(self);
      if (plate && otherBall) dropPlate(plate);
      const steel = steelByCollider.get(self);
      if (steel && otherBall && !otherBall.dead && !otherBall.bomb) hitSteel(steel, otherBall);
      const block = blockByCollider.get(self);
      const otherBlock = blockByCollider.get(other);
      const impact = Math.max(
        ball?.prevSpeed ?? 0,
        block?.prevSpeed ?? 0,
        otherBall?.prevSpeed ?? 0,
        otherBlock?.prevSpeed ?? 0,
      );

      if (ball && !ball.dead) {
        if (ball.bomb) {
          ball.dead = true;
          queueBlast(v3(ball.body), 0, 3.6, 10);
        } else if (otherBlock?.grump?.boss && !otherBlock.dead) {
          if (!ball.battered.has(otherBlock)) {
            ball.battered.add(otherBlock);
            hitBoss(otherBlock, ball.r > BALL_R ? 2 : 1);
          }
        } else if (otherBlock && !otherBlock.dead) {
          noteStruck(ball.shot, otherBlock);
          if (TOUGHNESS[otherBlock.kind] === Infinity) shrugOff(otherBlock, ball);
          sfx.hit(impact / 10, HIT_MAT[otherBlock.kind]);
          batter(otherBlock, ball, impact);
          // Feel the hit: a small kick of the camera and chips of whatever it struck.
          if (impact > 12 && time - ball.lastKick > 0.12) {
            ball.lastKick = time;
            const k = Math.min(1, impact / 48);
            addShake((ball.r > BALL_R ? 0.22 : 0.1) * k);
            burst(v3(ball.body), trailChip(), 5, 5, 0.09);
            const chip = (otherBlock.mesh.userData.color as string | undefined) ?? BLOCK_COLORS[otherBlock.kind];
            burst(v3(ball.body), chip, Math.round(4 + 6 * k), 4 * k + 2, 0.12);
          }
        }
      }
      // Only a cannonball bothers the boss.
      if (block?.grump?.boss) continue;
      // A one-ton weight coming down flattens what it lands on.
      if (block && !block.dead && isTarget(block) && otherBlock && !otherBlock.dead && otherBlock.kind === 'weight' && -otherBlock.prevVy > CRUSH_SPEED) {
        crush(block, otherBlock);
        continue;
      }
      // Pieces knocking into each other or landing on the rock make their own sound too.
      if (block && !block.dead && !ball && !otherBall && impact > 2.5) impactSound(block, impact);
      // A long fall breaks a piece, and a heavy piece landing hard breaks what it lands on.
      // So knock out the right support and the load up top does the work.
      if (block && !block.dead && !ball && !otherBall && block.kind !== 'weight' && -block.prevVy > LAND_SPEED) {
        const hard = (-block.prevVy - LAND_SPEED) * LAND_DMG;
        block.prevVy = 0;
        if (otherBlock && !otherBlock.dead && isTarget(otherBlock)) {
          const ratio = Math.min(3, block.body.mass() / Math.max(0.01, otherBlock.body.mass()));
          landHit(otherBlock, hard * ratio);
        }
        landHit(block, hard);
        if (block.dead) continue;
      }
      if (block && !block.dead) {
        if (block.kind === 'tnt' && (otherBall || impact > 7)) {
          const p = v3(block.body);
          removeBlock(block, 'boom');
          queueBlast(p, 0);
        } else {
          const brk = BREAKS[block.kind];
          if (brk && (otherBall || impact > brk.impact)) removeBlock(block, brk.how);
        }
      }
    }
  }
}

// ---------------------------------------------------------------- shooting

function dirFrom(yaw: number, pitch: number) {
  return new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
}

/** Flies a round the same way the physics does (drag, then gravity, then move, each step)
 *  and reports its height when it has gone `range` meters across the ground. */
function flight(origin: THREE.Vector3, dir: THREE.Vector3, range: number, windX = 0) {
  const p = origin.clone();
  const v = dir.clone().multiplyScalar(MUZZLE_V);
  let across = 0;
  let t = 0;
  for (let i = 0; i < 600; i++) {
    airDrag(v, windX);
    v.y -= BULLET_G * STEP;
    const step = Math.hypot(v.x, v.z) * STEP;
    if (across + step >= range) {
      const f = (range - across) / step;
      return { y: p.y + v.y * STEP * f, x: p.x + v.x * STEP * f, t: t + STEP * f };
    }
    p.addScaledVector(v, STEP);
    across += step;
    t += STEP;
  }
  return { y: p.y, x: p.x, t };
}

/** One step of air drag. The air itself moves with the wind, so a crosswind pushes the round sideways. */
function airDrag(v: THREE.Vector3, windX: number) {
  const rx = v.x - windX;
  const k = DRAG_K * Math.hypot(rx, v.y, v.z) * STEP;
  v.x -= k * rx;
  v.y -= k * v.y;
  v.z -= k * v.z;
}

/** How far a steady crosswind of `mph` moves the round at a distance, as an angle (radians). */
const driftCache = new Map<string, number>();
function driftAngle(yards: number, mph: number) {
  const key = `${yards}:${mph}`;
  let d = driftCache.get(key);
  if (d === undefined) {
    const R = yards * YARD;
    d = Math.atan(flight(new THREE.Vector3(0, -SIGHT_H, 0), dirFrom(0, ZERO_PITCH), R, mph * MPH).x / R);
    driftCache.set(key, d);
  }
  return d;
}

// ---- Wind. Each long range level gets its own breeze, and it gusts.
const MPH = 0.44704;
let windBase = 0; // m/s, plus blows toward +x (left to right)
let wind = 0;
const windEl = document.getElementById('wind') as HTMLElement;
const windVal = document.getElementById('wind-val') as HTMLElement;
const windArrow = document.getElementById('wind-arrow') as HTMLElement;
let windShown = -1;
function pickWind(index: number, hasRange: boolean) {
  if (!hasRange) {
    windBase = 0;
    return;
  }
  // Same breeze every time you play a level, stiffer deeper in
  let seed = (index + 1) * 2654435761;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) & 0xffff) / 0xffff;
  rnd();
  const mph = 3 + rnd() * (5 + Math.min(7, index * 0.12));
  windBase = (rnd() < 0.5 ? -1 : 1) * mph * MPH;
}
function updateWind() {
  wind = windBase * (1 + 0.28 * Math.sin(time * 0.31) + 0.14 * Math.sin(time * 1.27 + 1));
  blowFlags(wind, time);
  const show = phase === 'playing' && windBase !== 0;
  windEl.classList.toggle('hidden', !show);
  const mph = Math.round(Math.abs(wind) / MPH);
  if (show && mph !== windShown) {
    windShown = mph;
    windVal.textContent = String(mph);
    windArrow.style.transform = wind < 0 ? 'scaleX(-1)' : '';
    windEl.setAttribute('aria-label', `Wind ${mph} miles per hour, blowing ${wind < 0 ? 'right to left' : 'left to right'}`);
  }
}

/** Bore angle above the line of sight that puts the round back on it at the zero distance. */
const ZERO_PITCH = (() => {
  let lo = -0.01;
  let hi = 0.01;
  const o = new THREE.Vector3(0, -SIGHT_H, 0);
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2;
    if (flight(o, dirFrom(0, m), ZERO_YARDS * YARD).y < 0) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
})();

/** How far below the crosshair the round lands at a distance, as an angle (radians). */
const holdCache = new Map<number, number>();
function holdAngle(yards: number) {
  let h = holdCache.get(yards);
  if (h === undefined) {
    const R = yards * YARD;
    h = -Math.atan(flight(new THREE.Vector3(0, -SIGHT_H, 0), dirFrom(0, ZERO_PITCH), R).y / R);
    holdCache.set(yards, h);
  }
  return h;
}

/** Yaw and pitch that put the round through the target, so tapping something aims right at it. */
function solveAim(t: THREE.Vector3) {
  const m = gunMuzzle();
  const dx = t.x - m.x;
  const dz = t.z - m.z;
  const range = Math.hypot(dx, dz);
  const yaw = Math.atan2(-dx, -dz);
  let pitch = Math.atan2(t.y - m.y, range);
  for (let i = 0; i < 4; i++) {
    const miss = t.y - flight(m, dirFrom(yaw, pitch), range).y;
    pitch += Math.atan2(miss, range);
  }
  return {
    yaw: THREE.MathUtils.clamp(yaw, -0.9, 0.9),
    pitch: THREE.MathUtils.clamp(pitch, -1, 1.2),
  };
}

function rapidActive() {
  return time < rapidUntil;
}

function fire() {
  if (phase !== 'playing' || cooldown > 0) return;
  const rapid = rapidActive();
  if (!rapid && !saveData.kidMode && ammo <= 0) {
    toast('OUT OF AMMO!');
    return;
  }
  const booster = rapid ? null : pendingBooster;
  const spread = booster === 'triple' ? [-0.05, 0, 0.05] : [0];
  const mega = booster === 'mega';
  const bomb = booster === 'bomb';

  const sight = scopeMode ? scopeSight() : null;
  const thisShot: Shot = {
    t: time,
    count: 0,
    standing: blocks.filter((b) => !b.dead && isTarget(b)).length,
    struck: null,
    above: 0,
    weak: false,
    slowmo: false,
    at: new THREE.Vector3(),
  };
  shot = thisShot;
  for (const off of spread) {
    const r = mega ? MEGA_R : BALL_R;
    // Through the scope the rifle shoots where it's zeroed: on the crosshair at 100 yards,
    // dropping below it after that. Hold over with the BDC.
    const dir = sight ? dirFrom(sight.yaw + off, sight.pitch + ZERO_PITCH) : dirFrom(gun.yaw + off, gun.pitch);
    const start = sight
      ? sight.eye.clone().add(new THREE.Vector3(0, -SIGHT_H, 0)).addScaledVector(dir, 1.5)
      : gunMuzzle();
    // The physics engine tops out at 400 m/s, so the round flies on its own (flyBalls) and
    // only becomes a physics body where it strikes, carrying the same punch the cannonball had.
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, start.y, start.z).setCcdEnabled(true));
    const collider = world.createCollider(
      RAPIER.ColliderDesc.ball(r)
        // Heavy for its size: the old cannonball's mass.
        .setDensity(mega ? 14 * (0.55 / MEGA_R) ** 3 : 25 * (0.28 / BALL_R) ** 3)
        .setRestitution(0.08)
        .setFriction(0.4)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setCollisionGroups(0), // touches nothing until it lands
      body,
    );
    const ball: Ball = {
      body,
      mesh: makeBallMesh(r, bomb),
      tracer: makeTracer(r),
      r,
      bomb,
      age: 0,
      slowFor: 0,
      dead: false,
      prevSpeed: FEEL_SPEED,
      lastKick: -1,
      battered: new Set(),
      fly: dir.clone().multiplyScalar(MUZZLE_V),
      shot: thisShot,
    };
    ball.mesh.position.copy(start);
    balls.push(ball);
    ballByCollider.set(collider.handle, ball);
  }

  if (!rapid) shotsFired++;
  if (!rapid && !saveData.kidMode) ammo--;
  tipShot();
  if (booster) {
    if (!saveData.kidMode) saveData.boosters[booster]--;
    pendingBooster = null;
    gun.tint = null;
  }
  cooldown = rapid ? RAPID_COOLDOWN : FIRE_COOLDOWN;
  gun.recoil = 1;
  addShake(mega ? 0.25 : 0.06);
  if (mega) sfx.bigShoot();
  else sfx.shoot();
  loseWait = 0;
  loseSettled = 0;
  updateHud();
}

const tracerDir = new THREE.Vector3();
const Z_AXIS = new THREE.Vector3(0, 0, 1);

const BALL_GROUPS = (0x0002 << 16) | 0xfffd; // balls never hit each other
let castBall: RAPIER.Ball | null = null;
let castMega: RAPIER.Ball | null = null;
/** Rounds in flight: drag, gravity, then sweep ahead for anything they'd hit this step.
 *  Exactly the steps flight() takes, so tapped and scoped aim come out true. */
function flyBalls() {
  for (const b of balls) {
    const v = b.fly;
    if (b.dead || !v) continue;
    airDrag(v, wind);
    v.y -= BULLET_G * STEP;
    b.prevSpeed = v.length() * FEEL;
    const p = b.body.translation();
    const hit = world.castShape(p, ID_Q, { x: v.x * STEP, y: v.y * STEP, z: v.z * STEP }, b.r > BALL_R ? (castMega ??= new RAPIER.Ball(MEGA_R)) : (castBall ??= new RAPIER.Ball(BULLET_SWEEP)), 0, 1, true, undefined, BALL_GROUPS, undefined, b.body);
    if (!hit) {
      b.body.setTranslation({ x: p.x + v.x * STEP, y: p.y + v.y * STEP, z: p.z + v.z * STEP }, true);
      continue;
    }
    // Strike: stop just short and hand it to the physics at the old cannonball's speed.
    const t = Math.max(0, hit.time_of_impact - (b.r > BALL_R ? 0.02 : BALL_R + 0.02) / (v.length() * STEP));
    b.body.setTranslation({ x: p.x + v.x * STEP * t, y: p.y + v.y * STEP * t, z: p.z + v.z * STEP * t }, true);
    b.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    const feel = v.clone().multiplyScalar(FEEL);
    b.body.setLinvel({ x: feel.x, y: feel.y, z: feel.z }, true);
    b.body.collider(0).setCollisionGroups(BALL_GROUPS);
    b.fly = null;
  }
}

/** A ball's velocity, in flight or after. */
function ballVel(b: Ball) {
  if (b.fly) return b.fly;
  const v = b.body.linvel();
  return new THREE.Vector3(v.x, v.y, v.z);
}

function updateBalls(dt: number) {
  for (const ball of balls) {
    if (ball.dead) continue;
    ball.age += dt;
    const p = ball.body.translation();
    const speed = ballVel(ball).length();
    ball.slowFor = speed < 0.6 ? ball.slowFor + dt : 0;
    const onGround = p.y < ball.r + 0.08;
    if (ball.age > 5 || ball.slowFor > 0.6 || onGround || Math.abs(p.x) > 400 || p.z < ROCK_Z - 1200) {
      ball.dead = true;
    }
  }
  for (const ball of balls) {
    if (!ball.dead) continue;
    for (const [h, b] of ballByCollider) if (b === ball) ballByCollider.delete(h);
    world.removeRigidBody(ball.body);
    disposeMesh(ball.mesh);
    disposeMesh(ball.tracer);
  }
  balls = balls.filter((b) => !b.dead);
}

// ---------------------------------------------------------------- input

const canvas = document.getElementById('game') as HTMLCanvasElement;

function setAimFromPointer(e: { clientX: number; clientY: number }) {
  aim.target.copy(
    pick(
      e.clientX,
      e.clientY,
      [...blocks.map((b) => b.mesh), ...plates.filter((p) => p.attached).map((p) => p.mesh), ...steels.filter((st) => !st.down).map((st) => st.mesh)],
      steelAnchors(),
      0.06,
    ),
  );
  const s = solveAim(aim.target);
  gun.targetYaw = s.yaw;
  gun.targetPitch = s.pitch;
  gun.look.set((e.clientX / canvas.clientWidth) * 2 - 1, -((e.clientY / canvas.clientHeight) * 2 - 1));
}

// ---- Rifle scope for the long range steel.
const scopeEl = document.getElementById('scope') as HTMLElement;
const scopeBtn = document.getElementById('scope-btn') as HTMLButtonElement;
const scopeLabel = document.getElementById('scope-label') as HTMLElement;
const zoomTrack = document.getElementById('zoom-track') as HTMLElement;
const zoomFill = document.getElementById('zoom-fill') as HTMLElement;
const zoomThumb = document.getElementById('zoom-thumb') as HTMLElement;
const zoomRead = document.getElementById('zoom-read') as HTMLElement;
const scopeFire = document.getElementById('scope-fire') as HTMLButtonElement;
let scopeMode = false;
let scopeShown = false;
let scopeNext = 0;
const scopePtrs = new Map<number, { x: number; y: number; sx: number; sy: number; t: number; moved: boolean }>();
let scopePinched = false;
let pinchDist = 0;
let pinchZoom = 4;

function farUp() {
  return steels.filter((st) => st.far && !st.down);
}
function steelAimPoint(st: Steel) {
  const t = st.body.translation();
  const up = (st.spin ? SPINNER.bigY : st.size === 'big' ? IPSC.h * 0.5 : 0) * st.scale;
  return new THREE.Vector3(t.x, t.y + up, t.z);
}
function syncZoomUi() {
  const z = scopeZoom();
  const f = (z - SCOPE_MIN) / (SCOPE_MAX - SCOPE_MIN);
  zoomFill.style.height = `${f * 100}%`;
  zoomThumb.style.bottom = `${f * 100}%`;
  zoomRead.textContent = `${z.toFixed(1)}x`;
  zoomTrack.setAttribute('aria-valuenow', z.toFixed(1));
  zoomTrack.setAttribute('aria-valuetext', `${z.toFixed(1)} power`);
}
/** Swing the gun to wherever the crosshair sits. */
/** Where each standing steel target sits, so aim beside one stays at its distance. */
function steelAnchors() {
  return steels.filter((st) => !st.down).map((st) => steelAimPoint(st));
}

function scopeAim() {
  // The cannon just follows the scope; the round flies along the line of sight plus the zero.
  const sight = scopeSight();
  gun.targetYaw = sight.yaw;
  gun.targetPitch = sight.pitch + ZERO_PITCH;
  aim.target.copy(sight.eye).addScaledVector(dirFrom(sight.yaw, sight.pitch), 100);
  gun.look.set(0, 0);
}
function openScope() {
  if (phase !== 'playing') return;
  // Each time you open it, it finds the next long range target still standing.
  const far = farUp().sort((a, b) => a.body.translation().z - b.body.translation().z).reverse();
  const st = far.length ? far[scopeNext++ % far.length] : null;
  scopeOpen(st ? steelAimPoint(st) : undefined);
  scopeMode = true;
  aim.active = false;
  scopeEl.classList.remove('hidden');
  scopeEl.setAttribute('aria-hidden', 'false');
  scopeBtn.classList.add('on');
  scopeBtn.classList.remove('pulse');
  scopeBtn.setAttribute('aria-label', 'Close scope');
  scopeLabel.textContent = 'EXIT';
  syncZoomUi();
  scopeAim();
}
function closeScope() {
  if (!scopeMode) return;
  scopeMode = false;
  scopeClose();
  scopePtrs.clear();
  scopePinched = false;
  scopeEl.classList.add('hidden');
  scopeEl.setAttribute('aria-hidden', 'true');
  scopeBtn.classList.remove('on');
  scopeBtn.setAttribute('aria-label', 'Open scope');
  scopeLabel.textContent = 'SCOPE';
}
function setZoom(z: number) {
  scopeZoom(z);
  syncZoomUi();
}
/** Show the scope button only while long range targets are up. */
const bdcMarks = [...document.querySelectorAll<SVGGElement>('#scope .bdc')];
const reticleEl = document.querySelector<SVGSVGElement>('#scope .scope-reticle')!;
/** Slide each holdover bar to where the round really lands at its distance, for this zoom. */
function placeHoldovers() {
  // The glass and crosshair sit on the middle of the game view, where the scope looks.
  const v = viewSize();
  const sr = scopeEl.getBoundingClientRect();
  scopeEl.style.setProperty('--scope-cx', `${(v.left + v.w / 2 - sr.left).toFixed(1)}px`);
  scopeEl.style.setProperty('--scope-cy', `${(v.top + v.h / 2 - sr.top).toFixed(1)}px`);
  scopeEl.style.setProperty('--scope-d', `${(Math.min(v.w, v.h) * 0.92).toFixed(1)}px`);
  const px = reticleEl.getBoundingClientRect().height;
  if (!px) return;
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const unitsPerPx = 200 / px;
  const viewH = viewSize().h;
  let last = -99;
  for (const g of bdcMarks) {
    const yd = Number(g.dataset.yd);
    const y = (Math.tan(holdAngle(yd)) / half) * (viewH / 2) * unitsPerPx;
    g.setAttribute('transform', `translate(0 ${y.toFixed(2)})`);
    // Wind dots: the drift for a 5 and a 10 mph full-value crosswind at this distance
    const toUnits = (ang: number) => (Math.tan(ang) / half) * (viewH / 2) * unitsPerPx;
    const a = toUnits(driftAngle(yd, 5));
    const b = toUnits(driftAngle(yd, 10));
    const dots = g.querySelectorAll('circle');
    [a, -a, b, -b].forEach((cx, i) => {
      dots[i]?.setAttribute('cx', cx.toFixed(2));
      // Too close to call at low power: they'd sit on the bar itself
      dots[i]?.setAttribute('opacity', Math.abs(cx) > 3.8 ? '1' : '0');
    });
    g.querySelector('text')?.setAttribute('x', (Math.max(3, b) + 2.6).toFixed(2));
    // Labels crowd together at low power; show a bar only when it has room.
    const room = y - last > 3.6 && y > 2.4;
    g.style.opacity = room ? '1' : '0';
    if (room) last = y;
  }
}

function updateScopeUi() {
  if (scopeMode && phase !== 'playing') closeScope();
  if (scopeMode) placeHoldovers();
  // Keep the cannon tracking the crosshair while it glides to a tapped spot.
  if (scopeMode && scopeMoving()) scopeAim();
  const want = phase === 'playing' && (scopeMode || steels.some((st) => st.far && !st.down));
  if (want !== scopeShown) {
    scopeShown = want;
    scopeBtn.classList.toggle('hidden', !want);
    if (want && !scopeMode) scopeBtn.classList.add('pulse');
  }
}
scopeBtn.addEventListener('click', () => {
  unlockAudio();
  sfx.click();
  if (scopeMode) closeScope();
  else openScope();
});
scopeFire.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  unlockAudio();
  if (!scopeMode || phase !== 'playing') return;
  scopeFire.classList.add('down');
  scopeAim();
  gun.yaw = gun.targetYaw;
  gun.pitch = gun.targetPitch;
  fire();
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
  scopeFire.addEventListener(ev, () => scopeFire.classList.remove('down'));
}
function zoomFromTrack(e: PointerEvent) {
  const r = zoomTrack.getBoundingClientRect();
  const f = THREE.MathUtils.clamp((r.bottom - e.clientY) / r.height, 0, 1);
  setZoom(SCOPE_MIN + f * (SCOPE_MAX - SCOPE_MIN));
}
zoomTrack.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  zoomTrack.setPointerCapture(e.pointerId);
  zoomFromTrack(e);
});
zoomTrack.addEventListener('pointermove', (e) => {
  if (zoomTrack.hasPointerCapture(e.pointerId)) zoomFromTrack(e);
});
zoomTrack.addEventListener('keydown', (e) => {
  const step = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 0.5 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -0.5 : 0;
  if (!step) return;
  e.preventDefault();
  setZoom(scopeZoom() + step);
});
document.getElementById('zoom-in')!.addEventListener('click', () => setZoom(Math.floor(scopeZoom() + 1)));
document.getElementById('zoom-out')!.addEventListener('click', () => setZoom(Math.ceil(scopeZoom() - 1)));
canvas.addEventListener(
  'wheel',
  (e) => {
    if (!scopeMode) return;
    e.preventDefault();
    setZoom(scopeZoom() * Math.exp(-e.deltaY * 0.002));
  },
  { passive: false },
);
function scopeDown(e: PointerEvent) {
  scopePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false });
  if (scopePtrs.size === 2) {
    scopePinched = true;
    const [a, b] = [...scopePtrs.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    pinchZoom = scopeZoom();
  }
}
function scopeMove(e: PointerEvent) {
  const prev = scopePtrs.get(e.pointerId);
  if (!prev) return;
  if (scopePtrs.size >= 2) {
    prev.x = e.clientX;
    prev.y = e.clientY;
    const [a, b] = [...scopePtrs.values()];
    setZoom(pinchZoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinchDist));
  } else {
    // Small wiggles during a tap don't count as a swipe.
    if (!prev.moved && Math.hypot(e.clientX - prev.sx, e.clientY - prev.sy) < 10) return;
    if (!prev.moved) {
      prev.moved = true;
      prev.x = prev.sx;
      prev.y = prev.sy;
    }
    scopePan(e.clientX - prev.x, e.clientY - prev.y);
    prev.x = e.clientX;
    prev.y = e.clientY;
  }
  scopeAim();
}

canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
  if (killCam > 0) {
    endKillCam();
    return;
  }
  if (scopeMode) {
    scopeDown(e);
    return;
  }
  if (phase !== 'playing' || aim.active) return;
  aim.active = true;
  aim.pointerId = e.pointerId;
  setAimFromPointer(e);
  if (rapidActive()) {
    gun.yaw = gun.targetYaw;
    gun.pitch = gun.targetPitch;
    fire();
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (scopeMode) {
    scopeMove(e);
    return;
  }
  if (!aim.active || e.pointerId !== aim.pointerId) return;
  setAimFromPointer(e);
});

function endAim(e: PointerEvent, shoot: boolean) {
  if (!aim.active || e.pointerId !== aim.pointerId) return;
  aim.active = false;
  if (shoot && phase === 'playing' && !rapidActive()) {
    // Snap to the exact aim so a quick tap fires where you tapped.
    gun.yaw = gun.targetYaw;
    gun.pitch = gun.targetPitch;
    fire();
  }
}
canvas.addEventListener('pointerup', (e) => {
  const tap = scopePtrs.get(e.pointerId);
  if (scopeMode && tap && !tap.moved && !scopePinched && performance.now() - tap.t < 500) scopeLookAt(e.clientX, e.clientY);
  scopePtrs.delete(e.pointerId);
  if (!scopePtrs.size) scopePinched = false;
  endAim(e, true);
});
canvas.addEventListener('pointercancel', (e) => {
  scopePtrs.delete(e.pointerId);
  if (!scopePtrs.size) scopePinched = false;
  endAim(e, false);
});

// Stop iOS from scrolling, zooming or showing the magnifier.
document.addEventListener(
  'touchmove',
  (e) => {
    // The level map scrolls; nothing else does.
    if ((e.target as Element | null)?.closest?.('.map-scroll')) return;
    e.preventDefault();
  },
  { passive: false },
);
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

// ---------------------------------------------------------------- UI

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const hud = $('hud');
const boostersEl = $('boosters');
// The muzzle pokes up at the bottom middle, just above the booster row when that row
// runs across the middle (phones), else near the bottom edge.
let muzzleCheck = 0;
function placeMuzzle(dt: number) {
  muzzleCheck -= dt;
  if (muzzleCheck > 0) return;
  muzzleCheck = 0.5;
  const c = canvas.getBoundingClientRect();
  if (!c.height) return;
  const b = boostersEl.getBoundingClientRect();
  const mid = c.left + c.width / 2;
  const blocks = b.height > 0 && b.left < mid && b.right > mid && b.top < c.bottom;
  setMuzzleY(blocks ? -(((b.top - 22 - c.top) / c.height) * 2 - 1) : -0.88);
  // Targets stay clear of the buttons, and of the muzzle poking up over them.
  if (b.height > 0) {
    const ndcY = (px: number) => -(((px - c.top) / c.height) * 2 - 1);
    const ndcX = (px: number) => ((px - c.left) / c.width) * 2 - 1;
    setFrameFloor(ndcY(b.top - (blocks ? 44 : 12)), blocks ? -1 : ndcX(b.left - 12));
  }
}
const titleScreen = $('title-screen');
const pauseScreen = $('pause-screen');
const winScreen = $('win-screen');
const loseScreen = $('lose-screen');
const ammoEl = $('ammo');
const coinsEl = $('coins');
const levelLabel = $('level-label');
const progressFill = $('progress-fill');
const toastEl = $('toast');
const soundBtn = $('sound-btn');
const moreAmmoBtn = $<HTMLButtonElement>('more-ammo-btn');

const grumpEl = document.getElementById('grumps-left') as HTMLElement;
let lastAmmo = -1;
let lastCoins = -1;

function bump(el: HTMLElement) {
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
}

function updateHud() {
  const rapid = rapidActive();
  const kid = saveData.kidMode;
  ammoEl.textContent = rapid || kid ? '∞' : String(ammo);
  ammoEl.parentElement!.classList.toggle('low', ammo <= 2 && !rapid && !kid);
  if (ammo !== lastAmmo) bump(ammoEl.parentElement!);
  lastAmmo = ammo;
  coinsEl.textContent = String(saveData.coins);
  if (saveData.coins !== lastCoins && lastCoins !== -1) bump(coinsEl.parentElement!);
  lastCoins = saveData.coins;
  levelLabel.textContent = par && !kid ? `LEVEL ${levelIndex + 1}  ·  PAR ${par}` : `LEVEL ${levelIndex + 1}`;
  // Kid mode counts Grumpkins, not shots. A boss is worth a notch a hit.
  const boss = blocks.find((b) => b.grump?.boss && !b.dead)?.grump;
  const left = grumpTotal ? grumpsLeft() : totalBlocks - cleared;
  if (kid && grumpEl.textContent !== String(left)) {
    grumpEl.textContent = String(left);
    bump(grumpEl.parentElement!);
  }
  const done = grumpTotal ? (grumpGone + (boss ? 1 - Math.max(0, boss.hits) / BOSS.hits : 0)) / grumpTotal : totalBlocks ? cleared / totalBlocks : 0;
  progressFill.style.width = `${Math.min(1, done) * 100}%`;
  $('title-level').textContent = `LEVEL ${levelIndex + 1}`;

  boostersEl.querySelectorAll<HTMLButtonElement>('.booster').forEach((btn) => {
    const id = btn.dataset.booster as BoosterId;
    const count = saveData.boosters[id];
    const badge = btn.querySelector('.b-count')!;
    if (kid) badge.textContent = '∞';
    else if (count > 0) badge.textContent = String(count);
    else badge.innerHTML = `<span class="coin"></span>${BOOSTER_PRICE}`;
    btn.setAttribute(
      'aria-label',
      `${BOOSTER_NAME[id]}, ${kid ? 'unlimited' : count > 0 ? `${count} left` : `costs ${BOOSTER_PRICE} coins`}`,
    );
    btn.classList.toggle('empty', !kid && count <= 0);
    btn.classList.toggle('active', pendingBooster === id || (id === 'rapid' && rapid));
  });
}

let toastTimer = 0;
const srLive = $('sr-live');
function toast(text: string) {
  toastEl.textContent = text;
  // Screen readers hear it through a separate live region (the toast itself animates away).
  srLive.textContent = '';
  requestAnimationFrame(() => (srLive.textContent = text.toLowerCase()));
  toastEl.classList.remove('hidden');
  toastEl.style.animation = 'none';
  void toastEl.offsetWidth;
  toastEl.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.add('hidden'), 1200);
}

const tipEl = $('tip');
let tipTimer = 0;
let tipShots = 0;
/** The level's hint stays up for a few seconds, or until your second shot. */
function showTip(text: string | null) {
  clearTimeout(tipTimer);
  tipShots = 0;
  if (!text) {
    tipEl.classList.add('hidden');
    return;
  }
  tipEl.textContent = text;
  tipEl.classList.remove('hidden');
  srLive.textContent = '';
  requestAnimationFrame(() => (srLive.textContent = text));
  tipTimer = window.setTimeout(() => tipEl.classList.add('hidden'), 10000);
}
function tipShot() {
  if (tipEl.classList.contains('hidden')) return;
  if (++tipShots >= 2) tipEl.classList.add('hidden');
}

function show(el: HTMLElement, on: boolean) {
  el.classList.toggle('hidden', !on);
  syncModal();
}

// While a menu card is open, everything behind it is inert: no taps, no Tab, and
// screen readers stay inside the card. Topmost first.
function syncModal() {
  const dialogs = ['map-screen', 'shop-screen', 'gate-screen', 'pause-screen', 'win-screen', 'lose-screen'].map((id) => $(id));
  const top = dialogs.find((d) => !d.classList.contains('hidden'));
  setMusicQuiet(!!top);
  const layers = [canvas as HTMLElement, $('hud'), $('boosters'), $('title-screen'), ...dialogs];
  for (const el of layers) el.inert = !!top && el !== top;
  if (top && !top.contains(document.activeElement)) {
    // On the kid gate, start on the big green button, never the answer box (no surprise keyboard).
    const first = top === $('gate-screen') ? $('gate-exit') : top.querySelector<HTMLElement>('button:not(:disabled)');
    first?.focus({ preventScroll: true });
  }
}

const BOOSTER_NAME: Record<BoosterId, string> = {
  triple: 'TRIPLE SHOT',
  mega: 'MEGA BALL',
  bomb: 'BOMB BALL',
  rapid: 'RAPID FIRE',
};

const BOOSTER_TINT: Record<BoosterId, string> = {
  triple: '#3ee07c',
  mega: '#4fb3ff',
  bomb: '#5b4a6b',
  rapid: '#ffd23f',
};

/** An empty booster that's been tapped once: the next tap buys one. */
let buying: { id: BoosterId; at: number } | null = null;
boostersEl.querySelectorAll<HTMLButtonElement>('.booster').forEach((btn) => {
  btn.addEventListener('click', () => {
    unlockAudio();
    if (phase !== 'playing') return;
    const id = btn.dataset.booster as BoosterId;
    if (!saveData.kidMode && saveData.boosters[id] <= 0) {
      if (saveData.coins >= BOOSTER_PRICE && !(buying?.id === id && performance.now() - buying.at < 3000)) {
        // One stray tap shouldn't cost 40 coins.
        buying = { id, at: performance.now() };
        toast(`TAP AGAIN: ${BOOSTER_PRICE} COINS`);
        return;
      }
      buying = null;
      if (saveData.coins >= BOOSTER_PRICE) {
        saveData.coins -= BOOSTER_PRICE;
        saveData.boosters[id]++;
        sfx.coin();
        toast(`+1 ${id.toUpperCase()}`);
        save(saveData);
      } else {
        toast(`NEED ${BOOSTER_PRICE} COINS`);
      }
      updateHud();
      return;
    }
    sfx.click();
    if (id === 'rapid') {
      if (rapidActive()) return;
      if (!saveData.kidMode) saveData.boosters.rapid--;
      rapidUntil = time + RAPID_TIME;
      pendingBooster = null;
      gun.tint = BOOSTER_TINT.rapid;
      toast('RAPID FIRE! HOLD TO SHOOT');
    } else {
      pendingBooster = pendingBooster === id ? null : id;
      gun.tint = pendingBooster ? BOOSTER_TINT[id] : null;
      // Phones show icons only, so say what you just picked.
      if (pendingBooster) toast(`${BOOSTER_NAME[id]}!`);
    }
    updateHud();
  });
});

let grumpTold = false;
function startLevel() {
  buildLevel(levelIndex);
  phase = 'playing';
  show(hud, true);
  show(boostersEl, true);
  show(titleScreen, false);
  show(pauseScreen, false);
  show(winScreen, false);
  show(loseScreen, false);
  const def = getLevel(levelIndex);
  const sp = def.star;
  shotproofTold = false;
  const tellGrumps = saveData.kidMode && !grumpTold && !def.tip;
  if (tellGrumps) grumpTold = true;
  showTip(def.tip ?? (tellGrumps ? 'Bonk all the Grumpkins to save Christmas!' : null));
  if (def.name) {
    toast(def.name);
    return;
  }
  if (def.stage) {
    toast(`STAGE: ${def.stage}`);
    return;
  }
  if (blocks.some((b) => b.grump?.boss)) {
    toast('BIG GRUMP!');
    return;
  }
  toast(sp === 'polish' ? 'POLISH STAR!' : sp === 'propeller' ? 'PROPELLER!' : sp ? 'TEXAS STAR! TOP PLATE FIRST' : `LEVEL ${levelIndex + 1}`);
}

function goHome() {
  save(saveData);
  phase = 'title';
  // Home always leads back to the next new level, even after replaying an old one.
  levelIndex = saveData.level;
  buildLevel(levelIndex);
  show(hud, false);
  show(boostersEl, false);
  show(pauseScreen, false);
  show(winScreen, false);
  show(loseScreen, false);
  show(titleScreen, true);
}

// ---- Level map: a trail of every level reached so far, with the best stars on each.
let lastPlayed = 0;
const mapScreen = $('map-screen');
const mapTrail = $('map-trail');
const MAP_COLS = 5;

function levelTag(i: number) {
  const def = getLevel(i);
  if (!saveData.kidMode && def.platforms?.some((p) => p.yards)) return 'LONG';
  if (saveData.kidMode) return i % 10 === 9 ? 'BOSS' : '';
  if (def.stage || def.star) return 'STEEL';
  if (def.name) return 'PUZZLE';
  return '';
}

function buildMap() {
  const next = saveData.level;
  // Everything reached, plus a peek at what's coming, in whole rows.
  const count = Math.max(35, Math.ceil((next + 1 + 8) / MAP_COLS) * MAP_COLS);
  mapTrail.replaceChildren();
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  path.classList.add('map-path');
  path.setAttribute('aria-hidden', 'true');
  mapTrail.append(path);
  let total = 0;
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / MAP_COLS);
    const col = row % 2 ? MAP_COLS - 1 - (i % MAP_COLS) : i % MAP_COLS;
    const best = saveData.stars[i] ?? 0;
    total += best;
    const locked = i > next;
    const btn = document.createElement('button');
    btn.className = 'map-node' + (locked ? ' locked' : '') + (i === next ? ' next' : '') + (i < next ? ' done' : '');
    btn.style.gridRow = String(row + 1);
    btn.style.gridColumn = String(col + 1);
    btn.disabled = locked;
    const tag = levelTag(i);
    const name = getLevel(i).name;
    btn.setAttribute(
      'aria-label',
      locked ? `Level ${i + 1}, locked` : `Level ${i + 1}${name ? `, ${name}` : ''}${i < next ? `, ${best} star${best === 1 ? '' : 's'}` : ', next up'}`,
    );
    btn.innerHTML =
      `<span class="map-num">${i + 1}</span>` +
      `<span class="map-stars">${[0, 1, 2].map((s) => `<i class="${s < best ? 'on' : ''}">★</i>`).join('')}</span>` +
      (tag ? `<span class="map-tag ${tag.toLowerCase()}">${tag}</span>` : '');
    btn.addEventListener('click', () => {
      unlockAudio();
      sfx.click();
      levelIndex = i;
      closeMap();
      startLevel();
    });
    mapTrail.append(btn);
  }
  $('map-total').textContent = String(total);
  requestAnimationFrame(drawMapPath);
}

/** The dotted trail joining the stops in order, drawn once the stops have their places. */
function drawMapPath() {
  const svg = mapTrail.querySelector('svg');
  if (!svg) return;
  const box = mapTrail.getBoundingClientRect();
  const scale = box.width / mapTrail.offsetWidth || 1;
  const pts = [...mapTrail.querySelectorAll<HTMLElement>('.map-node')].map((n) => {
    const r = n.getBoundingClientRect();
    return `${((r.left + r.width / 2 - box.left) / scale).toFixed(1)},${((r.top + r.height / 2 - box.top) / scale).toFixed(1)}`;
  });
  svg.setAttribute('viewBox', `0 0 ${mapTrail.offsetWidth} ${mapTrail.offsetHeight}`);
  svg.innerHTML = `<polyline points="${pts.join(' ')}" />`;
}

function openMap() {
  if (phase === 'playing') return;
  show(pauseScreen, false);
  show(winScreen, false);
  show(loseScreen, false);
  buildMap();
  show(titleScreen, false);
  show(mapScreen, true);
  mapTrail.querySelector<HTMLElement>('.map-node.next')?.scrollIntoView({ block: 'center' });
}

function closeMap() {
  show(mapScreen, false);
  if (phase === 'title') show(titleScreen, true);
  // Opened from the pause menu: back to it, with the level still waiting.
  if (phase === 'paused') show(pauseScreen, true);
}

function pause() {
  if (phase !== 'playing') return;
  phase = 'paused';
  aim.active = false;
  show(pauseScreen, true);
  save(saveData);
}

function resume() {
  if (phase !== 'paused') return;
  phase = 'playing';
  show(pauseScreen, false);
}

function onButton(id: string, fn: () => void) {
  $(id).addEventListener('click', () => {
    // The button's job comes first: a sound that fails on some iPad never blocks it.
    fn();
    try {
      unlockAudio();
      sfx.click();
    } catch {
      // No sound this time.
    }
  });
}

onButton('play-btn', () => phase === 'title' && startLevel());
onButton('pause-btn', pause);
onButton('resume-btn', resume);
onButton('restart-btn', startLevel);
onButton('hud-restart-btn', () => phase === 'playing' && startLevel());
onButton('home-btn', goHome);
onButton('next-btn', startLevel);
onButton('replay-btn', () => {
  levelIndex = lastPlayed;
  startLevel();
});
onButton('levels-btn', () => openMap());
onButton('pause-levels-btn', () => openMap());
onButton('map-back', closeMap);
onButton('retry-btn', startLevel);
onButton('sound-btn', () => {
  saveData.sound = !saveData.sound;
  setSoundEnabled(saveData.sound);
  soundBtn.textContent = `SOUND: ${saveData.sound ? 'ON' : 'OFF'}`;
  save(saveData);
});
const musicBtn = $('music-btn');
onButton('music-btn', () => {
  saveData.music = !saveData.music;
  setMusic(saveData.music);
  musicBtn.textContent = `MUSIC: ${saveData.music ? 'ON' : 'OFF'}`;
  save(saveData);
});
musicBtn.textContent = `MUSIC: ${saveData.music ? 'ON' : 'OFF'}`;

// ---- Shop: looks for the ball, its trail and the rifle.
const shopScreen = $('shop-screen');
const shopList = $('shop-list');
/** Tapped once: the next tap buys it. */
let wanted = '';
function applySkins() {
  const { ball, trail, gun: paint } = saveData.skins;
  setSkins(skinColor('ball', ball), skinColor('trail', trail), skinColor('gun', paint));
}
/** Chips in the trail's colour where a shot lands. */
function trailChip() {
  const c = skinColor('trail', saveData.skins.trail);
  return c === 'rainbow' ? `#${new THREE.Color().setHSL(Math.random(), 1, 0.6).getHexString()}` : c;
}
function buildShop() {
  $('shop-coins').textContent = String(saveData.coins);
  const focused = (document.activeElement as HTMLElement | null)?.dataset?.item;
  shopList.replaceChildren();
  for (const { slot, title, items } of SHOP) {
    const h = document.createElement('h3');
    h.textContent = title;
    const row = document.createElement('div');
    row.className = 'shop-row';
    for (const item of items) row.append(shopCard(slot, item));
    shopList.append(h, row);
  }
  if (focused) shopList.querySelector<HTMLElement>(`[data-item="${focused}"]`)?.focus({ preventScroll: true });
}
function shopCard(slot: (typeof SHOP)[number]['slot'], item: ShopItem) {
  const key = `${slot}-${item.id}`;
  const have = !item.price || saveData.owned.includes(key);
  const on = saveData.skins[slot] === item.id;
  const btn = document.createElement('button');
  btn.className = `shop-item${on ? ' on' : ''}${wanted === key ? ' wanted' : ''}${!have && saveData.coins < item.price ? ' poor' : ''}`;
  btn.dataset.item = key;
  const tag = on ? 'ON' : have ? 'USE' : wanted === key ? 'BUY?' : `<span class="coin"></span>${item.price}`;
  btn.innerHTML = `<span class="swatch ${slot}${item.color === 'rainbow' ? ' rainbow' : ''}" style="--c:${item.color === 'rainbow' ? '#fff' : item.color}"></span><span class="shop-name">${item.name}</span><span class="shop-tag">${tag}</span>`;
  btn.setAttribute('aria-label', `${item.name}, ${on ? 'on' : have ? 'yours, tap to use' : `${item.price} coins`}`);
  btn.addEventListener('click', () => {
    unlockAudio();
    if (!have) {
      if (saveData.coins < item.price) {
        sfx.click();
        toast(`NEED ${item.price - saveData.coins} MORE`);
        return;
      }
      if (wanted !== key) {
        sfx.click();
        wanted = key;
        buildShop();
        return;
      }
      saveData.coins -= item.price;
      saveData.owned.push(key);
      sfx.win();
    } else sfx.click();
    wanted = '';
    saveData.skins[slot] = item.id;
    applySkins();
    save(saveData);
    updateHud();
    buildShop();
  });
  return btn;
}
onButton('shop-btn', () => {
  wanted = '';
  buildShop();
  show(titleScreen, false);
  show(shopScreen, true);
});
onButton('shop-back', () => {
  show(shopScreen, false);
  show(titleScreen, true);
});

onButton('more-ammo-btn', () => {
  if (saveData.coins < AMMO_PRICE) return;
  saveData.coins -= AMMO_PRICE;
  ammo += 5;
  sfx.coin();
  phase = 'playing';
  loseWait = 0;
  loseSettled = 0;
  show(loseScreen, false);
  save(saveData);
  updateHud();
});
soundBtn.textContent = `SOUND: ${saveData.sound ? 'ON' : 'OFF'}`;

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
  else void checkForUpdate();
  sleepAudio(document.hidden);
});

// ---------------------------------------------------------------- updates

const updateBtn = $('update-btn');
const updateLabel = updateBtn.querySelector('.update-label')!;
const pauseUpdateBtn = $('pause-update-btn');
$('version').textContent = `v ${BUILD_ID}`;
let newBuild: string | null = null;

/** Quietly checks for a newer build and lights up the update buttons if there is one. */
async function checkForUpdate() {
  const latest = await latestBuild();
  newBuild = latest && latest !== BUILD_ID ? latest : null;
  updateBtn.classList.toggle('has-update', !!newBuild);
  pauseUpdateBtn.classList.toggle('has-update', !!newBuild);
  pauseUpdateBtn.textContent = newBuild ? 'UPDATE NOW' : 'UPDATE';
  hudUpdateBtn.classList.toggle('hidden', !newBuild);
  return latest;
}

// In-game button: only shown when a newer build exists, so one tap updates.
const hudUpdateBtn = $('hud-update-btn');
hudUpdateBtn.addEventListener('click', () => {
  if (!newBuild) return;
  sfx.click();
  hudUpdateBtn.textContent = 'UPDATING...';
  save(saveData);
  reloadInto(newBuild);
});

let updateResetTimer = 0;
async function onUpdateTap(label: Element) {
  const original = label === updateLabel ? 'UPDATE' : label.textContent ?? 'UPDATE';
  label.textContent = 'CHECKING...';
  const latest = await checkForUpdate();
  clearTimeout(updateResetTimer);
  if (newBuild) {
    label.textContent = 'UPDATING...';
    save(saveData);
    reloadInto(newBuild);
    return;
  }
  label.textContent = latest ? 'UP TO DATE' : 'OFFLINE';
  updateResetTimer = window.setTimeout(() => {
    label.textContent = original === 'CHECKING...' ? 'UPDATE' : original;
  }, 1800);
}

updateBtn.addEventListener('click', () => {
  unlockAudio();
  sfx.click();
  void onUpdateTap(updateLabel);
});
pauseUpdateBtn.addEventListener('click', () => {
  sfx.click();
  void onUpdateTap(pauseUpdateBtn);
});

// ---------------------------------------------------------------- Kid mode
// Unlimited ammo and boosters. On is one tap; off needs a grown-up math check.
// The big green button on the check just goes back to the game.
const kidBtn = $('kid-btn');
const gateScreen = $('gate-screen');
const gateInput = $<HTMLInputElement>('gate-input');
let gateAnswer = 0;

function refreshKidMode() {
  setXmas(saveData.kidMode);
  setMusicTheme(saveData.kidMode ? 'xmas' : 'desert');
  applySkins();
  document.documentElement.classList.toggle('xmas', saveData.kidMode);
  ($('tagline') as HTMLElement).textContent = saveData.kidMode ? 'Stop the Grumpkins!' : 'High Desert';
  kidBtn.textContent = `KID MODE: ${saveData.kidMode ? 'ON' : 'OFF'}`;
  $('title-kid-btn').textContent = kidBtn.textContent;
  show($('kid-badge'), saveData.kidMode);
  show($('grump-pill'), saveData.kidMode);
  show(ammoEl.parentElement!, !saveData.kidMode);
  updateHud();
}

function openGate() {
  const a = 12 + Math.floor(Math.random() * 14); // 12..25
  const b = 3 + Math.floor(Math.random() * 7); // 3..9
  gateAnswer = a * b;
  $('gate-problem').textContent = `${a} × ${b} =`;
  gateInput.value = '';
  gateInput.classList.remove('wrong');
  show(gateScreen, true);
}

function closeGate() {
  gateInput.blur();
  show(gateScreen, false);
}

/** Each mode has its own level, stars and coins, so switching picks up where that one left off. */
function setKidMode(on: boolean) {
  switchMode(saveData, on);
  save(saveData);
  levelIndex = saveData.level;
  lastCoins = -1;
  refreshKidMode();
  if (phase === 'title') buildLevel(levelIndex);
  else startLevel();
}

function toggleKidMode() {
  if (saveData.kidMode) {
    openGate();
    return;
  }
  setKidMode(true);
}
onButton('kid-btn', toggleKidMode);
onButton('title-kid-btn', toggleKidMode);

function checkGate() {
  if (Number(gateInput.value.trim()) === gateAnswer) {
    closeGate();
    setKidMode(false);
    return;
  }
  gateInput.classList.remove('wrong');
  void gateInput.offsetWidth;
  gateInput.classList.add('wrong');
  openGate(); // wrong answer: new problem, no guessing your way through
  gateInput.classList.add('wrong');
}

$('gate-check').addEventListener('click', checkGate);
gateInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') checkGate();
});
function exitGate() {
  closeGate();
  resume();
}
onButton('gate-exit', exitGate);

// Escape: leave the kid gate, close the pause menu, or pause the game.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!gateScreen.classList.contains('hidden')) exitGate();
  else if (phase === 'paused') resume();
  else if (phase === 'playing') pause();
});

refreshKidMode();

void checkForUpdate();
setInterval(() => void checkForUpdate(), 5 * 60 * 1000);

function win() {
  const kid = saveData.kidMode;
  hideCallouts();
  phase = 'won';
  $('win-title').textContent = saveData.kidMode ? 'CHRISTMAS SAVED!' : 'NAILED IT!';
  endKillCam();
  // At or under par: three stars. A few over: two. Any clear at all: one.
  // Kids always get all three: nobody loses a star for having fun.
  const stars = kid || shotsFired <= par ? 3 : shotsFired <= par + Math.max(1, Math.ceil(par * 0.35)) ? 2 : 1;
  $('par-line').textContent = kid && grumpTotal ? `${grumpTotal} GRUMPKINS BONKED` : `${shotsFired} SHOT${shotsFired === 1 ? '' : 'S'}  ·  PAR ${par}`;
  show($('par-key'), !kid);
  // The first clear pays in full (kid mode always has full ammo, so it gets a flat reward).
  // Replays only pay for stars you didn't have before, so an easy level can't be farmed.
  const idx = levelIndex;
  const before = saveData.stars[idx] ?? 0;
  const firstClear = idx >= saveData.level;
  const newStars = Math.max(0, stars - before);
  const reward = kid ? (firstClear ? 10 : 5) : firstClear ? 10 + ammo * 2 + (stars === 3 ? 10 : 0) : newStars * 10;
  saveData.coins += reward;
  saveData.stars[idx] = Math.max(before, stars);
  for (let i = 0; i < idx; i++) saveData.stars[i] ??= 0; // no holes in the saved list
  saveData.level = Math.max(saveData.level, idx + 1);
  lastPlayed = idx;
  levelIndex = idx + 1;
  save(saveData);
  $('reward-amount').textContent = `+${reward}`;
  $('reward-note').textContent = firstClear || kid ? '' : newStars ? 'NEW BEST!' : before === 3 ? 'ALREADY ★★★' : 'BEAT YOUR STARS FOR COINS';
  $('stars')
    .querySelectorAll('span')
    .forEach((s, i) => s.classList.toggle('on', i < stars));
  $('stars').setAttribute('aria-label', `${stars} star${stars === 1 ? '' : 's'}`);
  show(winScreen, true);
  updateHud();
}

function lose() {
  hideCallouts();
  phase = 'lost';
  endKillCam();
  sfx.lose();
  const left = blocks.filter((b) => !b.dead && isTarget(b)).length;
  $('lose-left').textContent = `${left} block${left === 1 ? '' : 's'} left`;
  const canBuy = saveData.coins >= AMMO_PRICE;
  moreAmmoBtn.disabled = !canBuy;
  moreAmmoBtn.innerHTML = canBuy
    ? `+5 AMMO <span class="coin"></span> ${AMMO_PRICE}`
    : `NEED <span class="coin"></span> ${AMMO_PRICE}`;
  moreAmmoBtn.setAttribute('aria-label', canBuy ? `Buy 5 ammo for ${AMMO_PRICE} coins` : `Need ${AMMO_PRICE} coins for more ammo`);
  save(saveData);
  show(loseScreen, true);
}

// ---------------------------------------------------------------- loop

let accumulator = 0;
let last = performance.now();
let lastRapid = false;

let frameNo = 0;
/** Did a ball cross the front face of an attached plate during the coming step? */
function checkPlateHits() {
  for (const ball of balls) {
    if (ball.dead) continue;
    const b = ball.body.translation();
    const v = ballVel(ball);
    if (v.z >= 0) continue;
    for (const pl of plates) {
      if (!pl.attached) continue;
      const p = pl.body.translation();
      const face = p.z + PLATE_T / 2 + ball.r;
      const z1 = b.z + v.z * STEP;
      if (b.z < face - PLATE_T - ball.r * 2 || z1 > face) continue;
      const t = Math.max(0, Math.min(1, (b.z - face) / (b.z - z1)));
      const hx = b.x + v.x * STEP * t - p.x;
      const hy = b.y + v.y * STEP * t - p.y;
      if (Math.hypot(hx, hy) > PLATE_R + ball.r * 0.5) continue;
      const hit = new THREE.Vector3(b.x + v.x * STEP * t, b.y + v.y * STEP * t, face);
      if (ball.bomb) {
        ball.dead = true;
        queueBlast(hit, 0, 3.6, 10);
        break;
      }
      // The plate takes a share of the ball's speed, mostly straight back.
      const speed = Math.hypot(v.x, v.y, v.z);
      dropPlate(pl, new THREE.Vector3(v.x * 0.12, v.y * 0.12, -Math.min(9, 3 + speed * 0.12)));
      // The ball loses most of its punch on the steel and carries on through.
      if (ball.fly) ball.fly.multiplyScalar(0.35);
      else ball.body.setLinvel({ x: v.x * 0.35, y: v.y * 0.35, z: v.z * 0.35 }, true);
      if (time - ball.lastKick > 0.12) {
        ball.lastKick = time;
        addShake(0.08);
      }
      break;
    }
  }
}

function physicsStep() {
  frameNo++;
  if (plates.length) checkPlateHits();
  // Blocks removed in an earlier sub-step this frame are still listed; their bodies are gone.
  blocks = blocks.filter((b) => !b.dead);
  for (const b of blocks) {
    if (b.body.isSleeping()) {
      b.prevSpeed = 0;
      b.prevVy = 0;
      b.prevVel?.set(0, 0, 0);
      b.prevAng?.set(0, 0, 0);
      continue;
    }
    const v = b.body.linvel();
    b.prevSpeed = Math.hypot(v.x, v.y, v.z);
    b.prevVy = v.y;
    if (TOUGHNESS[b.kind] === Infinity) {
      const a = b.body.angvel();
      (b.prevVel ??= new THREE.Vector3()).set(v.x, v.y, v.z);
      (b.prevAng ??= new THREE.Vector3()).set(a.x, a.y, a.z);
    }
  }
  flyBalls();
  for (const b of balls) {
    if (b.dead || b.fly) continue;
    const v = b.body.linvel();
    b.prevSpeed = Math.hypot(v.x, v.y, v.z);
  }
  stepSpinners(STEP);
  stepFalls(STEP);
  world.step(events);
  handleCollisions();
}

function step(dt: number, realDt = dt) {
  // The game clock stops while paused, so boosters and gusts wait for you.
  if (phase === 'paused') return;
  time += dt;
  updateWind();
  const simulate = phase === 'playing' || phase === 'won' || phase === 'lost' || phase === 'title';

  if (simulate) {
    accumulator += dt;
    let n = 0;
    while (accumulator >= STEP && n < 4) {
      physicsStep();
      accumulator -= STEP;
      n++;
    }
    if (n === 4) accumulator = 0;

    for (const bl of blasts) bl.delay -= dt;
    const ready = blasts.filter((b) => b.delay <= 0);
    blasts = blasts.filter((b) => b.delay > 0);
    for (const bl of ready) explode(bl);

    updateBalls(dt);
    updateGrumpkins(dt);

    // Anything that drops off the rock is cleared
    for (const b of blocks) {
      if (b.dead) continue;
      if (b.grump && (b.grump.mode === 'hop' || b.grump.mode === 'flee')) continue;
      const p = b.body.translation();
      if (p.y < fallY || Math.abs(p.x) > 30 || Math.abs(p.z - ROCK_Z) > 30) {
        removeBlock(b, 'fell');
      }
    }
    blocks = blocks.filter((b) => !b.dead);
    tidyRubble(dt);
    // Rubble that falls out of the world (off the far edge of the desert) goes.
    if (rubble.some((rb) => rb.body.translation().y < -20)) {
      rubble = rubble.filter((rb) => {
        if (rb.body.translation().y >= -20) return true;
        world.removeRigidBody(rb.body);
        disposeMesh(rb.mesh);
        return false;
      });
    }
  }

  if (phase === 'playing') {
    cooldown = Math.max(0, cooldown - dt);
    if (aim.active && rapidActive() && cooldown <= 0) fire();

    const rapidNow = rapidActive();
    if (lastRapid !== rapidNow) {
      if (!rapidNow) gun.tint = pendingBooster ? BOOSTER_TINT[pendingBooster] : null;
      updateHud();
    }
    lastRapid = rapidNow;

    // Kid mode: the level's done when the last Grumpkin is.
    const done = grumpTotal ? grumpsLeft() === 0 : !blocks.some(isTarget) && platesLeft() === 0 && steelLeft() === 0;
    if (done && winTimer < 0) {
      winTimer = 1.2;
      sfx.win();
      confetti();
      if (shotsFired === 1) {
        saveData.coins += ONE_SHOT_BONUS;
        callout('ONE SHOT CLEAR!', `+${ONE_SHOT_BONUS}`, null);
        updateHud();
      } else toast(saveData.kidMode ? 'CHRISTMAS SAVED!' : 'NAILED IT!');
    }
    if (winTimer >= 0) {
      winTimer -= dt;
      if (winTimer <= 0) win();
    } else if (!saveData.kidMode && ammo <= 0 && !rapidNow && balls.length === 0 && blasts.length === 0) {
      // Out of ammo: give the tower a moment to topple before calling it.
      loseWait += dt;
      const moving = blocks.some((b) => {
        if (b.body.isSleeping()) return false;
        const v = b.body.linvel();
        return Math.hypot(v.x, v.y, v.z) > 0.25;
      });
      const spinning = starRigs.some((rig) =>
        rig.parts.some((pt) => {
          const av = pt.body.angvel();
          return Math.hypot(av.x, av.y, av.z) > 0.3;
        }),
      );
      loseSettled = moving || spinning ? 0 : loseSettled + dt;
      if (loseSettled > 1.2 || loseWait > 6) lose();
    }
  }

  // Gun: ease toward the aim, idle sway on the title screen
  if (phase === 'title') {
    gun.targetYaw = Math.sin(time * 0.7) * 0.25;
    gun.targetPitch = 0.3 + Math.sin(time * 1.1) * 0.08;
    gun.look.set(Math.sin(time * 0.9), Math.cos(time * 0.6) * 0.5);
  }
  const ease = Math.min(1, dt * 18);
  gun.yaw += (gun.targetYaw - gun.yaw) * ease;
  gun.pitch += (gun.targetPitch - gun.pitch) * ease;
  gun.recoil = Math.max(0, gun.recoil - dt * 5);
  blinkTimer -= dt;
  if (blinkTimer < 0) {
    gun.blink = 1;
    blinkTimer = 2.5 + Math.random() * 3;
  }
  gun.blink = Math.max(0, gun.blink - dt * 6);
  poseGun(gun.yaw, gun.pitch, gun.recoil);
  placeMuzzle(realDt);

  // Loose plates fall away and are tidied up after a moment
  for (const p of plates) {
    if (p.attached) continue;
    p.age += dt;
    if (p.age > 2.5 && p.mesh.parent) {
      burst(v3(p.body), '#d62839', 8, 4, 0.16);
      disposeMesh(p.mesh);
      p.body.setEnabled(false);
    }
  }
  for (const st of steels) {
    const t = st.body.translation();
    const r = st.body.rotation();
    st.mesh.position.set(t.x, t.y, t.z);
    st.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    if (st.wobble > 0) {
      // Rock back on the stand and settle, like steel that took a hit but stayed up.
      st.wobble = Math.max(0, st.wobble - dt * 1.6);
      st.mesh.rotateX(-Math.sin((1 - st.wobble) * Math.PI * 5) * st.wobble * 0.22);
    }
    if (st.arrow) {
      st.arrow.visible = !scopeMode;
      st.arrow.position.y = st.arrowY + Math.sin(time * 4) * 0.35;
      st.arrow.rotation.y = time * 1.5;
    }
  }
  for (const part of starRigs.flatMap((rig) => rig.parts)) {
    const t = part.body.translation();
    const r = part.body.rotation();
    part.mesh.position.set(t.x, t.y, t.z);
    part.mesh.quaternion.set(r.x, r.y, r.z, r.w);
  }
  for (const p of plates) {
    if (!p.mesh.parent) continue;
    const t = p.body.translation();
    const r = p.body.rotation();
    p.mesh.position.set(t.x, t.y, t.z);
    p.mesh.quaternion.set(r.x, r.y, r.z, r.w);
  }

  // Sync meshes with physics
  for (const b of blocks) {
    const t = b.body.translation();
    const r = b.body.rotation();
    b.mesh.position.set(t.x, t.y, t.z);
    b.mesh.quaternion.set(r.x, r.y, r.z, r.w);
  }
  for (const b of balls) {
    const t = b.body.translation();
    const r = b.body.rotation();
    b.mesh.position.set(t.x, t.y, t.z);
    b.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    // In the air it's a bullet: only the tracer shows. The ball is what lands.
    b.mesh.visible = !b.fly;
    const v = ballVel(b);
    const speed = v.length();
    b.tracer.visible = speed > 60;
    if (b.tracer.visible) {
      b.tracer.position.set(t.x, t.y, t.z);
      // As long as the round travels in a frame, and fat enough to see downrange
      // Never longer than the way it has come, so it doesn't trail back past the camera.
      b.tracer.scale.z = Math.min(20, speed / 60, b.age * speed);
      const camDist = camera.position.distanceTo(b.tracer.position);
      const w = Math.max(Math.min(b.r * 0.8, camDist * 0.012), camDist * 0.0016 / Math.max(1, (scopeMode ? scopeZoom() : 1) * 0.35));
      b.tracer.scale.x = b.tracer.scale.y = w;
      tracerDir.set(v.x, v.y, v.z).divideScalar(speed);
      b.tracer.quaternion.setFromUnitVectors(Z_AXIS, tracerDir);
    }
  }
  for (const rb of rubble) {
    if (rb.body.isSleeping()) continue;
    const t = rb.body.translation();
    const r = rb.body.rotation();
    rb.mesh.position.set(t.x, t.y, t.z);
    rb.mesh.quaternion.set(r.x, r.y, r.z, r.w);
  }
  syncRopes();

  updateEffects(dt, time);
  updateScopeUi();
  updateCamera(realDt);
}

/** One frame of real time. During the kill cam the game runs slow; the camera doesn't. */
function tick(dt: number) {
  if (killCam > 0 && phase !== 'paused') {
    killCam -= dt;
    // Ease back up to full speed over the last half second.
    const speed = killCam > 0.5 ? KILL_CAM_SPEED : KILL_CAM_SPEED + (1 - KILL_CAM_SPEED) * (1 - Math.max(0, killCam) / 0.5);
    if (killCam <= 0) endKillCam();
    step(dt * speed, dt);
  } else step(dt);
}

/** Tests drive the clock themselves (shootyGun.advance) so results don't depend on machine speed. */
let manualClock = false;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!manualClock) tick(dt);
  render();
  requestAnimationFrame(frame);
}

async function boot() {
  await RAPIER.init();
  world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  // Extra solver passes keep tall buildings from sagging under their own weight.
  world.numSolverIterations = 8;
  world.timestep = STEP;
  events = new RAPIER.EventQueue(true);
  // Desert floor
  const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.5, 200).setFriction(0.8), ground);

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  resize();
  updateCamera(0);

  buildLevel(levelIndex);
  phase = 'title';
  show(titleScreen, true);
  requestAnimationFrame(frame);
}

void boot();

// Keep a copy of the game on the device so it plays with no internet.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
}

// Handy for testing in the console: shootyGun.level(5)
(window as unknown as { shootyGun: object }).shootyGun = {
  level(n: number) {
    levelIndex = Math.max(0, n - 1);
    startLevel();
  },
  /** Stop the real-time clock: the game only moves when advance() is called. */
  manual(on = true) {
    manualClock = on;
  },
  /** Run the game forward this many seconds, as fast as the machine can. */
  advance(seconds: number) {
    for (let i = 0; i < Math.round(seconds * 60); i++) tick(STEP);
  },
  /** Grumpkins left, how many are still to come out, and whether they're allowed to misbehave. */
  grumps(lively?: boolean) {
    if (lively !== undefined) grumpsLively = lively;
    const boss = blocks.find((b) => b.grump?.boss && !b.dead);
    return { left: grumpsLeft(), total: grumpTotal, queue: grumpQueue, modes: grumpsUp().map((b) => b.grump!.mode), boss: boss ? boss.grump!.hits : 0 };
  },
  /** Sends one off with a present right now. */
  steal() {
    const b = grumpsUp().find((q) => !q.grump!.boss && q.grump!.mode === 'idle');
    return !!b && steal(b);
  },
  musicInfo,
  save() {
    return JSON.parse(JSON.stringify(saveData));
  },
  levelDef(n: number) {
    return getLevelDef(Math.max(0, n - 1));
  },
  countTargets(def: LevelDef) {
    return countTargets(def);
  },
  /** Blocks not asleep right now. */
  awake() {
    const up = blocks.filter((b) => !b.dead && !b.body.isSleeping());
    return { n: up.length, first: up.slice(0, 3).map((b) => { const p = b.body.translation(); const v = b.body.linvel(); return `${b.kind}@${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)} v${Math.hypot(v.x, v.y, v.z).toFixed(2)}`; }), balls: balls.length, rubble: rubble.length };
  },
  time() {
    return time;
  },
  killCam(allow?: boolean) {
    if (allow !== undefined) killCamAllowed = allow;
    return killCam;
  },
  lastShot() {
    return shot && { count: shot.count, above: shot.above, weak: shot.weak, slowmo: shot.slowmo, standing: shot.standing };
  },
  coins(n: number) {
    saveData.coins = n;
    updateHud();
  },
  /** Fire at a world point, as if the player tapped it. */
  shootAt(x: number, y: number, z: number) {
    aim.target.set(x, y, z);
    const s = solveAim(aim.target);
    gun.yaw = gun.targetYaw = s.yaw;
    gun.pitch = gun.targetPitch = s.pitch;
    cooldown = 0;
    fire();
  },
  state() {
    return {
      phase,
      ammo,
      balls: balls.length,
      coins: saveData.coins,
      blocks: blocks.map((b) => {
        const p = b.body.translation();
        return { x: p.x, y: p.y, z: p.z, kind: b.kind as string };
      }),
      plates: plates
        .filter((p) => p.attached)
        .map((p) => {
          const t = p.body.translation();
          return { x: t.x, y: t.y, z: t.z };
        }),
      ballPos: balls.map((b) => { const t = b.body.translation(); const v = ballVel(b); return [t.x, t.y, t.z, v.length()].map((n) => +n.toFixed(2)); }),
      starSpin: starRigs.length ? starRigs[0].parts[0].body.angvel().z : 0,
      steel: steels
        .filter((st) => !st.down)
        .map((st) => {
          const t = st.body.translation();
          // A spinner's target spot is the middle of its big paddle.
          const y = steelAimPoint(st).y;
          return { x: t.x, y, by: t.y, sc: st.scale, z: t.z, size: st.size, far: st.far, hits: st.hits, spin: st.spin ? +st.spin.theta.toFixed(2) : undefined };
        }),
    };
  },
  wake: wakeAll,
  camera,
  framingInfo,
  /** Each live target's screen spot (-1..1), and whether scenery stands between it and the camera. */
  sightLines() {
    const ray = new THREE.Raycaster();
    const own = new Set<THREE.Object3D>();
    for (const b of blocks) b.mesh.traverse((o) => own.add(o));
    for (const st of steels) st.mesh.traverse((o) => own.add(o));
    const out: { kind: string; ndc: [number, number]; box: number[]; at: number[]; hidden: string | null; far: boolean }[] = [];
    const items = [
      ...blocks.filter((b) => !b.dead && isTarget(b)).map((b) => ({ kind: b.kind as string, mesh: b.mesh as THREE.Object3D, far: false })),
      ...steels.filter((st) => !st.down).map((st) => ({ kind: 'steel', mesh: st.mesh as THREE.Object3D, far: !!st.far })),
    ];
    for (const it of items) {
      const bb = new THREE.Box3().setFromObject(it.mesh);
      const c = bb.getCenter(new THREE.Vector3());
      const p = c.clone().project(camera);
      const box = [9, 9, -9, -9];
      for (let i = 0; i < 8; i++) {
        const q = new THREE.Vector3(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).project(camera);
        box[0] = Math.min(box[0], q.x); box[1] = Math.min(box[1], q.y); box[2] = Math.max(box[2], q.x); box[3] = Math.max(box[3], q.y);
      }
      const dir = c.clone().sub(camera.position);
      const dist = dir.length();
      ray.set(camera.position, dir.normalize());
      ray.far = dist - 0.3;
      ray.camera = camera;
      let hidden: string | null = null;
      for (const h of ray.intersectObjects(scene.children, true)) {
        if (own.has(h.object) || !(h.object as THREE.Mesh).isMesh) continue;
        let shown = true;
        h.object.traverseAncestors((a) => (shown &&= a.visible));
        if (!shown || !h.object.visible) continue;
        let o: THREE.Object3D | null = h.object;
        let name = '';
        while (o && !name) { name = o.name; o = o.parent; }
        const m = (h.object as THREE.Mesh).material as THREE.MeshStandardMaterial;
        const g = (h.object as THREE.Mesh).geometry;
        hidden = (name || g?.type || 'mesh') + ' #' + (m?.color?.getHexString?.() ?? '?') + ' at ' + h.point.toArray().map((n) => n.toFixed(1)).join(',') + ' @' + h.distance.toFixed(1) + '/' + dist.toFixed(1);
        break;
      }
      out.push({ kind: it.kind, ndc: [+p.x.toFixed(3), +p.y.toFixed(3)], box: box.map((n) => +n.toFixed(3)), at: c.toArray().map((n) => +n.toFixed(2)), hidden, far: it.far });
    }
    return out;
  },
  /** Highest rock top and where rounds leave the muzzle, once the camera has settled. */
  heights() {
    return { top: Math.max(...rubbleTops.map((t) => t.y)), muzzle: gunMuzzle().y };
  },
  /** Blocks with nothing under them (floating), as [kind, x, y, z, gap]. */
  hovering() {
    const out: [string, number, number, number, number][] = [];
    for (const b of blocks) {
      if (b.dead) continue;
      const box = new THREE.Box3().setFromObject(b.mesh);
      const c = box.getCenter(new THREE.Vector3());
      const hx = (box.max.x - box.min.x) * 0.3;
      const hz = (box.max.z - box.min.z) * 0.3;
      let best = Infinity;
      for (const [dx, dz] of [[0, 0], [0, hz], [0, -hz], [hx, hz], [-hx, hz], [hx, -hz], [-hx, -hz]]) {
        const ray = new RAPIER.Ray({ x: c.x + dx, y: box.min.y + 0.02, z: c.z + dz }, { x: 0, y: -1, z: 0 });
        const hit = world.castRay(ray, 3, true, undefined, undefined, undefined, b.body);
        if (hit) best = Math.min(best, hit.timeOfImpact - 0.02);
      }
      if (best > 0.12) out.push([b.kind as string, +c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2), +best.toFixed(2)]);
    }
    return out;
  },
  /** Where the muzzle sits on screen, -1..1 each way. */
  muzzleNdc() {
    const m = gunMuzzle();
    const p = m.clone().project(camera);
    const tip = new THREE.Vector3(0, 0, -0.5);
    (gunRig.body as THREE.Object3D).updateWorldMatrix(true, false);
    gunRig.body.localToWorld(tip);
    const tp = tip.clone().project(camera);
    return { tipNdc: [+tp.x.toFixed(3), +tp.y.toFixed(3)], tip: tip.toArray().map((n) => +n.toFixed(3)), world: m.toArray().map((n) => +n.toFixed(3)), cam: camera.position.toArray().map((n) => +n.toFixed(3)), ndc: [+p.x.toFixed(3), +p.y.toFixed(3)] };
  },
  /** Play a level made up on the spot (for testing designs). Pass null to go back. */
  custom(def: LevelDef | null) {
    testLevel = def;
    startLevel();
  },
  scope(on = true, zoom?: number) {
    if (zoom !== undefined) setZoom(zoom);
    if (on) openScope();
    else closeScope();
  },
  /** Point the scope at a spot, held over for a distance in yards (0 = hold dead on). */
  scopeHold(x: number, y: number, z: number, yards = 0) {
    const p = new THREE.Vector3(x, y, z);
    const eye = scopeSight().eye;
    const d = Math.hypot(p.x - eye.x, p.z - eye.z);
    p.y += Math.tan(yards ? holdAngle(yards) : 0) * d;
    scopeOpen(p);
  },
  /** For each long range target: what the line of sight from the scope runs into first. */
  losCheck() {
    const eye = scopeSight().eye;
    return farUp().map((st) => {
      const tp = steelAimPoint(st);
      const d = tp.clone().sub(eye);
      const len = d.length();
      d.normalize();
      const hit = world.castRay(new RAPIER.Ray(eye, d), len + 1, true);
      const c = hit?.collider;
      const ok = !!c && steelByCollider.get(c.handle) === st;
      const at = hit ? eye.clone().addScaledVector(d, hit.timeOfImpact) : null;
      return { yd: Math.round(Math.hypot(tp.x - GUN_PIVOT.x, tp.z - GUN_PIVOT.z) / YARD), x: tp.x, ok, blockedAt: ok || !at ? null : [at.x, at.y, at.z].map((n) => +n.toFixed(1)) };
    });
  },
  /** Meters to aim upwind of a target at `yards` for the wind blowing right now. */
  windHold(yards: number, dist: number) {
    return -Math.tan(driftAngle(yards, wind / MPH)) * dist;
  },
  setWind(mph: number) {
    windBase = mph * MPH;
  },
  wind() {
    return +(wind / MPH).toFixed(1);
  },
  holds() {
    return [100, 200, 300, 400, 500, 600].map((y) => +(holdAngle(y) * 1000).toFixed(2));
  },
  aimPoint() {
    if (scopeMode) scopeAim();
    return { x: aim.target.x, y: aim.target.y, z: aim.target.z };
  },
  scopeFire() {
    scopeAim();
    gun.yaw = gun.targetYaw;
    gun.pitch = gun.targetPitch;
    cooldown = 0;
    fire();
  },
};
