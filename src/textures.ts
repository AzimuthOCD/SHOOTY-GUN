import * as THREE from 'three';

// Every texture is painted on a canvas at startup, so the game ships no image files.

const INK = '#3b1f4f';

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

export function crateTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#e8a052';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(150,80,30,0.35)';
    g.lineWidth = 3;
    for (let y = 22; y < s; y += 22) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(s, y);
      g.stroke();
    }
    g.strokeStyle = '#a85d24';
    g.lineWidth = 14;
    g.beginPath();
    g.moveTo(12, 12);
    g.lineTo(s - 12, s - 12);
    g.stroke();
    border(g, s, '#a85d24', 18);
    border(g, s, INK, 5);
  });
}

export function plankTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#d98b45';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(120,60,20,0.45)';
    g.lineWidth = 3;
    for (let y = 16; y < s; y += 26) {
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(s * 0.3, y + 6, s * 0.6, y - 6, s, y);
      g.stroke();
    }
    border(g, s, INK, 6);
  });
}

export function stoneTexture() {
  return canvasTex(128, (g, s) => {
    const grad = g.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, '#c9d0dc');
    grad.addColorStop(1, '#8b95a8');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(59,31,79,0.12)';
    for (let i = 0; i < 40; i++) g.fillRect(Math.random() * s, Math.random() * s, 6, 6);
    g.strokeStyle = 'rgba(59,31,79,0.5)';
    g.lineWidth = 4;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(30, 20);
    g.lineTo(55, 55);
    g.lineTo(40, 90);
    g.moveTo(85, 100);
    g.lineTo(100, 70);
    g.stroke();
    border(g, s, INK, 6);
  });
}

export function glassTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = 'rgba(200,240,255,0.9)';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = '#ffffff';
    g.lineCap = 'round';
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(28, 76);
    g.lineTo(62, 30);
    g.moveTo(56, 98);
    g.lineTo(90, 52);
    g.stroke();
    border(g, s, '#2b6f9c', 7);
  });
}

export function tntTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#e5383b';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#fff3c4';
    g.fillRect(0, s * 0.33, s, s * 0.34);
    g.fillStyle = INK;
    g.font = 'bold 40px "Lilita One", Arial Black, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('TNT', s / 2, s / 2 + 2);
    border(g, s, INK, 6);
  });
}

export function barrelSideTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#2f8cff';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.fillRect(s * 0.15, 0, s * 0.08, s);
    g.fillStyle = '#fff7e8';
    for (const y of [10, s - 26]) {
      g.fillRect(0, y, s, 16);
      g.fillStyle = INK;
      g.fillRect(0, y + 6, s, 4);
      g.fillStyle = '#fff7e8';
    }
  });
}

export function barrelTopTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#2f8cff';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = '#fff7e8';
    g.lineWidth = 10;
    g.beginPath();
    g.arc(s / 2, s / 2, s * 0.36, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = INK;
    g.beginPath();
    g.arc(s * 0.65, s * 0.4, 8, 0, Math.PI * 2);
    g.fill();
  });
}

export function sandTexture() {
  return canvasTex(
    256,
    (g, s) => {
      g.fillStyle = '#f2a65a';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(255,220,170,0.35)' : 'rgba(190,100,50,0.25)';
        g.fillRect(Math.random() * s, Math.random() * s, 3, 3);
      }
      g.strokeStyle = 'rgba(255,230,180,0.5)';
      g.lineWidth = 3;
      for (let i = 0; i < 10; i++) {
        const x = Math.random() * s;
        const y = Math.random() * s;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + 20, y - 5, x + 50, y);
        g.stroke();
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
    g.fillStyle = 'rgba(180,90,50,0.2)';
    for (let i = 0; i < 25; i++) g.fillRect(Math.random() * s, Math.random() * s, 5, 5);
  });
}

/** Vertical sunset gradient for the sky. */
export function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 512;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#3a1f6b');
  grad.addColorStop(0.35, '#7a2f86');
  grad.addColorStop(0.62, '#d2468a');
  grad.addColorStop(0.82, '#ff8a3d');
  grad.addColorStop(1, '#ffc46b');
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
