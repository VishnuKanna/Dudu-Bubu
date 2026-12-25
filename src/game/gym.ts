import * as THREE from 'three';
import { createBeacon } from './beacon';
import { BearRig, BearSpec } from './characters';
import { Nav } from './nav';
import { Rect, Router } from './route';
import { Look, LOOKS } from './timeofday';
import { ball, box, cyl, glow, haloTexture, mat, rbox, sign } from './world';

/**
 * The neighbourhood gym (Mission 2 - Scene 1). Built far from everything else in the world (x 900..936) so the
 * existing scenes and their collision data are untouched. Equipment, stations and background gym-goers live here.
 */
export const GYM = {
  x0: 900,
  x1: 936,
  z0: -22,
  z1: 0,
  ceiling: 4.4,
  /** Entrance corridor outside the west door. */
  foyer: { x0: 891.5, x1: 900, z0: -8.6, z1: -3.4 },
  deckTop: 0.2,
  benchTop: 0.46,
  /** Dumbbell racks on the east wall: where the curlers stand (facing east). */
  curlSpots: [
    { x: 933.0, z: -11.4 },
    { x: 933.0, z: -9.9 },
    { x: 933.0, z: -5.6 },
  ],
  rack: { x0: 934.6, x1: 935.9, z0: -12.8, z1: -4.6 },
  /** Shoulder-press floor (facing south, towards the mirror). */
  pressSpots: [
    { x: 908.6, z: -3.0 },
    { x: 910.2, z: -3.0 },
    { x: 916.4, z: -3.0 },
  ],
  pressRack: { x0: 905.5, x1: 913.5, z0: -1.4, z1: -0.5 },
  treadmills: [
    { x: 904.0, z: -18.0 },
    { x: 907.4, z: -18.0 },
    { x: 910.8, z: -18.0 },
    { x: 914.2, z: -18.0 },
  ],
  /** The flat bench: Dudu lies on it with his head to the north (-z). */
  bench: { x: 922.0, z0: -10.6, z1: -8.2, top: 0.46, rackZ: -10.95 },
  water: { x: 901.2, z: -15.0, stand: { x: 903.1, z: -14.6 } },
  rest: { x: 929.8, z: -20.15, seat: { dudu: 929.35, bubu: 930.25 } },
  exit: { zone: { x0: 900.4, x1: 904.0, z0: -8.0, z1: -4.0 }, door: { x: 900, z: -6.0 } },
};

export interface Treadmill {
  x: number;
  z: number;
  group: THREE.Group;
  /** Where a runner stands on the belt (world). */
  belt: { x: number; z: number; y: number };
  /** Spot on the floor in front of the belt. */
  approach: { x: number; z: number };
  setSpeed(mps: number): void;
  setScreen(speedKmh: number, seconds: number, km: number): void;
}

export interface Dumbbell {
  group: THREE.Group;
}

export interface Gym {
  group: THREE.Group;
  lights: THREE.PointLight[];
  treadmills: Treadmill[];
  /** Pairs of dumbbells on the east rack and on the press rack that can be taken (and put back). */
  curlPairs: THREE.Group[];
  pressPairs: THREE.Group[];
  bar: THREE.Group;
  barRest: THREE.Vector3;
  bottles: THREE.Group[];
  doorLeaves: THREE.Group[];
  router: Router;
  setLook(look: Look): void;
  setBeacon(pos: { x: number; z: number } | null): void;
  setDoorOpen(u: number): void;
  update(dt: number, t: number): void;
  dispose(): void;
}

const WHITE = 0xf4f6f8;
const TEAL = 0x2fb6a5;
const DARKG = 0x2b2f3a;
const RUBBER = 0x78808f;

/** A hex-plate dumbbell, handle along x. World metres. */
export function makeDumbbell(plate: number, size = 1): THREE.Group {
  const g = new THREE.Group();
  const hm = mat(0x8d949e, 0.3);
  const pm = mat(plate, 0.5);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), hm);
  handle.rotation.z = Math.PI / 2;
  g.add(handle);
  for (const sx of [-1, 1]) {
    const plateM = new THREE.Mesh(new THREE.CylinderGeometry(0.075 * size, 0.075 * size, 0.05, 6), pm);
    plateM.rotation.z = Math.PI / 2;
    plateM.position.x = sx * 0.1;
    plateM.castShadow = true;
    g.add(plateM);
  }
  return g;
}

export function makeBottle(color: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.2, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.25, transparent: true, opacity: 0.85 }));
  body.position.y = 0.1;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.035, 10), mat(0xffffff, 0.4));
  cap.position.y = 0.215;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0345, 0.0345, 0.06, 10), mat(0xffffff, 0.6));
  band.position.y = 0.1;
  g.add(body, cap, band);
  return g;
}

export function npcSpec(fur: number, muzzle: number, inner: number): BearSpec {
  return { fur, muzzle, inner, nose: 0x2a2024, hoodie: 0x888888, cuff: fur, pants: 0x333333, shoes: 0xf4f1ee, pack: 0x333333, bow: false, scale: 0.8 };
}

interface Npc {
  rig: BearRig;
  tick(dt: number, t: number): void;
}

export function createGym(scene: THREE.Scene, nav: Nav): Gym {
  const root = new THREE.Group();
  root.name = 'gym';
  scene.add(root);
  const animated: Array<(dt: number, t: number) => void> = [];
  const disposables: Array<{ dispose(): void }> = [];
  const lights: THREE.PointLight[] = [];
  const baseIntensity = new Map<THREE.PointLight, number>();
  const H = GYM.ceiling;
  const obstacles: Rect[] = [];

  const wall = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: number) => {
    nav.addWall({ x0, x1, z0, z1, y0, y1 }, 'solid', color);
    box(root, x0, x1, y0, y1, z0, z1, mat(color, 0.92));
  };
  /** Equipment footprint: blocks the player (nav), the companion (router) and is remembered for tests. */
  const obstacle = (x0: number, x1: number, z0: number, z1: number, h = 1.2) => {
    nav.addWall({ x0, x1, z0, z1, y0: 0, y1: h }, 'invisible');
    obstacles.push([x0, x1, z0, z1]);
  };
  const light = (x: number, y: number, z: number, intensity: number, dist: number, color = 0xfff2dc): THREE.PointLight => {
    const l = new THREE.PointLight(color, intensity, dist, 2);
    l.position.set(x, y, z);
    l.visible = false;
    root.add(l);
    lights.push(l);
    baseIntensity.set(l, intensity);
    return l;
  };
  const halo = haloTexture();
  disposables.push(halo);

  // ---------- shell ----------
  nav.addSurface({ x0: 890, x1: 937, z0: -23, z1: 1, height: () => 0 });
  const floorM = mat(RUBBER, 0.85);
  box(root, 899.7, 936.3, -0.2, 0, -22.3, 0.3, floorM, false, true);
  box(root, 891.2, 899.7, -0.2, 0, -8.9, -3.1, mat(0xcdbba0, 0.6), false, true); // foyer floor
  // lighter lanes and the green free-weights mats
  box(root, 900, 936, 0, 0.006, -16.4, -16.3, mat(0xf2c94c, 0.6), false, false);
  box(root, 900, 936, 0, 0.006, -13.3, -13.2, mat(0xf2c94c, 0.6), false, false);
  box(root, 905, 919, 0, 0.012, -4.2, -0.2, mat(0x2f7d6d, 0.9), false, true); // press mats
  box(root, 931.4, 935.8, 0, 0.012, -13.2, -4.2, mat(0x2f7d6d, 0.9), false, true); // curl mats
  box(root, 902, 909, 0, 0.012, -10.6, -6.4, mat(0x7d6fd1, 0.9), false, true); // yoga mats
  box(root, 927.6, 932.4, 0, 0.014, -21.6, -17.6, mat(0xe8dcc8, 0.9), false, true); // lounge rug
  box(root, 899.7, 936.3, H, H + 0.3, -22.3, 0.3, mat(0xeef0f2, 0.95), false, false);
  nav.camBoxes.push({ x0: 899.7, x1: 936.3, z0: -22.3, z1: 0.3, y0: H, y1: H + 0.3 });
  box(root, 891.2, 899.7, 3.2, 3.5, -8.9, -3.1, mat(0xeef0f2, 0.95), false, false);
  nav.camBoxes.push({ x0: 891.2, x1: 899.7, z0: -8.9, z1: -3.1, y0: 3.2, y1: 3.5 });

  wall(899.7, 936.3, -22.3, -22, 0, H, WHITE); // north
  wall(899.7, 936.3, 0, 0.3, 0, H, WHITE); // south
  wall(936, 936.3, -22.3, 0.3, 0, H, WHITE); // east
  wall(899.7, 900, -22.3, -7.5, 0, H, WHITE); // west, with the doorway z -7.5..-4.5
  wall(899.7, 900, -4.5, 0.3, 0, H, WHITE);
  wall(899.7, 900, -7.5, -4.5, 2.7, H, WHITE);
  // foyer
  wall(891.2, 899.7, -8.9, -8.6, 0, 3.2, 0xe9dfd0);
  wall(891.2, 899.7, -3.4, -3.1, 0, 3.2, 0xe9dfd0);
  wall(891.2, 891.5, -8.9, -3.1, 0, 3.2, 0xe9dfd0);
  // teal accent band and baseboards
  box(root, 900.02, 935.98, 0, 0.9, -21.98, -21.9, mat(TEAL, 0.7), false, false);
  box(root, 935.9, 935.98, 0, 0.9, -21.98, -0.02, mat(TEAL, 0.7), false, false);
  box(root, 900.02, 935.98, 0, 0.9, -0.1, -0.02, mat(TEAL, 0.7), false, false);

  // ceiling light panels
  const panel = glow(0xfff6e4, 1.3);
  for (const z of [-17, -11, -5]) for (const x of [906, 914, 922, 930]) box(root, x - 2.0, x + 2.0, H - 0.04, H, z - 0.25, z + 0.25, panel, false, false);

  // windows (sky colour follows the look) on the south wall
  const skyMats: THREE.MeshStandardMaterial[] = [];
  const windowPane = (x0: number, x1: number) => {
    const sky = new THREE.MeshStandardMaterial({ color: 0x9fd4ff, emissive: 0xd8eeff, emissiveIntensity: 1.4, roughness: 0.2 });
    disposables.push(sky);
    skyMats.push(sky);
    const frame = mat(0xffffff, 0.6);
    box(root, x0 - 0.1, x1 + 0.1, 1.2, 3.5, -0.1, -0.02, frame, false, false);
    box(root, x0, x1, 1.3, 3.4, -0.12, -0.1, sky, false, false);
    const mx = (x0 + x1) / 2;
    box(root, mx - 0.04, mx + 0.04, 1.3, 3.4, -0.14, -0.12, frame, false, false);
  };
  windowPane(920, 926.5);
  windowPane(927.5, 934);
  // windows in the east wall above the rack are mirrors; north wall gets one too
  const mirrorM = new THREE.MeshStandardMaterial({ color: 0xd6e8f2, emissive: 0xb6d2e2, emissiveIntensity: 0.55, roughness: 0.08 });
  disposables.push(mirrorM);
  const mirror = (x0: number, x1: number, y0: number, y1: number, z: number, facing: 1 | -1) => {
    box(root, x0 - 0.06, x1 + 0.06, y0 - 0.06, y1 + 0.06, z - 0.01 * facing, z + 0.03 * facing, mat(0xdde3e8, 0.4), false, false);
    box(root, x0, x1, y0, y1, z + 0.03 * facing, z + 0.045 * facing, mirrorM, false, false);
    // a few light streaks so it reads as glass
    for (let i = 0; i < 5; i++) {
      const sx = x0 + ((x1 - x0) * (i + 0.5)) / 5;
      box(root, sx - 0.35, sx - 0.15, y0 + 0.05, y1 - 0.05, z + 0.046 * facing, z + 0.05 * facing, glow(0xffffff, 0.12), false, false);
    }
  };
  mirror(902, 918.5, 0.9, 3.1, -21.9, 1);
  mirror(920, 934, 0.9, 3.1, -21.9, 1);
  mirror(904, 918, 0.9, 3.1, -0.1, -1);
  const eastMirror = (z0: number, z1: number) => {
    box(root, 935.88, 935.94, 0.95, 3.0, z0 - 0.06, z1 + 0.06, mat(0xdde3e8, 0.4), false, false);
    box(root, 935.84, 935.88, 1.0, 2.95, z0, z1, mirrorM, false, false);
  };
  eastMirror(-13.5, -4.0);
  eastMirror(-20.5, -14.5);

  // signage
  sign(root, 'FITZONE', 5.2, 1.0, 927, 3.55, -21.85, 0, '#16202a', '#2fe6c6', true, '800 120px "Baloo 2", system-ui, sans-serif');
  sign(root, 'NO PAIN, NO GAIN  ·  TOGETHER WE TRAIN', 6.4, 0.5, 910, 3.65, -21.85, 0, null, '#f2c94c', true, '800 52px "Baloo 2", system-ui, sans-serif');
  sign(root, 'EXIT', 0.8, 0.3, 900.1, 2.55, -4.9, Math.PI / 2, '#d63b4b', '#ffffff', true, '800 60px "Baloo 2", system-ui, sans-serif');

  // entrance: glass door with two leaves that can swing open
  const doorLeaves: THREE.Group[] = [];
  const doorGlass = new THREE.MeshStandardMaterial({ color: 0xbfe3f2, transparent: true, opacity: 0.28, roughness: 0.1, side: THREE.DoubleSide });
  disposables.push(doorGlass);
  box(root, 899.9, 900.1, 2.55, 2.75, -7.55, -4.45, mat(DARKG, 0.5), false, false);
  box(root, 899.9, 900.1, 0, 2.6, -7.58, -7.5, mat(DARKG, 0.5), false, false);
  box(root, 899.9, 900.1, 0, 2.6, -4.5, -4.42, mat(DARKG, 0.5), false, false);
  for (const [z, dir] of [[-7.5, 1], [-4.5, -1]] as Array<[number, 1 | -1]>) {
    const leaf = new THREE.Group();
    leaf.position.set(900, 0, z);
    box(leaf, -0.03, 0.03, 0, 2.5, 0, dir * 1.5, doorGlass, false, false);
    box(leaf, -0.04, 0.04, 0, 0.1, 0, dir * 1.5, mat(DARKG, 0.4), false, false);
    box(leaf, -0.04, 0.04, 2.4, 2.5, 0, dir * 1.5, mat(DARKG, 0.4), false, false);
    root.add(leaf);
    doorLeaves.push(leaf);
  }
  // foyer decor: reception counter and plants
  rbox(root, 0.7, 1.0, 2.6, 892.7, 0.5, -4.4, mat(0xe9dfd0, 0.6), 0.05);
  rbox(root, 0.7, 0.05, 2.7, 892.7, 1.03, -4.4, mat(TEAL, 0.5), 0.02);
  const plant = (x: number, z: number, s = 1) => {
    cyl(root, 0.28 * s, 0.45 * s, x, 0, z, mat(0xd9856a));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ball(root, 0.27 * s, x + Math.cos(a) * 0.2 * s, 0.85 * s + (i % 2) * 0.22, z + Math.sin(a) * 0.2 * s, mat(i % 2 ? 0x5fae5a : 0x77c36d, 0.9), 0.8, 1.5, 0.8);
    }
  };
  plant(893.2, -8.0, 1.2);
  plant(898.6, -3.9, 1.1);
  light(895.5, 2.8, -6, 18, 9);

  // ---------- treadmills ----------
  const treadmills: Treadmill[] = [];
  const beltTextures: THREE.CanvasTexture[] = [];
  const beltCanvas = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = '#23262e';
      g.fillRect(0, 0, 64, 128);
      g.fillStyle = '#3a3f4b';
      for (let i = 0; i < 8; i++) g.fillRect(2, i * 16 + 2, 60, 10);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 3);
    t.colorSpace = THREE.SRGBColorSpace;
    beltTextures.push(t);
    return t;
  };
  for (const spec of GYM.treadmills) {
    const g = new THREE.Group();
    g.position.set(spec.x, 0, spec.z);
    root.add(g);
    const frame = mat(0x20232b, 0.5);
    box(g, -0.5, 0.5, 0.04, 0.2, -1.0, 1.0, frame);
    // moving belt
    const beltTex = beltCanvas();
    const beltMat = new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.8 });
    disposables.push(beltMat);
    const belt = box(g, -0.36, 0.36, 0.2, 0.215, -0.85, 0.95, beltMat, false, true);
    belt.name = 'belt';
    box(g, -0.5, -0.36, 0.2, 0.235, -0.95, 1.0, mat(0x8d949e, 0.4));
    box(g, 0.36, 0.5, 0.2, 0.235, -0.95, 1.0, mat(0x8d949e, 0.4));
    // console tower
    for (const sx of [-0.43, 0.43]) {
      box(g, sx - 0.03, sx + 0.03, 0.2, 1.2, -0.97, -0.91, frame);
      const rail = box(g, sx - 0.025, sx + 0.025, 0.96, 1.0, -0.95, 0.15, frame);
      rail.position.y = 0.98;
    }
    const cons = new THREE.Group();
    cons.position.set(0, 1.18, -0.9);
    cons.rotation.x = -0.45;
    box(cons, -0.4, 0.4, -0.12, 0.12, -0.04, 0.04, mat(0x2b2f3a, 0.4));
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 96;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(tex);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.2), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.9 }));
    scr.position.set(0, 0, 0.045);
    cons.add(scr);
    g.add(cons);
    const draw = (kmh: number, sec: number, km: number): void => {
      const c2 = cv.getContext('2d');
      if (!c2) return;
      c2.fillStyle = '#0d1b24';
      c2.fillRect(0, 0, 256, 96);
      c2.fillStyle = '#35f2c8';
      c2.font = '700 30px system-ui, sans-serif';
      c2.textAlign = 'left';
      const mm = Math.floor(sec / 60);
      const ss = Math.floor(sec % 60);
      c2.fillText(`${kmh.toFixed(1)} km/h`, 12, 34);
      c2.fillText(`${mm}:${ss.toString().padStart(2, '0')}`, 12, 80);
      c2.textAlign = 'right';
      c2.fillText(`${km.toFixed(2)} km`, 246, 80);
      tex.needsUpdate = true;
    };
    draw(0, 0, 0);
    let speed = 0;
    animated.push((dt) => {
      if (speed > 0) beltTex.offset.y -= (speed / 1.8) * dt * 0.9;
    });
    treadmills.push({
      x: spec.x,
      z: spec.z,
      group: g,
      belt: { x: spec.x, z: spec.z + 0.4, y: GYM.deckTop + 0.015 },
      approach: { x: spec.x, z: spec.z + 1.9 },
      setSpeed(v) {
        speed = v;
      },
      setScreen: draw,
    });
    obstacle(spec.x - 0.55, spec.x + 0.55, spec.z - 1.1, spec.z + 1.05, 1.3);
  }

  // ---------- dumbbell racks (east wall + south wall) ----------
  const rackMat = mat(0x30343f, 0.5);
  const plateColors = [0xe0483c, 0x3a7bd5, 0xf2c94c, 0x2fb6a5, 0xb48be0, 0xf49ab0];
  const curlPairs: THREE.Group[] = [];
  const pressPairs: THREE.Group[] = [];
  {
    const r = GYM.rack;
    box(root, r.x0, r.x1, 0, 0.1, r.z0, r.z1, rackMat);
    box(root, r.x0, r.x0 + 0.06, 0, 1.15, r.z0, r.z1, rackMat);
    for (const y of [0.55, 1.0]) box(root, r.x0, r.x1, y - 0.03, y, r.z0, r.z1, rackMat);
    for (const z of [r.z0 + 0.05, (r.z0 + r.z1) / 2, r.z1 - 0.05]) box(root, r.x0, r.x1, 0, 1.0, z - 0.03, z + 0.03, rackMat);
    for (let i = 0; i < 10; i++) for (const [ti, y] of [[0, 0.58], [1, 1.03]] as Array<[number, number]>) {
      const d = makeDumbbell(plateColors[(i + ti * 2) % plateColors.length] ?? 0xe0483c, 0.8 + i * 0.05);
      d.position.set(r.x0 + 0.4, y + 0.06, r.z0 + 0.4 + i * 0.74 * 0.9);
      d.rotation.y = Math.PI / 2;
      root.add(d);
      if (ti === 1 && (i === 3 || i === 4)) curlPairs.push(d);
    }
    obstacle(r.x0 - 0.05, r.x1, r.z0, r.z1, 1.2);
    // the two dumbbells at curl positions are the "pickable" pair
    for (const p of curlPairs) p.name = 'curlpair';
  }
  {
    const r = GYM.pressRack;
    box(root, r.x0, r.x1, 0, 0.1, r.z0, r.z1, rackMat);
    box(root, r.x0, r.x1, 0, 1.1, r.z1 - 0.06, r.z1, rackMat);
    for (const y of [0.52, 0.98]) box(root, r.x0, r.x1, y - 0.03, y, r.z0, r.z1, rackMat);
    for (const x of [r.x0 + 0.05, (r.x0 + r.x1) / 2, r.x1 - 0.05]) box(root, x - 0.03, x + 0.03, 0, 1.0, r.z0, r.z1, rackMat);
    for (let i = 0; i < 10; i++) for (const [ti, y] of [[0, 0.55], [1, 1.01]] as Array<[number, number]>) {
      const d = makeDumbbell(plateColors[(i + ti * 3) % plateColors.length] ?? 0xe0483c, 0.85 + i * 0.04);
      d.position.set(r.x0 + 0.45 + i * 0.75, y + 0.06, (r.z0 + r.z1) / 2);
      root.add(d);
      if (ti === 1 && (i === 3 || i === 4)) pressPairs.push(d);
    }
    obstacle(r.x0, r.x1, r.z0, r.z1, 1.2);
  }

  // ---------- bench press ----------
  const bar = new THREE.Group();
  {
    const barM = mat(0xc3c9d1, 0.25);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.2, 8), barM);
    shaft.rotation.z = Math.PI / 2;
    bar.add(shaft);
    for (const sx of [-1, 1]) {
      for (const [o, rr, c] of [[0.8, 0.2, 0x30343f], [0.88, 0.2, 0xe0483c], [0.96, 0.14, 0x30343f]] as Array<[number, number, number]>) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 0.06, 14), mat(c, 0.5));
        p.rotation.z = Math.PI / 2;
        p.position.x = sx * o;
        p.castShadow = true;
        bar.add(p);
      }
    }
    root.add(bar);
  }
  const b = GYM.bench;
  const barRest = new THREE.Vector3(b.x, 1.12, b.rackZ);
  bar.position.copy(barRest);
  {
    const fm = mat(0x30343f, 0.5);
    rbox(root, 0.7, 0.14, b.z1 - b.z0, b.x, b.top - 0.07, (b.z0 + b.z1) / 2, mat(0x1d2128, 0.5), 0.05);
    rbox(root, 0.74, 0.06, b.z1 - b.z0 + 0.04, b.x, b.top + 0.02, (b.z0 + b.z1) / 2, mat(0xd63b4b, 0.6), 0.03);
    box(root, b.x - 0.3, b.x - 0.24, 0, b.top - 0.12, b.z0 + 0.1, b.z0 + 0.2, fm);
    box(root, b.x + 0.24, b.x + 0.3, 0, b.top - 0.12, b.z0 + 0.1, b.z0 + 0.2, fm);
    box(root, b.x - 0.3, b.x - 0.24, 0, b.top - 0.12, b.z1 - 0.2, b.z1 - 0.1, fm);
    box(root, b.x + 0.24, b.x + 0.3, 0, b.top - 0.12, b.z1 - 0.2, b.z1 - 0.1, fm);
    // uprights + hooks
    for (const sx of [-1.05, 1.05]) {
      box(root, b.x + sx - 0.04, b.x + sx + 0.04, 0, 1.5, b.rackZ - 0.04, b.rackZ + 0.04, fm);
      box(root, b.x + sx - 0.12, b.x + sx + 0.12, 1.03, 1.07, b.rackZ - 0.06, b.rackZ + 0.06, fm);
      box(root, b.x + sx - 0.3, b.x + sx + 0.3, 0, 0.05, b.rackZ - 0.4, b.rackZ + 0.4, fm);
    }
    box(root, b.x - 1.05, b.x + 1.05, 1.46, 1.5, b.rackZ - 0.04, b.rackZ + 0.04, fm);
    obstacle(b.x - 1.15, b.x + 1.15, b.rackZ - 0.45, b.rackZ + 0.45, 1.5);
    obstacle(b.x - 0.4, b.x + 0.4, b.z0, b.z1, 0.5);
    // weight plate tree
    cyl(root, 0.03, 1.2, b.x + 2.2, 0, b.rackZ + 0.1, fm);
    for (let i = 0; i < 5; i++) cyl(root, 0.2, 0.05, b.x + 2.2, 0.12 + i * 0.09, b.rackZ + 0.1, mat(plateColors[i % plateColors.length] ?? 0xe0483c, 0.5));
    obstacle(b.x + 1.9, b.x + 2.5, b.rackZ - 0.2, b.rackZ + 0.4, 1.2);
  }

  // ---------- water station ----------
  const bottles: THREE.Group[] = [];
  {
    const w = GYM.water;
    rbox(root, 0.55, 1.05, 0.55, w.x, 0.525, w.z - 0.9, mat(0xe9eef2, 0.4), 0.05);
    cyl(root, 0.17, 0.42, w.x, 1.05, w.z - 0.9, new THREE.MeshStandardMaterial({ color: 0x7ec8f0, transparent: true, opacity: 0.55, roughness: 0.1 }));
    box(root, w.x + 0.22, w.x + 0.3, 0.7, 0.8, w.z - 1.0, w.z - 0.8, mat(0x3a7bd5, 0.4), false, false);
    // table with bottles
    rbox(root, 0.7, 0.05, 1.6, w.x, 0.92, w.z + 0.2, mat(TEAL, 0.5), 0.02);
    box(root, w.x - 0.3, w.x - 0.26, 0, 0.92, w.z - 0.55, w.z - 0.5, mat(DARKG, 0.5));
    box(root, w.x + 0.26, w.x + 0.3, 0, 0.92, w.z - 0.55, w.z - 0.5, mat(DARKG, 0.5));
    box(root, w.x - 0.3, w.x - 0.26, 0, 0.92, w.z + 0.9, w.z + 0.95, mat(DARKG, 0.5));
    box(root, w.x + 0.26, w.x + 0.3, 0, 0.92, w.z + 0.9, w.z + 0.95, mat(DARKG, 0.5));
    const cols = [0x3a7bd5, 0xf49ab0, 0x2fb6a5, 0xf2c94c, 0xb48be0, 0xe0483c];
    for (let i = 0; i < 6; i++) {
      const bt = makeBottle(cols[i] ?? 0x3a7bd5);
      bt.position.set(w.x + (i % 2) * 0.2 - 0.1, 0.945, w.z - 0.3 + Math.floor(i / 2) * 0.35);
      root.add(bt);
      bottles.push(bt);
    }
    sign(root, 'WATER', 0.9, 0.3, 900.1, 2.1, w.z - 0.9, Math.PI / 2, '#3a7bd5', '#ffffff', false, '800 60px "Baloo 2", system-ui, sans-serif');
    obstacle(w.x - 0.4, w.x + 0.4, w.z - 1.3, w.z + 1.05, 1.1);
  }

  // ---------- machines and decor ----------
  const frameM = mat(0x2b2f3a, 0.5);
  const padM = mat(0xd63b4b, 0.6);
  {
    // leg press (x 917..919.6, z -20..-16.6)
    const x = 918.2;
    const z = -19.0;
    rbox(root, 1.0, 0.2, 2.2, x, 0.3, z, frameM, 0.05);
    rbox(root, 0.7, 0.14, 0.9, x, 0.6, z - 0.2, padM, 0.05);
    rbox(root, 0.7, 0.5, 0.14, x, 0.95, z - 0.62, padM, 0.05);
    box(root, x - 0.5, x - 0.44, 0.1, 1.6, z + 0.4, z + 0.5, frameM);
    box(root, x + 0.44, x + 0.5, 0.1, 1.6, z + 0.4, z + 0.5, frameM);
    box(root, x - 0.5, x + 0.5, 1.2, 1.4, z + 0.45, z + 0.55, frameM);
    obstacle(x - 0.7, x + 0.7, z - 1.2, z + 1.2, 1.4);
    // cable crossover (x 921..927)
    const cx = 924;
    const cz = -20.9;
    for (const sx of [-1.8, 1.8]) box(root, cx + sx - 0.07, cx + sx + 0.07, 0, 2.6, cz - 0.07, cz + 0.07, frameM);
    box(root, cx - 1.8, cx + 1.8, 2.5, 2.6, cz - 0.07, cz + 0.07, frameM);
    for (const sx of [-1.8, 1.8]) {
      box(root, cx + sx - 0.12, cx + sx + 0.12, 0.2, 1.4, cz + 0.1, cz + 0.35, mat(0x8d949e, 0.4));
      box(root, cx + sx - 0.02, cx + sx + 0.02, 0.9, 2.5, cz + 0.3, cz + 0.34, mat(0x5a5f6a, 0.3), false, false);
    }
    obstacle(cx - 1.95, cx + 1.95, cz - 0.2, cz + 0.45, 2.0);
    // lat pulldown (x 933)
    const lx = 933.6;
    const lz = -19.0;
    rbox(root, 1.2, 0.1, 1.2, lx, 0.05, lz, frameM, 0.03);
    box(root, lx - 0.6, lx - 0.54, 0, 2.5, lz + 0.5, lz + 0.56, frameM);
    box(root, lx + 0.54, lx + 0.6, 0, 2.5, lz + 0.5, lz + 0.56, frameM);
    box(root, lx - 0.6, lx + 0.6, 2.4, 2.5, lz + 0.5, lz + 0.56, frameM);
    rbox(root, 0.5, 0.12, 0.5, lx, 0.5, lz, padM, 0.04);
    obstacle(lx - 0.7, lx + 0.7, lz - 0.7, lz + 0.7, 1.2);
  }
  {
    // kettlebell rack + medicine balls + exercise balls
    const kx = 900.6;
    for (let i = 0; i < 6; i++) {
      const kb = new THREE.Group();
      ball(kb, 0.1 + (i % 3) * 0.015, 0, 0.12, 0, mat(i % 2 ? 0x30343f : 0xe0483c, 0.4));
      const hnd = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 6, 12, Math.PI), mat(0x30343f, 0.4));
      hnd.position.y = 0.2;
      kb.add(hnd);
      kb.position.set(kx + 0.3 + (i % 3) * 0.28, 0.55 + Math.floor(i / 3) * 0.0, -20.5 + Math.floor(i / 3) * 0.7);
      root.add(kb);
    }
    box(root, kx, kx + 1.2, 0.4, 0.45, -21.0, -19.6, frameM);
    for (const xs of [kx + 0.1, kx + 1.1]) box(root, xs - 0.03, xs + 0.03, 0, 0.45, -21.0, -19.6, frameM);
    obstacle(kx - 0.05, kx + 1.25, -21.05, -19.55, 0.8);
    for (const [bx, bz, c] of [[902.5, -12.0, 0xb48be0], [903.5, -12.6, 0x2fb6a5], [901.8, -11.0, 0xf49ab0]] as Array<[number, number, number]>) {
      ball(root, 0.34, bx, 0.34, bz, mat(c, 0.55));
      obstacle(bx - 0.34, bx + 0.34, bz - 0.34, bz + 0.34, 0.8);
    }
  }
  // lounge: benches, plant, wall TV
  {
    const r = GYM.rest;
    const benchM = mat(0x8a5a40, 0.6);
    rbox(root, 3.0, 0.1, 0.62, r.x, 0.41, r.z, benchM, 0.04);
    for (const sx of [-1.35, 1.35]) box(root, r.x + sx - 0.05, r.x + sx + 0.05, 0, 0.4, r.z - 0.25, r.z + 0.25, frameM);
    rbox(root, 3.0, 0.5, 0.06, r.x, 0.9, r.z - 0.35, mat(0x8a5a40, 0.6), 0.03);
    // towel + water bottle on the bench
    rbox(root, 0.45, 0.04, 0.3, r.x - 1.2, 0.48, r.z, mat(0xffffff, 0.9), 0.015);
    const bt = makeBottle(0x3a7bd5);
    bt.position.set(r.x + 1.3, 0.46, r.z + 0.05);
    root.add(bt);
    obstacle(r.x - 1.6, r.x + 1.6, r.z - 0.4, r.z + 0.35, 0.8);
    plant(r.x + 2.6, r.z + 0.2, 1.3);
    plant(r.x - 2.8, r.z + 0.2, 1.1);
    rbox(root, 2.2, 1.2, 0.06, 912, 2.4, -21.85, mat(0x111418, 0.2), 0.03);
    box(root, 911.0, 913.0, 1.9, 2.9, -21.82, -21.8, glow(0x2a355a, 0.7), false, false);
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 20), mat(0xffffff, 0.5));
    clock.rotation.x = Math.PI / 2;
    clock.position.set(906, 3.2, -21.9);
    root.add(clock);
  }
  // equipment lights
  light(908, 3.9, -12, 60, 18);
  light(918, 3.9, -12, 60, 18);
  light(928, 3.9, -12, 60, 18);
  light(908, 3.9, -3, 55, 17);
  light(920, 3.9, -3, 55, 17);
  light(930, 3.9, -3, 55, 17);
  light(910, 3.9, -19, 55, 17);
  light(926, 3.9, -19, 55, 17);
  const sunLights: THREE.PointLight[] = [];
  for (const x of [923, 931]) {
    const sl = new THREE.PointLight(0xffd49a, 40, 14, 2);
    sl.position.set(x, 2.4, -1.2);
    sl.visible = false;
    root.add(sl);
    sunLights.push(sl);
  }

  // ---------- background gym-goers ----------
  const npcs: Npc[] = [];
  const addNpc = (spec: BearSpec, name: string, x: number, z: number, y: number, heading: number, setup: (r: BearRig) => void, tick: (r: BearRig, dt: number, t: number) => void): void => {
    const rig = new BearRig(spec, name);
    rig.setBackpack(false);
    rig.setOutfit('gym');
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = heading;
    root.add(rig.root);
    if (name !== 'Gina') obstacle(x - 0.42, x + 0.42, z - 0.42, z + 0.42, 1.8);
    setup(rig);
    npcs.push({ rig, tick: (dt, t) => (tick(rig, dt, t), rig.update(dt)) });
  };
  const gb = makeDumbbell(0x3a7bd5, 0.9);
  void gb;
  const equip = (r: BearRig, color: number): void => {
    for (const a of [r.carry, r.carryL]) {
      const d = makeDumbbell(color, 0.9);
      d.scale.setScalar(1 / 0.8);
      d.position.set(0, 0.08, 0.04);
      a.add(d);
    }
  };
  // a grey bear running next to the couple's treadmills
  addNpc(
    npcSpec(0x8c939c, 0xd9dde2, 0xc4c9d0),
    'Gina',
    914.2,
    -17.6,
    GYM.deckTop + 0.015,
    Math.PI,
    (r) => {
      r.mode = 'treadmill';
      r.treadSpeed = 2.8;
      r.setExpression('excited');
    },
    () => undefined,
  );
  treadmills[3]?.setSpeed(2.8);
  treadmills[3]?.setScreen(10.1, 0, 0);
  // a tan bear curling at the far end of the east rack
  addNpc(
    npcSpec(0xc9a27a, 0xf1ddc3, 0xe0b891),
    'Max',
    GYM.curlSpots[2]?.x ?? 933,
    GYM.curlSpots[2]?.z ?? -5.6,
    0,
    Math.PI / 2,
    (r) => {
      r.mode = 'curl';
      equip(r, 0xe0483c);
      r.setExpression('neutral');
    },
    (r, _dt, t) => {
      r.rep = (1 - Math.cos(t * 2.1)) / 2;
      r.rep2 = (1 - Math.cos(t * 2.1 + Math.PI)) / 2;
    },
  );
  // a dark bear pressing at the south mirror
  addNpc(
    npcSpec(0x4b4650, 0xb8b0b8, 0x8e8791),
    'Rex',
    GYM.pressSpots[2]?.x ?? 916.4,
    GYM.pressSpots[2]?.z ?? -3,
    0,
    0,
    (r) => {
      r.mode = 'press';
      equip(r, 0xf2c94c);
    },
    (r, _dt, t) => {
      r.rep = (1 - Math.cos(t * 1.6)) / 2;
    },
  );
  // a cream bear stretching on a yoga mat
  addNpc(
    npcSpec(0xe9d5b0, 0xfff1dc, 0xf3bfa8),
    'Mia',
    905.5,
    -8.5,
    0.012,
    -Math.PI / 4,
    (r) => {
      r.mode = 'stretch';
      r.setExpression('content');
    },
    () => undefined,
  );

  // ---------- lights / looks ----------
  let currentLook: Look = LOOKS.day;
  const applyLook = (l: Look): void => {
    currentLook = l;
    for (const m of skyMats) {
      m.color.setHex(l.sky);
      m.emissive.setHex(l.skyEmissive);
      m.emissiveIntensity = l.skyIntensity;
    }
    for (const sl of sunLights) {
      sl.color.setHex(l.sunColor);
      sl.intensity = 40 * l.sun;
    }
    for (const lt of lights) lt.intensity = (baseIntensity.get(lt) ?? 0) * (0.95 + l.lamps * 0.15);
  };
  applyLook(LOOKS.day);

  // ---------- navigation for the companion and background characters ----------
  const nodes: Array<[number, number]> = [];
  for (const x of [902.5, 905.5, 909, 912.5, 916, 919.5, 923, 926.5, 930, 933])
    for (const z of [-15.2, -12.4, -6.2, -2.8]) nodes.push([x, z]);
  for (const t of GYM.treadmills) nodes.push([t.x, t.z + 1.9]);
  for (const [x, z] of [[896.5, -6], [902.5, -6], [899.0, -6]] as Array<[number, number]>) nodes.push([x, z]);
  const router = new Router(obstacles, nodes, 0.34);

  // ---------- beacon ----------
  const beacon = createBeacon(halo, { arrowY: 2.4, beamH: 2.2, scale: 0.5 });
  beacon.group.visible = false;
  root.add(beacon.group);
  disposables.push(beacon);
  animated.push((_d, t) => {
    if (beacon.group.visible) beacon.update(t);
  });

  return {
    group: root,
    lights,
    treadmills,
    curlPairs,
    pressPairs,
    bar,
    barRest,
    bottles,
    doorLeaves,
    router,
    setLook: applyLook,
    setBeacon(pos) {
      beacon.group.visible = pos !== null;
      if (pos) beacon.group.position.set(pos.x, 0, pos.z);
    },
    setDoorOpen(u) {
      for (let i = 0; i < doorLeaves.length; i++) {
        const l = doorLeaves[i];
        if (l) l.rotation.y = (i === 0 ? -1 : 1) * u * 1.5;
      }
    },
    update(dt, t) {
      for (const fn of animated) fn(dt, t);
      for (const n of npcs) n.tick(dt, t);
    },
    dispose() {
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      for (const n of npcs) {
        n.rig.root.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
          mats.forEach((mm) => mm.dispose());
        });
      }
      for (const t of beltTextures) t.dispose();
      for (const d of disposables) d.dispose();
      void currentLook;
      scene.remove(root);
    },
  };
}
