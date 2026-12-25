import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COLORS, FLOOR_H, LANE_A, LANE_B, POS, STAIR, treadTop } from './layout';
import { createBeacon } from './beacon';
import { Nav } from './nav';

export interface CabRig {
  group: THREE.Group;
  door: THREE.Group;
  wheels: THREE.Group[];
  seatDudu: THREE.Group;
  seatBubu: THREE.Group;
}

export interface TrolleyRig {
  group: THREE.Group;
  suitcase: THREE.Group;
  wheels: THREE.Group[];
}

export interface World {
  group: THREE.Group;
  cab: CabRig;
  trolley: TrolleyRig;
  aptDoor: THREE.Group;
  /** The two lobby entrance door leaves (closed at rotation 0; open at +-1.5 rad inwards). */
  entranceDoors: Array<{ pivot: THREE.Group; side: number }>;
  /** Shows or hides the floating arrow + ground marker above the entrance. */
  setBeacon(on: boolean): void;
  beaconVisible(): boolean;
  /** Every point light of the Scene 1 world (so Scene 2 can switch them off). */
  lights: THREE.PointLight[];
  /** Shows/hides outdoor-only effects (falling petals). */
  setOutdoor(on: boolean): void;
  /** Sets the three sky gradient colours (RGB 0..1): top, middle, horizon. */
  setSkyLook(top: [number, number, number], mid: [number, number, number], low: [number, number, number]): void;
  doorLight: THREE.PointLight;
  aptLight: THREE.PointLight;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  update(dt: number, t: number, focus: THREE.Vector3): void;
  dispose(): void;
}

// ---------- helpers ----------
const matCache = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: number, rough = 0.85): THREE.MeshStandardMaterial {
  const key = `${color}:${rough}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
    matCache.set(key, m);
  }
  return m;
}
export function glow(color: number, intensity = 1.2): THREE.MeshStandardMaterial {
  const key = `glow:${color}:${intensity}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: color, emissiveIntensity: intensity, roughness: 0.6 });
    matCache.set(key, m);
  }
  return m;
}
const unit = new THREE.BoxGeometry(1, 1, 1);
const sph = new THREE.SphereGeometry(1, 20, 14);
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 14);

export function box(parent: THREE.Object3D, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, material: THREE.Material, cast = true, receive = true): THREE.Mesh {
  const m = new THREE.Mesh(unit, material);
  m.scale.set(x1 - x0, y1 - y0, z1 - z0);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}
export function cyl(parent: THREE.Object3D, r: number, h: number, x: number, y: number, z: number, material: THREE.Material, cast = true): THREE.Mesh {
  const m = new THREE.Mesh(cylGeo, material);
  m.scale.set(r, h, r);
  m.position.set(x, y + h / 2, z);
  m.castShadow = cast;
  parent.add(m);
  return m;
}
export function ball(parent: THREE.Object3D, r: number, x: number, y: number, z: number, material: THREE.Material, sx = 1, sy = 1, sz = 1): THREE.Mesh {
  const m = new THREE.Mesh(sph, material);
  m.scale.set(r * sx, r * sy, r * sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
export function rbox(parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, radius = 0.08): THREE.Mesh {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, radius), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
export function textTexture(text: string, w: number, h: number, bg: string | null, fg: string, font: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) {
    if (bg) {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
    }
    g.fillStyle = fg;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function sign(parent: THREE.Object3D, text: string, w: number, h: number, x: number, y: number, z: number, rotY: number, bg: string | null, fg: string, emissive = false, font = '800 70px "Baloo 2", system-ui, sans-serif'): THREE.Mesh {
  const tex = textTexture(text, 256 * Math.max(1, Math.round(w / h)), 256, bg, fg, font);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    emissive ? new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.9, transparent: bg === null }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, transparent: bg === null }),
  );
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  parent.add(m);
  return m;
}
export function bar(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, material: THREE.Material): void {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(cylGeo, material);
  m.scale.set(r, len, r);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  parent.add(m);
}

export function checkerTexture(a: string, b: string, repeatX: number, repeatY: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = a;
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = b;
    g.fillRect(0, 0, 64, 64);
    g.fillRect(64, 64, 64, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function haloTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,240,200,0.9)');
    grd.addColorStop(1, 'rgba(255,220,150,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}

export function makeSuitcase(): THREE.Group {
  const g = new THREE.Group();
  const shell = mat(0x3d8fe0, 0.4);
  rbox(g, 0.62, 0.86, 0.32, 0, 0.43, 0, shell, 0.07);
  for (const x of [-0.18, 0.18]) rbox(g, 0.03, 0.8, 0.34, x, 0.43, 0, mat(0x2a6bb0, 0.4), 0.01);
  rbox(g, 0.22, 0.05, 0.06, 0, 0.9, 0, mat(0x22262c, 0.5), 0.02);
  const tag = rbox(g, 0.1, 0.14, 0.02, 0.2, 0.7, 0.17, mat(0xff7aa2, 0.5), 0.01);
  tag.castShadow = false;
  return g;
}

// ---------- main builder ----------
export function createWorld(scene: THREE.Scene, nav: Nav): World {
  const root = new THREE.Group();
  scene.add(root);
  const animated: Array<(dt: number, t: number) => void> = [];
  const disposables: Array<{ dispose(): void }> = [];

  // ----- Lighting -----
  const hemi = new THREE.HemisphereLight(0xffe6cf, 0xb9a08c, 1.0);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd2a0, 2.6);
  sun.position.set(-18, 22, 26);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -26;
  sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 26;
  sun.shadow.camera.bottom = -26;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 90;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  root.add(sun);
  root.add(sun.target);

  const sceneLights: THREE.PointLight[] = [];
  const addLight = (x: number, y: number, z: number, intensity: number, dist: number, color = 0xffdcae): THREE.PointLight => {
    const l = new THREE.PointLight(color, intensity, dist, 2);
    l.position.set(x, y, z);
    root.add(l);
    sceneLights.push(l);
    return l;
  };
  addLight(0, 3.2, -9, 70, 28);
  addLight(-2, 6.2, -21, 70, 22);
  addLight(-4, 7.2, -11, 45, 18);
  addLight(-4, 11.2, -11, 45, 18);
  addLight(0, 3.4, -2.2, 40, 14, 0xffd49a);
  addLight(-9, 4.6, 2.6, 40, 16, 0xffe2b0);
  addLight(11, 4.6, 2.6, 40, 16, 0xffe2b0);
  const aptLight = addLight(11, 10.6, -11, 6, 20, 0xffcf96);
  const doorLight = addLight(6.5, 9.6, -11.5, 0, 9, 0xffbe7a);

  // ----- Sky -----
  const skyUniforms = {
    uTop: { value: new THREE.Vector3(0.45, 0.58, 0.88) },
    uMid: { value: new THREE.Vector3(0.98, 0.74, 0.66) },
    uLow: { value: new THREE.Vector3(1.0, 0.84, 0.62) },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vPos;
      uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uLow;
      void main(){
        float h = normalize(vPos).y;
        vec3 c = mix(uLow, uMid, smoothstep(0.0,0.25,h));
        c = mix(c, uTop, smoothstep(0.2,0.8,h));
        vec3 d = normalize(vPos);
        float sun = pow(max(dot(d, normalize(vec3(-0.45,0.18,0.87))),0.0), 40.0);
        c += vec3(1.0,0.75,0.4) * sun * 0.8;
        gl_FragColor = vec4(c,1.0);
      }`,
  });
  // The sky and clouds ride along with the area being filmed, so every location in the world has a sky
  const skyRig = new THREE.Group();
  root.add(skyRig);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), skyMat);
  sky.renderOrder = -1;
  skyRig.add(sky);
  disposables.push(skyMat, sky.geometry);

  const clouds: THREE.Mesh[] = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xfff1e6, transparent: true, opacity: 0.85, fog: false });
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Group();
    for (let k = 0; k < 4; k++) ball(c, 6 + Math.random() * 4, k * 6 - 9, Math.random() * 2, Math.random() * 3, cloudMat, 1.4, 0.55, 1);
    c.position.set(-160 + i * 42, 55 + Math.random() * 25, -150 + Math.random() * 60);
    skyRig.add(c);
    clouds.push(c as unknown as THREE.Mesh);
  }
  animated.push((dt) => {
    for (const c of clouds) {
      c.position.x += dt * 0.8;
      if (c.position.x > 190) c.position.x = -190;
    }
  });

  // ----- Ground, sidewalk, road -----
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(500, 400), mat(0xa6d68f, 1));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, -0.02, -80);
  grass.receiveShadow = true;
  root.add(grass);
  const tileTex = checkerTexture('#ede0d2', '#e4d4c3', 60, 4);
  const sidewalk = new THREE.Mesh(new THREE.PlaneGeometry(240, 8.6), new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.95 }));
  sidewalk.rotation.x = -Math.PI / 2;
  sidewalk.position.set(0, 0.01, 0.3);
  sidewalk.receiveShadow = true;
  root.add(sidewalk);
  box(root, -120, 120, -0.02, 0.18, 4.4, 4.7, mat(0xcdbfb0), false, true); // curb
  box(root, -120, 120, -0.04, 0.0, 4.7, 14, mat(0x6c6574, 0.95), false, true); // road
  for (let x = -110; x < 110; x += 6) box(root, x, x + 3, 0.0, 0.02, 9.2, 9.4, mat(0xf1ead0), false, true);
  box(root, -120, 120, -0.02, 0.18, 14, 14.4, mat(0xcdbfb0), false, true);
  box(root, -120, 120, 0.0, 0.01, 14.4, 20, mat(0xe3d6c8), false, true);

  // Opposite-side houses
  const houseColors = [0xf6c9a8, 0xcde3f1, 0xf5d98e, 0xe8b7c8, 0xc9e2c0];
  for (let i = 0; i < 9; i++) {
    const x = -70 + i * 17;
    const c = houseColors[i % houseColors.length] ?? 0xf6c9a8;
    const hh = 6 + (i % 3) * 2;
    box(root, x, x + 13, 0, hh, 24, 34, mat(c));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(10, 4, 4), mat(0xc9674f));
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, 0.8);
    roof.position.set(x + 6.5, hh + 2, 29);
    roof.castShadow = true;
    root.add(roof);
    for (let w = 0; w < 3; w++) box(root, x + 1.5 + w * 4, x + 3.5 + w * 4, 2.2, 4, 23.9, 24.05, glow(0xffd9a0, 0.5), false, false);
  }

  // ----- Main building (visuals from the collision walls) -----
  const bld = new THREE.Group();
  root.add(bld);
  for (const w of nav.walls) {
    if (w.kind !== 'solid') continue;
    box(bld, w.x0, w.x1, w.y0, w.y1, w.z0, w.z1, mat(w.color, 0.9));
  }
  // Floor slabs + roof
  const slabMat = mat(0xf2e3d1, 0.95);
  for (let f = 1; f <= 2; f++) {
    const y = f * FLOOR_H;
    box(bld, -16, -5, y - 0.3, y, -28, -4.3, slabMat);
    box(bld, 1, 16, y - 0.3, y, -28, -4.3, slabMat);
    box(bld, -5, 1, y - 0.3, y, -15, -4.3, slabMat);
  }
  box(bld, -16.4, 16.4, 11.7, 12.3, -28.4, -3.6, mat(0xb9674f, 0.8));
  box(bld, -16.6, 16.6, 12.3, 12.9, -28.6, -3.4, mat(0xf6e6d4));
  // Interior floors
  const lobbyFloor = new THREE.Mesh(new THREE.PlaneGeometry(32, 10.7), new THREE.MeshStandardMaterial({ map: checkerTexture('#f3e6d6', '#e2cdb6', 16, 5.35), roughness: 0.55 }));
  lobbyFloor.rotation.x = -Math.PI / 2;
  lobbyFloor.position.set(0, 0.025, -9.65);
  lobbyFloor.receiveShadow = true;
  root.add(lobbyFloor);
  box(root, -16, 16, 0.0, 0.03, -28, -15, mat(0xe6d3bb, 0.6), false, true);
  // Corridor carpets
  for (let f = 1; f <= 2; f++) {
    const y = f * FLOOR_H;
    box(root, -15, 4.4, y, y + 0.03, -12.4, -10.6, mat(0xb85b78, 0.95), false, true);
    box(root, -15, 4.4, y + 0.03, y + 0.05, -12.5, -12.4, mat(0xe9c27a, 0.9), false, false);
    box(root, -15, 4.4, y + 0.03, y + 0.05, -10.6, -10.5, mat(0xe9c27a, 0.9), false, false);
  }

  // Windows on the facade
  const frameM = mat(0xfff6ea);
  const glassM = new THREE.MeshStandardMaterial({ color: 0x9fd0ee, emissive: 0xffc88a, emissiveIntensity: 0.55, roughness: 0.2 });
  const windowAt = (x: number, y: number) => {
    box(bld, x - 1.1, x + 1.1, y - 0.9, y + 0.9, -4.08, -3.9, frameM, false, false);
    box(bld, x - 0.95, x + 0.95, y - 0.75, y + 0.75, -3.92, -3.86, glassM, false, false);
    box(bld, x - 0.04, x + 0.04, y - 0.75, y + 0.75, -3.88, -3.82, frameM, false, false);
    box(bld, x - 1.3, x + 1.3, y - 1.05, y - 0.9, -3.95, -3.55, mat(COLORS.trim), true, false);
    box(bld, x - 1.0, x + 1.0, y - 0.9, y - 0.75, -3.9, -3.6, mat(0x6fb36a), false, false); // flower box
    ball(bld, 0.18, x - 0.6, y - 0.6, -3.65, mat(0xff8fb1), 1, 1, 1);
    ball(bld, 0.18, x, y - 0.6, -3.65, mat(0xffd36b), 1, 1, 1);
    ball(bld, 0.18, x + 0.6, y - 0.6, -3.65, mat(0xff8fb1), 1, 1, 1);
  };
  [-12, -8, 8, 12].forEach((x) => windowAt(x, 2.0));
  for (const y of [6.2, 10.2]) [-13, -9, -5, -1.3, 1.3, 5, 9, 13].forEach((x) => windowAt(x, y));
  for (const y of [4.0, 8.0]) box(bld, -16.5, 16.5, y - 0.15, y + 0.15, -4.4, -3.6, mat(0xf6e6d4), true, false);

  // Entrance: frame, doors, awning, sign, lamps
  box(bld, -1.75, -1.6, 0, 3.4, -4.6, -3.7, mat(0x7a4a36));
  box(bld, 1.6, 1.75, 0, 3.4, -4.6, -3.7, mat(0x7a4a36));
  box(bld, -1.75, 1.75, 3.25, 3.45, -4.6, -3.7, mat(0x7a4a36));
  const entranceDoors: Array<{ pivot: THREE.Group; side: number }> = [];
  for (const s of [-1, 1]) {
    const door = new THREE.Group();
    door.position.set(s * 1.55, 0, -4.05);
    entranceDoors.push({ pivot: door, side: s });
    box(door, -s * 1.45, 0, 0.0, 3.1, -0.05, 0.05, mat(0x8a5a40), true, false);
    box(door, -s * 1.3, -s * 0.15, 0.8, 2.9, -0.08, 0.08, new THREE.MeshStandardMaterial({ color: 0xbfe3f2, transparent: true, opacity: 0.45, roughness: 0.1 }), false, false);
    bld.add(door);
  }
  const awning = box(bld, -3.2, 3.2, 3.55, 3.7, -3.95, -2.25, mat(0xd9708f), true, false);
  awning.rotation.x = 0.18;
  for (let i = 0; i < 7; i++) box(bld, -3.1 + i * 0.92, -2.5 + i * 0.92, 3.32, 3.5, -2.32, -2.2, mat(i % 2 ? 0xfff0e0 : 0xd9708f), false, false);
  sign(bld, 'ENTRANCE', 3.4, 0.5, 0, 3.15, -2.17, 0, '#6a3f55', '#ffe9b8', true, '800 60px "Baloo 2", system-ui, sans-serif');
  // Glowing trim that makes this the one doorway that is clearly lit up
  const trim = glow(0xff9fbd, 1.8);
  box(bld, -1.95, -1.75, 0, 3.6, -4.0, -3.88, trim, false, false);
  box(bld, 1.75, 1.95, 0, 3.6, -4.0, -3.88, trim, false, false);
  box(bld, -1.95, 1.95, 3.45, 3.62, -4.0, -3.88, trim, false, false);
  const plaque = box(bld, -2.9, 2.9, 4.5, 5.3, -4.2, -3.98, mat(0x6a3f55, 0.6), true, false);
  plaque.castShadow = false;
  sign(bld, 'Maple Residency', 5.6, 0.8, 0, 4.9, -3.96, Math.PI, null, '#ffe9b8', true, '800 66px "Baloo 2", system-ui, sans-serif').rotation.y = 0;
  for (const s of [-1, 1]) {
    ball(bld, 0.22, s * 2.35, 2.5, -4.0, glow(0xffd9a0, 2));
    box(bld, s * 2.35 - 0.03, s * 2.35 + 0.03, 2.1, 2.5, -4.1, -4.0, mat(0x3b3340), false, false);
  }
  // Doormat + planters + shrubs
  box(root, -1.4, 1.4, 0.0, 0.05, -3.9, -2.9, mat(0xb85b78, 0.95), false, true);
  const planterPositions: Array<[number, number]> = [
    [-2.7, -3.2],
    [2.7, -3.2],
  ];
  for (const [px, pz] of planterPositions) {
    box(root, px - 0.4, px + 0.4, 0, 0.7, pz - 0.4, pz + 0.4, mat(0xc4714f));
    ball(root, 0.55, px, 1.0, pz, mat(0x6fb36a, 0.9));
    ball(root, 0.14, px + 0.2, 1.3, pz + 0.2, mat(0xff8fb1));
    ball(root, 0.14, px - 0.2, 1.25, pz, mat(0xffd36b));
    nav.addWall({ x0: px - 0.4, x1: px + 0.4, z0: pz - 0.4, z1: pz + 0.4, y0: 0, y1: 1 }, 'invisible');
  }
  [-14, -10.5, -6.5, 6.5, 10.5, 14].forEach((x, i) => {
    ball(root, 0.6, x, 0.55, -3.1, mat(i % 2 ? 0x74bb6c : 0x62aa5e, 0.9), 1.2, 0.9, 1);
    ball(root, 0.13, x + 0.2, 0.9, -2.6, mat(0xff9bbc));
    nav.addWall({ x0: x - 0.7, x1: x + 0.7, z0: -3.7, z1: -2.5, y0: 0, y1: 1 }, 'invisible');
  });

  // Neighbouring buildings
  const neighbour = (x0: number, x1: number, h: number, color: number, zBack = -30) => {
    box(root, x0, x1, 0, h, zBack, -4.0, mat(color));
    box(root, x0 - 0.3, x1 + 0.3, h, h + 0.4, zBack, -3.7, mat(0xf6e6d4));
    const cols = Math.floor((x1 - x0) / 4);
    const rows = Math.floor(h / 4);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const lit = (r * 7 + c * 3) % 5 !== 0;
        box(root, x0 + 1.4 + c * 4, x0 + 3.2 + c * 4, 1.2 + r * 4, 2.8 + r * 4, -4.06, -3.98, lit ? glow(0xffd29a, 0.7) : mat(0x8fb4cf, 0.3), false, false);
      }
  };
  neighbour(-52, -16.4, 11, 0xf2d6a8);
  neighbour(-84, -52.2, 15, 0xd8b8d9);
  neighbour(16.4, 40, 14, 0xb9d6e6);
  neighbour(40.2, 70, 10, 0xf0b9b0);
  neighbour(70.2, 100, 16, 0xf3d9a4);
  neighbour(-120, -84.2, 12, 0xbad7c1);
  // Skyline far away
  for (let i = 0; i < 18; i++) {
    const h = 14 + ((i * 37) % 28);
    box(root, -130 + i * 16, -118 + i * 16, 0, h, -90, -78, mat(0xc4b0cf, 1), false, false);
  }

  // Trees, lamps, benches
  const swayers: Array<{ g: THREE.Group; phase: number }> = [];
  const addTree = (x: number, z: number, blossom: boolean) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    cyl(g, 0.22, 2.0, 0, 0, 0, mat(0x7b533a));
    const f = blossom ? [0xf7b3c9, 0xf9c9d8, 0xf3a0bb] : [0x74c06a, 0x8bd07b, 0x66b160];
    const crown = new THREE.Group();
    crown.position.y = 2.6;
    const colors = f.map((c) => mat(c, 0.9));
    ball(crown, 1.7, 0, 0.3, 0, colors[0] ?? mat(0x74c06a), 1, 0.9, 1);
    ball(crown, 1.2, 1.1, -0.1, 0.4, colors[1] ?? mat(0x74c06a));
    ball(crown, 1.1, -1.0, 0.0, -0.5, colors[2] ?? mat(0x74c06a));
    ball(crown, 1.0, 0.1, 1.2, 0.2, colors[1] ?? mat(0x74c06a));
    g.add(crown);
    root.add(g);
    swayers.push({ g: crown, phase: x });
    nav.addWall({ x0: x - 0.35, x1: x + 0.35, z0: z - 0.35, z1: z + 0.35, y0: 0, y1: 3 }, 'invisible');
  };
  [-33, -27, -12, -5.5, 8, 14, 23, 31].forEach((x, i) => addTree(x, 3.7, i % 3 === 1));
  [-30, 28].forEach((x) => addTree(x, -2.6, true));

  const halo = haloTexture();
  disposables.push(halo);
  const lampPost = (x: number, z: number) => {
    cyl(root, 0.09, 4.4, x, 0, z, mat(0x3b3340));
    box(root, x - 0.04, x + 0.04, 4.35, 4.45, z - 0.8, z, mat(0x3b3340), false, false);
    ball(root, 0.24, x, 4.3, z - 0.8, glow(0xffe4a8, 2.2));
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sp.scale.set(2.2, 2.2, 1);
    sp.position.set(x, 4.3, z - 0.8);
    root.add(sp);
    nav.addWall({ x0: x - 0.15, x1: x + 0.15, z0: z - 0.15, z1: z + 0.15, y0: 0, y1: 4 }, 'invisible');
  };
  [-30, -9.5, 11.5, 30].forEach((x) => lampPost(x, 4.0));

  const bench = (x: number, z: number) => {
    box(root, x - 0.9, x + 0.9, 0.45, 0.55, z - 0.3, z + 0.3, mat(0xb98b5e));
    box(root, x - 0.9, x + 0.9, 0.55, 1.1, z - 0.32, z - 0.25, mat(0xb98b5e));
    for (const s of [-0.75, 0.75]) box(root, x + s - 0.05, x + s + 0.05, 0, 0.45, z - 0.25, z + 0.25, mat(0x3b3340));
    nav.addWall({ x0: x - 1, x1: x + 1, z0: z - 0.35, z1: z + 0.35, y0: 0, y1: 1 }, 'invisible');
  };
  bench(-13, -2.2);
  bench(13, -2.2);
  bench(-24, -2.4);

  // Bike rack, mailbox, bin
  box(root, 18.0, 19.0, 0, 1.1, 1.0, 1.6, mat(0x3d8fe0));
  box(root, 17.9, 19.1, 1.1, 1.3, 0.95, 1.65, mat(0x2a6bb0));
  nav.addWall({ x0: 17.8, x1: 19.2, z0: 0.8, z1: 1.8, y0: 0, y1: 1.4 }, 'invisible');
  cyl(root, 0.3, 0.8, -17.4, 0, -2.5, mat(0x5b8f7a));
  nav.addWall({ x0: -17.8, x1: -17, z0: -2.9, z1: -2.1, y0: 0, y1: 1 }, 'invisible');

  // Parked cars on the far lane
  const parkedCar = (x: number, color: number) => {
    const c = new THREE.Group();
    rbox(c, 3.8, 0.9, 1.9, 0, 0.75, 0, mat(color, 0.4), 0.25);
    rbox(c, 2.0, 0.8, 1.7, -0.2, 1.5, 0, mat(color, 0.4), 0.25);
    rbox(c, 1.8, 0.55, 1.72, -0.2, 1.5, 0, new THREE.MeshStandardMaterial({ color: 0x9fc4dc, roughness: 0.15, transparent: true, opacity: 0.8 }), 0.2);
    for (const wx of [-1.2, 1.2])
      for (const wz of [-0.95, 0.95]) {
        const w = cyl(c, 0.38, 0.3, wx, 0, wz, mat(0x2a272d));
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, 0.38, wz);
      }
    c.position.set(x, 0, 12.4);
    root.add(c);
  };
  parkedCar(-6, 0x6fb5e6);
  parkedCar(26, 0xf09ab4);
  parkedCar(-40, 0xf5d68a);

  // ----- Interior: lobby details -----
  // Mailboxes on the west wall
  const steel = mat(0xb9c4d0, 0.35);
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 6; c++) {
      const z = -13.2 + c * 0.82;
      const y = 1.0 + r * 0.62;
      box(root, -16, -15.7, y, y + 0.54, z, z + 0.74, steel);
      box(root, -15.7, -15.66, y + 0.38, y + 0.48, z + 0.1, z + 0.64, glow(0xfff1cf, 0.8), false, false);
      box(root, -15.7, -15.66, y + 0.1, y + 0.2, z + 0.28, z + 0.46, mat(0x6f7c8a), false, false);
    }
  sign(root, 'Mail', 2.4, 0.6, -15.85, 3.55, -10.8, Math.PI / 2, '#6a3f55', '#ffe9b8');
  // Lift on the east wall
  box(root, 15.4, 16, 0, 3.2, -10.2, -6.3, mat(0x4a4552));
  box(root, 15.3, 15.45, 0.0, 2.9, -9.9, -8.2, mat(0xcfd6de, 0.25), false, false);
  box(root, 15.3, 15.45, 0.0, 2.9, -8.2, -6.6, mat(0xcfd6de, 0.25), false, false);
  box(root, 15.28, 15.32, 0.0, 2.9, -8.25, -8.15, mat(0x6f7885), false, false);
  sign(root, 'G', 0.9, 0.5, 15.25, 3.45, -8.2, -Math.PI / 2, '#16120f', '#ff8b6b', true);
  box(root, 15.3, 15.45, 1.1, 1.8, -10.7, -10.4, mat(0xdfe3e8, 0.3), false, false);
  ball(root, 0.05, 15.28, 1.45, -10.55, glow(0xff7aa2, 2));
  // Rug, plants, benches, art
  const rug = box(root, -2, 8, 0.03, 0.06, -12.2, -6.8, mat(0xe9a0b6, 0.95), false, true);
  rug.receiveShadow = true;
  box(root, -1.6, 7.6, 0.06, 0.08, -11.8, -7.2, mat(0xf7d7df, 0.95), false, false);
  const plant = (x: number, y: number, z: number, s = 1) => {
    cyl(root, 0.35 * s, 0.6 * s, x, y, z, mat(0xd9856a));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ball(root, 0.32 * s, x + Math.cos(a) * 0.25 * s, y + 1.0 * s + (i % 2) * 0.25, z + Math.sin(a) * 0.25 * s, mat(i % 2 ? 0x5fae5a : 0x77c36d, 0.9), 0.8, 1.5, 0.8);
    }
    nav.addWall({ x0: x - 0.4 * s, x1: x + 0.4 * s, z0: z - 0.4 * s, z1: z + 0.4 * s, y0: y, y1: y + 1.5 }, 'invisible');
  };
  plant(-14.6, 0, -5.6, 1.3);
  plant(14.6, 0, -5.6, 1.3);
  plant(-6.2, 0, -14.4, 1.1);
  plant(7, 0, -14.4, 1.1);
  plant(-11.5, 0, -14.4, 1);
  box(root, 9.5, 12.5, 0.4, 0.5, -5.9, -5.0, mat(0xb98b5e));
  box(root, 9.5, 12.5, 0.5, 1.0, -5.95, -5.85, mat(0xb98b5e));
  nav.addWall({ x0: 9.4, x1: 12.6, z0: -6.0, z1: -4.9, y0: 0, y1: 1 }, 'invisible');
  const frame = (x: number, y: number, z: number, rotY: number, col: number) => {
    box(root, x - 0.55, x + 0.55, y - 0.45, y + 0.45, z - 0.03, z + 0.03, mat(0x7a4a36)).rotation.y = rotY;
    const inner = box(root, x - 0.45, x + 0.45, y - 0.35, y + 0.35, z - 0.02, z + 0.05, mat(col, 0.7), false, false);
    inner.rotation.y = rotY;
  };
  frame(5, 2.4, -14.8, 0, 0xf6b5c9);
  frame(8.5, 2.4, -14.8, 0, 0xbfe0c9);
  frame(12, 2.4, -14.8, 0, 0xf9dc8e);
  // Ceiling lights
  for (const x of [-10, -3, 3, 10]) box(root, x - 1.4, x + 1.4, 3.66, 3.7, -9.4, -8.6, glow(0xfff0d0, 1.4), false, false);
  // Floor signs ("1F".."3F") on the partitions; landing signs on the back wall
  sign(root, '1F', 1.5, 0.9, -8.3, 2.8, -14.85, 0, '#6a3f55', '#ffe9b8');
  sign(root, '2F', 1.5, 0.9, -8.3, FLOOR_H + 2.8, -14.85, 0, '#6a3f55', '#ffe9b8');
  sign(root, '3F', 1.5, 0.9, -8.3, FLOOR_H * 2 + 2.8, -14.85, 0, '#6a3f55', '#ffe9b8');
  sign(root, '2F', 1.7, 1.0, -2, 3.0, -27.85, 0, '#6a3f55', '#ffe9b8');
  sign(root, '3F', 1.7, 1.0, -2, 7.0, -27.85, 0, '#6a3f55', '#ffe9b8');
  sign(root, '1F', 1.7, 1.0, -2, 1.7, -27.85, 0, '#6a3f55', '#ffe9b8');
  // Stair-hall sconces
  for (let L = 0; L < 3; L++) {
    const y = L * FLOOR_H + 2.6;
    for (const x of [-4.4, 0.4]) {
      box(root, x - 0.18, x + 0.18, y, y + 0.4, -27.95, -27.7, glow(0xffdca0, 1.8), false, false);
    }
  }

  // ----- Stairs -----
  const stepM = mat(0xe8d5b9, 0.7);
  const edgeM = mat(0xc99b6b, 0.6);
  const flightVisual = (lane: { x0: number; x1: number }, base: number, dirMinusZ: boolean) => {
    for (let i = 0; i < STAIR.steps; i++) {
      const top = treadTop(base, i);
      const a = dirMinusZ ? STAIR.zTop - i * STAIR.tread : STAIR.zBottom + i * STAIR.tread;
      const b = dirMinusZ ? a - STAIR.tread : a + STAIR.tread;
      const z0 = Math.min(a, b);
      const z1 = Math.max(a, b);
      box(root, lane.x0, lane.x1, top - 0.55, top, z0, z1, stepM);
      const nose = dirMinusZ ? z1 - 0.1 : z0;
      box(root, lane.x0, lane.x1, top - 0.03, top + 0.005, nose, nose + 0.1, edgeM, false, false);
    }
  };
  flightVisual(LANE_A, 0, true);
  flightVisual(LANE_B, 2, false);
  flightVisual(LANE_A, 4, true);
  flightVisual(LANE_B, 6, false);
  for (const y of [2, 6]) box(root, -5, 1, y - 0.3, y, STAIR.landingZ0, STAIR.landingZ1, mat(0xdcc3a1, 0.7));
  // Handrails
  const rail = mat(0xa86b44, 0.5);
  const post = mat(0xe9d7bb, 0.6);
  const railFlight = (x: number, base: number, dirMinusZ: boolean) => {
    const zA = dirMinusZ ? STAIR.zTop : STAIR.zBottom;
    const zB = dirMinusZ ? STAIR.zBottom : STAIR.zTop;
    bar(root, new THREE.Vector3(x, base + 0.2 + 0.95, zA), new THREE.Vector3(x, base + 2.0 + 0.95, zB), 0.05, rail);
    for (let i = 0; i < STAIR.steps; i += 2) {
      const z = dirMinusZ ? STAIR.zTop - (i + 0.5) * STAIR.tread : STAIR.zBottom + (i + 0.5) * STAIR.tread;
      const top = treadTop(base, i);
      cyl(root, 0.025, 0.95, x, top, z, post, false);
    }
  };
  const railFlat = (x: number, y: number, z0: number, z1: number) => {
    bar(root, new THREE.Vector3(x, y + 0.95, z0), new THREE.Vector3(x, y + 0.95, z1), 0.05, rail);
    for (let z = z0; z <= z1 + 0.01; z += 1.2) cyl(root, 0.025, 0.95, x, y, z, post, false);
  };
  for (const base of [0, 4]) {
    railFlight(-5.2, base, true);
    railFlight(-2.0, base, true);
    railFlight(-2.0, base + 2, false);
    railFlight(1.2, base + 2, false);
    railFlat(-5.2, base + 2, STAIR.landingZ0, STAIR.landingZ1);
    railFlat(1.2, base + 2, STAIR.landingZ0, STAIR.landingZ1);
  }
  // Floor 2 and 3 hole guard rails and floor 3 balustrade
  for (const y of [FLOOR_H, FLOOR_H * 2]) {
    railFlat(-5.2, y, -15, -4.6);
    railFlat(1.2, y, -15, -4.6);
  }

  // ----- Corridors on floors 2 and 3 -----
  for (let f = 1; f <= 2; f++) {
    const y = f * FLOOR_H;
    const label = f === 1 ? '2' : '3';
    // Doors along the corridor's north wall (decor)
    [-13, -9.5, -6].forEach((x, i) => {
      box(root, x - 0.7, x + 0.7, y, y + 2.5, -8.45, -8.2, mat(0x8a5a40), true, false);
      box(root, x - 0.8, x + 0.8, y + 2.5, y + 2.62, -8.5, -8.2, mat(0x6a3f55), false, false);
      ball(root, 0.06, x + 0.5, y + 1.2, -8.5, glow(0xffd36b, 0.6));
      sign(root, `${label}0${i + 2}`, 0.7, 0.35, x, y + 2.0, -8.47, Math.PI, '#f6e6d4', '#6a3f55', false, '800 50px "Baloo 2", system-ui, sans-serif');
    });
    plant(-14.6, y, -14.2, 1);
    plant(3.4, y, -14.2, 0.9);
    frame(-12, y + 2.3, -14.8, 0, f === 1 ? 0xf6b5c9 : 0xbfe0c9);
    frame(-4.5, y + 2.3, -8.5, Math.PI, 0xf9dc8e);
    sign(root, label + 'F', 1.5, 0.9, 1.6, y + 2.8, -14.85, 0, '#6a3f55', '#ffe9b8');
    for (const x of [-12, -6, 0]) box(root, x - 1.2, x + 1.2, y + 3.66, y + 3.7, -11.6, -11.4, glow(0xfff0d0, 1.4), false, false);
    // West window
    box(root, -16, -15.9, y + 1.0, y + 2.9, -13.5, -9.5, glow(0xffc07a, 0.9), false, false);
    box(root, -15.95, -15.85, y + 1.0, y + 2.9, -11.55, -11.45, frameM, false, false);
  }

  // ----- Apartment doors -----
  const aptDoors: THREE.Group[] = [];
  for (const f of [1, 2]) {
    const y = f * FLOOR_H;
    const label = f === 1 ? '201' : '301';
    const hinge = new THREE.Group();
    hinge.position.set(POS.doorHinge.x - 0.1, y, POS.doorHinge.z);
    box(hinge, -0.07, 0.07, 0, 2.8, -2.6, 0, mat(0x9a6244), true, false);
    box(hinge, -0.09, 0.0, 0.2, 1.2, -2.35, -0.25, mat(0x8a5538), false, false);
    box(hinge, -0.09, 0.0, 1.4, 2.6, -2.35, -0.25, mat(0x8a5538), false, false);
    ball(hinge, 0.07, -0.12, 1.2, -2.3, mat(0xe8c77a, 0.3));
    sign(hinge, label, 0.7, 0.35, -0.11, 2.05, -1.3, -Math.PI / 2, '#f6e6d4', '#6a3f55', false, '800 50px "Baloo 2", system-ui, sans-serif');
    if (f === 2) {
      // Tasteful heart wreath on the target door
      const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 8, 20), mat(0x77c36d, 0.9));
      wreath.rotation.y = Math.PI / 2;
      wreath.position.set(-0.13, 1.8, -1.3);
      hinge.add(wreath);
      for (const dz of [-0.12, 0.12]) ball(hinge, 0.09, -0.15, 2.08, -1.3 + dz, mat(0xff5c8a, 0.5));
      ball(hinge, 0.06, -0.16, 1.98, -1.3, mat(0xff5c8a, 0.5));
    }
    root.add(hinge);
    aptDoors.push(hinge);
    box(root, 4.4, 5.05, y, y + 0.03, -12.8, -10.2, mat(0xb85b78, 0.95), false, true);
    // Door frame
    box(root, 5.0, 5.25, y, y + 2.85, -12.95, -12.8, mat(0xf6e6d4));
    box(root, 5.0, 5.25, y, y + 2.85, -10.2, -10.05, mat(0xf6e6d4));
    box(root, 5.0, 5.25, y + 2.8, y + 2.95, -12.95, -10.05, mat(0xf6e6d4));
    // Sconce
    box(root, 4.7, 5.0, y + 2.1, y + 2.5, -9.7, -9.4, glow(0xffdca0, 1.8), false, false);
  }
  const aptDoor = aptDoors[1] ?? new THREE.Group();

  // ----- Apartment interior (floor 3) -----
  const aY = FLOOR_H * 2;
  box(root, 5.2, 16, aY, aY + 0.05, -16, -6.2, mat(0xcd9a6a, 0.55), false, true);
  for (let i = 0; i < 10; i++) box(root, 5.2, 16, aY + 0.05, aY + 0.055, -16 + i * 1.0, -15.97 + i * 1.0, mat(0xb98558), false, false);
  box(root, 6.5, 12.5, aY + 0.05, aY + 0.08, -13.5, -8.8, mat(0xf0c3cf, 0.95), false, true);
  // sofa
  const sofaM = mat(0xdcc4a4, 0.9);
  rbox(root, 3.4, 0.7, 1.3, 13.6, aY + 0.45, -11, sofaM, 0.2);
  rbox(root, 3.4, 0.9, 0.35, 14.3, aY + 0.9, -11, sofaM, 0.15).rotation.y = Math.PI / 2;
  for (const dz of [-1.0, 1.0]) rbox(root, 0.2, 0.9, 1.4, 15.3, aY + 0.85, -11 + dz * 0.3, sofaM, 0.12);
  for (const [dz, col] of [
    [-1.0, 0xf49ab0],
    [0.9, 0xfff3e6],
  ] as Array<[number, number]>) {
    const cushion = rbox(root, 0.5, 0.5, 0.18, 14.7, aY + 1.0, -11 + dz, mat(col, 0.9), 0.08);
    cushion.rotation.set(0.1, Math.PI / 2, 0.1);
  }
  rbox(root, 1.6, 0.12, 1.0, 11.4, aY + 0.6, -11, mat(0xb98b5e, 0.6), 0.05);
  for (const [dx, dz] of [
    [-0.65, -0.35],
    [0.65, -0.35],
    [-0.65, 0.35],
    [0.65, 0.35],
  ] as Array<[number, number]>)
    box(root, 11.4 + dx - 0.04, 11.4 + dx + 0.04, aY + 0.05, aY + 0.55, -11 + dz - 0.04, -11 + dz + 0.04, mat(0x6a4a36));
  rbox(root, 0.12, 0.2, 0.12, 11.2, aY + 0.75, -11.1, mat(0xff5c8a, 0.5), 0.04);
  // Kitchen and shelves
  box(root, 6.2, 10.8, aY + 0.05, aY + 1.0, -15.9, -15.0, mat(0xf6e6d4));
  box(root, 6.1, 10.9, aY + 1.0, aY + 1.08, -15.95, -14.95, mat(0x7a7f8a, 0.3));
  box(root, 6.4, 9.6, aY + 2.0, aY + 3.0, -15.9, -15.4, mat(0xdbb28a));
  box(root, 12.0, 15.0, aY + 0.05, aY + 2.6, -15.9, -15.5, mat(0xb98b5e));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) box(root, 12.1 + c * 0.47, 12.4 + c * 0.47, aY + 0.5 + r * 0.55, aY + 0.9 + r * 0.55, -15.5, -15.3, mat([0xf49ab0, 0x74c06a, 0xf5d68a, 0x8fb4cf][(r + c) % 4] ?? 0xf49ab0));
  // Moving boxes (new home!)
  for (const [bx, bz, s] of [
    [6.6, -7.2, 1],
    [7.7, -7.0, 0.8],
    [6.7, -8.3, 0.7],
  ] as Array<[number, number, number]>) {
    box(root, bx - 0.4 * s, bx + 0.4 * s, aY + 0.05, aY + 0.7 * s, bz - 0.35 * s, bz + 0.35 * s, mat(0xc99a6a, 0.9));
    box(root, bx - 0.05 * s, bx + 0.05 * s, aY + 0.7 * s, aY + 0.72 * s, bz - 0.35 * s, bz + 0.35 * s, mat(0xe9c89a), false, false);
  }
  plant(15, aY, -7.2, 1.2);
  plant(15, aY, -15.2, 1.0);
  // Floor lamp
  cyl(root, 0.03, 1.8, 14.9, aY, -9.2, mat(0x3b3340));
  ball(root, 0.3, 14.9, aY + 1.95, -9.2, glow(0xffdca0, 2), 1, 0.8, 1);
  // Window with evening sky
  box(root, 15.9, 16, aY + 1.0, aY + 3.0, -14.5, -12.3, glow(0xffb77a, 1.1), false, false);
  box(root, 15.85, 15.95, aY + 1.0, aY + 3.0, -13.45, -13.35, frameM, false, false);
  // Framed hearts
  frame(10.5, aY + 2.6, -6.3, Math.PI, 0xf49ab0);
  box(root, 6.9, 7.1, aY + 2.5, aY + 2.7, -6.45, -6.3, glow(0xff5c8a, 1.2), false, false);
  // String lights
  const bulbs: THREE.Mesh[] = [];
  for (let i = 0; i < 14; i++) {
    const u = i / 13;
    const b = ball(root, 0.06, 5.5 + u * 10, aY + 3.5 - Math.sin(u * Math.PI) * 0.35, -6.5, glow(i % 2 ? 0xffe0a0 : 0xffb4c8, 2));
    b.castShadow = false;
    bulbs.push(b);
  }
  animated.push((_dt, t) => {
    bulbs.forEach((b, i) => {
      const m = b.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = 1.4 + Math.sin(t * 2 + i) * 0.5;
    });
  });
  // Apartment ceiling glow
  box(root, 8.5, 13.5, aY + 3.66, aY + 3.7, -11.4, -10.6, glow(0xfff0d0, 1.2), false, false);

  // ----- Cab -----
  const cabGroup = new THREE.Group();
  const yellow = mat(0xffc72c, 0.35);
  const black = mat(0x24222a, 0.6);
  rbox(cabGroup, 5.0, 0.9, 2.2, 0, 0.85, 0, yellow, 0.25);
  rbox(cabGroup, 2.9, 0.18, 2.1, -0.25, 2.5, 0, yellow, 0.07);
  for (const px of [-1.6, 1.25])
    for (const pz of [-1.0, 1.0]) box(cabGroup, px - 0.07, px + 0.07, 1.3, 2.5, pz - 0.07, pz + 0.07, yellow);
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fc4dc, roughness: 0.1, transparent: true, opacity: 0.3, depthWrite: false });
  box(cabGroup, -1.55, 1.2, 1.3, 2.5, -0.98, 0.98, glass, false, false);
  box(cabGroup, 1.2, 1.28, 1.3, 2.5, -0.95, 0.95, glass, false, false);
  const taxiTex = textTexture('TAXI', 256, 96, '#fff4c2', '#1b1b20', '800 64px "Baloo 2", system-ui, sans-serif');
  const taxiMat = new THREE.MeshStandardMaterial({ map: taxiTex, emissiveMap: taxiTex, emissive: 0xffffff, emissiveIntensity: 0.8 });
  const taxiBox = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.4), [taxiMat, taxiMat, mat(0xfff4c2), mat(0xfff4c2), taxiMat, taxiMat]);
  taxiBox.rotation.y = Math.PI / 2;
  taxiBox.position.set(-0.25, 2.78, 0);
  cabGroup.add(taxiBox);
  for (let i = 0; i < 14; i++) {
    if (i % 2) continue;
    box(cabGroup, -2.4 + i * 0.35, -2.4 + i * 0.35 + 0.35, 0.95, 1.12, -1.11, -1.09, black, false, false);
    box(cabGroup, -2.4 + i * 0.35, -2.4 + i * 0.35 + 0.35, 0.95, 1.12, 1.09, 1.11, black, false, false);
  }
  for (const z of [-0.7, 0.7]) {
    ball(cabGroup, 0.2, 2.5, 0.95, z, glow(0xfff2c0, 3), 0.5, 1, 1);
    ball(cabGroup, 0.16, -2.5, 0.95, z, glow(0xff3b3b, 1.5), 0.5, 1, 1);
  }
  box(cabGroup, 2.45, 2.55, 0.45, 0.6, -1, 1, black);
  box(cabGroup, -2.55, -2.45, 0.45, 0.6, -1, 1, black);
  const wheels: THREE.Group[] = [];
  for (const wx of [-1.6, 1.6])
    for (const wz of [-1.08, 1.08]) {
      const wg = new THREE.Group();
      wg.position.set(wx, 0.45, wz);
      const tire = new THREE.Mesh(cylGeo, mat(0x1d1b20, 0.9));
      tire.scale.set(0.46, 0.3, 0.46);
      tire.rotation.x = Math.PI / 2;
      tire.castShadow = true;
      const hub = new THREE.Mesh(cylGeo, mat(0xd7dbe0, 0.3));
      hub.scale.set(0.24, 0.32, 0.24);
      hub.rotation.x = Math.PI / 2;
      const spoke = box(wg, -0.2, 0.2, -0.04, 0.04, wz > 0 ? 0.16 : -0.18, wz > 0 ? 0.18 : -0.16, mat(0x8d949c), false, false);
      spoke.castShadow = false;
      wg.add(tire, hub);
      cabGroup.add(wg);
      wheels.push(wg);
    }
  // Seats
  rbox(cabGroup, 1.0, 0.25, 1.8, -0.6, 0.95, 0, mat(0x5a4a5c, 0.9), 0.08);
  rbox(cabGroup, 0.2, 0.9, 1.8, -1.05, 1.5, 0, mat(0x5a4a5c, 0.9), 0.08);
  rbox(cabGroup, 0.9, 0.2, 1.8, 0.8, 0.95, 0, mat(0x5a4a5c, 0.9), 0.08);
  const seatDudu = new THREE.Group();
  seatDudu.position.set(-0.55, 1.07, -0.5);
  const seatBubu = new THREE.Group();
  seatBubu.position.set(-0.55, 1.07, 0.5);
  cabGroup.add(seatDudu, seatBubu);
  // Door (curb side = -z)
  const cabDoor = new THREE.Group();
  cabDoor.position.set(-0.05, 0, -1.1);
  box(cabDoor, -0.7, 0.7, 0.55, 1.3, -0.04, 0.04, yellow);
  box(cabDoor, -0.7, 0.7, 1.3, 2.5, -0.02, 0.02, glass, false, false);
  box(cabDoor, 0.62, 0.7, 1.3, 2.5, -0.04, 0.04, yellow, false, false);
  box(cabDoor, -0.7, -0.62, 1.3, 2.5, -0.04, 0.04, yellow, false, false);
  box(cabDoor, -0.7, 0.7, 2.46, 2.5, -0.04, 0.04, yellow, false, false);
  box(cabDoor, 0.3, 0.55, 1.0, 1.06, -0.09, 0.0, mat(0xd7dbe0, 0.3), false, false);
  // pivot at the front edge of the door
  const doorPivot = new THREE.Group();
  doorPivot.position.set(0.65, 0, -1.1);
  cabDoor.position.set(-0.7, 0, 0);
  doorPivot.add(cabDoor);
  cabGroup.add(doorPivot);
  cabGroup.position.set(-70, 0, POS.cabStop.z);
  root.add(cabGroup);

  // ----- Trolley -----
  const trolleyGroup = new THREE.Group();
  box(trolleyGroup, -0.4, 0.4, 0.14, 0.2, -0.3, 0.4, mat(0x9aa4b0, 0.35));
  box(trolleyGroup, -0.4, 0.4, 0.2, 0.55, 0.36, 0.4, mat(0x9aa4b0, 0.35));
  for (const s of [-1, 1]) box(trolleyGroup, s * 0.36 - 0.025, s * 0.36 + 0.025, 0.2, 1.05, -0.38, -0.33, mat(0x4a4552, 0.4));
  box(trolleyGroup, -0.4, 0.4, 1.02, 1.08, -0.4, -0.31, mat(0x4a4552, 0.4));
  const tWheels: THREE.Group[] = [];
  for (const wx of [-0.38, 0.38])
    for (const wz of [-0.25, 0.32]) {
      const wg = new THREE.Group();
      wg.position.set(wx, 0.11, wz);
      const w = new THREE.Mesh(cylGeo, mat(0x24222a, 0.8));
      w.scale.set(0.11, 0.06, 0.11);
      w.rotation.z = Math.PI / 2;
      wg.add(w);
      trolleyGroup.add(wg);
      tWheels.push(wg);
    }
  const trolleySuit = makeSuitcase();
  trolleySuit.position.set(0, 0.2, 0.04);
  trolleySuit.visible = false;
  trolleyGroup.add(trolleySuit);
  trolleyGroup.position.set(POS.trolley.x, 0, POS.trolley.z);
  trolleyGroup.rotation.y = Math.PI / 2;
  root.add(trolleyGroup);

  // ----- Entrance beacon: floating arrow + glowing ground marker -----
  const entranceBeacon = createBeacon(halo, { arrowY: 7.0, arrowZ: -0.4, beamH: 5.6 });
  entranceBeacon.group.position.set(POS.entrance.x, 0, POS.entrance.z);
  entranceBeacon.group.visible = false;
  root.add(entranceBeacon.group);
  disposables.push(entranceBeacon);
  animated.push((_dt, t) => {
    if (entranceBeacon.group.visible) entranceBeacon.update(t);
  });

  // ----- Petals -----
  const petalCount = 140;
  const petalPos = new Float32Array(petalCount * 3);
  for (let i = 0; i < petalCount; i++) {
    petalPos[i * 3] = (Math.random() - 0.5) * 60;
    petalPos[i * 3 + 1] = Math.random() * 9;
    petalPos[i * 3 + 2] = -3 + Math.random() * 16;
  }
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
  const petalMat = new THREE.PointsMaterial({ color: 0xffb6cd, size: 0.16, transparent: true, opacity: 0.9, depthWrite: false });
  const petals = new THREE.Points(petalGeo, petalMat);
  petals.frustumCulled = false;
  root.add(petals);
  disposables.push(petalGeo, petalMat);

  const tmp = new THREE.Vector3();
  const update = (dt: number, t: number, focus: THREE.Vector3): void => {
    for (const fn of animated) fn(dt, t);
    skyRig.position.set(focus.x, 0, focus.z);
    for (const s of swayers) {
      s.g.rotation.z = Math.sin(t * 0.8 + s.phase) * 0.025;
      s.g.rotation.x = Math.cos(t * 0.6 + s.phase) * 0.018;
    }
    // Petals drift around the player
    const arr = petalGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < petalCount; i++) {
      let x = arr.getX(i);
      let y = arr.getY(i);
      let z = arr.getZ(i);
      y -= dt * (0.5 + (i % 5) * 0.1);
      x += Math.sin(t * 0.7 + i) * dt * 0.6 + dt * 0.3;
      z += Math.cos(t * 0.5 + i * 1.3) * dt * 0.3;
      if (y < 0) y = 9;
      if (x > focus.x + 30) x -= 60;
      if (x < focus.x - 30) x += 60;
      arr.setXYZ(i, x, y, z);
    }
    arr.needsUpdate = true;
    // Keep the sun's shadow frustum centred on the player
    tmp.copy(focus);
    sun.target.position.copy(tmp);
    sun.position.set(tmp.x - 18, tmp.y + 22, tmp.z + 26);
  };

  const dispose = (): void => {
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry && m.geometry !== unit && m.geometry !== sph && m.geometry !== cylGeo) m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mm of mats) {
        const sm = mm as THREE.MeshStandardMaterial;
        sm.map?.dispose();
        sm.emissiveMap?.dispose();
        if (!matCache.has(`${sm.color?.getHex?.()}:${sm.roughness}`)) sm.dispose();
      }
    });
    for (const m of matCache.values()) m.dispose();
    matCache.clear();
    unit.dispose();
    sph.dispose();
    cylGeo.dispose();
    for (const d of disposables) d.dispose();
    scene.remove(root);
  };

  return {
    group: root,
    cab: { group: cabGroup, door: doorPivot, wheels, seatDudu, seatBubu },
    trolley: { group: trolleyGroup, suitcase: trolleySuit, wheels: tWheels },
    aptDoor,
    entranceDoors,
    setBeacon: (on: boolean) => {
      entranceBeacon.group.visible = on;
    },
    beaconVisible: () => entranceBeacon.group.visible,
    lights: sceneLights,
    setOutdoor: (on: boolean) => {
      petals.visible = on;
    },
    setSkyLook: (top, mid, low) => {
      skyUniforms.uTop.value.set(...top);
      skyUniforms.uMid.value.set(...mid);
      skyUniforms.uLow.value.set(...low);
    },
    doorLight,
    aptLight,
    sun,
    hemi,
    update,
    dispose,
  };
}
