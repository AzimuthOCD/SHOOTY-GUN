import Matter from 'matter-js';
import './style.css';
import { sfx, setSoundEnabled, unlockAudio } from './audio';
import { getLevel } from './levels';
import {
  BALL_COLORS,
  BARREL_LEN,
  BLOCK_COLORS,
  BOX_H,
  BOX_W,
  CELL,
  GROUND_Y,
  GUN_X,
  GUN_Y,
  ISLAND_TOP,
  ISLAND_X,
  PLANK_H,
  type BlockKind,
  type GunState,
  type Particle,
  drawAimDots,
  drawBackground,
  drawBall,
  drawBlock,
  drawClouds,
  drawGun,
  drawIsland,
  drawParticles,
} from './render';
import { type BoosterId, load, save } from './storage';

const { Engine, Composite, Bodies, Body, Events, Sleeping } = Matter;

// ---------------------------------------------------------------- tuning

const BALL_SPEED = 26; // px per 16.7ms step
const GRAVITY_STEP = 0.001 * (1000 / 60) ** 2; // matches Matter's default gravity, px/step^2
const BALL_R = 15;
const MEGA_R = 28;
const FIRE_COOLDOWN = 0.28;
const RAPID_COOLDOWN = 0.12;
const RAPID_TIME = 6;
const BOOSTER_PRICE = 40;
const AMMO_PRICE = 30;
const PHYSICS_DT = 1000 / 120;
const MIN_AIM = -1.35;
const MAX_AIM = 0.35;

// ---------------------------------------------------------------- state

interface Block {
  body: Matter.Body;
  kind: BlockKind;
  w: number;
  h: number;
  flash: number;
  dead: boolean;
}

interface Ball {
  body: Matter.Body;
  r: number;
  color: string;
  bomb: boolean;
  age: number;
  slowFor: number;
  dead: boolean;
}

interface PendingBlast {
  x: number;
  y: number;
  delay: number;
  radius: number;
  power: number;
}

type Phase = 'title' | 'playing' | 'paused' | 'won' | 'lost';

const saveData = load();
setSoundEnabled(saveData.sound);

const engine = Engine.create({ enableSleeping: true });
engine.gravity.y = 1;
engine.positionIterations = 10;
engine.velocityIterations = 8;

let phase: Phase = 'title';
let levelIndex = saveData.level;
let ammo = 0;
let startAmmo = 0;
let blocks: Block[] = [];
let balls: Ball[] = [];
let particles: Particle[] = [];
let blasts: PendingBlast[] = [];
let totalBlocks = 0;
let cleared = 0;
let islandWidth = 300;
let islandBody: Matter.Body | null = null;
let pendingBooster: BoosterId | null = null;
let rapidUntil = 0;
let cooldown = 0;
let loseWait = 0;
let loseSettled = 0;
let winTimer = -1;
let shake = 0;
let time = 0;
let blinkTimer = 3;

const blockById = new Map<number, Block>();
const ballById = new Map<number, Ball>();

const gun: GunState = { angle: -0.35, recoil: 0, blink: 0, look: 0, charged: null };

const aim = {
  active: false,
  pointerId: -1,
  tx: 0,
  ty: 0,
};

// ---------------------------------------------------------------- canvas + camera

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const view = { w: BOX_W, h: BOX_H, scale: 1, px: 1, offX: 0, offY: 0, dpr: 1 };

function resize() {
  const cw = window.innerWidth;
  const ch = window.innerHeight;
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.scale = Math.min(cw / BOX_W, ch / BOX_H);
  view.w = cw / view.scale;
  view.h = ch / view.scale;
  view.px = view.scale * view.dpr;
  // Centre horizontally, sit the box on the bottom so extra space becomes sky.
  view.offX = (view.w - BOX_W) / 2;
  view.offY = view.h - BOX_H;
  canvas.width = Math.round(cw * view.dpr);
  canvas.height = Math.round(ch * view.dpr);
  canvas.style.width = `${cw}px`;
  canvas.style.height = `${ch}px`;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));
resize();

function screenToWorld(clientX: number, clientY: number) {
  return {
    x: clientX / view.scale - view.offX,
    y: clientY / view.scale - view.offY,
  };
}

// ---------------------------------------------------------------- world setup

const ground = Bodies.rectangle(BOX_W / 2, GROUND_Y + 60, 6000, 120, {
  isStatic: true,
  friction: 0.9,
  label: 'ground',
});
Composite.add(engine.world, ground);

const BLOCK_PROPS: Record<BlockKind, Matter.IBodyDefinition> = {
  crate: { density: 0.0015, friction: 0.45, restitution: 0.05 },
  plank: { density: 0.0012, friction: 0.7, restitution: 0.02 },
  stone: { density: 0.004, friction: 0.6, restitution: 0.02 },
  glass: { density: 0.0009, friction: 0.3, restitution: 0.1 },
  barrel: { density: 0.002, friction: 0.4, restitution: 0.15, frictionAir: 0.004 },
  tnt: { density: 0.0015, friction: 0.45, restitution: 0.05 },
};

const KIND_BY_CHAR: Record<string, BlockKind> = {
  C: 'crate',
  S: 'stone',
  G: 'glass',
  B: 'barrel',
  T: 'tnt',
};

function addBlock(kind: BlockKind, x: number, y: number, w: number, h: number) {
  const opts = { ...BLOCK_PROPS[kind], label: 'block' };
  const body =
    kind === 'barrel'
      ? Bodies.circle(x, y, w / 2, opts)
      : Bodies.rectangle(x, y, w, h, { ...opts, chamfer: { radius: 3 } });
  Sleeping.set(body, true); // towers stay put until something hits them
  const b: Block = { body, kind, w, h, flash: 0, dead: false };
  blocks.push(b);
  blockById.set(body.id, b);
  Composite.add(engine.world, body);
}

function clearWorld() {
  for (const b of blocks) Composite.remove(engine.world, b.body);
  for (const b of balls) Composite.remove(engine.world, b.body);
  if (islandBody) Composite.remove(engine.world, islandBody);
  blocks = [];
  balls = [];
  blasts = [];
  particles = [];
  blockById.clear();
  ballById.clear();
}

function buildLevel(index: number) {
  clearWorld();
  const def = getLevel(index);
  const cols = Math.max(...def.rows.map((r) => r.length));
  islandWidth = cols * CELL + 24;
  islandBody = Bodies.rectangle(ISLAND_X, ISLAND_TOP + 15, islandWidth, 30, {
    isStatic: true,
    friction: 0.45,
    label: 'island',
    chamfer: { radius: 10 },
  });
  Composite.add(engine.world, islandBody);

  const colX = (c: number) => ISLAND_X + (c - (cols - 1) / 2) * CELL;
  let floor = ISLAND_TOP;
  for (let r = def.rows.length - 1; r >= 0; r--) {
    const row = def.rows[r].padEnd(cols, '.');
    const plankRow = /^[=.]+$/.test(row) && row.includes('=');
    const rowH = plankRow ? PLANK_H : CELL;
    for (let c = 0; c < cols; c++) {
      const ch = row[c];
      if (ch === '=') {
        let end = c;
        while (end + 1 < cols && row[end + 1] === '=') end++;
        const x = (colX(c) + colX(end)) / 2;
        addBlock('plank', x, floor - rowH / 2, (end - c + 1) * CELL - 4, PLANK_H);
        c = end;
      } else if (KIND_BY_CHAR[ch]) {
        const size = CELL - 2;
        addBlock(KIND_BY_CHAR[ch], colX(c), floor - size / 2, size, size);
      }
    }
    floor -= rowH + 0.5;
  }

  ammo = def.ammo;
  startAmmo = def.ammo;
  totalBlocks = blocks.length;
  cleared = 0;
  pendingBooster = null;
  rapidUntil = 0;
  cooldown = 0;
  loseWait = 0;
  loseSettled = 0;
  winTimer = -1;
  gun.charged = null;
  updateHud();
}

function wakeAll() {
  for (const b of blocks) if (!b.dead) Sleeping.set(b.body, false);
}

// ---------------------------------------------------------------- particles

function spawn(p: Partial<Particle> & { x: number; y: number }) {
  particles.push({
    vx: 0,
    vy: 0,
    life: 1,
    maxLife: 1,
    size: 10,
    color: '#fff',
    rot: 0,
    vr: 0,
    shape: 'square',
    ...p,
  });
}

function burstAt(x: number, y: number, color: string, count: number, speed = 380) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.3 + Math.random() * 0.7);
    const life = 0.5 + Math.random() * 0.5;
    spawn({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 200,
      life,
      maxLife: life,
      size: 6 + Math.random() * 9,
      color,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 14,
    });
  }
}

function popText(x: number, y: number, text: string, color = '#ffe066', size = 30) {
  spawn({ x, y, vy: -90, life: 0.9, maxLife: 0.9, size, color, shape: 'text', text });
}

function confetti() {
  for (let i = 0; i < 120; i++) {
    const life = 1.5 + Math.random() * 1.5;
    spawn({
      x: Math.random() * BOX_W,
      y: -view.offY - 20 - Math.random() * 200,
      vx: (Math.random() - 0.5) * 120,
      vy: 100 + Math.random() * 200,
      life,
      maxLife: life,
      size: 8 + Math.random() * 8,
      color: BALL_COLORS[i % BALL_COLORS.length],
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 10,
    });
  }
}

function updateParticles(dt: number) {
  for (const p of particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    if (p.shape === 'square') p.vy += 1100 * dt;
    else if (p.shape === 'circle') {
      p.vx *= 0.94;
      p.vy = p.vy * 0.94 - 20 * dt;
    }
  }
  particles = particles.filter((p) => p.life > 0);
}

// ---------------------------------------------------------------- blocks + blasts

function removeBlock(b: Block, how: 'fell' | 'shatter' | 'boom') {
  if (b.dead) return;
  b.dead = true;
  Composite.remove(engine.world, b.body);
  blockById.delete(b.body.id);
  cleared++;
  const { x, y } = b.body.position;
  const color = BLOCK_COLORS[b.kind];
  burstAt(x, y, color, how === 'shatter' ? 18 : 12, how === 'shatter' ? 300 : 380);
  if (how === 'shatter') sfx.glass();
  else sfx.pop();
  saveData.coins += 1;
  popText(x, y - 20, '+1');
  wakeAll();
  updateHud();
  if (b.kind === 'tnt' && how !== 'boom') queueBlast(x, y, 0);
}

function queueBlast(x: number, y: number, delay: number, radius = 190, power = 20) {
  blasts.push({ x, y, delay, radius, power });
}

function explode(bl: PendingBlast) {
  const { x, y, radius, power } = bl;
  sfx.boom();
  shake = Math.max(shake, 16);
  spawn({ x, y, life: 0.45, maxLife: 0.45, size: radius, color: '#fff3c4', shape: 'ring' });
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 80 + Math.random() * 260;
    const life = 0.5 + Math.random() * 0.6;
    spawn({
      x: x + Math.cos(a) * 10,
      y: y + Math.sin(a) * 10,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life,
      maxLife: life,
      size: 14 + Math.random() * 18,
      color: ['#ffd23f', '#ff8a1f', '#ff4f2e', '#5b4a6b'][i % 4],
      shape: 'circle',
    });
  }
  for (const b of [...blocks]) {
    if (b.dead) continue;
    const dx = b.body.position.x - x;
    const dy = b.body.position.y - y;
    const d = Math.hypot(dx, dy);
    if (d > radius) continue;
    if (b.kind === 'tnt' && d > 1) {
      removeBlock(b, 'boom');
      queueBlast(b.body.position.x, b.body.position.y, 0.12);
      continue;
    }
    if (b.kind === 'glass' && d < radius * 0.6) {
      removeBlock(b, 'shatter');
      continue;
    }
    const k = 1 - d / radius;
    const nx = d > 0.01 ? dx / d : 0;
    const ny = d > 0.01 ? dy / d : -1;
    const v = Body.getVelocity(b.body);
    Sleeping.set(b.body, false);
    Body.setVelocity(b.body, {
      x: v.x + nx * power * k,
      y: v.y + ny * power * k - 5 * k,
    });
    Body.setAngularVelocity(b.body, (Math.random() - 0.5) * 0.4 * k);
  }
  wakeAll();
}

// ---------------------------------------------------------------- collisions

Events.on(engine, 'collisionStart', (ev) => {
  for (const pair of ev.pairs) {
    const a = pair.bodyA.parent;
    const b = pair.bodyB.parent;
    const va = Body.getVelocity(a);
    const vb = Body.getVelocity(b);
    const rel = Math.hypot(va.x - vb.x, va.y - vb.y);

    for (const [self, other] of [
      [a, b],
      [b, a],
    ] as const) {
      const ball = ballById.get(self.id);
      if (ball && !ball.dead) {
        if (ball.bomb) {
          ball.dead = true;
          queueBlast(self.position.x, self.position.y, 0, 210, 24);
        } else if (rel > 3 && other.label !== 'ground') {
          sfx.hit(rel / 6);
        }
      }
      const block = blockById.get(self.id);
      if (block && !block.dead) {
        const hitByBall = ballById.has(other.id);
        if (hitByBall) block.flash = 1;
        if (block.kind === 'tnt' && (hitByBall || rel > 6)) {
          removeBlock(block, 'boom');
          queueBlast(self.position.x, self.position.y, 0);
        } else if (block.kind === 'glass' && (hitByBall || rel > 4)) {
          removeBlock(block, 'shatter');
        }
      }
    }
  }
});

// ---------------------------------------------------------------- shooting

/** Angle that lands the low arc on the target point, so tapping a block aims at it. */
function solveAim(tx: number, ty: number): number {
  let angle = Math.atan2(ty - GUN_Y, tx - GUN_X);
  // Two passes: the muzzle position depends on the angle.
  for (let i = 0; i < 2; i++) {
    const mx = GUN_X + Math.cos(angle) * BARREL_LEN;
    const my = GUN_Y + Math.sin(angle) * BARREL_LEN;
    const dx = tx - mx;
    const up = my - ty;
    if (dx < 30) break;
    const v2 = BALL_SPEED * BALL_SPEED;
    const g = GRAVITY_STEP;
    const disc = v2 * v2 - g * (g * dx * dx + 2 * up * v2);
    if (disc < 0) {
      angle = -Math.PI / 4;
      break;
    }
    angle = -Math.atan((v2 - Math.sqrt(disc)) / (g * dx));
  }
  return Math.max(MIN_AIM, Math.min(MAX_AIM, angle));
}

function trajectory(angle: number) {
  const pts: { x: number; y: number }[] = [];
  let x = GUN_X + Math.cos(angle) * BARREL_LEN;
  let y = GUN_Y + Math.sin(angle) * BARREL_LEN;
  let vx = Math.cos(angle) * BALL_SPEED;
  let vy = Math.sin(angle) * BALL_SPEED;
  for (let i = 0; i < 70; i++) {
    x += vx;
    y += vy;
    vy += GRAVITY_STEP;
    if (i % 3 === 2) pts.push({ x, y });
    if (y > GROUND_Y || pts.length >= 16) break;
  }
  return pts;
}

function rapidActive() {
  return time < rapidUntil;
}

function fire() {
  if (phase !== 'playing' || cooldown > 0) return;
  const rapid = rapidActive();
  if (!rapid && ammo <= 0) {
    toast('OUT OF AMMO!');
    return;
  }
  const angle = gun.angle;
  const booster = rapid ? null : pendingBooster;
  const spread = booster === 'triple' ? [-0.07, 0, 0.07] : [0];
  const mega = booster === 'mega';
  const bomb = booster === 'bomb';

  for (const off of spread) {
    const a = angle + off;
    const r = mega ? MEGA_R : BALL_R;
    const x = GUN_X + Math.cos(a) * BARREL_LEN;
    const y = GUN_Y + Math.sin(a) * BARREL_LEN;
    const body = Bodies.circle(x, y, r, {
      density: mega ? 0.04 : 0.02,
      restitution: 0.45,
      friction: 0.3,
      frictionAir: 0,
      label: 'ball',
      collisionFilter: { group: -1 }, // balls never hit each other
    });
    Body.setVelocity(body, { x: Math.cos(a) * BALL_SPEED, y: Math.sin(a) * BALL_SPEED });
    const ball: Ball = {
      body,
      r,
      color: BALL_COLORS[Math.floor(Math.random() * BALL_COLORS.length)],
      bomb,
      age: 0,
      slowFor: 0,
      dead: false,
    };
    balls.push(ball);
    ballById.set(body.id, ball);
    Composite.add(engine.world, body);
  }

  if (!rapid) ammo--;
  if (booster) {
    saveData.boosters[booster]--;
    pendingBooster = null;
    gun.charged = null;
  }
  cooldown = rapid ? RAPID_COOLDOWN : FIRE_COOLDOWN;
  gun.recoil = 1;
  shake = Math.max(shake, mega ? 8 : 3);
  if (mega) sfx.bigShoot();
  else sfx.shoot();
  const mx = GUN_X + Math.cos(angle) * (BARREL_LEN + 20);
  const my = GUN_Y + Math.sin(angle) * (BARREL_LEN + 20);
  for (let i = 0; i < 5; i++) {
    spawn({
      x: mx,
      y: my,
      vx: Math.cos(angle) * 120 + (Math.random() - 0.5) * 80,
      vy: Math.sin(angle) * 120 + (Math.random() - 0.5) * 80,
      life: 0.4,
      maxLife: 0.4,
      size: 10 + Math.random() * 8,
      color: 'rgba(255,255,255,0.8)',
      shape: 'circle',
    });
  }
  loseWait = 0;
  loseSettled = 0;
  updateHud();
}

function updateBalls(dt: number) {
  for (const ball of balls) {
    if (ball.dead) continue;
    ball.age += dt;
    const { x, y } = ball.body.position;
    const speed = Body.getSpeed(ball.body);
    ball.slowFor = speed < 0.8 ? ball.slowFor + dt : 0;
    const onGround = y > GROUND_Y - ball.r - 4;
    if (ball.age > 5 || ball.slowFor > 0.6 || onGround || x < -300 || x > BOX_W + 300) {
      ball.dead = true;
    }
  }
  for (const ball of balls) {
    if (ball.dead && ballById.has(ball.body.id)) {
      Composite.remove(engine.world, ball.body);
      ballById.delete(ball.body.id);
      if (!ball.bomb) {
        spawn({
          x: ball.body.position.x,
          y: ball.body.position.y,
          life: 0.3,
          maxLife: 0.3,
          size: ball.r,
          color: 'rgba(255,255,255,0.7)',
          shape: 'circle',
        });
      }
    }
  }
  balls = balls.filter((b) => !b.dead);
}

// ---------------------------------------------------------------- input

canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
  if (phase !== 'playing' || aim.active) return;
  aim.active = true;
  aim.pointerId = e.pointerId;
  const p = screenToWorld(e.clientX, e.clientY);
  aim.tx = p.x;
  aim.ty = p.y;
  gun.angle = solveAim(p.x, p.y);
  if (rapidActive()) fire();
});

canvas.addEventListener('pointermove', (e) => {
  if (!aim.active || e.pointerId !== aim.pointerId) return;
  const p = screenToWorld(e.clientX, e.clientY);
  aim.tx = p.x;
  aim.ty = p.y;
});

function endAim(e: PointerEvent, shoot: boolean) {
  if (!aim.active || e.pointerId !== aim.pointerId) return;
  aim.active = false;
  if (shoot && phase === 'playing' && !rapidActive()) fire();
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
  ammoEl.textContent = rapidActive() ? '∞' : String(ammo);
  ammoEl.parentElement!.classList.toggle('low', ammo <= 2 && !rapidActive());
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
    const countEl = btn.querySelector('.b-count')!;
    countEl.textContent = count > 0 ? String(count) : `${BOOSTER_PRICE}`;
    btn.classList.toggle('empty', count <= 0);
    btn.classList.toggle('active', pendingBooster === id || (id === 'rapid' && rapidActive()));
  });
}

let toastTimer = 0;
function toast(text: string) {
  toastEl.textContent = text;
  toastEl.classList.remove('hidden');
  toastEl.style.animation = 'none';
  void toastEl.offsetWidth;
  toastEl.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.add('hidden'), 1200);
}

function show(el: HTMLElement, on: boolean) {
  el.classList.toggle('hidden', !on);
}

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
    if (saveData.boosters[id] <= 0) {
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
      saveData.boosters.rapid--;
      rapidUntil = time + RAPID_TIME;
      pendingBooster = null;
      gun.charged = BOOSTER_TINT.rapid;
      toast('RAPID FIRE! HOLD TO SHOOT');
    } else {
      pendingBooster = pendingBooster === id ? null : id;
      gun.charged = pendingBooster ? BOOSTER_TINT[id] : null;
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
  toast(`LEVEL ${levelIndex + 1}`);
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

onButton('play-btn', startLevel);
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
});

function win() {
  phase = 'won';
  const ratio = ammo / startAmmo;
  const stars = ratio >= 0.45 ? 3 : ratio >= 0.2 ? 2 : 1;
  const reward = 10 + ammo * 2 + (stars === 3 ? 10 : 0);
  saveData.coins += reward;
  levelIndex++;
  saveData.level = levelIndex;
  save(saveData);
  $('reward-amount').textContent = `+${reward}`;
  $('stars')
    .querySelectorAll('span')
    .forEach((s, i) => s.classList.toggle('on', i < stars));
  show(winScreen, true);
  updateHud();
}

function lose() {
  phase = 'lost';
  sfx.lose();
  const left = blocks.filter((b) => !b.dead).length;
  $('lose-left').textContent = `${left} block${left === 1 ? '' : 's'} left`;
  moreAmmoBtn.disabled = saveData.coins < AMMO_PRICE;
  save(saveData);
  show(loseScreen, true);
}

// ---------------------------------------------------------------- loop

let accumulator = 0;
let last = performance.now();
let lastRapid = false;

function step(dt: number) {
  time += dt;

  if (phase === 'playing' || phase === 'won' || phase === 'lost' || phase === 'title') {
    accumulator += dt * 1000;
    let n = 0;
    while (accumulator >= PHYSICS_DT && n < 8) {
      Engine.update(engine, PHYSICS_DT);
      accumulator -= PHYSICS_DT;
      n++;
    }
    if (n === 8) accumulator = 0;

    // Delayed and queued explosions
    for (const bl of blasts) bl.delay -= dt;
    const ready = blasts.filter((b) => b.delay <= 0);
    blasts = blasts.filter((b) => b.delay > 0);
    for (const bl of ready) explode(bl);

    updateBalls(dt);

    // Anything that drops off the rock is cleared
    for (const b of blocks) {
      if (b.dead) continue;
      const { x, y } = b.body.position;
      if (y > ISLAND_TOP + 50 || x < -200 || x > BOX_W + 200) removeBlock(b, 'fell');
      b.flash = Math.max(0, b.flash - dt * 5);
    }
    blocks = blocks.filter((b) => !b.dead);
  }

  if (phase === 'playing') {
    cooldown = Math.max(0, cooldown - dt);
    if (aim.active) {
      const target = solveAim(aim.tx, aim.ty);
      gun.angle += (target - gun.angle) * Math.min(1, dt * 25);
      if (rapidActive() && cooldown <= 0) fire();
    }

    const rapidNow = rapidActive();
    if (lastRapid && !rapidNow) {
      gun.charged = pendingBooster ? BOOSTER_TINT[pendingBooster] : null;
      updateHud();
    }
    lastRapid = rapidNow;

    if (blocks.length === 0) {
      if (winTimer < 0) {
        winTimer = 1.1;
        sfx.win();
        confetti();
        toast('CLEARED!');
      }
    }
    if (winTimer >= 0) {
      winTimer -= dt;
      if (winTimer <= 0) win();
    } else if (ammo <= 0 && !rapidNow && balls.length === 0 && blasts.length === 0) {
      // Out of ammo: give the tower a moment to topple before calling it.
      loseWait += dt;
      const moving = blocks.some((b) => !b.body.isSleeping && Body.getSpeed(b.body) > 0.3);
      loseSettled = moving ? 0 : loseSettled + dt;
      if (loseSettled > 1.2 || loseWait > 6) lose();
    }
  }

  // Gun idle animation
  gun.recoil = Math.max(0, gun.recoil - dt * 5);
  blinkTimer -= dt;
  if (blinkTimer < 0) {
    gun.blink = 1;
    blinkTimer = 2.5 + Math.random() * 3;
  }
  gun.blink = Math.max(0, gun.blink - dt * 6);
  const watched = balls[balls.length - 1];
  const lookTarget = watched
    ? Math.atan2(watched.body.position.y - GUN_Y, watched.body.position.x - GUN_X) - gun.angle
    : Math.sin(time * 0.8) * 0.6;
  gun.look += (lookTarget - gun.look) * Math.min(1, dt * 8);
  if (phase === 'title') gun.angle = -0.35 + Math.sin(time * 0.9) * 0.15;

  updateParticles(dt);
  shake = Math.max(0, shake - dt * 40);
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawBackground(ctx, view.w, view.h, view.px);
  ctx.setTransform(view.px, 0, 0, view.px, 0, 0);
  drawClouds(ctx, time, view.w, view.offY);

  const sx = (Math.random() - 0.5) * shake;
  const sy = (Math.random() - 0.5) * shake;
  ctx.translate(view.offX + sx, view.offY + sy);

  drawIsland(ctx, islandWidth, time);
  for (const b of blocks) {
    drawBlock(ctx, b.kind, b.body.position.x, b.body.position.y, b.body.angle, b.w, b.h, b.flash);
  }
  for (const ball of balls) {
    drawBall(ctx, ball.body.position.x, ball.body.position.y, ball.r, ball.color, ball.bomb, time);
  }
  drawGun(ctx, gun, time);
  if (phase === 'playing' && aim.active) drawAimDots(ctx, trajectory(gun.angle), time);
  drawParticles(ctx, particles);
}

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  render();
  if (phase === 'playing' && rapidActive()) ammoEl.textContent = '∞';
  requestAnimationFrame(frame);
}

buildLevel(levelIndex);
show(titleScreen, true);
requestAnimationFrame(frame);

// Handy for testing in the console: shootyGun.level(5)
(window as unknown as { shootyGun: object }).shootyGun = {
  level(n: number) {
    levelIndex = Math.max(0, n - 1);
    startLevel();
  },
  shootAt(x: number, y: number) {
    gun.angle = solveAim(x, y);
    cooldown = 0;
    fire();
  },
  state() {
    return {
      phase,
      ammo,
      blocks: blocks.map((b) => ({ x: b.body.position.x, y: b.body.position.y, kind: b.kind })),
      balls: balls.length,
      coins: saveData.coins,
    };
  },
  coins(n: number) {
    saveData.coins = n;
    updateHud();
  },
};
