import * as THREE from 'three';

// Every texture is painted on a canvas at startup, so the game ships no image files.


function canvasTex(size: number, paint: (g: CanvasRenderingContext2D, s: number) => void, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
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

function border(g: CanvasRenderingContext2D, s: number, color: string, w: number) {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.strokeRect(w / 2, w / 2, s - w, s - w);
}

/** Wrapped presents. Each wrap is a paper colour, a pattern and a ribbon colour. */
const WRAPS = [
  { paper: '#d62839', dots: '#ffd6dc', ribbon: '#2fb36d' },
  { paper: '#1f9d55', dots: '#c9f5d9', ribbon: '#e5383b' },
  { paper: '#2f6fd6', dots: '#ffffff', ribbon: '#ffd23f' },
  { paper: '#f5f0e6', dots: '#e5383b', ribbon: '#d62839' },
  { paper: '#ffb703', dots: '#fff3c4', ribbon: '#8e3a74' },
];

export function giftTextures() {
  return WRAPS.map((w, i) =>
    canvasTex(128, (g, s) => {
      g.fillStyle = w.paper;
      g.fillRect(0, 0, s, s);
      g.fillStyle = w.dots;
      if (i % 2 === 0) {
        for (let y = 10; y < s; y += 24)
          for (let x = (y / 24) % 2 ? 22 : 10; x < s; x += 24) {
            g.beginPath();
            g.arc(x, y, 4, 0, Math.PI * 2);
            g.fill();
          }
      } else {
        g.lineWidth = 7;
        g.strokeStyle = w.dots;
        for (let k = -s; k < s * 2; k += 26) {
          g.beginPath();
          g.moveTo(k, 0);
          g.lineTo(k + s, s);
          g.stroke();
        }
      }
      // Ribbon cross
      g.fillStyle = w.ribbon;
      g.fillRect(s / 2 - 11, 0, 22, s);
      g.fillRect(0, s / 2 - 11, s, 22);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(s / 2 - 11, 0, 5, s);
      g.fillRect(0, s / 2 - 11, s, 5);
      border(g, s, '#3b1f4f', 5);
    }),
  );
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

/** Pine 2x4 stud. */
export function studTexture() {
  return canvasTex(64, (g, s) => {
    g.fillStyle = '#e3b778';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(150,95,40,0.45)';
    g.lineWidth = 2;
    for (let x = 6; x < s; x += 9 + Math.random() * 6) {
      g.beginPath();
      g.moveTo(x, 0);
      g.bezierCurveTo(x + 4, s / 3, x - 4, (s * 2) / 3, x + 2, s);
      g.stroke();
    }
    g.fillStyle = 'rgba(120,70,30,0.5)';
    g.beginPath();
    g.ellipse(s * 0.6, s * 0.4, 4, 7, 0, 0, Math.PI * 2);
    g.fill();
  });
}

/** Drywall sheet: paper face, taped seam and screw dimples. */
export function drywallTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#efede6';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.fillRect(s / 2 - 7, 0, 14, s);
    g.fillStyle = 'rgba(120,115,105,0.55)';
    for (const x of [10, s / 2, s - 10]) for (let y = 14; y < s; y += 28) g.fillRect(x - 2, y - 2, 4, 4);
    g.strokeStyle = 'rgba(90,85,80,0.5)';
    g.lineWidth = 4;
    g.strokeRect(2, 2, s - 4, s - 4);
  });
}

export function concreteTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#c9c5bc';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 400; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(90,88,84,0.25)' : 'rgba(255,255,255,0.3)';
      g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
    g.strokeStyle = 'rgba(70,68,64,0.45)';
    g.lineWidth = 4;
    g.strokeRect(2, 2, s - 4, s - 4);
  });
}

/** Office glass: blue tint, a warm lit room behind it, a white frame. */
export function windowTexture() {
  return canvasTex(128, (g, s) => {
    const grad = g.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, '#bfe6ff');
    grad.addColorStop(1, '#5aa7e0');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,214,120,0.55)';
    g.fillRect(14, s * 0.55, s - 28, s * 0.3);
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(20, 60);
    g.lineTo(60, 20);
    g.stroke();
    g.strokeStyle = '#f4f4f4';
    g.lineWidth = 10;
    g.strokeRect(5, 5, s - 10, s - 10);
    g.fillStyle = '#f4f4f4';
    g.fillRect(s / 2 - 3, 0, 6, s);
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
      for (let i = 0; i < 900; i++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(255,220,170,0.35)' : 'rgba(190,100,50,0.25)';
        g.fillRect(Math.random() * s, Math.random() * s, 3, 3);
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

export function rockTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#b4573a';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(59,31,79,0.25)';
    for (let y = 18; y < s; y += 30) g.fillRect(0, y, s, 6);
    g.fillStyle = 'rgba(255,200,150,0.15)';
    for (let i = 0; i < 30; i++) g.fillRect(Math.random() * s, Math.random() * s, 8, 4);
  });
}

export function slabTexture() {
  return canvasTex(128, (g, s) => {
    const grad = g.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, '#ffd59a');
    grad.addColorStop(1, '#f0a868');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 40; i++) {
      g.beginPath();
      g.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 0, Math.PI * 2);
      g.fill();
    }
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

/** Three-band ramp for cartoon shading. */
export function toonRamp() {
  const data = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** Plain wooden crate, used for the gun's stand. */
export function crateTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#e8a052';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = '#a85d24';
    g.lineWidth = 14;
    g.beginPath();
    g.moveTo(12, 12);
    g.lineTo(s - 12, s - 12);
    g.stroke();
    border(g, s, '#a85d24', 18);
    border(g, s, '#3b1f4f', 5);
  });
}
