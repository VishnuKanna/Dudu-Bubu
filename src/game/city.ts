import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BearRig, BearSpec } from './characters';
import { createMotorcycle, Motorcycle } from './motorcycle';
import { ball, box, cyl, glow, haloTexture, mat, sign } from './world';

/** The city lives far from the other scenes; positions below are local, the group is offset by CITY_Z. */
export const CITY_Z = 800;
export type Signal = 'green' | 'yellow' | 'red';

export const INTERSECTIONS = [90, 170];
const AVENUE_END = 270;
const CYCLE = 20;

export interface Vehicle {
  group: THREE.Group;
  axis: 'x' | 'z';
  dir: 1 | -1;
  lane: number;
  pos: number;
  speed: number;
  vmax: number;
  len: number;
  kind: 'car' | 'bus' | 'bike';
  bike?: Motorcycle;
  /** Driven by the scene (the player's car): other traffic keeps its distance, but it is not stepped here. */
  external?: boolean;
  /** Half width, used by the scene's collision tests. */
  halfWidth?: number;
}

export interface Pedestrian {
  rig: BearRig;
  dir: 1 | -1;
  z: number;
  x: number;
  speed: number;
}

export interface City {
  group: THREE.Group;
  /** Dudu's route through the city (world coordinates), ending in front of the GT office entrance. */
  route: THREE.CatmullRomCurve3;
  routeLength: number;
  /** Arc length of the stop line before each intersection (route start = 0). */
  stopLineS: number[];
  /** Arc length where the bike reaches the office forecourt. */
  parkS: number;
  /** Signal for east-west traffic at an intersection. */
  signal(i: number): Signal;
  /** Holds the east-west signal at red (true) or returns it to its normal cycle (false). */
  holdRed(i: number, on: boolean): void;
  campus: { door: THREE.Vector3; park: THREE.Vector3; setDoorsOpen(on: boolean): void; doorsOpen(): number };
  vehicles: Vehicle[];
  pedestrians: Pedestrian[];
  update(dt: number, t: number): void;
  /** Removes some vehicles (used to leave the player's lane less crowded). */
  removeVehicles(pred: (v: Vehicle, index: number) => boolean): void;
  dispose(): void;
}

const PED_SPECS: BearSpec[] = [
  { fur: 0x8d8d95, muzzle: 0xdcdce2, inner: 0xb5b5bd, nose: 0x2b2b30, hoodie: 0x6fa8dc, cuff: 0x8d8d95, pants: 0x3b3b46, shoes: 0xf0f0f0, pack: 0x884455, bow: false, scale: 0.8 },
  { fur: 0xc9a27a, muzzle: 0xf2dcc0, inner: 0xe0b894, nose: 0x3b2417, hoodie: 0xe8b04a, cuff: 0xc9a27a, pants: 0x5a4a3a, shoes: 0xffffff, pack: 0x3a6a8a, bow: false, scale: 0.82 },
  { fur: 0x3d3a40, muzzle: 0x8a868c, inner: 0x6a666c, nose: 0x111111, hoodie: 0xd9708f, cuff: 0x3d3a40, pants: 0x2a2a30, shoes: 0xf0a0b0, pack: 0xf6d6cf, bow: true, scale: 0.78 },
  { fur: 0xf2e8da, muzzle: 0xfff6ea, inner: 0xf5cbb5, nose: 0x3b2c2c, hoodie: 0x74b98a, cuff: 0xf2e8da, pants: 0x3a4a5a, shoes: 0xe0e0e0, pack: 0x6a5a8a, bow: false, scale: 0.8 },
];

export function createCity(scene: THREE.Scene): City {
  const root = new THREE.Group();
  root.name = 'city';
  root.position.z = CITY_Z;
  scene.add(root);
  const disposables: Array<{ dispose(): void }> = [];
  const halo = haloTexture();
  disposables.push(halo);
  const rnd = mulberry(7);

  // ---------- ground, road, sidewalks ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 500), mat(0xb9d9a0, 1));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(130, -0.03, 0);
  ground.receiveShadow = true;
  root.add(ground);
  disposables.push(ground.geometry);
  box(root, -30, AVENUE_END + 30, -0.02, 0.0, -8, 8, mat(0x5f5a68, 0.95), false, true); // asphalt
  for (const iz of INTERSECTIONS) box(root, iz - 5, iz + 5, -0.02, 0.0, -60, 60, mat(0x5f5a68, 0.95), false, true); // side streets
  for (let x = -25; x < AVENUE_END + 25; x += 7) {
    if (INTERSECTIONS.some((i) => Math.abs(x + 1.5 - i) < 7)) continue;
    box(root, x, x + 3.5, 0, 0.012, -0.08, 0.08, mat(0xf1ead0), false, false); // centre line
    box(root, x, x + 3.5, 0, 0.012, -3.95, -3.85, mat(0xf1ead0), false, false); // lane lines
    box(root, x, x + 3.5, 0, 0.012, 3.85, 3.95, mat(0xf1ead0), false, false);
  }
  box(root, -30, AVENUE_END + 30, 0, 0.16, -12, -8, mat(0xe3d6c8, 0.9), false, true);
  box(root, -30, AVENUE_END + 30, 0, 0.16, 8, 12, mat(0xe3d6c8, 0.9), false, true);
  box(root, -30, AVENUE_END + 30, 0, 0.4, -0.35, 0.35, mat(0xcdbfb0), false, true); // median
  for (let x = -20; x < AVENUE_END + 20; x += 14) {
    ball(root, 0.45, x, 0.7, 0, mat(0x5fae5a, 0.9), 1.2, 1, 1);
    ball(root, 0.15, x + 0.3, 1.0, 0.1, mat(0xff8fb1));
  }
  for (const ix of INTERSECTIONS) {
    for (let k = 0; k < 8; k++) {
      const z = -7.4 + k * 2.1;
      box(root, ix - 6.2, ix - 5.0, 0, 0.012, z, z + 1.0, mat(0xffffff), false, false);
      box(root, ix + 5.0, ix + 6.2, 0, 0.012, z, z + 1.0, mat(0xffffff), false, false);
    }
    for (let k = 0; k < 5; k++) {
      const x = ix - 4.2 + k * 2.1;
      box(root, x, x + 1.0, 0, 0.012, -7.2, -6.0, mat(0xffffff), false, false);
      box(root, x, x + 1.0, 0, 0.012, 6.0, 7.2, mat(0xffffff), false, false);
    }
  }

  // ---------- buildings ----------
  const facadeTextures: THREE.CanvasTexture[] = [];
  const facade = (bg: string, win: string): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = bg;
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = win;
      for (let r = 0; r < 2; r++) for (let q = 0; q < 2; q++) g.fillRect(14 + q * 64, 16 + r * 64, 36, 40);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    facadeTextures.push(t);
    return t;
  };
  const palettes: Array<[string, string, number]> = [
    ['#f2d6a8', '#8fb4cf', 0xf2d6a8],
    ['#d8b8d9', '#b9d6e6', 0xd8b8d9],
    ['#b9d6e6', '#f6e6d4', 0xb9d6e6],
    ['#f0b9b0', '#9fd0ee', 0xf0b9b0],
    ['#bad7c1', '#f5f0e0', 0xbad7c1],
  ];
  const texes = palettes.map(([bg, win]) => facade(bg, win));
  const buildingSegments = (side: 1 | -1) => {
    let x = -26;
    while (x < AVENUE_END + 20) {
      const w = 11 + Math.floor(rnd() * 12);
      if (INTERSECTIONS.some((i) => x + w > i - 5.5 && x < i + 5.5)) {
        x = INTERSECTIONS.find((i) => x + w > i - 5.5 && x < i + 5.5) ?? x;
        x += 6;
        continue;
      }
      if (side === -1 && x + w > 192 && x < 244) {
        x += w + 1; // the GT campus stands here
        continue;
      }
      const h = 12 + Math.floor(rnd() * 26);
      const d = 16 + Math.floor(rnd() * 8);
      const pi = Math.floor(rnd() * palettes.length);
      const tex = (texes[pi] as THREE.CanvasTexture).clone();
      tex.needsUpdate = true;
      tex.repeat.set(w / 5, h / 5);
      facadeTextures.push(tex);
      const front = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
      const plain = mat(palettes[pi]?.[2] ?? 0xf2d6a8, 0.9);
      const roof = mat(0xc9b9aa, 0.9);
      // BoxGeometry faces: +x -x +y -y +z -z
      const mats = [plain, plain, roof, plain, side === -1 ? front : plain, side === 1 ? front : plain];
      const geo = new THREE.BoxGeometry(w, h, d);
      const m = new THREE.Mesh(geo, mats);
      m.position.set(x + w / 2, h / 2, side * (14 + d / 2));
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);
      disposables.push(geo, front);
      // shop awning along the ground floor
      box(root, x + 0.5, x + w - 0.5, 3.0, 3.3, side * 12.6, side * 14.0, mat([0xd9708f, 0x6fb3d9, 0xe8b04a][pi % 3] ?? 0xd9708f), true, false);
      x += w + 1.2;
    }
  };
  buildingSegments(1);
  buildingSegments(-1);
  // distant skyline
  for (let i = 0; i < 14; i++) box(root, -40 + i * 26, -26 + i * 26, 0, 30 + ((i * 53) % 40), 80, 94, mat(0xc4b0cf, 1), false, false);

  // ---------- street furniture ----------
  for (const side of [-1, 1]) {
    for (let x = -10; x < AVENUE_END + 10; x += 21) {
      if (INTERSECTIONS.some((i) => Math.abs(x - i) < 9)) continue;
      if (side === -1 && x > 196 && x < 236) continue;
      const g = new THREE.Group();
      g.position.set(x, 0, side * 10.8);
      cyl(g, 0.16, 1.9, 0, 0, 0, mat(0x7b533a));
      ball(g, 1.3, 0, 2.9, 0, mat([0x74c06a, 0x8bd07b, 0xf7b3c9][Math.floor(rnd() * 3)] ?? 0x74c06a, 0.9));
      root.add(g);
    }
    for (let x = 5; x < AVENUE_END; x += 32) {
      if (INTERSECTIONS.some((i) => Math.abs(x - i) < 10)) continue;
      cyl(root, 0.08, 4.6, x, 0, side * 8.6, mat(0x3b3340));
      box(root, x - 0.05, x + 0.05, 4.5, 4.58, side * 8.6 - side * 0.9, side * 8.6, mat(0x3b3340), false, false);
      ball(root, 0.22, x, 4.45, side * 8.6 - side * 0.9, glow(0xffe4a8, 2));
    }
  }
  // bus stop with shelter
  box(root, 128, 134, 2.6, 2.75, -11.5, -9.0, mat(0x6fb3d9), true, false);
  for (const dx of [128.2, 133.8]) box(root, dx - 0.05, dx + 0.05, 0, 2.6, -11.4, -11.3, mat(0x4a4552), false, false);
  box(root, 128.1, 133.9, 0.4, 0.5, -11.4, -10.6, mat(0xb98b5e), false, false);
  // ---------- traffic signals ----------
  interface Head {
    ix: number;
    axis: 'x' | 'z';
    lights: THREE.MeshStandardMaterial[];
  }
  const heads: Head[] = [];
  const makeHead = (x: number, z: number, rotY: number, ix: number, axis: 'x' | 'z') => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    cyl(g, 0.07, 3.8, 0, 0, 0, mat(0x2a272d));
    box(g, -0.2, 0.2, 3.2, 4.2, -0.12, 0.12, mat(0x2a272d), true, false);
    const lights: THREE.MeshStandardMaterial[] = [];
    [0xff3b3b, 0xffc533, 0x3bd16f].forEach((c, k) => {
      const m = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: c, emissiveIntensity: 0.1, roughness: 0.5 });
      disposables.push(m);
      lights.push(m);
      const b = ball(g, 0.1, 0, 3.95 - k * 0.32, 0.13, m);
      b.castShadow = false;
    });
    root.add(g);
    heads.push({ ix, axis, lights });
  };
  for (const ix of INTERSECTIONS) {
    makeHead(ix - 6, -8.6, 0, ix, 'x'); // faces +z .. seen by +x traffic is at the near-left corner
    makeHead(ix + 6, 8.6, Math.PI, ix, 'x');
    makeHead(ix + 6.2, -8.6, -Math.PI / 2, ix, 'z');
    makeHead(ix - 6.2, 8.6, Math.PI / 2, ix, 'z');
  }
  const overrides = new Map<number, boolean>();
  let clock = 0;
  const cycleState = (i: number): Signal => {
    if (overrides.get(i)) return 'red';
    const ph = (clock + (i === 0 ? 0 : 7)) % CYCLE;
    if (ph < 9) return 'green';
    if (ph < 10.5) return 'yellow';
    return 'red';
  };
  const crossState = (i: number): Signal => {
    if (overrides.get(i)) return 'green';
    const ph = (clock + (i === 0 ? 0 : 7)) % CYCLE;
    if (ph >= 11.2 && ph < 19.0) return 'green';
    if (ph >= 19.0) return 'yellow';
    return 'red';
  };
  const stateFor = (ix: number, axis: 'x' | 'z'): Signal => {
    const i = INTERSECTIONS.indexOf(ix);
    return axis === 'x' ? cycleState(i) : crossState(i);
  };

  // ---------- vehicles ----------
  const carBody = new RoundedBoxGeometry(3.6, 0.7, 1.7, 3, 0.22);
  const carCabin = new RoundedBoxGeometry(2.0, 0.6, 1.55, 3, 0.2);
  const busBody = new RoundedBoxGeometry(8.4, 2.4, 2.3, 3, 0.25);
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 12);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fc4dc, roughness: 0.15 });
  const tyreMat = mat(0x1d1b20, 0.9);
  disposables.push(carBody, carCabin, busBody, wheelGeo, glassMat);
  const vehicles: Vehicle[] = [];
  const addMesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const me = new THREE.Mesh(geo, m);
    me.position.set(x, y, z);
    me.castShadow = true;
    me.receiveShadow = true;
    parent.add(me);
    return me;
  };
  const makeCar = (color: number): THREE.Group => {
    const g = new THREE.Group();
    addMesh(g, carBody, mat(color, 0.35), 0, 0.62, 0);
    addMesh(g, carCabin, mat(color, 0.35), -0.2, 1.2, 0);
    addMesh(g, carCabin, glassMat, -0.2, 1.22, 0).scale.set(0.97, 0.8, 1.01);
    for (const wx of [-1.15, 1.15]) for (const wz of [-0.86, 0.86]) {
      const w = addMesh(g, wheelGeo, tyreMat, wx, 0.34, wz);
      w.rotation.x = Math.PI / 2;
    }
    for (const dz of [-0.6, 0.6]) {
      ball(g, 0.12, 1.8, 0.7, dz, glow(0xfff2c0, 2), 0.5, 1, 1);
      ball(g, 0.1, -1.8, 0.7, dz, glow(0xff3b3b, 1.5), 0.5, 1, 1);
    }
    return g;
  };
  const makeBus = (color: number): THREE.Group => {
    const g = new THREE.Group();
    addMesh(g, busBody, mat(color, 0.4), 0, 1.65, 0);
    box(g, -4.0, 4.0, 1.6, 2.4, -1.16, 1.16, glassMat, false, false);
    for (const wx of [-2.6, 2.6]) for (const wz of [-1.1, 1.1]) {
      const w = addMesh(g, wheelGeo, tyreMat, wx, 0.34, wz);
      w.rotation.x = Math.PI / 2;
      w.scale.setScalar(1.15);
    }
    box(g, -4.2, 4.2, 0.65, 0.85, -1.17, 1.17, mat(0xffffff, 0.5), false, false);
    return g;
  };
  const place = (v: Vehicle): void => {
    if (v.axis === 'x') {
      v.group.position.set(v.pos, 0, v.lane);
      v.group.rotation.y = v.dir === 1 ? 0 : Math.PI;
    } else {
      v.group.position.set(v.lane, 0, v.pos);
      v.group.rotation.y = v.dir === 1 ? -Math.PI / 2 : Math.PI / 2;
    }
  };
  const carColors = [0xf09ab4, 0x6fb5e6, 0xf5d68a, 0xe8e8ee, 0x9fd0b0, 0xe0483c, 0xc9a0e8];
  const addVehicle = (kind: 'car' | 'bus' | 'bike', axis: 'x' | 'z', dir: 1 | -1, lane: number, pos: number, vmax: number): void => {
    let group: THREE.Group;
    let len = 3.8;
    let bike: Motorcycle | undefined;
    if (kind === 'bus') {
      group = makeBus([0xd9506a, 0x4a86c9, 0xf09a3a][Math.floor(rnd() * 3)] ?? 0xd9506a);
      len = 8.6;
    } else if (kind === 'bike') {
      bike = createMotorcycle({ body: [0xe0483c, 0xf5b83a, 0x6a8ae0][Math.floor(rnd() * 3)] ?? 0xe0483c, seat: 0x2a2a30 });
      const blob = new THREE.Group();
      ball(blob, 0.28, 0, 1.15, 0, mat(0x8a6a4a, 0.8), 1, 1.2, 0.9);
      ball(blob, 0.24, 0.05, 1.7, 0, mat(0xc9a27a, 0.7));
      bike.lean.add(blob);
      blob.position.x = -0.1;
      group = bike.group;
      len = 2.2;
    } else {
      group = makeCar(carColors[Math.floor(rnd() * carColors.length)] ?? 0xf09ab4);
    }
    root.add(group);
    const v: Vehicle = { group, axis, dir, lane, pos, speed: vmax * 0.7, vmax, len, kind, bike };
    vehicles.push(v);
    place(v);
  };
  // east-bound outer lane (the inner lane z=-2.5 is kept clear for Dudu's motorcycle)
  const populate = (axis: 'x' | 'z', dir: 1 | -1, lane: number, from: number, to: number, kinds: Array<'car' | 'bus' | 'bike'>): void => {
    let p = from + rnd() * 20;
    let k = 0;
    while (p < to) {
      const kind = kinds[k++ % kinds.length] ?? 'car';
      addVehicle(kind, axis, dir, lane, dir === 1 ? p : to - (p - from), kind === 'bus' ? 7.5 : kind === 'bike' ? 9.5 : 8.5 + rnd() * 3);
      p += 32 + rnd() * 26;
    }
  };
  populate('x', 1, -5.3, -10, AVENUE_END, ['car', 'bus', 'car', 'bike', 'car']);
  populate('x', -1, 2.5, -10, AVENUE_END, ['car', 'car', 'bus', 'car']);
  populate('x', -1, 5.3, -10, AVENUE_END, ['bike', 'car', 'car', 'car', 'bus']);
  for (const ix of INTERSECTIONS) {
    populate('z', 1, ix - 2.5, -45, 45, ['car', 'car']);
    populate('z', -1, ix + 2.5, -45, 45, ['car', 'car']);
  }

  const stopLineFor = (v: Vehicle, ix: number): number => {
    if (v.axis === 'x') return v.dir === 1 ? ix - 8.5 : ix + 8.5;
    return v.dir === 1 ? -10.5 : 10.5;
  };
  const stepVehicle = (v: Vehicle, dt: number): void => {
    if (v.external) return;
    let target = v.vmax;
    // keep a safe distance to the vehicle in front
    for (const o of vehicles) {
      if (o === v || o.axis !== v.axis || o.dir !== v.dir) continue;
      if (v.axis === 'x' ? Math.abs(o.lane - v.lane) > 1.9 : o.lane !== v.lane) continue;
      const gap = v.dir * (o.pos - v.pos) - (o.len + v.len) / 2;
      if (gap > -0.01 && gap < 16) target = Math.min(target, Math.max(0, (gap - 2.2) * 1.4), o.speed + 0.8);
    }
    // obey the traffic signals
    for (const ix of INTERSECTIONS) {
      if (v.axis === 'x' && Math.abs(v.pos - ix) > 60) continue;
      if (v.axis === 'z' && Math.abs(v.lane - ix) > 6) continue;
      const state = stateFor(ix, v.axis);
      if (state === 'green') continue;
      const stop = stopLineFor(v, ix);
      const front = v.pos + v.dir * v.len * 0.5;
      const dist = v.dir * (stop - front);
      if (dist > -0.3 && dist < 45) {
        const canStopYellow = dist > (v.speed * v.speed) / (2 * 4.5);
        if (state === 'red' || canStopYellow) target = Math.min(target, Math.max(0, (dist - 0.6) * 1.1));
      }
    }
    const dv = target - v.speed;
    v.speed += Math.max(-7 * dt, Math.min(3.2 * dt, dv));
    if (v.speed < 0.02 && target === 0) v.speed = 0;
    v.pos += v.dir * v.speed * dt;
    // wrap around, as long as the entry point is free
    const limit = v.axis === 'x' ? [-14, AVENUE_END + 10] : [-48, 48];
    const lo = limit[0] ?? -14;
    const hi = limit[1] ?? 270;
    if (v.dir === 1 && v.pos > hi) v.pos = lo;
    if (v.dir === -1 && v.pos < lo) v.pos = hi;
    place(v);
    v.bike?.update(dt, v.speed, 0);
  };

  // ---------- pedestrians ----------
  const pedestrians: Pedestrian[] = [];
  const addPed = (spec: BearSpec, x: number, z: number, dir: 1 | -1, speed: number): void => {
    const rig = new BearRig(spec, 'Pedestrian');
    rig.root.position.set(x, 0.16, z);
    rig.root.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    rig.setExpression(Math.random() < 0.5 ? 'happy' : 'neutral');
    root.add(rig.root);
    pedestrians.push({ rig, dir, z, x, speed });
  };
  for (let i = 0; i < 6; i++) addPed(PED_SPECS[i % PED_SPECS.length] ?? PED_SPECS[0]!, 15 + i * 38 + rnd() * 10, i % 2 === 0 ? -10 : 10, i % 2 === 0 ? 1 : -1, 1.1 + rnd() * 0.6);
  for (let i = 0; i < 2; i++) addPed(PED_SPECS[(i + 1) % PED_SPECS.length] ?? PED_SPECS[0]!, 130 + i * 1.2, -10.0, 1, 0); // waiting at the bus stop

  // ---------- GT office campus ----------
  const campus = new THREE.Group();
  root.add(campus);
  box(campus, 190, 246, -0.02, 0.02, -75, -12, mat(0xcfe0b8, 1), false, true); // lawns
  box(campus, 203, 223, 0, 0.05, -34, -8, mat(0xe9dccd, 0.9), false, true); // forecourt paving
  box(campus, 190, 206, 0.3, 1.4, -12.4, -12.0, mat(0xf6e6d4)); // boundary wall
  box(campus, 220, 246, 0.3, 1.4, -12.4, -12.0, mat(0xf6e6d4));
  for (const gx of [206, 220]) {
    box(campus, gx - 0.7, gx + 0.7, 0, 3.6, -12.8, -11.6, mat(0xf2c4a2));
    ball(campus, 0.25, gx, 3.8, -12.2, glow(0xffe4a8, 1.6));
  }
  box(campus, 205.5, 220.5, 3.5, 4.8, -12.7, -11.7, mat(0x6a3f55));
  sign(campus, 'GT', 3.6, 1.1, 213, 4.15, -11.6, 0, null, '#ffe9b8', true, '800 80px "Baloo 2", system-ui, sans-serif');
  box(campus, 222, 226, 0, 2.6, -17, -13.5, mat(0xfff6ea)); // guard booth
  box(campus, 222.1, 225.9, 1.2, 2.2, -13.55, -13.45, new THREE.MeshStandardMaterial({ color: 0x9fd0ee, emissive: 0xffd49a, emissiveIntensity: 0.3 }), false, false);
  box(campus, 222, 226, 2.6, 2.9, -17.3, -13.2, mat(0xd9708f));
  const building = new THREE.Group();
  campus.add(building);
  box(building, 196, 236, 0, 16, -72, -32, mat(0xe6edf5, 0.6)); // office block
  const glassFront = new THREE.MeshStandardMaterial({ color: 0x8fb8d8, roughness: 0.12, emissive: 0x2a4a6a, emissiveIntensity: 0.25 });
  disposables.push(glassFront);
  box(building, 197, 235, 1.2, 15.2, -32.1, -31.9, glassFront, false, false);
  for (let r = 0; r < 4; r++) box(building, 196.2, 235.8, 3.6 + r * 3.4, 3.75 + r * 3.4, -32.3, -31.7, mat(0xf6f9fc), false, false);
  for (let c = 0; c < 8; c++) box(building, 197 + c * 5, 197.15 + c * 5, 1.2, 15.2, -32.3, -31.7, mat(0xf6f9fc), false, false);
  box(building, 205, 221, 0, 0.08, -34, -31.8, mat(0xc8d6e0, 0.7), false, true);
  box(building, 206, 220, 4.4, 4.7, -37, -31.5, mat(0x6a3f55)); // entrance canopy
  for (const px of [206.5, 219.5]) box(building, px - 0.15, px + 0.15, 0, 4.4, -36.8, -36.5, mat(0xf6f9fc));
  sign(building, 'GT', 8, 2.4, 213, 17.4, -31.8, 0, '#6a3f55', '#ffe9b8', true, '800 120px "Baloo 2", system-ui, sans-serif');
  // glass sliding doors + dark lobby behind them
  const doors: THREE.Mesh[] = [];
  const doorMat = new THREE.MeshStandardMaterial({ color: 0xbfe3f2, transparent: true, opacity: 0.45, roughness: 0.1 });
  disposables.push(doorMat);
  for (const s of [-1, 1]) {
    const d = box(building, -1.1, 1.1, 0, 3.2, -0.04, 0.04, doorMat, false, false);
    d.position.set(212 + s * 1.1, 1.6, -31.7);
    doors.push(d);
  }
  box(building, 208.5, 215.5, 0, 3.4, -36, -33, mat(0x2a2430, 1), false, false); // lobby interior
  box(building, 209, 215, 0.9, 1.0, -34.6, -33.6, mat(0xb98b5e)); // reception desk
  box(building, 209, 215, 0, 0.9, -34.6, -34.4, mat(0xf6e6d4));
  ball(building, 0.3, 212, 3.2, -33.5, glow(0xffe0a8, 2));
  // trees, flowerbeds, flags
  for (const [tx, tz] of [[199, -20], [200, -44], [233, -20], [233, -44], [205, -26], [221, -26]] as Array<[number, number]>) {
    const g = new THREE.Group();
    g.position.set(tx, 0, tz);
    cyl(g, 0.2, 1.8, 0, 0, 0, mat(0x7b533a));
    ball(g, 1.5, 0, 3.0, 0, mat(0x74c06a, 0.9));
    ball(g, 1.1, 0.9, 2.6, 0.4, mat(0x8bd07b, 0.9));
    campus.add(g);
  }
  for (let i = 0; i < 7; i++) ball(campus, 0.22, 207 + i * 1.7, 0.25, -27.5, mat([0xff8fb1, 0xffd36b, 0xffffff][i % 3] ?? 0xff8fb1));
  for (const fx of [203.5, 222.5]) {
    cyl(campus, 0.05, 6, fx, 0, -26, mat(0xcfd6de));
    box(campus, fx, fx + 1.5, 4.8, 5.8, -26.02, -25.98, mat([0xd9708f, 0x6fb3d9][fx > 210 ? 1 : 0] ?? 0xd9708f), false, false);
  }
  const doorOpen = { v: 0, target: 0 };

  // ---------- Dudu's route ----------
  const pts = [
    [4, -2.5],
    [40, -2.5],
    [84, -2.5],
    [130, -2.5],
    [166, -2.5],
    [196, -2.5],
    [204, -2.9],
    [209, -5.6],
    [212, -10.0],
    [213, -14.0],
    [213, -20.0],
  ].map(([x, z]) => new THREE.Vector3(x, 0, (z ?? 0) + CITY_Z));
  const route = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const routeLength = route.getLength();
  const sOfX = (x: number): number => {
    let lo = 0;
    let hi = routeLength;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (route.getPointAt(mid / routeLength).x < x) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  const stopLineS = INTERSECTIONS.map((ix) => sOfX(ix - 8.5) - 1.2);
  const parkS = routeLength - 0.05;

  const update = (dt: number, t: number): void => {
    clock += dt;
    for (const v of vehicles) stepVehicle(v, dt);
    for (const p of pedestrians) {
      if (p.speed > 0) {
        p.x += p.dir * p.speed * dt;
        if (p.dir === 1 && p.x > AVENUE_END) p.x = -15;
        if (p.dir === -1 && p.x < -15) p.x = AVENUE_END;
      }
      p.rig.root.position.set(p.x, 0.16, p.z);
      p.rig.speed = p.speed;
      p.rig.update(dt);
    }
    for (const h of heads) {
      const st = stateFor(h.ix, h.axis);
      const on = st === 'red' ? 0 : st === 'yellow' ? 1 : 2;
      h.lights.forEach((m, k) => (m.emissiveIntensity = k === on ? 2.6 : 0.08));
    }
    doorOpen.v += (doorOpen.target - doorOpen.v) * Math.min(1, dt * 3);
    doors.forEach((d, i) => (d.position.x = 212 + (i === 0 ? -1 : 1) * (1.1 + doorOpen.v * 1.0)));
    void t;
  };

  return {
    group: root,
    route,
    routeLength,
    stopLineS,
    parkS,
    signal: (i) => cycleState(i),
    holdRed: (i, on) => {
      if (on) overrides.set(i, true);
      else overrides.delete(i);
    },
    campus: {
      door: new THREE.Vector3(212, 0, -31.0 + CITY_Z),
      park: route.getPointAt(1),
      setDoorsOpen: (on) => {
        doorOpen.target = on ? 1 : 0;
      },
      doorsOpen: () => doorOpen.v,
    },
    vehicles,
    pedestrians,
    update,
    removeVehicles(pred) {
      for (let i = vehicles.length - 1; i >= 0; i--) {
        const v = vehicles[i];
        if (!v || v.external || !pred(v, i)) continue;
        v.group.removeFromParent();
        v.bike?.dispose();
        vehicles.splice(i, 1);
      }
    },
    dispose() {
      for (const p of pedestrians) {
        p.rig.root.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          const ms = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
          ms.forEach((x) => x.dispose());
        });
      }
      for (const v of vehicles) v.bike?.dispose();
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry && !disposables.includes(m.geometry)) m.geometry.dispose();
      });
      for (const d of disposables) d.dispose();
      for (const t of facadeTextures) t.dispose();
      scene.remove(root);
    },
  };
}

/** Small deterministic random generator so the city looks the same every time. */
function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
