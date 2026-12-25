import * as THREE from 'three';
import { createBeacon, Beacon } from './beacon';
import { Nav } from './nav';
import { Look, LOOKS } from './timeofday';
import { ball, bar, box, cyl, glow, haloTexture, mat, rbox, sign } from './world';

/** Key positions of the Scene 2 apartment (world coordinates; the interior sits far from the Scene 1 street). */
export const P = {
  /** Where the doorway of the entry alcove meets the living room. */
  alcoveStart: { x: 296.8, z: -3.5 },
  tableC: { x: 311, z: -11 },
  seatTop: 0.36,
  chairW: { x: 309.6, z: -11, face: Math.PI / 2 },
  chairE: { x: 312.4, z: -11, face: -Math.PI / 2 },
  /** Zone on the south side of the dining table. */
  dineZone: { x0: 309.2, x1: 312.8, z0: -10.2, z1: -8.0 },
  /** Zone in front of the bedroom doorway. */
  bedZone: { x0: 311.4, x1: 313.8, z0: -7.0, z1: -4.6 },
  bedDoor: { x: 314.15, z: -5.8 },
  mattressTop: 0.42,
  bedSitZ: -7.75,
  bedStandZ: -6.6,
  lie: { x: 321.8, duduZ: -9.05, bubuZ: -8.15 },
  ceiling: 3.4,
  /** Sofa (faces west): stand in front of it, then back into the seat. */
  sofa: { standX: 308.5, seatX: 309.7, top: 0.4, duduZ: -3.2, bubuZ: -1.95 },
  /** Kitchen interaction zones (south of the counter). */
  teaZone: { x0: 301.2, x1: 303.6, z0: -12.9, z1: -11.2 },
  stoveZone: { x0: 303.8, x1: 306.0, z0: -12.9, z1: -11.2 },
  kettleStand: { x: 302.35, z: -12.25 },
  stoveStand: { x: 304.9, z: -12.25 },
  guideDining: { x: 311, z: -9.1 },
  guideBedroom: { x: 312.6, z: -5.8 },
};

export interface Apartment {
  group: THREE.Group;
  lights: THREE.PointLight[];
  chairs: { dudu: THREE.Group; bubu: THREE.Group };
  tableware: THREE.Group;
  bedroomDoor: THREE.Group;
  blanket: THREE.Group;
  backpackProp: THREE.Group;
  bedLamps: THREE.PointLight[];
  fairyBulbs: THREE.Mesh[];
  kitchen: KitchenProps;
  /** Applies a time-of-day look (window sky, sunlight, lamps, fairy lights, sun shafts). */
  setLook(look: Look): void;
  /** The look that is currently applied. */
  getLook(): Look;
  /** Turns the window sunlight lights on/off (kept off in Scene 2 so its lighting is untouched). */
  enableDaylight(on: boolean): void;
  /** Puts the apartment into the state Scene 2 ends in (door open, blanket on, table cleared, backpack off). */
  prepareForScene3(nav: Nav): void;
  setBeacon(pos: { x: number; z: number } | null): void;
  update(dt: number, t: number): void;
  dispose(): void;
}

export interface KitchenProps {
  kettle: THREE.Group;
  setBoiling(on: boolean): void;
  cupsCounter: THREE.Group;
  trayCups: THREE.Group;
  cupsTable: THREE.Group;
  eggs: THREE.Group;
  toast: THREE.Group;
  plateCounter: THREE.Group;
  trayPlates: THREE.Group;
  plateTable: THREE.Group;
  /** Names of the lamps Scene 3 switches off to keep the light count down. */
  extraLamps: THREE.PointLight[];
}

/** A small teacup; the child named "tea" is the liquid. */
export function makeCup(withTea: boolean): THREE.Group {
  const g = new THREE.Group();
  cyl(g, 0.055, 0.09, 0, 0, 0, mat(0xfffaf5, 0.3));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 12), mat(0xfffaf5, 0.3));
  handle.position.set(0.062, 0.05, 0);
  g.add(handle);
  const tea = cyl(g, 0.047, 0.006, 0, 0.082, 0, mat(0xb4693a, 0.4), false);
  tea.name = 'tea';
  tea.visible = withTea;
  return g;
}

export function setTea(cup: THREE.Object3D, on: boolean): void {
  cup.traverse((o) => {
    if (o.name === 'tea') o.visible = on;
  });
}

export function createApartment(scene: THREE.Scene, nav: Nav): Apartment {
  const root = new THREE.Group();
  root.name = 'apartment';
  scene.add(root);
  const animated: Array<(dt: number, t: number) => void> = [];
  const disposables: Array<{ dispose(): void }> = [];
  const lights: THREE.PointLight[] = [];
  const H = P.ceiling;

  const WALL = 0xf6e4d2;
  const WALL_BED = 0xf4cfd4;
  const WOOD = 0xc9975f;
  const DARK_WOOD = 0x8a5a40;

  const wall = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: number, kind: 'solid' | 'door' = 'solid', id?: string) => {
    nav.addWall({ x0, x1, z0, z1, y0, y1 }, kind, color, id);
    if (kind === 'solid') box(root, x0, x1, y0, y1, z0, z1, mat(color, 0.92));
  };
  const block = (x0: number, x1: number, z0: number, z1: number, h = 1.2) => {
    nav.addWall({ x0, x1, z0, z1, y0: 0, y1: h }, 'invisible');
  };
  const baseIntensity = new Map<THREE.PointLight, number>();
  const extraLamps: THREE.PointLight[] = [];
  const light = (x: number, y: number, z: number, intensity: number, dist: number, color = 0xffd9a8, extra = false): THREE.PointLight => {
    const l = new THREE.PointLight(color, intensity, dist, 2);
    l.position.set(x, y, z);
    l.visible = false; // switched on when Scene 2 starts
    root.add(l);
    lights.push(l);
    baseIntensity.set(l, intensity);
    if (extra) extraLamps.push(l);
    return l;
  };

  // ---------- shell ----------
  nav.addSurface({ x0: 295.5, x1: 324.5, z0: -14.5, z1: 0.5, height: () => 0 });
  box(root, 295.7, 324.3, -0.2, 0, -14.3, 0.3, mat(WOOD, 0.6), false, true);
  for (let i = 0; i < 30; i++) box(root, 295.7 + i, 295.72 + i, 0, 0.004, -14.3, 0.3, mat(0xb4824f, 0.7), false, false);
  const ceilingMat = mat(0xfff1e3, 0.95);
  box(root, 295.7, 324.3, H, H + 0.3, -14.3, 0.3, ceilingMat, false, false);
  nav.camBoxes.push({ x0: 295.7, x1: 324.3, z0: -14.3, z1: 0.3, y0: H, y1: H + 0.3 });
  // outer walls
  wall(299.7, 324.3, -14.3, -14, 0, H, WALL); // north
  wall(299.7, 324.3, 0, 0.3, 0, H, WALL); // south
  wall(324, 324.3, -14.3, 0.3, 0, H, WALL_BED); // east
  wall(299.7, 300, -14.3, -5.2, 0, H, WALL); // west, north part
  wall(299.7, 300, -1.8, 0.3, 0, H, WALL); // west, south part
  wall(299.7, 300, -5.2, -1.8, 2.7, H, WALL); // lintel over the alcove opening
  // alcove (entrance hall)
  wall(295.7, 299.7, -5.5, -5.2, 0, H, WALL);
  wall(295.7, 299.7, -1.8, -1.5, 0, H, WALL);
  wall(295.7, 296, -5.5, -1.5, 0, H, 0xd98f6a); // front door side
  box(root, 295.95, 296.0, 0, 2.6, -4.4, -2.6, mat(0x9a6244), false, false);
  sign(root, '301', 0.7, 0.35, 296.03, 2.0, -3.5, Math.PI / 2, '#f6e6d4', '#6a3f55', false, '800 50px "Baloo 2", system-ui, sans-serif');
  box(root, 296.0, 298.4, 0.0, 0.03, -4.6, -2.4, mat(0xb85b78, 0.95), false, true); // doormat
  box(root, 296.1, 299.6, H - 0.02, H, -5.1, -1.9, glow(0xfff0d0, 1.2), false, false);
  // partition between living area and bedroom (doorway z -6.6..-5.0)
  wall(314, 314.3, -14, -6.6, 0, H, WALL);
  wall(314, 314.3, -5.0, 0, 0, H, WALL);
  wall(314, 314.3, -6.6, -5.0, 2.6, H, WALL);
  nav.addWall({ x0: 314, x1: 314.3, z0: -6.6, z1: -5.0, y0: 0, y1: 2.6 }, 'door', DARK_WOOD, 'bedDoor');
  // skirting boards
  box(root, 300, 324, 0, 0.12, -14, -13.95, mat(0xffffff, 0.8), false, false);
  box(root, 300, 324, 0, 0.12, -0.05, 0, mat(0xffffff, 0.8), false, false);
  // bedroom wall tint panel on the partition (bedroom side)
  box(root, 314.3, 314.34, 0.12, H, -14, 0, mat(WALL_BED, 0.92), false, false);

  const halo = haloTexture();
  disposables.push(halo);

  // ---------- windows (dusk sky, moon, stars) ----------
  const skyMats: THREE.MeshStandardMaterial[] = [];
  const stars: THREE.Mesh[] = [];
  const windowAt = (axis: 'x' | 'z', fixed: number, from: number, to: number, y0: number, y1: number, facing: 1 | -1) => {
    const frame = mat(0xfff6ea);
    const sky = new THREE.MeshStandardMaterial({ color: 0x1b2146, emissive: 0x7f8fe0, emissiveIntensity: 0.75, roughness: 0.3 });
    disposables.push(sky);
    skyMats.push(sky);
    if (axis === 'z') {
      box(root, from - 0.12, to + 0.12, y0 - 0.12, y1 + 0.12, fixed - 0.04, fixed + 0.04, frame, false, false);
      box(root, from, to, y0, y1, fixed + facing * 0.03, fixed + facing * 0.05, sky, false, false);
      box(root, (from + to) / 2 - 0.03, (from + to) / 2 + 0.03, y0, y1, fixed + facing * 0.06, fixed + facing * 0.08, frame, false, false);
      box(root, from, to, (y0 + y1) / 2 - 0.03, (y0 + y1) / 2 + 0.03, fixed + facing * 0.06, fixed + facing * 0.08, frame, false, false);
      box(root, from - 0.2, to + 0.2, y0 - 0.2, y0 - 0.1, fixed + facing * 0.02, fixed + facing * 0.3, frame, false, false);
      stars.push(ball(root, 0.24, to - 0.45, y1 - 0.4, fixed + facing * 0.07, glow(0xfff0c8, 1.6), 1, 1, 0.05));
      for (let i = 0; i < 9; i++) stars.push(ball(root, 0.02, from + 0.3 + ((i * 37) % 100) / 100 * (to - from - 0.6), y0 + 0.3 + ((i * 53) % 100) / 100 * (y1 - y0 - 0.6), fixed + facing * 0.07, glow(0xffffff, 2)));
    }
  };
  windowAt('z', -14, 309.6, 312.4, 1.0, 2.6, 1); // dining (north wall)
  windowAt('z', -14, 316.6, 320.4, 0.9, 2.7, 1); // bedroom (north wall)
  windowAt('z', 0, 303.2, 307.2, 0.9, 2.6, -1); // living room (south wall)
  // Daylight: sun discs, shafts of light and a warm light just inside each window (used by Scene 3 only)
  const sunDiscs: THREE.Mesh[] = [];
  const sunLights: THREE.PointLight[] = [];
  const beamMats: THREE.MeshBasicMaterial[] = [];
  const beamMeshes: THREE.Mesh[] = [];
  const sunWindows: Array<{ xc: number; y: number; z: number; dir: 1 | -1; w: number; discX: number }> = [
    { xc: 311.0, y: 1.8, z: -14, dir: 1, w: 2.6, discX: 310.2 },
    { xc: 318.5, y: 1.8, z: -14, dir: 1, w: 3.4, discX: 317.6 },
    { xc: 305.2, y: 1.75, z: 0, dir: -1, w: 3.6, discX: 304.4 },
  ];
  for (const w of sunWindows) {
    const d = ball(root, 0.32, w.discX, w.y + 0.45, w.z + w.dir * 0.07, glow(0xfff3c4, 3), 1, 1, 0.05);
    d.visible = false;
    sunDiscs.push(d);
    const sl = new THREE.PointLight(0xffd49a, 34, 9, 2);
    sl.position.set(w.xc, 2.0, w.z + w.dir * 0.7);
    sl.visible = false;
    root.add(sl);
    sunLights.push(sl);
    const m = new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    disposables.push(m);
    beamMats.push(m);
    const from = new THREE.Vector3(w.xc, 1.85, w.z + w.dir * 0.12);
    const v = new THREE.Vector3(0, -1.8, w.dir * 3.0);
    const geo = new THREE.PlaneGeometry(w.w, v.length());
    disposables.push(geo);
    const beam = new THREE.Mesh(geo, m);
    beam.position.copy(from).addScaledVector(v, 0.5);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
    beam.visible = false;
    root.add(beam);
    beamMeshes.push(beam);
  }
  const curtain = (x0: number, x1: number, z: number, dir: 1 | -1, color: number) => {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const w = (x1 - x0) / n;
      box(root, x0 + i * w + 0.02, x0 + (i + 1) * w - 0.02, 0.15, 2.95, z + dir * (0.05 + (i % 2) * 0.05), z + dir * (0.13 + (i % 2) * 0.05), mat(color, 0.95), true, false);
    }
    box(root, x0 - 0.05, x1 + 0.05, 2.95, 3.02, z + dir * 0.02, z + dir * 0.2, mat(DARK_WOOD), false, false);
  };
  curtain(315.7, 316.9, -13.95, 1, 0xf7b9c8);
  curtain(320.1, 321.3, -13.95, 1, 0xf7b9c8);
  curtain(302.6, 303.6, -0.05, -1, 0xfff0e0);
  curtain(306.8, 307.8, -0.05, -1, 0xfff0e0);

  // ---------- plants ----------
  const plant = (x: number, z: number, s = 1) => {
    cyl(root, 0.32 * s, 0.55 * s, x, 0, z, mat(0xd9856a));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ball(root, 0.3 * s, x + Math.cos(a) * 0.22 * s, 0.9 * s + (i % 2) * 0.25, z + Math.sin(a) * 0.22 * s, mat(i % 2 ? 0x5fae5a : 0x77c36d, 0.9), 0.8, 1.5, 0.8);
    }
    block(x - 0.35 * s, x + 0.35 * s, z - 0.35 * s, z + 0.35 * s, 1.4);
  };
  plant(301.0, -0.9, 1.2);
  plant(313.2, -0.9, 1.1);
  plant(323.2, -0.9, 1.2);
  plant(301.0, -13.2, 1.0);
  plant(315.2, -13.2, 0.9);

  // ---------- entry console + backpack prop ----------
  rbox(root, 0.8, 0.08, 1.4, 300.55, 0.85, -0.85, mat(DARK_WOOD, 0.6), 0.03);
  for (const dz of [-0.55, 0.55]) box(root, 300.3, 300.4, 0, 0.82, -0.85 + dz - 0.04, -0.85 + dz + 0.04, mat(DARK_WOOD));
  block(300.1, 301.0, -1.6, -0.1, 0.95);
  const backpackProp = new THREE.Group();
  rbox(backpackProp, 0.4, 0.5, 0.24, 0, 0.3, 0, mat(0x2a2a30, 0.7), 0.08);
  rbox(backpackProp, 0.34, 0.2, 0.04, 0, 0.45, 0.13, mat(0x3a3a42, 0.7), 0.02);
  backpackProp.position.set(300.55, 0.89, -0.85);
  backpackProp.rotation.y = Math.PI / 2;
  backpackProp.visible = false;
  root.add(backpackProp);
  rbox(root, 0.14, 0.1, 0.25, 300.5, 0.94, -1.3, mat(0xe8c77a, 0.4), 0.03); // key dish
  frameOn(root, 300.04, 1.9, -0.85, Math.PI / 2, 0xf6b5c9);

  // ---------- living room ----------
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.03, 40), mat(0xf0b9c8, 0.95));
  rug.position.set(307.5, 0.02, -3.0);
  rug.scale.set(1.2, 1, 0.9);
  rug.receiveShadow = true;
  root.add(rug);
  disposables.push(rug.geometry);
  const sofaM = mat(0xe3cfae, 0.9);
  const sx = 309.9;
  rbox(root, 1.2, 0.4, 3.0, sx, 0.2, -2.6, sofaM, 0.15); // seat, top at 0.4 (faces west)
  rbox(root, 0.35, 0.9, 3.0, sx + 0.45, 0.65, -2.6, sofaM, 0.14); // back
  for (const dz of [-1.5, 1.5]) rbox(root, 1.2, 0.6, 0.3, sx, 0.3, -2.6 + dz, sofaM, 0.12); // arms
  for (const [dz, col] of [
    [-0.8, 0xf49ab0],
    [0.7, 0xfff3e6],
    [-0.1, 0x9fd0c0],
  ] as Array<[number, number]>) {
    const c = rbox(root, 0.4, 0.4, 0.14, sx + 0.2, 0.62, -2.6 + dz, mat(col, 0.9), 0.06);
    c.rotation.set(0.1, Math.PI / 2, 0.15);
  }
  rbox(root, 1.0, 0.04, 1.0, 307.4, 0.45, -2.6, mat(0xb98b5e, 0.5), 0.02);
  for (const [dx, dz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]] as Array<[number, number]>) box(root, 307.4 + dx - 0.04, 307.4 + dx + 0.04, 0, 0.43, -2.6 + dz - 0.04, -2.6 + dz + 0.04, mat(0x6a4a36));
  cyl(root, 0.06, 0.12, 307.2, 0.49, -2.5, mat(0xfff3e6)); // mug
  rbox(root, 0.1, 0.08, 0.18, 307.6, 0.5, -2.8, mat(0xff5c8a, 0.5), 0.03);
  block(309.0, 310.7, -4.2, -1.0);
  block(306.8, 308.0, -3.2, -2.0, 0.6);
  // console table against the partition, with flowers and a lamp
  rbox(root, 0.5, 0.8, 2.4, 313.6, 0.4, -2.6, mat(DARK_WOOD, 0.6), 0.04);
  cyl(root, 0.06, 0.2, 313.6, 0.8, -3.2, mat(0xfff3e6, 0.3));
  for (let i = 0; i < 5; i++) ball(root, 0.06, 313.6 + (i % 2) * 0.05, 1.08 + (i % 3) * 0.05, -3.2 + (i - 2) * 0.04, mat([0xff7aa8, 0xffd36b, 0xffffff, 0xff7aa8, 0xf9c4d1][i] ?? 0xff7aa8, 0.6));
  cyl(root, 0.025, 0.28, 313.6, 0.8, -1.9, mat(0xe8c77a, 0.3));
  ball(root, 0.13, 313.6, 1.18, -1.9, glow(0xffdca0, 1.8), 1, 0.8, 1);
  block(313.2, 314.0, -3.9, -1.3);
  // bookshelf on the south wall
  box(root, 303.0, 306.0, 0, 2.0, -0.55, -0.1, mat(DARK_WOOD));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) box(root, 303.1 + c * 0.32, 303.35 + c * 0.32, 0.2 + r * 0.46, 0.55 + r * 0.46, -0.5, -0.2, mat([0xf49ab0, 0x74c06a, 0xf5d68a, 0x8fb4cf, 0xd9856a][(r * 3 + c) % 5] ?? 0xf49ab0), false, false);
  block(302.9, 306.1, -0.7, 0, 2);
  // armchair
  rbox(root, 1.0, 0.45, 1.0, 303.0, 0.35, -5.3, sofaM, 0.18);
  rbox(root, 0.2, 0.8, 1.0, 302.6, 0.75, -5.3, sofaM, 0.12);
  block(302.4, 303.6, -5.9, -4.7, 0.9);
  // floor lamp
  cyl(root, 0.03, 1.6, 309.8, 0, -5.9, mat(0x3b3340));
  ball(root, 0.28, 309.8, 1.75, -5.9, glow(0xffdca0, 2), 1, 0.8, 1);
  light(309.8, 1.7, -5.9, 16, 9, 0xffd9a8, true);
  frameOn(root, 313.96, 1.9, -0.8, -Math.PI / 2, 0xbfe0c9);
  frameOn(root, 304.5, 2.3, -0.06, Math.PI, 0xf9dc8e);

  // ---------- kitchen (north-west) ----------
  const counter = mat(0xfff6ea, 0.5);
  const cab = mat(0x9fc7b8, 0.7);
  box(root, 300.2, 308.0, 0, 0.9, -14, -13.2, cab);
  box(root, 300.1, 308.1, 0.9, 0.97, -14, -13.1, counter);
  box(root, 300.2, 301.0, 0, 0.9, -13.2, -8.4, cab);
  box(root, 300.1, 301.1, 0.9, 0.97, -13.2, -8.3, counter);
  box(root, 300.2, 308.0, 1.9, 2.7, -14, -13.55, cab);
  rbox(root, 0.9, 2.1, 0.8, 300.8, 1.05, -7.6, mat(0xf3f3f6, 0.35), 0.06); // fridge
  for (let i = 0; i < 4; i++) box(root, 301.2, 301.25, 0.9 + i * 0.3, 1.1 + i * 0.3, -7.9 + i * 0.05, -7.8 + i * 0.05, mat([0xff5c8a, 0xffd36b, 0x74c06a, 0x8fb4cf][i] ?? 0xff5c8a), false, false);
  block(300.1, 308.1, -14, -12.9, 1.1);
  block(300.1, 301.3, -13.2, -8.2, 1.1);
  block(300.3, 301.4, -8.4, -6.8, 2.2);
  // stove, sink and pot
  box(root, 304.0, 305.1, 0.97, 1.0, -13.9, -13.2, mat(0x2a272d, 0.4), false, false);
  for (const dx of [0.25, 0.75]) cyl(root, 0.16, 0.02, 304.0 + dx, 1.0, -13.65, mat(0x555560), false);
  cyl(root, 0.2, 0.22, 304.25, 1.0, -13.65, mat(0xd9856a));
  box(root, 306.0, 307.2, 0.97, 1.0, -13.9, -13.3, mat(0xcfd6de, 0.2), false, false);
  cyl(root, 0.02, 0.3, 306.6, 1.0, -13.75, mat(0xcfd6de, 0.2), false);
  const steam: THREE.Mesh[] = [];
  const steamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false });
  disposables.push(steamMat);
  for (let i = 0; i < 3; i++) {
    const s = ball(root, 0.07, 304.25, 1.4 + i * 0.2, -13.65, steamMat);
    s.castShadow = false;
    steam.push(s);
  }
  animated.push((_d, t) => {
    steam.forEach((s, i) => {
      const u = (t * 0.5 + i / 3) % 1;
      s.position.y = 1.3 + u * 0.7;
      s.position.x = 304.25 + Math.sin(t + i) * 0.05;
      steamMat.opacity = 0.22;
      s.scale.setScalar(0.06 + u * 0.1);
    });
  });
  light(304.5, 2.8, -11.5, 22, 10, 0xffe2b8);
  ball(root, 0.2, 304.5, 2.95, -11.5, glow(0xffe0a8, 2));

  // ---------- dining area ----------
  const tableMat = mat(0xd9a56a, 0.45);
  const tx = P.tableC.x;
  const tz = P.tableC.z;
  rbox(root, 1.3, 0.07, 1.05, tx, 0.72 - 0.035, tz, tableMat, 0.03);
  for (const [dx, dz] of [[-0.55, -0.42], [0.55, -0.42], [-0.55, 0.42], [0.55, 0.42]] as Array<[number, number]>) box(root, tx + dx - 0.045, tx + dx + 0.045, 0, 0.69, tz + dz - 0.045, tz + dz + 0.045, mat(0x8a5a40));
  box(root, tx - 0.25, tx + 0.25, 0.72, 0.725, tz - 0.5, tz + 0.5, mat(0xf49ab0, 0.9), false, false); // runner
  block(tx - 0.7, tx + 0.7, tz - 0.58, tz + 0.58, 1.0);
  const tableware = new THREE.Group();
  root.add(tableware);
  const plateM = mat(0xfffaf5, 0.3);
  const addPlate = (x: number, z: number, sauce: number) => {
    cyl(tableware, 0.17, 0.025, x, 0.725, z, plateM);
    ball(tableware, 0.12, x, 0.775, z, mat(0xf5d68a, 0.8), 1, 0.45, 1);
    ball(tableware, 0.05, x - 0.03, 0.805, z + 0.02, mat(sauce, 0.6), 1, 0.7, 1);
    ball(tableware, 0.035, x + 0.05, 0.8, z - 0.03, mat(0x74c06a, 0.7));
    box(tableware, x - 0.3, x - 0.28, 0.725, 0.73, z - 0.1, z + 0.12, mat(0xd7dbe0, 0.2), false, false);
    box(tableware, x + (x < tx ? -0.26 : 0.26), x + (x < tx ? -0.24 : 0.24), 0.725, 0.73, z - 0.1, z + 0.12, mat(0xd7dbe0, 0.2), false, false);
  };
  addPlate(tx - 0.35, tz, 0xe0483c);
  addPlate(tx + 0.35, tz, 0xe0483c);
  const glassM = new THREE.MeshStandardMaterial({ color: 0xcfe9f5, transparent: true, opacity: 0.4, roughness: 0.05 });
  disposables.push(glassM);
  for (const gx of [tx - 0.2, tx + 0.2]) {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.12, 14), glassM);
    g.position.set(gx, 0.78, tz - 0.38);
    tableware.add(g);
    disposables.push(g.geometry);
    cyl(tableware, 0.043, 0.06, gx, 0.725, tz - 0.38, mat(0xf49ab0, 0.4), false);
  }
  // candle + flowers stay on the table after the plates are cleared
  cyl(root, 0.035, 0.14, tx, 0.725, tz + 0.05, mat(0xfff3e6));
  const flame = ball(root, 0.03, tx, 0.9, tz + 0.05, glow(0xffc86b, 3), 1, 1.6, 1);
  flame.castShadow = false;
  const flameHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7 }));
  flameHalo.scale.set(0.7, 0.7, 1);
  flameHalo.position.set(tx, 0.92, tz + 0.05);
  root.add(flameHalo);
  disposables.push(flameHalo.material);
  cyl(root, 0.05, 0.14, tx, 0.725, tz + 0.3, mat(0xfff3e6, 0.3));
  for (let i = 0; i < 4; i++) ball(root, 0.045, tx + (i - 1.5) * 0.04, 0.92 + (i % 2) * 0.04, tz + 0.3, mat([0xff7aa8, 0xffd36b, 0xffffff, 0xff7aa8][i] ?? 0xff7aa8, 0.6));
  animated.push((_d, t) => {
    flame.scale.y = 0.048 + Math.sin(t * 9) * 0.006;
    flameHalo.material.opacity = 0.6 + Math.sin(t * 7) * 0.1;
  });
  const dineLight = light(tx, 2.4, tz, 26, 9, 0xffd49a);
  dineLight.position.set(tx, 2.3, tz + 0.2);
  cyl(root, 0.01, 0.9, tx, 2.5, tz, mat(0x3b3340), false);
  ball(root, 0.3, tx, 2.35, tz, glow(0xffe0a8, 1.6), 1, 0.55, 1);
  // chairs
  const chairM = mat(0xe8b88a, 0.55);
  const makeChair = (): THREE.Group => {
    const g = new THREE.Group();
    rbox(g, 0.55, 0.08, 0.55, 0, 0.32, 0, chairM, 0.03);
    rbox(g, 0.55, 0.6, 0.07, 0, 0.66, -0.26, chairM, 0.03);
    rbox(g, 0.46, 0.06, 0.04, 0, 0.55, -0.22, mat(0xf49ab0, 0.8), 0.02);
    for (const [dx, dz] of [[-0.23, -0.23], [0.23, -0.23], [-0.23, 0.23], [0.23, 0.23]] as Array<[number, number]>) box(g, dx - 0.025, dx + 0.025, 0, 0.3, dz - 0.025, dz + 0.025, mat(0x8a5a40));
    return g;
  };
  const chairDudu = makeChair();
  chairDudu.position.set(P.chairW.x, 0, P.chairW.z);
  chairDudu.rotation.y = P.chairW.face;
  const chairBubu = makeChair();
  chairBubu.position.set(P.chairE.x, 0, P.chairE.z);
  chairBubu.rotation.y = P.chairE.face;
  root.add(chairDudu, chairBubu);
  // ---------- kitchen props for Scene 3 (tea and breakfast) ----------
  const kettle = new THREE.Group();
  kettle.position.set(302.6, 0.97, -13.55);
  const kettleRed = mat(0xe0483c, 0.35);
  cyl(kettle, 0.16, 0.26, 0, 0, 0, kettleRed);
  ball(kettle, 0.16, 0, 0.26, 0, kettleRed, 1, 0.5, 1);
  ball(kettle, 0.035, 0, 0.36, 0, mat(0x3b3340));
  box(kettle, -0.3, -0.12, 0.12, 0.3, -0.04, 0.04, kettleRed);
  const kHandle = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.015, 8, 16, Math.PI), mat(0x3b3340));
  kHandle.position.set(0.14, 0.2, 0);
  kHandle.rotation.z = -Math.PI / 2 - 0.2;
  kettle.add(kHandle);
  disposables.push(kHandle.geometry);
  root.add(kettle);
  const kettleSteam = new THREE.Group();
  const kSteamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false });
  disposables.push(kSteamMat);
  const kSteamBalls: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const b = ball(kettleSteam, 0.06, 0, 0, 0, kSteamMat);
    b.castShadow = false;
    kSteamBalls.push(b);
  }
  kettleSteam.position.set(302.3, 1.3, -13.55);
  kettleSteam.visible = false;
  root.add(kettleSteam);
  animated.push((_d, t) => {
    if (!kettleSteam.visible) return;
    kSteamBalls.forEach((b, i) => {
      const u = (t * 0.7 + i / 4) % 1;
      b.position.set(Math.sin(t * 2 + i) * 0.05 + u * 0.08, u * 0.7, 0);
      b.scale.setScalar(0.05 + u * 0.12);
    });
  });
  const cupsCounter = new THREE.Group();
  for (const cx of [301.55, 301.9]) {
    const c = makeCup(false);
    c.position.set(cx, 0.97, -13.5);
    cupsCounter.add(c);
  }
  root.add(cupsCounter);
  const board = (w: number, d: number) => rbox(new THREE.Group(), w, 0.03, d, 0, 0, 0, mat(0xc9975f, 0.6), 0.012);
  const trayCups = new THREE.Group();
  const tb = board(0.5, 0.3);
  trayCups.add(tb);
  for (const cx of [-0.12, 0.12]) {
    const c = makeCup(true);
    c.position.set(cx, 0.015, 0);
    trayCups.add(c);
  }
  trayCups.visible = false;
  root.add(trayCups);
  const cupsTable = new THREE.Group();
  for (const cx of [tx - 0.3, tx + 0.3]) {
    const c = makeCup(true);
    c.position.set(cx, 0.725, tz + 0.4);
    cupsTable.add(c);
  }
  cupsTable.visible = false;
  root.add(cupsTable);
  // pan with eggs, toaster with toast
  cyl(root, 0.2, 0.04, 304.75, 1.0, -13.6, mat(0x2a272d, 0.4));
  box(root, 304.93, 305.3, 1.02, 1.05, -13.63, -13.57, mat(0x2a272d));
  const eggs = new THREE.Group();
  for (const dx of [-0.07, 0.08]) {
    ball(eggs, 0.07, dx, 0, 0, mat(0xfffaf0, 0.5), 1, 0.25, 1);
    ball(eggs, 0.03, dx, 0.02, 0, mat(0xffc533, 0.4), 1, 0.7, 1);
  }
  eggs.position.set(304.75, 1.045, -13.6);
  eggs.visible = false;
  root.add(eggs);
  box(root, 305.35, 305.8, 0.97, 1.15, -13.7, -13.4, mat(0xcfd6de, 0.25));
  const toast = new THREE.Group();
  for (const dx of [-0.08, 0.08]) box(toast, dx - 0.05, dx + 0.05, 0, 0.12, -0.012, 0.012, mat(0xd9a05a, 0.8), false, false);
  toast.position.set(305.575, 1.1, -13.55);
  toast.visible = false;
  root.add(toast);
  const breakfastPlate = (): THREE.Group => {
    const g = new THREE.Group();
    cyl(g, 0.17, 0.025, 0, 0, 0, mat(0xfffaf5, 0.3));
    for (const dz of [-0.04, 0.05]) box(g, -0.11, 0.0, 0.025, 0.048, dz - 0.04, dz + 0.04, mat(0xd9a05a, 0.8), false, false);
    ball(g, 0.055, 0.07, 0.045, 0.02, mat(0xfffaf0, 0.5), 1, 0.3, 1);
    ball(g, 0.024, 0.07, 0.058, 0.02, mat(0xffc533, 0.4), 1, 0.7, 1);
    for (const [bx, bz] of [[-0.09, -0.11], [-0.04, -0.12], [0.02, -0.11]] as Array<[number, number]>) ball(g, 0.03, bx, 0.045, bz, mat(0xe0483c, 0.5));
    return g;
  };
  const plateCounter = new THREE.Group();
  for (const px of [303.0, 303.4]) {
    const pl = breakfastPlate();
    pl.position.set(px, 0.97, -13.5);
    plateCounter.add(pl);
  }
  plateCounter.visible = false;
  root.add(plateCounter);
  const trayPlates = new THREE.Group();
  trayPlates.add(board(0.64, 0.34));
  for (const px of [-0.16, 0.16]) {
    const pl = breakfastPlate();
    pl.position.set(px, 0.015, 0);
    trayPlates.add(pl);
  }
  trayPlates.visible = false;
  root.add(trayPlates);
  const plateTable = new THREE.Group();
  for (const px of [tx - 0.35, tx + 0.35]) {
    const pl = breakfastPlate();
    pl.position.set(px, 0.725, tz);
    plateTable.add(pl);
  }
  plateTable.visible = false;
  root.add(plateTable);

  // sideboard
  rbox(root, 2.6, 0.8, 0.5, 313.0, 0.4, -13.7, mat(DARK_WOOD, 0.6), 0.04);
  block(311.6, 314.0, -14, -13.4, 1.0);
  frameOn(root, 311.0, 2.0, -13.97, 0, 0xf6b5c9);
  frameOn(root, 313.2, 2.1, -13.97, 0, 0xbfe0c9);
  frameOn(root, 314.6, 1.9, -13.97, 0, 0xf9dc8e);
  rbox(root, 0.2, 0.3, 0.2, 313.6, 0.95, -13.7, mat(0xf49ab0, 0.5), 0.05);
  light(307, 2.9, -3.5, 40, 14, 0xffd9a8);
  ball(root, 0.22, 307, 3.2, -3.5, glow(0xffe0a8, 1.6));
  light(298, 2.7, -3.5, 14, 6, 0xffd9a8, true);

  // ---------- bedroom ----------
  const bedX0 = 320.5;
  const bedX1 = 323.7;
  const bedZ0 = -9.8;
  const bedZ1 = -7.4;
  box(root, bedX0 - 0.05, bedX1, 0.08, 0.28, bedZ0 - 0.05, bedZ1 + 0.05, mat(DARK_WOOD, 0.6)); // frame
  rbox(root, bedX1 - bedX0, 0.24, bedZ1 - bedZ0, (bedX0 + bedX1) / 2, 0.3, (bedZ0 + bedZ1) / 2, mat(0xfff0e6, 0.9), 0.1); // mattress top = 0.42
  rbox(root, 0.3, 1.5, bedZ1 - bedZ0 + 0.2, 323.85, 0.75, (bedZ0 + bedZ1) / 2, mat(DARK_WOOD, 0.55), 0.08); // headboard
  for (const z of [-9.05, -8.15]) rbox(root, 0.7, 0.2, 0.75, 323.15, 0.52, z, mat(0xfffaf5, 0.9), 0.1); // pillows
  rbox(root, 0.5, 0.45, 0.14, 322.9, 0.78, -9.05, mat(0xf49ab0, 0.9), 0.07).rotation.set(0, Math.PI / 2, 0); // heart cushion
  box(root, bedX0 - 0.05, bedX0, 0.08, 0.45, bedZ0 - 0.05, bedZ1 + 0.05, mat(DARK_WOOD, 0.6));
  block(bedX0 - 0.1, 324, bedZ0 - 0.1, bedZ1 + 0.1, 0.9);
  // blanket (folded at the foot of the bed until the characters get under it)
  const blanket = new THREE.Group();
  rbox(blanket, 1.5, 0.7, bedZ1 - bedZ0 + 0.1, 0, 0, 0, mat(0xf7b9c8, 0.95), 0.2);
  rbox(blanket, 0.18, 0.55, bedZ1 - bedZ0 + 0.12, 0.66, 0.0, 0, mat(0xfff0e6, 0.95), 0.08);
  blanket.position.set(321.1, 0.42, (bedZ0 + bedZ1) / 2);
  blanket.scale.set(0.35, 0.45, 1);
  root.add(blanket);
  // bedside tables with lamps
  const bedLamps: THREE.PointLight[] = [];
  for (const z of [-10.6, -6.65]) {
    rbox(root, 0.75, 0.65, 0.7, 323.5, 0.33, z, mat(DARK_WOOD, 0.6), 0.04);
    box(root, 323.3, 323.6, 0.35, 0.37, z - 0.3, z + 0.3, mat(0x6a4a36), false, false);
    cyl(root, 0.03, 0.3, 323.5, 0.66, z, mat(0xe8c77a, 0.3));
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.17, 0.22, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xffd9b0, emissive: 0xffb36b, emissiveIntensity: 1.2, side: THREE.DoubleSide, roughness: 0.8 }));
    shade.position.set(323.5, 1.05, z);
    root.add(shade);
    disposables.push(shade.geometry, shade.material as THREE.Material);
    const l = light(323.4, 1.1, z, 14, 8, 0xffc98a);
    bedLamps.push(l);
    block(323.1, 323.9, z - 0.4, z + 0.4, 0.8);
  }
  rbox(root, 1.4, 0.015, 2.4, 321.2, 0.04, -6.2, mat(0xf0b9c8, 0.95), 0.007); // bedroom rug (under the sitting feet)
  // wardrobe + dresser + mirror
  rbox(root, 2.2, 2.4, 0.7, 317.3, 1.2, -13.5, mat(0xf3e0c8, 0.6), 0.05);
  box(root, 316.25, 316.3, 0.3, 2.1, -13.15, -13.1, mat(0xe8c77a, 0.3), false, false);
  box(root, 318.2, 318.25, 0.3, 2.1, -13.15, -13.1, mat(0xe8c77a, 0.3), false, false);
  block(316.1, 318.5, -14, -13.1, 2.4);
  rbox(root, 0.5, 0.8, 1.6, 324 - 0.3, 0.4, -3.2, mat(DARK_WOOD, 0.6), 0.04);
  block(323.4, 324, -4.0, -2.4, 0.9);
  frameOn(root, 323.97, 1.7, -3.2, -Math.PI / 2, 0xf6b5c9);
  plant(315.0, -11.5, 0.9);
  block(314.3, 315.4, -12.1, -10.9, 1.4);
  frameOn(root, 314.36, 1.9, -9.8, Math.PI / 2, 0xf9dc8e);
  frameOn(root, 314.36, 1.9, -3.0, Math.PI / 2, 0xbfe0c9);
  const bedDoor = new THREE.Group();
  bedDoor.position.set(314.15, 0, -5.0); // hinge on the south edge of the doorway; leaf spans toward -z
  box(bedDoor, -0.07, 0.07, 0, 2.55, -1.6, 0, mat(0xe9d3b8, 0.7));
  box(bedDoor, 0.07, 0.1, 0.2, 2.35, -1.45, -0.15, mat(0xdcbf9e, 0.7), false, false);
  ball(bedDoor, 0.06, 0.14, 1.1, -1.4, mat(0xe8c77a, 0.3));
  root.add(bedDoor);
  box(root, 314.25, 314.4, 0, 2.62, -6.75, -6.6, mat(0xfff6ea), false, false);
  box(root, 314.25, 314.4, 0, 2.62, -5.0, -4.85, mat(0xfff6ea), false, false);
  box(root, 314.25, 314.4, 2.55, 2.7, -6.75, -4.85, mat(0xfff6ea), false, false);
  // bedroom lights (decorative)
  light(318.5, 2.8, -7.0, 26, 11, 0xffc9a0);
  light(321.5, 2.5, -11.5, 18, 8, 0xffb4c8);
  light(321.0, 2.4, -3.5, 14, 9, 0xffd1a8);

  // ---------- fairy lights ----------
  const fairyBulbs: THREE.Mesh[] = [];
  const bulbMats = [glow(0xffe0a0, 2.4), glow(0xffb4c8, 2.4), glow(0xfff4d0, 2.4)];
  const bulbGeo = new THREE.SphereGeometry(0.045, 8, 6);
  disposables.push(bulbGeo);
  const haloMats: THREE.SpriteMaterial[] = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55, color: [0xffe0a0, 0xffb4c8, 0xfff4d0][i] ?? 0xffffff });
    haloMats.push(m);
    disposables.push(m);
  }
  const wire = mat(0x3b3340, 0.6);
  let bulbIndex = 0;
  const fairyString = (a: THREE.Vector3, b: THREE.Vector3, sag: number, count: number) => {
    let prev: THREE.Vector3 | null = null;
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      const p = new THREE.Vector3().lerpVectors(a, b, u);
      p.y -= Math.sin(u * Math.PI) * sag;
      if (prev) bar(root, prev, p, 0.008, wire);
      const bulb = new THREE.Mesh(bulbGeo, bulbMats[bulbIndex % 3]);
      bulb.name = 'fairy';
      bulb.position.copy(p);
      root.add(bulb);
      fairyBulbs.push(bulb);
      if (bulbIndex % 2 === 0) {
        const sp = new THREE.Sprite(haloMats[bulbIndex % 3]);
        sp.scale.set(0.42, 0.42, 1);
        sp.position.copy(p);
        root.add(sp);
      }
      bulbIndex++;
      prev = p;
    }
  };
  const wz = -13.92;
  fairyString(new THREE.Vector3(314.6, 3.15, wz), new THREE.Vector3(323.6, 3.15, wz), 0.45, 22);
  fairyString(new THREE.Vector3(314.6, 2.75, wz), new THREE.Vector3(323.6, 2.75, wz), 0.35, 20);
  fairyString(new THREE.Vector3(314.6, 3.3, wz), new THREE.Vector3(323.6, 3.3, wz), 0.1, 18);
  for (let i = 0; i < 8; i++) {
    const x = 322.0 + (i % 2) * 0.02 + Math.floor(i / 2) * 0.0 - 0.0 + (i - 4) * 0.12;
    fairyString(new THREE.Vector3(x, 3.1, wz + 0.02), new THREE.Vector3(x, 1.75 + (i % 3) * 0.2, wz + 0.02), 0, 6);
  }
  const ex = 323.9;
  fairyString(new THREE.Vector3(ex, 2.95, -13.6), new THREE.Vector3(ex, 2.95, -4.4), 0.5, 22);
  fairyString(new THREE.Vector3(ex, 2.45, -13.0), new THREE.Vector3(ex, 2.45, -5.0), 0.4, 18);
  let fairyScale = 1;
  animated.push((_d, t) => {
    bulbMats.forEach((m, i) => (m.emissiveIntensity = (2.0 + Math.sin(t * 2.2 + i * 2.1) * 0.7) * fairyScale));
    haloMats.forEach((m, i) => (m.opacity = (0.5 + Math.sin(t * 2.2 + i * 2.1) * 0.15) * fairyScale));
  });

  // ---------- beacon (re-used marker) ----------
  const beacon: Beacon = createBeacon(halo, { arrowY: 2.55, beamH: 2.4, scale: 0.55 });
  beacon.group.visible = false;
  root.add(beacon.group);
  disposables.push(beacon);
  animated.push((_d, t) => {
    if (beacon.group.visible) beacon.update(t);
  });

  let currentLook: Look = LOOKS.night;
  const applyLook = (l: Look): void => {
    currentLook = l;
    for (const m of skyMats) {
      m.color.setHex(l.sky);
      m.emissive.setHex(l.skyEmissive);
      m.emissiveIntensity = l.skyIntensity;
    }
    const night = l.stars > 0.25;
    for (const st of stars) st.visible = night;
    for (const d of sunDiscs) d.visible = l.sun > 0.3 && l.stars < 0.5;
    for (const sl of sunLights) {
      sl.color.setHex(l.sunColor);
      sl.intensity = 34 * l.sun;
    }
    for (const lt of lights) lt.intensity = (baseIntensity.get(lt) ?? 0) * l.lamps;
    fairyScale = l.fairy;
    for (const bm of beamMats) {
      bm.color.setHex(l.sunColor);
      bm.opacity = 0.14 * l.beams;
    }
    for (const b of beamMeshes) b.visible = l.beams > 0.02;
  };

  return {
    group: root,
    lights,
    kitchen: {
      kettle,
      setBoiling: (on: boolean) => {
        kettleSteam.visible = on;
      },
      cupsCounter,
      trayCups,
      cupsTable,
      eggs,
      toast,
      plateCounter,
      trayPlates,
      plateTable,
      extraLamps,
    },
    setLook: applyLook,
    getLook: () => currentLook,
    enableDaylight(on: boolean) {
      for (const sl of sunLights) sl.visible = on;
      if (!on) {
        for (const d of sunDiscs) d.visible = false;
        for (const b of beamMeshes) b.visible = false;
      } else applyLook(currentLook);
    },
    prepareForScene3(nav: Nav) {
      tableware.visible = false;
      backpackProp.visible = true;
      bedDoor.rotation.y = -1.65;
      nav.setWallEnabled('bedDoor', false);
      blanket.position.set(322.15, 0.82, blanket.position.z);
      blanket.scale.set(1, 1, 1);
      chairDudu.position.set(P.chairW.x, 0, P.chairW.z);
      chairBubu.position.set(P.chairE.x, 0, P.chairE.z);
      kettleSteam.visible = false;
      for (const g of [trayCups, cupsTable, eggs, toast, plateCounter, trayPlates, plateTable]) g.visible = false;
      cupsCounter.visible = true;
      cupsCounter.children.forEach((c) => setTea(c, false));
      kettle.rotation.set(0, 0, 0);
      toast.position.y = 1.1;
    },
    chairs: { dudu: chairDudu, bubu: chairBubu },
    tableware,
    bedroomDoor: bedDoor,
    blanket,
    backpackProp,
    bedLamps,
    fairyBulbs,
    setBeacon(pos) {
      beacon.group.visible = pos !== null;
      if (pos) beacon.group.position.set(pos.x, 0, pos.z);
    },
    update(dt, t) {
      for (const fn of animated) fn(dt, t);
    },
    dispose() {
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      for (const d of disposables) d.dispose();
      scene.remove(root);
    },
  };

  function frameOn(parent: THREE.Object3D, x: number, y: number, z: number, rotY: number, col: number): void {
    const g = new THREE.Group();
    box(g, -0.5, 0.5, -0.4, 0.4, -0.03, 0.03, mat(0x7a4a36));
    box(g, -0.42, 0.42, -0.32, 0.32, 0.0, 0.05, mat(col, 0.7), false, false);
    ball(g, 0.1, 0, 0, 0.06, mat(0xff5c8a, 0.5), 1, 1, 0.2);
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    parent.add(g);
  }
}
