import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as tex from './textures';

// World units: 1 unit = 1 block. y is up, the tower sits down the -z axis.
export const ROCK_Z = -6.8;
export const ROCK_TOP = 3;
export const GUN_PIVOT = new THREE.Vector3(0, 2.15, 3.3);
/** From the rifle's pivot (where the handguard starts) out to the face of the muzzle brake, in metres. */
export const BARREL_LEN = 0.5;
export const CAM_POS = new THREE.Vector3(0, 3.8, 7.4);
const CAM_LOOK = new THREE.Vector3(0, 5.4, ROCK_Z);

export type BlockKind = 'crate' | 'stone' | 'glass' | 'barrel' | 'tnt' | 'plank' | 'pillar' | 'snowball' | 'roof'
  // Building kit
  | 'house' | 'office' | 'tower' | 'wallpanel' | 'steel' | 'shingle'
  // Puzzle pieces: a one-ton iron weight, slippery ice, a rolling log, a heavy concrete beam
  | 'weight' | 'ice' | 'log' | 'beam'
  // A brick wall section standing on end: wide, thin front to back, easy to tip over
  | 'tall'
  // Kid mode: a Grumpkin out to steal Christmas
  | 'grump';

export const BLOCK_COLORS: Record<BlockKind, string> = {
  crate: '#a8875f',
  stone: '#b98a5e',
  glass: '#e6f7ff',
  barrel: '#2f5d8a',
  tnt: '#b8955f',
  plank: '#a8875f',
  pillar: '#8f6d47',
  snowball: '#a8875a',
  roof: '#a9b0b6',
  house: '#f3e6cf',
  office: '#cfc8bb',
  tower: '#7fc0ee',
  wallpanel: '#efede6',
  steel: '#6b7c8f',
  shingle: '#c1502e',
  weight: '#2c3038',
  ice: '#bfeeff',
  log: '#8a5a2b',
  beam: '#b9b4ab',
  tall: '#a4472f',
  grump: '#1fd6c8',
};

// Colours for the win confetti
export const BALL_COLORS = ['#e5383b', '#ffc21a', '#1fbf63', '#d9dde8', '#2ec4c4'];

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
scene.background = tex.desertSkyTexture();
// Thin enough to see down a 600 yard range, hazy blue at the far mountains.
scene.fog = new THREE.Fog('#c9d6df', 140, 1900);

export const camera = new THREE.PerspectiveCamera(50, 1, 0.15, 3000);

const canvasEl = renderer.domElement;

/** The canvas's real on-screen size. On iPhone Safari this differs from
 *  window.innerWidth/innerHeight as the toolbars slide in and out. */
export function viewSize() {
  const r = canvasEl.getBoundingClientRect();
  return { left: r.left, top: r.top, w: Math.max(1, r.width), h: Math.max(1, r.height) };
}

// The view must always be at least this wide (horizontal angle) and this tall
// (vertical angle) so the whole tower and the gun fit on any screen shape.
const MIN_H_FOV = 46;
const MIN_V_FOV = 50;
// Past this the picture bends at the edges like a fisheye, so the camera backs up instead.
const MAX_V_FOV = 60;
const MAX_FRAME_FOV = 64;

export function resize() {
  const { w, h } = viewSize();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  const aspect = w / h;
  camera.aspect = aspect;
  // Narrow screens (phones held upright) need a taller view to stay wide enough.
  const rad = THREE.MathUtils.degToRad;
  const vForWidth = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(rad(MIN_H_FOV) / 2) / aspect));
  // Very wide screens (phones on their side) get a little extra height for the HUD.
  const minV = aspect > 1.9 ? MIN_V_FOV + 1 : MIN_V_FOV;
  baseFov = Math.min(MAX_V_FOV, Math.max(minV, vForWidth));
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov + frameNow) / 2) / scope.zoomNow));
  camera.updateProjectionMatrix();
  updateFraming();
}

// Catch every size change, including Safari's toolbars showing and hiding.
new ResizeObserver(() => resize()).observe(canvasEl);

let shake = 0;
// Respect the device's Reduce Motion setting: no camera shake, lighter confetti.
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
export function addShake(amount: number) {
  if (reduceMotion.matches) return;
  shake = Math.max(shake, amount);
}

// Big levels and tall screens: the camera backs up (and only then widens a little)
// until the whole layout fits with its top clear of the HUD.
let frameTarget = 0;
let frameNow = 0;
let baseFov = 50;
// Until a level sets it, frame a typical small tower.
let frameBox: THREE.Box3 | null = new THREE.Box3(new THREE.Vector3(-2.8, ROCK_TOP - 0.6, ROCK_Z - 1.2), new THREE.Vector3(2.8, ROCK_TOP + 4, ROCK_Z + 1.2));
// Deep levels: the camera rises so you can see the back rocks over the front ones.
let liftTarget = 0;
let liftNow = 0;
let dollyTarget = 0;
let dollyNow = 0;
const camPos = new THREE.Vector3();
// Overhead: on levels with several rocks the camera rises and looks a little down on them,
// so no shot has to climb. This far up, aimed at this height over the rock tops.
const OVER_UP = 2.6;
const OVER_LOOK_Y = ROCK_TOP + 1.6;
let overTarget = 0;
let overNow = 0;
// The camera centers on the layout side to side (every level is built to fit a phone).
let panNow = 0;
let panTarget = 0;
let panCenter = 0;
function upright() {
  return camera.aspect < 0.8;
}
// The camera aims up or down (metres) so the level sits centered between the HUD and
// the bottom of the view.
let aimNow = 0;
let aimTarget = 0;
function camAt(lift: number, dolly: number, extra: number, pos: THREE.Vector3, look: THREE.Vector3, over = overNow, pan = panNow, aim = aimNow) {
  const tilt = aim;
  pos.set(CAM_POS.x + pan, CAM_POS.y + lift * 0.8 * (1 - over) + dolly * 0.3 + over * OVER_UP, CAM_POS.z + lift * 0.9 + dolly);
  pos.y = Math.max(pos.y, minEye);
  const plainY = CAM_LOOK.y + extra * 0.05 - lift * 0.3 - tilt;
  look.set(CAM_LOOK.x + pan, plainY + (OVER_LOOK_Y - tilt - plainY) * over, CAM_LOOK.z);
}
const probeLook = new THREE.Vector3();
const FRAME_TOP = 0.58;
const FRAME_SIDE = 0.9;
// The muzzle is only a stub, so the level may come down near the bottom: on upright phones
// to just over the boosters, which run across the middle there.
const FRAME_BOTTOM = -0.78;
const FRAME_BOTTOM_UPRIGHT = -0.7;
const probe = new THREE.PerspectiveCamera();
const corner = new THREE.Vector3();
/** How far the layout reaches across the screen (1 = the edge) from a given camera spot. */
function spread(dolly: number, extra: number, aim = 0) {
  probe.copy(camera);
  probe.fov = baseFov + extra;
  camAt(liftTarget, dolly, extra, probe.position, probeLook, overTarget, panCenter, aim);
  probe.lookAt(probeLook);
  probe.updateProjectionMatrix();
  probe.updateMatrixWorld();
  const b = frameBox!;
  let side = 0;
  let top = -9;
  let bottom = 9;
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(probe);
    side = Math.max(side, Math.abs(corner.x));
    top = Math.max(top, corner.y);
    bottom = Math.min(bottom, corner.y);
  }
  return { side, top, bottom };
}
// Where the booster buttons start (screen -1..1): nothing may sit lower than their top.
// `left`: their left edge, so on a wide screen where they hug the corner only a layout
// that reaches over to them has to clear them.
let floor = { y: -1, left: -1 };
/** Tell the framing where the booster buttons are, measured on the real screen. */
export function setFrameFloor(y: number, left: number) {
  if (Math.abs(y - floor.y) < 0.01 && Math.abs(left - floor.left) < 0.01) return;
  floor = { y, left };
  updateFraming();
}
let fitAim = 0;
function fits(dolly: number, extra: number) {
  // Find the aim that centers the layout in the band, then see if it fits.
  let bottom = upright() ? FRAME_BOTTOM_UPRIGHT : FRAME_BOTTOM;
  if (floor.left <= 0 || spread(dolly, extra, 0).side > floor.left) bottom = Math.max(bottom, floor.y);
  const side = upright() ? 0.95 : FRAME_SIDE;
  const mid = (FRAME_TOP + bottom) / 2;
  const b = frameBox!;
  const center = new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2);
  let aim = 0;
  let r = spread(dolly, extra, aim);
  for (let k = 0; k < 4; k++) {
    const off = (r.top + r.bottom) / 2 - mid;
    const dist = probe.position.distanceTo(center);
    aim -= off * dist * Math.tan(THREE.MathUtils.degToRad(probe.fov) / 2);
    r = spread(dolly, extra, aim);
  }
  fitAim = aim;
  return r.top <= FRAME_TOP && r.bottom >= bottom && r.side <= side;
}
function updateFraming() {
  if (!frameBox) return;
  // Widen a little first (up to where the edges start to bend), then back up, then widen more.
  // Center on the level.
  panCenter = keepCenter ? 0 : (frameBox.min.x + frameBox.max.x) / 2;
  const easy = Math.max(0, MAX_FRAME_FOV - baseFov);
  let dolly = 0;
  // Narrow the view (zoom in) as far as the layout allows.
  let extra = 34 - baseFov;
  while (extra < easy && !fits(0, extra)) extra += 0.5;
  while (dolly < 12 && !fits(dolly, extra)) dolly += 0.25;
  while (extra < 14 && !fits(dolly, extra)) extra += 0.5;
  dollyTarget = dolly;
  frameTarget = extra;
  panTarget = panCenter;
  fits(dolly, extra);
  aimTarget = fitAim;
}
let keepCenter = false;
/** The camera (and so the rifle) never stands lower than this. */
let minEye = 0;
/** Frame the camera on a layout. `straight`: stay looking straight downrange (levels with
 *  long-range steel, laid out around the middle). */
export function setFraming(box: THREE.Box3, overhead = false, straight = false, eyeY = 0) {
  keepCenter = straight;
  minEye = eyeY;
  frameBox = box.clone();
  overTarget = overhead ? 1 : 0;
  liftTarget = THREE.MathUtils.clamp((ROCK_Z - 1.5 - box.min.z) * 0.4, 0, 2.8);
  updateFraming();
}
/** For tests: how wide the framed layout is (metres), and how many pixels a metre spans
 *  at the front of it once the camera has settled. */
export function framingInfo() {
  const b = frameBox;
  if (!b) return null;
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const cam = camera.clone();
  cam.fov = baseFov + frameTarget;
  camAt(liftTarget, dollyTarget, frameTarget, pos, look, overTarget, panCenter, aimTarget);
  cam.position.copy(pos);
  cam.lookAt(look);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  const z = b.max.z;
  const y = (b.min.y + b.max.y) / 2;
  const a = new THREE.Vector3(panCenter - 0.5, y, z).project(cam);
  const c = new THREE.Vector3(panCenter + 0.5, y, z).project(cam);
  return { x0: +b.min.x.toFixed(2), x1: +b.max.x.toFixed(2), w: +(b.max.x - b.min.x).toFixed(2), h: +(b.max.y - b.min.y).toFixed(2), d: +(b.max.z - b.min.z).toFixed(2), px: +(((c.x - a.x) / 2) * viewSize().w).toFixed(1) };
}
const camLook = new THREE.Vector3();
const camLookPlain = new THREE.Vector3();

// ---- Rifle scope: a narrow view from the camera, 1x to 10x, aimed by dragging.
export const SCOPE_MIN = 1;
export const SCOPE_MAX = 24;
const scope = { on: false, blend: 0, zoom: 4, zoomNow: 1, yaw: 0, pitch: 0, yawT: 0, pitchT: 0 };
const scopeLook = new THREE.Vector3();
const plainLook = new THREE.Vector3();
/** Nobody holds a rifle perfectly still: a slow wander of about 2 MOA that the scope magnifies. */
let swayClock = 0;
const sway = { yaw: 0, pitch: 0 };
const SWAY = 0.0006;
function updateSway(dt: number) {
  swayClock += dt;
  const t = swayClock;
  const a = SWAY * scope.blend;
  sway.yaw = a * (Math.sin(t * 0.83) * 0.65 + Math.sin(t * 2.1 + 1.3) * 0.35);
  sway.pitch = a * (Math.sin(t * 1.17 + 2) * 0.6 + Math.sin(t * 2.7) * 0.4);
}
function scopeDir(out: THREE.Vector3) {
  const yaw = scope.yaw + sway.yaw;
  const pitch = scope.pitch + sway.pitch;
  return out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
}
/** Where the scope is looking from, and which way: the rifle's line of sight. */
export function scopeSight() {
  return { eye: camPos.clone(), yaw: scope.yaw + sway.yaw, pitch: scope.pitch + sway.pitch };
}
/** Opens the scope pointed at a world point (or straight ahead). */
export function scopeOpen(target?: THREE.Vector3) {
  camAt(liftNow, dollyNow, frameNow, camPos, camLook);
  camLookPlain.copy(camLook);
  const d = (target ?? camLook).clone().sub(camPos);
  scope.yaw = Math.atan2(-d.x, -d.z);
  scope.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  scope.yawT = scope.yaw;
  scope.pitchT = scope.pitch;
  scope.on = true;
}
export function scopeClose() {
  scope.on = false;
}
export function scopeIsOn() {
  return scope.on;
}
export function scopeZoom(z?: number) {
  if (z !== undefined) scope.zoom = THREE.MathUtils.clamp(z, SCOPE_MIN, SCOPE_MAX);
  return scope.zoom;
}
/** Swipe the point of aim: it moves the way your finger moves, slower when zoomed in. */
export function scopePan(dx: number, dy: number) {
  const k = THREE.MathUtils.degToRad(camera.fov) / viewSize().h;
  scope.yawT = scope.yaw = THREE.MathUtils.clamp(scope.yawT - dx * k, -1, 1);
  scope.pitchT = scope.pitch = THREE.MathUtils.clamp(scope.pitchT - dy * k, -0.9, 0.7);
}
/** Tap through the glass: the crosshair glides onto that spot. */
export function scopeLookAt(clientX: number, clientY: number) {
  const v = viewSize();
  ndc.set(((clientX - v.left) / v.w) * 2 - 1, -((clientY - v.top) / v.h) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const d = raycaster.ray.direction;
  scope.yawT = THREE.MathUtils.clamp(Math.atan2(-d.x, -d.z), -1, 1);
  scope.pitchT = THREE.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.9, 0.7);
}
/** True while the crosshair is still gliding to a tapped spot. */
export function scopeMoving() {
  return Math.abs(scope.yawT - scope.yaw) + Math.abs(scope.pitchT - scope.pitch) > 0.0002;
}

// Kill cam: swings in on a collapse while the game runs in slow motion.
const killCam = { now: 0, want: 0, target: new THREE.Vector3(), aim: new THREE.Vector3(), side: 1 };
const killOff = new THREE.Vector3();
/** Point the kill cam at a spot (it follows if called again), or null to come back. */
export function setKillCam(target: THREE.Vector3 | null) {
  if (target) {
    if (killCam.want === 0) {
      killCam.aim.copy(target);
      killCam.side = target.x > 0 ? -1 : 1; // swing round from the open side
    }
    killCam.target.copy(target);
    killCam.want = 1;
  } else killCam.want = 0;
}
export function killCamOn() {
  return killCam.now > 0.01;
}
function applyKillCam(dt: number) {
  killCam.now += (killCam.want - killCam.now) * Math.min(1, dt * (killCam.want ? 3 : 4));
  if (killCam.now < 0.001) {
    killCam.now = 0;
    return;
  }
  killCam.aim.lerp(killCam.target, Math.min(1, dt * 3));
  const k = killCam.now * killCam.now * (3 - 2 * killCam.now);
  // Halfway in, a little lower, swung off to one side.
  killOff.copy(camPos).sub(killCam.aim);
  const dist = Math.max(7, killOff.length() * 0.55);
  killOff.normalize().applyAxisAngle(UP, killCam.side * 0.45).multiplyScalar(dist);
  killOff.y = Math.max(1.2, killOff.y * 0.6);
  camPos.lerp(killOff.add(killCam.aim), k);
  camLook.lerp(killCam.aim, k);
}
const UP = new THREE.Vector3(0, 1, 0);

export function updateCamera(dt: number) {
  shake = Math.max(0, shake - dt * 2.5);
  const was = frameNow;
  const wasZoom = scope.zoomNow;
  frameNow += (frameTarget - frameNow) * Math.min(1, dt * 4);
  scope.blend = dt ? THREE.MathUtils.clamp(scope.blend + (scope.on ? dt : -dt) * 5, 0, 1) : scope.on ? 1 : 0;
  const zoomWant = 1 + (scope.zoom - 1) * scope.blend;
  scope.zoomNow += (zoomWant - scope.zoomNow) * (dt ? Math.min(1, dt * 12) : 1);
  if (Math.abs(frameNow - was) > 0.001 || Math.abs(scope.zoomNow - wasZoom) > 0.0001) {
    // Zoom by narrowing the view angle, the way a real scope does.
    const full = THREE.MathUtils.degToRad(baseFov + frameNow);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(full / 2) / scope.zoomNow));
    camera.updateProjectionMatrix();
  }
  liftNow += (liftTarget - liftNow) * Math.min(1, dt * 4);
  dollyNow += (dollyTarget - dollyNow) * Math.min(1, dt * 4);
  overNow += (overTarget - overNow) * Math.min(1, dt * 4);
  panNow += (panTarget - panNow) * Math.min(1, dt * 6);
  aimNow += (aimTarget - aimNow) * Math.min(1, dt * 4);
  camAt(liftNow, dollyNow, frameNow, camPos, camLook);
  camLookPlain.copy(camLook);
  if (dt) {
    const g = Math.min(1, dt * 10);
    scope.yaw += (scope.yawT - scope.yaw) * g;
    scope.pitch += (scope.pitchT - scope.pitch) * g;
  }
  updateSway(dt);
  applyKillCam(dt);
  if (scope.blend > 0) {
    // Swing from the normal view to the scope's line of sight.
    const t = scope.blend * scope.blend * (3 - 2 * scope.blend);
    plainLook.copy(camLook).sub(camPos).normalize();
    scopeDir(scopeLook);
    camLook.copy(camPos).addScaledVector(plainLook.lerp(scopeLook, t).normalize(), 20);
  }
  camera.position.copy(camPos);
  const sh = shake / Math.max(1, scope.zoomNow * 0.5);
  camera.position.x += (Math.random() - 0.5) * sh;
  camera.position.y += (Math.random() - 0.5) * sh;
  camera.lookAt(camLook);
}

// ---------------------------------------------------------------- lights

const hemi = new THREE.HemisphereLight('#cfe3ff', '#b08a60', 1.5);
scene.add(hemi);
const sunLight = new THREE.DirectionalLight('#fff4e0', 2.4);
sunLight.position.set(9, 22, 6);
sunLight.target.position.set(0, 4, ROCK_Z);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -17;
sunLight.shadow.camera.right = 17;
sunLight.shadow.camera.top = 20;
sunLight.shadow.camera.bottom = -12;
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 75;
sunLight.shadow.bias = -0.0008;
scene.add(sunLight, sunLight.target);

// ---------------------------------------------------------------- environment

function sandMap() {
  const m = tex.soilTexture();
  m.repeat.multiplyScalar(5);
  return m;
}
const sand = new THREE.Mesh(
  new THREE.PlaneGeometry(3000, 3000),
  toon({ map: sandMap(), color: '#ffffff' }),
);
sand.rotation.x = -Math.PI / 2;
sand.receiveShadow = true;
scene.add(sand);

const sun = new THREE.Mesh(
  new THREE.PlaneGeometry(70, 70),
  new THREE.MeshBasicMaterial({ map: tex.desertSunTexture(), transparent: true, fog: false, depthWrite: false }),
);
// Way out past the end of the range so nothing downrange sits behind it.
sun.scale.setScalar(4);
sun.position.set(420, 330, -1700);
scene.add(sun);

/** Backdrop pieces (buttes, junipers, boulders) that can step aside for a sight line. */
const scenery: { obj: THREE.Object3D; sphere: THREE.Sphere | null }[] = [];
function backdrop(obj: THREE.Object3D) {
  scenery.push({ obj, sphere: null });
}
const segP = new THREE.Vector3();
/** Hide any backdrop piece that stands between the rifle and a far target, and bring
 *  back the rest. Call with no targets to show everything. */
export function clearSightLines(eye: THREE.Vector3, targets: THREE.Vector3[]) {
  for (const s of scenery) {
    if (!s.sphere) s.sphere = new THREE.Box3().setFromObject(s.obj).getBoundingSphere(new THREE.Sphere());
    const sp = s.sphere;
    let blocks = false;
    for (const t of targets) {
      const line = new THREE.Line3(eye, t);
      line.closestPointToPoint(sp.center, true, segP);
      // A bounding sphere is generous for tall, thin shapes, so allow a bit of overlap.
      if (segP.distanceTo(sp.center) < sp.radius * 0.85 + 0.6) blocks = true;
    }
    s.obj.visible = !blocks;
  }
}
const mesaMaps = new Map<string, THREE.Texture>();
const mesaTopMat = new THREE.MeshLambertMaterial({ color: '#a88a62', flatShading: true });
/** A butte: banded cliffs under a flat top of scrubby dirt. */
function mesa(x: number, z: number, w: number, h: number, color: string) {
  let map = mesaMaps.get(color);
  if (!map) {
    map = tex.mesaTexture(color);
    map.wrapS = THREE.RepeatWrapping;
    map.repeat.set(3, 1);
    mesaMaps.set(color, map);
  }
  const side = new THREE.MeshLambertMaterial({ map, flatShading: true });
  const geo = new THREE.CylinderGeometry(w * 0.72, w, h, 8, 3);
  // Knock the walls about so it reads as eroded rock
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getY(i)) < h / 2 - 0.01) {
      const k = 0.88 + mesaRnd() * 0.22;
      pos.setX(i, pos.getX(i) * k);
      pos.setZ(i, pos.getZ(i) * k);
    }
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, [side, mesaTopMat, side]);
  m.position.set(x, h / 2 - 0.5, z);
  m.rotation.y = mesaRnd() * Math.PI;
  scene.add(m);
  backdrop(m);
}
const mesaRnd = (() => {
  let s = 11;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
})();
const BUTTE = ['#9b5a3a', '#a86a45', '#8a5034'];
for (let i = 0; i < 10; i++) {
  const side = i % 2 === 0 ? -1 : 1;
  const w = 8 + mesaRnd() * 12;
  // Out of the way of the shooting lane down the middle
  const x = side * (22 + w + mesaRnd() * 80);
  const z = -90 - mesaRnd() * 120;
  mesa(x, z, w, 8 + mesaRnd() * 18, BUTTE[i % 3]);
}
mesa(46, -150, 16, 22, BUTTE[0]);
mesa(-60, -230, 22, 18, BUTTE[2]);

/** A mountain range: a jagged ridge line, wide and far off, lit flat so it reads as low poly. */
function range(z: number, height: number, color: string, seed: number) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const half = 2600;
  const n = 90;
  const peaks: number[] = [];
  for (let i = 0; i <= n; i++) {
    const x = i / n;
    const big = Math.sin(x * Math.PI * (3 + seed % 3) + seed) * 0.35 + Math.sin(x * Math.PI * 9 + seed * 2) * 0.18;
    peaks.push(height * (0.55 + big + (rnd() - 0.5) * 0.35));
  }
  // How far back the ridge leans at each peak: neighbours share it, so no sky shows between them.
  const lean = peaks.map(() => z - 30 - rnd() * 40);
  const pos: number[] = [];
  const col: number[] = [];
  const base = new THREE.Color(color);
  const foot = base.clone().offsetHSL(0, 0, -0.06);
  for (let i = 0; i < n; i++) {
    const x0 = -half + (2 * half * i) / n;
    const x1 = -half + (2 * half * (i + 1)) / n;
    const y0 = Math.max(10, peaks[i]);
    const y1 = Math.max(10, peaks[i + 1]);
    // Each segment is a pair of triangles from the ground up to the ridge, leaning back a touch.
    const zb = z + 40;
    const z0 = lean[i];
    const z1 = lean[i + 1];
    const lit = base.clone().offsetHSL(0, 0, (rnd() - 0.5) * 0.08 + (i % 2 ? 0.03 : -0.02));
    pos.push(x0, -2, zb, x1, -2, zb, x0, y0, z0, x1, -2, zb, x1, y1, z1, x0, y0, z0);
    for (let k = 0; k < 6; k++) {
      const top = k === 2 || k === 4 || k === 5;
      const c = top ? lit : foot;
      col.push(c.r, c.g, c.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
  scene.add(m);
}
// Far blue peaks, then a nearer brown range in front of them
range(-1450, 260, '#7f93ad', 7);
range(-1150, 150, '#8e7a68', 23);
range(-950, 80, '#9a7a5c', 41);

// Junipers: squat dark green trees, a few clumps of foliage on a twisted trunk.
const juniperMats = ['#3f5b3a', '#4a6741', '#35503a'].map((c) => toon({ color: c }));
const juniperTrunk = toon({ color: '#6a5140' });
const juniperGeo = new THREE.IcosahedronGeometry(1, 0);
const juniperSpots: [number, number, number][] = [];
function juniper(x: number, z: number, s: number) {
  juniperSpots.push([x, z, s]);
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1, 6), juniperTrunk);
  trunk.position.y = 0.5;
  trunk.rotation.z = (mesaRnd() - 0.5) * 0.4;
  g.add(trunk);
  const clumps = 4 + Math.floor(mesaRnd() * 3);
  for (let i = 0; i < clumps; i++) {
    const c = new THREE.Mesh(juniperGeo, juniperMats[i % 3]);
    const a = (i / clumps) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.45;
    c.position.set(Math.cos(a) * r, 1.1 + mesaRnd() * 0.8 + (i === 0 ? 0.5 : 0), Math.sin(a) * r);
    c.scale.set(0.7 + mesaRnd() * 0.3, 0.6 + mesaRnd() * 0.4, 0.7 + mesaRnd() * 0.3);
    g.add(c);
  }
  g.traverse((o) => (o.castShadow = true));
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  g.rotation.y = mesaRnd() * Math.PI * 2;
  scene.add(g);
  backdrop(g);
}
const boulderMats = ['#8a7d70', '#9c8b78', '#7a6e64'].map((c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
function boulder(x: number, z: number, s: number) {
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.8 + mesaRnd() * 0.4), p.getY(i) * 0.7, p.getZ(i) * (0.8 + mesaRnd() * 0.4));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, boulderMats[Math.floor(mesaRnd() * 3)]);
  m.position.set(x, s * 0.35, z);
  m.scale.setScalar(s);
  m.rotation.y = mesaRnd() * 6;
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  backdrop(m);
}
for (const [x, z, s] of [
  [-9, -8, 1.3], [10, -20, 1.6], [-14, -26, 1.8], [8, -5, 1], [-20, -45, 2.2], [22, -40, 2.1],
  [-28, -70, 2.4], [30, -85, 2.6], [-11, -2, 0.9], [15, -55, 2],
] as const) juniper(x, z, s);
for (const [x, z, s] of [
  [-6.5, -4, 0.7], [7, -12, 0.9], [-12, -18, 1.3], [12, -30, 1.1], [-18, -36, 1.6], [18, -48, 1.4],
  [-9.5, -9, 0.5], [9, -6, 0.45],
] as const) boulder(x, z, s);

// Sagebrush: lots of little grey-green bushes, one draw call.
{
  const n = 420;
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const sage = new THREE.InstancedMesh(geo, toon({ color: '#8f9e7c' }), n);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const tint = new THREE.Color();
  let i = 0;
  while (i < n) {
    const x = (mesaRnd() - 0.5) * 220;
    const z = 4 - mesaRnd() * 200;
    // Keep the lane out to the rock clear
    if (Math.abs(x) < 5 + Math.max(0, -z) * 0.05 && z > -40) continue;
    const s = 0.25 + mesaRnd() * 0.35;
    v.set(x, s * 0.4, z);
    q.setFromAxisAngle(sc.set(0, 1, 0), mesaRnd() * 6);
    sc.set(s * 1.3, s * 0.8, s * 1.3);
    m.compose(v, q, sc);
    sage.setMatrixAt(i, m);
    sage.setColorAt(i, tint.set('#8f9e7c').offsetHSL(0, 0, (mesaRnd() - 0.5) * 0.12));
    i++;
  }
  sage.castShadow = false;
  sage.receiveShadow = true;
  scene.add(sage);
}

function starGeometry(outer: number, inner: number) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: false });
  geo.center();
  return geo;
}

// ---------------------------------------------------------------- kid mode: Christmas Eve
// Kid mode turns the desert into Christmas Eve: dusk, snow, lights and presents.
const xmas = new THREE.Group();
xmas.visible = false;
scene.add(xmas);

// Every separate little mesh is another trip to the graphics chip. Baking glues all the plain
// coloured parts of a thing into one mesh, with the colours painted onto the corners.
const bakedMat = toon({ vertexColors: true });
bakedMat.userData.shared = true;
const isPlain = (m: THREE.Material) => (m as THREE.MeshToonMaterial).isMeshToonMaterial && !(m as THREE.MeshToonMaterial).map && !m.transparent;
/** One geometry holding every mesh under `root` (in root's own frame), coloured by its material. */
function bakeGeo(root: THREE.Object3D, meshes: THREE.Mesh[], colored = true) {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert();
  const geos = meshes.map((m) => {
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', src.attributes.position);
    g.setAttribute('normal', src.attributes.normal);
    g.applyMatrix4(inv.clone().multiply(m.matrixWorld));
    if (colored) {
      const c = (m.material as THREE.MeshToonMaterial).color;
      const col = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < col.length; i += 3) col.set([c.r, c.g, c.b], i);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    return g;
  });
  return mergeGeometries(geos)!;
}
/** Swaps everything under `root` for a handful of baked meshes. `keep` stays as it is. */
function bake(root: THREE.Object3D, keep: THREE.Object3D[] = []) {
  const plain: THREE.Mesh[] = [];
  const rest = new Map<THREE.Material, THREE.Mesh[]>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || keep.includes(m)) return;
    const mat = m.material as THREE.Material;
    if (isPlain(mat)) plain.push(m);
    else rest.set(mat, [...(rest.get(mat) ?? []), m]);
  });
  const out: THREE.Mesh[] = [];
  if (plain.length) {
    const m = new THREE.Mesh(bakeGeo(root, plain), bakedMat);
    m.castShadow = plain.some((x) => x.castShadow);
    out.push(m);
  }
  for (const [mat, ms] of rest) out.push(new THREE.Mesh(bakeGeo(root, ms, false), mat));
  root.clear();
  root.add(...out, ...keep);
}
const starMeshes: THREE.Mesh[] = [];

// Twinkling bulbs share four glowing materials whose brightness pulses out of step.
const BULB_COLORS = ['#ff4f5e', '#ffd23f', '#3ee07c', '#4fb3ff'];
const bulbMats = BULB_COLORS.map((c) => new THREE.MeshBasicMaterial({ color: c }));
const bulbBase = BULB_COLORS.map((c) => new THREE.Color(c));
const bulbGeo = new THREE.IcosahedronGeometry(0.1, 0);
let bulbCount = 0;

function bulb(parent: THREE.Object3D, x: number, y: number, z: number, scale = 1) {
  const b = new THREE.Mesh(bulbGeo, bulbMats[bulbCount++ % bulbMats.length]);
  b.position.set(x, y, z);
  b.scale.setScalar(scale);
  parent.add(b);
}

/** Wraps a spiral of lights around a vertical trunk. */
function addLightSpiral(parent: THREE.Object3D, radius: number, y0: number, y1: number, turns: number, count: number) {
  for (let i = 0; i < count; i++) {
    const k = i / (count - 1);
    const a = k * turns * Math.PI * 2;
    bulb(parent, Math.cos(a) * radius, y0 + (y1 - y0) * k, Math.sin(a) * radius);
  }
}

// Smooth toon snowball (used for the desert snowman).
function tumbleweed(r: number, color: string) {
  return new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), toon({ color }));
}

/** A desert snowman: three white-painted tumbleweeds in a cowboy hat. */
function tumbleweedSnowman(x: number, z: number, rotY: number) {
  const g = new THREE.Group();
  const sizes = [1.0, 0.75, 0.55];
  let y = 0;
  sizes.forEach((r, i) => {
    y += i === 0 ? r : r * 1.6;
    const t = tumbleweed(r, '#f5f2ec');
    t.position.y = y;
    g.add(t);
  });
  const headY = y;
  const coal = toon({ color: '#2a2233' });
  for (const sx of [-0.18, 0.18]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), coal);
    eye.position.set(sx, headY + 0.12, 0.5);
    g.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 10), toon({ color: '#ff8a1f' }));
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, headY, 0.72);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.12, 8, 18), toon({ color: '#d62839' }));
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = headY - 0.45;
  // Cowboy hat: wide brim with the sides curled up, tall crown with a band
  const hatMat = toon({ color: '#7a4a2a' });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.06, 24), hatMat);
  brim.scale.z = 0.8;
  brim.position.y = headY + 0.48;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.5, 18), hatMat);
  crown.position.y = headY + 0.74;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.1, 18), toon({ color: '#1f9d55' }));
  band.position.y = headY + 0.56;
  for (const side of [-1, 1]) {
    const curl = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 6, 10, Math.PI), hatMat);
    curl.position.set(side * 0.78, headY + 0.58, 0);
    curl.rotation.set(0, Math.PI / 2, side * -0.3);
    g.add(curl);
  }
  g.add(nose, scarf, brim, crown, band);
  g.traverse((o) => (o.castShadow = true));
  bake(g);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  xmas.add(g);
  backdrop(g);
}

/** A cartoon Christmas tree: smooth stacked tiers, wrapped in lights, star on top. */
const treeGreen = toon({ color: '#2f9e5b' });
const treeDark = toon({ color: '#237a46' });
function tumbleweedTree(x: number, z: number, scale: number) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 1.2, 10), toon({ color: '#7a4a2a' }));
  trunk.position.y = 0.6;
  g.add(trunk);
  const tiers = [
    { y: 1.1, r: 3.0, h: 2.6 },
    { y: 2.6, r: 2.3, h: 2.3 },
    { y: 3.9, r: 1.6, h: 2.0 },
  ];
  tiers.forEach((t, i) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 18), i % 2 ? treeDark : treeGreen);
    cone.position.y = t.y + t.h / 2;
    g.add(cone);
  });
  // Lights spiralling up the outside
  for (let i = 0; i < 36; i++) {
    const k = i / 35;
    const a = k * Math.PI * 7;
    const y = 1.3 + k * 4.4;
    const r = 2.8 * (1 - (y - 1.1) / 4.9) + 0.25;
    bulb(g, Math.cos(a) * r, y, Math.sin(a) * r, 1.8);
  }
  const star = new THREE.Mesh(starGeometry(0.75, 0.32), new THREE.MeshBasicMaterial({ color: '#ffd23f' }));
  star.position.y = 6.3;
  starMeshes.push(star);
  g.add(star);
  bake(g, [star]);
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);
  xmas.add(g);
  backdrop(g);
}

// Luminarias: glowing paper-bag lanterns lining the way out to the rock.
const bagMat = new THREE.MeshBasicMaterial({ color: '#ffcf7a' });
const bagTopMat = new THREE.MeshBasicMaterial({ color: '#7a3d1a' });
const bagGeo = new THREE.BoxGeometry(0.42, 0.55, 0.42);
const bagTopGeo = new THREE.PlaneGeometry(0.36, 0.36);
const glowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,210,120,0.9)');
  grad.addColorStop(1, 'rgba(255,160,60,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const glowMat = new THREE.PointsMaterial({
  map: glowTex,
  size: 1.15,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
{
  const lanterns = new THREE.Group();
  const glows: number[] = [];
  const luminaria = (x: number, z: number) => {
    const bag = new THREE.Mesh(bagGeo, bagMat);
    bag.position.set(x, 0.275, z);
    const top = new THREE.Mesh(bagTopGeo, bagTopMat);
    top.rotation.x = -Math.PI / 2;
    top.position.set(x, 0.556, z);
    lanterns.add(bag, top);
    glows.push(x, 0.5, z);
  };
  for (let z = 0.5; z > ROCK_Z + 2; z -= 2.2) {
    luminaria(-3.6, z);
    luminaria(3.6, z);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    luminaria(Math.cos(a) * 6.5, ROCK_Z + Math.sin(a) * 4);
  }
  bake(lanterns);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(glows, 3));
  xmas.add(lanterns, new THREE.Points(geo, glowMat));
}

tumbleweedSnowman(-10.5, -8, 0.6);
tumbleweedTree(13, -32, 1.6);
tumbleweedTree(-24, -55, 1.3);

// Stars over the desert
{
  const n = 260;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI - Math.PI;
    const elev = 0.25 + Math.random() * 1.1;
    pos[i * 3] = Math.cos(a) * 180 * Math.cos(elev);
    pos[i * 3 + 1] = Math.sin(elev) * 180;
    pos[i * 3 + 2] = Math.sin(a) * 180 * Math.cos(elev) - 20;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  xmas.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffffff', size: 1.1, fog: false, sizeAttenuation: true })));
}

// Light snow, which is about as much as Arizona ever gets
const SNOW = 700;
const snowPos = new Float32Array(SNOW * 3);
const snowSpeed = new Float32Array(SNOW);
for (let i = 0; i < SNOW; i++) {
  snowPos[i * 3] = (Math.random() - 0.5) * 50;
  snowPos[i * 3 + 1] = Math.random() * 22;
  snowPos[i * 3 + 2] = 6 - Math.random() * 40;
  snowSpeed[i] = 0.8 + Math.random() * 1.2;
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const flakeTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
})();
const snow = new THREE.Points(
  snowGeo,
  new THREE.PointsMaterial({ map: flakeTex, size: 0.16, transparent: true, depthWrite: false, color: '#ffffff' }),
);
xmas.add(snow);

// Lights wound round the junipers near the rock
const treeLights = new THREE.Group();
xmas.add(treeLights);
for (const [x, z, sc] of juniperSpots) {
  if (Math.abs(x) + Math.abs(z) > 70) continue;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(sc);
  addLightSpiral(g, 0.75, 0.6, 2.3, 2.5, 16);
  treeLights.add(g);
}
bake(treeLights);

function updateXmas(dt: number, t: number) {
  bulbMats.forEach((m, i) => {
    const k = 0.55 + 0.45 * Math.max(0, Math.sin(t * 2.2 + i * 1.6));
    m.color.copy(bulbBase[i]).multiplyScalar(k);
  });
  glowMat.size = 1.15 + Math.sin(t * 7) * 0.06 + Math.sin(t * 13) * 0.03;
  starMeshes.forEach((s) => (s.rotation.y = t * 0.8));
  const p = snowGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < SNOW; i++) {
    let y = p.getY(i) - snowSpeed[i] * dt;
    if (y < 0) y += 22;
    p.setY(i, y);
    p.setX(i, p.getX(i) + Math.sin(t * 0.7 + i) * dt * 0.25);
  }
  p.needsUpdate = true;
}
// Puffy white clouds that drift across the sky
const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false, transparent: true, opacity: 0.9 });
const clouds: THREE.Group[] = [];
for (let i = 0; i < 6; i++) {
  const c = new THREE.Group();
  for (let j = 0; j < 4; j++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(2.2 + Math.random() * 1.8, 12, 10), cloudMat);
    puff.position.set(j * 2.6 - 4, Math.random() * 1.4, Math.random() * 1.5);
    puff.scale.y = 0.6;
    c.add(puff);
  }
  c.position.set(-80 + i * 32, 32 + Math.random() * 18, -110 - Math.random() * 40);
  clouds.push(c);
  scene.add(c);
}

// ---------------------------------------------------------------- theme

const skies = { desert: tex.desertSkyTexture(), xmas: tex.duskSkyTexture() };
const grounds = { desert: (sand.material as THREE.MeshToonMaterial).map!, xmas: (() => {
  const m = tex.snowSandTexture();
  m.repeat.multiplyScalar(5);
  return m;
})() };
/** Kid mode is Christmas Eve; everyone else gets the high desert by day. */
export let xmasOn = false;
export function setXmas(on: boolean) {
  xmasOn = on;
  xmas.visible = on;
  scene.background = on ? skies.xmas : skies.desert;
  const fog = scene.fog as THREE.Fog;
  fog.color.set(on ? '#c8608a' : '#c9d6df');
  fog.near = on ? 110 : 140;
  fog.far = on ? 1500 : 1900;
  hemi.color.set(on ? '#d9dcff' : '#cfe3ff');
  hemi.groundColor.set(on ? '#c9783f' : '#b08a60');
  sunLight.color.set(on ? '#ffe6cc' : '#fff4e0');
  const sm = sand.material as THREE.MeshToonMaterial;
  sm.map = on ? grounds.xmas : grounds.desert;
  sm.needsUpdate = true;
  dirtCapMat.map = on ? null : dirtMap;
  dirtCapMat.color.set(on ? '#fbfaff' : '#ffffff');
  dirtCapMat.needsUpdate = true;
  mesaTopMat.color.set(on ? '#fdf6ff' : '#a88a62');
  cloudMat.color.set(on ? '#f3c6e4' : '#ffffff');
  sun.visible = !on;
  roofTin.map = on ? null : blockMaps.tin;
  roofTin.color.set(on ? '#fff7f2' : '#ffffff');
  roofTin.needsUpdate = true;
}

// ---------------------------------------------------------------- floating rock

const rock = new THREE.Group();
scene.add(rock);
const rockMat = new THREE.MeshLambertMaterial({ map: tex.rockTexture(), flatShading: true });
const slabMat = toon({ map: tex.slabTexture() });
const dirtMap = tex.dirtTopTexture();
const dirtCapMat = toon({ map: dirtMap });
const shadowBlob = new THREE.Mesh(
  new THREE.CircleGeometry(1, 32),
  new THREE.MeshBasicMaterial({ color: '#5a4030', transparent: true, opacity: 0.25, depthWrite: false }),
);
shadowBlob.rotation.x = -Math.PI / 2;
shadowBlob.position.set(0, 0.02, ROCK_Z);
scene.add(shadowBlob);

const shadowBlobs: THREE.Mesh[] = [shadowBlob];

/** One floating rock: a slab with a dirt cap over a jagged cone that tapers to the sand. */
function oneRock(x: number, top: number, z: number, width: number, depth: number) {
  const slab = new THREE.Mesh(new RoundedBoxGeometry(width, 0.6, depth, 3, 0.18), slabMat);
  slab.position.set(x, top - 0.3, z);
  slab.castShadow = slab.receiveShadow = true;
  const coneH = top - 0.7;
  const coneR = Math.max(width, depth) * 0.72;
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(coneR, 0.25, coneH, 6, 3), rockMat);
  cone.scale.set(width / (coneR * 1.45), 1, depth / (coneR * 1.45));
  cone.position.set(x, top - 0.55 - coneH / 2, z);
  cone.castShadow = true;
  // Rough up the cone so it reads as rock
  const pos = cone.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < coneH / 2 - 0.01) {
      pos.setX(i, pos.getX(i) * (0.85 + Math.random() * 0.3));
      pos.setZ(i, pos.getZ(i) * (0.85 + Math.random() * 0.3));
    }
  }
  cone.geometry.computeVertexNormals();
  // A skin of packed dirt on top
  const cap = new THREE.Mesh(new RoundedBoxGeometry(width + 0.06, 0.12, depth + 0.06, 3, 0.05), dirtCapMat);
  cap.position.set(x, top - 0.055, z);
  cap.receiveShadow = true;
  rock.add(slab, cap, cone);
}

/** Rebuilds the floating rocks so each flat top fits its part of the level. */
export function setRock(tops: { x: number; y: number; z: number; w: number; d: number; yards?: number }[]) {
  rock.clear();
  windFlags.length = 0;
  for (const b of shadowBlobs.splice(1)) scene.remove(b);
  tops.forEach((t, i) => {
    if (t.yards) {
      addBerm(t.x, t.z, t.w, t.d, t.yards);
      return;
    }
    oneRock(t.x, t.y, t.z, t.w, t.d);
    const blob = i === 0 ? shadowBlob : shadowBlob.clone();
    if (i > 0) {
      scene.add(blob);
      shadowBlobs.push(blob);
    }
    blob.position.set(t.x, 0.02 + i * 0.002, t.z);
    blob.scale.set(t.w * 0.6, t.d * 0.6, 1);
  });
}

// Long range: a dirt berm behind the steel and a painted distance sign beside it.
const bermMat = toon({ color: '#c97f4a' });
bermMat.userData.shared = true;
const signWood = toon({ color: '#8a5530' });
signWood.userData.shared = true;
export function rangeScale(yards: number) {
  return Math.max(1, yards / 400);
}
function addBerm(x: number, z: number, w: number, d: number, yards: number) {
  const s = rangeScale(yards);
  const g = new THREE.Group();
  // A long low mound with sloped faces
  const shape = new THREE.Shape();
  // Low and narrow, so it never hides steel further out
  const bw = w * 1.1 + 0.4 * s;
  shape.moveTo(-bw / 2 - 0.6 * s, 0);
  shape.lineTo(-bw / 2, 1.0 * s);
  shape.lineTo(bw / 2, 1.0 * s);
  shape.lineTo(bw / 2 + 0.6 * s, 0);
  shape.closePath();
  const berm = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 2.2 * s, bevelEnabled: false }), bermMat);
  berm.position.set(0, -0.05, -d / 2 - 2.4 * s);
  g.add(berm);
  // A flat pad the steel stands on
  const pad = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6 * s, 0.1, d + 0.4 * s), bermMat);
  pad.position.y = -0.04;
  g.add(pad);
  // Sign on the outside, so it never stands in front of steel further out
  g.add(rangeSign(yards, (x < 0 ? -1 : 1) * (w / 2 + 1.1 * s), s));
  g.position.set(x, 0, z);
  rock.add(g);
}
const signCache = new Map<number, THREE.Texture>();
function signTexture(yards: number) {
  let t = signCache.get(yards);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f2e3c2';
  g.fillRect(0, 0, 256, 128);
  // Weathered plank lines
  g.strokeStyle = 'rgba(120, 80, 40, 0.25)';
  g.lineWidth = 2;
  for (const y of [42, 86]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y);
    g.stroke();
  }
  g.strokeStyle = '#7a4a24';
  g.lineWidth = 10;
  g.strokeRect(5, 5, 246, 118);
  g.fillStyle = '#b3202e';
  g.font = '900 74px Arial, Helvetica, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(yards), 128, 58);
  g.fillStyle = '#3b2416';
  g.font = '800 24px Arial, Helvetica, sans-serif';
  g.fillText('YARDS', 128, 104);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  signCache.set(yards, t);
  return t;
}
const flagGeo = (() => {
  // A long triangle streaming out along +x from the pole
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -0.32, 0, 0.9, -0.16, 0], 3));
  g.computeVertexNormals();
  return g;
})();
const flagMat = new THREE.MeshBasicMaterial({ color: '#ff3b3b', side: THREE.DoubleSide });
flagMat.userData.shared = true;
const windFlags: THREE.Group[] = [];
/** Blow the range flags: `wind` in m/s, plus is toward +x. Limp when calm, straight out in a stiff breeze. */
export function blowFlags(wind: number, time: number) {
  const k = Math.min(1, Math.abs(wind) / 5);
  windFlags.forEach((f, i) => {
    f.rotation.y = wind >= 0 ? 0 : Math.PI;
    f.rotation.z = -(1 - k) * 1.35 + Math.sin(time * (5 + k * 6) + i) * (0.06 + 0.1 * k);
    f.rotation.x = Math.sin(time * 3.1 + i * 1.7) * 0.25 * k;
  });
}

/** A plank sign on two posts, painted with the distance. Origin on the ground. */
function rangeSign(yards: number, x: number, s: number) {
  const g = new THREE.Group();
  const bw = 1.3;
  const bh = 0.65;
  const board = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.06), [signWood, signWood, signWood, signWood, toon({ map: signTexture(yards) }), signWood]);
  board.position.y = 0.95;
  g.add(board);
  for (const sx of [-0.45, 0.45]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.3, 0.08), signWood);
    post.position.set(sx, 0.62, -0.06);
    g.add(post);
  }
  // A wind flag on a pole beside the sign
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.4, 6), signWood);
  pole.position.set(0.8, 1.2, 0);
  g.add(pole);
  const flag = new THREE.Group();
  flag.position.set(0.8, 2.35, 0);
  const cloth = new THREE.Mesh(flagGeo, flagMat);
  flag.add(cloth);
  g.add(flag);
  windFlags.push(flag);
  g.rotation.y = -0.12;
  g.scale.setScalar(s);
  g.position.x = x;
  g.traverse((o) => (o.castShadow = true));
  return g;
}

// Rope bridges between rocks
const ropeMat = toon({ color: '#c9a36b' });
const postMat = toon({ color: '#7a4a24' });

ropeMat.userData.shared = true;
postMat.userData.shared = true;
const ropeGeo = new THREE.CylinderGeometry(0.028, 0.028, 1, 5);
const postGeo = new THREE.CylinderGeometry(0.06, 0.07, 1, 6);
const up = new THREE.Vector3(0, 1, 0);
const segDir = new THREE.Vector3();

/** One stretch of rope; move it with setRope. */
export function makeRope() {
  const m = new THREE.Mesh(ropeGeo, ropeMat);
  m.castShadow = true;
  scene.add(m);
  return m;
}

export function setRope(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  segDir.subVectors(b, a);
  const len = segDir.length();
  m.position.addVectors(a, b).multiplyScalar(0.5);
  if (len > 1e-4) m.quaternion.setFromUnitVectors(up, segDir.divideScalar(len));
  m.scale.set(1, Math.max(1e-3, len), 1);
}

/** A wooden post on a rock's edge that a rope bridge ties to. */
export function addBridgePost(x: number, y: number, z: number, h: number) {
  const post = new THREE.Mesh(postGeo, postMat);
  post.scale.y = h;
  post.position.set(x, y + h / 2, z);
  post.castShadow = true;
  rock.add(post);
}

/** A rope bridge slat, with the little ropes that hang it from the hand ropes. */
export function makeSlat(sx: number, h: number, sz: number, side: (s: number) => THREE.Vector3, rail: number) {
  const m = makeBlockMesh('plank', sx, h, sz);
  for (const s of [-1, 1]) {
    const a = side(s);
    const b = a.clone();
    b.y += rail;
    const hanger = new THREE.Mesh(ropeGeo, ropeMat);
    setRope(hanger, a, b);
    hanger.scale.x = hanger.scale.z = 0.7;
    m.add(hanger);
  }
  return m;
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
  crate: tex.woodCrateTexture(),
  stone: tex.adobeTexture(),
  glass: tex.windowTexture(),
  tnt: tex.dynamiteTexture(),
  plank: tex.boardTexture(),
  barrelSide: tex.drumSideTexture(),
  barrelTop: tex.drumTopTexture(),
  pillar: tex.postTexture(),
  brick: tex.brickTexture(),
  tin: tex.tinTexture(),
  gableEnd: tex.gableTexture(),
  logEnd: tex.logEndTexture(),
  bark: tex.barkTexture(),
  concrete: tex.concreteTexture(),
  weight: tex.weightTexture(),
  ice: tex.steelPlateTexture(),
};
const weightRing = toon({ color: '#3a3f4b' });
weightRing.userData.shared = true;
const ringGeo = new THREE.TorusGeometry(0.17, 0.05, 8, 18);
const pillarCap = toon({ color: '#6e5032' });
pillarCap.userData.shared = true;
// A tumbleweed: a loose ball of dry twigs
const weedMat = toon({ color: '#a8875a' });
weedMat.userData.shared = true;
const weedTwigMat = toon({ color: '#7a5f3c' });
weedTwigMat.userData.shared = true;
const twigGeo = new THREE.TorusGeometry(1, 0.06, 4, 10);
const roofTin = toon({ map: blockMaps.tin });
roofTin.userData.shared = true;
const roofEnds = toon({ map: blockMaps.gableEnd });
roofEnds.userData.shared = true;

// Building kit materials are shared: a skyscraper is a lot of pieces.
function sharedToon(params: THREE.MeshToonMaterialParameters) {
  const m = toon(params);
  m.userData.shared = true;
  return m;
}
const kitMats = {
  house: sharedToon({ map: tex.houseTexture() }),
  office: sharedToon({ map: tex.officeTexture() }),
  tower: sharedToon({ map: tex.towerTexture() }),
  wallpanel: sharedToon({ map: tex.drywallTexture() }),
  steel: sharedToon({ color: '#6b7c8f' }),
  tile: sharedToon({ map: tex.tileTexture() }),
  gable: sharedToon({ map: tex.tileTexture(), color: '#e8a58c' }),
};
/** A wedge: triangle front of width w and height h, d deep, centred on the origin. */
export function roofPoints(w: number, h: number, d: number) {
  const pts: number[] = [];
  for (const z of [-d / 2, d / 2]) pts.push(-w / 2, -h / 2, z, w / 2, -h / 2, z, 0, h / 2, z);
  return new Float32Array(pts);
}

// ---------------------------------------------------------------- Grumpkins (kid mode)
// Round turquoise monsters with horns and tusks, out to steal Christmas. Each one is up to something: lugging a
// sack of presents, pulling down the lights, swiping the tree, the stockings, the star.

const furGeo = (() => {
  // A lumpy, fuzzy ball: an icosphere with its points pushed in and out
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let k = seen.get(key);
    if (k === undefined) {
      k = 0.9 + Math.random() * 0.2;
      seen.set(key, k);
    }
    v.multiplyScalar(k);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
})();
const sphereGeo = new THREE.SphereGeometry(1, 10, 7);
const coneGeo = new THREE.ConeGeometry(1, 1, 8);
const limbGeo = new THREE.CylinderGeometry(1, 1, 1, 7);
const cubeGeo = new THREE.BoxGeometry(1, 1, 1);
function gmat(color: string, extra: THREE.MeshToonMaterialParameters = {}) {
  const m = toon({ color, ...extra });
  m.userData.shared = true;
  return m;
}
const GM = {
  fur: gmat('#1fd6c8'),
  belly: gmat('#b8fff2'),
  horn: gmat('#ff8a1f'),
  brow: gmat('#4b2a8c'),
  eye: gmat('#ffffff'),
  pupil: gmat('#1d1a16'),
  mouth: gmat('#3a1420'),
  tooth: gmat('#fffbe6'),
  hat: gmat('#d62839'),
  white: gmat('#fff7f2'),
  sack: gmat('#c9a46a'),
  sackDark: gmat('#9c7a45'),
  tree: gmat('#2f9e5b'),
  treeDark: gmat('#237a46'),
  trunk: gmat('#7a4a2a'),
  gold: gmat('#ffc21a', { emissive: new THREE.Color('#ffb300'), emissiveIntensity: 0.5 }),
  ornament: gmat('#e5383b'),
  wire: gmat('#24402a'),
  cane: gmat('#fff7f2'),
};
// A dark edge round the body, so they pop out from the presents behind them
const grumpEdge = new THREE.MeshBasicMaterial({ color: '#1b1240', side: THREE.BackSide });
grumpEdge.userData.shared = true;
const tinyStarGeo = starGeometry(0.06, 0.025);
const bigStarGeo = starGeometry(0.2, 0.09);
const hookGeo = new THREE.TorusGeometry(0.07, 0.03, 6, 12, Math.PI);
const GIFT_BITS = ['#d62839', '#2f6fd6', '#1f9d55', '#ffc21a'].map((c) => gmat(c));

function part(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy = sx, sz = sx) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  return m;
}
/** A limb from a to b, r thick. */
function limb(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, mat = GM.fur) {
  const len = a.distanceTo(b);
  const m = part(limbGeo, mat, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, r, len, r);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  parent.add(m);
  // A mitten at the far end
  parent.add(part(furGeo, GM.fur, b.x, b.y, b.z, r * 1.5));
  return m;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function bulbString(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, sag: number) {
  const n = 7;
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const p = a.clone().lerp(b, k);
    p.y -= Math.sin(k * Math.PI) * sag;
    const bulbM = bulbMats[i % bulbMats.length];
    parent.add(part(sphereGeo, bulbM, p.x, p.y - 0.03, p.z, 0.028, 0.04, 0.028));
    if (i < n) {
      const q = a.clone().lerp(b, (i + 1) / n);
      q.y -= Math.sin(((i + 1) / n) * Math.PI) * sag;
      const w = new THREE.Mesh(cubeGeo, GM.wire);
      w.position.copy(p).add(q).multiplyScalar(0.5);
      w.scale.set(0.008, 0.008, p.distanceTo(q));
      w.lookAt(q);
      parent.add(w);
    }
  }
}
function littleTree(parent: THREE.Object3D, x: number, y: number, z: number, s: number, tilt: number) {
  const g = new THREE.Group();
  g.add(part(limbGeo, GM.trunk, 0, 0.05, 0, 0.03, 0.05, 0.03));
  g.add(part(coneGeo, GM.tree, 0, 0.22, 0, 0.18, 0.28, 0.18));
  g.add(part(coneGeo, GM.treeDark, 0, 0.38, 0, 0.13, 0.22, 0.13));
  g.add(part(coneGeo, GM.tree, 0, 0.52, 0, 0.08, 0.16, 0.08));
  for (let i = 0; i < 6; i++) {
    const a = i * 2.1;
    g.add(part(sphereGeo, bulbMats[i % bulbMats.length], Math.cos(a) * 0.12, 0.18 + i * 0.05, Math.sin(a) * 0.12, 0.022));
  }
  const star = part(tinyStarGeo, GM.gold, 0, 0.63, 0, 1);
  g.add(star);
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  g.rotation.z = tilt;
  parent.add(g);
}
function stocking(parent: THREE.Object3D, x: number, y: number, z: number, flip: number) {
  const g = new THREE.Group();
  g.add(part(cubeGeo, GM.hat, 0, -0.07, 0, 0.07, 0.15, 0.05));
  g.add(part(cubeGeo, GM.hat, 0.035 * flip, -0.15, 0, 0.12, 0.06, 0.05));
  g.add(part(cubeGeo, GM.white, 0, 0.01, 0, 0.085, 0.04, 0.06));
  g.position.set(x, y, z);
  g.rotation.z = flip * 0.25;
  parent.add(g);
}
function present(parent: THREE.Object3D, x: number, y: number, z: number, s: number, i: number) {
  parent.add(part(cubeGeo, GIFT_BITS[i % GIFT_BITS.length], x, y, z, s, s * 0.85, s));
  parent.add(part(cubeGeo, GM.gold, x, y, z, s * 1.02, s * 0.87, s * 0.18));
  parent.add(part(cubeGeo, GM.gold, x, y, z, s * 0.18, s * 0.87, s * 1.02));
}

/** Pass as `variant` for the big one with the crown. */
export const BOSS_POSE = 99;
export const GRUMP_POSES = ['sack', 'lights', 'tree', 'stockings', 'ornament', 'candy', 'star', 'present'] as const;
const grumps = new Set<THREE.Object3D>();

/** A Grumpkin `h` tall, feet at -h/2: one round body that's nearly all face, so it reads
 *  from across the range. pose picks what it's up to. */
function makeGrump(w: number, h: number, d: number, pose: number): THREE.Mesh {
  // The mesh itself is an invisible box the size of the collider; the creature hangs off it.
  const holder = new THREE.Mesh(boxGeo(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
  const look = grumpLook(pose);
  const g = new THREE.Group();
  g.scale.setScalar(h);
  g.position.y = -h / 2;
  holder.add(g);
  const add = (geo: THREE.BufferGeometry, mat = bakedMat as THREE.Material) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = mat === bakedMat;
    g.add(m);
    return m;
  };
  add(look.body);
  add(grumpEdgeGeo, grumpEdge);
  const head = add(look.head);
  head.position.y = HEAD_Y;
  const anim = add(look.loot);
  holder.userData.grump = { head, anim, body: g, h, phase: Math.random() * 6, squash: 1, spin: 0, puff: 1 } satisfies GrumpRig;
  grumps.add(holder);
  return holder;
}
interface GrumpRig {
  head: THREE.Mesh;
  anim: THREE.Mesh;
  body: THREE.Group;
  h: number;
  phase: number;
  /** 1 standing, less when ducking. */
  squash: number;
  spin: number;
  /** Over 1 for a moment when a boss gets hit. */
  puff: number;
}
/** Squash it down (feet stay put), turn it, or puff it up. */
export function poseGrump(mesh: THREE.Object3D, squash: number, spin = 0, puff = 1) {
  const rig = mesh.userData.grump as GrumpRig | undefined;
  if (rig) Object.assign(rig, { squash, spin, puff });
}
const stolen = new THREE.Group();
let stolenGeo: THREE.BufferGeometry | null = null;
/** Puts a stolen present up over its head. */
export function giveLoot(mesh: THREE.Object3D) {
  const rig = mesh.userData.grump as GrumpRig | undefined;
  if (!rig) return;
  if (!stolenGeo) {
    present(stolen, 0, 1.1, 0, 0.45, 0);
    stolenGeo = bakeGeo(stolen, stolen.children as THREE.Mesh[]);
  }
  rig.anim.geometry = stolenGeo;
}

const HEAD_Y = 0.6;
const grumpEdgeGeo = furGeo.clone().scale(0.35, 0.43, 0.26).translate(0, 0.47, 0);
const grumpLooks = new Map<number, { body: THREE.BufferGeometry; head: THREE.BufferGeometry; loot: THREE.BufferGeometry }>();
/** Each kind of Grumpkin is modelled once from its parts, one unit tall with its feet at 0,
 *  then baked: body, head and loot, so each can still move on its own. */
function grumpLook(pose: number) {
  const boss = pose === BOSS_POSE;
  const key = boss ? pose : pose % GRUMP_POSES.length;
  const had = grumpLooks.get(key);
  if (had) return had;
  const g = new THREE.Group();
  // Big flat feet
  for (const sx of [-1, 1]) g.add(part(sphereGeo, GM.horn, sx * 0.15, 0.05, 0.08, 0.13, 0.06, 0.16));
  // The body, a paler belly, and a dark edge all round
  g.add(part(furGeo, GM.fur, 0, 0.47, 0, 0.32, 0.4, 0.24));
  g.add(part(sphereGeo, GM.belly, 0, 0.27, 0.1, 0.21, 0.19, 0.14));
  // The face turns on its own so it can glance about
  const head = new THREE.Group();
  for (const sx of [-1, 1]) {
    // Stubby horns
    const horn = part(coneGeo, GM.horn, sx * 0.21, 0.28, 0, 0.07, 0.22, 0.07);
    horn.rotation.z = -sx * 0.45;
    head.add(horn);
    // Huge round eyes
    head.add(part(sphereGeo, GM.eye, sx * 0.115, 0.05, 0.19, 0.105, 0.115, 0.07));
    head.add(part(sphereGeo, GM.pupil, sx * 0.1, 0.035, 0.25, 0.045, 0.055, 0.025));
    // One grumpy eyebrow, pinched in the middle
    const brow = part(cubeGeo, GM.brow, sx * 0.1, 0.155, 0.23, 0.22, 0.055, 0.06);
    brow.rotation.z = sx * 0.35;
    head.add(brow);
    // Tusks poking up out of an underbite
    head.add(part(coneGeo, GM.tooth, sx * 0.09, -0.115, 0.25, 0.03, 0.08, 0.03));
  }
  head.add(part(cubeGeo, GM.mouth, 0, -0.15, 0.215, 0.27, 0.05, 0.06));

  if (boss) {
    // A lopsided gold crown, jewels and all
    const crown = new THREE.Group();
    crown.position.set(0, 0.27, 0);
    crown.rotation.z = -0.12;
    crown.add(part(limbGeo, GM.gold, 0, 0.03, 0, 0.17, 0.09, 0.15));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.PI / 2;
      crown.add(part(coneGeo, GM.gold, Math.cos(a) * 0.14, 0.13, Math.sin(a) * 0.12, 0.05, 0.13, 0.05));
    }
    for (const x of [-0.09, 0, 0.09]) crown.add(part(sphereGeo, x ? GIFT_BITS[1] : GM.ornament, x, 0.03, 0.15, 0.028));
    head.add(crown);
  }
  const name = boss ? 'candy' : GRUMP_POSES[key];
  const anim = new THREE.Group();
  const arms = (l: THREE.Vector3, r: THREE.Vector3) => {
    limb(g, V(-0.28, 0.45, 0.04), l, 0.05);
    limb(g, V(0.28, 0.45, 0.04), r, 0.05);
  };
  // Loot is built small, then blown up so it reads at a glance.
  const loot = (x: number, y: number, z: number, k: number) => {
    const l = new THREE.Group();
    l.position.set(x, y, z);
    l.scale.setScalar(k);
    anim.add(l);
    return l;
  };
  if (name === 'sack') {
    // A bulging sack of stolen presents over one shoulder
    arms(V(-0.32, 0.25, 0.14), V(0.36, 0.7, 0));
    const l = loot(0.33, 0.78, -0.16, 1);
    l.add(part(furGeo, GM.sack, 0, 0, 0, 0.24, 0.27, 0.2));
    present(l, -0.1, 0.28, 0, 0.16, 0);
    present(l, 0.09, 0.27, 0.02, 0.14, 1);
  } else if (name === 'lights') {
    // Yanking down a string of lights
    const a = V(-0.4, 0.3, 0.26);
    const b = V(0.4, 0.42, 0.26);
    arms(a, b);
    const l = loot(0, 0, 0, 1);
    bulbString(l, a, b, 0.16);
    bulbString(l, b, V(0.46, 0.02, 0.2), 0.03);
    for (const c of l.children) if ((c as THREE.Mesh).geometry === sphereGeo) c.scale.multiplyScalar(1.6);
  } else if (name === 'tree') {
    // Making off with the Christmas tree under one arm
    arms(V(-0.3, 0.3, 0.2), V(0.2, 0.24, 0.27));
    littleTree(loot(-0.08, 0.2, 0.26, 1.15), 0, 0, 0, 1, 1.15);
  } else if (name === 'stockings') {
    // Snatched the stockings off the mantel, one in each fist
    arms(V(-0.39, 0.5, 0.2), V(0.39, 0.5, 0.2));
    stocking(loot(-0.38, 0.46, 0.25, 1.9), 0, 0, 0, 1);
    stocking(loot(0.38, 0.46, 0.25, 1.9), 0, 0, 0, -1);
  } else if (name === 'ornament') {
    // A big shiny ornament held up high, about to go smash
    arms(V(-0.16, 1.0, 0.02), V(0.16, 1.0, 0.02));
    const l = loot(0, 1.12, 0, 1);
    l.add(part(sphereGeo, GM.ornament, 0, 0, 0, 0.17));
    l.add(part(cubeGeo, GM.gold, 0, 0.18, 0, 0.07, 0.05, 0.07));
  } else if (name === 'candy') {
    // Swiped a giant candy cane
    arms(V(-0.33, 0.24, 0.12), V(0.34, 0.45, 0.22));
    const c = loot(0.37, 0.12, 0.24, 1.35);
    for (let i = 0; i < 8; i++) c.add(part(limbGeo, i % 2 ? GM.hat : GM.cane, 0, i * 0.075, 0, 0.03, 0.075, 0.03));
    const hook = part(hookGeo, GM.hat, -0.07, 0.56, 0, 1);
    c.add(hook);
  } else if (name === 'star') {
    // Ran off with the star from the top of the tree
    arms(V(-0.17, 0.98, 0.04), V(0.17, 0.98, 0.04));
    loot(0, 1.14, 0.03, 1).add(part(bigStarGeo, GM.gold, 0, 0, 0, 1));
  } else {
    // Hugging a stolen present
    arms(V(-0.2, 0.24, 0.3), V(0.2, 0.24, 0.3));
    present(loot(0, 0.24, 0.3, 1), 0, 0, 0, 0.32, 0);
  }
  const geo = (o: THREE.Object3D) => {
    const ms: THREE.Mesh[] = [];
    o.traverse((m) => (m as THREE.Mesh).isMesh && ms.push(m as THREE.Mesh));
    return bakeGeo(o, ms);
  };
  const look = { body: geo(g), head: geo(head), loot: geo(anim) };
  grumpLooks.set(key, look);
  return look;
}

/** Sneaky little moves: they glance side to side, breathe, and jiggle the loot. */
function updateGrumps(t: number) {
  for (const m of grumps) {
    const gd = m.userData.grump as GrumpRig;
    gd.head.rotation.y = Math.sin(t * 1.3 + gd.phase) * 0.22;
    const wide = gd.h * gd.puff * (1 + (1 - gd.squash) * 0.35);
    gd.body.scale.set(wide, gd.h * gd.puff * gd.squash * (1 + Math.sin(t * 3 + gd.phase) * 0.025), wide);
    gd.body.rotation.y = gd.spin;
    gd.anim.position.y = Math.abs(Math.sin(t * 3 + gd.phase)) * 0.03;
  }
}

const giftMaps = tex.giftTextures();
const giftMats = giftMaps.map((map) => {
  const m = toon({ map });
  m.userData.shared = true;
  return m;
});
const bowGeos = new Map<string, THREE.BufferGeometry>();
/** Two loops and a knot for the top of a present h tall. Its texture coordinates all point at the
 *  middle of the wrap, where the ribbons cross, so it comes out in the ribbon's colour. */
function bowGeo(h: number) {
  const key = h.toFixed(3);
  let g = bowGeos.get(key);
  if (!g) {
    const loops = [-1, 1].map((side) => {
      const m = new THREE.Object3D();
      m.position.set(side * 0.12, h / 2 + 0.08, 0);
      m.rotation.set(0, Math.PI / 2, side * 0.6);
      m.scale.set(1, 1, 0.6);
      m.updateMatrix();
      return new THREE.TorusGeometry(0.13, 0.05, 4, 8).applyMatrix4(m.matrix);
    });
    g = mergeGeometries([...loops, new THREE.SphereGeometry(0.07, 6, 4).translate(0, h / 2 + 0.04, 0)])!;
    (g.attributes.uv.array as Float32Array).fill(0.5);
    bowGeos.set(key, g);
  }
  return g;
}
const giftGeos = new Map<string, THREE.BufferGeometry>();
function giftGeo(w: number, h: number, d: number) {
  const key = `${w.toFixed(3)}x${h.toFixed(3)}x${d.toFixed(3)}`;
  let g = giftGeos.get(key);
  if (!g) {
    g = mergeGeometries([boxGeo(w, h, d), bowGeo(h).toNonIndexed()])!;
    giftGeos.set(key, g);
  }
  return g;
}

export function makeBlockMesh(kind: BlockKind, w: number, h: number, d: number, variant = 0): THREE.Mesh {
  let mesh: THREE.Mesh;
  if (kind === 'grump') {
    mesh = makeGrump(w, h, d, variant);
  } else if (xmasOn && (kind === 'crate' || kind === 'tall')) {
    // Kid mode: a present, random wrap, matching bow on top
    const i = Math.floor(Math.random() * giftMaps.length);
    mesh = new THREE.Mesh(giftGeo(w, h, d), giftMats[i]);
    mesh.userData.color = tex.PAPER_COLORS[i];
    mesh.userData.bow = true;
  } else if (kind === 'barrel') {
    const side = toon({ map: blockMaps.barrelSide });
    const top = toon({ map: blockMaps.barrelTop });
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, h, 20), [side, top, top]);
  } else if (kind === 'pillar') {
    const side = toon({ map: blockMaps.pillar });
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, h, 18), [side, pillarCap, pillarCap]);
  } else if (kind === 'snowball') {
    mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(w / 2, 1), weedMat);
    for (let i = 0; i < 4; i++) {
      const t = new THREE.Mesh(twigGeo, weedTwigMat);
      t.scale.setScalar(w * 0.47);
      t.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      mesh.add(t);
    }
  } else if (kind === 'house' || kind === 'office' || kind === 'tower' || kind === 'wallpanel' || kind === 'steel') {
    mesh = new THREE.Mesh(boxGeo(w, h, d), kitMats[kind]);
  } else if (kind === 'roof' || kind === 'shingle') {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, -h / 2);
    shape.lineTo(w / 2, -h / 2);
    shape.lineTo(0, h / 2);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
    geo.translate(0, 0, -d / 2);
    // Group 0 is the two triangle ends (boards), group 1 the slopes (tin).
    mesh = kind === 'roof' ? new THREE.Mesh(geo, [roofEnds, roofTin]) : new THREE.Mesh(geo, [kitMats.gable, kitMats.tile]);
  } else if (kind === 'log') {
    // Lies on its side, running front to back, so it rolls left and right once it's loose.
    const geo = new THREE.CylinderGeometry(w / 2, w / 2, d, 18);
    geo.rotateX(Math.PI / 2);
    mesh = new THREE.Mesh(geo, [toon({ map: blockMaps.bark }), toon({ map: blockMaps.logEnd }), toon({ map: blockMaps.logEnd })]);
  } else if (kind === 'beam') {
    const m = blockMaps.concrete.clone();
    m.wrapS = m.wrapT = THREE.RepeatWrapping;
    m.repeat.set(Math.max(1, Math.round(w)), 1);
    mesh = new THREE.Mesh(boxGeo(w, h, d), toon({ map: m }));
  } else if (kind === 'weight') {
    mesh = new THREE.Mesh(boxGeo(w, h, d), toon({ map: blockMaps.weight }));
    const ring = new THREE.Mesh(ringGeo, weightRing);
    ring.position.y = h / 2 + 0.1;
    mesh.add(ring);
  } else if (kind === 'ice') {
    mesh = new THREE.Mesh(boxGeo(w, h, d), toon({ map: blockMaps.ice }));
  } else if (kind === 'glass') {
    mesh = new THREE.Mesh(
      boxGeo(w, h, d),
      toon({ map: blockMaps.glass, transparent: true, opacity: 0.8 }),
    );
  } else {
    const map = blockMaps[kind as keyof typeof blockMaps];
    if (kind === 'tall') {
      // A section of brick wall standing on end: one course of texture per metre or so
      const m = blockMaps.brick.clone();
      m.wrapS = m.wrapT = THREE.RepeatWrapping;
      m.repeat.set(1, Math.max(1, Math.round(h / 1.2)));
      mesh = new THREE.Mesh(boxGeo(w, h, d), toon({ map: m }));
    } else if (kind === 'plank') {
      const m = map.clone();
      m.wrapS = m.wrapT = THREE.RepeatWrapping;
      m.repeat.set(Math.max(1, Math.round(w)), 1);
      mesh = new THREE.Mesh(boxGeo(w, h, d), toon({ map: m }));
    } else {
      mesh = new THREE.Mesh(boxGeo(w, h, d), toon({ map }));
    }
  }
  mesh.userData.size = [w, h, d];
  mesh.castShadow = kind !== 'glass' && kind !== 'grump';
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// ---------------------------------------------------------------- rubble

// Rubble chunks share two unit shapes and one material per colour, scaled per piece.
const chunkBox = new THREE.BoxGeometry(1, 1, 1);
const chunkRock = new THREE.IcosahedronGeometry(0.62, 0);
const chunkMats = new Map<string, THREE.Material>();
function chunkMat(color: string, clear: boolean) {
  const key = color + (clear ? '~' : '');
  let m = chunkMats.get(key);
  if (!m) {
    m = toon(clear ? { color, transparent: true, opacity: 0.6 } : { color });
    m.userData.shared = true;
    chunkMats.set(key, m);
  }
  return m;
}
/** A broken-off chunk: a splinter of box for most things, a lumpy rock for stone. */
export function makeChunkMesh(color: string, sx: number, sy: number, sz: number, opts: { rocky?: boolean; clear?: boolean } = {}) {
  const mesh = new THREE.Mesh(opts.rocky ? chunkRock : chunkBox, chunkMat(color, !!opts.clear));
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = !opts.clear;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

export function disposeMesh(mesh: THREE.Object3D) {
  scene.remove(mesh);
  grumps.delete(mesh);
  // Dented blocks have a geometry of their own; everything else shares one.
  if (mesh.userData.ownGeo) (mesh as THREE.Mesh).geometry.dispose();
  mesh.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (!m) return;
    for (const mat of Array.isArray(m) ? m : [m]) {
      // Plank textures are per-block clones; everything else is shared.
      // Shared materials (ribbons, ornaments) stay; per-block ones go.
      if (mat.userData.shared) continue;
      const map = (mat as THREE.MeshToonMaterial).map;
      if (map && !(Object.values(blockMaps) as THREE.Texture[]).includes(map) && !giftMaps.includes(map as THREE.CanvasTexture))
        map.dispose();
      mat.dispose();
    }
  });
}

// ---------------------------------------------------------------- balls

const ballGeo = new THREE.SphereGeometry(1, 28, 20);
// Grey iron cannonballs. The bomb booster's ball is darker and has a lit fuse.
const ironMat = new THREE.MeshStandardMaterial({ color: '#9aa0ab', metalness: 0.35, roughness: 0.4 });
ironMat.userData.shared = true;
const bombMat = new THREE.MeshStandardMaterial({ color: '#2b2d33', metalness: 0.4, roughness: 0.55 });
bombMat.userData.shared = true;
const fuseGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.4, 8);
const fuseMat = toon({ color: '#c9a66b' });
fuseMat.userData.shared = true;
const sparkGeo = new THREE.SphereGeometry(0.2, 8, 8);
const sparkMat = new THREE.MeshBasicMaterial({ color: '#ffd23f' });
sparkMat.userData.shared = true;

// A bright streak behind a ball in flight so a little round is still easy to follow.
const tracerGeo = new THREE.CylinderGeometry(1, 0.15, 1, 6, 1, true);
tracerGeo.rotateX(Math.PI / 2);
tracerGeo.translate(0, 0, -0.5);
const tracerMat = new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending });
tracerMat.userData.shared = true;
/** Dress up the shots and the rifle with what's switched on in the shop. */
export function setSkins(ball: string, trail: string, gun: string) {
  const plain = ball === '#9aa0ab';
  ironMat.color.set(ball);
  ironMat.metalness = plain || ball === '#ffc21a' ? 0.35 : 0.05;
  ironMat.emissive.set(plain ? '#000000' : ball);
  ironMat.emissiveIntensity = 0.35;
  rainbowTrail = trail === 'rainbow';
  if (!rainbowTrail) tracerMat.color.set(trail);
  gunBlack.color.set(gun);
  gunSteel.color.set(gun === '#1d1f23' ? '#3a3d43' : gun).multiplyScalar(gun === '#1d1f23' ? 1 : 0.8);
}
let rainbowTrail = false;
export function makeTracer(r: number) {
  const m = new THREE.Mesh(tracerGeo, tracerMat);
  m.scale.set(r * 0.8, r * 0.8, 1);
  scene.add(m);
  return m;
}

export function makeBallMesh(r: number, bomb: boolean) {
  const mesh = new THREE.Mesh(ballGeo, bomb ? bombMat : ironMat);
  mesh.scale.setScalar(r);
  mesh.castShadow = true;
  if (bomb) {
    const fuse = new THREE.Mesh(fuseGeo, fuseMat);
    fuse.position.y = 1.1;
    const spark = new THREE.Mesh(sparkGeo, sparkMat);
    spark.position.y = 1.35;
    mesh.add(fuse, spark);
  }
  scene.add(mesh);
  return mesh;
}

// ---------------------------------------------------------------- gun

// A plain .223 barrel with a muzzle brake, seen from behind the rifle. It rides with the
// camera so only the last few inches of barrel and the brake ever show, poking up from the
// bottom edge of the screen. Everything behind that is just off screen.
export interface GunRig {
  group: THREE.Group;
  body: THREE.Group;
  flash: THREE.Group;
}

// Only the muzzle shows: a small stub poking up at the bottom middle of the screen,
// pointing straight ahead and barely turning toward the aim.
// The barrel looks this thick on every screen (its radius, as a share of half the screen
// height): the rifle sits as far out as it takes, so zoomed-in phone views don't fatten it.
const GUN_SIZE = 0.012;
const MUZZLE_R = 0.0118;
// The muzzle sits dead center, this far down the screen (-1 is the bottom edge).
// main.ts moves it to just clear the booster buttons.
let muzzleY = -0.88;
export function setMuzzleY(y: number) {
  muzzleY = THREE.MathUtils.clamp(y, -0.95, -0.6);
}
// How much the barrel turns toward the aim. Tiny, so it barely moves.
const AIM_FOLLOW = 0.04;

const gunSteel = toon({ color: '#3a3d43' });
const gunBlack = toon({ color: '#1d1f23' });
function buildGun(): GunRig {
  const outer = new THREE.Group();
  scene.add(outer);
  // Aiming part: rotation.y is yaw, rotation.x is pitch. Points down -z.
  const body = new THREE.Group();
  body.rotation.order = 'YXZ';
  outer.add(body);

  const steel = gunSteel;
  const black = gunBlack;
  const ink = new THREE.MeshBasicMaterial({ color: '#08080a' });
  const along = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);

  // Free-float handguard, ending well before the screen edge.
  const guard = new THREE.Mesh(along(new THREE.CylinderGeometry(0.026, 0.026, 0.2, 8)), black);
  guard.position.z = -0.1;
  // The barrel: 0.75 inch at the muzzle, a hair fatter back by the gas block.
  const barrel = new THREE.Mesh(along(new THREE.CylinderGeometry(0.0095, 0.0105, 0.44, 20)), steel);
  barrel.position.z = -0.22;
  const gasBlock = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), black);
  gasBlock.position.set(0, 0.004, -0.2);
  // Crush washer, then the brake: a fat can with three ports cut in each side.
  const washer = new THREE.Mesh(along(new THREE.CylinderGeometry(0.0108, 0.0108, 0.003, 20)), steel);
  washer.position.z = -0.442;
  const brakeLen = 0.056;
  const brake = new THREE.Mesh(along(new THREE.CylinderGeometry(0.0118, 0.0118, brakeLen, 20)), black);
  brake.position.z = -0.444 - brakeLen / 2;
  const portGeo = new THREE.BoxGeometry(0.008, 0.016, 0.009);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const port = new THREE.Mesh(portGeo, ink);
      port.position.set(side * 0.0085, 0, -0.452 - i * 0.015);
      body.add(port);
    }
  }
  // The bore at the front face
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.0035, 12), ink);
  bore.position.z = -BARREL_LEN - 0.0005;
  bore.rotation.y = Math.PI;
  body.add(guard, barrel, gasBlock, washer, brake, bore);

  // Muzzle blast: a quick flash out the front and out each side of the brake.
  const flash = new THREE.Group();
  const flashMat = new THREE.SpriteMaterial({ map: tex.glowTexture(), color: '#ffd27a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const front = new THREE.Sprite(flashMat);
  front.scale.setScalar(0.07);
  front.position.z = -BARREL_LEN - 0.03;
  flash.add(front);
  for (const side of [-1, 1]) {
    const puff = new THREE.Sprite(flashMat);
    puff.scale.set(0.06, 0.035, 1);
    puff.position.set(side * 0.035, 0, -0.467);
    flash.add(puff);
  }
  flash.visible = false;
  body.add(flash);
  outer.traverse((o) => (o.frustumCulled = false));
  return { group: outer, body, flash };
}

export const gunRig = buildGun();

const gunUp = new THREE.Vector3();
const gunRight = new THREE.Vector3();
const gunFwd = new THREE.Vector3();
const gunDir = new THREE.Vector3();
/** The rifle's pivot in the world, tied to the camera's plain view (not the scope's),
 *  so the barrel shows the same on every level and every screen. */
export function gunPivot(out = new THREE.Vector3()) {
  gunFwd.copy(camLookPlain).sub(camPos).normalize();
  gunRight.crossVectors(gunFwd, camera.up).normalize();
  gunUp.crossVectors(gunRight, gunFwd);
  // Far enough out to look GUN_SIZE thick, low enough that the muzzle lands at muzzleY
  // on this screen's (unzoomed) view.
  const t = Math.tan(THREE.MathUtils.degToRad(baseFov + frameNow) / 2);
  const reach = MUZZLE_R / (GUN_SIZE * t);
  return out
    .copy(camPos)
    .addScaledVector(gunFwd, reach - BARREL_LEN)
    .addScaledVector(gunUp, t * muzzleY * reach);
}
/** Where rounds leave from: the muzzle with the barrel at rest, straight ahead. */
export function gunMuzzle(out = new THREE.Vector3()) {
  return gunPivot(out).addScaledVector(gunFwd, BARREL_LEN);
}

export function poseGun(yaw: number, pitch: number, recoil: number) {
  // Hide it once the scope comes up.
  gunRig.group.visible = scope.blend < 0.35 && killCam.now < 0.15;
  gunPivot(gunRig.group.position);
  // Pinned straight ahead, leaning only a touch toward the aim.
  const restYaw = Math.atan2(-gunFwd.x, -gunFwd.z);
  const restPitch = Math.asin(THREE.MathUtils.clamp(gunFwd.y, -1, 1));
  const dy = Math.atan2(Math.sin(yaw - restYaw), Math.cos(yaw - restYaw));
  const lean = (d: number) => THREE.MathUtils.clamp(d * AIM_FOLLOW, -0.012, 0.012);
  const y = restYaw + lean(dy);
  const p = restPitch + lean(pitch - restPitch) + recoil * recoil * 0.02;
  gunDir.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
  // Kicks straight back into the shoulder.
  gunRig.group.position.addScaledVector(gunDir, -recoil * 0.035);
  gunRig.body.rotation.y = y;
  gunRig.body.rotation.x = p;
  gunRig.flash.visible = recoil > 0.8;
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
  const count = reduceMotion.matches ? 40 : 160;
  for (let i = 0; i < count && parts.length < MAX_PARTS; i++) {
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

  if (xmas.visible) updateXmas(dt, t);
  updateGrumps(t);
  if (rainbowTrail) tracerMat.color.setHSL((t * 0.9) % 1, 1, 0.6);
  clouds.forEach((c, i) => {
    c.position.x += dt * (1 + i * 0.3);
    if (c.position.x > 110) c.position.x = -110;
  });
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
export function pick(clientX: number, clientY: number, targets: THREE.Object3D[], anchors: THREE.Vector3[] = [], maxAngle = 0): THREE.Vector3 {
  const v = viewSize();
  ndc.set(((clientX - v.left) / v.w) * 2 - 1, -((clientY - v.top) / v.h) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects([...targets, ...rock.children], true);
  // Aiming into the gap beside a target (leading a spinner, holding off a plate) shouldn't
  // send the aim out to whatever is behind it. Hold the aim at the depth of the target nearest the ray.
  let near: THREE.Vector3 | null = null;
  let best = maxAngle;
  for (const a of anchors) {
    const ang = raycaster.ray.direction.angleTo(a.clone().sub(raycaster.ray.origin));
    if (ang < best) {
      best = ang;
      near = a;
    }
  }
  if (near) {
    const depth = near.clone().sub(raycaster.ray.origin).dot(raycaster.ray.direction);
    if (!hits.length || hits[0].distance > depth + 1.5) {
      const n = raycaster.ray.direction.clone().setY(0).normalize();
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, near);
      const q = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(plane, q)) return q;
    }
  }
  if (hits.length) return hits[0].point.clone();
  const p = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(towerPlane, p)) return p;
  return new THREE.Vector3(0, 6, ROCK_Z);
}

/** Projects a world point to screen pixels, for floating "+1" labels. */
export function toScreen(p: THREE.Vector3) {
  const v = p.clone().project(camera);
  const s = viewSize();
  return { x: s.left + ((v.x + 1) / 2) * s.w, y: s.top + ((1 - v.y) / 2) * s.h, behind: v.z > 1 };
}

export function render() {
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- Texas star

export const PLATE_R = 0.6;

// Clamp geometry, measured along an arm from the part's pivot. The plate's tab slides
// into the clamp; the clamp stops short of the plate's face, so nothing covers it.
export const CLAMP_LEN = 0.44;
export function clampSpan(reach: number) {
  const c1 = reach - PLATE_R - 0.02;
  return { c0: c1 - CLAMP_LEN, c1 };
}

const starGold = toon({ color: '#ffc21a' });
const clampBlack = toon({ color: '#22232b' });
const clampRed = toon({ color: '#d62839' });
const pinSilver = toon({ color: '#c9ced8' });
for (const m of [starGold, clampBlack, clampRed, pinSilver]) m.userData.shared = true;

/** An empty group for one spinning part, added to the scene. */
export function spinnerGroup() {
  const g = new THREE.Group();
  scene.add(g);
  return g;
}

/** An arm from (ox, oy) at angle a, ending in a spring-pin clamp that holds a plate tab. */
export function addArm(g: THREE.Object3D, ox: number, oy: number, a: number, reach: number) {
  const { c0, c1 } = clampSpan(reach);
  const arm = new THREE.Group();
  arm.position.set(ox, oy, 0);
  arm.rotation.z = a;
  const len = c0 + 0.06;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 0.16), starGold);
  bar.position.x = len / 2;
  bar.castShadow = true;
  arm.add(bar);
  // Clamp: black jaws front and back with a red edge, sandwiching the tab
  const cl = c1 - c0;
  for (const z of [0.1, -0.1]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(cl + 0.02, 0.44, 0.04), clampRed);
    edge.position.set(c0 + cl / 2, 0, z * 0.85);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(cl, 0.42, 0.05), clampBlack);
    jaw.position.set(c0 + cl / 2 - 0.01, 0, z);
    jaw.castShadow = true;
    arm.add(edge, jaw);
  }
  // Spring pin through the jaws, and two bolts
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.36, 10), clampBlack);
  pin.rotation.x = Math.PI / 2;
  pin.position.set(c0 + 0.1, 0, 0.05);
  const pinHead = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10), pinSilver);
  pinHead.rotation.x = Math.PI / 2;
  pinHead.position.set(c0 + 0.1, 0, 0.26);
  arm.add(pin, pinHead);
  for (let k = 0; k < 3; k++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 5, 12), pinSilver);
    coil.position.set(c0 + 0.1, 0, 0.14 + k * 0.035);
    arm.add(coil);
  }
  for (const y of [0.14, -0.14]) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 8), pinSilver);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(c1 - 0.1, y, 0.14);
    arm.add(bolt);
  }
  g.add(arm);
}

/** Star-shaped hub over the pivot, with the axle bolt. */
export function addHub(g: THREE.Object3D, size = 0.7) {
  const hub = new THREE.Mesh(starGeometry(size, size * 0.46), starGold);
  hub.position.z = 0.1;
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 12), clampBlack);
  bolt.rotation.x = Math.PI / 2;
  bolt.position.z = 0.2;
  g.add(hub, bolt);
}

/** A long flat bar through the pivot (Polish star, propeller). */
export function addBar(g: THREE.Object3D, half: number, thick = 0.32) {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(half * 2, thick, 0.16), starGold);
  bar.castShadow = true;
  g.add(bar);
  for (let x = -half + 0.25; x < half; x += 0.5) {
    const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 8), clampBlack);
    rivet.rotation.x = Math.PI / 2;
    rivet.position.set(x, thick * 0.25, 0.09);
    g.add(rivet);
  }
}

/** Steel post the star turns on. Visual only: the spinning arms pass through it. */
export function makeStarPost(axle: THREE.Vector3, baseY = ROCK_TOP) {
  const g = new THREE.Group();
  const steel = toon({ color: '#5b6476' });
  const h = axle.y - baseY;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, h, 12), steel);
  post.position.set(axle.x, baseY + h / 2, axle.z - 0.25);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.9), steel);
  foot.position.set(axle.x, baseY + 0.08, axle.z - 0.25);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.35, 12), steel);
  cap.rotation.x = Math.PI / 2;
  cap.position.set(axle.x, axle.y, axle.z - 0.12);
  for (const m of [post, foot, cap]) m.castShadow = true;
  g.add(post, foot, cap);
  scene.add(g);
  return g;
}

/** A round steel plate, painted for the holidays with a white rim. */
export function makePlateMesh(index: number) {
  const g = new THREE.Group();
  const paint = toon({ color: index % 2 === 0 ? '#d62839' : '#1f9d55' });
  const rim = toon({ color: '#fff7f2' });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(PLATE_R, PLATE_R, 0.12, 28), [rim, paint, paint]);
  disc.rotation.x = Math.PI / 2;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(PLATE_R * 0.62, 0.035, 6, 28), rim);
  ring.position.z = 0.065;
  disc.castShadow = true;
  // The tab that slides into the arm's clamp (points back along -x toward the pivot)
  const tab = new THREE.Mesh(new THREE.BoxGeometry(CLAMP_LEN + 0.1, 0.2, 0.06), toon({ color: '#b8bec9' }));
  tab.position.x = -(PLATE_R + CLAMP_LEN / 2 - 0.08);
  g.add(disc, ring, tab);
  scene.add(g);
  return g;
}

// ---------------------------------------------------------------- dents and damage

/** A box with a vertex every ~0.1 across each face so it can be dented, its corners
 *  rounded the same way RoundedBoxGeometry does it. */
function dentableBox(w: number, h: number, d: number) {
  const seg = (n: number) => Math.max(4, Math.min(24, Math.round(n / 0.1)));
  const g = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d));
  const r = Math.min(0.08, h * 0.3, w / 2, d / 2);
  const inner = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    c.set(
      THREE.MathUtils.clamp(v.x, -inner.x, inner.x),
      THREE.MathUtils.clamp(v.y, -inner.y, inner.y),
      THREE.MathUtils.clamp(v.z, -inner.z, inner.z),
    );
    v.sub(c);
    if (v.lengthSq() > 1e-10) v.setLength(r);
    v.add(c);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Swaps a block's shared geometry for its own finer one, the first time it gets hit. */
function ownGeometry(mesh: THREE.Mesh, kind: BlockKind): boolean {
  if (mesh.userData.ownGeo) return true;
  const [w, h, d] = mesh.userData.size as number[];
  let g: THREE.BufferGeometry;
  if (kind === 'barrel' || kind === 'pillar') {
    g = new THREE.CylinderGeometry(w / 2, w / 2, h, kind === 'barrel' ? 24 : 20, Math.max(4, Math.round(h / 0.1)));
  } else if (kind === 'roof' || kind === 'shingle' || kind === 'snowball') {
    return false;
  } else {
    g = dentableBox(w, h, d);
    if (mesh.userData.bow) g = mergeGeometries([g, bowGeo(h)])!;
  }
  mesh.geometry = g;
  mesh.userData.ownGeo = true;
  return true;
}

const dv = new THREE.Vector3();
/** Pushes a round dent into a block. `at` and `inward` are in the block's own frame. */
export function dentBlock(mesh: THREE.Mesh, kind: BlockKind, at: THREE.Vector3, inward: THREE.Vector3, depth: number, radius: number) {
  if (!ownGeometry(mesh, kind)) return;
  const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
  const [w, h, d] = mesh.userData.size as number[];
  // Never punch more than a third of the way through.
  const maxIn = Math.min(w, h, d) * 0.33;
  for (let i = 0; i < pos.count; i++) {
    dv.fromBufferAttribute(pos, i);
    const dist = dv.distanceTo(at);
    if (dist >= radius) continue;
    const f = 1 - (dist / radius) ** 2;
    dv.addScaledVector(inward, Math.min(maxIn, depth) * f * f);
    pos.setXYZ(i, dv.x, dv.y, dv.z);
  }
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

/** Scuffs a block a shade darker. Shared materials get copied first so only this block changes. */
export function bruiseBlock(mesh: THREE.Mesh, amount: number) {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const fresh = mats.map((m) => {
    if (!m.userData.shared) return m;
    const c = m.clone();
    c.userData = {};
    return c;
  });
  mesh.material = Array.isArray(mesh.material) ? fresh : fresh[0];
  for (const m of fresh) {
    const mm = m as THREE.MeshToonMaterial;
    if (mm.color) mm.color.multiplyScalar(Math.max(0.6, 1 - amount));
  }
}

// ---------------------------------------------------------------- practical-shooting steel

/** Sizes of the steel, in world units. */
export const IPSC = { w: 0.9, h: 1.35, t: 0.07, stand: 0.35 };
export const RACK_R = 0.24;
/** Dueling tree paddles: round steel on an arm that swings back on the post. */
export const PADDLE = { r: 0.3, t: 0.05 };

const steelPaint = ['#f4f1ea', '#d62839', '#1f9d55', '#ff8a1f'].map((c) => sharedToon({ color: c }));
const steelEdge = sharedToon({ color: '#3d4452' });
const frameMat = sharedToon({ color: '#5b6476' });
const woodMat = sharedToon({ color: '#9a6236' });
const chipMat = sharedToon({ color: '#8d96a6' });
const chipGeo = new THREE.CircleGeometry(1, 10);

/** Steel outline: the IPSC silhouette (shoulders clipped, a head on top). Origin at the bottom middle. */
function ipscShape() {
  const { w, h } = IPSC;
  const hw = w / 2;
  const body = h * 0.74;
  const head = 0.42 / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw, 0);
  s.lineTo(hw, 0);
  s.lineTo(hw, body * 0.78);
  s.lineTo(hw * 0.62, body);
  s.lineTo(head, body);
  s.lineTo(head, h);
  s.lineTo(-head, h);
  s.lineTo(-head, body);
  s.lineTo(-hw * 0.62, body);
  s.lineTo(-hw, body * 0.78);
  s.closePath();
  return s;
}
const ipscGeo = (() => {
  const g = new THREE.ExtrudeGeometry(ipscShape(), { depth: IPSC.t, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 });
  g.translate(0, 0, -IPSC.t / 2);
  return g;
})();

/** An IPSC steel silhouette, painted. Moves with its body; origin at its bottom middle. */
export function makeIpscMesh(index: number) {
  const m = new THREE.Mesh(ipscGeo, [steelPaint[index % steelPaint.length], steelEdge]);
  m.castShadow = true;
  scene.add(m);
  return m;
}

/** The wooden stand an IPSC steel sits on: two legs and a base. Stays when the steel falls. */
export function addIpscStand(x: number, y: number, z: number, s = 1) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.5), woodMat);
  base.position.set(0, 0.04, 0);
  g.add(base);
  for (const sx of [-0.3, 0.3]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, IPSC.stand, 0.08), woodMat);
    leg.position.set(sx, IPSC.stand / 2, -0.06);
    g.add(leg);
  }
  const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 0.1), frameMat);
  hinge.position.set(0, IPSC.stand, -0.06);
  g.add(hinge);
  g.traverse((o) => (o.castShadow = true));
  g.scale.setScalar(s);
  g.position.set(x, y, z);
  rock.add(g);
}

/** A round plate for a plate rack. */
export function makeRackPlate(index: number) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(RACK_R, RACK_R, 0.05, 24), [steelEdge, steelPaint[index % 2 === 0 ? 0 : 3], steelEdge]);
  m.geometry.rotateX(Math.PI / 2);
  m.castShadow = true;
  scene.add(m);
  return m;
}

/** The frame of a six-plate rack: two legs and the bar the plates sit along. */
export function addRackFrame(x: number, y: number, z: number, width: number, plateY: number) {
  const g = new THREE.Group();
  const barY = plateY - RACK_R - 0.06;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.1, 0.1), frameMat);
  bar.position.set(0, barY, -0.08);
  g.add(bar);
  // Little ledges each plate stands on
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, barY, 0.1), frameMat);
    leg.position.set((sx * (width + 0.2)) / 2, barY / 2, -0.08);
    g.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.6), frameMat);
    foot.position.set((sx * (width + 0.2)) / 2, 0.03, -0.08);
    g.add(foot);
  }
  g.traverse((o) => (o.castShadow = true));
  g.position.set(x, y, z);
  rock.add(g);
}

/** A dueling tree paddle: a round plate on its arm. Origin at the plate's middle; the arm runs
 *  `reach` back toward the post on side `side` (-1 left, 1 right). */
export function makePaddle(index: number, side: number, reach: number) {
  const disc = new THREE.CylinderGeometry(PADDLE.r, PADDLE.r, PADDLE.t, 32);
  disc.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(disc, [steelEdge, steelPaint[index % 2 === 0 ? 1 : 2], steelPaint[index % 2 === 0 ? 1 : 2]]);
  // Arm from just inside the plate to the collar on the post, a little behind the plate
  const len = reach - PADDLE.r * 0.7;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.06), frameMat);
  arm.position.set(-side * (PADDLE.r * 0.7 + len / 2), 0, -PADDLE.t / 2 - 0.03);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 12), frameMat);
  collar.position.set(-side * reach, 0, 0);
  m.add(arm, collar);
  m.traverse((o) => (o.castShadow = true));
  scene.add(m);
  return m;
}

/** A dueling tree's post. The arms belong to the paddles and swing back with them. */
export function addTreeFrame(x: number, y: number, z: number, height: number) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, height, 10), frameMat);
  post.position.set(0, height / 2, 0);
  g.add(post);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.9), frameMat);
  foot.position.set(0, 0.04, 0);
  g.add(foot);
  g.traverse((o) => (o.castShadow = true));
  g.position.set(x, y, z);
  rock.add(g);
}

/** A 3-gun spinner: big paddle hanging under a horizontal axle, a small one above it. */
export const SPINNER = { axle: 1.5, bigW: 0.7, bigH: 0.6, bigY: -0.78, smallW: 0.36, smallH: 0.32, smallY: 0.56, t: 0.05, span: 1.3 };

/** The spinning part. Origin at the axle, so it turns about its own x axis. */
export function makeSpinnerMesh(index: number) {
  const S = SPINNER;
  const big = new THREE.BoxGeometry(S.bigW, S.bigH, S.t);
  big.translate(0, S.bigY, 0);
  const m = new THREE.Mesh(big, steelPaint[index % 2 === 0 ? 3 : 0]);
  const small = new THREE.Mesh(new THREE.BoxGeometry(S.smallW, S.smallH, S.t), steelPaint[index % 2 === 0 ? 0 : 3]);
  small.position.y = S.smallY;
  m.add(small);
  // The strap that runs through the hub from one paddle to the other
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.1, S.smallY - S.bigY - S.bigH / 2, 0.04), steelEdge);
  strap.position.set(0, (S.smallY + S.bigY + S.bigH / 2) / 2, -S.t / 2 - 0.02);
  m.add(strap);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 12), steelEdge);
  hub.rotation.z = Math.PI / 2;
  hub.position.z = -0.05;
  m.add(hub);
  m.traverse((o) => (o.castShadow = true));
  scene.add(m);
  return m;
}

/** The spinner's stand: two posts and the axle bar across the top. */
export function addSpinnerFrame(x: number, y: number, z: number, sc = 1) {
  const S = SPINNER;
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, S.span + 0.1, 8), frameMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, S.axle, -0.05);
  g.add(bar);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, S.axle + 0.08, 0.1), frameMat);
    post.position.set((sx * S.span) / 2, (S.axle + 0.08) / 2, -0.05);
    g.add(post);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.8), frameMat);
    foot.position.set((sx * S.span) / 2, 0.03, -0.05);
    g.add(foot);
  }
  g.traverse((o) => (o.castShadow = true));
  g.scale.setScalar(sc);
  g.position.set(x, y, z);
  rock.add(g);
}

/** A grey spot where the ball knocked the paint off. `local` is in the steel's frame, on its face. */
export function chipPaint(mesh: THREE.Object3D, local: THREE.Vector3, r: number, faceZ: number) {
  const c = new THREE.Mesh(chipGeo, chipMat);
  c.scale.setScalar(r);
  c.position.set(local.x, local.y, faceZ + 0.004);
  c.rotation.z = Math.random() * Math.PI;
  mesh.add(c);
}

// A bright arrow that bobs over a long-range target so you can find it.
const arrowMat = new THREE.MeshBasicMaterial({ color: '#ffe14d', fog: false });
const arrowEdgeMat = new THREE.MeshBasicMaterial({ color: '#3b1f4f', fog: false, side: THREE.BackSide });
export function makeFarArrow() {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.0, 4), arrowMat);
  head.rotation.x = Math.PI;
  head.position.y = 0.5;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.2, 0.42), arrowMat);
  shaft.position.y = 1.6;
  g.add(head, shaft);
  // A dark outline so it reads against the sky and the cliffs
  for (const part of [head, shaft]) {
    const edge = new THREE.Mesh(part.geometry, arrowEdgeMat);
    edge.position.copy(part.position);
    edge.rotation.copy(part.rotation);
    edge.scale.setScalar(1.18);
    g.add(edge);
  }
  scene.add(g);
  return g;
}
