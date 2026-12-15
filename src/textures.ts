import * as THREE from 'three';

// Every texture is painted on a canvas at startup, so the game ships no image files.


// Textures are painted in a size-unit space but rendered at twice the pixels, so
// every edge stays crisp on a Retina iPad.
const RES = 2;

function canvasTex(size: number, paint: (g: CanvasRenderingContext2D, s: number) => void, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.min(1024, size * RES);
  const g = c.getContext('2d')!;
  g.scale(c.width / size, c.height / size);
  paint(g, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat !== 1) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
  }
  return t;
}

/** Soft light on the top and left inside edge, shade on the bottom and right,
 *  so flat faces read as chunky bevelled blocks. */
function bevel(g: CanvasRenderingContext2D, s: number, w = s * 0.12, light = 0.35, dark = 0.3) {
  const edge = (x0: number, y0: number, x1: number, y1: number, color: string) => {
    const grad = g.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    return grad;
  };
  g.fillStyle = edge(0, 0, 0, w, `rgba(255,255,255,${light})`);
  g.fillRect(0, 0, s, w);
  g.fillStyle = edge(0, 0, w, 0, `rgba(255,255,255,${light * 0.7})`);
  g.fillRect(0, 0, w, s);
  g.fillStyle = edge(0, s, 0, s - w, `rgba(40,10,40,${dark})`);
  g.fillRect(0, s - w, s, w);
  g.fillStyle = edge(s, 0, s - w, 0, `rgba(40,10,40,${dark * 0.7})`);
  g.fillRect(s - w, 0, w, s);
}

/** Paper grain and a little noise, so nothing looks like flat clip art. */
function grain(g: CanvasRenderingContext2D, s: number, n = 220, a = 0.08) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    g.fillRect(Math.random() * s, Math.random() * s, 1.5, 1.5);
  }
}

function border(g: CanvasRenderingContext2D, s: number, color: string, w: number) {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.strokeRect(w / 2, w / 2, s - w, s - w);
}










/** Drywall sheet: paper face, taped seam and screw dimples. */
export function drywallTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#efede6';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.fillRect(s / 2 - 7, 0, 14, s);
    // Pine studs peeking out the edges
    g.fillStyle = '#e3b778';
    g.fillRect(0, 0, 10, s);
    g.fillRect(s - 10, 0, 10, s);
    g.fillStyle = 'rgba(120,115,105,0.55)';
    for (const x of [10, s / 2, s - 10]) for (let y = 14; y < s; y += 28) g.fillRect(x - 2, y - 2, 4, 4);
    g.strokeStyle = 'rgba(90,85,80,0.5)';
    g.lineWidth = 4;
    g.strokeRect(2, 2, s - 4, s - 4);
  });
}

function litWindow(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, frame = '#f4f4f4') {
  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#bfe6ff');
  grad.addColorStop(1, '#5aa7e0');
  g.fillStyle = grad;
  g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(255,214,120,0.6)';
  g.fillRect(x + 4, y + h * 0.55, w - 8, h * 0.35);
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(x + w * 0.2, y + h * 0.45);
  g.lineTo(x + w * 0.45, y + h * 0.15);
  g.stroke();
  g.strokeStyle = frame;
  g.lineWidth = 5;
  g.strokeRect(x, y, w, h);
  g.fillStyle = frame;
  g.fillRect(x + w / 2 - 2, y, 4, h);
}

/** A little stucco house wall: siding lines, a window and a door. */
export function houseTexture() {
  return canvasTex(256, (g, s) => {
    g.fillStyle = '#f3e6cf';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(180,150,110,0.25)';
    for (let y = 12; y < s; y += 22) g.fillRect(0, y, s, 3);
    litWindow(g, 28, 70, 80, 70, '#ffffff');
    // Red front door with a gold knob
    g.fillStyle = '#b8323a';
    g.fillRect(156, 96, 62, 160);
    g.fillStyle = '#ffc21a';
    g.beginPath();
    g.arc(206, 180, 6, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#3b1f4f';
    g.lineWidth = 8;
    g.strokeRect(4, 4, s - 8, s - 8);
  });
}

/** One office floor: concrete band with two lit windows. */
export function officeTexture() {
  return canvasTex(256, (g, s) => {
    g.fillStyle = '#d6cfc2';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 300; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(90,88,84,0.18)' : 'rgba(255,255,255,0.25)';
      g.fillRect(Math.random() * s, Math.random() * s, 3, 3);
    }
    litWindow(g, 20, 40, 100, 150);
    litWindow(g, 136, 40, 100, 150);
    g.strokeStyle = '#3b1f4f';
    g.lineWidth = 8;
    g.strokeRect(4, 4, s - 8, s - 8);
  });
}

/** One skyscraper floor: a wall of blue glass on steel mullions. */
export function towerTexture() {
  return canvasTex(256, (g, s) => {
    g.fillStyle = '#4d5c6c';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 4; i++) litWindow(g, 8 + i * 62, 22, 54, 200, '#8fa3b8');
    g.strokeStyle = '#2c3540';
    g.lineWidth = 8;
    g.strokeRect(4, 4, s - 8, s - 8);
  });
}

/** Terracotta roof tile. */
export function tileTexture() {
  const t = canvasTex(128, (g, s) => {
    g.fillStyle = '#c1502e';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 16) {
      g.fillStyle = 'rgba(90,30,15,0.45)';
      g.fillRect(0, y, s, 3);
      for (let x = (y / 16) % 2 ? 0 : 8; x < s; x += 16) {
        g.fillStyle = 'rgba(255,170,120,0.35)';
        g.fillRect(x + 3, y + 4, 6, 10);
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  return t;
}


/** Canyon sandstone: wavy strata in reds and oranges with cracks and pebbles. */
export function rockTexture() {
  return canvasTex(256, (g, s) => {
    const bands = ['#b4573a', '#c8693f', '#9c4732', '#d98250', '#a9503a', '#c46a45', '#8f3f30'];
    let y = 0;
    let i = 0;
    while (y < s) {
      const h = 14 + Math.random() * 26;
      g.fillStyle = bands[i++ % bands.length];
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= s; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 4);
      g.lineTo(s, y + h + 6);
      g.lineTo(0, y + h + 6);
      g.fill();
      y += h;
    }
    grain(g, s, 900, 0.12);
    g.strokeStyle = 'rgba(60,20,30,0.45)';
    g.lineWidth = 2;
    for (let k = 0; k < 9; k++) {
      let x = Math.random() * s;
      let yy = Math.random() * s;
      g.beginPath();
      g.moveTo(x, yy);
      for (let j = 0; j < 4; j++) {
        x += (Math.random() - 0.5) * 20;
        yy += 8 + Math.random() * 12;
        g.lineTo(x, yy);
      }
      g.stroke();
    }
  });
}

/** Sides of the floating rock's top slab: pale sandstone. */
export function slabTexture() {
  return canvasTex(256, (g, s) => {
    const grad = g.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, '#ffd9a3');
    grad.addColorStop(1, '#eea86a');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(190,110,60,${0.1 + Math.random() * 0.15})`;
      g.beginPath();
      g.ellipse(Math.random() * s, Math.random() * s, 6 + Math.random() * 16, 3 + Math.random() * 6, Math.random() * 3, 0, Math.PI * 2);
      g.fill();
    }
    grain(g, s, 1200, 0.1);
  });
}

/** Mesa cliffs: horizontal rock bands, darker at the foot. Mapped up a cylinder. */
export function mesaTexture(base: string) {
  return canvasTex(256, (g, s) => {
    const c = new THREE.Color(base);
    let y = 0;
    let i = 0;
    while (y < s) {
      const h = 10 + Math.random() * 30;
      const k = (i++ % 3) * 0.08 - 0.08 + Math.random() * 0.06;
      g.fillStyle = '#' + c.clone().offsetHSL(0, 0, k).getHexString();
      g.fillRect(0, y, s, h);
      y += h;
    }
    // Vertical streaks where rain ran down the cliff
    for (let i = 0; i < 40; i++) {
      g.fillStyle = 'rgba(50,30,20,0.12)';
      g.fillRect(Math.random() * s, Math.random() * s * 0.5, 2 + Math.random() * 3, 30 + Math.random() * 90);
    }
    const shadow = g.createLinearGradient(0, 0, 0, s);
    shadow.addColorStop(0, 'rgba(255,220,200,0.15)');
    shadow.addColorStop(1, 'rgba(50,30,20,0.35)');
    g.fillStyle = shadow;
    g.fillRect(0, 0, s, s);
  });
}



/** The cut end of a log: pale wood with growth rings and a dark bark rim. */
export function logEndTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#5b3a1e';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#e8b878';
    g.beginPath();
    g.arc(s / 2, s / 2, s * 0.44, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(150,90,40,0.55)';
    g.lineWidth = 2;
    for (let r = 6; r < s * 0.42; r += 7 + Math.random() * 4) {
      g.beginPath();
      g.arc(s / 2 + Math.random() * 2, s / 2, r, 0, Math.PI * 2);
      g.stroke();
    }
  });
}

/** Bark down the length of a log. */
export function barkTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#8a5a2b';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(${60 + Math.random() * 30},${35 + Math.random() * 20},15,0.6)`;
      g.fillRect(Math.random() * s, 0, 2 + Math.random() * 3, s);
    }
    grain(g, s, 600, 0.12);
  });
}

/** Poured concrete: grey with pits and a darker form line. */
export function concreteTexture() {
  return canvasTex(256, (g, s) => {
    g.fillStyle = '#b9b4ab';
    g.fillRect(0, 0, s, s);
    grain(g, s, 2600, 0.14);
    g.fillStyle = 'rgba(70,65,60,0.35)';
    for (let i = 0; i < 70; i++) {
      g.beginPath();
      g.arc(Math.random() * s, Math.random() * s, 0.8 + Math.random() * 2, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(80,75,70,0.25)';
    g.fillRect(0, s * 0.48, s, 3);
  });
}

/** A soft round glow, white in the middle: muzzle flash. */
export function glowTexture() {
  return canvasTex(64, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, 'rgba(255,255,240,1)');
    grad.addColorStop(0.3, 'rgba(255,210,120,0.8)');
    grad.addColorStop(1, 'rgba(255,140,40,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });
}

/** Three-band ramp for cartoon shading. */
export function toonRamp() {
  const data = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}


/** Cannon iron: a dark sheen running along the barrel. */
export function ironTexture() {
  return canvasTex(128, (g, s) => {
    const grad = g.createLinearGradient(0, 0, s, 0);
    grad.addColorStop(0, '#2a2d36');
    grad.addColorStop(0.3, '#5d6474');
    grad.addColorStop(0.42, '#a3abbd');
    grad.addColorStop(0.55, '#4b5161');
    grad.addColorStop(1, '#23262e');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    grain(g, s, 300, 0.08);
  });
}

/** Candy-apple red cannon body with gold pinstripes and rivets. */
export function cannonBodyTexture() {
  return canvasTex(128, (g, s) => {
    const grad = g.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, '#e53846');
    grad.addColorStop(1, '#a3182a');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = '#ffc21a';
    g.lineWidth = 3;
    g.strokeRect(10, 10, s - 20, s - 20);
    g.fillStyle = '#ffd86b';
    for (let x = 18; x < s - 10; x += 22) {
      for (const y of [18, s - 18]) {
        g.beginPath();
        g.arc(x, y, 2.5, 0, Math.PI * 2);
        g.fill();
      }
    }
    grain(g, s);
  });
}

/** A steel strongbox: brushed steel, a big combination dial, a handle and a red ribbon.
 *  Cannonballs ping off it; it only cracks open when it falls, gets crushed or blown up. */
export function weightTexture() {
  return canvasTex(128, (g, s) => {
    const grad = g.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, '#4a4f5c');
    grad.addColorStop(1, '#1f2229');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    grain(g, s, 400, 0.1);
    g.fillStyle = '#ffd23f';
    g.font = 'bold 34px "Lilita One", Arial Black, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('1 TON', s / 2, s / 2 + 2);
    g.strokeStyle = '#ffd23f';
    g.lineWidth = 3;
    g.strokeRect(10, 30, s - 20, s - 60);
    bevel(g, s, 14, 0.25, 0.45);
    border(g, s, '#101216', 6);
  });
}


// ---------------------------------------------------------------- high desert kit
// Real stuff you'd find out on a high desert ranch: weathered wood, brick, adobe, steel.

/** Sun-greyed boards with dark gaps, a little warmer where the paint wore through. */
function boards(g: CanvasRenderingContext2D, s: number, n: number, base: string[], vertical = false) {
  const step = s / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = base[i % base.length];
    if (vertical) g.fillRect(i * step, 0, step, s);
    else g.fillRect(0, i * step, s, step);
    g.strokeStyle = 'rgba(60,40,25,0.28)';
    g.lineWidth = 1.2;
    for (let k = 0; k < 3; k++) {
      const o = i * step + 4 + k * (step / 3.2) + Math.random() * 2;
      g.beginPath();
      if (vertical) {
        g.moveTo(o, 0);
        g.bezierCurveTo(o + 3, s * 0.3, o - 3, s * 0.7, o, s);
      } else {
        g.moveTo(0, o);
        g.bezierCurveTo(s * 0.3, o + 3, s * 0.7, o - 3, s, o);
      }
      g.stroke();
    }
    // A knot or two
    if (Math.random() < 0.6) {
      g.fillStyle = 'rgba(70,45,25,0.45)';
      g.beginPath();
      const kx = vertical ? i * step + step / 2 : Math.random() * s;
      const ky = vertical ? Math.random() * s : i * step + step / 2;
      g.ellipse(kx, ky, vertical ? 2.5 : 5, vertical ? 5 : 2.5, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(35,22,12,0.6)';
    if (vertical) g.fillRect((i + 1) * step - 1.5, 0, 1.5, s);
    else g.fillRect(0, (i + 1) * step - 1.5, s, 1.5);
  }
}

/** A wooden shipping crate: weathered boards, a frame and a cross brace, iron nails. */
export function woodCrateTexture() {
  return canvasTex(128, (g, s) => {
    boards(g, s, 5, ['#a8875f', '#9b7b55', '#b2916a', '#96774f']);
    g.strokeStyle = '#7d6142';
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(14, s - 14);
    g.lineTo(s - 14, 14);
    g.stroke();
    g.strokeStyle = 'rgba(40,25,12,0.35)';
    g.lineWidth = 1.5;
    g.stroke();
    g.strokeStyle = '#7d6142';
    g.lineWidth = 16;
    g.strokeRect(8, 8, s - 16, s - 16);
    g.strokeStyle = 'rgba(40,25,12,0.4)';
    g.lineWidth = 1.5;
    g.strokeRect(16, 16, s - 32, s - 32);
    g.fillStyle = '#4a4a4a';
    for (const [x, y] of [[8, 8], [s - 8, 8], [8, s - 8], [s - 8, s - 8], [s / 2, 8], [s / 2, s - 8]]) {
      g.beginPath();
      g.arc(x, y, 2.2, 0, Math.PI * 2);
      g.fill();
    }
    grain(g, s, 500, 0.07);
    bevel(g, s, 10, 0.18, 0.3);
    border(g, s, '#3d2b1a', 3);
  });
}

/** Red brick in running bond with grey mortar: a wall section standing on end. */
export function brickTexture() {
  return canvasTex(256, (g, s) => {
    g.fillStyle = '#b8ab98';
    g.fillRect(0, 0, s, s);
    const rows = 8;
    const h = s / rows;
    const w = s / 4;
    const reds = ['#a4472f', '#9a3f2a', '#b05236', '#8f3a27', '#a94d33', '#9e4a35'];
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? w / 2 : 0;
      for (let c = -1; c < 5; c++) {
        g.fillStyle = reds[Math.floor(Math.random() * reds.length)];
        g.fillRect(c * w + off + 2, r * h + 2, w - 4, h - 4);
        // Fired-clay speckle and a darker burnt end now and then
        if (Math.random() < 0.25) {
          g.fillStyle = 'rgba(50,20,15,0.25)';
          g.fillRect(c * w + off + 2, r * h + 2, (w - 4) * 0.3, h - 4);
        }
      }
    }
    grain(g, s, 2200, 0.1);
    bevel(g, s, 10, 0.12, 0.25);
  });
}

/** A rough-sawn timber post, the grain running up it. */
export function postTexture() {
  return canvasTex(128, (g, s) => {
    boards(g, s, 1, ['#8f6d47'], true);
    for (let i = 0; i < 20; i++) {
      g.fillStyle = `rgba(${55 + Math.random() * 30},${38 + Math.random() * 20},20,0.45)`;
      g.fillRect(Math.random() * s, 0, 1.5 + Math.random() * 2.5, s);
    }
    grain(g, s, 600, 0.1);
  });
}

/** A steel oil drum: faded paint, rolled ribs, rust running down from the rims. */
export function drumSideTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#2f5d8a';
    g.fillRect(0, 0, s, s);
    for (const y of [s * 0.3, s * 0.7]) {
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(0, y - 4, s, 3);
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(0, y, s, 3);
    }
    g.fillStyle = '#4a4f55';
    g.fillRect(0, 0, s, 7);
    g.fillRect(0, s - 7, s, 7);
    // Rust streaks
    for (let i = 0; i < 18; i++) {
      g.fillStyle = `rgba(${140 + Math.random() * 40},${60 + Math.random() * 20},25,${0.25 + Math.random() * 0.3})`;
      const x = Math.random() * s;
      const top = Math.random() < 0.5;
      g.fillRect(x, top ? 6 : s - 6 - 10 - Math.random() * 30, 2 + Math.random() * 3, 10 + Math.random() * 30);
    }
    grain(g, s, 700, 0.1);
    const r = g.createLinearGradient(0, 0, s, 0);
    r.addColorStop(0, 'rgba(0,0,0,0.35)');
    r.addColorStop(0.45, 'rgba(255,255,255,0.18)');
    r.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
  });
}

export function drumTopTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#3a6894';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = '#4a4f55';
    g.lineWidth = 8;
    g.beginPath();
    g.arc(s / 2, s / 2, s / 2 - 5, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(s / 2, s / 2, s * 0.3, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#6b7078';
    for (const [x, y] of [[s * 0.3, s * 0.32], [s * 0.7, s * 0.7]]) {
      g.beginPath();
      g.arc(x, y, 7, 0, Math.PI * 2);
      g.fill();
    }
    grain(g, s, 500, 0.1);
  });
}

/** A wooden box of dynamite, stencilled in red. */
export function dynamiteTexture() {
  return canvasTex(128, (g, s) => {
    boards(g, s, 4, ['#b8955f', '#ad8a55', '#bd9a64']);
    g.fillStyle = 'rgba(175,30,25,0.9)';
    g.font = 'bold 26px Arial Black, Impact, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('DANGER', s / 2, s * 0.36);
    g.font = 'bold 15px Arial Black, Impact, sans-serif';
    g.fillText('EXPLOSIVES', s / 2, s * 0.6);
    g.fillStyle = 'rgba(175,30,25,0.85)';
    g.fillRect(14, s * 0.72, s - 28, 6);
    g.strokeStyle = '#7d6142';
    g.lineWidth = 10;
    g.strokeRect(5, 5, s - 10, s - 10);
    grain(g, s, 500, 0.08);
    bevel(g, s, 10, 0.15, 0.3);
    border(g, s, '#3d2b1a', 3);
  });
}

/** Corrugated tin, a bit rusty: the slopes of a shed roof. */
export function tinTexture() {
  return canvasTex(128, (g, s) => {
    for (let x = 0; x < s; x += 8) {
      const grad = g.createLinearGradient(x, 0, x + 8, 0);
      grad.addColorStop(0, '#8d949b');
      grad.addColorStop(0.5, '#c3c9ce');
      grad.addColorStop(1, '#7d848b');
      g.fillStyle = grad;
      g.fillRect(x, 0, 8, s);
    }
    for (let i = 0; i < 14; i++) {
      g.fillStyle = `rgba(${150 + Math.random() * 30},${70 + Math.random() * 20},30,${0.2 + Math.random() * 0.3})`;
      g.beginPath();
      g.ellipse(Math.random() * s, Math.random() * s, 4 + Math.random() * 10, 3 + Math.random() * 6, 0, 0, Math.PI * 2);
      g.fill();
    }
    grain(g, s, 400, 0.08);
  });
}

/** Rough boards for the gable ends of a shed. */
export function gableTexture() {
  return canvasTex(128, (g, s) => {
    boards(g, s, 6, ['#9b7b55', '#a8875f', '#8f7150'], true);
    grain(g, s, 400, 0.08);
  });
}

/** A steel plate: brushed, a little oily, rivets round the edge. Things slide on it. */
export function steelPlateTexture() {
  return canvasTex(128, (g, s) => {
    const grad = g.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, '#aab3bb');
    grad.addColorStop(0.5, '#d5dce1');
    grad.addColorStop(1, '#8f99a2');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.lineWidth = 1;
    for (let y = 2; y < s; y += 3) {
      g.beginPath();
      g.moveTo(0, y + Math.random());
      g.lineTo(s, y + Math.random());
      g.stroke();
    }
    g.fillStyle = '#6f7880';
    for (let i = 0; i < 4; i++) {
      for (const [x, y] of [[10 + i * 36, 10], [10 + i * 36, s - 10], [10, 10 + i * 36], [s - 10, 10 + i * 36]]) {
        g.beginPath();
        g.arc(x, y, 3, 0, Math.PI * 2);
        g.fill();
      }
    }
    bevel(g, s, 10, 0.3, 0.3);
    border(g, s, '#4b545c', 3);
  });
}

/** A window: a wooden frame and muntins round four panes of glass. */
export function windowTexture() {
  return canvasTex(128, (g, s) => {
    const grad = g.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, 'rgba(225,240,248,0.9)');
    grad.addColorStop(1, 'rgba(150,190,210,0.85)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineCap = 'round';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(24, 52);
    g.lineTo(48, 24);
    g.moveTo(82, 104);
    g.lineTo(104, 78);
    g.stroke();
    g.fillStyle = '#8a6a45';
    g.fillRect(0, 0, s, 10);
    g.fillRect(0, s - 10, s, 10);
    g.fillRect(0, 0, 10, s);
    g.fillRect(s - 10, 0, 10, s);
    g.fillRect(s / 2 - 3, 0, 6, s);
    g.fillRect(0, s / 2 - 3, s, 6);
    border(g, s, '#4a3520', 3);
  });
}

/** Sun-baked adobe: tan mud brick with straw in it and soft mortar lines. */
export function adobeTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#b98a5e';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(230,195,150,0.25)';
    for (let i = 0; i < 60; i++) g.fillRect(Math.random() * s, Math.random() * s, 4, 3);
    g.strokeStyle = 'rgba(225,190,120,0.5)';
    g.lineWidth = 1.5;
    for (let i = 0; i < 18; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 6 + Math.random() * 8, y + (Math.random() - 0.5) * 5);
      g.stroke();
    }
    g.fillStyle = '#d2ac83';
    g.fillRect(0, s / 2 - 3, s, 6);
    g.fillRect(s / 2 - 3, 0, 6, s / 2);
    g.fillRect(s / 4 - 3, s / 2, 6, s / 2);
    g.fillRect((s * 3) / 4 - 3, s / 2, 6, s / 2);
    grain(g, s, 600, 0.09);
    bevel(g, s, 10, 0.15, 0.3);
    border(g, s, '#6e4c30', 3);
  });
}

/** Plain weathered planks, for bridges and shelves. */
export function boardTexture() {
  return canvasTex(128, (g, s) => {
    boards(g, s, 4, ['#a8875f', '#9b7b55', '#b2916a']);
    grain(g, s, 400, 0.08);
    border(g, s, '#3d2b1a', 3);
  });
}

/** High desert dirt: tan soil, gravel, dry grass and the odd bit of sage. */
export function soilTexture() {
  return canvasTex(
    256,
    (g, s) => {
      g.fillStyle = '#c4a57a';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(160,125,85,0.25)' : 'rgba(215,190,150,0.25)';
        g.beginPath();
        g.ellipse(Math.random() * s, Math.random() * s, 10 + Math.random() * 30, 5 + Math.random() * 14, Math.random() * 3, 0, Math.PI * 2);
        g.fill();
      }
      for (let i = 0; i < 1400; i++) {
        const r = Math.random();
        g.fillStyle = r < 0.4 ? 'rgba(120,95,70,0.45)' : r < 0.75 ? 'rgba(235,215,185,0.4)' : 'rgba(110,110,105,0.4)';
        g.fillRect(Math.random() * s, Math.random() * s, 1.5 + Math.random() * 1.5, 1.5 + Math.random() * 1.5);
      }
      // Dry grass tufts and sage
      for (let i = 0; i < 90; i++) {
        const x = Math.random() * s;
        const y = Math.random() * s;
        g.strokeStyle = Math.random() < 0.6 ? 'rgba(190,170,110,0.7)' : 'rgba(125,140,105,0.7)';
        g.lineWidth = 1;
        for (let k = 0; k < 4; k++) {
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + (Math.random() - 0.5) * 6, y - 3 - Math.random() * 4);
          g.stroke();
        }
      }
    },
    40,
  );
}

/** A clear high desert sky: deep blue overhead, pale and hazy at the horizon. */
export function desertSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 512;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#2f6db3');
  grad.addColorStop(0.45, '#5f9bd6');
  grad.addColorStop(0.75, '#a9cbe6');
  grad.addColorStop(1, '#e9e2cf');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The sun: a bright disc with a soft glow round it. */
export function desertSunTexture() {
  return canvasTex(256, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, 'rgba(255,255,245,1)');
    grad.addColorStop(0.22, 'rgba(255,250,225,1)');
    grad.addColorStop(0.3, 'rgba(255,240,200,0.55)');
    grad.addColorStop(1, 'rgba(255,230,180,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });
}

/** The floating rock's top: packed dirt with gravel and dry grass. */
export function dirtTopTexture() {
  return canvasTex(256, (g, s) => {
    g.fillStyle = '#b39169';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1600; i++) {
      const r = Math.random();
      g.fillStyle = r < 0.45 ? 'rgba(110,85,60,0.4)' : r < 0.8 ? 'rgba(220,195,160,0.4)' : 'rgba(100,100,95,0.45)';
      g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      g.strokeStyle = 'rgba(185,165,105,0.75)';
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (Math.random() - 0.5) * 7, y - 3 - Math.random() * 5);
        g.stroke();
      }
    }
  });
}

// ---------------------------------------------------------------- kid mode: Christmas

function snowflake(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.save();
  g.translate(x, y);
  g.lineWidth = r * 0.22;
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, r);
    g.moveTo(0, r * 0.55);
    g.lineTo(r * 0.25, r * 0.8);
    g.moveTo(0, r * 0.55);
    g.lineTo(-r * 0.25, r * 0.8);
    g.stroke();
  }
  g.restore();
}

function star5(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

/** Wrapped presents. Each wrap is a paper colour, a pattern and a ribbon colour. */
const WRAPS = [
  { paper: '#d62839', dots: '#ffd6dc', ribbon: '#2fb36d' },
  { paper: '#1f9d55', dots: '#e8fff0', ribbon: '#e5383b' },
  { paper: '#2f6fd6', dots: '#ffd23f', ribbon: '#e5383b' },
  { paper: '#f5f0e6', dots: '#e5383b', ribbon: '#d62839' },
  { paper: '#d62839', dots: '#1f6b3a', ribbon: '#ffd23f' },
];

export function giftTextures() {
  return WRAPS.map((w, i) =>
    canvasTex(128, (g, s) => {
      const base = g.createLinearGradient(0, 0, s, s);
      base.addColorStop(0, w.paper);
      base.addColorStop(1, shade(w.paper, -0.12));
      g.fillStyle = base;
      g.fillRect(0, 0, s, s);
      g.fillStyle = w.dots;
      g.strokeStyle = w.dots;
      if (i === 0) {
        // Polka dots
        for (let y = 10; y < s; y += 20)
          for (let x = (y / 20) % 2 ? 20 : 10; x < s; x += 20) {
            g.beginPath();
            g.arc(x, y, 3.5, 0, Math.PI * 2);
            g.fill();
          }
      } else if (i === 1) {
        // Snowflakes
        for (const [x, y, r] of [[22, 24, 9], [96, 30, 7], [30, 100, 7], [102, 98, 9], [64, 64, 5]] as const) snowflake(g, x, y, r);
      } else if (i === 2) {
        // Gold stars
        for (let y = 14; y < s; y += 28)
          for (let x = (y / 28) % 2 ? 28 : 14; x < s; x += 28) star5(g, x, y, 6);
      } else if (i === 3) {
        // Candy stripes
        g.lineWidth = 7;
        for (let k = -s; k < s * 2; k += 22) {
          g.beginPath();
          g.moveTo(k, 0);
          g.lineTo(k + s, s);
          g.stroke();
        }
      } else {
        // Plaid
        g.globalAlpha = 0.35;
        for (let k = 8; k < s; k += 24) {
          g.fillRect(k, 0, 8, s);
          g.fillRect(0, k, s, 8);
        }
        g.globalAlpha = 0.6;
        g.fillStyle = '#8e3a74';
        for (let k = 18; k < s; k += 24) {
          g.fillRect(k, 0, 2, s);
          g.fillRect(0, k, s, 2);
        }
        g.globalAlpha = 1;
      }
      // Ribbon cross with a shadow and a shine
      g.fillStyle = 'rgba(40,10,40,0.25)';
      g.fillRect(s / 2 - 13, 0, 26, s);
      g.fillRect(0, s / 2 - 13, s, 26);
      g.fillStyle = w.ribbon;
      g.fillRect(s / 2 - 11, 0, 22, s);
      g.fillRect(0, s / 2 - 11, s, 22);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(s / 2 - 9, 0, 4, s);
      g.fillRect(0, s / 2 - 9, s, 4);
      g.fillStyle = 'rgba(0,0,0,0.15)';
      g.fillRect(s / 2 + 6, 0, 3, s);
      g.fillRect(0, s / 2 + 6, s, 3);
      grain(g, s);
      bevel(g, s);
      border(g, s, '#3b1f4f', 4);
    }),
  );
}

/** Lighten (+) or darken (-) a hex colour. */
function shade(hex: string, k: number) {
  const c = new THREE.Color(hex);
  return '#' + (k < 0 ? c.lerp(new THREE.Color('#000000'), -k) : c.lerp(new THREE.Color('#ffffff'), k)).getHexString();
}

export const RIBBON_COLORS = WRAPS.map((w) => w.ribbon);
export const PAPER_COLORS = WRAPS.map((w) => w.paper);

/** Snowy ground: drifts of white with a little desert dirt showing through. */
export function snowSandTexture() {
  return canvasTex(
    256,
    (g, s) => {
      g.fillStyle = '#f3f6fb';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 26; i++) {
        g.fillStyle = 'rgba(196,165,122,0.35)';
        g.beginPath();
        g.ellipse(Math.random() * s, Math.random() * s, 4 + Math.random() * 14, 2 + Math.random() * 6, Math.random() * 3, 0, Math.PI * 2);
        g.fill();
      }
      for (let y = 4; y < s; y += 11) {
        g.strokeStyle = Math.random() < 0.5 ? 'rgba(180,200,235,0.45)' : 'rgba(255,255,255,0.7)';
        g.lineWidth = 2;
        g.beginPath();
        for (let x = 0; x <= s; x += 8) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 3);
        g.stroke();
      }
      for (let i = 0; i < 700; i++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(170,190,230,0.35)' : 'rgba(255,255,255,0.8)';
        g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
      }
    },
    40,
  );
}

/** Christmas Eve over the desert: deep blue up top, pink and orange at the horizon. */
export function duskSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 512;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#16163f');
  grad.addColorStop(0.35, '#3a2a78');
  grad.addColorStop(0.62, '#a8458f');
  grad.addColorStop(0.82, '#ff7f5a');
  grad.addColorStop(1, '#ffb86b');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}


