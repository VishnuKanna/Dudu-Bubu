import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Black Mahindra XUV 3XO, built procedurally (no 3D model of the car was available in the project or the sandbox).
 * It is a stylised low-poly interpretation that follows the real car's layout: closed grille with the Twin Peaks badge, C-shaped
 * LED day-time lights, wide lower air intake with silver skid plate, black arch cladding, floating black roof with rails and shark fin,
 * connected tail-lamp bar, centred Twin Peaks badge, "MAHINDRA" wordmark and "XUV 3XO" lettering on the tailgate.
 * Forward is +x; the right-hand-drive driver sits on +z. The shell is scaled by CAR.K so the 1.85 m tall bears fit inside.
 */
export const CAR = {
  K: 1.3,
  /** Final-scale seat positions (x forward, z right) and the seat-cushion height. */
  seatY: 0.46 * 1.3,
  wheelR: 0.36 * 1.3,
  length: 4.1 * 1.3,
  width: 1.86 * 1.3,
};

export type SeatId = 'driver' | 'front' | 'rearL' | 'rearM' | 'rearR';
export type DoorId = 'fl' | 'fr' | 'rl' | 'rr';

/** Seat reference points in the car's own (final-scale) space. */
export const SEATS: Record<SeatId, { x: number; z: number }> = {
  driver: { x: -0.02 * 1.3, z: 0.42 * 1.3 },
  front: { x: -0.02 * 1.3, z: -0.42 * 1.3 },
  rearL: { x: -0.98 * 1.3, z: -0.62 * 1.3 },
  rearM: { x: -0.98 * 1.3, z: 0 },
  rearR: { x: -0.98 * 1.3, z: 0.62 * 1.3 },
};

/** Where a passenger stands to climb into a seat (outside the door, final scale, car space). */
export const DOOR_STAND: Record<DoorId, { x: number; z: number }> = {
  fl: { x: 0.3 * 1.3, z: -1.75 },
  fr: { x: 0.3 * 1.3, z: 1.75 },
  rl: { x: -0.85 * 1.3, z: -1.75 },
  rr: { x: -0.85 * 1.3, z: 1.75 },
};

export interface Xuv3xo {
  /** Origin on the ground at the middle of the car (final scale); riders are parented here. */
  group: THREE.Group;
  /** Everything that moves with the suspension. */
  shell: THREE.Group;
  steeringWheel: THREE.Group;
  /** Badges, exposed so the shots (and the tests) can aim at them. */
  badges: { frontLogo: THREE.Mesh; rearLogo: THREE.Mesh; rearModel: THREE.Mesh; rearWordmark: THREE.Mesh };
  doors: Record<DoorId, THREE.Group>;
  setDoor(id: DoorId, open: number): void;
  /** Tailgate: 0 = closed, 1 = fully open. The cargo area (luggage) is only visible while it is open. */
  setBoot(open: number): void;
  readonly boot: { open: number; cargo: THREE.Group };
  setHeadlights(on: boolean): void;
  setBrake(on: boolean): void;
  /** Advances wheel spin and suspension. steer in -1..1 (positive = right), speed in m/s along +x. */
  update(dt: number, speed: number, steer: number, accel: number): void;
  readonly wheelAngle: { front: number };
  dispose(): void;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, own: THREE.Texture[]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  own.push(t);
  return t;
}

/** Mahindra "Twin Peaks" badge, redrawn as two slanted peaks in brushed silver on a black oval (an approximation, not the official artwork). */
function drawTwinPeaks(g: CanvasRenderingContext2D, w: number, h: number, bg: boolean): void {
  g.clearRect(0, 0, w, h);
  if (bg) {
    g.fillStyle = '#0b0b0e';
    g.beginPath();
    g.ellipse(w / 2, h / 2, w * 0.48, h * 0.46, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#c9ced6';
    g.lineWidth = w * 0.025;
    g.stroke();
  }
  const grad = g.createLinearGradient(0, h * 0.15, 0, h * 0.85);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.5, '#b9c0ca');
  grad.addColorStop(1, '#eef1f5');
  g.fillStyle = grad;
  const peak = (cx: number, dir: number): void => {
    g.beginPath();
    g.moveTo(cx - dir * w * 0.17, h * 0.78);
    g.quadraticCurveTo(cx - dir * w * 0.05, h * 0.5, cx + dir * w * 0.03, h * 0.2);
    g.quadraticCurveTo(cx + dir * w * 0.1, h * 0.5, cx + dir * w * 0.16, h * 0.78);
    g.quadraticCurveTo(cx + dir * w * 0.05, h * 0.62, cx - dir * w * 0.17, h * 0.78);
    g.closePath();
    g.fill();
  };
  peak(w * 0.36, 1);
  peak(w * 0.64, -1);
}

/** A small procedural sky/horizon/ground cube so the gloss paint has something to reflect (no external image needed). */
function makeEnvCube(own: THREE.Texture[]): THREE.CubeTexture {
  const faces: HTMLCanvasElement[] = [];
  const mk = (draw: (g: CanvasRenderingContext2D, s: number) => void): HTMLCanvasElement => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    if (g) draw(g, 128);
    return c;
  };
  const side = (soft: boolean) =>
    mk((g, s) => {
      const gr = g.createLinearGradient(0, 0, 0, s);
      gr.addColorStop(0, '#7fb2e0');
      gr.addColorStop(0.48, '#e9f2fb');
      gr.addColorStop(0.5, '#9a9fa8');
      gr.addColorStop(1, '#5d6068');
      g.fillStyle = gr;
      g.fillRect(0, 0, s, s);
      if (soft) {
        g.fillStyle = 'rgba(255,255,255,0.95)';
        g.fillRect(s * 0.15, s * 0.12, s * 0.7, s * 0.2);
      }
    });
  const top = mk((g, s) => {
    g.fillStyle = '#9cc7ee';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#ffffff';
    g.fillRect(s * 0.25, s * 0.25, s * 0.5, s * 0.5);
  });
  const bottom = mk((g, s) => {
    g.fillStyle = '#585b62';
    g.fillRect(0, 0, s, s);
  });
  // order: +x, -x, +y, -y, +z, -z
  faces.push(side(false), side(true), top, bottom, side(true), side(false));
  const t = new THREE.CubeTexture(faces);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  own.push(t);
  return t;
}

export function createXuv3xo(): Xuv3xo {
  const own: THREE.Texture[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const M = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const group = new THREE.Group();
  group.name = 'XUV 3XO';
  const shell = new THREE.Group();
  shell.scale.setScalar(CAR.K);
  group.add(shell);

  const env = makeEnvCube(own);
  const paint = M(new THREE.MeshPhysicalMaterial({ color: 0x030405, roughness: 0.16, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04, envMap: env, envMapIntensity: 0.42 }));
  const black = M(new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.55, metalness: 0.1 }));
  const trim = M(new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.8 }));
  const silver = M(new THREE.MeshStandardMaterial({ color: 0xc4c9d1, roughness: 0.28, metalness: 0.85, envMap: env }));
  const glass = M(new THREE.MeshPhysicalMaterial({ color: 0x16222b, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.34, depthWrite: false, envMap: env, envMapIntensity: 0.9 }));
  const tyre = M(new THREE.MeshStandardMaterial({ color: 0x151518, roughness: 0.92 }));
  const seatM = M(new THREE.MeshStandardMaterial({ color: 0x1d1d22, roughness: 0.8 }));
  const accent = M(new THREE.MeshStandardMaterial({ color: 0xc28a4a, roughness: 0.7 }));
  const dashM = M(new THREE.MeshStandardMaterial({ color: 0x24252b, roughness: 0.75 }));
  const lampOff = new THREE.MeshStandardMaterial({ color: 0xdfe8f2, emissive: 0xcfe6ff, emissiveIntensity: 0.55, roughness: 0.2 });
  const drlMat = M(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdff1ff, emissiveIntensity: 2.2, roughness: 0.3 }));
  const tailMat = M(new THREE.MeshStandardMaterial({ color: 0x5a0508, emissive: 0xff1020, emissiveIntensity: 0.9, roughness: 0.3 }));
  mats.push(lampOff);

  const add = <T extends THREE.Object3D>(parent: THREE.Object3D, o: T, x: number, y: number, z: number): T => {
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const rb = (w: number, h: number, d: number, m: THREE.Material, r = 0.03): THREE.Mesh => {
    const me = new THREE.Mesh(track(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) / 2 - 0.001))), m);
    me.castShadow = true;
    me.receiveShadow = true;
    return me;
  };

  // ---------- lower body: an open-sided tub (floor, front block, rear block); the doors close the sides ----------
  {
    const s = new THREE.Shape();
    const P: Array<[number, number]> = [
      [-1.95, 0.28],
      [1.95, 0.28],
      [2.04, 0.4],
      [2.06, 0.62],
      [2.0, 0.84],
      [1.85, 0.96],
      [1.0, 1.04],
      [0.82, 1.04],
      [0.82, 0.32],
      [-1.58, 0.32],
      [-1.58, 1.06],
      [-1.9, 1.08],
      [-2.0, 0.98],
      [-2.06, 0.62],
      [-2.02, 0.4],
    ];
    s.moveTo(P[0]![0], P[0]![1]);
    for (const [x, y] of P.slice(1)) s.lineTo(x, y);
    s.closePath();
    const g = track(new THREE.ExtrudeGeometry(s, { depth: 1.74, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelOffset: -0.06, bevelSegments: 3, curveSegments: 8 }));
    g.translate(0, 0, -0.87);
    const body = new THREE.Mesh(g, paint);
    body.castShadow = true;
    body.receiveShadow = true;
    shell.add(body);
  }
  // floor mat
  add(shell, rb(2.3, 0.02, 1.6, M(new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 1 })), 0.005), -0.38, 0.335, 0);
  // black sill / arch cladding
  for (const sz of [-1, 1]) {
    const sill = rb(2.5, 0.12, 0.05, trim, 0.02);
    add(shell, sill, 0.0, 0.34, sz * 0.955);
  }

  // ---------- wheels ----------
  const R = 0.36;
  const wheels: Array<{ pivot: THREE.Group; spin: THREE.Group; front: boolean }> = [];
  const diamond = M(new THREE.MeshStandardMaterial({ color: 0x8e949d, roughness: 0.25, metalness: 0.9 }));
  const makeWheel = (x: number, z: number, front: boolean): void => {
    const pivot = new THREE.Group();
    pivot.position.set(x, R, z);
    const spin = new THREE.Group();
    pivot.add(spin);
    const t = new THREE.Mesh(track(new THREE.CylinderGeometry(R, R, 0.24, 28)), tyre);
    t.rotation.x = Math.PI / 2;
    t.castShadow = true;
    spin.add(t);
    const rim = new THREE.Mesh(track(new THREE.CylinderGeometry(R * 0.68, R * 0.68, 0.25, 24)), silver);
    rim.rotation.x = Math.PI / 2;
    spin.add(rim);
    const dish = new THREE.Mesh(track(new THREE.CylinderGeometry(R * 0.5, R * 0.5, 0.262, 20)), diamond);
    dish.rotation.x = Math.PI / 2;
    spin.add(dish);
    // five double spokes
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      for (const off of [-0.022, 0.022]) {
        const sp = new THREE.Mesh(track(new THREE.BoxGeometry(R * 0.62, 0.035, 0.263)), M(new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.3, metalness: 0.8 })));
        sp.position.set(Math.cos(a + off) * R * 0.36, Math.sin(a + off) * R * 0.36, 0);
        sp.rotation.z = a + off;
        spin.add(sp);
      }
    }
    const cap = new THREE.Mesh(track(new THREE.CylinderGeometry(R * 0.12, R * 0.12, 0.27, 12)), black);
    cap.rotation.x = Math.PI / 2;
    spin.add(cap);
    // arch cladding ring around the wheel (outer side only)
    const ring = new THREE.Mesh(track(new THREE.RingGeometry(R + 0.015, R + 0.13, 36, 1, 0, Math.PI * 2)), trim);
    ring.position.set(0, 0, Math.sign(z) * 0.088);
    ring.rotation.y = z > 0 ? 0 : Math.PI;
    pivot.add(ring);
    shell.add(pivot);
    wheels.push({ pivot, spin, front });
  };
  makeWheel(1.28, 0.86, true);
  makeWheel(1.28, -0.86, true);
  makeWheel(-1.28, 0.86, false);
  makeWheel(-1.28, -0.86, false);

  // ---------- greenhouse: windscreen, roof, pillars, rear glass ----------
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, m: THREE.Material): THREE.Mesh => {
    const g = track(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
    g.computeVertexNormals();
    const me = new THREE.Mesh(g, m);
    me.castShadow = false;
    return me;
  };
  const v3 = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  // windscreen (bottom edge on the cowl, top edge under the roof)
  shell.add(quad(v3(0.84, 1.05, -0.84), v3(0.84, 1.05, 0.84), v3(0.44, 1.56, 0.76), v3(0.44, 1.56, -0.76), glass));
  shell.add(quad(v3(0.84, 1.05, 0.84), v3(0.84, 1.05, -0.84), v3(0.44, 1.56, -0.76), v3(0.44, 1.56, 0.76), glass));
  // rear glass
  shell.add(quad(v3(-1.9, 1.1, 0.82), v3(-1.9, 1.1, -0.82), v3(-1.62, 1.58, -0.74), v3(-1.62, 1.58, 0.74), glass));
  shell.add(quad(v3(-1.9, 1.1, -0.82), v3(-1.9, 1.1, 0.82), v3(-1.62, 1.58, 0.74), v3(-1.62, 1.58, -0.74), glass));
  // roof slab
  {
    const s = new THREE.Shape();
    s.moveTo(0.5, 1.5);
    s.lineTo(0.42, 1.66);
    s.lineTo(-1.2, 1.7);
    s.lineTo(-1.6, 1.64);
    s.lineTo(-1.68, 1.5);
    s.lineTo(-1.2, 1.6);
    s.lineTo(0.4, 1.56);
    s.closePath();
    const g = track(new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelOffset: -0.05, bevelSegments: 2 }));
    g.translate(0, 0, -0.75);
    const roof = new THREE.Mesh(g, paint);
    roof.castShadow = true;
    shell.add(roof);
  }
  // pillars (A, B, C)
  const pillar = (x0: number, y0: number, x1: number, y1: number, z: number, th = 0.07): void => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const p = new THREE.Mesh(track(new THREE.BoxGeometry(th, len, th)), black);
    p.position.set((x0 + x1) / 2, (y0 + y1) / 2, z);
    p.rotation.z = -Math.atan2(x1 - x0, y1 - y0);
    p.castShadow = true;
    shell.add(p);
  };
  for (const sz of [-1, 1]) {
    pillar(0.84, 1.05, 0.46, 1.56, sz * 0.82, 0.08);
    pillar(-0.12, 1.04, -0.12, 1.6, sz * 0.8, 0.06);
    pillar(-1.9, 1.1, -1.64, 1.6, sz * 0.8, 0.09);
    // roof rails
    const rail = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.018, 1.7, 4, 8)), silver);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(-0.55, 1.75, sz * 0.66);
    shell.add(rail);
  }
  // shark fin + roof spoiler
  const fin = new THREE.Mesh(track(new THREE.SphereGeometry(1, 12, 8)), black);
  fin.scale.set(0.1, 0.05, 0.03);
  fin.position.set(-1.25, 1.75, 0);
  shell.add(fin);
  add(shell, rb(0.16, 0.05, 1.3, black, 0.02), -1.7, 1.62, 0);

  // ---------- doors (hinged at their front edge, driver side = +z) ----------
  const doors = {} as Record<DoorId, THREE.Group>;
  const hingeAngle: Record<DoorId, number> = { fl: -1, fr: 1, rl: -1, rr: 1 };
  const makeDoor = (id: DoorId, hingeX: number, backX: number, glassTopFront: number, glassTopBack: number): void => {
    const side = id[1] === 'r' ? 1 : -1;
    const g = new THREE.Group();
    g.position.set(hingeX, 0, side * 0.935);
    const len = hingeX - backX;
    const skin = rb(len, 0.64, 0.05, paint, 0.025);
    add(g, skin, -len / 2, 0.72, 0);
    // window
    const sh = new THREE.Shape();
    sh.moveTo(-0.02, 1.04);
    sh.lineTo(-0.02 - (id[0] === 'f' ? 0.34 : 0.06), glassTopFront);
    sh.lineTo(-len + 0.08, glassTopBack);
    sh.lineTo(-len + 0.02, 1.04);
    sh.closePath();
    const gl = new THREE.Mesh(track(new THREE.ShapeGeometry(sh)), glass);
    add(g, gl, 0, 0, 0.018 * side);
    const gl2 = new THREE.Mesh(gl.geometry, glass);
    gl2.rotation.y = Math.PI;
    add(g, gl2, 0, 0, -0.018 * side);
    // frame line along the glass top + door handle
    const frame = rb(len - 0.08, 0.035, 0.05, black, 0.01);
    add(g, frame, -len / 2, 1.045, 0);
    const handle = rb(0.17, 0.035, 0.035, silver, 0.012);
    add(g, handle, -len + 0.22, 0.98, side * 0.03);
    shell.add(g);
    doors[id] = g;
  };
  makeDoor('fl', 0.78, -0.1, 1.5, 1.52);
  makeDoor('fr', 0.78, -0.1, 1.5, 1.52);
  makeDoor('rl', -0.14, -1.56, 1.52, 1.5);
  makeDoor('rr', -0.14, -1.56, 1.52, 1.5);
  // mirrors
  for (const sz of [-1, 1]) {
    add(shell, rb(0.12, 0.11, 0.2, black, 0.04), 0.66, 1.08, sz * 1.0);
    add(shell, rb(0.03, 0.05, 0.12, M(new THREE.MeshStandardMaterial({ color: 0xff9b1f, emissive: 0xff7a00, emissiveIntensity: 0.4 })), 0.01), 0.62, 1.1, sz * 1.04);
  }

  // ---------- front fascia ----------
  const gridTex = canvasTex(
    256,
    64,
    (g) => {
      g.fillStyle = '#0a0a0d';
      g.fillRect(0, 0, 256, 64);
      for (let y = 4; y < 62; y += 9) for (let x = 6; x < 252; x += 10) {
        g.fillStyle = (x + y) % 20 < 10 ? '#3b3f47' : '#252830';
        g.fillRect(x, y, 7, 6);
      }
    },
    own,
  );
  const grille = new THREE.Mesh(track(new THREE.PlaneGeometry(1.0, 0.26)), M(new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.35, metalness: 0.4 })));
  grille.rotation.y = Math.PI / 2;
  add(shell, grille, 2.075, 0.7, 0);
  add(shell, rb(0.04, 0.3, 1.08, black, 0.02), 2.06, 0.7, 0);
  const logoTexF = canvasTex(256, 200, (g) => drawTwinPeaks(g, 256, 200, true), own);
  const frontLogo = new THREE.Mesh(track(new THREE.PlaneGeometry(0.26, 0.2)), M(new THREE.MeshStandardMaterial({ map: logoTexF, transparent: true, roughness: 0.4, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.28 })));
  frontLogo.rotation.y = Math.PI / 2;
  add(shell, frontLogo, 2.098, 0.71, 0);
  frontLogo.name = 'Mahindra Twin Peaks (front)';
  // lower intake + skid plate + fog lamps
  add(shell, rb(0.05, 0.15, 1.3, black, 0.02), 2.06, 0.43, 0);
  add(shell, rb(0.06, 0.05, 1.0, silver, 0.02), 2.07, 0.33, 0);
  for (const sz of [-1, 1]) add(shell, rb(0.05, 0.1, 0.18, M(new THREE.MeshStandardMaterial({ color: 0xf4f7fb, emissive: 0xffffff, emissiveIntensity: 0.4 })), 0.02), 2.07, 0.46, sz * 0.78);
  // headlamps: smoked housing, C-shaped DRL, slim DRL bar, quad projectors
  const lampBulbs: THREE.Mesh[] = [];
  for (const sz of [-1, 1]) {
    add(shell, rb(0.14, 0.2, 0.6, M(new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.15, metalness: 0.6 })), 0.04), 1.99, 0.88, sz * 0.66);
    const cs = new THREE.Mesh(track(new THREE.TorusGeometry(0.075, 0.014, 8, 20, Math.PI * 1.5)), drlMat);
    cs.rotation.set(0, Math.PI / 2, sz > 0 ? Math.PI * 0.75 : Math.PI * 0.75);
    add(shell, cs, 2.07, 0.88, sz * 0.84);
    const bar = rb(0.025, 0.02, 0.5, drlMat, 0.008);
    add(shell, bar, 2.07, 0.985, sz * 0.66);
    for (const dz of [-0.07, 0.07]) {
      const b = new THREE.Mesh(track(new THREE.SphereGeometry(0.035, 10, 8)), lampOff);
      b.position.set(2.06, 0.86, sz * 0.62 + dz);
      shell.add(b);
      lampBulbs.push(b);
    }
  }
  // number plate
  add(shell, rb(0.02, 0.14, 0.4, M(new THREE.MeshStandardMaterial({ color: 0xf1ede0, roughness: 0.6 })), 0.005), 2.09, 0.5, 0);

  // ---------- rear ----------
  add(shell, rb(0.04, 0.12, 1.5, black, 0.02), -2.085, 0.99, 0);
  const tailBar = rb(0.03, 0.035, 1.5, tailMat, 0.01);
  add(shell, tailBar, -2.1, 0.99, 0);
  const tails: THREE.Mesh[] = [tailBar];
  for (const sz of [-1, 1]) {
    const t = rb(0.05, 0.16, 0.32, tailMat, 0.03);
    add(shell, t, -2.08, 0.92, sz * 0.78);
    tails.push(t);
    add(shell, rb(0.04, 0.05, 0.16, M(new THREE.MeshStandardMaterial({ color: 0x7a0a10, emissive: 0xaa0010, emissiveIntensity: 0.35 })), 0.01), -2.07, 0.4, sz * 0.8);
  }
  add(shell, rb(0.06, 0.06, 1.0, silver, 0.02), -2.07, 0.33, 0);
  const rearLogo = new THREE.Mesh(track(new THREE.PlaneGeometry(0.24, 0.19)), M(new THREE.MeshStandardMaterial({ map: canvasTex(256, 200, (g) => drawTwinPeaks(g, 256, 200, true), own), transparent: true, roughness: 0.4, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.28 })));
  rearLogo.rotation.y = -Math.PI / 2;
  add(shell, rearLogo, -2.107, 0.8, 0);
  rearLogo.name = 'Mahindra Twin Peaks (rear)';
  const modelTex = canvasTex(
    512,
    128,
    (g) => {
      g.clearRect(0, 0, 512, 128);
      g.fillStyle = '#e6e9ee';
      g.font = '700 84px "Arial Black", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('XUV 3XO', 256, 66);
    },
    own,
  );
  const rearModel = new THREE.Mesh(track(new THREE.PlaneGeometry(0.5, 0.125)), M(new THREE.MeshStandardMaterial({ map: modelTex, transparent: true, roughness: 0.4, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.3 })));
  rearModel.rotation.y = -Math.PI / 2;
  add(shell, rearModel, -2.107, 0.62, 0.48);
  rearModel.name = 'XUV 3XO (rear)';
  const wordTex = canvasTex(
    512,
    96,
    (g) => {
      g.clearRect(0, 0, 512, 96);
      g.fillStyle = '#e6e9ee';
      g.font = '600 62px Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('M A H I N D R A', 256, 50);
    },
    own,
  );
  const rearWordmark = new THREE.Mesh(track(new THREE.PlaneGeometry(0.5, 0.094)), M(new THREE.MeshStandardMaterial({ map: wordTex, transparent: true, roughness: 0.4, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.3 })));
  rearWordmark.rotation.y = -Math.PI / 2;
  add(shell, rearWordmark, -2.107, 0.62, -0.48);
  rearWordmark.name = 'MAHINDRA wordmark (rear)';
  add(shell, rb(0.02, 0.12, 0.38, M(new THREE.MeshStandardMaterial({ color: 0xf1ede0, roughness: 0.6 })), 0.005), -2.11, 0.5, 0);

  // ---------- interior ----------
  const interior = new THREE.Group();
  shell.add(interior);
  add(interior, rb(0.5, 0.5, 1.72, dashM, 0.06), 0.6, 0.78, 0);
  add(interior, rb(0.2, 0.05, 1.7, dashM, 0.02), 0.34, 1.0, 0);
  const screenTex = canvasTex(
    256,
    128,
    (g) => {
      g.fillStyle = '#0c1a2a';
      g.fillRect(0, 0, 256, 128);
      g.fillStyle = '#3aa0ff';
      g.fillRect(10, 10, 110, 50);
      g.fillStyle = '#ffd36b';
      g.fillRect(130, 10, 116, 50);
      g.fillStyle = '#7de0a0';
      g.fillRect(10, 70, 236, 46);
    },
    own,
  );
  const screen = new THREE.Mesh(track(new THREE.PlaneGeometry(0.34, 0.17)), M(new THREE.MeshStandardMaterial({ map: screenTex, emissiveMap: screenTex, emissive: 0xffffff, emissiveIntensity: 0.9 })));
  screen.rotation.y = -Math.PI / 2;
  add(interior, screen, 0.345, 1.05, 0);
  // seats
  const seat = (x: number, z: number, w: number): void => {
    add(interior, rb(0.58, 0.14, w, seatM, 0.05), x, 0.39, z);
    const back = rb(0.14, 0.7, w, seatM, 0.05);
    add(interior, back, x - 0.3, 0.78, z).rotation.z = 0.16;
    add(interior, rb(0.1, 0.18, w * 0.5, seatM, 0.04), x - 0.35, 1.2, z);
    add(interior, rb(0.015, 0.5, w * 0.6, accent, 0.005), x - 0.22, 0.8, z).rotation.z = 0.16;
  };
  seat(SEATS.driver.x / CAR.K, SEATS.driver.z / CAR.K, 0.52);
  seat(SEATS.front.x / CAR.K, SEATS.front.z / CAR.K, 0.52);
  seat(SEATS.rearM.x / CAR.K, 0, 1.78);
  add(interior, rb(0.5, 0.26, 0.2, dashM, 0.05), 0.3, 0.45, 0); // centre console
  // steering wheel
  const steeringWheel = new THREE.Group();
  const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.17, 0.026, 10, 28)), black);
  steeringWheel.add(rim);
  const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 14)), dashM);
  hub.rotation.x = Math.PI / 2;
  steeringWheel.add(hub);
  for (const a of [0, Math.PI * 0.75, Math.PI * 1.25]) {
    const sp = new THREE.Mesh(track(new THREE.BoxGeometry(0.15, 0.03, 0.025)), black);
    sp.position.set(Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0);
    sp.rotation.z = a;
    steeringWheel.add(sp);
  }
  const wheelHolder = new THREE.Group();
  wheelHolder.position.set(0.37, 0.97, SEATS.driver.z / CAR.K);
  wheelHolder.rotation.set(0, -Math.PI / 2, 0);
  wheelHolder.rotation.order = 'YXZ';
  wheelHolder.rotation.x = -0.38;
  wheelHolder.add(steeringWheel);
  interior.add(wheelHolder);
  const column = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8)), black);
  column.position.set(0.5, 0.88, SEATS.driver.z / CAR.K);
  column.rotation.z = 1.2;
  interior.add(column);

  // ---------- tailgate (hinged at the roof edge) and a simple cargo recess ----------
  const HINGE = { x: -1.64, y: 1.6 };
  const lid = new THREE.Group();
  lid.position.set(HINGE.x, HINGE.y, 0);
  shell.add(lid);
  {
    const panel = rb(0.045, 0.6, 1.5, paint, 0.02);
    panel.position.set(-2.085 - HINGE.x, 0.78 - HINGE.y, 0);
    lid.add(panel);
    const lg = new THREE.Group();
    lg.visible = false;
    const gq = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3): void => {
      const g2 = track(new THREE.BufferGeometry());
      const pts = [a, b, c, a, c, d];
      g2.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((v) => [v.x - HINGE.x, v.y - HINGE.y, v.z]), 3));
      g2.computeVertexNormals();
      lg.add(new THREE.Mesh(g2, glass));
    };
    gq(v3(-1.9, 1.1, 0.82), v3(-1.9, 1.1, -0.82), v3(-1.62, 1.58, -0.74), v3(-1.62, 1.58, 0.74));
    gq(v3(-1.9, 1.1, -0.82), v3(-1.9, 1.1, 0.82), v3(-1.62, 1.58, 0.74), v3(-1.62, 1.58, -0.74));
    lid.add(lg);
    for (const b of [rearLogo, rearModel, rearWordmark]) {
      const wp = b.position.clone();
      shell.remove(b);
      b.position.set(wp.x - HINGE.x, wp.y - HINGE.y, wp.z);
      lid.add(b);
    }
    (lid.userData as { glass?: THREE.Group }).glass = lg;
  }
  // cargo recess: a dark opening in the rear face with a ledge; luggage is parented to `cargo` (final-scale metres)
  const cargoHolder = new THREE.Group();
  cargoHolder.visible = false;
  shell.add(cargoHolder);
  add(cargoHolder, new THREE.Mesh(track(new THREE.PlaneGeometry(1.46, 0.62)), M(new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 1 }))), -2.075, 0.77, 0).rotation.y = -Math.PI / 2;
  add(cargoHolder, rb(0.3, 0.04, 1.44, M(new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 1 })), 0.01), -2.2, 0.47, 0);
  const cargo = new THREE.Group();
  cargo.scale.setScalar(1 / CAR.K);
  cargo.position.set(-2.2, 0.49, 0);
  cargoHolder.add(cargo);
  const boot = { open: 0, cargo };

  // ---------- behaviour ----------
  let bodyPitch = 0;
  let bodyRoll = 0;
  let bob = 0;
  let bobV = 0;
  let steerAngle = 0;
  let steerWheelAngle = 0;
  let wheelRot = 0;
  let t = 0;
  const wheelAngle = { front: 0 };
  const api: Xuv3xo = {
    group,
    shell,
    steeringWheel,
    badges: { frontLogo, rearLogo, rearModel, rearWordmark },
    doors,
    wheelAngle,
    setDoor(id, open) {
      const d = doors[id];
      d.rotation.y = hingeAngle[id] * open * 1.05 * (id[0] === 'f' || id[0] === 'r' ? 1 : 1);
    },
    boot,
    setBoot(open) {
      const o = Math.max(0, Math.min(1, open));
      boot.open = o;
      lid.rotation.z = -o * 1.75;
      const lg = (lid.userData as { glass?: THREE.Group }).glass;
      if (lg) lg.visible = o > 0.02;
      cargoHolder.visible = o > 0.02;
    },
    setHeadlights(on) {
      lampOff.emissiveIntensity = on ? 2.4 : 0.55;
    },
    setBrake(on) {
      tailMat.emissiveIntensity = on ? 3.0 : 0.9;
      void tails;
    },
    update(dt, speed, steer, accel) {
      t += dt;
      wheelRot += (speed / (R * CAR.K)) * dt;
      for (const w of wheels) w.spin.rotation.z = -wheelRot;
      steerAngle += (steer * 0.5 - steerAngle) * (1 - Math.exp(-9 * dt));
      wheelAngle.front = steerAngle;
      for (const w of wheels) if (w.front) w.pivot.rotation.y = -steerAngle;
      steerWheelAngle += (steer * 1.6 - steerWheelAngle) * (1 - Math.exp(-9 * dt));
      steeringWheel.rotation.z = -steerWheelAngle;
      // suspension: a damped spring driven by acceleration and road texture
      const targetPitch = accel * 0.012;
      bodyPitch += (targetPitch - bodyPitch) * (1 - Math.exp(-5 * dt));
      const targetRoll = steer * Math.min(1, Math.abs(speed) / 12) * 0.03;
      bodyRoll += (targetRoll - bodyRoll) * (1 - Math.exp(-5 * dt));
      const k = 60;
      const c = 9;
      const road = Math.abs(speed) > 0.5 ? Math.sin(t * 23) * 0.0016 * Math.min(1, Math.abs(speed) / 10) : 0;
      bobV += (-k * bob - c * bobV + road * k) * dt;
      bob += bobV * dt;
      shell.rotation.z = bodyPitch;
      shell.rotation.x = bodyRoll;
      shell.position.y = bob;
    },
    dispose() {
      group.removeFromParent();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const tx of own) tx.dispose();
    },
  };
  return api;
}
