import * as THREE from 'three';
import { BearRig, BearSpec } from './characters';
import { ball, box, cyl, glow, mat, rbox } from './world';

/** The temple compound lives far from the other scenes (all positions below are local; the group sits at TEMPLE_Z). */
export const TEMPLE_Z = 1500;

export interface Visitor {
  rig: BearRig;
  baseX: number;
  baseZ: number;
  /** 0 = stands, otherwise walks back and forth along x. */
  range: number;
  speed: number;
  phase: number;
}

export interface Temple {
  group: THREE.Group;
  /** Where the car stops (world coordinates, heading -z). */
  carStop: THREE.Vector3;
  /** Points the family walks to (world coordinates). */
  points: { gateway: THREE.Vector3; courtyard: THREE.Vector3; flowerStall: THREE.Vector3; lampStand: THREE.Vector3; shrine: THREE.Vector3 };
  lights: THREE.PointLight[];
  visitors: Visitor[];
  update(dt: number, t: number): void;
  dispose(): void;
}

const VISITORS: BearSpec[] = [
  { fur: 0x9a6a3c, muzzle: 0xe9c79d, inner: 0xcf9a6b, nose: 0x3b2417, hoodie: 0xe8e2d0, cuff: 0x9a6a3c, pants: 0xf3efe4, shoes: 0xb98b5e, pack: 0x884455, bow: false, scale: 0.8, extras: ['moustache'] },
  { fur: 0xb78552, muzzle: 0xf1d3ab, inner: 0xd9a574, nose: 0x3b2417, hoodie: 0x2f8f6a, cuff: 0xe8b04a, pants: 0x2f8f6a, shoes: 0xe8b04a, pack: 0x3a6a8a, bow: false, scale: 0.77, extras: ['bindi', 'jasmine'] },
  { fur: 0x7e5a3a, muzzle: 0xdcb58a, inner: 0xb98b5e, nose: 0x2a1a10, hoodie: 0xd9702f, cuff: 0x7e5a3a, pants: 0xf3efe4, shoes: 0xb98b5e, pack: 0x6a5a8a, bow: false, scale: 0.84 },
  { fur: 0xc9a27a, muzzle: 0xf2dcc0, inner: 0xe0b894, nose: 0x3b2417, hoodie: 0x5a4aa8, cuff: 0xe8b04a, pants: 0x5a4aa8, shoes: 0xe8b04a, pack: 0xf6d6cf, bow: false, scale: 0.78, extras: ['bindi', 'bun'] },
  { fur: 0x8d6a4a, muzzle: 0xe0be96, inner: 0xc4966a, nose: 0x2a1a10, hoodie: 0xf2e9d0, cuff: 0x8d6a4a, pants: 0xf2e9d0, shoes: 0xb98b5e, pack: 0x884455, bow: false, scale: 0.8, extras: ['glasses'] },
];

export function createTemple(scene: THREE.Scene): Temple {
  const root = new THREE.Group();
  root.name = 'temple';
  root.position.set(0, 0, TEMPLE_Z);
  scene.add(root);
  const disposables: Array<{ dispose(): void }> = [];
  const tex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    if (g) draw(g);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat[0], repeat[1]);
    }
    disposables.push(t);
    return t;
  };

  // ---------- ground ----------
  const stone = tex(256, 256, (g) => {
    g.fillStyle = '#d6c6a8';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(120,100,70,0.35)';
    g.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i, 256);
      g.moveTo(0, i);
      g.lineTo(256, i);
      g.stroke();
    }
  }, [18, 14]);
  const courtyard = new THREE.Mesh(new THREE.PlaneGeometry(90, 70), new THREE.MeshStandardMaterial({ map: stone, roughness: 1 }));
  courtyard.rotation.x = -Math.PI / 2;
  courtyard.position.set(0, 0.0, -20);
  courtyard.receiveShadow = true;
  root.add(courtyard);
  disposables.push(courtyard.geometry);
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(130, 50), mat(0xb7a98f, 1));
  lot.rotation.x = -Math.PI / 2;
  lot.position.set(0, -0.01, 40);
  lot.receiveShadow = true;
  root.add(lot);
  disposables.push(lot.geometry);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(500, 400), mat(0x9ccf86, 1));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, -0.04, -20);
  grass.receiveShadow = true;
  root.add(grass);
  disposables.push(grass.geometry);
  // red-oxide path from the gateway to the shrine
  box(root, -2.6, 2.6, 0.01, 0.03, -34, 2, mat(0xb85a3a, 1), false, true);
  // kolam (rangoli) in front of the gateway
  const kolam = tex(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    g.strokeStyle = '#ffffff';
    g.fillStyle = '#ffffff';
    g.lineWidth = 3;
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
      g.beginPath();
      g.arc(40 + i * 29, 40 + j * 29, 3.2, 0, Math.PI * 2);
      g.fill();
    }
    for (let r = 28; r <= 88; r += 20) {
      g.beginPath();
      for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.05) {
        const rr = r + Math.sin(a * 8) * 8;
        const x = 128 + Math.cos(a) * rr;
        const y = 128 + Math.sin(a) * rr;
        if (a === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.strokeStyle = '#ffb3c8';
    g.beginPath();
    g.arc(128, 128, 14, 0, Math.PI * 2);
    g.stroke();
  });
  const kolamMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshStandardMaterial({ map: kolam, transparent: true, roughness: 1, depthWrite: false }));
  kolamMesh.rotation.x = -Math.PI / 2;
  kolamMesh.position.set(0, 0.045, 3.4);
  root.add(kolamMesh);
  disposables.push(kolamMesh.geometry);

  // ---------- compound wall (the traditional red and white stripes) ----------
  const stripes = tex(128, 64, (g) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 === 0 ? '#c4452c' : '#f6efe2';
      g.fillRect(i * 16, 0, 16, 64);
    }
  }, [14, 1]);
  const wallMat = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.9 });
  disposables.push(wallMat);
  for (const [x0, x1] of [[-48, -9], [9, 48]] as Array<[number, number]>) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 3.4, 0.9), wallMat);
    w.position.set((x0 + x1) / 2, 1.7, 0);
    w.castShadow = true;
    w.receiveShadow = true;
    root.add(w);
    disposables.push(w.geometry);
    box(root, x0, x1, 3.4, 3.65, -0.55, 0.55, mat(0xe9dcc3, 0.9));
  }
  for (const [z0, z1] of [[-48, 0]] as Array<[number, number]>) {
    for (const sx of [-48, 48]) box(root, sx - 0.45, sx + 0.45, 0, 3.4, z0, z1, mat(0xe0d2b6, 0.9));
  }
  box(root, -48, 48, 0, 3.4, -48.5, -47.5, mat(0xe0d2b6, 0.9));

  // ---------- gopuram ----------
  const tierTex = (base: string, band: string): THREE.CanvasTexture =>
    tex(256, 128, (g) => {
      g.fillStyle = base;
      g.fillRect(0, 0, 256, 128);
      g.fillStyle = band;
      g.fillRect(0, 0, 256, 10);
      g.fillRect(0, 118, 256, 10);
      const figs = ['#d94a4a', '#4aa86a', '#e8b04a', '#4a7ad9', '#d94a9a'];
      for (let i = 0; i < 6; i++) {
        const x = 20 + i * 40;
        g.fillStyle = 'rgba(70,30,20,0.55)';
        g.beginPath();
        g.moveTo(x, 108);
        g.lineTo(x, 44);
        g.quadraticCurveTo(x + 16, 18, x + 32, 44);
        g.lineTo(x + 32, 108);
        g.closePath();
        g.fill();
        g.fillStyle = figs[i % figs.length] ?? '#e8b04a';
        g.beginPath();
        g.ellipse(x + 16, 78, 8, 20, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#f6d9a8';
        g.beginPath();
        g.arc(x + 16, 52, 6, 0, Math.PI * 2);
        g.fill();
      }
    });
  const gopuram = new THREE.Group();
  root.add(gopuram);
  const baseW = 17;
  const baseH = 5.4;
  const baseTex = tex(256, 128, (g) => {
    g.fillStyle = '#e6d3b3';
    g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 === 0 ? '#c4452c' : '#f6efe2';
      g.fillRect(i * 32, 0, 32, 128);
    }
    g.fillStyle = 'rgba(80,40,20,0.35)';
    g.fillRect(0, 0, 256, 12);
  });
  const baseMat = new THREE.MeshStandardMaterial({ map: baseTex, roughness: 0.9 });
  disposables.push(baseMat);
  {
    const b = new THREE.Mesh(new THREE.BoxGeometry(baseW, baseH, 7), [mat(0xe0cba5, 0.9), mat(0xe0cba5, 0.9), mat(0xe0cba5, 0.9), mat(0xe0cba5, 0.9), baseMat, baseMat]);
    b.position.set(0, baseH / 2, 0);
    b.castShadow = true;
    b.receiveShadow = true;
    gopuram.add(b);
    disposables.push(b.geometry);
    // the doorway: a dark opening with a carved stone frame, so Dudu and the family can see in
    box(gopuram, -2.4, 2.4, 0, 4.6, -3.6, 3.6, mat(0x2a1a14, 1), false, false);
    box(gopuram, -2.9, -2.4, 0, 4.9, -3.65, 3.65, mat(0xbfa27a, 0.8));
    box(gopuram, 2.4, 2.9, 0, 4.9, -3.65, 3.65, mat(0xbfa27a, 0.8));
    box(gopuram, -2.9, 2.9, 4.6, 5.0, -3.65, 3.65, mat(0xbfa27a, 0.8));
    // lintel carving
    for (let i = -3; i <= 3; i++) ball(gopuram, 0.16, i * 0.7, 4.8, 3.72, mat(0xe8b04a, 0.4));
  }
  const tiers = [14.2, 12.4, 10.8, 9.3, 8.0, 6.8];
  const palette: Array<[string, string]> = [['#e8a06a', '#f5d36b'], ['#d9825b', '#f5d36b'], ['#e9b98a', '#d94a4a'], ['#d9825b', '#f5d36b'], ['#e8a06a', '#4aa86a'], ['#e9b98a', '#f5d36b']];
  let y = baseH;
  tiers.forEach((w, i) => {
    const h = 2.3 - i * 0.12;
    const [bc, bd] = palette[i] ?? ['#e8a06a', '#f5d36b'];
    const t = tierTex(bc, bd);
    const front = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
    disposables.push(front);
    const side = mat(parseInt(bc.slice(1), 16), 0.9);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 0.4), [side, side, side, side, front, front]);
    m.position.set(0, y + h / 2, 0);
    m.castShadow = true;
    m.receiveShadow = true;
    gopuram.add(m);
    disposables.push(m.geometry);
    box(gopuram, -w / 2 - 0.15, w / 2 + 0.15, y + h, y + h + 0.22, -w * 0.2 - 0.18, w * 0.2 + 0.18, mat(0xf0dfb8, 0.8)); // cornice
    // corner pilasters
    for (const sx of [-1, 1]) box(gopuram, sx * (w / 2) - 0.12, sx * (w / 2) + 0.12, y, y + h, w * 0.2, w * 0.2 + 0.2, mat(0xf0dfb8, 0.8));
    y += h + 0.22;
  });
  // barrel-vault crown with golden finials
  {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 6.2, 20, 1, false, 0, Math.PI), mat(0xcf6a43, 0.8));
    crown.rotation.z = Math.PI / 2;
    crown.rotation.y = Math.PI / 2;
    crown.rotation.x = 0;
    crown.position.set(0, y + 0.1, 0);
    crown.castShadow = true;
    gopuram.add(crown);
    disposables.push(crown.geometry);
    const gold = mat(0xe8b04a, 0.3);
    for (let i = -3; i <= 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.9, 12), gold);
      cone.position.set(i * 0.78, y + 2.3, 0);
      gopuram.add(cone);
      disposables.push(cone.geometry);
      ball(gopuram, 0.16, i * 0.78, y + 2.7, 0, gold);
    }
  }
  gopuram.position.set(0, 0, 0);
  // garlands and a bell in the gateway
  const marigold = [mat(0xf59a1f, 0.7), mat(0xffc533, 0.7), mat(0xe8641f, 0.7)];
  const garland = (x0: number, x1: number, y0: number, sag: number, z: number, n: number): void => {
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const x = x0 + (x1 - x0) * u;
      const yy = y0 - sag * Math.sin(u * Math.PI);
      ball(root, 0.14, x, yy, z, marigold[i % 3] ?? marigold[0]!);
    }
  };
  garland(-2.7, 2.7, 4.75, 0.55, 3.8, 26);
  garland(-2.7, 2.7, 4.5, 0.4, 3.9, 26);
  for (const sx of [-2.6, 2.6]) for (let i = 0; i < 12; i++) ball(root, 0.13, sx, 4.7 - i * 0.28, 3.9, marigold[i % 3] ?? marigold[0]!);
  cyl(root, 0.03, 0.5, 0, 4.3, 3.0, mat(0x6a5a3a));
  ball(root, 0.2, 0, 4.2, 3.0, mat(0xe8b04a, 0.3), 1, 1.1, 1);
  // mango-leaf toranam above the door
  for (let i = -9; i <= 9; i++) {
    const leaf = ball(root, 0.12, i * 0.28, 5.2 - Math.abs(i) * 0.02, 3.8, mat(0x3f9a4a, 0.8), 0.7, 1.9, 0.5);
    leaf.rotation.z = Math.PI;
  }

  // ---------- main shrine: mandapam + small vimana tower, flagstaff ----------
  const shrine = new THREE.Group();
  shrine.position.set(0, 0, -30);
  root.add(shrine);
  box(shrine, -9, 9, 0, 0.7, -5, 5, mat(0xd5c3a0, 0.9)); // plinth
  const sandstone = mat(0xe1caa0, 0.85);
  for (let i = -3; i <= 3; i++) for (const zz of [-3.6, 3.6]) {
    cyl(shrine, 0.28, 3.8, i * 2.4, 0.7, zz, sandstone);
    box(shrine, i * 2.4 - 0.4, i * 2.4 + 0.4, 4.4, 4.6, zz - 0.4, zz + 0.4, mat(0xc9a878, 0.8));
  }
  box(shrine, -9, 9, 4.6, 5.1, -4.4, 4.4, mat(0xcf6a43, 0.8));
  box(shrine, -9.2, 9.2, 5.1, 5.35, -4.6, 4.6, mat(0xf0dfb8, 0.8));
  // sanctum: a warm glowing doorway
  box(shrine, -1.6, 1.6, 0.7, 4.0, -4.9, -3.2, mat(0x3b2a20, 1));
  const sanctum = box(shrine, -1.1, 1.1, 0.8, 3.6, -3.25, -3.2, glow(0xffc46b, 2.0), false, false);
  void sanctum;
  // vimana (a small tiered tower with a golden finial)
  let vy = 5.35;
  for (let i = 0; i < 4; i++) {
    const w = 7.4 - i * 1.5;
    box(shrine, -w / 2, w / 2, vy, vy + 1.25, -w / 2 * 0.7, w / 2 * 0.7, mat(i % 2 === 0 ? 0xe8a06a : 0xd9825b, 0.85));
    box(shrine, -w / 2 - 0.12, w / 2 + 0.12, vy + 1.25, vy + 1.42, -w / 2 * 0.7 - 0.12, w / 2 * 0.7 + 0.12, mat(0xf0dfb8, 0.8));
    vy += 1.42;
  }
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1.1, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe8b04a, 0.3));
  cap.position.set(0, vy, 0);
  shrine.add(cap);
  disposables.push(cap.geometry);
  cyl(shrine, 0.08, 1.4, 0, vy + 1.0, 0, mat(0xe8b04a, 0.3));
  ball(shrine, 0.2, 0, vy + 2.5, 0, mat(0xe8b04a, 0.3));
  // golden flagstaff in the courtyard
  cyl(root, 0.18, 7.5, 0, 0.0, -14, mat(0xe0a63c, 0.3));
  ball(root, 0.3, 0, 7.6, -14, mat(0xe0a63c, 0.3));
  cyl(root, 0.5, 0.5, 0, 0, -14, mat(0xcdb58a, 0.9));
  // stone steps up to the mandapam
  for (let i = 0; i < 3; i++) box(root, -4 + i * 0.2, 4 - i * 0.2, i * 0.22, (i + 1) * 0.22, -24.6 + i * -0.5 + 2.2, -24.2 + 2.2, mat(0xd5c3a0, 0.9));

  // ---------- lamps (deepam stands), diyas and flowers ----------
  const lights: THREE.PointLight[] = [];
  const flames: Array<{ m: THREE.Mesh; ph: number }> = [];
  const brass = mat(0xd9a02e, 0.3);
  const flameMat = glow(0xffb84a, 3.2);
  const lampStand = (x: number, z: number, tiers2 = 3): void => {
    cyl(root, 0.22, 0.25, x, 0, z, brass);
    cyl(root, 0.05, 1.5, x, 0.25, z, brass);
    for (let k = 0; k < tiers2; k++) {
      const r = 0.42 - k * 0.1;
      cyl(root, r, 0.06, x, 1.0 + k * 0.28, z, brass);
      for (let a = 0; a < 5; a++) {
        const f = ball(root, 0.045, x + Math.cos((a / 5) * 6.28) * r * 0.8, 1.1 + k * 0.28, z + Math.sin((a / 5) * 6.28) * r * 0.8, flameMat, 1, 1.8, 1);
        flames.push({ m: f, ph: a + k });
      }
    }
    ball(root, 0.06, x, 1.0 + tiers2 * 0.28 + 0.1, z, brass);
    const l = new THREE.PointLight(0xffb866, 7, 8, 1.7);
    l.position.set(x, 1.5, z);
    root.add(l);
    lights.push(l);
  };
  lampStand(-4.4, 5.2);
  lampStand(4.4, 5.2);
  lampStand(-3.0, -22.5, 4);
  lampStand(3.0, -22.5, 4);
  // a row of small oil lamps on the steps and along the path
  for (let i = 0; i < 14; i++) {
    const x = (i % 7 - 3) * 0.7;
    const z = i < 7 ? 8.0 : 7.5;
    cyl(root, 0.1, 0.05, x - 1.2 + (i < 7 ? 0 : 0.35), 0.0, z, mat(0xc4663a, 0.9));
    flames.push({ m: ball(root, 0.035, x - 1.2 + (i < 7 ? 0 : 0.35), 0.1, z, flameMat, 1, 1.7, 1), ph: i });
  }
  // flower stall
  const stall = new THREE.Group();
  stall.position.set(-13, 0, 9);
  root.add(stall);
  box(stall, -2.0, 2.0, 0, 0.9, -0.9, 0.9, mat(0xb98b5e, 0.9));
  for (const sx of [-2.0, 2.0]) for (const sz of [-0.9, 0.9]) cyl(stall, 0.06, 2.6, sx, 0, sz, mat(0x7b533a));
  box(stall, -2.3, 2.3, 2.6, 2.75, -1.3, 1.3, mat(0xd9506a, 0.8));
  box(stall, -2.3, 2.3, 2.45, 2.6, -1.3, -1.2, mat(0xf5d36b, 0.8));
  for (let i = 0; i < 12; i++) ball(stall, 0.17, -1.6 + (i % 6) * 0.64, 1.0, i < 6 ? -0.3 : 0.35, marigold[i % 3] ?? marigold[0]!, 1.2, 0.9, 1.2);
  for (let i = 0; i < 7; i++) for (let k = 0; k < 9; k++) ball(stall, 0.07, -1.8 + i * 0.6, 2.4 - k * 0.14, 1.2, k % 2 ? mat(0xffffff, 0.7) : marigold[i % 3] ?? marigold[0]!);
  // flower baskets near the gateway
  for (const sx of [-6.2, 6.2]) {
    cyl(root, 0.45, 0.5, sx, 0, 6.5, mat(0xb98b5e, 0.9));
    for (let i = 0; i < 9; i++) ball(root, 0.17, sx + Math.cos(i * 0.7) * 0.28, 0.6 + (i % 3) * 0.06, 6.5 + Math.sin(i * 0.7) * 0.28, marigold[i % 3] ?? marigold[0]!);
  }
  // trees: coconut palms and banana plants
  const trunk = mat(0x8a6a48, 0.9);
  const frond = mat(0x3f9a4a, 0.8);
  const palm = (x: number, z: number, h: number): void => {
    cyl(root, 0.22, h, x, 0, z, trunk);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const f = ball(root, 0.5, x + Math.cos(a) * 1.1, h + 0.1, z + Math.sin(a) * 1.1, frond, 3.0, 0.12, 0.8);
      f.rotation.y = -a;
      f.rotation.z = -0.3;
    }
    ball(root, 0.2, x, h - 0.2, z, mat(0x6a8a3a, 0.8));
  };
  for (let i = 0; i < 7; i++) {
    palm(-52 - 0, 24 - i * 14, 8 + (i % 3));
    palm(52, 24 - i * 14, 8 + ((i + 1) % 3));
  }
  for (let i = 0; i < 5; i++) {
    palm(-30 + i * 15, 52, 7.5 + (i % 2));
    palm(-24 + i * 15, -52, 8);
  }
  for (const [x, z] of [[-20, -8], [20, -8], [-26, -30], [26, -30]] as Array<[number, number]>) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.28;
      const lf = ball(root, 0.6, x + Math.cos(a) * 0.6, 1.5, z + Math.sin(a) * 0.6, frond, 0.4, 2.2, 1.5);
      lf.rotation.y = -a;
      lf.rotation.z = Math.cos(a) * 0.4;
    }
  }
  // stone benches
  for (const sx of [-14, 14]) box(root, sx - 1.5, sx + 1.5, 0, 0.5, -10.4, -9.6, mat(0xcdbfa6, 0.9));

  // ---------- other visitors ----------
  const visitors: Visitor[] = [];
  const addVisitor = (i: number, x: number, z: number, heading: number, range: number, speed: number): void => {
    const rig = new BearRig(VISITORS[i % VISITORS.length] ?? VISITORS[0]!, 'Visitor');
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = heading;
    rig.setExpression(i % 2 === 0 ? 'content' : 'happy');
    root.add(rig.root);
    visitors.push({ rig, baseX: x, baseZ: z, range, speed, phase: i * 1.7 });
  };
  addVisitor(0, -9, -8, Math.PI, 0, 0);
  addVisitor(1, 11, -12, Math.PI, 6, 0.5);
  addVisitor(2, -13, -2, Math.PI / 2, 0, 0);
  addVisitor(3, -12, 6, Math.PI / 2, 0, 0); // at the flower stall
  addVisitor(4, 8, -20, Math.PI, 4, 0.4);
  addVisitor(1, -7, -26, Math.PI, 0, 0);
  addVisitor(3, 6.5, -27, Math.PI, 0, 0);
  for (const v of visitors) {
    if (v.range === 0 && v.baseZ < -24) v.rig.mode = 'pray';
  }

  const W = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z + TEMPLE_Z);
  const flickerLights = lights.map((l) => l.intensity);
  return {
    group: root,
    carStop: W(2.0, 0, 33),
    points: {
      gateway: W(0, 0, 2),
      courtyard: W(0, 0, -11),
      flowerStall: W(-10.8, 0, 8.4),
      lampStand: W(-2.6, 0, 6.4),
      shrine: W(0, 0, -24),
    },
    lights,
    visitors,
    update(dt, t) {
      for (const f of flames) {
        const s = 1 + Math.sin(t * 11 + f.ph * 2.3) * 0.16 + Math.sin(t * 17 + f.ph) * 0.08;
        f.m.scale.y = 0.045 * 1.8 * s;
      }
      lights.forEach((l, i) => (l.intensity = (flickerLights[i] ?? 7) * (0.92 + Math.sin(t * 9 + i * 2) * 0.05 + Math.sin(t * 23 + i) * 0.03)));
      for (const v of visitors) {
        if (v.range > 0) {
          const ph = t * v.speed + v.phase;
          const x = v.baseX + Math.sin(ph / (v.range * 0.4)) * v.range;
          const vx = Math.cos(ph / (v.range * 0.4)) * v.speed / (v.range * 0.4) * v.range;
          v.rig.root.position.x = x;
          v.rig.root.rotation.y = vx > 0 ? Math.PI / 2 : -Math.PI / 2;
          v.rig.speed = Math.min(1.1, Math.abs(vx));
        } else v.rig.speed = 0;
        v.rig.update(dt);
      }
    },
    dispose() {
      for (const v of visitors) {
        v.rig.root.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
        });
      }
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry && !disposables.includes(m.geometry)) m.geometry.dispose();
      });
      for (const d of disposables) d.dispose();
      scene.remove(root);
    },
  };
}

void rbox;
