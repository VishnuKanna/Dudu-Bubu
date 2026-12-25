import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { DoorId, SeatId } from './car';

/**
 * Red Maruti Suzuki Swift (hatchback), built procedurally. No 3D model of the car exists in the project, so this is a stylised
 * low-poly interpretation of the real car's recognisable features: short bonnet and tall-ish cabin, big swept-back headlamps, the black
 * wide grille with the Suzuki "S" badge, black lower intake, a floating contrast roof, round-arch wheels with alloys, wrap-around tail
 * lamps and "SWIFT" / "SUZUKI" lettering on the tailgate. The "S" is an approximation, not the official artwork.
 * Same conventions as the XUV 3XO: forward is +x, right-hand drive (driver on +z), shell scaled by SWIFT.K, riders parented to `group`.
 */
export const SWIFT = {
  K: 1.3,
  seatY: 0.42 * 1.3,
  wheelR: 0.31 * 1.3,
  length: 3.86 * 1.3,
  width: 1.74 * 1.3,
};

export const SWIFT_SEATS: Record<SeatId, { x: number; z: number }> = {
  driver: { x: 0.08 * 1.3, z: 0.4 * 1.3 },
  front: { x: 0.08 * 1.3, z: -0.4 * 1.3 },
  rearL: { x: -0.78 * 1.3, z: -0.55 * 1.3 },
  rearM: { x: -0.78 * 1.3, z: 0 },
  rearR: { x: -0.78 * 1.3, z: 0.55 * 1.3 },
};

export const SWIFT_DOOR_STAND: Record<DoorId, { x: number; z: number }> = {
  fl: { x: 0.28 * 1.3, z: -1.72 },
  fr: { x: 0.28 * 1.3, z: 1.72 },
  rl: { x: -0.72 * 1.3, z: -1.72 },
  rr: { x: -0.72 * 1.3, z: 1.72 },
};

export interface SwiftCar {
  group: THREE.Group;
  shell: THREE.Group;
  steeringWheel: THREE.Group;
  badges: { frontLogo: THREE.Mesh; rearLogo: THREE.Mesh; rearModel: THREE.Mesh; rearWordmark: THREE.Mesh };
  doors: Record<DoorId, THREE.Group>;
  setDoor(id: DoorId, open: number): void;
  setBoot(open: number): void;
  readonly boot: { open: number; cargo: THREE.Group };
  setHeadlights(on: boolean): void;
  setBrake(on: boolean): void;
  update(dt: number, speed: number, steer: number, accel: number): void;
  dispose(): void;
}

function tex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, own: THREE.Texture[]): THREE.CanvasTexture {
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

/** A stylised Suzuki "S" (two opposed curved strokes) in brushed silver on a black oval. */
function drawSuzukiS(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#0c0c10';
  g.beginPath();
  g.ellipse(w / 2, h / 2, w * 0.47, h * 0.46, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#cfd4dc';
  g.lineWidth = w * 0.03;
  g.stroke();
  const grad = g.createLinearGradient(0, h * 0.15, 0, h * 0.85);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.5, '#aeb6c2');
  grad.addColorStop(1, '#eef1f5');
  g.fillStyle = grad;
  g.font = `italic 900 ${Math.round(h * 0.8)}px "Arial Black", Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('S', w / 2, h * 0.54);
}

export function createSwift(): SwiftCar {
  const K = SWIFT.K;
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const own: THREE.Texture[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const M = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const paint = M(new THREE.MeshStandardMaterial({ color: 0xc4121a, roughness: 0.28, metalness: 0.25 }));
  const roofPaint = M(new THREE.MeshStandardMaterial({ color: 0x1a1b20, roughness: 0.3, metalness: 0.2 }));
  const black = M(new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.7 }));
  const glass = M(new THREE.MeshStandardMaterial({ color: 0x1b2733, roughness: 0.08, metalness: 0.5, transparent: true, opacity: 0.72 }));
  const chrome = M(new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.25, metalness: 0.9 }));
  const lampOff = M(new THREE.MeshStandardMaterial({ color: 0xf4f7ff, emissive: 0xdfe8ff, emissiveIntensity: 0.18, roughness: 0.2 }));
  const tailMat = M(new THREE.MeshStandardMaterial({ color: 0xb00010, emissive: 0xff1a2a, emissiveIntensity: 0.9, roughness: 0.3 }));
  const tyre = M(new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.95 }));
  const alloy = M(new THREE.MeshStandardMaterial({ color: 0xaab0ba, roughness: 0.3, metalness: 0.85 }));
  const seatMat = M(new THREE.MeshStandardMaterial({ color: 0x35373f, roughness: 0.9 }));
  const dash = M(new THREE.MeshStandardMaterial({ color: 0x23242a, roughness: 0.8 }));

  const group = new THREE.Group();
  const shell = new THREE.Group();
  shell.scale.setScalar(K);
  group.add(shell);

  const rb = (w: number, h: number, d: number, m: THREE.Material, r = 0.05): THREE.Mesh => {
    const mesh = new THREE.Mesh(track(new RoundedBoxGeometry(w, h, d, 3, r)), m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };
  const put = <T extends THREE.Object3D>(parent: THREE.Object3D, o: T, x: number, y: number, z: number): T => {
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };

  // ---------- body ----------
  put(shell, rb(3.86, 0.52, 1.74, paint, 0.1), 0, 0.56, 0); // lower body
  put(shell, rb(1.05, 0.12, 1.66, paint, 0.05), 1.35, 0.86, 0).rotation.z = -0.07; // bonnet, sloping down to the nose
  put(shell, rb(0.5, 0.34, 1.7, paint, 0.08), -1.62, 0.78, 0); // tail shoulder
  // cabin: glass box with red pillars and a floating black roof
  put(shell, rb(2.0, 0.8, 1.6, glass, 0.06), -0.3, 1.26, 0);
  const roof = put(shell, rb(1.7, 0.07, 1.62, roofPaint, 0.04), -0.3, 1.69, 0);
  roof.castShadow = true;
  for (const z of [-0.8, 0.8]) {
    put(shell, rb(0.06, 0.92, 0.05, paint, 0.02), 0.69, 1.23, z).rotation.z = 0.6; // A pillar
    put(shell, rb(0.08, 0.8, 0.05, paint, 0.02), -0.34, 1.26, z); // B pillar
    put(shell, rb(0.1, 0.92, 0.05, paint, 0.02), -1.33, 1.25, z).rotation.z = -0.64; // C pillar
  }
  // windscreen
  const ws = put(shell, new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.92, 1.5)), glass), 0.69, 1.23, 0);
  ws.rotation.z = 0.6;
  // wheel arches (black cladding)
  const WZ = 0.84;
  const wheels: Array<{ pivot: THREE.Group; spin: THREE.Group; front: boolean }> = [];
  const R = 0.31;
  for (const [x, z, front] of [[1.18, -WZ, true], [1.18, WZ, true], [-1.15, -WZ, false], [-1.15, WZ, false]] as Array<[number, number, boolean]>) {
    const arch = new THREE.Mesh(track(new THREE.TorusGeometry(R + 0.06, 0.035, 8, 24, Math.PI)), black);
    arch.position.set(x, 0.38, z > 0 ? WZ + 0.02 : -WZ - 0.02);
    shell.add(arch);
    const pivot = new THREE.Group();
    pivot.position.set(x, R, z);
    const spin = new THREE.Group();
    const t = new THREE.Mesh(track(new THREE.CylinderGeometry(R, R, 0.2, 22)), tyre);
    t.rotation.x = Math.PI / 2;
    t.castShadow = true;
    spin.add(t);
    const rim = new THREE.Mesh(track(new THREE.CylinderGeometry(R * 0.68, R * 0.68, 0.215, 18)), alloy);
    rim.rotation.x = Math.PI / 2;
    spin.add(rim);
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, R * 1.05, 0.22)), black);
      sp.rotation.z = (i / 5) * Math.PI * 2;
      sp.position.set(0, 0, 0);
      spin.add(sp);
    }
    pivot.add(spin);
    shell.add(pivot);
    wheels.push({ pivot, spin, front });
  }
  // ---------- front end ----------
  put(shell, rb(0.1, 0.18, 1.1, black, 0.03), 1.94, 0.66, 0); // wide black grille
  for (const y of [0.62, 0.7]) put(shell, rb(0.04, 0.018, 0.95, chrome, 0.005), 1.99, y, 0);
  put(shell, rb(0.12, 0.14, 1.3, black, 0.03), 1.92, 0.42, 0); // lower intake
  put(shell, rb(0.08, 0.05, 1.0, chrome, 0.01), 1.95, 0.34, 0); // silver skid
  const badgeGeo = track(new THREE.PlaneGeometry(0.17, 0.12));
  const frontLogo = new THREE.Mesh(badgeGeo, M(new THREE.MeshBasicMaterial({ map: tex(256, 180, (g) => drawSuzukiS(g, 256, 180), own), transparent: true })));
  frontLogo.position.set(2.001, 0.66, 0);
  frontLogo.rotation.y = Math.PI / 2;
  shell.add(frontLogo);
  for (const z of [-0.62, 0.62]) {
    const lamp = put(shell, rb(0.28, 0.13, 0.4, lampOff, 0.04), 1.86, 0.78, z);
    lamp.rotation.y = z < 0 ? 0.35 : -0.35;
    put(shell, rb(0.1, 0.08, 0.18, black, 0.02), 1.94, 0.46, z * 1.12); // fog lamp housing
  }
  // mirrors
  for (const z of [-0.98, 0.98]) put(shell, rb(0.14, 0.1, 0.16, paint, 0.03), 0.48, 1.0, z);
  // ---------- rear ----------
  const rearLogo = new THREE.Mesh(badgeGeo, M(new THREE.MeshBasicMaterial({ map: tex(256, 180, (g) => drawSuzukiS(g, 256, 180), own), transparent: true })));
  const swiftTex = tex(512, 128, (g) => {
    g.clearRect(0, 0, 512, 128);
    g.fillStyle = '#e8ebf0';
    g.font = 'italic 800 84px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('SWIFT', 256, 70);
  }, own);
  const rearModel = new THREE.Mesh(track(new THREE.PlaneGeometry(0.5, 0.125)), M(new THREE.MeshBasicMaterial({ map: swiftTex, transparent: true })));
  const sukTex = tex(512, 96, (g) => {
    g.clearRect(0, 0, 512, 96);
    g.fillStyle = '#e8ebf0';
    g.font = '700 58px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('S U Z U K I', 256, 50);
  }, own);
  const rearWordmark = new THREE.Mesh(track(new THREE.PlaneGeometry(0.42, 0.08)), M(new THREE.MeshBasicMaterial({ map: sukTex, transparent: true })));
  for (const z of [-0.68, 0.68]) {
    const tl = put(shell, rb(0.08, 0.14, 0.38, tailMat, 0.03), -1.9, 0.82, z);
    tl.rotation.y = 0;
  }
  put(shell, rb(0.08, 0.06, 0.2, black, 0.02), -1.93, 0.4, 0);
  put(shell, rb(0.12, 0.1, 1.2, black, 0.03), -1.9, 0.38, 0); // rear bumper insert

  // ---------- doors (hinged at their front edge) ----------
  const doors = {} as Record<DoorId, THREE.Group>;
  const hingeAngle: Record<DoorId, number> = { fl: -1.0, rl: -1.0, fr: 1.0, rr: 1.0 };
  const mkDoor = (id: DoorId, hx: number, len: number): void => {
    const side = id[1] === 'l' ? -1 : 1;
    const g = new THREE.Group();
    g.position.set(hx, 0, side * 0.875);
    const panel = rb(len, 0.5, 0.05, paint, 0.025);
    panel.position.set(-len / 2, 0.58, 0);
    g.add(panel);
    const win = rb(len - 0.08, 0.64, 0.03, glass, 0.01);
    win.position.set(-len / 2, 1.2, 0);
    g.add(win);
    const handle = rb(0.1, 0.025, 0.03, black, 0.01);
    handle.position.set(-len + 0.16, 0.75, side * 0.035);
    g.add(handle);
    shell.add(g);
    doors[id] = g;
  };
  mkDoor('fl', 0.5, 0.86);
  mkDoor('fr', 0.5, 0.86);
  mkDoor('rl', -0.38, 0.76);
  mkDoor('rr', -0.38, 0.76);

  // ---------- interior ----------
  const interior = new THREE.Group();
  shell.add(interior);
  const seatAt = (sx: number, sz: number): void => {
    put(interior, rb(0.5, 0.12, 0.46, seatMat, 0.04), sx / K, 0.43, sz / K);
    const back = put(interior, rb(0.1, 0.5, 0.46, seatMat, 0.04), sx / K - 0.2, 0.7, sz / K);
    back.rotation.z = 0.12;
  };
  for (const s of Object.values(SWIFT_SEATS)) seatAt(s.x, s.z);
  put(interior, rb(0.34, 0.2, 1.46, dash, 0.05), 0.55, 0.92, 0);
  const steeringWheel = new THREE.Group();
  const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.17, 0.025, 8, 20)), black);
  steeringWheel.add(ring);
  const wheelHolder = new THREE.Group();
  wheelHolder.position.set(0.37, 0.98, SWIFT_SEATS.driver.z / K);
  wheelHolder.rotation.order = 'YXZ';
  wheelHolder.rotation.set(-0.4, -Math.PI / 2, 0);
  wheelHolder.add(steeringWheel);
  interior.add(wheelHolder);

  // ---------- tailgate (hinged at the roof edge) and a cargo recess ----------
  const HINGE = { x: -1.05, y: 1.6 };
  const lid = new THREE.Group();
  lid.position.set(HINGE.x, HINGE.y, 0);
  shell.add(lid);
  {
    const rearGlass = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.92, 1.4)), glass);
    rearGlass.position.set(-1.33 - HINGE.x, 1.25 - HINGE.y, 0);
    rearGlass.rotation.z = -0.64;
    lid.add(rearGlass);
    const lowerPanel = rb(0.05, 0.42, 1.66, paint, 0.02);
    lowerPanel.position.set(-1.93 - HINGE.x, 0.74 - HINGE.y, 0);
    lid.add(lowerPanel);
    const spoiler = rb(0.2, 0.04, 1.5, roofPaint, 0.015);
    spoiler.position.set(-1.12 - HINGE.x, 1.66 - HINGE.y, 0);
    lid.add(spoiler);
    for (const [b, y, w] of [[rearLogo, 0.8, 0], [rearModel, 0.64, -0.38], [rearWordmark, 0.56, 0.34]] as Array<[THREE.Mesh, number, number]>) {
      b.position.set(-1.96 - HINGE.x, y - HINGE.y, w);
      b.rotation.y = -Math.PI / 2;
      lid.add(b);
    }
  }
  rearLogo.scale.setScalar(0.75);
  const cargoHolder = new THREE.Group();
  cargoHolder.visible = false;
  shell.add(cargoHolder);
  const recess = new THREE.Mesh(track(new THREE.PlaneGeometry(1.4, 0.5)), M(new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 1 })));
  recess.position.set(-1.93, 0.78, 0);
  recess.rotation.y = -Math.PI / 2;
  cargoHolder.add(recess);
  put(cargoHolder, rb(0.55, 0.04, 1.4, M(new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 1 })), 0.01), -1.7, 0.5, 0);
  const cargo = new THREE.Group();
  cargo.scale.setScalar(1 / K);
  cargo.position.set(-1.72, 0.52, 0);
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
  const api: SwiftCar = {
    group,
    shell,
    steeringWheel,
    badges: { frontLogo, rearLogo, rearModel, rearWordmark },
    doors,
    boot,
    setDoor(id, open) {
      doors[id].rotation.y = hingeAngle[id] * Math.max(0, Math.min(1, open)) * 1.05;
    },
    setBoot(open) {
      const o = Math.max(0, Math.min(1, open));
      boot.open = o;
      lid.rotation.z = -o * 1.6;
      cargoHolder.visible = o > 0.02;
    },
    setHeadlights(on) {
      lampOff.emissiveIntensity = on ? 1.6 : 0.18;
    },
    setBrake(on) {
      tailMat.emissiveIntensity = on ? 3.0 : 0.9;
    },
    update(dt, speed, steer, accel) {
      t += dt;
      wheelRot += (speed / (R * K)) * dt;
      for (const w of wheels) w.spin.rotation.z = -wheelRot;
      steerAngle += (steer * 0.5 - steerAngle) * (1 - Math.exp(-9 * dt));
      for (const w of wheels) if (w.front) w.pivot.rotation.y = -steerAngle;
      steerWheelAngle += (steer * 1.6 - steerWheelAngle) * (1 - Math.exp(-9 * dt));
      steeringWheel.rotation.z = -steerWheelAngle;
      bodyPitch += (accel * 0.012 - bodyPitch) * (1 - Math.exp(-5 * dt));
      bodyRoll += (steer * Math.min(1, Math.abs(speed) / 12) * 0.03 - bodyRoll) * (1 - Math.exp(-5 * dt));
      const road = Math.abs(speed) > 0.5 ? Math.sin(t * 23) * 0.0016 * Math.min(1, Math.abs(speed) / 10) : 0;
      bobV += (-60 * bob - 9 * bobV + road * 60) * dt;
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
