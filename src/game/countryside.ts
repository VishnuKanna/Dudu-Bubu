import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Beacon, createBeacon } from './beacon';
import { CAR } from './car';
import { Vehicle } from './city';
import { Nav } from './nav';
import { box, haloTexture, sign } from './world';

/** The road to the hometown lives far away from every other scene; local coordinates, world z = local z + COUNTRY_Z. */
export const COUNTRY_Z = 2400;

/** Left-hand traffic. Heading +x the kerb side is -z: our lanes are at z<0, the oncoming lanes at z>0. */
export const LANES_OUT = [-2.6, -6.1, -9.6];
export const LANES_BACK = [2.6, 6.1, 9.6];
const EDGE = 11.4;
const MEDIAN = 0.9;
/** The highway ends here; the village road takes over. */
export const HIGHWAY_END = 2070;
export const STOP_A_X = 1000;
export const STOP_B_X = 1650;
export const TOLL_X = 640;

export interface Stop {
  name: string;
  x: number;
  /** Where the car parks (local), and the zone the player must stop in. */
  spot: { x: number; z: number };
  zone: { x0: number; x1: number; z0: number; z1: number };
  /** Walking area, world coordinates. */
  area: { x0: number; x1: number; z0: number; z1: number };
  /** Local spots used by the photographs. */
  view: { x: number; z: number };
  marker: Beacon;
}

export interface Countryside {
  group: THREE.Group;
  vehicles: Vehicle[];
  stops: { a: Stop; b: Stop };
  /** The ground the player's car may use (local coordinates). */
  road(x: number, z: number): boolean;
  /** Keeps traffic flowing around the player (local x of the player's car). */
  update(dt: number, t: number, playerX: number): void;
  /** How many vehicles of each kind are on the road (tests / reporting). */
  census(): Record<string, number>;
  /** Slow zone at the toll plaza (true while a car is inside it). */
  inTollZone(x: number): boolean;
  dispose(): void;
}

// ---------------------------------------------------------------------------------------------
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function colorize<T extends THREE.BufferGeometry>(g: T, hex: number): T {
  const c = new THREE.Color(hex);
  const n = g.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

export interface Item {
  x: number;
  y?: number;
  z: number;
  ry?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  color?: number;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

export function instanced(geo: THREE.BufferGeometry, material: THREE.Material, items: Item[], cast = false): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, items.length));
  mesh.count = items.length;
  items.forEach((it, i) => {
    _e.set(0, it.ry ?? 0, 0);
    _q.setFromEuler(_e);
    _p.set(it.x, it.y ?? 0, it.z);
    _s.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
    _m.compose(_p, _q, _s);
    mesh.setMatrixAt(i, _m);
    if (it.color !== undefined) mesh.setColorAt(i, _c.setHex(it.color));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = cast;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  return mesh;
}

/** A coconut palm: a slightly tapered trunk and eight drooping fronds, with vertex colours. */
export function palmGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.15, 0.27, 7, 6, 2);
  trunk.translate(0, 3.5, 0);
  parts.push(colorize(trunk, 0x7d5c3b));
  for (let i = 0; i < 9; i++) {
    const f = new THREE.BoxGeometry(3.4, 0.05, 0.62, 4, 1, 1);
    const pos = f.getAttribute('position');
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k) + 1.7;
      pos.setX(k, x);
      pos.setY(k, pos.getY(k) - x * x * 0.11);
    }
    f.computeVertexNormals();
    f.rotateZ(0.32);
    f.rotateY((i / 9) * Math.PI * 2 + (i % 2) * 0.2);
    f.translate(0, 6.95, 0);
    parts.push(colorize(f, i % 2 ? 0x2e8b3a : 0x3a9a44));
  }
  const nuts = new THREE.SphereGeometry(0.22, 6, 5);
  nuts.translate(0, 6.75, 0);
  parts.push(colorize(nuts, 0x6b8f2a));
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('palm geometry');
  return merged;
}

export function houseGeometry(): THREE.BufferGeometry {
  const wall = colorize(new THREE.BoxGeometry(4.6, 2.6, 3.8), 0xf2ebdd);
  wall.translate(0, 1.3, 0);
  const roof = new THREE.ConeGeometry(3.7, 1.5, 4);
  roof.rotateY(Math.PI / 4);
  roof.scale(1.1, 1, 0.92);
  roof.translate(0, 3.35, 0);
  colorize(roof, 0xb5482f);
  const door = colorize(new THREE.BoxGeometry(0.9, 1.7, 0.1), 0x6a4a34);
  door.translate(0, 0.85, 1.93);
  const win = colorize(new THREE.BoxGeometry(0.8, 0.7, 0.08), 0x3b6f8f);
  win.translate(1.5, 1.5, 1.93);
  const merged = mergeGeometries([wall, roof, door, win], false);
  for (const g of [wall, roof, door, win]) g.dispose();
  if (!merged) throw new Error('house geometry');
  return merged;
}

// ---------------------------------------------------------------------------------------------
/** Zone colours of the ground along the road: city edge, farmland, rolling hills, lush green, the hometown. */
const GROUND_STOPS: Array<[number, number]> = [
  [0, 0x8a9078],
  [350, 0x84a35b],
  [800, 0x68a548],
  [1300, 0x4a9a3a],
  [1800, 0x2f8c34],
  [2400, 0x2a8a30],
];
function groundColor(x: number, out: THREE.Color): THREE.Color {
  for (let i = 0; i < GROUND_STOPS.length - 1; i++) {
    const a = GROUND_STOPS[i];
    const b = GROUND_STOPS[i + 1];
    if (!a || !b) continue;
    if (x <= b[0] || i === GROUND_STOPS.length - 2) {
      const u = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
      return out.setHex(a[1]).lerp(new THREE.Color(b[1]), u);
    }
  }
  return out.setHex(0x2a8a30);
}

/** How green / lush the land is at x (0 = city edge, 1 = hometown). */
export const lushness = (x: number): number => Math.min(1, Math.max(0, x / 1900));

// ---------------------------------------------------------------------------------------------
type VKind = 'car' | 'bus' | 'bike';
type Look = 'hatch' | 'sedan' | 'suv' | 'bus' | 'truck' | 'bike';
interface VisualSpec {
  look: Look;
  color: number;
}

export function createCountryside(parent: THREE.Object3D, nav: Nav): Countryside {
  const root = new THREE.Group();
  root.name = 'countryside';
  root.position.z = COUNTRY_Z;
  parent.add(root);
  const R = rng(20261225);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const G = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const M = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const wallW = (x0: number, x1: number, z0: number, z1: number, h: number, kind: 'solid' | 'rail' | 'invisible' = 'invisible'): void => {
    nav.addWall({ x0, x1, z0: z0 + COUNTRY_Z, z1: z1 + COUNTRY_Z, y0: 0, y1: h }, kind, 0x888888, 'cs');
  };
  const lights: THREE.PointLight[] = [];
  void lights;

  // ---------- ground (vertex-coloured along x) ----------
  {
    const gx0 = -200;
    const gx1 = 2700;
    const g = G(new THREE.PlaneGeometry(gx1 - gx0, 700, 116, 8));
    g.rotateX(-Math.PI / 2);
    g.translate((gx0 + gx1) / 2, -0.04, 0);
    const pos = g.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      groundColor(pos.getX(i), c);
      const n = 0.92 + R() * 0.16;
      col[i * 3] = c.r * n;
      col[i * 3 + 1] = c.g * n;
      col[i * 3 + 2] = c.b * n;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const ground = new THREE.Mesh(g, M(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
    ground.receiveShadow = true;
    root.add(ground);
  }

  // ---------- the highway ----------
  const asphalt = M(new THREE.MeshStandardMaterial({ color: 0x35373c, roughness: 0.92 }));
  const lineMat = M(new THREE.MeshBasicMaterial({ color: 0xf4f1e6 }));
  const yellowMat = M(new THREE.MeshBasicMaterial({ color: 0xf2c230 }));
  {
    const len = HIGHWAY_END + 260;
    const mid = (HIGHWAY_END - 260) / 2;
    const road = new THREE.Mesh(G(new THREE.PlaneGeometry(len, EDGE * 2 + 0.4)), asphalt);
    road.rotation.x = -Math.PI / 2;
    road.position.set(mid, 0.0, 0);
    road.receiveShadow = true;
    root.add(road);
    // median: kerb, grass and shrubs
    const kerb = new THREE.Mesh(G(new THREE.BoxGeometry(len, 0.2, MEDIAN * 2)), M(new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.9 })));
    kerb.position.set(mid, 0.1, 0);
    kerb.receiveShadow = true;
    root.add(kerb);
    const turf = new THREE.Mesh(G(new THREE.BoxGeometry(len, 0.04, MEDIAN * 2 - 0.3)), M(new THREE.MeshStandardMaterial({ color: 0x4e9a3e, roughness: 1 })));
    turf.position.set(mid, 0.21, 0);
    root.add(turf);
    // lane dashes and edge lines
    const dashGeo = G(new THREE.BoxGeometry(3.2, 0.02, 0.14));
    const dashes: Item[] = [];
    for (let x = -240; x < HIGHWAY_END; x += 9) {
      for (const z of [-4.35, -7.85, 4.35, 7.85]) dashes.push({ x, y: 0.015, z });
    }
    root.add(instanced(dashGeo, lineMat, dashes));
    for (const side of [-1, 1]) {
      const edge = new THREE.Mesh(G(new THREE.BoxGeometry(len, 0.02, 0.18)), lineMat);
      edge.position.set(mid, 0.016, side * (EDGE - 0.3));
      root.add(edge);
      const med = new THREE.Mesh(G(new THREE.BoxGeometry(len, 0.02, 0.1)), yellowMat);
      med.position.set(mid, 0.016, side * (MEDIAN + 0.2));
      root.add(med);
    }
    // soft shoulders
    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(G(new THREE.BoxGeometry(len, 0.03, 1.6)), M(new THREE.MeshStandardMaterial({ color: 0x8a7a62, roughness: 1 })));
      sh.position.set(mid, 0.0, side * (EDGE + 1.0));
      root.add(sh);
    }
    // km stones and reflectors
    const stoneGeo = G(new THREE.BoxGeometry(0.3, 0.7, 0.2));
    const stones: Item[] = [];
    for (let x = 100; x < HIGHWAY_END; x += 200) stones.push({ x, y: 0.35, z: -EDGE - 2.4, color: 0xf2e9b8 });
    root.add(instanced(stoneGeo, M(new THREE.MeshStandardMaterial({ roughness: 0.8 })), stones));
    // median shrubs (flowering)
    const shrubGeo = G(new THREE.IcosahedronGeometry(0.55, 0));
    const shrubs: Item[] = [];
    for (let x = -200; x < HIGHWAY_END; x += 5.5) {
      const bloom = R() < 0.5 ? [0xe8478a, 0xf5a0c0, 0xffffff, 0xf08a3c][Math.floor(R() * 4)] : 0x3f9a3a;
      shrubs.push({ x: x + R() * 2, y: 0.55, z: (R() - 0.5) * 0.4, sx: 0.9 + R() * 0.5, sy: 0.9 + R() * 0.5, sz: 0.8, color: bloom });
    }
    root.add(instanced(shrubGeo, M(new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true })), shrubs));
  }

  // ---------- scenery: palms, hills, mountains, fields, houses, city blocks ----------
  {
    const palmMat = M(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
    const palms: Item[] = [];
    for (let x = -150; x < 2700; x += 6) {
      const lush = lushness(x);
      const p = 0.03 + lush * 0.9;
      for (const side of [-1, 1]) {
        if (R() > p) continue;
        const near = R() < 0.5;
        const z = side * (near ? 14 + R() * 12 : 28 + R() * 55);
        // keep the viewpoints clear
        if (Math.abs(x - STOP_A_X) < 30 && z < 0 && z > -45) continue;
        if (Math.abs(x - STOP_B_X) < 30 && z < 0 && z > -45) continue;
        palms.push({ x: x + R() * 6, z, ry: R() * 6.28, sx: 0.9 + R() * 0.5, sy: 0.8 + R() * 0.7, sz: 0.9 + R() * 0.5, color: [0xffffff, 0xe9f5df, 0xd8efc4][Math.floor(R() * 3)] });
      }
    }
    root.add(instanced(palmGeometry(), palmMat, palms, false));

    // houses scattered in villages
    const houseMat = M(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
    const houses: Item[] = [];
    for (const cx of [260, 520, 880, 1180, 1480, 1790, 1960]) {
      const n = 5 + Math.floor(R() * 5);
      for (let i = 0; i < n; i++) {
        const side = R() < 0.5 ? -1 : 1;
        houses.push({ x: cx + (R() - 0.5) * 80, z: side * (17 + R() * 22), ry: side > 0 ? Math.PI : 0, sx: 0.9 + R() * 0.4, sy: 0.9 + R() * 0.3, sz: 0.9 + R() * 0.3, color: [0xffffff, 0xffe9d0, 0xe4f1ff, 0xf3d9e4, 0xe3f5df][Math.floor(R() * 5)] });
      }
    }
    for (const h of houses) if ((Math.abs(h.x - STOP_A_X) < 40 || Math.abs(h.x - STOP_B_X) < 40) && h.z < 0) h.z = -h.z;
    root.add(instanced(houseGeometry(), houseMat, houses, false));

    // city blocks near the start
    const blocks: Item[] = [];
    for (let x = -120; x < 330; x += 26) {
      for (const side of [-1, 1]) {
        const h = 6 + R() * 16;
        blocks.push({ x: x + R() * 8, y: h / 2, z: side * (22 + R() * 28), sx: 12 + R() * 8, sy: h, sz: 10 + R() * 8, color: [0xcfd2d8, 0xe6d9c8, 0xb9c4d0, 0xd8c4b9][Math.floor(R() * 4)] });
      }
    }
    root.add(instanced(G(new THREE.BoxGeometry(1, 1, 1)), M(new THREE.MeshStandardMaterial({ roughness: 0.85 })), blocks, false));

    // hills near the road and misty mountains further away
    const hillGeo = G(new THREE.SphereGeometry(1, 14, 9, 0, Math.PI * 2, 0, Math.PI / 2));
    const hills: Item[] = [];
    for (let x = -100; x < 2700; x += 70) {
      for (const side of [-1, 1]) {
        const h = 14 + R() * 38 * (0.5 + lushness(x));
        hills.push({ x: x + R() * 50, z: side * (95 + R() * 90), sx: 60 + R() * 70, sy: h, sz: 45 + R() * 40, color: lushness(x) > 0.5 ? 0x3d8a3a : 0x6f9a52 });
      }
    }
    root.add(instanced(hillGeo, M(new THREE.MeshStandardMaterial({ roughness: 1 })), hills, false));
    const mountains: Item[] = [];
    for (let x = -100; x < 2800; x += 210) {
      for (const side of [-1, 1]) {
        mountains.push({ x: x + R() * 80, z: side * (330 + R() * 200), sx: 160 + R() * 120, sy: 90 + R() * 110, sz: 120 + R() * 80, color: 0x5d8a7a });
      }
    }
    root.add(instanced(hillGeo, M(new THREE.MeshStandardMaterial({ roughness: 1 })), mountains, false));

    // fields: paddy strips in greens and gold
    const fieldGeo = G(new THREE.PlaneGeometry(1, 1));
    fieldGeo.rotateX(-Math.PI / 2);
    const fields: Item[] = [];
    for (let x = 330; x < 2000; x += 14) {
      for (const side of [-1, 1]) {
        if (R() < 0.35) continue;
        const lush = lushness(x);
        const pal = lush > 0.55 ? [0x7fd05a, 0x9ad65f, 0x66c14a, 0xb7d96a] : [0xc8c25a, 0xaec65a, 0x9bc45a, 0xd6b85a];
        const stopNear = Math.abs(x - STOP_A_X) < 40 || Math.abs(x - STOP_B_X) < 40;
        const z = side * (16 + R() * 18);
        if (stopNear && side < 0) continue;
        fields.push({ x, y: 0.01, z, sx: 10 + R() * 8, sz: 8 + R() * 10, color: pal[Math.floor(R() * pal.length)] });
      }
    }
    root.add(instanced(fieldGeo, M(new THREE.MeshStandardMaterial({ roughness: 1 })), fields, false));

    // roadside shops in the villages
    const shopGeo = G(new THREE.BoxGeometry(3.4, 2.4, 3));
    const awnGeo = G(new THREE.BoxGeometry(3.6, 0.12, 1.4));
    const shops: Item[] = [];
    const awns: Item[] = [];
    for (const cx of [300, 540, 1190, 1500, 1880]) {
      for (let i = 0; i < 6; i++) {
        const x = cx + i * 4.6 - 12;
        shops.push({ x, y: 1.2, z: EDGE + 6.5, color: [0xf5e1c0, 0xcfe3f2, 0xf2d0d8, 0xdbeed0][i % 4] });
        awns.push({ x, y: 2.5, z: EDGE + 4.6, color: [0xd9483b, 0x2f7fb8, 0xe0a22b, 0x3a9a5a][(i + 1) % 4] });
      }
    }
    root.add(instanced(shopGeo, M(new THREE.MeshStandardMaterial({ roughness: 0.9 })), shops, false));
    root.add(instanced(awnGeo, M(new THREE.MeshStandardMaterial({ roughness: 0.8 })), awns, false));
  }

  // ---------- highway signs and the toll plaza ----------
  const metal = M(new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.5, metalness: 0.6 }));
  const gantry = (x: number, l1: string, l2: string): void => {
    const g = new THREE.Group();
    g.position.x = x;
    root.add(g);
    for (const z of [-EDGE - 1.6, EDGE + 1.6]) box(g, -0.25, 0.25, 0, 6.6, z - 0.25, z + 0.25, metal, true, false);
    box(g, -0.2, 0.2, 6.2, 6.6, -EDGE - 1.6, EDGE + 1.6, metal, true, false);
    for (const z of [-5.2, 5.2]) {
      sign(g, l1, 9, 1.5, -0.3, 5.3, z, -Math.PI / 2, '#0f6b3a', '#ffffff', false, '800 56px system-ui, sans-serif');
      sign(g, l2, 9, 1.5, -0.3, 3.8, z, -Math.PI / 2, '#0f6b3a', '#ffffff', false, '800 56px system-ui, sans-serif');
    }
  };
  gantry(60, 'TOLL PLAZA  ▸  4 km', 'HOMETOWN  ▸  38 km');
  gantry(520, 'TOLL PLAZA  ▸  500 m', 'Keep left · slow down');
  gantry(1180, 'HOMETOWN  ▸  18 km', 'Scenic view point  ▸  A');
  gantry(1820, 'HOMETOWN  ▸  4 km', 'Welcome to green country');
  // toll plaza canopy, booths, barrier arms
  const arms: Array<{ pivot: THREE.Group; z: number }> = [];
  {
    const T = new THREE.Group();
    T.position.x = TOLL_X;
    root.add(T);
    box(T, -9, 9, 5.6, 6.1, -EDGE - 1, EDGE + 1, M(new THREE.MeshStandardMaterial({ color: 0xe6e2d6, roughness: 0.7 })), true, false);
    box(T, -9, 9, 5.2, 5.6, -EDGE - 1, EDGE + 1, M(new THREE.MeshStandardMaterial({ color: 0xd6513a, roughness: 0.6 })), false, false);
    const sg = sign(T, 'TOLL', 5, 1.4, -9.05, 4.4, 0, -Math.PI / 2, '#d6513a', '#ffffff', true, '800 70px system-ui, sans-serif');
    void sg;
    const islandZ = [-EDGE + 0.4, -7.85, -4.35, 0, 4.35, 7.85, EDGE - 0.4];
    const boothM = M(new THREE.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.6 }));
    const glassM = M(new THREE.MeshStandardMaterial({ color: 0x4d7d96, roughness: 0.2, metalness: 0.2 }));
    for (const z of islandZ) {
      box(T, -8, 8, 0, 0.22, z - 0.5, z + 0.5, M(new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.9 })), true, true);
      box(T, -1.2, 1.2, 0.22, 2.5, z - 0.4, z + 0.4, boothM, true, false);
      box(T, -1.0, 1.0, 1.2, 2.1, z - 0.42, z + 0.42, glassM, false, false);
      box(T, -0.15, 0.15, 2.5, 5.6, z - 0.15, z + 0.15, metal, true, false);
    }
    // striped boom arms on our three lanes
    const stripe = M(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }));
    const red = M(new THREE.MeshStandardMaterial({ color: 0xd6302a, roughness: 0.6 }));
    for (const lz of LANES_OUT) {
      const pivot = new THREE.Group();
      pivot.position.set(-2.2, 1.1, lz - 1.55);
      for (let i = 0; i < 6; i++) {
        const seg = new THREE.Mesh(G(new THREE.BoxGeometry(0.1, 0.1, 0.58)), i % 2 ? red : stripe);
        seg.position.set(0, 0, 0.3 + i * 0.58);
        pivot.add(seg);
      }
      T.add(pivot);
      arms.push({ pivot, z: lz });
    }
  }
  // island collision zones for the player's car (also used by `road`)
  const tollIslands: Array<[number, number, number, number]> = [];
  for (const z of [-EDGE + 0.4, -7.85, -4.35]) tollIslands.push([TOLL_X - 8, TOLL_X + 8, z - 0.55, z + 0.55]);

  // ---------- scenic stops ----------
  const makeStop = (x: number, name: string, variant: 'valley' | 'hills'): Stop => {
    const g = new THREE.Group();
    g.position.x = x;
    root.add(g);
    // paved bay, joined to the road by a taper
    const pave = M(new THREE.MeshStandardMaterial({ color: 0x8c8f93, roughness: 0.95 }));
    box(g, -34, 34, 0, 0.03, -EDGE - 9.4, -EDGE + 0.4, pave, false, true);
    const taperL = new THREE.Mesh(G(new THREE.PlaneGeometry(14, 9.8)), pave);
    void taperL;
    // parking bays painted on the bay
    for (let i = -2; i <= 2; i++) box(g, i * 6.2 - 0.05, i * 6.2 + 0.05, 0.035, 0.05, -EDGE - 7.8, -EDGE - 2.2, lineMat, false, false);
    // guard rail between the bay and the live lanes (visual); the real block is the nav wall below
    box(g, -34, 34, 0.45, 0.75, -EDGE - 0.15, -EDGE + 0.1, M(new THREE.MeshStandardMaterial({ color: 0xb4b9c0, metalness: 0.6, roughness: 0.4 })), true, false);
    // the viewpoint: a lawn with stone railing, benches and flowers
    const lawn = M(new THREE.MeshStandardMaterial({ color: variant === 'valley' ? 0x5fae45 : 0x4f9f3f, roughness: 1 }));
    box(g, -24, 24, 0.01, 0.1, -EDGE - 33, -EDGE - 9.5, lawn, false, true);
    box(g, -22, 22, 0.1, 1.0, -EDGE - 33.4, -EDGE - 33, M(new THREE.MeshStandardMaterial({ color: 0xc9bda6, roughness: 0.9 })), true, false);
    for (let i = -4; i <= 4; i += 2) {
      const bench = new THREE.Group();
      bench.position.set(i * 4.2, 0, -EDGE - 30);
      box(bench, -1, 1, 0.4, 0.5, -0.3, 0.3, M(new THREE.MeshStandardMaterial({ color: 0x8a5d34, roughness: 0.8 })), true, false);
      box(bench, -1, 1, 0.5, 1.0, 0.25, 0.32, M(new THREE.MeshStandardMaterial({ color: 0x8a5d34, roughness: 0.8 })), true, false);
      box(bench, -0.9, -0.8, 0, 0.4, -0.25, 0.25, metal, false, false);
      box(bench, 0.8, 0.9, 0, 0.4, -0.25, 0.25, metal, false, false);
      g.add(bench);
    }
    const flowers: Item[] = [];
    for (let i = 0; i < 40; i++) flowers.push({ x: -20 + R() * 40, y: 0.3, z: -EDGE - 14 - R() * 16, sx: 0.5 + R() * 0.5, sy: 0.5 + R() * 0.4, sz: 0.5 + R() * 0.5, color: [0xf56b9a, 0xffd24a, 0xffffff, 0xff8a3c, 0xb084f5][Math.floor(R() * 5)] });
    g.add(instanced(G(new THREE.IcosahedronGeometry(0.5, 0)), M(new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true })), flowers));
    // a few palms framing the view
    const palmMat = M(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
    const frame: Item[] = [];
    for (let i = 0; i < 7; i++) frame.push({ x: -20 + i * 6.5 + R() * 2, z: -EDGE - 18 - R() * 12 - (i % 2) * 5, ry: R() * 6, sy: 0.9 + R() * 0.5 });
    g.add(instanced(palmGeometry(), palmMat, frame, false));
    // sign board
    sign(g, name, 5.6, 1.5, -26, 1.9, -EDGE - 4, Math.PI, '#5b3b1a', '#ffe9b0', false, '800 56px system-ui, sans-serif');
    if (variant === 'hills') {
      // a little tea stall with an awning
      const stall = new THREE.Group();
      stall.position.set(14, 0, -EDGE - 17);
      box(stall, -1.8, 1.8, 0, 2.2, -1.4, 1.4, M(new THREE.MeshStandardMaterial({ color: 0xf1dfba, roughness: 0.9 })), true, true);
      box(stall, -2.1, 2.1, 2.2, 2.4, -2.2, 1.6, M(new THREE.MeshStandardMaterial({ color: 0xd6513a, roughness: 0.8 })), true, false);
      box(stall, -1.2, 1.2, 0.9, 1.0, 1.4, 2.0, M(new THREE.MeshStandardMaterial({ color: 0x8a5d34, roughness: 0.8 })), true, false);
      g.add(stall);
      // a big green hill right behind the viewpoint
      const hill = new THREE.Mesh(G(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2)), M(new THREE.MeshStandardMaterial({ color: 0x3f8f3a, roughness: 1 })));
      hill.scale.set(70, 38, 40);
      hill.position.set(-8, 0, -EDGE - 80);
      g.add(hill);
    }
    const marker = createBeacon(haloTexture(), { arrowY: 3.2, beamH: 5, scale: 1.2 });
    marker.group.position.set(x, 0, -EDGE - 5);
    marker.group.visible = false;
    root.add(marker.group);
    textures.push();
    // collision: the road edge keeps people off the live lanes, and the area is fenced on all other sides
    wallW(x - 36, x + 36, -EDGE - 0.4, -EDGE + 0.1, 1.2, 'rail');
    wallW(x - 36, x - 35.5, -EDGE - 36, -EDGE, 2);
    wallW(x + 35.5, x + 36, -EDGE - 36, -EDGE, 2);
    wallW(x - 36, x + 36, -EDGE - 36, -EDGE - 35.5, 2);
    wallW(x - 22, x + 22, -EDGE - 34.2, -EDGE - 33.2, 1.0, 'solid');
    return {
      name,
      x,
      spot: { x, z: -EDGE - 4.8 },
      zone: { x0: x - 6, x1: x + 6, z0: -EDGE - 7.6, z1: -EDGE - 2.2 },
      area: { x0: x - 35, x1: x + 35, z0: COUNTRY_Z - EDGE - 35.5, z1: COUNTRY_Z - EDGE - 0.4 },
      view: { x: x + 3, z: -EDGE - 24 },
      marker,
    };
  };
  const stopA = makeStop(STOP_A_X, 'COUNTRYSIDE VIEWPOINT', 'valley');
  const stopB = makeStop(STOP_B_X, 'GREEN HILLS VIEW POINT', 'hills');

  // ---------- traffic ----------
  const vmatCache = new Map<number, THREE.MeshStandardMaterial>();
  const vm = (hex: number): THREE.MeshStandardMaterial => {
    let m = vmatCache.get(hex);
    if (!m) {
      m = M(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.55, metalness: 0.3 }));
      vmatCache.set(hex, m);
    }
    return m;
  };
  const glassV = M(new THREE.MeshStandardMaterial({ color: 0x1d2a36, roughness: 0.2, metalness: 0.4 }));
  const tyreV = M(new THREE.MeshStandardMaterial({ color: 0x151518, roughness: 0.95 }));
  const geoCache = new Map<string, THREE.BufferGeometry>();
  const cg = (key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => {
    let g = geoCache.get(key);
    if (!g) {
      g = G(make());
      geoCache.set(key, g);
    }
    return g;
  };
  const wheelsOf = (grp: THREE.Group, xs: number[], w: number, r = 0.38): void => {
    const geo = cg(`wh${w}${r}`, () => {
      const c = new THREE.CylinderGeometry(r, r, w, 12);
      c.rotateX(Math.PI / 2);
      return c;
    });
    for (const x of xs) {
      const m = new THREE.Mesh(geo, tyreV);
      m.position.set(x, r, 0);
      grp.add(m);
    }
  };
  const makeVisual = (spec: VisualSpec): { group: THREE.Group; len: number; kind: VKind; halfW: number } => {
    const g = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z = 0): THREE.Mesh => {
      const me = new THREE.Mesh(geo, m);
      me.position.set(x, y, z);
      me.castShadow = false;
      g.add(me);
      return me;
    };
    switch (spec.look) {
      case 'bus': {
        add(cg('bus', () => new THREE.BoxGeometry(10.5, 2.9, 2.5)), vm(spec.color), 0, 2.0);
        add(cg('busw', () => new THREE.BoxGeometry(9.6, 0.9, 2.52)), glassV, 0, 2.5);
        wheelsOf(g, [-3.4, 3.4], 2.5, 0.5);
        return { group: g, len: 10.5, kind: 'bus', halfW: 1.25 };
      }
      case 'truck': {
        add(cg('tcab', () => new THREE.BoxGeometry(2.2, 2.4, 2.4)), vm(spec.color), 4.0, 1.6);
        add(cg('tcabw', () => new THREE.BoxGeometry(0.1, 0.9, 2.1)), glassV, 5.12, 2.0);
        add(cg('tbox', () => new THREE.BoxGeometry(7.2, 2.9, 2.5)), vm(0xe8e4da), -0.9, 2.0);
        wheelsOf(g, [-3.2, -1.7, 4.0], 2.5, 0.5);
        return { group: g, len: 9.4, kind: 'bus', halfW: 1.25 };
      }
      case 'bike': {
        add(cg('bikeb', () => new THREE.BoxGeometry(1.7, 0.45, 0.3)), vm(spec.color), 0, 0.6);
        add(cg('riderb', () => new THREE.SphereGeometry(0.28, 8, 6)), vm(0xe0a050), -0.1, 1.15);
        add(cg('riderh', () => new THREE.SphereGeometry(0.17, 8, 6)), vm(0x222222), -0.1, 1.55);
        wheelsOf(g, [-0.65, 0.65], 0.14, 0.32);
        return { group: g, len: 1.9, kind: 'bike', halfW: 0.4 };
      }
      case 'suv': {
        add(cg('suvb', () => new THREE.BoxGeometry(4.3, 0.95, 1.9)), vm(spec.color), 0, 0.85);
        add(cg('suvc', () => new THREE.BoxGeometry(2.6, 0.75, 1.75)), glassV, -0.2, 1.65);
        wheelsOf(g, [-1.4, 1.4], 1.9);
        return { group: g, len: 4.3, kind: 'car', halfW: 0.95 };
      }
      case 'sedan': {
        add(cg('sedb', () => new THREE.BoxGeometry(4.5, 0.8, 1.8)), vm(spec.color), 0, 0.7);
        add(cg('sedc', () => new THREE.BoxGeometry(2.2, 0.62, 1.6)), glassV, -0.2, 1.4);
        wheelsOf(g, [-1.45, 1.45], 1.8);
        return { group: g, len: 4.5, kind: 'car', halfW: 0.9 };
      }
      default: {
        add(cg('hatb', () => new THREE.BoxGeometry(3.7, 0.8, 1.7)), vm(spec.color), 0, 0.7);
        add(cg('hatc', () => new THREE.BoxGeometry(2.1, 0.7, 1.55)), glassV, -0.1, 1.45);
        wheelsOf(g, [-1.15, 1.15], 1.7);
        return { group: g, len: 3.7, kind: 'car', halfW: 0.85 };
      }
    }
  };
  const palette = [0xd9d9de, 0xb83a3a, 0x2e5fa8, 0xf2f2f2, 0x3a3d44, 0xe0a22b, 0x3a8f5a, 0x8a8f99, 0xc96a2b];
  const busColors = [0xd6513a, 0x2f7fb8, 0xe0a22b, 0x3a9a5a];
  const pick = <T,>(a: T[]): T => a[Math.floor(R() * a.length)] as T;
  const vehicles: Vehicle[] = [];
  const makeVehicle = (dir: 1 | -1, lane: number, pos: number): Vehicle => {
    const r = R();
    const look: Look = r < 0.12 ? 'bus' : r < 0.3 ? 'truck' : r < 0.4 ? 'bike' : r < 0.6 ? 'suv' : r < 0.8 ? 'sedan' : 'hatch';
    const vis = makeVisual({ look, color: look === 'bus' ? pick(busColors) : look === 'truck' ? pick(busColors) : pick(palette) });
    vis.group.rotation.y = dir > 0 ? 0 : Math.PI;
    root.add(vis.group);
    const slow = look === 'bus' || look === 'truck';
    const lanesIdx = dir > 0 ? LANES_OUT.indexOf(lane) : LANES_BACK.indexOf(lane);
    // the kerb-side lane is the slow one, the median-side lane the fast one
    const base = slow ? 13 : look === 'bike' ? 15 : 17;
    const vmax = base + (2 - lanesIdx) * 1.2 + R() * 3;
    const v: Vehicle = { group: vis.group, axis: 'x', dir, lane, pos, speed: vmax * 0.9, vmax, len: vis.len, kind: vis.kind, halfWidth: vis.halfW };
    vehicles.push(v);
    return v;
  };
  // initial traffic: out lanes ahead of the start, oncoming lanes along the whole first stretch
  for (const lane of LANES_OUT) for (let i = 0; i < 6; i++) makeVehicle(1, lane, 70 + i * 62 + R() * 25 + (LANES_OUT.indexOf(lane) % 2) * 20);
  for (const lane of LANES_BACK) for (let i = 0; i < 6; i++) makeVehicle(-1, lane, 40 + i * 70 + R() * 35);

  const laneOk = (v: Vehicle, pos: number): boolean => {
    for (const o of vehicles) {
      if (o === v || Math.abs(o.lane - v.lane) > 1.9) continue;
      if (Math.abs(o.pos - pos) < (o.len + v.len) / 2 + 10) return false;
    }
    return true;
  };
  const isMover = (v: Vehicle): boolean => !v.external;

  const update = (dt: number, t: number, playerX: number): void => {
    void t;
    for (const v of vehicles) {
      if (v.external) continue;
      // car-following: look for the nearest vehicle ahead in this lane
      let gap = Infinity;
      let lead: Vehicle | null = null;
      for (const o of vehicles) {
        if (o === v || o.dir !== v.dir && !o.external) continue;
        if (Math.abs(o.lane - v.lane) > 1.9) continue;
        const d = v.dir * (o.pos - v.pos) - (o.len + v.len) / 2;
        if (d > -0.5 && d < gap) {
          gap = d;
          lead = o;
        }
      }
      let target = v.vmax;
      if (lead && gap < 6 + v.speed * 1.4) target = Math.min(target, Math.max(0, lead.speed * (gap < 5 ? 0.6 : 0.95)));
      v.speed += Math.max(-9 * dt, Math.min(3 * dt, target - v.speed));
      v.pos += v.dir * v.speed * dt;
      v.group.position.set(v.pos, 0, v.lane);
      // recycle around the player so the road is always busy but never crowded
      if (v.dir > 0) {
        if (v.pos < playerX - 140) {
          const p = playerX + 280 + R() * 160;
          if (laneOk(v, p)) {
            v.pos = p;
            v.speed = v.vmax * 0.85;
          }
        } else if (v.pos > playerX + 520) {
          const p = playerX - 110 - R() * 20;
          if (laneOk(v, p)) v.pos = p;
        }
      } else if (v.pos < playerX - 180) {
        const p = playerX + 330 + R() * 220;
        if (laneOk(v, p)) v.pos = p;
      } else if (v.pos > playerX + 600) {
        v.pos = playerX + 330 + R() * 100;
      }
      if (v.pos > HIGHWAY_END - 5 && v.dir > 0) v.pos = playerX - 110 - R() * 30;
    }
    // toll arms rise for any car that approaches their lane
    for (const a of arms) {
      let up = 0;
      for (const o of vehicles) {
        if (Math.abs(o.lane - a.z) > 1.6) continue;
        const dx = TOLL_X - 2.2 - o.pos;
        if (dx > -4 && dx < 22) up = 1;
      }
      const cur = a.pivot.rotation.z;
      const want = up ? Math.PI / 2 : 0;
      a.pivot.rotation.x = Math.PI / 2;
      a.pivot.rotation.z = cur + (want - cur) * Math.min(1, dt * 6);
    }
  };
  void isMover;

  // ---------- the player's drivable ground ----------
  const road = (x: number, z: number): boolean => {
    if (x < -240 || x > HIGHWAY_END + 40) return false;
    for (const [x0, x1, z0, z1] of tollIslands) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return false;
    // our carriageway
    if (z >= -EDGE && z <= -MEDIAN - 0.3) return true;
    // the two lay-bys
    for (const s of [STOP_A_X, STOP_B_X]) {
      if (x >= s - 34 && x <= s + 34 && z >= -EDGE - 9.4 && z < -EDGE) return true;
      // a gentle taper at both ends of each lay-by (a drivable shoulder) so that merging back is forgiving
      const ex = x > s + 34 ? x - (s + 34) : x < s - 34 ? s - 34 - x : -1;
      if (ex >= 0 && ex <= 32 && z < -EDGE && z >= -EDGE - 9.4 * (1 - ex / 32)) return true;
    }
    return false;
  };

  return {
    group: root,
    vehicles,
    stops: { a: stopA, b: stopB },
    road,
    update,
    census(): Record<string, number> {
      const out: Record<string, number> = { car: 0, bus: 0, bike: 0, out: 0, back: 0 };
      for (const v of vehicles) {
        out[v.kind] = (out[v.kind] ?? 0) + 1;
        if (v.dir > 0) out.out = (out.out ?? 0) + 1;
        else out.back = (out.back ?? 0) + 1;
      }
      return out;
    },
    inTollZone: (x) => x > TOLL_X - 40 && x < TOLL_X + 30,
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const tx of textures) tx.dispose();
      stopA.marker.dispose();
      stopB.marker.dispose();
      root.removeFromParent();
    },
  };
}

export { CAR };
