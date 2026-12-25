import * as THREE from 'three';
import { BearSpec } from './characters';
import { houseGeometry, instanced, Item, palmGeometry, rng } from './countryside';
import { box, glow, mat, sign } from './world';

/** Where things are in the hometown (local coordinates of the countryside group: x along the road, z across it; the village road is at z in -3.4..3.4). */
export const HOME = {
  gateX: 2440,
  gateZ: -6.6,
  yardX: 2440,
  yardZ: -12,
  /** Front steps of the house. */
  doorX: 2440,
  doorZ: -21.2,
  veranda: { x0: 2418, x1: 2462, z0: -21.5, z1: -18.2 },
  /** Where the car pulls up at the roadside, facing +x. */
  carSpot: { x: 2437, z: -4.7, yaw: 0 },
  stage: { x: 2440, z: -15.2 },
  villageStart: 2085,
  villageEnd: 2520,
} as const;

/** Relatives and guests: distinct from Dudu, Bubu and the three family members already seen in Scene 2. */
export const RELATIVE_SPECS: BearSpec[] = [
  { fur: 0x9a6a3a, muzzle: 0xe8c9a0, inner: 0xc58a5a, nose: 0x2f1d12, hoodie: 0x4f7fb8, cuff: 0x9a6a3a, pants: 0x4a4a52, shoes: 0x5a4a3a, pack: 0x2a2a30, bow: false, scale: 0.86, extras: ['moustache'], festive: { top: 0xf1ead6, bottom: 0xfbf8f0, border: 0x2f6f4a } },
  { fur: 0xc08a58, muzzle: 0xf0d6b0, inner: 0xdba67a, nose: 0x3b2417, hoodie: 0x2f8f6a, cuff: 0xc08a58, pants: 0x5a3a4a, shoes: 0xe8b04a, pack: 0xe8b04a, bow: false, scale: 0.77, skirt: true, extras: ['bindi', 'bun'], festive: { top: 0x2f8f6a, bottom: 0xd6513a, border: 0xf2c14e } },
  { fur: 0xaa7a4a, muzzle: 0xeccfa5, inner: 0xd39a6e, nose: 0x3b2417, hoodie: 0x8a4fb8, cuff: 0xaa7a4a, pants: 0x3a3a50, shoes: 0xffffff, pack: 0x884455, bow: false, scale: 0.8, extras: ['glasses'], festive: { top: 0x8a4fb8, bottom: 0xf3ead2, border: 0xd4a017 } },
  { fur: 0xb78552, muzzle: 0xf0d3a8, inner: 0xe0a97a, nose: 0x3b2417, hoodie: 0xe8744a, cuff: 0xb78552, pants: 0x5a3a2a, shoes: 0xf06a8c, pack: 0xf06a8c, bow: false, scale: 0.72, skirt: true, extras: ['jasmine', 'bindi'], festive: { top: 0xe8744a, bottom: 0x3a7fb8, border: 0xf2e27a } },
  { fur: 0x8a5a2e, muzzle: 0xdcbf96, inner: 0xb98458, nose: 0x2a1a10, hoodie: 0x6fb08a, cuff: 0x8a5a2e, pants: 0x30343f, shoes: 0xf4f1ee, pack: 0x2a2a30, bow: false, scale: 0.8, festive: { top: 0xe8e0c4, bottom: 0xf6f2e8, border: 0xb8402a } },
  { fur: 0xcaa070, muzzle: 0xf4e0c0, inner: 0xe3b890, nose: 0x3b2417, hoodie: 0xd9708f, cuff: 0xcaa070, pants: 0x5a3a4a, shoes: 0xf06a8c, pack: 0xf6d6cf, bow: false, scale: 0.66, skirt: true, extras: ['ponytail'], festive: { top: 0xf2c14e, bottom: 0xd63a74, border: 0x2f6f4a } },
  { fur: 0x6f4a28, muzzle: 0xd5b88e, inner: 0xa87a50, nose: 0x1f130b, hoodie: 0xc9a23a, cuff: 0x6f4a28, pants: 0x3a3a44, shoes: 0x3a2a1a, pack: 0x2a2a30, bow: false, scale: 0.84, extras: ['glasses', 'moustache'], festive: { top: 0xf6efd8, bottom: 0xfbf8f0, border: 0x8e1b4a } },
  { fur: 0xb98a5a, muzzle: 0xf2d9b4, inner: 0xdea878, nose: 0x3b2417, hoodie: 0x3a9a8a, cuff: 0xb98a5a, pants: 0x4a3a5a, shoes: 0xffffff, pack: 0x3a9a8a, bow: false, scale: 0.78, skirt: true, extras: ['jasmine'], festive: { top: 0x3a9a8a, bottom: 0xe0a22b, border: 0x8e1b4a } },
];
/** The sister's partner for the ceremony (no further details are invented). */
export const GROOM_SPEC: BearSpec = { fur: 0x9a6a3a, muzzle: 0xe8c9a0, inner: 0xc58a5a, nose: 0x2f1d12, hoodie: 0x5a7fb8, cuff: 0x9a6a3a, pants: 0x3a3a44, shoes: 0xf4f1ee, pack: 0x2a2a30, bow: false, scale: 0.84, festive: { top: 0xf6efd8, bottom: 0xfbf8f0, border: 0xd4a017 } };

export interface Hometown {
  group: THREE.Group;
  lights: THREE.PointLight[];
  /** Turns the engagement decorations (garlands, stage, chairs, string lights) on / off. */
  setEngagement(on: boolean): void;
  /** Shows / hides the guest chairs (hidden for the family group photograph). */
  setChairs(on: boolean): void;
  /** Warm paper lanterns along the veranda for the evenings. */
  setLanterns(on: boolean): void;
  /** Where each guest chair is (local x, z, facing). */
  chairs: Array<{ x: number; z: number }>;
  /** Table seats on the veranda. */
  table: { x: number; z: number; seats: Array<{ x: number; z: number; heading: number }> };
  update(dt: number, t: number): void;
  dispose(): void;
}

export function createHometown(parent: THREE.Object3D): Hometown {
  const g = new THREE.Group();
  g.name = 'hometown';
  parent.add(g);
  const R = rng(777);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const M = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const G = <T extends THREE.BufferGeometry>(x: T): T => {
    geos.push(x);
    return x;
  };
  const std = (color: number, rough = 0.85): THREE.MeshStandardMaterial => M(mat(color, rough));

  // ---------- the village road, joined to the highway by a taper ----------
  {
    const asphalt = std(0x3a3c41, 0.92);
    const shape = new THREE.Shape();
    shape.moveTo(2040, -11.4);
    shape.lineTo(2110, -3.4);
    shape.lineTo(HOME.villageEnd, -3.4);
    shape.lineTo(HOME.villageEnd, 3.4);
    shape.lineTo(2110, 3.4);
    shape.lineTo(2040, 11.4);
    shape.closePath();
    const rd = new THREE.Mesh(G(new THREE.ShapeGeometry(shape)), asphalt);
    rd.rotation.x = Math.PI / 2;
    rd.position.y = 0.006;
    rd.receiveShadow = true;
    g.add(rd);
    const dash = G(new THREE.BoxGeometry(2.4, 0.02, 0.12));
    const items: Item[] = [];
    for (let x = 2110; x < HOME.villageEnd; x += 6) items.push({ x, y: 0.02, z: 0 });
    g.add(instanced(dash, M(new THREE.MeshBasicMaterial({ color: 0xf2c230 })), items));
    // earthy verge on both sides
    for (const s of [-1, 1]) box(g, 2100, HOME.villageEnd, 0, 0.02, s * 3.4, s * 6.2, std(0xb59a6c, 1), false, true);
  }
  // welcome arch over the village road
  {
    const arch = new THREE.Group();
    arch.position.x = HOME.villageStart;
    g.add(arch);
    const wood = std(0x8a5d34, 0.8);
    for (const z of [-4.6, 4.6]) box(arch, -0.25, 0.25, 0, 5.2, z - 0.25, z + 0.25, wood, true, false);
    box(arch, -0.3, 0.3, 4.6, 5.4, -4.9, 4.9, std(0xe8d9b0, 0.8), true, false);
    sign(arch, 'WELCOME TO OUR VILLAGE', 8.6, 0.8, -0.34, 5.0, 0, -Math.PI / 2, '#5b3b1a', '#ffe9b0', false, '800 56px system-ui, sans-serif');
    const flowers = M(new THREE.MeshStandardMaterial({ color: 0xf5a623, roughness: 0.8 }));
    const fl: Item[] = [];
    for (let i = 0; i < 30; i++) fl.push({ x: -0.34, y: 5.6 - Math.abs(Math.sin(i * 0.5)) * 0.1, z: -4.5 + i * 0.31, color: i % 3 ? 0xf5a623 : 0xffffff });
    arch.add(instanced(G(new THREE.SphereGeometry(0.16, 6, 5)), flowers, fl));
  }

  // ---------- village houses, palms and gardens ----------
  {
    const houseMat = M(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
    const houses: Item[] = [];
    for (let x = 2125; x < HOME.villageEnd - 10; x += 15 + R() * 5) {
      for (const s of [-1, 1]) {
        if (s < 0 && x > 2395 && x < 2485) continue; // the family compound is here
        houses.push({ x: x + R() * 3, z: s * (10 + R() * 4), ry: s > 0 ? Math.PI : 0, sx: 1 + R() * 0.2, sy: 1 + R() * 0.15, sz: 1.1, color: [0xffffff, 0xffe9d0, 0xe4f1ff, 0xf3d9e4, 0xe3f5df][Math.floor(R() * 5)] });
      }
    }
    g.add(instanced(houseGeometry(), houseMat, houses, false));
    // garden plants and low walls next to the houses
    const bushGeo = G(new THREE.IcosahedronGeometry(0.6, 0));
    const bush: Item[] = [];
    for (const h of houses) for (let k = 0; k < 3; k++) bush.push({ x: h.x - 3 + k * 1.6 + R(), y: 0.5, z: h.z + (h.z > 0 ? -2.8 : 2.8), sx: 0.8 + R() * 0.8, sy: 0.7 + R() * 0.7, sz: 0.8 + R() * 0.6, color: [0x3f9a3a, 0x2f8a32, 0xe8478a, 0xf5a0c0, 0xffd24a][Math.floor(R() * 5)] });
    g.add(instanced(bushGeo, M(new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true })), bush));
    const palmMat = M(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
    const palms: Item[] = [];
    for (let x = 2100; x < HOME.villageEnd + 40; x += 4.2) {
      for (const s of [-1, 1]) {
        if (R() < 0.35) continue;
        const z = s * (7 + R() * 28);
        if (z < 0 && x > 2400 && x < 2490 && z > -36) continue;
        palms.push({ x: x + R() * 3, z, ry: R() * 6, sx: 0.9 + R() * 0.5, sy: 0.9 + R() * 0.7, sz: 0.9 + R() * 0.5, color: [0xffffff, 0xe9f5df, 0xd8efc4][Math.floor(R() * 3)] });
      }
    }
    g.add(instanced(palmGeometry(), palmMat, palms, false));
    // a field and a pond behind the houses
    const water = new THREE.Mesh(G(new THREE.CircleGeometry(14, 24)), M(new THREE.MeshStandardMaterial({ color: 0x4fa3b8, roughness: 0.15, metalness: 0.1 })));
    water.rotation.x = -Math.PI / 2;
    water.position.set(2330, 0.02, 30);
    g.add(water);
  }

  // ---------- the family home ----------
  const lights: THREE.PointLight[] = [];
  const cream = std(0xf4ead4, 0.9);
  const trim = std(0xb5482f, 0.8);
  const woodM = std(0x7a4b2a, 0.75);
  {
    const H = new THREE.Group();
    g.add(H);
    // compound wall with a gate gap
    const wallM = std(0xe9dcc0, 0.95);
    const wall = (x0: number, x1: number, z0: number, z1: number): void => {
      box(H, x0, x1, 0, 1.4, z0, z1, wallM, true, true);
      box(H, x0 - 0.05, x1 + 0.05, 1.4, 1.52, z0 - 0.05, z1 + 0.05, trim, true, false);
    };
    wall(2405, 2432.5, HOME.gateZ - 0.15, HOME.gateZ + 0.15);
    wall(2447.5, 2475, HOME.gateZ - 0.15, HOME.gateZ + 0.15);
    wall(2405, 2405.3, -34, HOME.gateZ);
    wall(2475, 2475.3, -34, HOME.gateZ);
    wall(2405, 2475, -34.3, -34);
    for (const x of [2432.5, 2447.5]) box(H, x - 0.25, x + 0.25, 0, 2.1, HOME.gateZ - 0.25, HOME.gateZ + 0.25, wallM, true, false);
    for (const x of [2432.5, 2447.5]) {
      const lamp = new THREE.Mesh(G(new THREE.SphereGeometry(0.2, 10, 8)), M(glow(0xffd48a, 1.4)));
      lamp.position.set(x, 2.3, HOME.gateZ);
      H.add(lamp);
    }
    // the yard (packed earth with a stone path) and a rangoli
    box(H, 2405.3, 2474.7, 0, 0.03, -34, HOME.gateZ, std(0xd8c6a2, 1), false, true);
    box(H, 2438.4, 2441.6, 0.03, 0.05, -21.5, HOME.gateZ, std(0xbdb6a6, 0.95), false, true);
    {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const cx = c.getContext('2d');
      if (cx) {
        cx.clearRect(0, 0, 256, 256);
        const cols = ['#f5f2ea', '#e8478a', '#f5a623', '#3a9a5a', '#7a4fb8'];
        for (let ring = 5; ring >= 1; ring--) {
          cx.fillStyle = cols[ring - 1] ?? '#fff';
          cx.beginPath();
          for (let i = 0; i <= 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            const r = (ring * 22 + (i % 2 ? 8 : 0)) * 1.0;
            const px = 128 + Math.cos(a) * r;
            const py = 128 + Math.sin(a) * r;
            if (i === 0) cx.moveTo(px, py);
            else cx.lineTo(px, py);
          }
          cx.fill();
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const rg = new THREE.Mesh(G(new THREE.PlaneGeometry(4.4, 4.4)), M(new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 1 })));
      rg.rotation.x = -Math.PI / 2;
      rg.position.set(2440, 0.06, -9.4);
      H.add(rg);
    }
    // the house: plinth, walls, a tiled roof, veranda with pillars
    const v = HOME.veranda;
    box(H, v.x0 - 1, v.x1 + 1, 0, 0.4, -31.4, v.z1 + 0.2, std(0xc9bda6, 0.95), true, true);
    box(H, v.x0, v.x1, 0.4, 3.6, -31, -21.5, cream, true, true);
    for (const x of [2425, 2455]) {
      box(H, x - 1.2, x + 1.2, 1.2, 2.4, -21.55, -21.45, std(0x3b6f8f, 0.4), false, false);
      box(H, x - 1.3, x + 1.3, 1.1, 1.2, -21.6, -21.4, woodM, false, false);
    }
    // door and its warm opening
    box(H, 2438.7, 2441.3, 0.4, 2.7, -21.58, -21.45, M(glow(0xffcf8a, 0.9)), false, false);
    box(H, 2438.5, 2438.8, 0.4, 2.8, -21.62, -21.42, woodM, false, false);
    box(H, 2441.2, 2441.5, 0.4, 2.8, -21.62, -21.42, woodM, false, false);
    box(H, 2438.5, 2441.5, 2.7, 2.85, -21.62, -21.42, woodM, false, false);
    for (const dx of [-1, 1]) box(H, 2440 + dx * 4.5 - 0.5, 2440 + dx * 4.5 + 0.5, 0.4, 0.46, -21.2, -20.2, std(0xbdb6a6, 0.9), false, true);
    // steps
    box(H, 2437.4, 2442.6, 0, 0.2, v.z1 - 1.6, v.z1 + 0.2, std(0xbdb6a6, 0.9), true, true);
    box(H, 2437.4, 2442.6, 0.2, 0.4, v.z1 - 0.2, v.z1 + 0.2, std(0xbdb6a6, 0.9), true, true);
    // gabled tile roof over house and veranda
    const roofLen = v.x1 - v.x0 + 3;
    for (const s of [-1, 1]) {
      const slope = new THREE.Mesh(G(new THREE.BoxGeometry(roofLen, 0.2, 7.4)), M(new THREE.MeshStandardMaterial({ color: 0xb5482f, roughness: 0.85 })));
      slope.position.set(2440, 4.9, s > 0 ? -18.9 - 0.1 : -27.0);
      slope.rotation.x = s > 0 ? 0.42 : -0.42;
      slope.castShadow = true;
      H.add(slope);
    }
    box(H, v.x0 - 1.4, v.x1 + 1.4, 5.55, 5.7, -23.4, -22.9, trim, true, false);
    // gable wall
    for (const sx of [v.x0 - 0.9, v.x1 + 0.9]) box(H, sx - 0.1, sx + 0.1, 3.6, 5.6, -31, -18.6, cream, true, false);
    // pillars on the veranda
    for (let i = 0; i <= 8; i++) {
      const x = v.x0 + 1 + (i * (v.x1 - v.x0 - 2)) / 8;
      box(H, x - 0.17, x + 0.17, 0.4, 3.7, v.z1 + 0.5 - 0.17, v.z1 + 0.5 + 0.17, woodM, true, false);
    }
    box(H, v.x0, v.x1, 3.6, 3.85, v.z1 + 0.3, v.z1 + 0.7, woodM, true, false);
    // warm veranda light
    const vl = new THREE.PointLight(0xffd29a, 5, 18, 1.6);
    vl.position.set(2440, 3.2, -19.8);
    H.add(vl);
    lights.push(vl);
    // the swing (oonjal) at the east end and a plant stand
    const swing = new THREE.Group();
    swing.position.set(2458.5, 0, -19.8);
    box(swing, -1.1, 1.1, 0.7, 0.8, -0.4, 0.4, woodM, true, false);
    box(swing, -1.1, 1.1, 0.8, 1.5, 0.35, 0.45, woodM, true, false);
    for (const x of [-1, 1]) box(swing, x * 1.1 - 0.02, x * 1.1 + 0.02, 0.8, 3.6, -0.02, 0.02, std(0xc9a23a, 0.3), false, false);
    H.add(swing);
    // the breakfast table on the veranda (wooden table with stools; the veranda floor is 0.4 m up)
    box(H, 2424.4, 2429.6, 1.08, 1.16, -20.7, -19.3, woodM, true, false);
    for (const [x, z] of [[2424.7, -20.5], [2429.3, -20.5], [2424.7, -19.5], [2429.3, -19.5]] as Array<[number, number]>) box(H, x - 0.05, x + 0.05, 0.4, 1.08, z - 0.05, z + 0.05, woodM, true, false);
    for (const [x, z] of [[2425.4, -21.0], [2428.6, -21.0], [2425.4, -18.9], [2428.6, -18.9], [2430.6, -20.0]] as Array<[number, number]>) {
      box(H, x - 0.26, x + 0.26, 0.78, 0.86, z - 0.26, z + 0.26, woodM, true, false);
      for (const [dx, dz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]] as Array<[number, number]>) box(H, x + dx - 0.03, x + dx + 0.03, 0.4, 0.78, z + dz - 0.03, z + dz + 0.03, woodM, true, false);
    }
    // a bench under the mango tree
    box(H, 2413.2, 2415.8, 0.38, 0.46, -16.5, -15.5, woodM, true, false);
    box(H, 2413.2, 2415.8, 0.46, 1.0, -16.55, -16.45, woodM, true, false);
    for (const x of [2413.5, 2415.5]) box(H, x - 0.05, x + 0.05, 0, 0.38, -16.4, -15.6, woodM, true, false);
    // a tulsi planter and potted plants along the veranda
    const pots: Item[] = [];
    for (let i = 0; i < 9; i++) pots.push({ x: 2419 + i * 5, y: 0.7, z: -18.0, sx: 0.8, sy: 0.9, sz: 0.8, color: [0x3f9a3a, 0xe8478a, 0xf2a0c0, 0x2f8a32][i % 4] });
    H.add(instanced(G(new THREE.IcosahedronGeometry(0.55, 0)), M(new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true })), pots));
    const potGeo = G(new THREE.CylinderGeometry(0.34, 0.26, 0.45, 10));
    const potItems: Item[] = pots.map((p) => ({ x: p.x, y: 0.225, z: p.z }));
    H.add(instanced(potGeo, std(0xb5482f, 0.9), potItems));
    const tulsi = new THREE.Group();
    tulsi.position.set(2432, 0, -10.5);
    box(tulsi, -0.5, 0.5, 0, 0.9, -0.5, 0.5, std(0xe9dcc0, 0.9), true, false);
    box(tulsi, -0.4, 0.4, 0.9, 1.0, -0.4, 0.4, std(0xb5482f, 0.8), true, false);
    const plant = new THREE.Mesh(G(new THREE.IcosahedronGeometry(0.34, 0)), std(0x3f9a3a, 0.9));
    plant.position.y = 1.25;
    tulsi.add(plant);
    H.add(tulsi);
    // palms and a mango tree inside the compound
    const palmMat = M(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
    const inner: Item[] = [
      { x: 2410, z: -10, sy: 1.15 },
      { x: 2470, z: -12, sy: 1.0 },
      { x: 2409, z: -27, sy: 1.1 },
      { x: 2470, z: -29, sy: 1.2 },
      { x: 2425, z: -33, sy: 1.0 },
      { x: 2457, z: -33, sy: 1.1 },
    ];
    H.add(instanced(palmGeometry(), palmMat, inner, true));
    const mango = new THREE.Group();
    mango.position.set(2412, 0, -16);
    const mt = new THREE.Mesh(G(new THREE.CylinderGeometry(0.3, 0.45, 3, 8)), woodM);
    mt.position.y = 1.5;
    const mc = new THREE.Mesh(G(new THREE.IcosahedronGeometry(2.8, 1)), std(0x2f7f35, 0.95));
    mc.position.y = 4.4;
    mc.scale.y = 0.8;
    mango.add(mt, mc);
    H.add(mango);
  }

  // ---------- the engagement dressing (hidden until the ceremony) ----------
  const eng = new THREE.Group();
  eng.visible = false;
  g.add(eng);
  const chairs: Array<{ x: number; z: number }> = [];
  const chairG = new THREE.Group();
  eng.add(chairG);
  const flameMats: THREE.MeshStandardMaterial[] = [];
  const bulbMat = M(new THREE.MeshStandardMaterial({ color: 0xfff1c9, emissive: 0xffc46b, emissiveIntensity: 2.2, roughness: 0.4 }));
  {
    const S = HOME.stage;
    const gold = std(0xc9a23a, 0.35);
    const red = std(0x9c1f2e, 0.85);
    // platform with a red carpet
    box(eng, S.x - 9, S.x + 9, 0, 0.45, S.z - 2.6, S.z + 2.4, std(0xe3d3ae, 0.9), true, true);
    box(eng, S.x - 8.6, S.x + 8.6, 0.45, 0.5, S.z - 2.3, S.z + 2.1, red, false, true);
    // floral backdrop: a frame densely covered with marigold and jasmine
    const bz = S.z - 2.5;
    box(eng, S.x - 5.2, S.x + 5.2, 0.5, 4.4, bz - 0.15, bz + 0.05, std(0xf4e8cc, 0.9), true, false);
    const petals: Item[] = [];
    for (let i = 0; i < 520; i++) {
      const u = R();
      const v = R();
      const x = S.x - 5.2 + u * 10.4;
      const y = 0.55 + v * 3.8;
      const edge = u < 0.08 || u > 0.92 || v < 0.1 || v > 0.9;
      if (!edge && R() < 0.55) continue;
      petals.push({ x, y, z: bz + 0.2 + R() * 0.12, sx: 1, sy: 1, sz: 0.6, color: [0xf5a623, 0xffc233, 0xffffff, 0xf56b9a, 0xe8478a][Math.floor(R() * 5)] });
    }
    eng.add(instanced(G(new THREE.SphereGeometry(0.2, 6, 5)), M(new THREE.MeshStandardMaterial({ roughness: 0.85 })), petals));
    // an arch over the centre
    box(eng, S.x - 1.9, S.x - 1.6, 0.5, 3.6, bz + 0.1, bz + 0.4, gold, true, false);
    box(eng, S.x + 1.6, S.x + 1.9, 0.5, 3.6, bz + 0.1, bz + 0.4, gold, true, false);
    box(eng, S.x - 1.9, S.x + 1.9, 3.6, 3.85, bz + 0.1, bz + 0.4, gold, true, false);
    // two tall brass lamps with real flames
    for (const dx of [-6.4, 6.4]) {
      const lampG = new THREE.Group();
      lampG.position.set(S.x + dx, 0.5, S.z + 0.4);
      const stem = new THREE.Mesh(G(new THREE.CylinderGeometry(0.08, 0.2, 1.6, 10)), gold);
      stem.position.y = 0.8;
      const bowl = new THREE.Mesh(G(new THREE.CylinderGeometry(0.4, 0.2, 0.2, 12)), gold);
      bowl.position.y = 1.7;
      const flame = new THREE.Mesh(G(new THREE.SphereGeometry(0.13, 8, 6)), M(new THREE.MeshStandardMaterial({ color: 0xffd36b, emissive: 0xffa31a, emissiveIntensity: 3 })));
      flame.position.y = 1.95;
      flame.scale.y = 1.6;
      flameMats.push(flame.material as THREE.MeshStandardMaterial);
      lampG.add(stem, bowl, flame);
      eng.add(lampG);
    }
    // two decorated seats and a tray with coconut, fruits and betel leaves
    for (const dx of [-1.2, 1.2]) {
      const seat = new THREE.Group();
      seat.position.set(S.x + dx, 0.5, S.z - 0.6);
      box(seat, -0.45, 0.45, 0.35, 0.5, -0.4, 0.4, red, true, false);
      box(seat, -0.45, 0.45, 0.5, 1.5, -0.4, -0.3, gold, true, false);
      for (const sx of [-0.4, 0.4]) for (const sz of [-0.35, 0.35]) box(seat, sx - 0.04, sx + 0.04, 0, 0.35, sz - 0.04, sz + 0.04, gold, true, false);
      eng.add(seat);
    }
    const tray = new THREE.Group();
    tray.position.set(S.x, 0.5, S.z + 1.2);
    box(tray, -0.8, 0.8, 0.5, 0.6, -0.4, 0.4, woodM, true, false);
    const plate = new THREE.Mesh(G(new THREE.CylinderGeometry(0.5, 0.45, 0.06, 18)), gold);
    plate.position.y = 0.66;
    tray.add(plate);
    const coconut = new THREE.Mesh(G(new THREE.SphereGeometry(0.18, 10, 8)), std(0x6f4a28, 0.9));
    coconut.position.set(-0.15, 0.85, 0);
    tray.add(coconut);
    for (const [fx, fc] of [[0.12, 0xd6302a], [0.28, 0xf2c14e], [0.2, 0x7fc24a]] as Array<[number, number]>) {
      const fr = new THREE.Mesh(G(new THREE.SphereGeometry(0.1, 8, 6)), std(fc, 0.5));
      fr.position.set(fx, 0.78 + (fx - 0.12), fx - 0.2);
      tray.add(fr);
    }
    eng.add(tray);
    // guest chairs in rows facing the stage
    const chairGeo = G(new THREE.BoxGeometry(0.55, 0.06, 0.55));
    const backGeo = G(new THREE.BoxGeometry(0.55, 0.6, 0.06));
    const legGeo = G(new THREE.BoxGeometry(0.06, 0.45, 0.06));
    const seatItems: Item[] = [];
    const backItems: Item[] = [];
    const legItems: Item[] = [];
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 8; i++) {
        const x = 2431 + i * 2.5;
        const z = -8.4 - row * 1.3;
        chairs.push({ x, z });
        seatItems.push({ x, y: 0.48, z });
        backItems.push({ x, y: 0.8, z: z + 0.27 });
        for (const [lx, lz] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]] as Array<[number, number]>) legItems.push({ x: x + lx, y: 0.23, z: z + lz });
      }
    }
    const chairMat = std(0xf2e9d8, 0.6);
    chairG.add(instanced(chairGeo, chairMat, seatItems, true));
    chairG.add(instanced(backGeo, chairMat, backItems, true));
    chairG.add(instanced(legGeo, std(0x8a5d34, 0.7), legItems, false));
    // garlands along the veranda and the gate
    const garland: Item[] = [];
    for (const [x0, x1, y, z] of [[2418, 2462, 3.5, -18.0], [2432.5, 2447.5, 2.1, HOME.gateZ + 0.35]] as Array<[number, number, number, number]>) {
      const n = Math.round((x1 - x0) * 3);
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        garland.push({ x: x0 + (x1 - x0) * u, y: y - Math.sin(u * Math.PI * 6) * 0.07 - Math.sin(u * Math.PI) * 0.25, z, color: i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0xf5a623 : 0xe8478a });
      }
    }
    eng.add(instanced(G(new THREE.SphereGeometry(0.11, 6, 5)), M(new THREE.MeshStandardMaterial({ roughness: 0.85 })), garland));
    // banana plants tied to the gate pillars
    for (const x of [2433.4, 2446.6]) {
      const stem = new THREE.Mesh(G(new THREE.CylinderGeometry(0.1, 0.16, 3.0, 8)), std(0x7fae4a, 0.9));
      stem.position.set(x, 1.5, HOME.gateZ + 0.6);
      eng.add(stem);
      for (let k = 0; k < 4; k++) {
        const leaf = new THREE.Mesh(G(new THREE.BoxGeometry(1.8, 0.03, 0.5)), std(0x3f9a3a, 0.8));
        leaf.position.set(x + (k % 2 ? 0.9 : -0.9), 2.9 - (k > 1 ? 0.3 : 0), HOME.gateZ + 0.6);
        leaf.rotation.z = k % 2 ? -0.5 : 0.5;
        eng.add(leaf);
      }
    }
    // string lights across the yard
    const bulbs: Item[] = [];
    for (const z of [-7.6, -12.5, -17]) {
      for (let i = 0; i < 46; i++) {
        const u = i / 45;
        bulbs.push({ x: 2406 + u * 68, y: 3.9 - Math.sin(u * Math.PI * 4) * 0.0 - Math.sin(((u * 68) % 17) / 17 * Math.PI) * 0.5, z, sx: 0.8, sy: 0.8, sz: 0.8 });
      }
    }
    eng.add(instanced(G(new THREE.SphereGeometry(0.1, 6, 5)), bulbMat, bulbs));
    // a pair of warm lamps over the stage and the guests
    for (const [x, z] of [[2434, -13], [2446, -10]] as Array<[number, number]>) {
      const pl = new THREE.PointLight(0xffc77a, 6, 16, 1.6);
      pl.position.set(x, 3.4, z);
      eng.add(pl);
      lights.push(pl);
    }
  }
  // paper lanterns for the quiet evenings
  const lanterns = new THREE.Group();
  lanterns.visible = false;
  g.add(lanterns);
  {
    const lm = M(new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa33a, emissiveIntensity: 2.0, roughness: 0.6 }));
    for (let i = 0; i < 12; i++) {
      const lp = new THREE.Mesh(G(new THREE.SphereGeometry(0.17, 8, 6)), lm);
      lp.scale.y = 1.25;
      lp.position.set(2419 + i * 3.8, 3.3 - Math.abs(Math.sin(i * 1.7)) * 0.2, -18.3);
      lanterns.add(lp);
    }
    const ll = new THREE.PointLight(0xffb866, 7, 20, 1.6);
    ll.position.set(2450, 3, -16);
    lanterns.add(ll);
  }
  // seats at the veranda table: heading is the way the character faces (+z = south)
  const table = {
    x: 2427,
    z: -20,
    seats: [
      { x: 2425.4, z: -21.0, heading: 0 },
      { x: 2428.6, z: -21.0, heading: 0 },
      { x: 2425.4, z: -18.9, heading: Math.PI },
      { x: 2428.6, z: -18.9, heading: Math.PI },
      { x: 2430.6, z: -20.0, heading: -Math.PI / 2 },
    ],
  };
  for (const l of lights) l.visible = true;

  return {
    group: g,
    lights,
    chairs,
    table,
    setChairs(on) {
      chairG.visible = on;
    },
    setLanterns(on) {
      lanterns.visible = on;
    },
    setEngagement(on) {
      eng.visible = on;
      for (const l of lights) if (eng.children.includes(l)) l.visible = on;
    },
    update(_dt, t) {
      for (const [i, m] of flameMats.entries()) m.emissiveIntensity = 2.6 + Math.sin(t * 9 + i * 2) * 0.6;
      bulbMat.emissiveIntensity = 2.1 + Math.sin(t * 2.4) * 0.15;
    },
    dispose() {
      for (const x of geos) x.dispose();
      for (const m of mats) m.dispose();
      g.removeFromParent();
    },
  };
}
