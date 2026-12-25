import * as THREE from 'three';
import { ball, box, cyl, glow, mat, rbox, textTexture } from './world';

/** Where the registration office stands (far from every other place in the game). */
export const REG = { x: 3400, z: 0 };
/** Local → world helpers. */
export const rx = (x: number): number => REG.x + x;
export const rz = (z: number): number => REG.z + z;

const WOOD = 0x9a6b45;
const DARK_WOOD = 0x6e4630;
const WALL = 0xf3ead8;
const TEAL = 0x3f8f8c;

export interface Registry {
  group: THREE.Group;
  lights: THREE.PointLight[];
  /** The blank registration form lying on the registrar's desk. */
  form: THREE.Group;
  /** Rolled-up copy of the finished certificate that Dudu carries home. */
  certificate: THREE.Group;
  /** Seat positions (local → world) for the family row and the couple's two chairs. */
  seats: { couple: Array<{ x: number; z: number }>; family: Array<{ x: number; z: number }>; registrar: { x: number; z: number }; clerk: { x: number; z: number } };
  setLook(warm: number): void;
  update(t: number): void;
  dispose(): void;
}

export function createRegistry(scene: THREE.Scene): Registry {
  const group = new THREE.Group();
  group.name = 'registry';
  scene.add(group);
  const textures: THREE.Texture[] = [];
  const own = new THREE.Group();
  group.add(own);

  const B = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material, cast = true, recv = true): THREE.Mesh => box(own, rx(x0), rx(x1), y0, y1, rz(z0), rz(z1), m, cast, recv);

  // ---------- ground, street and the front of the building ----------
  B(-60, 90, -0.2, 0, -60, 40, mat(0x8c9a7a, 0.95), false, true);
  B(-60, 90, -0.01, 0.02, -30, -12, mat(0x55575e, 0.95), false, true); // road
  B(-60, 90, 0.0, 0.1, -12, -4, mat(0xcfc6b4, 0.95), false, true); // pavement
  B(-4, 32, 0.0, 0.16, -4, 0, mat(0xd8cfbd, 0.95), false, true);
  for (let i = 0; i < 3; i++) B(11 + i * 0.0, 17 - i * 0.0, 0.0, 0.1 - i * 0.03 + 0.02, -1.4 - i * 0.7 + 1.4, 0, mat(0xe6dccb, 0.9)); // steps
  for (let i = 0; i < 12; i++) B(-58 + i * 12, -54 + i * 12, 0.0, 0.03, -21.2, -20.8, mat(0xf2f0e6, 0.9), false, false); // lane marks

  // ---------- shell ----------
  const wall = mat(WALL, 0.92);
  B(0, 12.4, 0, 3.6, -0.3, 0, wall); // front wall, left of the door
  B(15.6, 28, 0, 3.6, -0.3, 0, wall);
  B(12.4, 15.6, 2.7, 3.6, -0.3, 0, wall);
  B(0, 28, 0, 3.6, 22, 22.3, wall); // back
  B(-0.3, 0, 0, 3.6, 0, 22, wall);
  B(28, 28.3, 0, 3.6, 0, 22, wall);
  B(-0.3, 28.3, 3.6, 3.9, -0.3, 22.3, mat(0xe9dfca, 0.95)); // ceiling (also blocks the sun)
  B(0, 28, 0, 0.05, 0, 22, mat(0xcdbfa6, 0.85), false, true); // floor
  B(2, 26, 0.051, 0.06, 1.5, 21, mat(0xb9473d, 0.95), false, true); // long carpet runner
  B(0, 28, 0.0, 1.0, 21.9, 22, mat(TEAL, 0.9), false, false); // wainscot
  // windows in the side walls (bright panes)
  for (const z of [4, 9, 14]) {
    B(27.95, 28, 1.2, 2.7, z - 1, z + 1, glow(0xbfe3ff, 0.9), false, false);
    B(27.9, 27.96, 0.95, 1.2, z - 1.15, z + 1.15, mat(WOOD, 0.7), false, false);
  }
  for (const z of [4, 9, 14]) B(0, 0.05, 1.2, 2.7, z - 1, z + 1, glow(0xbfe3ff, 0.9), false, false);
  // door
  B(12.4, 12.55, 0, 2.7, -0.2, 0.1, mat(0x7a4a32, 0.7));
  B(15.45, 15.6, 0, 2.7, -0.2, 0.1, mat(0x7a4a32, 0.7));
  // the signboard over the door (generic, no emblem or seal)
  const signTex = textTexture('MARRIAGE REGISTRATION OFFICE', 1024, 160, '#2f5d62', '#fff7e0', '800 78px Georgia, serif');
  textures.push(signTex);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 1.4), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 }));
  sign.position.set(rx(14), 3.2, rz(-0.32));
  sign.rotation.y = Math.PI;
  own.add(sign);
  B(8.6, 19.4, 2.4, 4.0, -0.34, -0.3, mat(0x2f5d62, 0.7), false, false);
  // planters and little trees outside
  for (const x of [9.6, 18.4, 3, 25]) {
    B(x - 0.4, x + 0.4, 0, 0.5, -2.2 - 0.4, -2.2 + 0.4, mat(0xc4714f, 0.8));
    ball(own, 0.5, rx(x), 0.95, rz(-2.2), mat(0x4f9a52, 0.9), 1, 1.1, 1);
  }
  for (const x of [-14, 40, 62]) {
    cyl(own, 0.25, 2.2, rx(x), 0, rz(-8), mat(0x6b4a30));
    ball(own, 1.8, rx(x), 3.4, rz(-8), mat(0x4e9552, 0.9));
  }

  // ---------- furniture helpers ----------
  const chair = (x: number, z: number, heading: number, color = 0x3f6f9a): void => {
    const g = new THREE.Group();
    g.position.set(rx(x), 0, rz(z));
    g.rotation.y = heading; // heading 0 faces +z
    const c = mat(color, 0.7);
    box(g, -0.28, 0.28, 0.4, 0.46, -0.28, 0.28, c);
    box(g, -0.28, 0.28, 0.46, 0.95, -0.32, -0.26, c);
    for (const [dx, dz] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]] as Array<[number, number]>) box(g, dx - 0.025, dx + 0.025, 0, 0.4, dz - 0.025, dz + 0.025, mat(0x3a3a40, 0.5));
    own.add(g);
  };
  const desk = (x0: number, x1: number, z0: number, z1: number, color = WOOD): void => {
    B(x0, x1, 0.72, 0.78, z0, z1, mat(color, 0.55));
    B(x0 + 0.1, x0 + 0.2, 0, 0.72, z0 + 0.1, z1 - 0.1, mat(DARK_WOOD, 0.7));
    B(x1 - 0.2, x1 - 0.1, 0, 0.72, z0 + 0.1, z1 - 0.1, mat(DARK_WOOD, 0.7));
    B(x0 + 0.2, x1 - 0.2, 0.2, 0.72, z1 - 0.12, z1 - 0.1, mat(DARK_WOOD, 0.7));
  };
  const pen = (x: number, y: number, z: number, color: number): void => {
    const p = cyl(own, 0.008, 0.15, rx(x), y, rz(z), mat(color, 0.4), false);
    p.rotation.z = Math.PI / 2;
  };

  // ---------- reception ----------
  desk(2.4, 8.2, 3.6, 4.9, 0xb98a5a);
  B(2.4, 8.2, 0.78, 1.15, 4.7, 4.9, mat(0xb98a5a, 0.55));
  const recepTex = textTexture('RECEPTION', 512, 128, '#fff8e6', '#5b3a29', '800 70px Georgia, serif');
  textures.push(recepTex);
  const recep = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.42), new THREE.MeshStandardMaterial({ map: recepTex, roughness: 0.6 }));
  recep.position.set(rx(5.3), 0.95, rz(3.58));
  recep.rotation.y = Math.PI;
  own.add(recep);
  B(3.0, 3.5, 0.78, 0.8, 3.9, 4.3, mat(0xffffff, 0.8), false, false); // sign-in sheet
  pen(3.8, 0.8, 4.1, 0x1b2a6b);
  pen(4.0, 0.8, 4.2, 0xb9473d);
  rbox(own, 0.32, 0.22, 0.04, rx(7.0), 0.92, rz(4.6), mat(0x1d1a22, 0.3), 0.02); // monitor
  B(6.95, 7.05, 0.78, 0.82, 4.45, 4.75, mat(0x3a3a40, 0.5));
  // waiting chairs
  for (let i = 0; i < 4; i++) chair(25.4, 4.2 + i * 0.75, -Math.PI / 2, 0xc46a4a);
  B(24.6, 25.2, 0.0, 0.42, 9.0, 10.2, mat(0x8a5a40, 0.6)); // little table with leaflets
  for (let i = 0; i < 3; i++) B(24.7 + i * 0.12, 24.95 + i * 0.12, 0.42, 0.44, 9.2 + i * 0.3, 9.5 + i * 0.3, mat([0xf49ab0, 0x9fd0c0, 0xf5d68a][i] ?? 0xf49ab0, 0.8), false, false);

  // ---------- registrar's desk, form, chairs ----------
  desk(10.9, 17.1, 16.0, 17.5);
  rbox(own, 0.9, 0.04, 0.5, rx(14), 0.8, rz(16.55), mat(0x3b6a4a, 0.8), 0.01); // desk pad
  const nameTex = textTexture('REGISTRAR', 512, 128, '#2b2430', '#f3d98a', '800 72px Georgia, serif');
  textures.push(nameTex);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.14), new THREE.MeshStandardMaterial({ map: nameTex, roughness: 0.5 }));
  plate.position.set(rx(15.9), 0.89, rz(16.12));
  plate.rotation.set(-0.35, Math.PI, 0);
  own.add(plate);
  B(12.0, 12.35, 0.78, 0.82, 16.8, 17.2, mat(0x2b2d33, 0.4)); // pen stand
  pen(12.1, 0.82, 17.0, 0x1b2a6b);
  pen(12.22, 0.82, 17.05, 0xb9473d);
  pen(12.16, 0.82, 16.92, 0x1b1b1b);
  for (let i = 0; i < 4; i++) B(11.2, 11.95, 0.78 + i * 0.03, 0.8 + i * 0.03, 16.3, 16.85, mat(0xfdfcf6, 0.9), false, false); // paper stack
  B(16.1, 16.7, 0.78, 0.84, 16.3, 16.9, mat(0x9a3b3b, 0.7)); // register book
  // the form on the desk
  const form = new THREE.Group();
  form.position.set(rx(14), 0.825, rz(16.5));
  const formTex = textTexture('MARRIAGE REGISTRATION CERTIFICATE', 512, 360, '#fffaf0', '#5a2b44', '700 30px Georgia, serif');
  textures.push(formTex);
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.44), new THREE.MeshStandardMaterial({ map: formTex, roughness: 0.8 }));
  paper.rotation.x = -Math.PI / 2;
  paper.rotation.z = Math.PI;
  form.add(paper);
  form.visible = false;
  own.add(form);
  chair(14, 18.3, Math.PI, 0x7a3b4a); // registrar's chair (faces -z)
  const couple = [
    { x: 12.7, z: 14.1 },
    { x: 15.3, z: 14.1 },
  ];
  for (const c of couple) chair(c.x, c.z, 0, 0xb9473d);
  // two blocks of chairs with a clear central aisle (x 13..15): Dudu's family on the left, Bubu's on the right
  const family: Array<{ x: number; z: number }> = [];
  for (const x of [9.0, 10.8, 12.6, 15.4, 17.2, 19.0]) {
    family.push({ x, z: 11.8 });
    chair(x, 11.8, 0, 0x3f6f9a);
  }
  for (const x of [9.9, 11.7, 16.3, 18.1]) chair(x, 10.3, 0, 0x3f6f9a);
  // filing cabinets, shelves of registers and a notice board
  for (const x of [3, 5.2]) {
    B(x - 0.5, x + 0.5, 0, 1.6, 20.5, 21.6, mat(0x7d8691, 0.5));
    for (let i = 0; i < 3; i++) B(x - 0.45, x + 0.45, 0.2 + i * 0.5, 0.65 + i * 0.5, 20.45, 20.5, mat(0x69727c, 0.5), false, false);
  }
  B(21, 26.5, 0, 2.6, 21.2, 21.9, mat(DARK_WOOD, 0.7));
  for (let r = 0; r < 5; r++) for (let c = 0; c < 14; c++) B(21.1 + c * 0.38, 21.1 + c * 0.38 + 0.32, 0.15 + r * 0.5, 0.6 + r * 0.5, 21.1, 21.2, mat([0x9a3b3b, 0x3f6f9a, 0x3b6a4a, 0xb98a5a][(r + c) % 4] ?? 0x9a3b3b, 0.8), false, false);
  const boardTex = textTexture('NOTICES', 512, 320, '#c9a46a', '#3a2a24', '700 52px Georgia, serif');
  textures.push(boardTex);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.25), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.8 }));
  board.position.set(rx(7), 1.8, rz(21.85));
  board.rotation.y = Math.PI;
  own.add(board);
  for (let i = 0; i < 5; i++) B(6.2 + i * 0.35, 6.5 + i * 0.35, 1.6 + (i % 2) * 0.2, 1.9 + (i % 2) * 0.2, 21.8, 21.82, mat([0xfdfcf6, 0xf9e8a8, 0xe9c9d4][i % 3] ?? 0xfdfcf6, 0.9), false, false);
  // wall clock, plants, water dispenser
  cyl(own, 0.3, 0.05, rx(14), 3.0, rz(21.85), mat(0xfff8e6, 0.5), false).rotation.x = Math.PI / 2;
  const hands = box(own, rx(14) - 0.02, rx(14) + 0.02, 3.0, 3.22, rz(21.8), rz(21.84), mat(0x222222, 0.5), false, false);
  hands.position.y = 3.31;
  for (const [x, z] of [[1.0, 1.0], [27, 1.0], [1.0, 20.5], [27, 20.5], [20, 1.0]] as Array<[number, number]>) {
    B(x - 0.3, x + 0.3, 0, 0.45, z - 0.3, z + 0.3, mat(0xc4714f, 0.8));
    for (let i = 0; i < 5; i++) ball(own, 0.28, rx(x) + Math.sin(i * 1.3) * 0.2, 0.8 + (i % 3) * 0.18, rz(z) + Math.cos(i * 1.3) * 0.2, mat(0x4f9a52, 0.9));
  }
  B(1.0, 1.55, 0, 1.15, 12.0, 12.55, mat(0xdfe8ee, 0.5));
  ball(own, 0.17, rx(1.28), 1.32, rz(12.28), glow(0x9fd8ff, 0.5));
  // a framed flower garland above the registrar (no national emblem, no seal)
  B(12.3, 15.7, 2.45, 2.55, 21.78, 21.9, mat(0xe0b88a, 0.7), false, false);
  for (let i = 0; i < 12; i++) ball(own, 0.12, rx(12.4 + i * 0.28), 2.38 + (i % 2) * 0.05, rz(21.75), mat([0xffa63a, 0xff6fa5, 0xfff2b0][i % 3] ?? 0xffa63a, 0.6));

  // ---------- lights ----------
  const lights: THREE.PointLight[] = [];
  const lampSpots: Array<[number, number]> = [[7, 6], [21, 6], [10, 14], [18, 14]];
  for (const [x, z] of lampSpots) {
    const l = new THREE.PointLight(0xffe2b8, 9, 15, 1.6);
    l.position.set(rx(x), 3.2, rz(z));
    l.visible = false;
    group.add(l);
    lights.push(l);
    ball(own, 0.22, rx(x), 3.5, rz(z), glow(0xffe8c0, 1.6), 1, 0.5, 1);
  }

  // ---------- the certificate Dudu carries home ----------
  const certificate = new THREE.Group();
  const certTex = textTexture('MARRIAGE CERTIFICATE', 512, 360, '#fffaf0', '#5a2b44', '700 34px Georgia, serif');
  textures.push(certTex);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.24), new THREE.MeshStandardMaterial({ map: certTex, roughness: 0.8, side: THREE.DoubleSide }));
  certificate.add(sheet);
  const ribbon = box(certificate, -0.17, 0.17, -0.012, 0.012, -0.012, 0.012, mat(0xd8405f, 0.6), false, false);
  ribbon.position.y = -0.07;
  certificate.visible = false;
  scene.add(certificate);

  const base = lights.map((l) => l.intensity);
  return {
    group,
    lights,
    form,
    certificate,
    seats: { couple, family, registrar: { x: 14, z: 18.3 }, clerk: { x: 5.3, z: 5.4 } },
    setLook(warm: number): void {
      lights.forEach((l, i) => {
        l.intensity = (base[i] ?? 9) * warm;
      });
    },
    update(): void {
      // the office is calm; nothing animates by itself
    },
    dispose(): void {
      group.removeFromParent();
      certificate.removeFromParent();
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry && m.geometry.type === 'PlaneGeometry') m.geometry.dispose();
      });
      for (const t of textures) t.dispose();
    },
  };
}
