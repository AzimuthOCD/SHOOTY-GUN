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

function border(g: CanvasRenderingContext2D, s: number, color: string, w: number) {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.strokeRect(w / 2, w / 2, s - w, s - w);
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

export function plankTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#c97c3d';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(110,55,20,0.45)';
    g.lineWidth = 3;
    for (let y = 16; y < s; y += 26) {
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(s * 0.3, y + 6, s * 0.6, y - 6, s, y);
      g.stroke();
    }
    // A string of little lights along the shelf
    g.strokeStyle = '#1f6b3a';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, s * 0.5);
    g.quadraticCurveTo(s * 0.25, s * 0.7, s * 0.5, s * 0.5);
    g.quadraticCurveTo(s * 0.75, s * 0.7, s, s * 0.5);
    g.stroke();
    const bulbs = ['#ff4f5e', '#ffd23f', '#3ee07c', '#4fb3ff'];
    for (let i = 0; i < 4; i++) {
      g.fillStyle = bulbs[i];
      g.beginPath();
      g.ellipse(s * (0.125 + i * 0.25), s * 0.62, 7, 10, 0, 0, Math.PI * 2);
      g.fill();
    }
    grain(g, s);
    bevel(g, s);
    border(g, s, '#3b1f4f', 6);
  });
}

/** Adobe brick: heavy, sun-baked, with a bit of straw in it. */
export function stoneTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#c4703f';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,210,160,0.25)';
    for (let i = 0; i < 50; i++) g.fillRect(Math.random() * s, Math.random() * s, 5, 4);
    g.strokeStyle = 'rgba(240,200,120,0.6)';
    g.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 8 + Math.random() * 8, y + (Math.random() - 0.5) * 6);
      g.stroke();
    }
    // Mortar lines: two courses of brick
    g.fillStyle = '#e8b98a';
    g.fillRect(0, s / 2 - 4, s, 8);
    g.fillRect(s / 2 - 4, 0, 8, s / 2);
    g.fillRect(s / 4 - 4, s / 2, 8, s / 2);
    g.fillRect((s * 3) / 4 - 4, s / 2, 8, s / 2);
    grain(g, s);
    bevel(g, s);
    border(g, s, '#3b1f4f', 6);
  });
}

/** Ice block: rare in Arizona, so it shatters easily. */
export function glassTexture() {
  return canvasTex(128, (g, s) => {
    const grad = g.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, 'rgba(235,250,255,0.95)');
    grad.addColorStop(1, 'rgba(160,220,255,0.9)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineCap = 'round';
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(26, 74);
    g.lineTo(58, 30);
    g.moveTo(56, 98);
    g.lineTo(88, 54);
    g.stroke();
    // Frost speckles
    g.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 30; i++) g.fillRect(Math.random() * s, Math.random() * s, 3, 3);
    bevel(g, s, 14, 0.5, 0.15);
    border(g, s, '#4a9fd1', 7);
  });
}

export function tntTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#e5383b';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#fff3c4';
    g.fillRect(0, s * 0.33, s, s * 0.34);
    g.fillStyle = '#3b1f4f';
    g.font = 'bold 40px "Lilita One", Arial Black, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('TNT', s / 2, s / 2 + 2);
    // Holly sprig in the corner
    g.fillStyle = '#1f9d55';
    for (const [x, y, r] of [
      [18, 16, 0.5],
      [36, 14, -0.5],
    ] as const) {
      g.beginPath();
      g.ellipse(x, y, 13, 6, r, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#ffd23f';
    g.beginPath();
    g.arc(27, 22, 5, 0, Math.PI * 2);
    g.arc(32, 26, 5, 0, Math.PI * 2);
    g.fill();
    grain(g, s);
    bevel(g, s);
    border(g, s, '#3b1f4f', 6);
  });
}

/** Candy-cane striped drum. */
export function barrelSideTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#fff7f2';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = '#e5383b';
    g.lineWidth = 14;
    for (let k = -s; k < s * 2; k += 34) {
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k + s * 0.6, s);
      g.stroke();
    }
    g.fillStyle = '#1f9d55';
    g.fillRect(0, 0, s, 10);
    g.fillRect(0, s - 10, s, 10);
    grain(g, s);
    // Round shading: bright down the middle, darker toward the edges
    const r = g.createLinearGradient(0, 0, s, 0);
    r.addColorStop(0, 'rgba(40,10,40,0.25)');
    r.addColorStop(0.4, 'rgba(255,255,255,0.15)');
    r.addColorStop(1, 'rgba(40,10,40,0.25)');
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
  });
}

export function barrelTopTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#fff7f2';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#e5383b';
    for (let i = 0; i < 8; i += 2) {
      g.beginPath();
      g.moveTo(s / 2, s / 2);
      g.arc(s / 2, s / 2, s / 2, (i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#1f9d55';
    g.beginPath();
    g.arc(s / 2, s / 2, 12, 0, Math.PI * 2);
    g.fill();
  });
}

/** Tall column: cream stone wrapped in a garland with red berries. */
export function pillarTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#f5ecd7';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(200,170,130,0.35)';
    for (let x = 8; x < s; x += 21) g.fillRect(x, 0, 5, s);
    g.strokeStyle = '#1f9d55';
    g.lineWidth = 12;
    for (let k = -s; k < s * 2; k += 64) {
      g.beginPath();
      g.moveTo(k, s);
      g.lineTo(k + s * 0.5, 0);
      g.stroke();
    }
    g.fillStyle = '#e5383b';
    for (let k = -s; k < s * 2; k += 64) {
      for (const t of [0.2, 0.5, 0.8]) {
        g.beginPath();
        g.arc(k + s * 0.5 * t, s - s * t, 5, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
}

/** Gingerbread with white icing dots, for the roof ends. */
export function gingerTexture() {
  const t = canvasTex(128, (g, s) => {
    g.fillStyle = '#9c5a2e';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#fff7f2';
    for (let y = 20; y < s; y += 30) {
      for (let x = 14 + ((y / 30) % 2) * 14; x < s; x += 28) {
        g.beginPath();
        g.arc(x, y, 4, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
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

export function sandTexture() {
  return canvasTex(
    256,
    (g, s) => {
      g.fillStyle = '#e9a062';
      g.fillRect(0, 0, s, s);
      // Wind ripples
      for (let y = 4; y < s; y += 9) {
        g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,220,170,0.4)' : 'rgba(190,100,50,0.25)';
        g.lineWidth = 2;
        g.beginPath();
        for (let x = 0; x <= s; x += 8) g.lineTo(x, y + Math.sin(x * 0.06 + y) * 3);
        g.stroke();
      }
      for (let i = 0; i < 900; i++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(255,220,170,0.35)' : 'rgba(190,100,50,0.25)';
        g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
      }
      // A light dusting of snow
      for (let i = 0; i < 260; i++) {
        g.fillStyle = `rgba(255,255,255,${0.35 + Math.random() * 0.4})`;
        g.beginPath();
        g.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 2.5, 0, Math.PI * 2);
        g.fill();
      }
    },
    40,
  );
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
    g.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 60; i++) {
      g.beginPath();
      g.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 0, Math.PI * 2);
      g.fill();
    }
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
      g.fillStyle = 'rgba(40,10,40,0.12)';
      g.fillRect(Math.random() * s, Math.random() * s * 0.5, 2 + Math.random() * 3, 30 + Math.random() * 90);
    }
    const shadow = g.createLinearGradient(0, 0, 0, s);
    shadow.addColorStop(0, 'rgba(255,220,200,0.15)');
    shadow.addColorStop(1, 'rgba(40,10,50,0.35)');
    g.fillStyle = shadow;
    g.fillRect(0, 0, s, s);
  });
}

/** Vertical sunset gradient for the sky. */
/** Winter dusk over the desert: deep blue up top, pink and orange at the horizon. */
export function skyTexture() {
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

/** Big striped retro sun, drawn on a transparent canvas. */
export function sunTexture() {
  return canvasTex(256, (g, s) => {
    g.save();
    g.beginPath();
    g.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2);
    g.clip();
    const grad = g.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, '#fff2a8');
    grad.addColorStop(1, '#ff9a3c');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 6; i++) {
      const y = s * 0.55 + i * 18;
      g.fillRect(0, y, s, 3 + i * 1.8);
    }
    g.restore();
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

/** Wooden ammo crate for the cannon stand. */
export function crateTexture() {
  return canvasTex(128, (g, s) => {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? '#d9924a' : '#e8a052';
      g.fillRect(0, (i * s) / 4, s, s / 4);
      g.strokeStyle = 'rgba(120,60,20,0.35)';
      g.lineWidth = 1.5;
      for (let k = 0; k < 3; k++) {
        const y = (i * s) / 4 + 6 + k * 8;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(s * 0.3, y + 3, s * 0.7, y - 3, s, y);
        g.stroke();
      }
      g.fillStyle = 'rgba(60,25,10,0.5)';
      g.fillRect(0, ((i + 1) * s) / 4 - 2, s, 2);
    }
    g.strokeStyle = '#a85d24';
    g.lineWidth = 14;
    g.beginPath();
    g.moveTo(12, 12);
    g.lineTo(s - 12, s - 12);
    g.stroke();
    border(g, s, '#a85d24', 18);
    g.fillStyle = '#6b6f86';
    for (const [x, y] of [[9, 9], [s - 9, 9], [9, s - 9], [s - 9, s - 9]]) {
      g.beginPath();
      g.arc(x, y, 3, 0, Math.PI * 2);
      g.fill();
    }
    grain(g, s);
    bevel(g, s);
    border(g, s, '#3b1f4f', 4);
  });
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
export function safeTexture() {
  return canvasTex(128, (g, s) => {
    const grad = g.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, '#7f93a8');
    grad.addColorStop(0.5, '#56687c');
    grad.addColorStop(1, '#3a4858');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    // Brushed lines
    g.strokeStyle = 'rgba(255,255,255,0.06)';
    g.lineWidth = 1;
    for (let y = 4; y < s; y += 3) {
      g.beginPath();
      g.moveTo(0, y + Math.random());
      g.lineTo(s, y + Math.random());
      g.stroke();
    }
    // Door seam
    g.strokeStyle = '#25303c';
    g.lineWidth = 3;
    g.strokeRect(14, 14, s - 28, s - 28);
    // Dial
    g.fillStyle = '#c9d2dc';
    g.beginPath();
    g.arc(s / 2, s / 2, 22, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#25303c';
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = '#25303c';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillRect(s / 2 + Math.cos(a) * 17 - 1, s / 2 + Math.sin(a) * 17 - 1, 2.5, 2.5);
    }
    g.beginPath();
    g.arc(s / 2, s / 2, 7, 0, Math.PI * 2);
    g.fill();
    // Handle
    g.fillStyle = '#ffd23f';
    g.fillRect(s / 2 + 30, s / 2 - 14, 7, 28);
    // Rivets
    g.fillStyle = '#a8b6c4';
    for (const x of [8, s - 8]) for (const y of [8, s - 8]) {
      g.beginPath();
      g.arc(x, y, 3.2, 0, Math.PI * 2);
      g.fill();
    }
    bevel(g, s, 12, 0.35, 0.35);
    border(g, s, '#1d2630', 6);
  });
}

/** A one-ton iron weight. It never breaks and doesn't count: it's there to drop on things. */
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

/** Slippery blue ice: anything sitting on it slides when it's hit. */
export function iceTexture() {
  return canvasTex(128, (g, s) => {
    const grad = g.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, '#d8f6ff');
    grad.addColorStop(1, '#7fd0f0');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    // Cracks and bubbles
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(20, 100);
    g.lineTo(44, 78);
    g.lineTo(40, 60);
    g.lineTo(66, 40);
    g.moveTo(44, 78);
    g.lineTo(70, 86);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 14; i++) {
      g.beginPath();
      g.arc(Math.random() * s, Math.random() * s, 1.5 + Math.random() * 2.5, 0, Math.PI * 2);
      g.fill();
    }
    bevel(g, s, 16, 0.6, 0.12);
    border(g, s, '#3d93c2', 6);
  });
}
