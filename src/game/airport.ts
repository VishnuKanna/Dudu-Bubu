import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CITY_Z } from './city';
import { box, mat, rbox } from './world';

/**
 * The airport route and the airport itself (fictional, no real airport name or airline branding):
 * the avenue continues west as an expressway with a flyover and overhead direction signs, then widens into a drop-off bay under a long
 * canopy in front of a glass terminal with sliding doors and a departures board. Behind the terminal sits an airfield with a runway, taxiway
 * and a parked aircraft that can taxi, take off and climb away. City-local coordinates (the group is offset by CITY_Z, like the city).
 */
export const AIR = {
  /** Where the expressway starts (the avenue's west end is x = -26). */
  routeStartX: -26,
  roadEndX: -352,
  entranceX: -318,
  doorZ: 27,
  kerbZ: 14.6,
  xuvSpot: { x: -312, z: 11.3 },
  swiftSpot: { x: -297.5, z: 11.3 },
  /** Airfield group origin in world coordinates. */
  fieldX: -300,
  fieldZ: 1420,
};

/** Road surface for the airport leg: the avenue's west-bound half continues, then the drop-off bay widens it. */
export function airRoad(x: number, z: number): boolean {
  if (x <= -24 && x >= -350 && z >= 0.7 && z <= 7.75) return true;
  if (x <= -276 && x >= -350 && z >= 0.7 && z <= 14.2) return true;
  return false;
}

export interface Plane {
  group: THREE.Group;
  setGear(down: number): void;
  setBeacon(on: boolean): void;
  setThrottle(u: number): void;
  update(dt: number, t: number): void;
  dispose(): void;
}

export interface Airport {
  group: THREE.Group;
  field: THREE.Group;
  plane: Plane;
  lights: THREE.PointLight[];
  /** Sliding doors: 0 closed .. 1 open. */
  setDoors(open: number): void;
  doors(): number;
  /** Departure board status text for the flight (boarding / departed). */
  setBoard(status: 'BOARDING' | 'GATE CLOSING' | 'DEPARTED'): void;
  boardPos: THREE.Vector3;
  update(dt: number, t: number): void;
  dispose(): void;
}

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createPlane(): Plane {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const M = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const G = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const white = M(new THREE.MeshStandardMaterial({ color: 0xf4f5f8, roughness: 0.35, metalness: 0.1 }));
  const blue = M(new THREE.MeshStandardMaterial({ color: 0x2b4f9a, roughness: 0.4 }));
  const grey = M(new THREE.MeshStandardMaterial({ color: 0x8e949e, roughness: 0.5, metalness: 0.4 }));
  const dark = M(new THREE.MeshStandardMaterial({ color: 0x1c2230, roughness: 0.3 }));
  const windowTex = canvas(1024, 32, (g, w, h) => {
    g.fillStyle = '#f4f5f8';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#26324a';
    for (let x = 60; x < w - 40; x += 34) g.fillRect(x, 8, 16, 16);
  });
  const winMat = M(new THREE.MeshStandardMaterial({ map: windowTex, roughness: 0.4 }));
  const group = new THREE.Group();
  // ---- fuselage: nose cone, barrel, tail cone (the plane points along +x) ----
  const barrel = new THREE.Mesh(G(new THREE.CylinderGeometry(2.0, 2.0, 24, 24)), [white, white, white].length ? winMat : white);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(0, 3.0, 0);
  barrel.castShadow = true;
  group.add(barrel);
  const nose = new THREE.Mesh(G(new THREE.SphereGeometry(2.0, 24, 16)), white);
  nose.scale.set(2.2, 1, 1);
  nose.position.set(12, 3.0, 0);
  nose.castShadow = true;
  group.add(nose);
  const tail = new THREE.Mesh(G(new THREE.ConeGeometry(2.0, 11, 24)), white);
  tail.rotation.z = Math.PI / 2;
  tail.position.set(-17.5, 3.4, 0);
  tail.castShadow = true;
  group.add(tail);
  const cockpit = new THREE.Mesh(G(new THREE.BoxGeometry(1.6, 0.6, 2.6)), dark);
  cockpit.position.set(14.3, 3.7, 0);
  cockpit.rotation.z = -0.35;
  group.add(cockpit);
  const stripe = new THREE.Mesh(G(new THREE.CylinderGeometry(2.03, 2.03, 24.2, 24, 1, true)), blue);
  stripe.rotation.z = Math.PI / 2;
  stripe.position.set(0, 2.6, 0);
  stripe.scale.set(1, 1, 1);
  group.add(stripe);
  // ---- wings (swept) with engines ----
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(G(new THREE.BoxGeometry(6.5, 0.28, 16)), white);
    wing.position.set(-1.2, 2.3, s * 9.2);
    wing.rotation.y = s * -0.52;
    wing.rotation.x = s * 0.05;
    wing.castShadow = true;
    group.add(wing);
    const tip = new THREE.Mesh(G(new THREE.BoxGeometry(1.4, 1.1, 0.12)), blue);
    tip.position.set(-5.2, 3.0, s * 16.6);
    group.add(tip);
    const eng = new THREE.Mesh(G(new THREE.CylinderGeometry(0.95, 0.85, 3.4, 18)), grey);
    eng.rotation.z = Math.PI / 2;
    eng.position.set(2.4, 1.2, s * 6.2);
    eng.castShadow = true;
    group.add(eng);
    const intake = new THREE.Mesh(G(new THREE.CylinderGeometry(0.7, 0.7, 0.15, 18)), dark);
    intake.rotation.z = Math.PI / 2;
    intake.position.set(4.12, 1.2, s * 6.2);
    group.add(intake);
    const tp = new THREE.Mesh(G(new THREE.BoxGeometry(3.2, 0.2, 5.6)), white);
    tp.position.set(-18.6, 3.9, s * 3.0);
    tp.rotation.y = s * -0.5;
    group.add(tp);
  }
  const fin = new THREE.Mesh(G(new THREE.BoxGeometry(5.0, 6.2, 0.3)), white);
  fin.position.set(-17.6, 7.0, 0);
  fin.rotation.z = 0.22;
  fin.castShadow = true;
  group.add(fin);
  const finMark = new THREE.Mesh(G(new THREE.BoxGeometry(3.4, 3.6, 0.32)), blue);
  finMark.position.set(-17.9, 7.3, 0);
  finMark.rotation.z = 0.22;
  group.add(finMark);
  // a small pink heart on the tail (the only decoration)
  const heart = new THREE.Mesh(G(new THREE.CircleGeometry(0.7, 16)), M(new THREE.MeshBasicMaterial({ color: 0xff7aa2 })));
  heart.position.set(-17.9, 7.4, 0.17);
  group.add(heart);
  const heart2 = heart.clone();
  heart2.position.z = -0.17;
  heart2.rotation.y = Math.PI;
  group.add(heart2);
  // ---- landing gear ----
  const gear = new THREE.Group();
  group.add(gear);
  const tyre = M(new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.95 }));
  for (const [x, z] of [[8.5, 0], [-1.5, -2.6], [-1.5, 2.6]] as Array<[number, number]>) {
    const strut = new THREE.Mesh(G(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 8)), grey);
    strut.position.set(x, 1.4, z);
    gear.add(strut);
    for (const dz of x > 5 ? [-0.34, 0.34] : [-0.36, 0.36]) {
      const w = new THREE.Mesh(G(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 14)), tyre);
      w.rotation.x = Math.PI / 2;
      w.position.set(x, 0.5, z + dz);
      w.castShadow = true;
      gear.add(w);
    }
  }
  // ---- lights ----
  const strobeMat = M(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const redMat = M(new THREE.MeshBasicMaterial({ color: 0xff2020 }));
  const greenMat = M(new THREE.MeshBasicMaterial({ color: 0x20ff60 }));
  const strobes: THREE.Mesh[] = [];
  for (const [x, y, z, m] of [[-5.6, 3.0, 16.9, greenMat], [-5.6, 3.0, -16.9, redMat], [-21, 5.0, 0, strobeMat], [0, 5.1, 0, redMat]] as Array<[number, number, number, THREE.Material]>) {
    const l = new THREE.Mesh(G(new THREE.SphereGeometry(0.22, 8, 8)), m);
    l.position.set(x, y, z);
    group.add(l);
    if (m === strobeMat || m === redMat) strobes.push(l);
  }
  let throttle = 0;
  let beacon = true;
  return {
    group,
    setGear(down) {
      gear.visible = down > 0.02;
      gear.scale.setScalar(Math.max(0.01, down));
    },
    setBeacon(on) {
      beacon = on;
    },
    setThrottle(u) {
      throttle = u;
    },
    update(_dt, t) {
      const flash = beacon && Math.sin(t * 7) > 0.6;
      for (const s of strobes) s.visible = flash;
      void throttle;
    },
    dispose() {
      group.removeFromParent();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      windowTex.dispose();
    },
  };
}

export function createAirport(scene: THREE.Scene): Airport {
  const root = new THREE.Group();
  root.name = 'airport';
  root.position.z = CITY_Z;
  scene.add(root);
  const geos: THREE.BufferGeometry[] = [];
  const texs: THREE.Texture[] = [];
  const mats: THREE.Material[] = [];
  const T = (t: THREE.CanvasTexture): THREE.CanvasTexture => {
    texs.push(t);
    return t;
  };
  const MM = <M extends THREE.Material>(m: M): M => {
    mats.push(m);
    return m;
  };
  const rb = (parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, r = 0.05): THREE.Mesh => {
    const mesh = rbox(parent, w, h, d, x, y, z, m, r);
    geos.push(mesh.geometry);
    return mesh;
  };
  void RoundedBoxGeometry;

  // ---------- ground and the expressway ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(520, 420), mat(0xc4dca6, 1));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(-300, -0.035, 20);
  ground.receiveShadow = true;
  root.add(ground);
  geos.push(ground.geometry);
  const asphalt = mat(0x5f5a68, 0.95);
  const line = mat(0xf1ead0);
  box(root, AIR.roadEndX, -28, -0.02, 0.0, -8, 8, asphalt, false, true);
  box(root, -350, -276, -0.02, 0.0, 8, 15, asphalt, false, true); // the drop-off bay
  box(root, -276, -240, -0.02, 0.0, 8, 15, asphalt, false, true);
  for (let x = -30; x > -345; x -= 7) {
    box(root, x - 3.5, x, 0, 0.012, -0.08, 0.08, line, false, false);
    box(root, x - 3.5, x, 0, 0.012, -3.95, -3.85, line, false, false);
    box(root, x - 3.5, x, 0, 0.012, 3.85, 3.95, line, false, false);
  }
  // bay markings: parking bays for the two family cars
  for (const x of [-322, -306, -290]) box(root, x - 0.06, x + 0.06, 0, 0.012, 8.4, 14.2, line, false, false);
  box(root, -350, -28, 0, 0.16, -12, -8, mat(0xe3d6c8, 0.9), false, true);
  box(root, -350, -352 + 330, 0, 0.16, 15, 17, mat(0xe3d6c8, 0.9), false, true);
  box(root, -350, -28, 0, 0.4, -0.35, 0.35, mat(0xcdbfb0), false, true); // median
  box(root, -350, -22, 0, 0.16, 8, 15, mat(0xe3d6c8, 0.9), false, true).visible = false;
  // plaza in front of the terminal
  box(root, -372, -250, -0.01, 0.16, 15, 27, mat(0xe9dfd2, 0.9), false, true);
  // trees along both sides of the expressway
  const trunk = mat(0x7a5a3a, 0.9);
  const leaf = mat(0x5fae5a, 0.9);
  for (let x = -40; x > -330; x -= 17) {
    for (const z of [-10.4, 9.6]) {
      if (z > 0 && x < -270) continue;
      const th = box(root, x - 0.12, x + 0.12, 0, 1.4, z - 0.12, z + 0.12, trunk, true, false);
      void th;
      const crown = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), leaf);
      crown.position.set(x, 2.3, z);
      crown.scale.set(1, 1.15, 1);
      crown.castShadow = true;
      root.add(crown);
      geos.push(crown.geometry);
    }
  }
  // street lamps
  const lampHead = MM(new THREE.MeshStandardMaterial({ color: 0xfff1c9, emissive: 0xffe2a0, emissiveIntensity: 1.4 }));
  for (let x = -60; x > -345; x -= 28) {
    box(root, x - 0.06, x + 0.06, 0, 5.6, -9.6, -9.4, mat(0x4a4d56, 0.6), true, false);
    box(root, x - 0.3, x + 0.3, 5.5, 5.62, -9.9, -9.2, lampHead, false, false);
  }

  // ---------- flyover (the expressway passes beneath) ----------
  const FX = -138;
  const deckMat = mat(0x9b9aa3, 0.8);
  box(root, FX - 7, FX + 7, 5.2, 6.1, -70, 70, deckMat, true, true);
  box(root, FX - 7, FX + 7, 6.1, 6.2, -70, 70, mat(0x4a4852, 0.95), false, true);
  for (const x of [FX - 6.9, FX + 6.9]) box(root, x - 0.12, x + 0.12, 6.1, 7.0, -70, 70, mat(0xd9d3c8, 0.85), true, false);
  for (const z of [-27, -14, 14, 27]) {
    box(root, FX - 1.2, FX + 1.2, 0, 5.2, z - 0.8, z + 0.8, mat(0xb9b6ae, 0.9), true, true);
  }
  for (const s of [-1, 1]) {
    // ramps down to the ground at both ends
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(14, 0.9, 40), deckMat);
    ramp.position.set(FX, 3.0, s * 88);
    ramp.rotation.x = s * 0.15;
    ramp.castShadow = true;
    root.add(ramp);
    geos.push(ramp.geometry);
  }
  const markTex = T(canvas(64, 256, (g, w, h) => {
    g.fillStyle = '#4a4852';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#f1ead0';
    g.fillRect(w / 2 - 2, 0, 4, h * 0.55);
  }));
  void markTex;

  // ---------- overhead direction signs ----------
  const gantry = (x: number, top: string, bottom: string): void => {
    const metal = mat(0x6c7078, 0.5);
    for (const z of [-10.4, 9.6]) box(root, x - 0.14, x + 0.14, 0, 6.6, z - 0.14, z + 0.14, metal, true, false);
    box(root, x - 0.12, x + 0.12, 6.0, 6.2, -10.5, 9.7, metal, true, false);
    const tex = T(canvas(1024, 256, (g, w, h) => {
      g.fillStyle = '#0f6a3a';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 8;
      g.strokeRect(10, 10, w - 20, h - 20);
      g.fillStyle = '#ffffff';
      g.font = '800 96px system-ui, sans-serif';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(top, 70, 100);
      g.font = '700 54px system-ui, sans-serif';
      g.fillText(bottom, 70, 190);
      // a little aeroplane symbol and an arrow pointing the way (west = left when facing the sign)
      g.save();
      g.translate(w - 150, 100);
      g.rotate(-0.6);
      g.fillRect(-60, -9, 120, 18);
      g.beginPath();
      g.moveTo(-8, 0);
      g.lineTo(-40, -52);
      g.lineTo(-24, -52);
      g.lineTo(20, -6);
      g.fill();
      g.beginPath();
      g.moveTo(-8, 0);
      g.lineTo(-40, 52);
      g.lineTo(-24, 52);
      g.lineTo(20, 6);
      g.fill();
      g.restore();
    }));
    const board = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), MM(new THREE.MeshBasicMaterial({ map: tex })));
    board.position.set(x + 0.2, 5.0, -0.4);
    board.rotation.y = Math.PI / 2;
    root.add(board);
    geos.push(board.geometry);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), mat(0x0c4d2a, 0.8));
    back.position.set(x - 0.2, 5.0, -0.4);
    back.rotation.y = -Math.PI / 2;
    root.add(back);
    geos.push(back.geometry);
  };
  gantry(-66, 'AIRPORT', 'Departures  ·  3 km');
  gantry(-196, 'AIRPORT', 'Departures  ·  1 km');
  gantry(-262, 'DEPARTURES', 'Drop-off  ·  Ahead');

  // ---------- terminal ----------
  const TZ = AIR.doorZ;
  const concrete = mat(0xe4e2dc, 0.8);
  const frame = mat(0x3d4048, 0.5);
  const glassTex = T(canvas(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#9fc9e8');
    gr.addColorStop(1, '#d9ecf7');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(40,50,64,0.9)';
    g.lineWidth = 6;
    for (let x = 0; x <= w; x += 64) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, h);
      g.stroke();
    }
    for (let y = 0; y <= h; y += 64) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
  }));
  glassTex.wrapS = glassTex.wrapT = THREE.RepeatWrapping;
  glassTex.repeat.set(5, 1);
  const glassFacade = MM(new THREE.MeshStandardMaterial({ map: glassTex, roughness: 0.15, metalness: 0.3, emissive: 0x6a8aa8, emissiveIntensity: 0.18 }));
  // main block and roof
  box(root, -382, -254, 0, 14, TZ + 22, TZ + 70, concrete, true, true);
  box(root, -386, -250, 13.2, 14.6, TZ - 2, TZ + 72, mat(0xf5f4f0, 0.7), true, true);
  const facade = new THREE.Mesh(new THREE.PlaneGeometry(128, 13.2), glassFacade);
  facade.position.set(-318, 6.6, TZ);
  root.add(facade);
  geos.push(facade.geometry);
  // interior (visible through the glass): floor, ceiling lights, check-in counters
  box(root, -382, -254, 0, 0.12, TZ, TZ + 22, mat(0xd9d4cc, 0.5), false, true);
  box(root, -382, -254, 12.4, 13.2, TZ, TZ + 22, mat(0xf4f1ea, 0.8), false, false);
  const ceilingLight = MM(new THREE.MeshStandardMaterial({ color: 0xfff6dd, emissive: 0xfff0c8, emissiveIntensity: 1.6 }));
  for (let x = -376; x < -256; x += 12) for (const z of [TZ + 5, TZ + 14]) box(root, x, x + 6, 12.3, 12.4, z, z + 1.2, ceilingLight, false, false);
  for (const x of [-352, -330, -306, -284]) {
    rb(root, 8, 1.1, 1.6, x, 0.6, TZ + 12, mat(0x7c8ea6, 0.6), 0.06);
    rb(root, 7.6, 0.08, 1.7, x, 1.18, TZ + 12, mat(0xe9edf3, 0.4), 0.02);
  }
  box(root, -382, -254, 0, 12.4, TZ + 22, TZ + 22.2, mat(0xe0ddd4, 0.9), false, true);
  // lobby sign inside
  const checkTex = T(canvas(1024, 160, (g, w, h) => {
    g.fillStyle = '#12304f';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    g.font = '800 84px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('CHECK-IN  ·  DEPARTURES', w / 2, h / 2 + 4);
  }));
  const checkSign = new THREE.Mesh(new THREE.PlaneGeometry(16, 2.5), MM(new THREE.MeshBasicMaterial({ map: checkTex })));
  checkSign.position.set(-318, 8.6, TZ + 21.8);
  root.add(checkSign);
  geos.push(checkSign.geometry);

  // fixed frames of the entrance wall: posts and a lintel with the DEPARTURES sign
  for (const x of [-327, -309]) box(root, x - 0.3, x + 0.3, 0, 6.2, TZ - 0.3, TZ + 0.3, frame, true, false);
  box(root, -327.3, -308.7, 5.2, 6.2, TZ - 0.32, TZ + 0.32, frame, true, false);
  const depTex = T(canvas(1024, 160, (g, w, h) => {
    g.fillStyle = '#12304f';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd36b';
    g.font = '800 88px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('DEPARTURES  ➜', w / 2, h / 2 + 4);
  }));
  const depSign = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.1), MM(new THREE.MeshBasicMaterial({ map: depTex })));
  depSign.position.set(-318, 7.5, TZ - 0.4);
  root.add(depSign);
  geos.push(depSign.geometry);
  // sliding doors (two leaves)
  const doorGlass = MM(new THREE.MeshStandardMaterial({ color: 0xbfe0f2, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.55 }));
  const leaves: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(8.6, 5.2, 0.12), doorGlass);
    leaf.position.set(-318 + s * 4.5, 2.6, TZ + 0.05);
    root.add(leaf);
    geos.push(leaf.geometry);
    leaves.push(leaf);
  }
  let doorsOpen = 0;
  const setDoors = (u: number): void => {
    doorsOpen = Math.max(0, Math.min(1, u));
    leaves[0]!.position.x = -318 - 4.5 - doorsOpen * 8.2;
    leaves[1]!.position.x = -318 + 4.5 + doorsOpen * 8.2;
  };
  setDoors(0);
  // canopy over the kerb
  box(root, -372, -254, 6.6, 7.2, 15, TZ, mat(0xf0efe9, 0.6), true, true);
  for (let x = -370; x <= -256; x += 19) box(root, x - 0.35, x + 0.35, 0, 6.6, 15.2, 15.9, frame, true, false);
  const canopyLight = MM(new THREE.MeshStandardMaterial({ color: 0xfff6dd, emissive: 0xfff0c8, emissiveIntensity: 1.5 }));
  for (let x = -366; x < -258; x += 9) box(root, x, x + 3, 6.55, 6.6, 18, 19, canopyLight, false, false);
  // big letters on the roof edge (fictional name, no real airport)
  const nameTex = T(canvas(1400, 170, (g, w, h) => {
    g.fillStyle = 'rgba(0,0,0,0)';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#12304f';
    g.font = '800 120px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('INTERNATIONAL AIRPORT', w / 2, h / 2);
  }));
  const nameSign = new THREE.Mesh(new THREE.PlaneGeometry(56, 6.8), MM(new THREE.MeshBasicMaterial({ map: nameTex, transparent: true })));
  nameSign.position.set(-318, 11.2, TZ - 0.3);
  root.add(nameSign);
  geos.push(nameSign.geometry);

  // departures board beside the entrance (outdoor LED screen)
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 768;
  boardCanvas.height = 384;
  const bctx = boardCanvas.getContext('2d');
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  texs.push(boardTex);
  const drawBoard = (status: string): void => {
    if (!bctx) return;
    const w = 768;
    const h = 384;
    bctx.fillStyle = '#070b14';
    bctx.fillRect(0, 0, w, h);
    bctx.fillStyle = '#ffd36b';
    bctx.font = '800 44px system-ui, sans-serif';
    bctx.textAlign = 'left';
    bctx.textBaseline = 'middle';
    bctx.fillText('DEPARTURES', 28, 40);
    bctx.fillStyle = '#6f7d96';
    bctx.font = '600 24px system-ui, sans-serif';
    bctx.fillText('TIME', 28, 92);
    bctx.fillText('DESTINATION', 150, 92);
    bctx.fillText('FLIGHT', 470, 92);
    bctx.fillText('STATUS', 590, 92);
    const rows: Array<[string, string, string, string]> = [
      ['10:40', 'ABU DHABI', 'XA 214', status],
      ['11:05', 'MUMBAI', 'XA 118', 'ON TIME'],
      ['11:30', 'DELHI', 'XA 302', 'ON TIME'],
      ['12:10', 'CHENNAI', 'XA 077', 'CHECK-IN'],
      ['12:45', 'DUBAI', 'XA 221', 'CHECK-IN'],
    ];
    rows.forEach((r, i) => {
      const y = 140 + i * 48;
      const hot = i === 0;
      bctx.fillStyle = hot ? '#ffffff' : '#c8d2e6';
      bctx.font = `${hot ? 800 : 600} 30px system-ui, sans-serif`;
      bctx.fillText(r[0], 28, y);
      bctx.fillText(r[1], 150, y);
      bctx.fillText(r[2], 470, y);
      bctx.fillStyle = hot ? (status === 'DEPARTED' ? '#ff8a8a' : '#5fe08a') : '#8fa0c0';
      bctx.fillText(r[3], 590, y);
    });
    boardTex.needsUpdate = true;
  };
  drawBoard('BOARDING');
  const boardMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.8), MM(new THREE.MeshBasicMaterial({ map: boardTex })));
  boardMesh.position.set(-336.5, 3.3, TZ - 0.4);
  root.add(boardMesh);
  geos.push(boardMesh.geometry);
  box(root, -339.5, -333.5, 1.8, 4.9, TZ - 0.34, TZ - 0.25, frame, true, false);
  const boardPos = new THREE.Vector3(-336.5, 3.3, TZ - 0.4 + CITY_Z);

  // trolleys at the kerb
  const trolleyMat = mat(0x9aa3b0, 0.4);
  for (const [x, z] of [[-290, 17.2], [-288.6, 17.4], [-340, 17.2], [-341.4, 17.4], [-300, 24.4]] as Array<[number, number]>) {
    const g = new THREE.Group();
    box(g, -0.4, 0.4, 0.22, 0.28, -0.3, 0.3, trolleyMat, true, false);
    box(g, 0.34, 0.4, 0.28, 0.95, -0.3, 0.3, trolleyMat, true, false);
    box(g, -0.4, 0.4, 0.92, 0.98, 0.28, 0.34, mat(0x2a2d33, 0.5), false, false);
    for (const [wx, wz] of [[-0.3, -0.25], [-0.3, 0.25], [0.3, -0.25], [0.3, 0.25]] as Array<[number, number]>) box(g, wx - 0.05, wx + 0.05, 0.05, 0.22, wz - 0.05, wz + 0.05, mat(0x151517, 0.9), false, false);
    g.position.set(x, 0.16, z);
    g.rotation.y = 0.4;
    root.add(g);
  }
  // benches and planters on the plaza
  for (const x of [-262, -274, -362, -350]) {
    box(root, x - 1.2, x + 1.2, 0.16, 0.5, 20.4, 21.2, mat(0x8a5a3a, 0.7), true, false);
    box(root, x - 1.2, x + 1.2, 0.5, 0.95, 21.1, 21.3, mat(0x8a5a3a, 0.7), true, false);
  }
  // pick-up/drop-off pillar signs
  for (const [x, label] of [[-322, 'A'], [-306, 'B'], [-290, 'C']] as Array<[number, string]>) {
    const t = T(canvas(128, 128, (g, w, h) => {
      g.fillStyle = '#12304f';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffd36b';
      g.font = '800 92px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(label, w / 2, h / 2 + 4);
    }));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), MM(new THREE.MeshBasicMaterial({ map: t })));
    m.position.set(x, 2.6, 15.0);
    root.add(m);
    geos.push(m.geometry);
    box(root, x - 0.05, x + 0.05, 0, 2.1, 14.95, 15.05, frame, true, false);
  }

  // ---------- lights ----------
  const lights: THREE.PointLight[] = [];
  for (const [x, y, z, i] of [[-318, 5.6, 20, 28], [-290, 5.6, 20, 18], [-346, 5.6, 20, 18], [-318, 9.5, TZ + 12, 22]] as Array<[number, number, number, number]>) {
    const l = new THREE.PointLight(0xffe2b0, i, 40, 1.6);
    l.position.set(x, y, z);
    l.visible = false;
    root.add(l);
    lights.push(l);
  }

  // ---------- airfield behind the terminal (its own group, world coordinates) ----------
  const field = new THREE.Group();
  field.name = 'airfield';
  field.position.set(AIR.fieldX, 0, AIR.fieldZ);
  scene.add(field);
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(2600, 1400), mat(0x9ec58a, 1));
  fg.rotation.x = -Math.PI / 2;
  fg.position.set(0, -0.05, 150);
  fg.receiveShadow = true;
  field.add(fg);
  geos.push(fg.geometry);
  const rwy = mat(0x4a4d55, 0.95);
  box(field, -700, 700, -0.04, 0.0, -20, 20, rwy, false, true);
  box(field, -700, 700, -0.03, 0.0, 44, 62, rwy, false, true); // taxiway
  box(field, -420, -380, -0.03, 0.0, 20, 62, rwy, false, true); // link
  box(field, -80, 80, -0.03, 0.0, 62, 150, rwy, false, true); // apron
  const mk = mat(0xf4f1e6);
  for (let x = -680; x < 680; x += 36) box(field, x, x + 18, 0, 0.012, -0.5, 0.5, mk, false, false);
  for (const s of [-1, 1]) for (let k = 0; k < 8; k++) box(field, s * 660 - 12, s * 660 + 12, 0, 0.012, -17 + k * 4.4, -16 + k * 4.4, mk, false, false);
  const edgeLamp = MM(new THREE.MeshBasicMaterial({ color: 0xfff0b0 }));
  for (let x = -690; x <= 690; x += 30) for (const z of [-21, 21]) box(field, x - 0.25, x + 0.25, 0, 0.5, z - 0.25, z + 0.25, edgeLamp, false, false);
  box(field, -700, 700, -0.04, 0.0, 44, 44.5, mk, false, false);
  // control tower
  box(field, 150, 156, 0, 40, 112, 118, mat(0xdcd8cf, 0.8), true, true);
  box(field, 146, 160, 40, 46, 108, 122, mat(0x6f8aa0, 0.4), true, true);
  box(field, 145, 161, 46, 47.2, 107, 123, mat(0xf0efe9, 0.7), true, false);
  // terminal back and a second parked aircraft
  box(field, -130, 130, 0, 18, 150, 200, mat(0xe4e2dc, 0.8), true, true);
  box(field, -130, 130, 4, 12, 149.4, 150, MM(new THREE.MeshStandardMaterial({ color: 0x9fc9e8, roughness: 0.2, emissive: 0x405870, emissiveIntensity: 0.3 })), false, false);
  const parked = createPlane();
  parked.group.position.set(-34, 0, 104);
  parked.group.rotation.y = Math.PI / 2;
  parked.setBeacon(false);
  field.add(parked.group);
  const plane = createPlane();
  plane.group.position.set(-640, 0, 0);
  plane.group.rotation.y = 0; // pointing along +x (the runway direction)
  field.add(plane.group);
  field.visible = false;

  return {
    group: root,
    field,
    plane,
    lights,
    setDoors,
    doors: () => doorsOpen,
    setBoard: (s) => drawBoard(s),
    boardPos,
    update(dt, t) {
      plane.update(dt, t);
      parked.update(dt, t);
    },
    dispose() {
      root.removeFromParent();
      field.removeFromParent();
      plane.dispose();
      parked.dispose();
      for (const g of geos) g.dispose();
      for (const t of texs) t.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
