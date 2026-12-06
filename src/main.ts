import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import './style.css';
import { sfx, setSoundEnabled, unlockAudio } from './audio';
import { getLevel, type Structure } from './levels';
import {
  BARREL_LEN,
  BLOCK_COLORS,
  GUN_PIVOT,
  ROCK_TOP,
  ROCK_Z,
  type BlockKind,
  addShake,
  burst,
  camera,
  clearEffects,
  confetti,
  disposeMesh,
  fireball,
  makeBallMesh,
  makeBlockMesh,
  roofPoints,
  addLights,
  addWreath,
  addStarTopper,
  pick,
  poseGun,
  render,
  resize,
  setRock,
  makeStarMesh,
  makeStarPost,
  makePlateMesh,
  STAR_ARMS,
  STAR_ARM_LEN,
  PLATE_R,
  updateCamera,
  updateEffects,
} from './scene';
import { type BoosterId, load, save } from './storage';
import { BUILD_ID, latestBuild, reloadInto } from './update';

// ---------------------------------------------------------------- tuning

const GRAVITY = 20;
const BALL_SPEED = 48;
const BALL_R = 0.28;
const MEGA_R = 0.55;
// Just enough to swallow a double-registered tap; you can fire as fast as you tap.
const FIRE_COOLDOWN = 0.04;
const RAPID_COOLDOWN = 0.07;
const RAPID_TIME = 6;
const BOOSTER_PRICE = 40;
const AMMO_PRICE = 30;
const STEP = 1 / 60;
const BLOCK = 0.96;
const PLANK_T = 0.25;

interface Props {
  density: number;
  friction: number;
  restitution: number;
}
const PROPS: Record<BlockKind, Props> = {
  crate: { density: 1, friction: 0.5, restitution: 0.05 },
  plank: { density: 0.8, friction: 0.6, restitution: 0.02 },
  stone: { density: 1.8, friction: 0.6, restitution: 0.02 },
  glass: { density: 0.6, friction: 0.35, restitution: 0.1 },
  barrel: { density: 0.9, friction: 0.45, restitution: 0.1 },
  tnt: { density: 1, friction: 0.5, restitution: 0.05 },
  pillar: { density: 1.2, friction: 0.6, restitution: 0.02 },
  snowball: { density: 0.7, friction: 0.8, restitution: 0.15 },
  roof: { density: 0.9, friction: 0.6, restitution: 0.02 },
  // Building pieces are thin, so they're dense: a cannonball shouldn't outweigh a skyscraper.
  stud: { density: 4, friction: 0.8, restitution: 0.02 },
  drywall: { density: 3, friction: 0.6, restitution: 0.02 },
  slab: { density: 6, friction: 0.8, restitution: 0.02 },
  column: { density: 9, friction: 0.8, restitution: 0.02 },
  steel: { density: 11, friction: 0.8, restitution: 0.02 },
  window: { density: 3, friction: 0.4, restitution: 0.05 },
  shingle: { density: 2, friction: 0.6, restitution: 0.02 },
};
// Pieces that break apart when a ball hits them.
const BREAKS: Partial<Record<BlockKind, { impact: number; how: 'shatter' | 'poof' }>> = {
  glass: { impact: 4.5, how: 'shatter' },
  window: { impact: 4.5, how: 'shatter' },
  snowball: { impact: 6, how: 'poof' },
  drywall: { impact: 6, how: 'poof' },
};
// Building kit pieces come in big numbers, so they pay a coin every fifth piece.
const KIT = new Set<BlockKind>(['stud', 'drywall', 'slab', 'column', 'steel', 'window', 'shingle']);
// Anything knocked over, dropped or shoved this far crumbles away after a moment.
const COLLAPSE_TIME = 0.35;

const KIND_BY_CHAR: Record<string, BlockKind> = { C: 'crate', S: 'stone', G: 'glass', B: 'barrel', T: 'tnt', O: 'snowball' };
const PILLAR_D = 0.5;
const ROOF_H = 0.62;

// ---------------------------------------------------------------- state

interface Block {
  body: RAPIER.RigidBody;
  mesh: THREE.Mesh;
  kind: BlockKind;
  dead: boolean;
  prevSpeed: number;
  spawn: THREE.Vector3;
  /** Seconds since it started collapsing, or -1 while it still stands. */
  collapse: number;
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

let world: RAPIER.World;
let events: RAPIER.EventQueue;
let rockBody: RAPIER.RigidBody | null = null;

let phase: Phase = 'loading';
let levelIndex = saveData.level;
let ammo = 0;
let startAmmo = 0;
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
let starRig: { anchor: RAPIER.RigidBody; body: RAPIER.RigidBody; mesh: THREE.Object3D; post: THREE.Object3D } | null =
  null;
let plates: Plate[] = [];
const plateByCollider = new Map<number, Plate>();
const STAR_GROUP = (0x0004 << 16) | 0xfffb; // star parts never collide with each other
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

function addBlock(kind: BlockKind, x: number, y: number, z: number, w: number, h: number, d: number) {
  const p = PROPS[kind];
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setSleeping(true).setAngularDamping(0.3),
  );
  const shape =
    kind === 'barrel' || kind === 'pillar'
      ? RAPIER.ColliderDesc.cylinder(h / 2, w / 2)
      : kind === 'snowball'
        ? RAPIER.ColliderDesc.ball(w / 2)
        : kind === 'roof'
          ? RAPIER.ColliderDesc.convexHull(roofPoints(w, h, d))!
          : RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2);
  shape.setDensity(p.density).setFriction(p.friction).setRestitution(p.restitution);
  if (kind === 'tnt' || BREAKS[kind]) shape.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
  const collider = world.createCollider(shape, body);
  const mesh = makeBlockMesh(kind, w, h, d);
  mesh.position.set(x, y, z);
  const b: Block = { body, mesh, kind, dead: false, prevSpeed: 0, spawn: new THREE.Vector3(x, y, z), collapse: -1 };
  blocks.push(b);
  blockByCollider.set(collider.handle, b);
  return b;
}

// ---------------------------------------------------------------- building kit

const STUD_W = 0.1;
const STUD_D = 0.18;
const PLATE_T = 0.08;
const DRY_T = 0.05;
const GAP = 0.006;

/** Glue two pieces together where they are now (both still unrotated). Removing
 *  either piece removes the glue, so shooting a stud or column frees what hung on it. */
function weld(a: Block, b: Block) {
  const half = b.spawn.clone().sub(a.spawn).multiplyScalar(0.5);
  const id = { x: 0, y: 0, z: 0, w: 1 };
  world.createImpulseJoint(
    RAPIER.JointData.fixed({ x: half.x, y: half.y, z: half.z }, id, { x: -half.x, y: -half.y, z: -half.z }, id),
    a.body,
    b.body,
    true,
  );
}

/** A stud wall with drywall sheets on one face. axis 'x' runs left to right,
 *  'z' front to back; (cx, cz) is the line through the studs' centres. */
function buildWall(
  axis: 'x' | 'z',
  cx: number,
  cz: number,
  len: number,
  h: number,
  y0: number,
  face: number,
  opts: { window?: boolean; wreath?: boolean } = {},
) {
  const at = (t: number, across = 0): [number, number] => (axis === 'x' ? [cx + t, cz + across] : [cx + across, cz + t]);
  const dims = (along: number, across: number): [number, number] => (axis === 'x' ? [along, across] : [across, along]);
  const studH = h - PLATE_T - GAP;
  const n = Math.max(1, Math.round((len - STUD_W) / 0.5));
  const studs: { t: number; b: Block }[] = [];
  for (let i = 0; i <= n; i++) {
    const t = -len / 2 + STUD_W / 2 + ((len - STUD_W) * i) / n;
    const [x, z] = at(t);
    const [w, d] = dims(STUD_W, STUD_D);
    studs.push({ t, b: addBlock('stud', x, y0 + studH / 2 + GAP, z, w, studH, d) });
  }
  const [px, pz] = at(0);
  const [pw, pd] = dims(len, STUD_D);
  const plate = addBlock('stud', px, y0 + studH + GAP * 2 + PLATE_T / 2, pz, pw, PLATE_T, pd);

  const sheets = Math.max(1, Math.round(len));
  const sw = len / sheets;
  const off = face * (STUD_D / 2 + DRY_T / 2 + GAP);
  for (let i = 0; i < sheets; i++) {
    const [x, z] = at(-len / 2 + sw * (i + 0.5), off);
    const [w, d] = dims(sw - GAP * 2, DRY_T);
    const win = !!opts.window && sheets >= 3 && i === Math.floor(sheets / 2);
    const b = addBlock(win ? 'window' : 'drywall', x, y0 + h / 2 + GAP, z, w, h, d);
    // Screwed to every stud behind it and to the top plate.
    const lo = -len / 2 + sw * i - 0.01;
    const hi = lo + sw + 0.02;
    for (const st of studs) if (st.t >= lo && st.t <= hi) weld(b, st.b);
    weld(b, plate);
    if (opts.wreath && i === 0 && axis === 'x') addWreath(b.mesh, face * (DRY_T / 2 + 0.06));
  }
}

/** A one-storey house: four stud walls, a ceiling and a tile roof with lights. */
function buildHouse(cx: number, W: number, D: number) {
  const H = 1.5;
  const y0 = ROCK_TOP;
  buildWall('x', cx, ROCK_Z + D / 2 - STUD_D / 2, W, H, y0, 1, { window: true, wreath: true });
  buildWall('x', cx, ROCK_Z - D / 2 + STUD_D / 2, W, H, y0, -1);
  const sideLen = D - STUD_D * 2 - 0.03;
  buildWall('z', cx - W / 2 + STUD_D / 2, ROCK_Z, sideLen, H, y0, -1);
  buildWall('z', cx + W / 2 - STUD_D / 2, ROCK_Z, sideLen, H, y0, 1);
  const slabY = y0 + H + GAP * 3 + 0.05;
  addBlock('slab', cx, slabY, ROCK_Z, W, 0.1, D);
  const rw = W + 0.3;
  const rh = 0.85;
  const rd = D + 0.3;
  const roof = addBlock('shingle', cx, slabY + 0.05 + rh / 2 + GAP, ROCK_Z, rw, rh, rd);
  addLights(roof.mesh, -rw / 2 + 0.1, rw / 2 - 0.1, -rh / 2 + 0.02, rd / 2 + 0.04);
}

/** An office block or a skyscraper: columns, glass between them, a concrete slab per floor. */
function buildHighRise(cx: number, W: number, D: number, floors: number, tower: boolean) {
  const fh = tower ? 0.95 : 1.0;
  const colS = tower ? 0.2 : 0.24;
  const slabT = 0.12;
  const kind: BlockKind = tower ? 'steel' : 'column';
  const xs = [-W / 2 + colS / 2, W / 2 - colS / 2];
  if (W >= 2.6) xs.splice(1, 0, 0);
  const zs = [ROCK_Z - D / 2 + colS / 2, ROCK_Z + D / 2 - colS / 2];
  let y = ROCK_TOP;
  let top: Block | null = null;
  for (let f = 0; f < floors; f++) {
    const col = xs.map((x) => zs.map((z) => addBlock(kind, cx + x, y + fh / 2 + GAP, z, colS, fh, colS)));
    // Glass is fixed into the columns either side of it.
    for (let i = 0; i + 1 < xs.length; i++) {
      const w = xs[i + 1] - xs[i] - colS - GAP * 2;
      zs.forEach((z, j) => {
        const pane = addBlock('window', cx + (xs[i] + xs[i + 1]) / 2, y + fh / 2 + GAP, z, w, fh - 0.03, 0.05);
        weld(pane, col[i][j]);
        weld(pane, col[i + 1][j]);
      });
    }
    if (tower) {
      const d = D - colS * 2 - GAP * 2;
      for (const i of [0, xs.length - 1]) {
        const pane = addBlock('window', cx + xs[i], y + fh / 2 + GAP, ROCK_Z, 0.05, fh - 0.03, d);
        weld(pane, col[i][0]);
        weld(pane, col[i][1]);
      }
    }
    y += fh + GAP * 2;
    top = addBlock('slab', cx, y + slabT / 2, ROCK_Z, W, slabT, D);
    y += slabT + GAP;
  }
  if (top) addLights(top.mesh, -W / 2 + 0.05, W / 2 - 0.05, -slabT / 2 - 0.04, D / 2 + 0.04);
  if (tower) {
    const spire = addBlock('steel', cx, y + 0.5 + GAP, ROCK_Z, 0.12, 1, 0.12);
    addStarTopper(spire.mesh, 0.5);
  } else {
    // Presents waiting on the roof
    for (const x of [-W / 4, W / 4]) addBlock('crate', cx + x, y + 0.3 + GAP, ROCK_Z, 0.6, 0.6, 0.6);
  }
}

function buildStructure(st: Structure) {
  if (st.type === 'house') buildHouse(st.x, st.w, st.d);
  else if (st.type === 'wall') buildWall('x', st.x, ROCK_Z, st.w, st.h, ROCK_TOP, 1);
  else buildHighRise(st.x, st.w, st.d, st.floors, st.type === 'tower');
}

function clearWorld() {
  for (const b of blocks) {
    world.removeRigidBody(b.body);
    disposeMesh(b.mesh);
  }
  for (const b of balls) {
    world.removeRigidBody(b.body);
    disposeMesh(b.mesh);
  }
  if (rockBody) world.removeRigidBody(rockBody);
  rockBody = null;
  for (const p of plates) {
    world.removeRigidBody(p.body);
    disposeMesh(p.mesh);
  }
  plates = [];
  plateByCollider.clear();
  if (starRig) {
    world.removeRigidBody(starRig.body);
    world.removeRigidBody(starRig.anchor);
    disposeMesh(starRig.mesh);
    disposeMesh(starRig.post);
    starRig = null;
  }
  blocks = [];
  balls = [];
  blasts = [];
  blockByCollider.clear();
  ballByCollider.clear();
  clearEffects();
}

function buildLevel(index: number) {
  clearWorld();
  const def = getLevel(index);
  const cols = def.rows.length ? Math.max(...def.rows.map((r) => r.length)) : 5;
  const depth = def.depth;
  const rockW = (def.width ?? cols) + 0.3;
  const rockD = depth + 0.3;
  setRock(rockW, rockD);
  rockBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, ROCK_TOP - 0.3, ROCK_Z));
  world.createCollider(RAPIER.ColliderDesc.cuboid(rockW / 2, 0.3, rockD / 2).setFriction(0.5), rockBody);

  const colX = (c: number) => c - (cols - 1) / 2;
  const rowZ = (k: number) => ROCK_Z + k - (depth - 1) / 2;
  // Work out where each row's floor is first, so a pillar knows how tall to be.
  const rows = def.rows.map((r) => r.padEnd(cols, '.'));
  const rowH = rows.map((row) => (/^[=.]+$/.test(row) && row.includes('=') ? PLANK_T : /^[\^.]+$/.test(row) ? ROOF_H : 1));
  const floors: number[] = [];
  let f = ROCK_TOP;
  for (let r = rows.length - 1; r >= 0; r--) {
    floors[r] = f;
    f += rowH[r] + 0.01;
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
      } else if (ch === '^') {
        addBlock('roof', colX(c), floor + ROOF_H / 2 + 0.005, ROCK_Z, BLOCK, ROOF_H, depth - 0.06);
      } else if (ch === '=') {
        let end = c;
        while (end + 1 < cols && row[end + 1] === '=') end++;
        const x = (colX(c) + colX(end)) / 2;
        addBlock('plank', x, floor + PLANK_T / 2 + 0.005, ROCK_Z, end - c + 1 - 0.06, PLANK_T, depth - 0.06);
        c = end;
      } else if (KIND_BY_CHAR[ch]) {
        for (let k = 0; k < depth; k++) {
          addBlock(KIND_BY_CHAR[ch], colX(c), floor + BLOCK / 2 + 0.005, rowZ(k), BLOCK, BLOCK, BLOCK);
        }
      }
    }
  }

  if (def.star) buildStar();
  for (const st of def.structures ?? []) buildStructure(st);

  totalBlocks = blocks.length + plates.length;
  // Bigger towers need more shots: at least one per ~2.6 blocks, plus a cushion,
  // plus extra for heavy adobe.
  const adobe = blocks.filter((b) => b.kind === 'stone').length;
  ammo = def.structures ? def.ammo : Math.max(def.ammo, Math.ceil(totalBlocks * 0.38 + adobe * 0.35 + 4));
  startAmmo = ammo;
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

function zQuat(angle: number) {
  return { x: 0, y: 0, z: Math.sin(angle / 2), w: Math.cos(angle / 2) };
}

function buildStar() {
  const axle = new THREE.Vector3(0, ROCK_TOP + 3.6, ROCK_Z);
  const anchor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(axle.x, axle.y, axle.z));
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(axle.x, axle.y, axle.z).setAngularDamping(0.2).setCanSleep(false),
  );
  const angles = Array.from({ length: STAR_ARMS }, (_, i) => Math.PI / 2 + (i / STAR_ARMS) * Math.PI * 2);
  for (const a of angles) {
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(STAR_ARM_LEN / 2, 0.11, 0.08)
        .setTranslation((Math.cos(a) * STAR_ARM_LEN) / 2, (Math.sin(a) * STAR_ARM_LEN) / 2, 0)
        .setRotation(zQuat(a))
        .setDensity(4)
        .setCollisionGroups(STAR_GROUP),
      body,
    );
  }
  world.createCollider(RAPIER.ColliderDesc.ball(0.35).setDensity(4).setCollisionGroups(STAR_GROUP), body);
  world.createImpulseJoint(
    RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }),
    anchor,
    body,
    true,
  );
  starRig = { anchor, body, mesh: makeStarMesh(), post: makeStarPost(axle) };
  starRig.mesh.position.copy(axle);

  // Plates: heavy discs welded to the arm tips, faces toward the gun.
  const faceCamera = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }; // cylinder axis y -> z
  angles.forEach((a, i) => {
    const local = { x: Math.cos(a) * STAR_ARM_LEN, y: Math.sin(a) * STAR_ARM_LEN, z: 0.14 };
    const pb = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(axle.x + local.x, axle.y + local.y, axle.z + local.z)
        .setCanSleep(false),
    );
    const col = world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.06, PLATE_R)
        .setRotation(faceCamera)
        .setDensity(4)
        .setFriction(0.5)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setCollisionGroups(STAR_GROUP),
      pb,
    );
    const joint = world.createImpulseJoint(
      RAPIER.JointData.fixed(local, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }),
      body,
      pb,
      true,
    );
    const plate: Plate = { body: pb, mesh: makePlateMesh(i), joint, attached: true, age: 0 };
    plates.push(plate);
    plateByCollider.set(col.handle, plate);
  });
}

/** A hit plate breaks off its arm; whatever weight is left decides how the star spins. */
function dropPlate(p: Plate) {
  if (!p.attached) return;
  p.attached = false;
  if (p.joint) world.removeImpulseJoint(p.joint, true);
  p.joint = null;
  cleared++;
  saveData.coins += 1;
  sfx.hit(2);
  sfx.pop();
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
function removeBlock(b: Block, how: 'fell' | 'shatter' | 'boom' | 'poof' | 'crumble') {
  if (b.dead) return;
  b.dead = true;
  const pos = v3(b.body);
  world.removeRigidBody(b.body);
  disposeMesh(b.mesh);
  cleared++;
  const color = (b.mesh.userData.color as string | undefined) ?? BLOCK_COLORS[b.kind];
  const kit = KIT.has(b.kind);
  const bits = how === 'crumble' ? 8 : how === 'shatter' || how === 'poof' ? (kit ? 14 : 22) : 14;
  burst(pos, color, bits, how === 'crumble' ? 3.5 : how === 'shatter' ? 5 : 6, how === 'crumble' ? 0.18 : 0.22);
  if (b.kind === 'crate') burst(pos, '#ffd23f', 6, 5, 0.12);
  // A whole building can come down at once: don't stack fifty pops on top of each other.
  if (how === 'shatter') sfx.glass();
  else if (time - lastPop > 0.06) {
    sfx.pop();
    lastPop = time;
  }
  if (!kit || cleared % 5 === 0) saveData.coins += 1;
  wakeAll();
  updateHud();
  if (b.kind === 'tnt' && how !== 'boom') queueBlast(pos, 0);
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
  for (const b of [...blocks]) {
    if (b.dead) continue;
    const p = v3(b.body);
    const dir = p.clone().sub(pos);
    const d = dir.length();
    if (d > radius) continue;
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
    const k = 1 - d / radius;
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
        } else if (otherBlock) {
          sfx.hit(impact / 10);
        }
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

/** Yaw and pitch that put the low arc through the target, so tapping a block aims at it. */
function solveAim(t: THREE.Vector3) {
  const d0 = t.clone().sub(GUN_PIVOT);
  let yaw = Math.atan2(-d0.x, -d0.z);
  let pitch = Math.atan2(d0.y, Math.hypot(d0.x, d0.z));
  for (let i = 0; i < 3; i++) {
    const m = GUN_PIVOT.clone().addScaledVector(dirFrom(yaw, pitch), BARREL_LEN);
    const dx = t.x - m.x;
    const dz = t.z - m.z;
    const dist = Math.hypot(dx, dz);
    const up = t.y - m.y;
    const v2 = BALL_SPEED * BALL_SPEED;
    const disc = v2 * v2 - GRAVITY * (GRAVITY * dist * dist + 2 * up * v2);
    yaw = Math.atan2(-dx, -dz);
    pitch = disc < 0 ? Math.PI / 4 : Math.atan((v2 - Math.sqrt(disc)) / (GRAVITY * dist));
  }
  return {
    yaw: THREE.MathUtils.clamp(yaw, -0.9, 0.9),
    pitch: THREE.MathUtils.clamp(pitch, -0.3, 1.2),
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

  for (const off of spread) {
    const dir = dirFrom(gun.yaw + off, gun.pitch);
    const r = mega ? MEGA_R : BALL_R;
    const start = GUN_PIVOT.clone().addScaledVector(dir, BARREL_LEN + r);
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(start.x, start.y, start.z)
        .setLinvel(dir.x * BALL_SPEED, dir.y * BALL_SPEED, dir.z * BALL_SPEED)
        .setCcdEnabled(true),
    );
    const collider = world.createCollider(
      RAPIER.ColliderDesc.ball(r)
        .setDensity(mega ? 7 : 5)
        .setRestitution(0.4)
        .setFriction(0.4)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setCollisionGroups((0x0002 << 16) | 0xfffd), // balls never hit each other
      body,
    );
    const ball: Ball = {
      body,
      mesh: makeBallMesh(r, bomb),
      r,
      bomb,
      age: 0,
      slowFor: 0,
      dead: false,
      prevSpeed: BALL_SPEED,
    };
    ball.mesh.position.copy(start);
    balls.push(ball);
    ballByCollider.set(collider.handle, ball);
  }

  if (!rapid && !saveData.kidMode) ammo--;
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

function updateBalls(dt: number) {
  for (const ball of balls) {
    if (ball.dead) continue;
    ball.age += dt;
    const p = ball.body.translation();
    const v = ball.body.linvel();
    const speed = Math.hypot(v.x, v.y, v.z);
    ball.slowFor = speed < 0.6 ? ball.slowFor + dt : 0;
    const onGround = p.y < ball.r + 0.08;
    if (ball.age > 5 || ball.slowFor > 0.6 || onGround || Math.abs(p.x) > 40 || p.z < ROCK_Z - 30) {
      ball.dead = true;
    }
  }
  for (const ball of balls) {
    if (!ball.dead) continue;
    for (const [h, b] of ballByCollider) if (b === ball) ballByCollider.delete(h);
    world.removeRigidBody(ball.body);
    disposeMesh(ball.mesh);
  }
  balls = balls.filter((b) => !b.dead);
}

// ---------------------------------------------------------------- input

const canvas = document.getElementById('game') as HTMLCanvasElement;

function setAimFromPointer(e: PointerEvent) {
  aim.target.copy(
    pick(
      e.clientX,
      e.clientY,
      [...blocks.map((b) => b.mesh), ...plates.filter((p) => p.attached).map((p) => p.mesh)],
    ),
  );
  const s = solveAim(aim.target);
  gun.targetYaw = s.yaw;
  gun.targetPitch = s.pitch;
  gun.look.set((e.clientX / canvas.clientWidth) * 2 - 1, -((e.clientY / canvas.clientHeight) * 2 - 1));
}

canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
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
canvas.addEventListener('pointerup', (e) => endAim(e, true));
canvas.addEventListener('pointercancel', (e) => endAim(e, false));

// Stop iOS from scrolling, zooming or showing the magnifier.
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

// ---------------------------------------------------------------- UI

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const hud = $('hud');
const boostersEl = $('boosters');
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
  levelLabel.textContent = `LEVEL ${levelIndex + 1}`;
  progressFill.style.width = `${totalBlocks ? (cleared / totalBlocks) * 100 : 0}%`;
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

function show(el: HTMLElement, on: boolean) {
  el.classList.toggle('hidden', !on);
  syncModal();
}

// While a menu card is open, everything behind it is inert: no taps, no Tab, and
// screen readers stay inside the card. Topmost first.
function syncModal() {
  const dialogs = ['gate-screen', 'pause-screen', 'win-screen', 'lose-screen'].map((id) => $(id));
  const top = dialogs.find((d) => !d.classList.contains('hidden'));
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

boostersEl.querySelectorAll<HTMLButtonElement>('.booster').forEach((btn) => {
  btn.addEventListener('click', () => {
    unlockAudio();
    if (phase !== 'playing') return;
    const id = btn.dataset.booster as BoosterId;
    if (!saveData.kidMode && saveData.boosters[id] <= 0) {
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

function startLevel() {
  buildLevel(levelIndex);
  phase = 'playing';
  show(hud, true);
  show(boostersEl, true);
  show(titleScreen, false);
  show(pauseScreen, false);
  show(winScreen, false);
  show(loseScreen, false);
  toast(getLevel(levelIndex).star ? 'TEXAS STAR! TOP PLATE FIRST' : `LEVEL ${levelIndex + 1}`);
}

function goHome() {
  save(saveData);
  phase = 'title';
  buildLevel(levelIndex);
  show(hud, false);
  show(boostersEl, false);
  show(pauseScreen, false);
  show(winScreen, false);
  show(loseScreen, false);
  show(titleScreen, true);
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
    unlockAudio();
    sfx.click();
    fn();
  });
}

onButton('play-btn', () => phase === 'title' && startLevel());
onButton('pause-btn', pause);
onButton('resume-btn', resume);
onButton('restart-btn', startLevel);
onButton('home-btn', goHome);
onButton('next-btn', startLevel);
onButton('replay-btn', () => {
  levelIndex = Math.max(0, levelIndex - 1);
  startLevel();
});
onButton('retry-btn', startLevel);
onButton('sound-btn', () => {
  saveData.sound = !saveData.sound;
  setSoundEnabled(saveData.sound);
  soundBtn.textContent = `SOUND: ${saveData.sound ? 'ON' : 'OFF'}`;
  save(saveData);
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
  kidBtn.textContent = `KID MODE: ${saveData.kidMode ? 'ON' : 'OFF'}`;
  $('title-kid-btn').textContent = kidBtn.textContent;
  show($('kid-badge'), saveData.kidMode);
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

function toggleKidMode() {
  if (saveData.kidMode) {
    openGate();
    return;
  }
  saveData.kidMode = true;
  // Kid mode never runs dry, so a level in progress gets its ammo back too.
  ammo = Math.max(ammo, startAmmo);
  save(saveData);
  refreshKidMode();
}
onButton('kid-btn', toggleKidMode);
onButton('title-kid-btn', toggleKidMode);

function checkGate() {
  if (Number(gateInput.value.trim()) === gateAnswer) {
    saveData.kidMode = false;
    save(saveData);
    closeGate();
    refreshKidMode();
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
  phase = 'won';
  const ratio = ammo / startAmmo;
  const stars = ratio >= 0.45 ? 3 : ratio >= 0.2 ? 2 : 1;
  // Kid mode always has full ammo, so it gets a flat reward instead of a bonus.
  const reward = saveData.kidMode ? 10 : 10 + ammo * 2 + (stars === 3 ? 10 : 0);
  saveData.coins += reward;
  levelIndex++;
  saveData.level = levelIndex;
  save(saveData);
  $('reward-amount').textContent = `+${reward}`;
  $('stars')
    .querySelectorAll('span')
    .forEach((s, i) => s.classList.toggle('on', i < stars));
  $('stars').setAttribute('aria-label', `${stars} star${stars === 1 ? '' : 's'}`);
  show(winScreen, true);
  updateHud();
}

function lose() {
  phase = 'lost';
  sfx.lose();
  const left = blocks.filter((b) => !b.dead).length;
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

function physicsStep() {
  // Blocks removed in an earlier sub-step this frame are still listed; their bodies are gone.
  blocks = blocks.filter((b) => !b.dead);
  for (const b of blocks) {
    if (b.body.isSleeping()) {
      b.prevSpeed = 0;
      continue;
    }
    const v = b.body.linvel();
    b.prevSpeed = Math.hypot(v.x, v.y, v.z);
  }
  for (const b of balls) {
    if (b.dead) continue;
    const v = b.body.linvel();
    b.prevSpeed = Math.hypot(v.x, v.y, v.z);
  }
  world.step(events);
  handleCollisions();
}

function step(dt: number) {
  time += dt;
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

    // Anything that drops off the rock is cleared
    for (const b of blocks) {
      if (b.dead) continue;
      const p = b.body.translation();
      if (p.y < ROCK_TOP - 1.2 || Math.abs(p.x) > 30 || Math.abs(p.z - ROCK_Z) > 30) {
        removeBlock(b, 'fell');
        continue;
      }
      // Knocked over, dropped or shoved off its spot: it's collapsing, so it crumbles away.
      if (b.collapse < 0) {
        if (b.body.isSleeping()) continue;
        const q = b.body.rotation();
        const upY = 1 - 2 * (q.x * q.x + q.z * q.z);
        const tipped = b.kind !== 'snowball' && upY < 0.8;
        const dropped = b.spawn.y - p.y > 0.45;
        const moved = Math.hypot(p.x - b.spawn.x, p.z - b.spawn.z) > 0.9;
        if (tipped || dropped || moved) b.collapse = 0;
      } else {
        b.collapse += dt;
        if (b.collapse > COLLAPSE_TIME) removeBlock(b, 'crumble');
      }
    }
    blocks = blocks.filter((b) => !b.dead);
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

    if (blocks.length === 0 && platesLeft() === 0 && winTimer < 0) {
      winTimer = 1.2;
      sfx.win();
      confetti();
      toast('SLEIGHED IT!');
    }
    if (winTimer >= 0) {
      winTimer -= dt;
      if (winTimer <= 0) win();
    } else if (ammo <= 0 && !rapidNow && balls.length === 0 && blasts.length === 0) {
      // Out of ammo: give the tower a moment to topple before calling it.
      loseWait += dt;
      const moving = blocks.some((b) => {
        if (b.body.isSleeping()) return false;
        const v = b.body.linvel();
        return Math.hypot(v.x, v.y, v.z) > 0.25;
      });
      const av = starRig?.body.angvel();
      const spinning = !!av && Math.hypot(av.x, av.y, av.z) > 0.3;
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
  poseGun(gun.yaw, gun.pitch, gun.recoil, gun.blink, gun.look, gun.tint);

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
  if (starRig) {
    const t = starRig.body.translation();
    const r = starRig.body.rotation();
    starRig.mesh.position.set(t.x, t.y, t.z);
    starRig.mesh.quaternion.set(r.x, r.y, r.z, r.w);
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
    if (b.collapse >= 0) b.mesh.scale.setScalar(1 - 0.5 * Math.min(1, b.collapse / COLLAPSE_TIME));
  }
  for (const b of balls) {
    const t = b.body.translation();
    const r = b.body.rotation();
    b.mesh.position.set(t.x, t.y, t.z);
    b.mesh.quaternion.set(r.x, r.y, r.z, r.w);
  }

  updateEffects(dt, time);
  updateCamera(dt);
}

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  render();
  requestAnimationFrame(frame);
}

async function boot() {
  await RAPIER.init();
  world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  // Extra solver passes keep tall buildings from sagging under their own weight.
  world.numSolverIterations = 8;
  world.timestep = STEP;
  world.numSolverIterations = 8;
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

// Handy for testing in the console: shootyGun.level(5)
(window as unknown as { shootyGun: object }).shootyGun = {
  level(n: number) {
    levelIndex = Math.max(0, n - 1);
    startLevel();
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
      starSpin: starRig ? starRig.body.angvel().z : 0,
    };
  },
  wake: wakeAll,
  camera,
};
