import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as tex from './textures';

// World units: 1 unit = 1 block. y is up, the tower sits down the -z axis.
export const ROCK_Z = -14;
export const ROCK_TOP = 3;
export const GUN_PIVOT = new THREE.Vector3(0, 2.5, 2.2);
export const GUN_SCALE = 0.8;
export const BARREL_LEN = 1.75 * GUN_SCALE;
const CAM_POS = new THREE.Vector3(0, 3.7, 7.2);
const CAM_LOOK = new THREE.Vector3(0, 4.9, ROCK_Z);

export type BlockKind = 'crate' | 'stone' | 'glass' | 'barrel' | 'tnt' | 'plank';

export const BLOCK_COLORS: Record<BlockKind, string> = {
  crate: '#e8a052',
  stone: '#a4adbd',
  glass: '#a8e8ff',
  barrel: '#2f8cff',
  tnt: '#e5383b',
  plank: '#d98b45',
};

export const BALL_COLORS = ['#ff4f9a', '#ffd23f', '#3ee07c', '#4fb3ff', '#b06bff'];

const INK = new THREE.Color('#3b1f4f');
const ramp = tex.toonRamp();

function toon(params: THREE.MeshToonMaterialParameters) {
  return new THREE.MeshToonMaterial({ gradientMap: ramp, ...params });
}

// ---------------------------------------------------------------- renderer

export const renderer = new THREE.WebGLRenderer({
  canvas: document.getElementById('game') as HTMLCanvasElement,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

export const scene = new THREE.Scene();
scene.background = tex.skyTexture();
scene.fog = new THREE.Fog('#f08a5a', 70, 190);

export const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);

export function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  const aspect = w / h;
  camera.aspect = aspect;
  // Portrait screens are narrow, so widen the view to keep the whole tower in shot.
  camera.fov = aspect >= 1.2 ? 50 : aspect >= 0.9 ? 56 : 66;
  camera.updateProjectionMatrix();
}

let shake = 0;
export function addShake(amount: number) {
  shake = Math.max(shake, amount);
}

export function updateCamera(dt: number) {
  shake = Math.max(0, shake - dt * 2.5);
  camera.position.copy(CAM_POS);
  camera.position.x += (Math.random() - 0.5) * shake;
  camera.position.y += (Math.random() - 0.5) * shake;
  camera.lookAt(CAM_LOOK);
}

// ---------------------------------------------------------------- lights

scene.add(new THREE.HemisphereLight('#ffd6f0', '#c9783f', 1.6));
const sunLight = new THREE.DirectionalLight('#fff0d8', 2.4);
sunLight.position.set(9, 22, 6);
sunLight.target.position.set(0, 4, ROCK_Z);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -14;
sunLight.shadow.camera.right = 14;
sunLight.shadow.camera.top = 16;
sunLight.shadow.camera.bottom = -10;
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 60;
sunLight.shadow.bias = -0.0008;
scene.add(sunLight, sunLight.target);

// ---------------------------------------------------------------- environment

const sand = new THREE.Mesh(
  new THREE.PlaneGeometry(600, 600),
  toon({ map: tex.sandTexture(), color: '#ffffff' }),
);
sand.rotation.x = -Math.PI / 2;
sand.receiveShadow = true;
scene.add(sand);

const sun = new THREE.Mesh(
  new THREE.PlaneGeometry(70, 70),
  new THREE.MeshBasicMaterial({ map: tex.sunTexture(), transparent: true, fog: false, depthWrite: false }),
);
sun.position.set(18, 30, -170);
scene.add(sun);

function mesa(x: number, z: number, w: number, h: number, color: string) {
  const geo = new THREE.CylinderGeometry(w * 0.75, w, h, 7, 1);
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, flatShading: true }));
  m.position.set(x, h / 2 - 0.5, z);
  m.rotation.y = Math.random() * Math.PI;
  scene.add(m);
}
const mesaRnd = (() => {
  let s = 11;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
})();
for (let i = 0; i < 14; i++) {
  const side = i % 2 === 0 ? -1 : 1;
  const x = side * (14 + mesaRnd() * 80);
  const z = -70 - mesaRnd() * 80;
  mesa(x, z, 8 + mesaRnd() * 12, 10 + mesaRnd() * 24, i % 3 === 0 ? '#8e3a74' : '#a8467a');
}
mesa(-4, -150, 22, 18, '#7c3270');
mesa(38, -120, 16, 26, '#8e3a74');

const cactusMat = toon({ color: '#2fb36d' });
function cactus(x: number, z: number, s: number) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 2.6, 6, 12), cactusMat);
  trunk.position.y = 1.6;
  g.add(trunk);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.9, 6, 10), cactusMat);
    arm.position.set(side * 0.65, 1.8 + (side > 0 ? 0.5 : 0), 0);
    const elbow = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.5, 6, 10), cactusMat);
    elbow.rotation.z = Math.PI / 2;
    elbow.position.set(side * 0.38, 1.4 + (side > 0 ? 0.5 : 0), 0);
    g.add(arm, elbow);
  }
  g.traverse((o) => (o.castShadow = true));
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  scene.add(g);
}
cactus(-9, -8, 1.2);
cactus(10, -20, 1.4);
cactus(-14, -26, 1.6);
cactus(7, -4, 0.9);
cactus(-20, -45, 2);
cactus(22, -40, 2);

// Puffy clouds that drift across the sky
const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffd7ec', fog: false, transparent: true, opacity: 0.9 });
const clouds: THREE.Group[] = [];
for (let i = 0; i < 6; i++) {
  const c = new THREE.Group();
  for (let j = 0; j < 4; j++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(2.2 + Math.random() * 1.8, 12, 10), cloudMat);
    puff.position.set(j * 2.6 - 4, Math.random() * 1.4, Math.random() * 1.5);
    puff.scale.y = 0.65;
    c.add(puff);
  }
  c.position.set(-80 + i * 32, 32 + Math.random() * 18, -110 - Math.random() * 40);
  clouds.push(c);
  scene.add(c);
}

// ---------------------------------------------------------------- floating rock

const rock = new THREE.Group();
scene.add(rock);
const rockMat = new THREE.MeshLambertMaterial({ map: tex.rockTexture(), flatShading: true });
const slabMat = toon({ map: tex.slabTexture() });
const shadowBlob = new THREE.Mesh(
  new THREE.CircleGeometry(1, 32),
  new THREE.MeshBasicMaterial({ color: '#7a2a40', transparent: true, opacity: 0.25, depthWrite: false }),
);
shadowBlob.rotation.x = -Math.PI / 2;
shadowBlob.position.set(0, 0.02, ROCK_Z);
scene.add(shadowBlob);

/** Rebuilds the floating rock so its flat top fits the tower footprint. */
export function setRock(width: number, depth: number) {
  rock.clear();
  const slab = new THREE.Mesh(new RoundedBoxGeometry(width, 0.6, depth, 3, 0.18), slabMat);
  slab.position.set(0, ROCK_TOP - 0.3, ROCK_Z);
  slab.castShadow = slab.receiveShadow = true;
  const coneR = Math.max(width, depth) * 0.72;
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(coneR, 0.25, ROCK_TOP - 0.7, 6, 3), rockMat);
  cone.scale.set(width / (coneR * 1.45), 1, depth / (coneR * 1.45));
  cone.position.set(0, (ROCK_TOP - 0.6) / 2 + 0.25, ROCK_Z);
  cone.castShadow = true;
  // Rough up the cone so it reads as rock
  const pos = cone.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < (ROCK_TOP - 0.7) / 2 - 0.01) {
      pos.setX(i, pos.getX(i) * (0.85 + Math.random() * 0.3));
      pos.setZ(i, pos.getZ(i) * (0.85 + Math.random() * 0.3));
    }
  }
  cone.geometry.computeVertexNormals();
  rock.add(slab, cone);
  shadowBlob.scale.set(width * 0.6, depth * 0.6, 1);
}

// ---------------------------------------------------------------- blocks

const geoCache = new Map<string, THREE.BufferGeometry>();
function boxGeo(w: number, h: number, d: number) {
  const key = `${w.toFixed(3)}x${h.toFixed(3)}x${d.toFixed(3)}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, 2, Math.min(0.08, h * 0.3));
    geoCache.set(key, g);
  }
  return g;
}

const blockMaps = {
  crate: tex.crateTexture(),
  stone: tex.stoneTexture(),
  glass: tex.glassTexture(),
  tnt: tex.tntTexture(),
  plank: tex.plankTexture(),
  barrelSide: tex.barrelSideTexture(),
  barrelTop: tex.barrelTopTexture(),
};

export function makeBlockMesh(kind: BlockKind, w: number, h: number, d: number): THREE.Mesh {
  let mesh: THREE.Mesh;
  if (kind === 'barrel') {
    const side = toon({ map: blockMaps.barrelSide });
    const top = toon({ map: blockMaps.barrelTop });
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, h, 20), [side, top, top]);
  } else if (kind === 'glass') {
    mesh = new THREE.Mesh(
      boxGeo(w, h, d),
      toon({ map: blockMaps.glass, transparent: true, opacity: 0.7, color: '#d9f6ff' }),
    );
  } else {
    const map = blockMaps[kind];
    if (kind === 'plank') {
      const m = map.clone();
      m.wrapS = m.wrapT = THREE.RepeatWrapping;
      m.repeat.set(Math.max(1, Math.round(w)), 1);
      mesh = new THREE.Mesh(boxGeo(w, h, d), toon({ map: m }));
    } else {
      mesh = new THREE.Mesh(boxGeo(w, h, d), toon({ map }));
    }
  }
  mesh.castShadow = kind !== 'glass';
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

/** Briefly lights a block up white when a ball hits it. */
export function setFlash(mesh: THREE.Mesh, amount: number) {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const m of mats) (m as THREE.MeshToonMaterial).emissive?.setScalar(amount * 0.6);
}

export function disposeMesh(mesh: THREE.Object3D) {
  scene.remove(mesh);
  mesh.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (!m) return;
    for (const mat of Array.isArray(m) ? m : [m]) {
      // Plank textures are per-block clones; everything else is shared.
      const map = (mat as THREE.MeshToonMaterial).map;
      if (map && !(Object.values(blockMaps) as THREE.Texture[]).includes(map)) map.dispose();
      mat.dispose();
    }
  });
}

// ---------------------------------------------------------------- balls

const ballGeo = new THREE.SphereGeometry(1, 24, 18);
const ballMats = new Map<string, THREE.Material>();
const bombMat = toon({ color: '#2a2233' });
export function makeBallMesh(r: number, color: string, bomb: boolean) {
  let mat = ballMats.get(color);
  if (!mat) {
    mat = toon({ color });
    ballMats.set(color, mat);
  }
  const mesh = new THREE.Mesh(ballGeo, bomb ? bombMat : mat);
  mesh.scale.setScalar(r);
  mesh.castShadow = true;
  if (bomb) {
    const fuse = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#ffd23f' }),
    );
    fuse.position.y = 1.1;
    mesh.add(fuse);
  }
  scene.add(mesh);
  return mesh;
}

// ---------------------------------------------------------------- gun

export interface GunRig {
  group: THREE.Group;
  pupils: THREE.Mesh[];
  lids: THREE.Mesh[];
  tank: THREE.MeshToonMaterial;
  body: THREE.Group;
}

function buildGun(): GunRig {
  const outer = new THREE.Group();
  outer.position.copy(GUN_PIVOT);
  scene.add(outer);

  // Stand: a crate with a swivel post (doesn't rotate with the gun)
  const stand = new THREE.Group();
  const crate = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.9, 1.5, 2, 0.08), toon({ map: blockMaps.crate }));
  crate.position.y = -GUN_PIVOT.y + 0.45;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, GUN_PIVOT.y - 0.9, 12), toon({ color: '#6b6f86' }));
  post.position.y = -(GUN_PIVOT.y - 0.9) / 2;
  stand.add(crate, post);
  outer.add(stand);

  // Aiming part: rotation.y is yaw, rotation.x is pitch.
  const body = new THREE.Group();
  body.rotation.order = 'YXZ';
  body.scale.setScalar(GUN_SCALE);
  outer.add(body);

  const teal = toon({ color: '#2fd3c3' });
  const orange = toon({ color: '#ff8a1f' });
  const yellow = toon({ color: '#ffd23f' });
  const ink = new THREE.MeshBasicMaterial({ color: INK });

  const shell = new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.78, 1.5, 4, 0.3), teal);
  shell.position.set(0, 0, 0.35);
  const stripe = new THREE.Mesh(new RoundedBoxGeometry(1.03, 0.12, 1.2, 2, 0.05), toon({ color: '#fff7e8' }));
  stripe.position.set(0, -0.16, 0.35);
  const grip = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.7, 0.4, 2, 0.12), toon({ color: '#127f84' }));
  grip.position.set(0, -0.55, 0.75);
  grip.rotation.x = -0.35;

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.2, 20), orange);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, -0.85);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 24), yellow);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0.02, -1.5);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), ink);
  hole.position.set(0, 0.02, -1.66);
  hole.rotation.y = Math.PI;

  // Goo tank on top
  const tankMat = toon({ color: '#ff4f9a', transparent: true, opacity: 0.92 });
  const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.7, 6, 14), tankMat);
  tank.rotation.x = Math.PI / 2;
  tank.position.set(-0.62, 0.1, 0.3);
  const tankCap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 12), yellow);
  tankCap.rotation.x = Math.PI / 2;
  tankCap.position.set(-0.62, 0.1, -0.3);

  body.add(shell, stripe, grip, barrel, ring, hole, tank, tankCap);

  // Googly eyes on the back, looking at the player
  const pupils: THREE.Mesh[] = [];
  const lids: THREE.Mesh[] = [];
  const white = toon({ color: '#ffffff' });
  for (const x of [-0.24, 0.24]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), white);
    eye.scale.z = 0.5;
    eye.position.set(x, 0.18, 1.1);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), ink);
    pupil.position.set(x, 0.18, 1.19);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 14, 0, Math.PI * 2, 0, Math.PI / 2), teal);
    lid.scale.z = 0.55;
    lid.position.set(x, 0.18, 1.1);
    lid.visible = false;
    body.add(eye, pupil, lid);
    pupils.push(pupil);
    lids.push(lid);
  }

  outer.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  return { group: outer, pupils, lids, tank: tankMat, body };
}

export const gunRig = buildGun();

export function poseGun(yaw: number, pitch: number, recoil: number, blink: number, look: THREE.Vector2, tint: string | null) {
  gunRig.body.rotation.y = yaw;
  gunRig.body.rotation.x = pitch;
  gunRig.body.position.set(0, 0, recoil * 0.3);
  gunRig.lids.forEach((l) => (l.visible = blink > 0.3));
  gunRig.pupils.forEach((p, i) => {
    p.position.x = (i === 0 ? -0.24 : 0.24) + look.x * 0.07;
    p.position.y = 0.18 + look.y * 0.07;
  });
  gunRig.tank.color.set(tint ?? '#ff4f9a');
}

// ---------------------------------------------------------------- aim dots

const dotMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthTest: false });
const dotGeo = new THREE.SphereGeometry(0.09, 10, 8);
const dots: THREE.Mesh[] = [];
for (let i = 0; i < 24; i++) {
  const d = new THREE.Mesh(dotGeo, dotMat);
  d.renderOrder = 10;
  d.visible = false;
  scene.add(d);
  dots.push(d);
}

export function showAim(points: THREE.Vector3[] | null, t: number) {
  dots.forEach((d, i) => {
    const p = points?.[i];
    d.visible = !!p;
    if (p) {
      d.position.copy(p);
      d.scale.setScalar(1 + Math.sin(t * 10 - i * 0.6) * 0.2);
    }
  });
}

// ---------------------------------------------------------------- particles

const MAX_PARTS = 600;
const partMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  MAX_PARTS,
);
partMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
partMesh.frustumCulled = false;
scene.add(partMesh);

interface Part {
  p: THREE.Vector3;
  v: THREE.Vector3;
  rot: THREE.Euler;
  spin: THREE.Vector3;
  life: number;
  max: number;
  size: number;
  color: THREE.Color;
  gravity: number;
}
const parts: Part[] = [];
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();

export function burst(pos: THREE.Vector3, color: string, count: number, speed = 6, size = 0.22, gravity = 18) {
  const c = new THREE.Color(color);
  for (let i = 0; i < count && parts.length < MAX_PARTS; i++) {
    const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5).normalize();
    const life = 0.5 + Math.random() * 0.6;
    parts.push({
      p: pos.clone(),
      v: dir.multiplyScalar(speed * (0.4 + Math.random() * 0.6)),
      rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0),
      spin: new THREE.Vector3(Math.random() * 10, Math.random() * 10, 0),
      life,
      max: life,
      size: size * (0.6 + Math.random() * 0.8),
      color: c,
      gravity,
    });
  }
}

export function confetti() {
  for (let i = 0; i < 160 && parts.length < MAX_PARTS; i++) {
    const life = 2 + Math.random() * 1.5;
    parts.push({
      p: new THREE.Vector3((Math.random() - 0.5) * 16, 14 + Math.random() * 6, ROCK_Z + 4 + Math.random() * 6),
      v: new THREE.Vector3((Math.random() - 0.5) * 2, -2 - Math.random() * 2, 0),
      rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0),
      spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, 0),
      life,
      max: life,
      size: 0.25,
      color: new THREE.Color(BALL_COLORS[i % BALL_COLORS.length]),
      gravity: 1.5,
    });
  }
}

// Expanding fireball spheres for explosions
const blastMat = new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, depthWrite: false });
const blasts: { mesh: THREE.Mesh; life: number; radius: number }[] = [];
export function fireball(pos: THREE.Vector3, radius: number) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), blastMat.clone());
  mesh.position.copy(pos);
  scene.add(mesh);
  blasts.push({ mesh, life: 0.4, radius });
  burst(pos, '#ffd23f', 24, 9, 0.3, 4);
  burst(pos, '#ff6a2e', 24, 7, 0.35, 4);
  burst(pos, '#5b4a6b', 14, 4, 0.45, -2);
}

export function updateEffects(dt: number, t: number) {
  let n = 0;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) {
      parts.splice(i, 1);
      continue;
    }
    p.v.y -= p.gravity * dt;
    p.p.addScaledVector(p.v, dt);
    p.rot.x += p.spin.x * dt;
    p.rot.y += p.spin.y * dt;
  }
  for (const p of parts) {
    const s = p.size * Math.min(1, (p.life / p.max) * 2);
    tmpQ.setFromEuler(p.rot);
    tmpS.setScalar(s);
    tmpM.compose(p.p, tmpQ, tmpS);
    partMesh.setMatrixAt(n, tmpM);
    partMesh.setColorAt(n, p.color);
    n++;
  }
  partMesh.count = n;
  partMesh.instanceMatrix.needsUpdate = true;
  if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;

  for (let i = blasts.length - 1; i >= 0; i--) {
    const b = blasts[i];
    b.life -= dt;
    const k = 1 - b.life / 0.4;
    b.mesh.scale.setScalar(0.3 + k * b.radius);
    (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 * (1 - k));
    if (b.life <= 0) {
      scene.remove(b.mesh);
      (b.mesh.material as THREE.Material).dispose();
      b.mesh.geometry.dispose();
      blasts.splice(i, 1);
    }
  }

  clouds.forEach((c, i) => {
    c.position.x += dt * (1 + i * 0.3);
    if (c.position.x > 110) c.position.x = -110;
  });
  sun.position.y = 30 + Math.sin(t * 0.2) * 0.5;
}

export function clearEffects() {
  parts.length = 0;
  for (const b of blasts) scene.remove(b.mesh);
  blasts.length = 0;
}

// ---------------------------------------------------------------- picking

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const towerPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -ROCK_Z);

/** Finds what the player tapped: a block face if any, otherwise a point level with the tower. */
export function pick(clientX: number, clientY: number, targets: THREE.Object3D[]): THREE.Vector3 {
  ndc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects([...targets, ...rock.children], false);
  if (hits.length) return hits[0].point.clone();
  const p = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(towerPlane, p)) return p;
  return new THREE.Vector3(0, 6, ROCK_Z);
}

/** Projects a world point to screen pixels, for floating "+1" labels. */
export function toScreen(p: THREE.Vector3) {
  const v = p.clone().project(camera);
  return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight, behind: v.z > 1 };
}

export function render() {
  renderer.render(scene, camera);
}
