// All drawing lives here. World units are a fixed 1200x900 box; the camera
// centres it and the background stretches to fill whatever screen we have.

export const BOX_W = 1200;
export const BOX_H = 900;
export const GROUND_Y = 820;
export const GUN_X = 170;
export const GUN_Y = 690;
export const ISLAND_X = 810;
export const ISLAND_TOP = 560;
export const CELL = 46;
export const PLANK_H = 18;
export const BARREL_LEN = 128; // pivot to muzzle

export type BlockKind = 'crate' | 'stone' | 'glass' | 'barrel' | 'tnt' | 'plank';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  shape: 'square' | 'circle' | 'ring' | 'text';
  text?: string;
}

const INK = '#3b1f4f';

export const BLOCK_COLORS: Record<BlockKind, string> = {
  crate: '#e39a4c',
  stone: '#9aa4b5',
  glass: '#a8e8ff',
  barrel: '#c2662d',
  tnt: '#e5383b',
  plank: '#d98b45',
};

export const BALL_COLORS = ['#ff4f9a', '#ffd23f', '#3ee07c', '#4fb3ff', '#b06bff'];

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// ---------------------------------------------------------------- background

let bgCanvas: HTMLCanvasElement | null = null;
let bgKey = '';

/** The static backdrop is expensive, so it's drawn once per screen size. */
export function drawBackground(ctx: CanvasRenderingContext2D, viewW: number, viewH: number, pxScale: number) {
  const key = `${viewW}x${viewH}@${pxScale}`;
  if (!bgCanvas || bgKey !== key) {
    bgKey = key;
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = Math.ceil(viewW * pxScale);
    bgCanvas.height = Math.ceil(viewH * pxScale);
    const b = bgCanvas.getContext('2d')!;
    b.scale(pxScale, pxScale);
    paintBackdrop(b, viewW, viewH);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bgCanvas, 0, 0);
  ctx.restore();
}

function paintBackdrop(b: CanvasRenderingContext2D, w: number, h: number) {
  const groundY = h - (BOX_H - GROUND_Y);

  // Sunset sky
  const sky = b.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, '#4b2a7b');
  sky.addColorStop(0.45, '#c2408a');
  sky.addColorStop(0.75, '#ff8a3d');
  sky.addColorStop(1, '#ffc46b');
  b.fillStyle = sky;
  b.fillRect(0, 0, w, h);

  // A few stars up top
  b.fillStyle = 'rgba(255,255,255,0.7)';
  const rnd = seeded(7);
  for (let i = 0; i < 40; i++) {
    const x = rnd() * w;
    const y = rnd() * groundY * 0.35;
    b.beginPath();
    b.arc(x, y, rnd() * 1.8 + 0.6, 0, Math.PI * 2);
    b.fill();
  }

  // Big striped sun
  const sunX = w * 0.62;
  const sunY = groundY - 250;
  b.save();
  b.beginPath();
  b.arc(sunX, sunY, 150, 0, Math.PI * 2);
  b.clip();
  const sun = b.createLinearGradient(0, sunY - 150, 0, sunY + 150);
  sun.addColorStop(0, '#fff2a8');
  sun.addColorStop(1, '#ff9a3c');
  b.fillStyle = sun;
  b.fillRect(sunX - 150, sunY - 150, 300, 300);
  b.fillStyle = '#e8577f';
  for (let i = 0; i < 6; i++) {
    const y = sunY + 20 + i * 24;
    b.fillRect(sunX - 160, y, 320, 4 + i * 2.2);
  }
  b.restore();

  // Far mesas
  drawMesas(b, w, groundY, 0.55, '#8e3a74', 3);
  drawMesas(b, w, groundY, 0.35, '#6c2a63', 11);

  // Desert floor
  const ground = b.createLinearGradient(0, groundY, 0, h);
  ground.addColorStop(0, '#f2a65a');
  ground.addColorStop(1, '#c96a3a');
  b.fillStyle = ground;
  b.fillRect(0, groundY, w, h - groundY);
  b.fillStyle = INK;
  b.fillRect(0, groundY - 3, w, 6);
  // Dune streaks
  b.strokeStyle = 'rgba(255,230,180,0.45)';
  b.lineWidth = 4;
  b.lineCap = 'round';
  const r2 = seeded(3);
  for (let i = 0; i < 18; i++) {
    const x = r2() * w;
    const y = groundY + 20 + r2() * (h - groundY - 30);
    b.beginPath();
    b.moveTo(x, y);
    b.quadraticCurveTo(x + 30, y - 6, x + 70 + r2() * 40, y);
    b.stroke();
  }

  // Cacti
  const r3 = seeded(21);
  for (let i = 0; i < 5; i++) {
    const x = (i / 5) * w + r3() * (w / 5);
    // Keep them out from under the gun and the island
    const cx = (w - BOX_W) / 2;
    if (Math.abs(x - (cx + GUN_X)) < 120 || Math.abs(x - (cx + ISLAND_X)) < 260) continue;
    drawCactus(b, x, groundY + 4, 0.7 + r3() * 0.5);
  }
}

function drawMesas(
  b: CanvasRenderingContext2D,
  w: number,
  groundY: number,
  heightFrac: number,
  color: string,
  seed: number,
) {
  const rnd = seeded(seed);
  b.fillStyle = color;
  b.beginPath();
  b.moveTo(0, groundY);
  let x = -50;
  while (x < w + 50) {
    const mw = 120 + rnd() * 220;
    const mh = 60 + rnd() * 260 * heightFrac;
    const slope = 20 + rnd() * 30;
    b.lineTo(x, groundY - 10);
    b.lineTo(x + slope, groundY - mh);
    b.lineTo(x + mw - slope, groundY - mh);
    b.lineTo(x + mw, groundY - 10);
    x += mw + rnd() * 80;
  }
  b.lineTo(w, groundY);
  b.closePath();
  b.fill();
}

function drawCactus(b: CanvasRenderingContext2D, x: number, y: number, s: number) {
  b.save();
  b.translate(x, y);
  b.scale(s, s);
  b.fillStyle = '#2fb36d';
  b.strokeStyle = INK;
  b.lineWidth = 5;
  const part = (px: number, py: number, w: number, h: number) => {
    roundRect(b, px, py, w, h, w / 2);
    b.fill();
    b.stroke();
  };
  part(-34, -80, 22, 50);
  part(18, -105, 22, 60);
  part(-14, -140, 30, 140);
  b.fillStyle = '#2fb36d';
  b.fillRect(-26, -46, 16, 14);
  b.fillRect(14, -58, 10, 14);
  b.restore();
}

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

// ---------------------------------------------------------------- clouds

export function drawClouds(ctx: CanvasRenderingContext2D, t: number, viewW: number, offY: number) {
  ctx.fillStyle = 'rgba(255,225,240,0.8)';
  const clouds = [
    { y: 120, s: 1, speed: 12, off: 0 },
    { y: 220, s: 0.7, speed: 18, off: 500 },
    { y: 70, s: 0.55, speed: 8, off: 900 },
  ];
  for (const c of clouds) {
    const span = viewW + 400;
    const x = ((c.off + t * c.speed) % span) - 200;
    const y = c.y + offY * 0.3;
    ctx.beginPath();
    ctx.ellipse(x, y, 90 * c.s, 26 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 40 * c.s, y - 14 * c.s, 44 * c.s, 30 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 30 * c.s, y - 22 * c.s, 50 * c.s, 36 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------------------------------------------------------------- island

export function drawIsland(ctx: CanvasRenderingContext2D, width: number, t: number) {
  const x = ISLAND_X;
  const top = ISLAND_TOP;
  const half = width / 2;
  ctx.save();
  // Shadow on the ground
  ctx.fillStyle = 'rgba(80,20,60,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, GROUND_Y + 10, half * 0.8 + Math.sin(t * 1.5) * 6, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rock underside: a jagged cone
  ctx.fillStyle = '#b4573a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x - half, top + 24);
  ctx.lineTo(x - half * 0.75, top + 70);
  ctx.lineTo(x - half * 0.55, top + 95);
  ctx.lineTo(x - half * 0.3, top + 150);
  ctx.lineTo(x - half * 0.05, top + 200);
  ctx.lineTo(x + half * 0.15, top + 160);
  ctx.lineTo(x + half * 0.4, top + 120);
  ctx.lineTo(x + half * 0.7, top + 80);
  ctx.lineTo(x + half, top + 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Strata lines
  ctx.strokeStyle = 'rgba(59,31,79,0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - half * 0.7, top + 60);
  ctx.lineTo(x + half * 0.6, top + 62);
  ctx.moveTo(x - half * 0.4, top + 105);
  ctx.lineTo(x + half * 0.3, top + 108);
  ctx.stroke();

  // Flat top slab
  const slab = ctx.createLinearGradient(0, top, 0, top + 30);
  slab.addColorStop(0, '#ffcf8a');
  slab.addColorStop(1, '#e8925a');
  ctx.fillStyle = slab;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  roundRect(ctx, x - half, top, width, 30, 12);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- blocks

export function drawBlock(
  ctx: CanvasRenderingContext2D,
  kind: BlockKind,
  x: number,
  y: number,
  angle: number,
  w: number,
  h: number,
  flash: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  const hw = w / 2;
  const hh = h / 2;

  switch (kind) {
    case 'crate': {
      ctx.fillStyle = '#e39a4c';
      roundRect(ctx, -hw, -hh, w, h, 6);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = '#a85d24';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-hw + 6, -hh + 6);
      ctx.lineTo(hw - 6, hh - 6);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeRect(-hw + 6, -hh + 6, w - 12, h - 12);
      ctx.restore();
      roundRect(ctx, -hw, -hh, w, h, 6);
      ctx.stroke();
      break;
    }
    case 'plank': {
      ctx.fillStyle = '#d98b45';
      roundRect(ctx, -hw, -hh, w, h, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,60,20,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-hw + 10, -1);
      ctx.lineTo(hw * 0.2, -1);
      ctx.moveTo(-hw * 0.1, 3);
      ctx.lineTo(hw - 12, 3);
      ctx.stroke();
      ctx.fillStyle = '#7a4a2a';
      for (const nx of [-hw + 8, hw - 8]) {
        ctx.beginPath();
        ctx.arc(nx, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      roundRect(ctx, -hw, -hh, w, h, 6);
      ctx.stroke();
      break;
    }
    case 'stone': {
      const g = ctx.createLinearGradient(0, -hh, 0, hh);
      g.addColorStop(0, '#c3cad6');
      g.addColorStop(1, '#7d879a');
      ctx.fillStyle = g;
      roundRect(ctx, -hw, -hh, w, h, 10);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(59,31,79,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.5, -hh * 0.6);
      ctx.lineTo(-hw * 0.1, -hh * 0.1);
      ctx.lineTo(-hw * 0.3, hh * 0.4);
      ctx.moveTo(hw * 0.3, hh * 0.6);
      ctx.lineTo(hw * 0.55, hh * 0.2);
      ctx.stroke();
      break;
    }
    case 'glass': {
      ctx.fillStyle = 'rgba(168,232,255,0.6)';
      roundRect(ctx, -hw, -hh, w, h, 6);
      ctx.fill();
      ctx.strokeStyle = '#2b6f9c';
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-hw * 0.55, hh * 0.2);
      ctx.lineTo(-hw * 0.1, -hh * 0.55);
      ctx.moveTo(-hw * 0.1, hh * 0.45);
      ctx.lineTo(hw * 0.2, -hh * 0.05);
      ctx.stroke();
      break;
    }
    case 'barrel': {
      const r = hw;
      ctx.fillStyle = '#c2662d';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#4a4f5c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(59,31,79,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-r * 0.68, 0);
      ctx.lineTo(r * 0.68, 0);
      ctx.moveTo(-r * 0.4, -r * 0.55);
      ctx.lineTo(-r * 0.4, r * 0.55);
      ctx.moveTo(r * 0.4, -r * 0.55);
      ctx.lineTo(r * 0.4, r * 0.55);
      ctx.stroke();
      break;
    }
    case 'tnt': {
      ctx.fillStyle = '#e5383b';
      roundRect(ctx, -hw, -hh, w, h, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff3c4';
      ctx.fillRect(-hw + 4, -8, w - 8, 16);
      ctx.fillStyle = INK;
      ctx.font = 'bold 15px "Lilita One", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TNT', 0, 1);
      break;
    }
  }

  if (flash > 0) {
    ctx.globalAlpha = flash;
    ctx.fillStyle = '#fff';
    if (kind === 'barrel') {
      ctx.beginPath();
      ctx.arc(0, 0, hw, 0, Math.PI * 2);
    } else roundRect(ctx, -hw, -hh, w, h, 6);
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- balls

export function drawBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  bomb: boolean,
  t: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = bomb ? '#2a2233' : color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(-r * 0.35, -r * 0.35, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  if (bomb) {
    // Fizzing fuse
    ctx.strokeStyle = '#d9b38c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.5, -r * 1.4, r * 0.2, -r * 1.7);
    ctx.stroke();
    ctx.fillStyle = Math.sin(t * 40) > 0 ? '#ffd23f' : '#ff5a1f';
    ctx.beginPath();
    ctx.arc(r * 0.2, -r * 1.7, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- gun

export interface GunState {
  angle: number;
  recoil: number; // 0..1
  blink: number; // 0..1, closes the eyes
  look: number; // where the pupils point, radians in gun space
  charged: string | null; // booster colour tint
}

export function drawGun(ctx: CanvasRenderingContext2D, g: GunState, t: number) {
  const px = GUN_X;
  const py = GUN_Y;

  // Stand: a squat wooden crate with a swivel post
  ctx.save();
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#6b6f86';
  roundRect(ctx, px - 14, py, 28, 70, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e39a4c';
  roundRect(ctx, px - 70, py + 60, 140, GROUND_Y - (py + 60) + 4, 10);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#a85d24';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(px - 60, py + 70);
  ctx.lineTo(px + 60, GROUND_Y - 6);
  ctx.moveTo(px + 60, py + 70);
  ctx.lineTo(px - 60, GROUND_Y - 6);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(g.angle);
  ctx.translate(-g.recoil * 18, 0);
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';

  // Grip
  ctx.fillStyle = '#127f84';
  ctx.save();
  ctx.translate(-30, 18);
  ctx.rotate(0.25);
  roundRect(ctx, -14, 0, 30, 46, 9);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Barrel
  ctx.fillStyle = '#ff8a1f';
  roundRect(ctx, 20, -17, 92, 32, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(28, -11, 76, 6);
  // Muzzle ring
  ctx.fillStyle = '#ffd23f';
  roundRect(ctx, 104, -26, 26, 50, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(126, -1, 5, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Main body
  const body = ctx.createLinearGradient(0, -36, 0, 26);
  body.addColorStop(0, '#3fe0cf');
  body.addColorStop(1, '#14a89b');
  ctx.fillStyle = body;
  roundRect(ctx, -72, -36, 112, 62, 24);
  ctx.fill();
  ctx.stroke();
  // Racing stripe
  ctx.fillStyle = '#fff7e8';
  roundRect(ctx, -64, 10, 96, 7, 4);
  ctx.fill();

  // Goo tank on top, sloshing with the recoil
  const slosh = Math.sin(t * 6) * 3 + g.recoil * 8;
  ctx.save();
  ctx.beginPath();
  ctx.arc(-18, -44, 22, 0, Math.PI * 2);
  ctx.fillStyle = '#fff7e8';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = g.charged ?? '#ff4f9a';
  ctx.beginPath();
  ctx.moveTo(-44, -40 + slosh * 0.3);
  ctx.quadraticCurveTo(-18, -48 - slosh, 8, -40 + slosh * 0.3);
  ctx.lineTo(8, -18);
  ctx.lineTo(-44, -18);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.arc(-26, -52, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(-18, -44, 22, 0, Math.PI * 2);
  ctx.stroke();

  // Googly eyes
  for (const ex of [-46, -16]) {
    const ey = -6;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 12, 13 * (1 - g.blink * 0.9), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.stroke();
    if (g.blink < 0.6) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(ex + Math.cos(g.look) * 5, ey + Math.sin(g.look) * 5, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Muzzle flash
  if (g.recoil > 0.55) {
    const f = (g.recoil - 0.55) / 0.45;
    ctx.fillStyle = `rgba(255,230,120,${f})`;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const r = i % 2 === 0 ? 34 * f + 10 : 14;
      ctx.lineTo(150 + Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- aim + particles

export function drawAimDots(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], t: number) {
  ctx.save();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const a = 1 - i / pts.length;
    const pulse = 1 + Math.sin(t * 10 - i * 0.6) * 0.2;
    ctx.globalAlpha = a * 0.95;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, (7 - i * 0.18) * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawParticles(ctx: CanvasRenderingContext2D, ps: Particle[]) {
  for (const p of ps) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = Math.min(1, a * 1.5);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.shape === 'square') {
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    } else if (p.shape === 'circle') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 8 * a;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (1 - a) + 10, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.shape === 'text' && p.text) {
      ctx.font = `${p.size}px "Lilita One", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);
    }
    ctx.restore();
  }
}
