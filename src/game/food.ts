import * as THREE from 'three';
import { makeCup } from './apartment';
import { ball, cyl, glow, mat, rbox } from './world';

/** Small procedural props for the breakfast: everything is built from rounded primitives, like the rest of the world. */

export function makePlate(color = 0xfffaf5): THREE.Group {
  const g = new THREE.Group();
  cyl(g, 0.14, 0.012, 0, 0, 0, mat(color, 0.35));
  cyl(g, 0.1, 0.012, 0, 0.012, 0, mat(0xf3ece4, 0.4));
  return g;
}

/** A fried egg with a golden yolk, sized to sit on a plate. */
export function makeEgg(): THREE.Group {
  const g = new THREE.Group();
  ball(g, 0.055, 0, 0.012, 0, mat(0xffffff, 0.35), 1.15, 0.22, 1);
  ball(g, 0.026, 0.005, 0.02, 0, mat(0xffb81f, 0.3), 1, 0.7, 1);
  return g;
}

export function makeToast(): THREE.Group {
  const g = new THREE.Group();
  rbox(g, 0.1, 0.018, 0.1, 0, 0.009, 0, mat(0xd9a05a, 0.7), 0.012);
  rbox(g, 0.085, 0.006, 0.085, 0, 0.02, 0, mat(0xf4c978, 0.5), 0.01);
  return g;
}

export function makeStrawberry(): THREE.Group {
  const g = new THREE.Group();
  ball(g, 0.026, 0, 0.026, 0, mat(0xe0293d, 0.4), 1, 1.15, 1);
  ball(g, 0.014, 0, 0.055, 0, mat(0x4f9a3d, 0.7), 1.2, 0.4, 1.2);
  return g;
}

export function makeFruitBowl(): THREE.Group {
  const g = new THREE.Group();
  cyl(g, 0.12, 0.05, 0, 0, 0, mat(0xf6e3cf, 0.5));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const s = makeStrawberry();
    s.position.set(Math.cos(a) * 0.05, 0.05, Math.sin(a) * 0.05);
    g.add(s);
  }
  ball(g, 0.04, 0, 0.1, 0, mat(0xf5a623, 0.5));
  return g;
}

export function makeJuice(): THREE.Group {
  const g = new THREE.Group();
  cyl(g, 0.03, 0.1, 0, 0, 0, new THREE.MeshStandardMaterial({ color: 0xffa21a, roughness: 0.25, transparent: true, opacity: 0.85 }));
  return g;
}

export function makeBasket(): THREE.Group {
  const g = new THREE.Group();
  rbox(g, 0.34, 0.14, 0.24, 0, 0.07, 0, mat(0xc89a5c, 0.85), 0.03);
  const h = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 6, 14, Math.PI), mat(0x9b7040, 0.8));
  h.position.set(0, 0.14, 0);
  g.add(h);
  return g;
}

export function makeMilk(): THREE.Group {
  const g = new THREE.Group();
  rbox(g, 0.075, 0.2, 0.075, 0, 0.1, 0, mat(0xffffff, 0.4), 0.01);
  rbox(g, 0.077, 0.06, 0.077, 0, 0.14, 0, mat(0x4a86c5, 0.5), 0.01);
  return g;
}

export function makeEggCarton(): THREE.Group {
  const g = new THREE.Group();
  rbox(g, 0.2, 0.05, 0.1, 0, 0.025, 0, mat(0xd8c3a0, 0.9), 0.01);
  for (let i = 0; i < 6; i++) ball(g, 0.027, -0.075 + (i % 3) * 0.075, 0.062, i < 3 ? -0.025 : 0.025, mat(0xf3e4d0, 0.5), 1, 1.2, 1);
  return g;
}

export function makeBread(): THREE.Group {
  const g = new THREE.Group();
  rbox(g, 0.24, 0.1, 0.1, 0, 0.05, 0, mat(0xd29a52, 0.8), 0.04);
  return g;
}

export function makeVeg(): THREE.Group {
  const g = new THREE.Group();
  ball(g, 0.05, -0.05, 0.05, 0, mat(0xe0483c, 0.4));
  ball(g, 0.045, 0.04, 0.045, 0.02, mat(0x5fae5a, 0.6));
  rbox(g, 0.03, 0.16, 0.03, 0.1, 0.08, -0.02, mat(0xf08a1c, 0.5), 0.012);
  return g;
}

export interface Pan {
  group: THREE.Group;
  eggs: THREE.Group;
  steam: THREE.Group;
}

export function makePan(): Pan {
  const group = new THREE.Group();
  cyl(group, 0.14, 0.04, 0, 0, 0, mat(0x2b2b30, 0.4));
  cyl(group, 0.115, 0.01, 0, 0.032, 0, mat(0x44444c, 0.5));
  rbox(group, 0.2, 0.025, 0.035, 0.24, 0.03, 0, mat(0x2b2b30, 0.5), 0.01);
  const eggs = new THREE.Group();
  for (const [x, z] of [[-0.04, -0.03], [0.04, 0.04]] as Array<[number, number]>) {
    const e = makeEgg();
    e.position.set(x, 0.04, z);
    eggs.add(e);
  }
  eggs.visible = false;
  group.add(eggs);
  const steam = makeSteam();
  steam.position.y = 0.1;
  group.add(steam);
  return { group, eggs, steam };
}

/** A few pale puffs that rise and fade (animate with `updateSteam`). */
export function makeSteam(): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false });
  for (let i = 0; i < 5; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), m.clone());
    p.userData['phase'] = i / 5;
    p.userData['dx'] = (i % 2 ? 1 : -1) * 0.03;
    g.add(p);
  }
  g.visible = false;
  return g;
}

export function updateSteam(steam: THREE.Group, t: number): void {
  if (!steam.visible) return;
  for (const c of steam.children) {
    const m = c as THREE.Mesh;
    const ph = typeof m.userData['phase'] === 'number' ? (m.userData['phase'] as number) : 0;
    const dx = typeof m.userData['dx'] === 'number' ? (m.userData['dx'] as number) : 0;
    const u = (t * 0.45 + ph) % 1;
    m.position.set(Math.sin(u * 6 + ph * 9) * 0.02 + dx * u, u * 0.28, 0);
    m.scale.setScalar(0.6 + u * 1.4);
    (m.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - u);
  }
}

export interface Kettle {
  group: THREE.Group;
  steam: THREE.Group;
  /** Rotates around the spout axis to pour (0 = upright). */
  tilt(a: number): void;
}

export function makeKettle(): Kettle {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  cyl(body, 0.085, 0.16, 0, 0, 0, mat(0xe8e2dc, 0.3));
  cyl(body, 0.06, 0.03, 0, 0.16, 0, mat(0xe8e2dc, 0.3));
  ball(body, 0.02, 0, 0.2, 0, mat(0xd9708f, 0.4));
  rbox(body, 0.1, 0.02, 0.03, -0.12, 0.13, 0, mat(0xd9708f, 0.5), 0.01).rotation.z = -0.4;
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.1, 8), mat(0xe8e2dc, 0.3));
  spout.rotation.z = 0.9;
  spout.position.set(0.1, 0.12, 0);
  body.add(spout);
  const steam = makeSteam();
  steam.position.set(0.12, 0.2, 0);
  group.add(steam);
  return {
    group,
    steam,
    tilt(a) {
      body.rotation.z = -a;
    },
  };
}

export function makeToaster(): THREE.Group {
  const g = new THREE.Group();
  rbox(g, 0.26, 0.17, 0.15, 0, 0.085, 0, mat(0xb9bec6, 0.25), 0.04);
  box2(g);
  return g;
}

function box2(g: THREE.Group): void {
  rbox(g, 0.18, 0.012, 0.03, 0, 0.17, 0, mat(0x2a2a2e, 0.6), 0.004);
  rbox(g, 0.04, 0.03, 0.02, 0.15, 0.1, 0, mat(0xd9708f, 0.5), 0.01);
}

/** A little wall shelf with a stack of plates and two cups, shown above the kitchen counter. */
export interface CupShelf {
  group: THREE.Group;
  plates: THREE.Group;
  cups: THREE.Group[];
}

export function makeCupShelf(): CupShelf {
  const group = new THREE.Group();
  rbox(group, 1.5, 0.04, 0.3, 0, 0, 0, mat(0xe0b88a, 0.5), 0.015);
  for (const sx of [-0.65, 0.65]) rbox(group, 0.04, 0.2, 0.06, sx, -0.1, -0.1, mat(0xe0b88a, 0.5), 0.01);
  const plates = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const p = makePlate(i ? 0xf6e3cf : 0xfffaf5);
    p.position.set(0, 0.022 + i * 0.026, 0);
    plates.add(p);
  }
  plates.position.set(-0.35, 0, 0);
  group.add(plates);
  const cups: THREE.Group[] = [];
  for (let i = 0; i < 2; i++) {
    const c = makeCup(false);
    c.position.set(0.25 + i * 0.22, 0.02, 0);
    group.add(c);
    cups.push(c);
  }
  void glow;
  return { group, plates, cups };
}

/** A plate of pasta with sauce and basil, for dinner. */
export function makePasta(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ball(g, 0.04, Math.cos(a) * 0.035, 0.03, Math.sin(a) * 0.035, mat(0xf2d27a, 0.6), 1, 0.7, 1);
  }
  ball(g, 0.045, 0, 0.055, 0, mat(0xd8452f, 0.5), 1, 0.6, 1);
  ball(g, 0.014, 0.01, 0.085, 0, mat(0x4f9a3d, 0.7), 1.4, 0.5, 1);
  return g;
}
