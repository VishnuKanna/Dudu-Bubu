import * as THREE from 'three';
import { createBeacon } from './beacon';
import { Nav } from './nav';
import { Look, LOOKS } from './timeofday';
import { ball, box, cyl, glow, haloTexture, mat, rbox, sign } from './world';

/**
 * The bigger 2BHK apartment. From the end of Scene 4 this is the couple's home: later scenes should build THIS
 * environment (see home.ts) instead of the old one-room apartment.
 */
export const H2 = {
  /** Interior x 600..636, z -20..0 (roughly three times the floor area of the old apartment). */
  x0: 600,
  x1: 636,
  z0: -20,
  z1: 0,
  ceiling: 3.8,
  /** Where the front door is and the corridor outside it. */
  frontDoor: { x: 596, z: -3.5 },
  corridorStart: { x: 592.0, z: -3.5 },
  entryStand: { x: 598.6, z: -3.5 },
  living: { x: 610, z: -4.5 },
  livingCentre: { x: 611.5, z: -4.0 },
  mainBedDoor: { x: 618.15, z: -5.6 },
  mainBed: { x: 627, z: -4.9 },
  secondBedDoor: { x: 618.15, z: -15.4 },
  secondBed: { x: 627, z: -15.0 },
  kitchen: { x: 604.5, z: -12.4 },
  dining: { x: 613.5, z: -15.0 },
  balcony: { x: 610, z: 2.1 },
  balconyRail: 3.5,
};

export interface DecorItem {
  name: string;
  obj: THREE.Group;
  /** Final transform. */
  to: THREE.Vector3;
  toRotY: number;
  /** Where Bubu stands to place it. */
  stand: { x: number; z: number };
}

export interface Home2 {
  group: THREE.Group;
  lights: THREE.PointLight[];
  /** Furniture sets that arrive during moving day. */
  sets: {
    boxes: THREE.Group;
    sofa: THREE.Group;
    tv: THREE.Group;
    rug: THREE.Group;
    dining: THREE.Group;
    kitchenStuff: THREE.Group;
    mainBed: THREE.Group;
    secondBed: THREE.Group;
    shelf: THREE.Group;
    plants: THREE.Group;
    curtains: THREE.Group;
    balcony: THREE.Group;
  };
  decor: DecorItem[];
  frontDoor: THREE.Group;
  setLook(look: Look): void;
  getLook(): Look;
  enableDaylight(on: boolean): void;
  setBeacon(pos: { x: number; z: number } | null): void;
  /** Number of furniture sets currently visible (used to check that the home fills up). */
  furnishedCount(): number;
  update(dt: number, t: number): void;
  dispose(): void;
}

export function createHome2(scene: THREE.Scene, nav: Nav): Home2 {
  const root = new THREE.Group();
  root.name = 'home2';
  scene.add(root);
  const animated: Array<(dt: number, t: number) => void> = [];
  const disposables: Array<{ dispose(): void }> = [];
  const lights: THREE.PointLight[] = [];
  const baseIntensity = new Map<THREE.PointLight, number>();
  const H = H2.ceiling;

  const WALL = 0xf8ebdc;
  const WALL_ACCENT = 0xdcebe6;
  const DARK = 0x8a5a40;

  const wall = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: number) => {
    nav.addWall({ x0, x1, z0, z1, y0, y1 }, 'solid', color);
    box(root, x0, x1, y0, y1, z0, z1, mat(color, 0.92));
  };
  const block = (x0: number, x1: number, z0: number, z1: number, h = 1.2) => {
    nav.addWall({ x0, x1, z0, z1, y0: 0, y1: h }, 'invisible');
  };
  const light = (x: number, y: number, z: number, intensity: number, dist: number, color = 0xffe2b8): THREE.PointLight => {
    const l = new THREE.PointLight(color, intensity, dist, 2);
    l.position.set(x, y, z);
    l.visible = false;
    root.add(l);
    lights.push(l);
    baseIntensity.set(l, intensity);
    return l;
  };
  const group = (): THREE.Group => {
    const g = new THREE.Group();
    g.visible = false;
    root.add(g);
    return g;
  };

  // ---------- shell ----------
  nav.addSurface({ x0: 588, x1: 637, z0: -21, z1: H2.balconyRail, height: () => 0 });
  box(root, 589.7, 636.3, -0.2, 0, -20.3, 3.7, mat(0xe0b98a, 0.55), false, true);
  for (let i = 0; i < 46; i++) box(root, 590 + i, 590.03 + i, 0, 0.004, -20.3, 3.7, mat(0xc89a6a, 0.7), false, false);
  const ceil = mat(0xfff6ec, 0.95);
  box(root, 589.7, 636.3, H, H + 0.3, -20.3, 0.3, ceil, false, false);
  nav.camBoxes.push({ x0: 589.7, x1: 636.3, z0: -20.3, z1: 0.3, y0: H, y1: H + 0.3 });
  wall(599.7, 636.3, -20.3, -20, 0, H, WALL); // north
  wall(599.7, 604, 0, 0.3, 0, H, WALL); // south, west of the balcony opening
  wall(616, 636.3, 0, 0.3, 0, H, WALL);
  wall(604, 616, 0, 0.3, 2.7, H, WALL);
  wall(636, 636.3, -20.3, 0.3, 0, H, WALL_ACCENT); // east
  wall(599.7, 600, -20.3, -5.2, 0, H, WALL); // west, with the entrance opening
  wall(599.7, 600, -1.8, 0.3, 0, H, WALL);
  wall(599.7, 600, -5.2, -1.8, 2.7, H, WALL);
  // entrance corridor and alcove
  wall(589.7, 599.7, -5.5, -5.2, 0, H, WALL);
  wall(589.7, 599.7, -1.8, -1.5, 0, H, WALL);
  wall(589.7, 590, -5.5, -1.5, 0, H, 0xe6d3bb);
  wall(595.7, 596, -5.5, -4.5, 0, H, 0xd98f6a);
  wall(595.7, 596, -2.5, -1.5, 0, H, 0xd98f6a);
  wall(595.7, 596, -4.5, -2.5, 2.7, H, 0xd98f6a);
  box(root, 590.2, 595.5, H - 0.03, H, -5.1, -1.9, glow(0xfff0d0, 1.2), false, false);
  // east wing partitions: two doorways (main bedroom z -6.6..-4.6, second bedroom z -16.4..-14.4)
  wall(618, 618.3, -20, -16.4, 0, H, WALL);
  wall(618, 618.3, -14.4, -6.6, 0, H, WALL);
  wall(618, 618.3, -4.6, 0, 0, H, WALL);
  wall(618, 618.3, -16.4, -14.4, 2.6, H, WALL);
  wall(618, 618.3, -6.6, -4.6, 2.6, H, WALL);
  wall(618.3, 636, -10.15, -9.85, 0, H, WALL);
  box(root, 618.3, 618.34, 0.12, H, -20, 0, mat(WALL_ACCENT, 0.92), false, false);
  box(root, 600, 636, 0, 0.12, -19.95, -19.9, mat(0xffffff, 0.8), false, false);
  const halo = haloTexture();
  disposables.push(halo);

  // ---------- windows (sky colour follows the time-of-day look) ----------
  const skyMats: THREE.MeshStandardMaterial[] = [];
  const windowPane = (x0: number, x1: number, y0: number, y1: number, z: number, facing: 1 | -1) => {
    const sky = new THREE.MeshStandardMaterial({ color: 0x9fd4ff, emissive: 0xd8eeff, emissiveIntensity: 1.4, roughness: 0.2 });
    disposables.push(sky);
    skyMats.push(sky);
    const frame = mat(0xffffff, 0.6);
    box(root, x0 - 0.1, x1 + 0.1, y0 - 0.1, y1 + 0.1, z - 0.04, z + 0.04, frame, false, false);
    box(root, x0, x1, y0, y1, z + facing * 0.03, z + facing * 0.05, sky, false, false);
    const mx = (x0 + x1) / 2;
    box(root, mx - 0.03, mx + 0.03, y0, y1, z + facing * 0.06, z + facing * 0.08, frame, false, false);
  };
  windowPane(602.5, 608.5, 1.1, 2.8, -20, 1); // kitchen
  windowPane(625, 633, 1.0, 2.9, 0, -1); // main bedroom (south)
  windowPane(627, 633, 1.1, 2.8, -20, 1); // second bedroom (north)
  windowPane(610.5, 616.5, 1.1, 2.8, -20, 1); // dining
  windowPane(600.7, 603.5, 1.0, 2.8, 0, -1); // living, beside the balcony
  // balcony doors: glass panels standing open, thin frame, view beyond
  box(root, 603.9, 604.1, 0, 2.7, -0.1, 0.1, mat(0xffffff, 0.6), false, false);
  box(root, 615.9, 616.1, 0, 2.7, -0.1, 0.1, mat(0xffffff, 0.6), false, false);
  box(root, 604, 616, 2.65, 2.75, -0.1, 0.1, mat(0xffffff, 0.6), false, false);
  const doorGlass = new THREE.MeshStandardMaterial({ color: 0xbfe3f2, transparent: true, opacity: 0.25, roughness: 0.1, side: THREE.DoubleSide });
  disposables.push(doorGlass);
  for (const [px, ang] of [[604.1, 1.45], [615.9, -1.45]] as Array<[number, number]>) {
    const leaf = new THREE.Group();
    leaf.position.set(px, 0, 0);
    leaf.rotation.y = ang;
    box(leaf, 0, px < 610 ? 2.2 : -2.2, 0, 2.6, -0.03, 0.03, doorGlass, false, false);
    root.add(leaf);
  }
  // balcony: floor, rail, planters
  box(root, 603, 617, -0.1, 0.0, 0.3, 3.6, mat(0xd8c2a4, 0.85), false, true);
  nav.addWall({ x0: 602.8, x1: 617.2, z0: 3.5, z1: 3.8, y0: 0, y1: 1.2 }, 'invisible');
  nav.addWall({ x0: 602.7, x1: 603.0, z0: 0.3, z1: 3.8, y0: 0, y1: 1.2 }, 'invisible');
  nav.addWall({ x0: 617.0, x1: 617.3, z0: 0.3, z1: 3.8, y0: 0, y1: 1.2 }, 'invisible');
  const railM = mat(0xf6f9fc, 0.4);
  const railGlass = new THREE.MeshStandardMaterial({ color: 0xcfe9f5, transparent: true, opacity: 0.22, roughness: 0.05, side: THREE.DoubleSide });
  disposables.push(railGlass);
  box(root, 603, 617, 0.05, 1.0, H2.balconyRail - 0.01, H2.balconyRail + 0.01, railGlass, false, false);
  box(root, 602.95, 617.05, 1.0, 1.08, H2.balconyRail - 0.06, H2.balconyRail + 0.06, railM, false, false);
  for (let x = 603; x <= 617; x += 2) box(root, x - 0.03, x + 0.03, 0, 1.0, H2.balconyRail - 0.03, H2.balconyRail + 0.03, railM, false, false);
  for (const z of [0.4, 3.5]) {
    box(root, 602.95, 603.05, 0.05, 1.0, z - 0.02, z + 0.02, railM, false, false);
  }

  // ---------- the view: skyline, park and river beyond the balcony ----------
  box(root, 520, 720, -0.5, -0.4, 6, 140, mat(0xa9d6a0, 1), false, false); // park below
  box(root, 520, 720, -0.45, -0.35, 60, 78, mat(0x8fc4e6, 0.3), false, false); // river
  for (let i = 0; i < 22; i++) {
    const h = 18 + ((i * 37) % 46);
    const w = 10 + ((i * 13) % 10);
    box(root, 540 + i * 8, 540 + i * 8 + w, 0, h, 96 + ((i * 17) % 30), 110 + ((i * 17) % 30), mat(i % 3 === 0 ? 0xd8b8d9 : i % 3 === 1 ? 0xb9d6e6 : 0xf2d6a8, 1), false, false);
  }
  for (let i = 0; i < 18; i++) {
    const g = new THREE.Group();
    g.position.set(560 + i * 9, 0, 14 + ((i * 29) % 30));
    cyl(g, 0.4, 3, 0, -0.4, 0, mat(0x7b533a), false);
    ball(g, 3.0, 0, 5.0, 0, mat(i % 4 === 0 ? 0xf7b3c9 : 0x74c06a, 0.9));
    root.add(g);
  }

  // ---------- permanent kitchen (part of the property) ----------
  const cab = mat(0xf0f4f2, 0.45);
  const top = mat(0x6a6f78, 0.3);
  box(root, 600.2, 609.5, 0, 0.9, -20, -19.2, cab);
  box(root, 600.1, 609.6, 0.9, 0.96, -20, -19.1, top);
  box(root, 600.2, 601.0, 0, 0.9, -19.2, -11.0, cab);
  box(root, 600.1, 601.1, 0.9, 0.96, -19.2, -10.9, top);
  box(root, 600.2, 609.5, 2.0, 2.9, -20, -19.55, cab);
  box(root, 604.2, 605.6, 2.0, 3.0, -20, -19.4, mat(0x4a4552, 0.4)); // hood
  box(root, 604.3, 605.5, 0.96, 0.99, -19.9, -19.3, mat(0x24222a, 0.3), false, false); // hob
  rbox(root, 0.9, 2.1, 0.8, 601.0, 1.05, -10.2, mat(0xf3f3f6, 0.35), 0.06); // fridge
  rbox(root, 3.3, 0.92, 1.3, 605.5, 0.46, -14.8, cab, 0.05); // island
  box(root, 603.8, 607.2, 0.92, 0.98, -15.5, -14.1, top);
  block(600.1, 609.6, -20, -18.9, 1.2);
  block(600.1, 601.3, -19.2, -9.6, 2.2);
  block(603.7, 607.3, -15.6, -14.0, 1.2);
  for (const sx of [604.4, 605.5, 606.6]) {
    cyl(root, 0.22, 0.04, sx, 0.62, -13.5, mat(0xf49ab0, 0.6));
    cyl(root, 0.03, 0.62, sx, 0, -13.5, mat(0x3b3340));
  }
  for (const lx of [604.4, 606.6]) {
    cyl(root, 0.012, 0.9, lx, 2.1, -14.8, mat(0x3b3340), false);
    ball(root, 0.2, lx, 2.0, -14.8, glow(0xffe0a8, 1.6), 1, 0.6, 1);
  }
  light(605, 3.1, -14.8, 40, 13, 0xffeccc);
  light(604, 2.8, -19.0, 14, 8, 0xffeccc);
  box(root, 604.0, 612.8, 0.002, 0.02, -20, -10, mat(0xece3d8, 0.5), false, false); // kitchen tiles

  // ---------- main bedroom + second bedroom: permanent walls get doors left open ----------
  for (const dz of [-5.6, -15.4]) {
    box(root, 618.25, 618.4, 0, 2.62, dz - 1.05, dz - 0.9, mat(0xffffff, 0.6), false, false);
    box(root, 618.25, 618.4, 0, 2.62, dz + 0.9, dz + 1.05, mat(0xffffff, 0.6), false, false);
    box(root, 618.25, 618.4, 2.55, 2.7, dz - 1.05, dz + 1.05, mat(0xffffff, 0.6), false, false);
  }

  // ---------- front door ----------
  const frontDoor = new THREE.Group();
  frontDoor.position.set(H2.frontDoor.x + 0.1, 0, -2.5);
  box(frontDoor, -0.05, 0.05, 0, 2.6, -1.9, 0, mat(0x9a6244), true, false);
  ball(frontDoor, 0.07, 0.12, 1.1, -1.7, mat(0xe8c77a, 0.3));
  sign(frontDoor, '502', 0.7, 0.35, 0.07, 2.0, -0.95, Math.PI / 2, '#f6e6d4', '#6a3f55', false, '800 50px "Baloo 2", system-ui, sans-serif');
  root.add(frontDoor);
  box(root, 595.9, 596.1, 0, 0.02, -4.4, -2.6, mat(0xb85b78, 0.95), false, false);
  light(597.8, 2.6, -3.5, 16, 8, 0xffeccc);
  light(593, 2.6, -3.5, 12, 8, 0xffeccc);

  // ---------- furniture sets (hidden until moving day) ----------
  const sets = {
    boxes: group(),
    sofa: group(),
    tv: group(),
    rug: group(),
    dining: group(),
    kitchenStuff: group(),
    mainBed: group(),
    secondBed: group(),
    shelf: group(),
    plants: group(),
    curtains: group(),
    balcony: group(),
  };
  const cardboard = mat(0xc99a6a, 0.9);
  const boxStack = (x: number, z: number, n: number, rot = 0) => {
    for (let i = 0; i < n; i++) {
      const s = 0.55 + ((i * 7) % 3) * 0.08;
      const b = box(sets.boxes, -s / 2, s / 2, 0, s * 0.85, -s / 2, s / 2, cardboard);
      b.position.set(x + (i % 2) * 0.18, s * 0.425 + Math.floor(i / 2) * s * 0.85, z + (i % 3) * 0.1);
      b.rotation.y = rot + i * 0.15;
      box(sets.boxes, x - 0.05 + (i % 2) * 0.18, x + 0.05 + (i % 2) * 0.18, s * 0.85 + Math.floor(i / 2) * s * 0.85, s * 0.87 + Math.floor(i / 2) * s * 0.85, z - s / 2, z + s / 2, mat(0xe9c89a), false, false);
    }
  };
  boxStack(602.0, -8.0, 4);
  boxStack(602.6, -9.2, 3, 0.3);
  boxStack(624.0, -2.4, 3);
  boxStack(628.0, -17.0, 3, 0.2);
  boxStack(606.0, -2.8, 2, 0.5);

  // sofa (faces east, towards the TV)
  const sofaM = mat(0x7fb5b0, 0.9);
  rbox(sets.sofa, 1.3, 0.45, 3.6, 607.9, 0.23, -4.0, sofaM, 0.15);
  rbox(sets.sofa, 0.35, 1.0, 3.6, 607.15, 0.7, -4.0, sofaM, 0.14);
  for (const dz of [-1.8, 1.8]) rbox(sets.sofa, 1.3, 0.7, 0.3, 607.9, 0.35, -4.0 + dz, sofaM, 0.12);
  // coffee table + TV unit + rug
  rbox(sets.tv, 1.4, 0.05, 0.9, 611.6, 0.43, -4.0, mat(DARK, 0.5), 0.02);
  for (const [dx, dz] of [[-0.6, -0.35], [0.6, -0.35], [-0.6, 0.35], [0.6, 0.35]] as Array<[number, number]>) box(sets.tv, 611.6 + dx - 0.04, 611.6 + dx + 0.04, 0, 0.42, -4.0 + dz - 0.04, -4.0 + dz + 0.04, mat(0x6a4a36));
  rbox(sets.tv, 0.5, 0.55, 3.0, 617.4, 0.28, -2.1, mat(DARK, 0.6), 0.04);
  rbox(sets.tv, 0.07, 1.0, 1.8, 617.72, 1.25, -2.1, mat(0x1d1a22, 0.2), 0.02);
  box(sets.tv, 617.65, 617.67, 0.8, 1.7, -3.0, -1.2, glow(0x35305a, 0.5), false, false);
  rbox(sets.rug, 5.2, 0.03, 3.8, 611.5, 0.02, -4.0, mat(0xf6e3cf, 0.95), 0.012);
  rbox(sets.rug, 4.6, 0.035, 3.2, 611.5, 0.025, -4.0, mat(0xbfe0d8, 0.95), 0.012);
  // dining set
  const dTable = mat(0xe0b88a, 0.45);
  rbox(sets.dining, 2.6, 0.08, 1.3, 613.5, 0.76, -15.0, dTable, 0.03);
  for (const [dx, dz] of [[-1.15, -0.5], [1.15, -0.5], [-1.15, 0.5], [1.15, 0.5]] as Array<[number, number]>) box(sets.dining, 613.5 + dx - 0.05, 613.5 + dx + 0.05, 0, 0.72, -15.0 + dz - 0.05, -15.0 + dz + 0.05, mat(0x8a5a40));
  for (const [cx, cz, rot] of [[612.5, -16.1, 0], [614.5, -16.1, 0], [612.5, -13.9, Math.PI], [614.5, -13.9, Math.PI]] as Array<[number, number, number]>) {
    const c = new THREE.Group();
    rbox(c, 0.55, 0.08, 0.55, 0, 0.45, 0, mat(0xe8b88a, 0.55), 0.03);
    rbox(c, 0.55, 0.6, 0.07, 0, 0.8, -0.26, mat(0xe8b88a, 0.55), 0.03);
    for (const [lx, lz] of [[-0.23, -0.23], [0.23, -0.23], [-0.23, 0.23], [0.23, 0.23]] as Array<[number, number]>) box(c, lx - 0.025, lx + 0.025, 0, 0.43, lz - 0.025, lz + 0.025, mat(0x8a5a40));
    c.position.set(cx, 0, cz);
    c.rotation.y = rot;
    sets.dining.add(c);
  }
  cyl(sets.dining, 0.01, 1.0, 613.5, 2.7, -15.0, mat(0x3b3340), false);
  ball(sets.dining, 0.4, 613.5, 2.6, -15.0, glow(0xffe0a8, 1.5), 1, 0.55, 1);
  light(613.5, 2.9, -15.0, 34, 11, 0xffe2b8);
  // kitchen finishing touches
  cyl(sets.kitchenStuff, 0.2, 0.08, 605.4, 0.98, -14.8, mat(0xfffaf5, 0.4));
  for (let i = 0; i < 5; i++) ball(sets.kitchenStuff, 0.07, 605.3 + (i % 3) * 0.09, 1.1 + Math.floor(i / 3) * 0.08, -14.8 + (i % 2) * 0.05, mat([0xe0483c, 0xf5b83a, 0x74c06a][i % 3] ?? 0xe0483c, 0.5));
  cyl(sets.kitchenStuff, 0.14, 0.24, 602.4, 0.96, -19.7, mat(0xe0483c, 0.35));
  for (let i = 0; i < 6; i++) cyl(sets.kitchenStuff, 0.05, 0.12, 607.0 + i * 0.25, 0.96, -19.6, mat([0xf49ab0, 0x9fd0c0, 0xf5d68a][i % 3] ?? 0xf49ab0, 0.6));
  // beds
  const bedFrame = mat(DARK, 0.6);
  const mattress = mat(0xfff0e6, 0.9);
  const mkBed = (parent: THREE.Group, x: number, z: number, w: number, blanketColor: number) => {
    box(parent, x - 2.0, x + 1.55, 0.08, 0.3, z - w / 2 - 0.05, z + w / 2 + 0.05, bedFrame);
    rbox(parent, 3.5, 0.22, w, x - 0.2, 0.32, z, mattress, 0.1);
    rbox(parent, 0.3, 1.5, w + 0.2, x + 1.55, 0.75, z, bedFrame, 0.08);
    rbox(parent, 2.1, 0.25, w + 0.05, x - 0.5, 0.5, z, mat(blanketColor, 0.95), 0.1);
    for (let k = 0; k < (w > 2 ? 2 : 1); k++) rbox(parent, 0.7, 0.18, w > 2 ? 0.8 : 0.9, x + 1.1, 0.55, z + (w > 2 ? (k - 0.5) * 1.0 : 0), mat(0xfffaf5, 0.9), 0.08);
  };
  mkBed(sets.mainBed, 633.8, -4.9, 2.5, 0xf7b9c8);
  for (const z of [-7.1, -2.7]) {
    rbox(sets.mainBed, 0.7, 0.62, 0.7, 635.5, 0.31, z, mat(DARK, 0.6), 0.04);
    cyl(sets.mainBed, 0.03, 0.3, 635.5, 0.62, z, mat(0xe8c77a, 0.3));
    ball(sets.mainBed, 0.14, 635.5, 1.0, z, glow(0xffdca0, 1.8), 1, 0.8, 1);
  }
  rbox(sets.mainBed, 3.2, 0.03, 2.4, 630.5, 0.02, -4.9, mat(0xf0c3cf, 0.95), 0.012);
  rbox(sets.mainBed, 3.0, 2.3, 0.7, 626.8, 1.15, -0.5, mat(0xf3e0c8, 0.6), 0.05); // wardrobe
  light(630.5, 2.9, -4.9, 28, 11, 0xffd9b0);
  mkBed(sets.secondBed, 633.8, -15.0, 1.6, 0xbfe0d8);
  rbox(sets.secondBed, 2.2, 0.08, 0.9, 624.0, 0.78, -19.4, mat(0xe0b88a, 0.5), 0.03); // desk
  for (const dx of [-1.0, 1.0]) box(sets.secondBed, 624 + dx - 0.05, 624 + dx + 0.05, 0, 0.75, -19.7, -19.2, mat(0x8a5a40));
  rbox(sets.secondBed, 0.55, 0.08, 0.55, 624.0, 0.45, -18.5, mat(0xf49ab0, 0.55), 0.03);
  rbox(sets.secondBed, 0.5, 0.35, 0.04, 624.0, 0.97, -19.0, mat(0x1d1a22, 0.2), 0.02);
  light(629.5, 2.9, -15.0, 26, 10, 0xffd9b0);
  // shelf + plants + curtains + balcony furniture
  rbox(sets.shelf, 0.5, 2.1, 3.2, 600.45, 1.05, -8.0, mat(DARK, 0.6), 0.04);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) box(sets.shelf, 600.5, 600.9, 0.2 + r * 0.38, 0.5 + r * 0.38, -9.4 + c * 0.33, -9.12 + c * 0.33, mat([0xf49ab0, 0x74c06a, 0xf5d68a, 0x8fb4cf, 0xd9856a][(r * 3 + c) % 5] ?? 0xf49ab0), false, false);
  const potPlant = (parent: THREE.Group, x: number, z: number, s: number) => {
    cyl(parent, 0.3 * s, 0.5 * s, x, 0, z, mat(0xd9856a));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ball(parent, 0.3 * s, x + Math.cos(a) * 0.22 * s, 0.85 * s + (i % 2) * 0.25, z + Math.sin(a) * 0.22 * s, mat(i % 2 ? 0x5fae5a : 0x77c36d, 0.9), 0.8, 1.5, 0.8);
    }
  };
  potPlant(sets.plants, 601.2, -0.9, 1.3);
  potPlant(sets.plants, 617.0, -0.9, 1.2);
  potPlant(sets.plants, 601.3, -19.0, 1.1);
  potPlant(sets.plants, 635.0, -0.9, 1.2);
  const curtain = (x0: number, x1: number, z: number, dir: 1 | -1, color: number, y1 = 3.2) => {
    for (let i = 0; i < 5; i++) {
      const w = (x1 - x0) / 5;
      box(sets.curtains, x0 + i * w + 0.02, x0 + (i + 1) * w - 0.02, 0.15, y1, z + dir * (0.05 + (i % 2) * 0.05), z + dir * (0.13 + (i % 2) * 0.05), mat(color, 0.95), true, false);
    }
  };
  curtain(600.5, 602.0, -0.05, -1, 0xfff0e0);
  curtain(603.0, 604.0, -0.05, -1, 0xfff0e0);
  curtain(616.0, 617.5, -0.05, -1, 0xfff0e0);
  curtain(622, 625, -0.05, -1, 0xf7b9c8);
  curtain(633, 635, -0.05, -1, 0xf7b9c8);
  curtain(602, 603, -19.95, 1, 0xbfe0d8);
  // balcony: small table, two chairs, planters
  rbox(sets.balcony, 1.0, 0.05, 1.0, 610.0, 0.72, 2.0, mat(0xe0b88a, 0.5), 0.02);
  cyl(sets.balcony, 0.04, 0.7, 610.0, 0, 2.0, mat(0x3b3340));
  for (const dx of [-0.95, 0.95]) {
    rbox(sets.balcony, 0.55, 0.06, 0.55, 610.0 + dx, 0.45, 2.0, mat(0xf49ab0, 0.6), 0.03);
    rbox(sets.balcony, 0.55, 0.5, 0.06, 610.0 + dx, 0.75, 2.0 + (dx < 0 ? -0.26 : 0.26), mat(0xf49ab0, 0.6), 0.03);
    for (const [lx, lz] of [[-0.23, -0.23], [0.23, 0.23]] as Array<[number, number]>) box(sets.balcony, 610 + dx + lx - 0.025, 610 + dx + lx + 0.025, 0, 0.43, 2 + lz - 0.025, 2 + lz + 0.025, mat(0x3b3340));
  }
  for (const px of [604.0, 616.0]) {
    rbox(sets.balcony, 0.8, 0.5, 0.5, px, 0.25, 3.2, mat(0xc4714f, 0.8), 0.04);
    for (let i = 0; i < 4; i++) ball(sets.balcony, 0.2, px - 0.25 + i * 0.17, 0.7, 3.2, mat(0x6fb36a, 0.9));
    ball(sets.balcony, 0.1, px, 0.85, 3.2, mat(0xff7aa8, 0.6));
  }
  // furniture collision (static, used by later scenes)
  block(606.8, 609.0, -5.9, -2.1, 1.0);
  block(610.8, 612.4, -4.5, -3.5, 0.6);
  block(617.1, 617.8, -3.7, -0.5, 1.0);
  block(612.1, 615.0, -15.7, -14.3, 1.0);
  block(630.4, 636, -6.3, -3.5, 0.9);
  block(630.4, 636, -16.0, -14.0, 0.9);
  block(600.1, 601.0, -9.7, -6.3, 2.0);

  // ---------- decor items Bubu places ----------
  const decor: DecorItem[] = [];
  const addDecor = (name: string, obj: THREE.Group, to: THREE.Vector3, rotY: number, stand: { x: number; z: number }) => {
    obj.position.copy(to);
    obj.rotation.y = rotY;
    obj.visible = false;
    root.add(obj);
    decor.push({ name, obj, to: to.clone(), toRotY: rotY, stand });
  };
  const vase = new THREE.Group();
  cyl(vase, 0.1, 0.3, 0, 0, 0, mat(0xfff3e6, 0.3));
  for (let i = 0; i < 5; i++) ball(vase, 0.07, (i - 2) * 0.06, 0.42 + (i % 2) * 0.07, 0, mat([0xff7aa8, 0xffd36b, 0xffffff, 0xff7aa8, 0xf9c4d1][i] ?? 0xff7aa8, 0.6));
  addDecor('vase', vase, new THREE.Vector3(611.6, 0.45, -4.0), 0, { x: 611.0, z: -2.4 });
  const frame = (col: number): THREE.Group => {
    const g = new THREE.Group();
    box(g, -0.45, 0.45, -0.35, 0.35, -0.03, 0.03, mat(0x7a4a36));
    box(g, -0.38, 0.38, -0.28, 0.28, 0.0, 0.05, mat(col, 0.7), false, false);
    ball(g, 0.1, 0, 0, 0.06, mat(0xff5c8a, 0.5), 1, 1, 0.2);
    return g;
  };
  addDecor('frame1', frame(0xf6b5c9), new THREE.Vector3(611.5, 1.9, -0.06), Math.PI, { x: 611.5, z: -1.3 });
  addDecor('frame2', frame(0xbfe0c9), new THREE.Vector3(613.2, 1.9, -0.06), Math.PI, { x: 613.2, z: -1.3 });
  addDecor('frame3', frame(0xf9dc8e), new THREE.Vector3(617.9, 1.9, -9.0), -Math.PI / 2, { x: 616.6, z: -9.0 });
  const cushion = (col: number): THREE.Group => {
    const g = new THREE.Group();
    rbox(g, 0.42, 0.42, 0.14, 0, 0, 0, mat(col, 0.9), 0.06);
    return g;
  };
  addDecor('cushion1', cushion(0xf49ab0), new THREE.Vector3(607.85, 0.75, -5.2), Math.PI / 2 + 0.2, { x: 609.5, z: -5.2 });
  addDecor('cushion2', cushion(0xfff3e6), new THREE.Vector3(607.85, 0.75, -3.9), Math.PI / 2, { x: 609.5, z: -3.9 });
  addDecor('cushion3', cushion(0xf5d68a), new THREE.Vector3(607.85, 0.75, -2.7), Math.PI / 2 - 0.2, { x: 609.5, z: -2.7 });
  const lamp = new THREE.Group();
  cyl(lamp, 0.03, 1.5, 0, 0, 0, mat(0x3b3340));
  ball(lamp, 0.28, 0, 1.65, 0, glow(0xffdca0, 2), 1, 0.8, 1);
  addDecor('floorLamp', lamp, new THREE.Vector3(606.2, 0, -1.2), 0, { x: 607.2, z: -1.2 });
  const candle = new THREE.Group();
  cyl(candle, 0.04, 0.14, 0, 0, 0, mat(0xfff3e6));
  ball(candle, 0.03, 0, 0.18, 0, glow(0xffc86b, 3), 1, 1.6, 1);
  addDecor('candle', candle, new THREE.Vector3(613.5, 0.8, -15.0), 0, { x: 613.5, z: -13.2 });
  const books = new THREE.Group();
  for (let i = 0; i < 4; i++) rbox(books, 0.3, 0.05, 0.22, 0, i * 0.055, 0, mat([0xf49ab0, 0x74c06a, 0xf5d68a, 0x8fb4cf][i] ?? 0xf49ab0, 0.7), 0.01);
  addDecor('books', books, new THREE.Vector3(611.6, 0.48, -3.7), 0.3, { x: 611.0, z: -2.4 });
  const heart = new THREE.Group();
  ball(heart, 0.12, -0.07, 0, 0, glow(0xff5c8a, 1.4));
  ball(heart, 0.12, 0.07, 0, 0, glow(0xff5c8a, 1.4));
  ball(heart, 0.12, 0, -0.1, 0, glow(0xff5c8a, 1.4));
  addDecor('heart', heart, new THREE.Vector3(627.0, 1.9, -9.8), 0, { x: 627, z: -8.5 });

  // ---------- lights / looks ----------
  light(607, 3.1, -3.5, 40, 14, 0xffe2b8);
  light(614, 3.1, -4.5, 36, 14, 0xffe2b8);
  const sunLights: THREE.PointLight[] = [];
  for (const [x, y, z] of [[610, 2.3, 1.2], [605.5, 2.5, -18.8], [630, 2.4, -1.0]] as Array<[number, number, number]>) {
    const sl = new THREE.PointLight(0xffd49a, 44, 14, 2);
    sl.position.set(x, y, z);
    sl.visible = false;
    root.add(sl);
    sunLights.push(sl);
  }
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
      sl.intensity = 44 * l.sun;
    }
    for (const lt of lights) lt.intensity = (baseIntensity.get(lt) ?? 0) * l.lamps;
  };

  const beacon = createBeacon(halo, { arrowY: 2.6, beamH: 2.4, scale: 0.55 });
  beacon.group.visible = false;
  root.add(beacon.group);
  disposables.push(beacon);
  animated.push((_d, t) => {
    if (beacon.group.visible) beacon.update(t);
  });

  const setList = Object.values(sets);
  return {
    group: root,
    lights,
    sets,
    decor,
    frontDoor,
    setLook: applyLook,
    getLook: () => currentLook,
    enableDaylight(on) {
      for (const sl of sunLights) sl.visible = on;
      if (on) applyLook(currentLook);
    },
    setBeacon(pos) {
      beacon.group.visible = pos !== null;
      if (pos) beacon.group.position.set(pos.x, 0, pos.z);
    },
    furnishedCount: () => setList.filter((g) => g.visible && g !== sets.boxes).length + decor.filter((d) => d.obj.visible).length,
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
}
