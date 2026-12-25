import * as THREE from 'three';
import { BearSpec } from './characters';
import { box, ball, cyl, glow, mat, rbox } from './world';

/** The showroom sits far from every other scene (outdoor-lit: x/z chosen so the engine treats it as open air and it keeps its own lights). */
export const SHOWROOM_Z = 1900;

export interface Showroom {
  group: THREE.Group;
  /** World-space spots. */
  spots: {
    door: THREE.Vector3;
    inside: THREE.Vector3;
    platform: THREE.Vector3;
    carBay: THREE.Vector3;
    sales: THREE.Vector3;
  };
  lights: THREE.PointLight[];
  setSpin(on: boolean): void;
  platform: THREE.Group;
  update(dt: number): void;
  dispose(): void;
}

export const SALES_SPEC: BearSpec = {
  fur: 0x8f7c6a,
  muzzle: 0xe2d2bd,
  inner: 0xb9a58f,
  nose: 0x2a1f19,
  hoodie: 0x2d5aa0,
  cuff: 0xf2f2f2,
  pants: 0x24262e,
  shoes: 0x1d1d20,
  pack: 0x2a2a30,
  bow: false,
  scale: 0.84,
  extras: ['glasses'],
};

export const BUYER_SPEC: BearSpec = {
  fur: 0x6d5a4a,
  muzzle: 0xd9bf9e,
  inner: 0xa58468,
  nose: 0x1d140f,
  hoodie: 0x3a7a5a,
  cuff: 0x6d5a4a,
  pants: 0x2b2f3a,
  shoes: 0xe8e8e8,
  pack: 0x2a2a30,
  bow: false,
  scale: 0.84,
};

/** A small car-key fob. */
export function makeKey(): THREE.Group {
  const g = new THREE.Group();
  rbox(g, 0.12, 0.03, 0.06, 0, 0, 0, mat(0x15151a, 0.4), 0.012);
  box(g, -0.025, 0.025, 0.016, 0.02, -0.015, 0.015, glow(0x6fb3ff, 1.2), false, false);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 6, 14), mat(0xc4c9d1, 0.3));
  ring.position.set(-0.075, 0, 0);
  g.add(ring);
  return g;
}

export function createShowroom(scene: THREE.Scene): Showroom {
  const root = new THREE.Group();
  root.name = 'showroom';
  root.position.set(0, 0, SHOWROOM_Z);
  scene.add(root);
  const disposables: Array<{ dispose(): void }> = [];
  const W = 34;
  const D = 30;
  const H = 6.4;

  // polished floor with a soft reflection-like sheen
  const floorTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = '#e9e7e2';
      g.fillRect(0, 0, 256, 256);
      g.strokeStyle = 'rgba(160,160,165,0.55)';
      g.lineWidth = 2;
      g.strokeRect(1, 1, 254, 254);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(W / 3, D / 3);
    t.colorSpace = THREE.SRGBColorSpace;
    disposables.push(t);
    return t;
  })();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.18, metalness: 0.1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0);
  floor.receiveShadow = true;
  root.add(floor);
  disposables.push(floor.geometry);
  // forecourt outside the glass
  const pave = new THREE.Mesh(new THREE.PlaneGeometry(W + 30, 30), mat(0xa9a59d, 1));
  pave.rotation.x = -Math.PI / 2;
  pave.position.set(0, -0.01, D / 2 + 15);
  pave.receiveShadow = true;
  root.add(pave);
  disposables.push(pave.geometry);

  // ceiling with LED strips
  box(root, -W / 2, W / 2, H, H + 0.2, -D / 2, D / 2, mat(0xf4f3ef, 0.9), false, false);
  for (let i = -3; i <= 3; i++) box(root, -W / 2 + 2, W / 2 - 2, H - 0.05, H, i * 4 - 0.15, i * 4 + 0.15, glow(0xfff3d6, 2.2), false, false);

  // walls: dark feature wall at the back, glass front and sides in thin frames
  box(root, -W / 2, W / 2, 0, H, -D / 2 - 0.3, -D / 2, mat(0x24262e, 0.7));
  box(root, -W / 2 - 0.3, -W / 2, 0, H, -D / 2, D / 2, mat(0xe8e6df, 0.8));
  box(root, W / 2, W / 2 + 0.3, 0, H, -D / 2, D / 2, mat(0xe8e6df, 0.8));
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xbfd8e8, roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false });
  disposables.push(glassMat);
  const frame = mat(0x2a2c33, 0.5);
  for (let i = -8; i <= 8; i++) box(root, i * 2 - 0.05, i * 2 + 0.05, 0, H, D / 2 - 0.05, D / 2 + 0.05, frame);
  box(root, -W / 2, W / 2, 0, 0.12, D / 2 - 0.05, D / 2 + 0.05, frame);
  box(root, -W / 2, W / 2, H - 0.12, H, D / 2 - 0.05, D / 2 + 0.05, frame);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(W, H), glassMat);
  pane.position.set(0, H / 2, D / 2);
  root.add(pane);
  disposables.push(pane.geometry);
  // entrance: a gap in the middle, framed by a canopy
  box(root, -3.2, 3.2, H - 0.6, H, D / 2 - 0.3, D / 2 + 1.5, mat(0xd9302c, 0.5));
  // brand wall: Mahindra wordmark, spelled out in lit letters
  const wordTex = (() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 192;
    const g = c.getContext('2d');
    if (g) {
      g.clearRect(0, 0, 1024, 192);
      g.fillStyle = '#ffffff';
      g.font = '700 120px Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('M A H I N D R A', 512, 100);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    disposables.push(t);
    return t;
  })();
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.9), new THREE.MeshStandardMaterial({ map: wordTex, emissiveMap: wordTex, emissive: 0xffffff, emissiveIntensity: 1.1, transparent: true }));
  sign.position.set(0, 4.6, -D / 2 + 0.05);
  root.add(sign);
  disposables.push(sign.geometry);
  // red accent strip on the brand wall
  box(root, -W / 2, W / 2, 1.2, 1.32, -D / 2 + 0.02, -D / 2 + 0.06, glow(0xe0302b, 1.4), false, false);

  // display platform (turntable)
  const platform = new THREE.Group();
  platform.position.set(0, 0, -4);
  root.add(platform);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.5, 0.28, 48), mat(0xf6f6f4, 0.25));
  top.position.y = 0.14;
  top.receiveShadow = true;
  platform.add(top);
  disposables.push(top.geometry);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.45, 0.04, 8, 64), glow(0xff3a30, 1.8));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.3;
  platform.add(ring);
  disposables.push(ring.geometry);

  // reception desk, plants, brochures stand
  rbox(root, 5.0, 1.1, 1.4, 11, 0.55, -11, mat(0xf2f0ec, 0.5), 0.08);
  box(root, 8.6, 13.4, 1.12, 1.16, -11.7, -10.3, mat(0x24262e, 0.4));
  for (const [x, z] of [[-14, -10], [14, 8], [-14, 8], [14, -9]] as Array<[number, number]>) {
    cyl(root, 0.4, 0.7, x, 0, z, mat(0xe8e6df, 0.6));
    for (let k = 0; k < 6; k++) ball(root, 0.45, x + Math.cos(k) * 0.3, 1.5 + (k % 3) * 0.3, z + Math.sin(k) * 0.3, mat(0x4aa860, 0.8), 0.8, 1.2, 0.8);
  }
  // seating area
  for (const x of [-12, -9.5]) rbox(root, 1.8, 0.5, 0.9, x, 0.25, 8, mat(0x2a2c33, 0.7), 0.1);
  box(root, -12.8, -9.0, 0.3, 0.38, 6.2, 7.0, mat(0xd8d4cc, 0.5));

  // lights: soft spots around the platform plus the room fill
  const lights: THREE.PointLight[] = [];
  const addLight = (x: number, y: number, z: number, i: number, d: number, c = 0xfff0d8): void => {
    const l = new THREE.PointLight(c, i, d, 1.6);
    l.position.set(x, y, z);
    root.add(l);
    lights.push(l);
  };
  addLight(0, 5.6, -4, 40, 22);
  addLight(-8, 5.4, 2, 26, 22);
  addLight(8, 5.4, 2, 26, 22);
  addLight(-6, 5.4, -12, 20, 18);
  addLight(6, 5.4, -12, 20, 18);
  addLight(0, 4.0, 6, 22, 20, 0xffffff);
  addLight(-5, 2.2, -4, 9, 12, 0xff8a70);
  addLight(5, 2.2, -4, 9, 12, 0xff8a70);

  let spin = false;
  const Wp = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z + SHOWROOM_Z);
  return {
    group: root,
    spots: {
      door: Wp(0, 0, D / 2 + 3),
      inside: Wp(0, 0, 9),
      platform: Wp(0, 0.28, -4),
      carBay: Wp(0, 0.28, -4),
      sales: Wp(6, 0, -3),
    },
    lights,
    platform,
    setSpin(on) {
      spin = on;
    },
    update(dt) {
      if (spin) platform.rotation.y += dt * 0.35;
    },
    dispose() {
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry && !disposables.includes(m.geometry)) m.geometry.dispose();
      });
      for (const d of disposables) d.dispose();
      scene.remove(root);
    },
  };
}
