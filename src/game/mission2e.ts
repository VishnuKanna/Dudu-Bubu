import * as THREE from 'three';
import { Actor, angleDiff } from './actors';
import { AIR, airRoad, Airport, createAirport } from './airport';
import { easeInOut } from './camera';
import { CAR, createXuv3xo, DoorId, SeatId, Xuv3xo } from './car';
import { BearRig, BearSpec, PoseMode } from './characters';
import { City, CITY_Z, createCity, Vehicle } from './city';
import { Director } from './director';
import { applyCar, CarPhysics, DriveCamera, DriveInput, onRoad } from './drive';
import { makePasta, makePlate } from './food';
import { createHome2, Home2 } from './home2';
import { createHomeExterior, FAMILY_SPECS, HomeExterior, HOME_X } from './homeext';
import { inboxLog, resetInboxBridge, runInbox } from './inbox';
import { goHome, M2, V, ownGroup, smooth } from './m2ctx';
import { BUBU_FAMILY } from './mission2d';
import { Nav } from './nav';
import { createRiders, RideCar, rideSwift, rideXuv } from './riders';
import { InboxItem, MailView } from './store';
import { createSwift, SWIFT, SwiftCar } from './swift';
import { LOOKS, mixLook } from './timeofday';
import { createUaeRoom, DayPart, UaeRoom, UAE } from './uaeroom';
import { box, makeSuitcase, mat, rbox, World } from './world';

export interface Mission2eCtx {
  d: Director;
  scene: THREE.Scene;
  nav: Nav;
  world: World;
  home: Home2 | null;
  onHome(h: Home2): void;
  own: <T extends { dispose(): void }>(x: T) => T;
  /** Story mode: the finale card carries the subtitle, so the closing title here does not repeat it. */
  story?: boolean;
}

type Look = typeof LOOKS.morning;

/** Handles the tests use to look inside a running Mission 2 - Final Scene. */
export const m2eprobe: {
  seq: number;
  log: string[];
  dialogue: string[];
  calendar: string[];
  mails: string[];
  titles: string[];
  boards: string[];
  cast: Actor[];
  xuv: Xuv3xo | null;
  swift: SwiftCar | null;
  occupants: { xuv: string[]; swift: string[] };
  luggage: { loaded: number; unloaded: number };
  drive: {
    active: boolean;
    arrived: boolean;
    frames: number;
    bumps: number;
    scrapes: number;
    maxSpeed: number;
    distance: number;
    minConvoyGap: number;
    maxConvoyGap: number;
    maxSwiftStep: number;
    swiftOverlap: number;
  };
  autoInput: ((p: CarPhysics, c: City) => DriveInput) | null;
  split: { frames: number; calls: number };
  call: { seconds: number };
  inbox: { reached: boolean; opened: string[] };
  plane: { maxY: number; maxX: number; gearUp: boolean };
  parked: { gap: number; dz: number; inBay: boolean };
  bubuOnRunway: boolean;
  outfits: string[];
} = {
  seq: 0,
  log: [],
  dialogue: [],
  calendar: [],
  mails: [],
  titles: [],
  boards: [],
  cast: [],
  xuv: null,
  swift: null,
  occupants: { xuv: [], swift: [] },
  luggage: { loaded: 0, unloaded: 0 },
  drive: { active: false, arrived: false, frames: 0, bumps: 0, scrapes: 0, maxSpeed: 0, distance: 0, minConvoyGap: Infinity, maxConvoyGap: 0, maxSwiftStep: 0, swiftOverlap: 0 },
  autoInput: null,
  split: { frames: 0, calls: 0 },
  call: { seconds: 0 },
  inbox: { reached: false, opened: [] },
  plane: { maxY: 0, maxX: -Infinity, gearUp: false },
  parked: { gap: 0, dz: 0, inBay: false },
  bubuOnRunway: false,
  outfits: [],
};

/** The one extra relative in the Swift (Bubu's aunt), fictional like the rest of the cast. */
const AUNT_SPEC: BearSpec = { fur: 0xe4d9ca, muzzle: 0xf9f0e4, inner: 0xeec8c4, nose: 0x3b2a2a, hoodie: 0x7a4fa0, cuff: 0xe4d9ca, pants: 0x3f3550, shoes: 0xd9a24a, pack: 0xd9a24a, bow: false, scale: 0.77, skirt: true, extras: ['bindi', 'bun'], festive: { top: 0x7a4fa0, bottom: 0xd6513a, border: 0xf2c14e } };

const SOFA = { dudu: { x: 607.9, z: -3.55 }, bubu: { x: 607.9, z: -4.2 } };
const DESK = { x: 624, z: -18.5, y: 0.45 };
const BED = { top: 0.43, sitZ: -4.0, standZ: -2.85, sitX: 632.75 };
const START = { x: 266, z: 5.3 };

const VISA: MailView = {
  kind: 'visa',
  from: 'UAE Visa Services (fictional)',
  subject: 'UAE VISA APPROVED',
  fields: [
    ['Applicant', 'Bubu'],
    ['Status', 'APPROVED'],
    ['Permit type', 'Employment entry permit (sample)'],
    ['Destination', 'United Arab Emirates'],
  ],
  body: ['Dear Bubu,', 'Congratulations! Your entry permit has been approved.', 'Please keep this notice with your travel documents.', 'Wishing you a safe journey and a happy new chapter.'],
  sign: ['Regards,', 'Visa Services', '(a fictional notice for this story)'],
};

const ADCB: MailView = {
  kind: 'selection',
  from: 'ADCB Recruitment Team',
  subject: 'Congratulations – Selection Confirmation',
  fields: [],
  body: [
    'Dear Dudu,',
    'Congratulations!',
    'We are pleased to inform you that you have been selected for the position at ADCB.',
    'We appreciate your time and participation throughout the recruitment process.',
    'Further onboarding details will be communicated to you.',
  ],
  sign: ['Regards,', 'Recruitment Team', 'ADCB'],
};

const INBOX: InboxItem[] = [
  {
    id: 'news',
    from: 'Northwind Digest (fictional)',
    subject: 'Your weekly tech reading list',
    preview: 'Five articles worth your Sunday…',
    unread: false,
    mail: { kind: 'other', from: 'Northwind Digest (fictional)', subject: 'Your weekly tech reading list', fields: [], body: ['Hello Dudu,', 'Here are five articles for your weekend reading.', 'Happy reading!'], sign: ['The Digest team'] },
  },
  {
    id: 'adcb',
    from: ADCB.from,
    subject: ADCB.subject,
    preview: 'Dear Dudu, Congratulations! We are pleased to inform you…',
    unread: true,
    mail: ADCB,
  },
  {
    id: 'bills',
    from: 'City Power (fictional)',
    subject: 'Your monthly statement is ready',
    preview: 'Your statement for this month is available…',
    unread: false,
    mail: { kind: 'other', from: 'City Power (fictional)', subject: 'Your monthly statement is ready', fields: [], body: ['Dear customer,', 'Your statement for this month is ready to view.'], sign: ['Customer care'] },
  },
];

/** The framed wedding photograph (drawn in code: no external image). */
function weddingPhotoUrl(): string {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 360;
  const g = c.getContext('2d');
  if (!g) return '';
  const bg = g.createLinearGradient(0, 0, 0, 360);
  bg.addColorStop(0, '#fbe3ea');
  bg.addColorStop(1, '#f6c7d4');
  g.fillStyle = bg;
  g.fillRect(0, 0, 480, 360);
  const face = (cx: number, fur: string, bow: boolean): void => {
    g.fillStyle = fur;
    g.beginPath();
    g.arc(cx - 52, 160, 26, 0, Math.PI * 2);
    g.arc(cx + 52, 160, 26, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(cx, 215, 78, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f3d3b0';
    g.beginPath();
    g.ellipse(cx, 235, 34, 26, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#3b2417';
    g.beginPath();
    g.arc(cx - 26, 205, 6, 0, Math.PI * 2);
    g.arc(cx + 26, 205, 6, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(cx, 226, 9, 6, 0, 0, Math.PI * 2);
    g.fill();
    if (bow) {
      g.fillStyle = '#ee6fa0';
      g.beginPath();
      g.moveTo(cx + 40, 152);
      g.lineTo(cx + 78, 132);
      g.lineTo(cx + 78, 172);
      g.closePath();
      g.fill();
    }
  };
  face(160, '#a8672e', false);
  face(320, '#fffaf5', true);
  g.fillStyle = '#d6396b';
  g.font = '700 34px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('Dudu ♥ Bubu', 240, 330);
  return c.toDataURL('image/jpeg', 0.85);
}

function makeFrame(url: string): { group: THREE.Group; dispose(): void } {
  const group = new THREE.Group();
  box(group, -0.17, 0.17, 0, 0.26, -0.012, 0.012, mat(0xd8a24a, 0.4), true, false);
  const tex = new THREE.TextureLoader().load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.2), new THREE.MeshBasicMaterial({ map: tex }));
  pic.position.set(0, 0.13, 0.014);
  group.add(pic);
  return {
    group,
    dispose() {
      tex.dispose();
      pic.geometry.dispose();
      (pic.material as THREE.Material).dispose();
      group.removeFromParent();
    },
  };
}

function makeLaptop(): { group: THREE.Group; pivot: THREE.Group; screen: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  box(group, -0.17, 0.17, 0, 0.018, -0.12, 0.12, mat(0x8b8e96, 0.4), true, false);
  const pivot = new THREE.Group();
  pivot.position.set(0, 0.018, -0.12);
  box(pivot, -0.17, 0.17, 0, 0.24, -0.008, 0.008, mat(0x2b2d33, 0.5), true, false);
  const screen = new THREE.MeshStandardMaterial({ color: 0xcfe6ff, emissive: 0x8fb8f0, emissiveIntensity: 0.9, roughness: 0.4 });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.2), screen);
  scr.position.set(0, 0.12, 0.0095);
  pivot.add(scr);
  group.add(pivot);
  pivot.rotation.x = -0.28;
  return { group, pivot, screen };
}

function makeSlippers(): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-0.08, 0.08]) rbox(g, 0.1, 0.05, 0.24, x, 0.025, 0, mat(0xf29ab8, 0.8), 0.02);
  return g;
}

function makeScarf(): THREE.Group {
  const g = new THREE.Group();
  rbox(g, 0.5, 0.03, 0.16, 0, 0, 0, mat(0xf29ab8, 0.9), 0.012);
  rbox(g, 0.16, 0.03, 0.36, 0.2, -0.05, 0.1, mat(0xf29ab8, 0.9), 0.012);
  return g;
}

function makeHeartMug(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 14), mat(0xfff5ee, 0.4));
  body.position.y = 0.05;
  g.add(body);
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), mat(0xe8457a, 0.5));
  heart.position.set(0, 0.055, 0.048);
  heart.scale.set(1, 1, 0.3);
  g.add(heart);
  return g;
}

/** A glowing destination ring, beam and spinning arrow for the airport bay. */
function makeBayMarker(): { group: THREE.Group; setVisible(on: boolean): void; update(t: number): void; dispose(): void } {
  const group = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.1, 40), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  group.add(ring);
  const discMat = new THREE.MeshBasicMaterial({ color: 0xffd877, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(2.6, 40), discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.05;
  group.add(disc);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffd877, transparent: true, opacity: 0.18, depthWrite: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 9, 14, 1, true), beamMat);
  beam.position.y = 4.5;
  group.add(beam);
  const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffc94a });
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 4), arrowMat);
  arrow.rotation.x = Math.PI;
  group.add(arrow);
  group.visible = false;
  return {
    group,
    setVisible(on) {
      group.visible = on;
    },
    update(t) {
      arrow.position.y = 3.6 + Math.sin(t * 3) * 0.25;
      arrow.rotation.y = t * 1.6;
      ringMat.opacity = 0.55 + Math.sin(t * 4) * 0.2;
    },
    dispose() {
      group.removeFromParent();
      ring.geometry.dispose();
      disc.geometry.dispose();
      beam.geometry.dispose();
      arrow.geometry.dispose();
      for (const m of [ringMat, discMat, beamMat, arrowMat]) m.dispose();
    },
  };
}

/** Path memory the convoy follows: positions the player's car has actually been at, with the distance driven so far. */
interface TrailPoint {
  x: number;
  z: number;
  yaw: number;
  s: number;
}

export async function runMission2e(ctx: Mission2eCtx): Promise<void> {
  const { d, scene, nav, world, own } = ctx;
  const { dudu, bubu, audio } = d;
  const alive = () => d.isAlive();
  m2eprobe.log.length = 0;
  m2eprobe.dialogue.length = 0;
  m2eprobe.calendar.length = 0;
  m2eprobe.mails.length = 0;
  m2eprobe.titles.length = 0;
  m2eprobe.boards.length = 0;
  m2eprobe.cast.length = 0;
  m2eprobe.outfits.length = 0;
  m2eprobe.occupants = { xuv: [], swift: [] };
  m2eprobe.luggage = { loaded: 0, unloaded: 0 };
  m2eprobe.drive = { active: false, arrived: false, frames: 0, bumps: 0, scrapes: 0, maxSpeed: 0, distance: 0, minConvoyGap: Infinity, maxConvoyGap: 0, maxSwiftStep: 0, swiftOverlap: 0 };
  m2eprobe.split = { frames: 0, calls: 0 };
  m2eprobe.call = { seconds: 0 };
  m2eprobe.inbox = { reached: false, opened: [] };
  m2eprobe.plane = { maxY: 0, maxX: -Infinity, gearUp: false };
  m2eprobe.bubuOnRunway = false;
  resetInboxBridge();
  const mark = (n: number, what: string): void => {
    m2eprobe.seq = n;
    m2eprobe.log.push(`${n}:${what}`);
  };
  const say = (a: Actor, text: string, e?: Parameters<Director['say']>[2]): Promise<void> => {
    m2eprobe.dialogue.push(text);
    return d.say(a, text, e);
  };

  const home: Home2 = ctx.home ?? own(createHome2(scene, nav));
  ctx.onHome(home);
  home.group.visible = false;
  for (const l of home.lights) l.visible = false;
  const m: M2 = { d, scene, nav, world, home, own, alive };
  const fog = scene.fog instanceof THREE.Fog ? scene.fog : null;
  const fog0 = fog ? { color: fog.color.getHex(), near: fog.near, far: fog.far } : null;

  // ---------- worlds ----------
  const city: City = own(createCity(scene));
  const ext: HomeExterior = own(createHomeExterior(city.group));
  const car: Xuv3xo = own(createXuv3xo());
  const swift: SwiftCar = own(createSwift());
  const air: Airport = own(createAirport(scene));
  const uae: UaeRoom = own(createUaeRoom(scene));
  const bay = makeBayMarker();
  scene.add(bay.group);
  bay.group.position.set(AIR.xuvSpot.x, 0, AIR.xuvSpot.z + CITY_Z);
  own(bay);
  scene.add(car.group, swift.group);
  car.group.visible = false;
  swift.group.visible = false;
  city.group.visible = false;
  air.group.visible = false;
  air.field.visible = false;
  for (const l of air.lights) l.visible = false;
  uae.setVisible(false);
  m2eprobe.xuv = car;
  m2eprobe.swift = swift;
  const riders = createRiders(d, scene);
  const xr: RideCar = rideXuv(car);
  const sr: RideCar = rideSwift(swift);
  const wedding = weddingPhotoUrl();
  uae.setPhoto(wedding);

  // ---------- cast ----------
  const cast: Actor[] = [];
  const mkCast = (spec: BearSpec, name: string): Actor => {
    const rig = new BearRig(spec, name);
    rig.root.visible = false;
    scene.add(rig.root);
    own({
      dispose() {
        rig.root.removeFromParent();
      },
    });
    const a = new Actor(rig, name);
    cast.push(a);
    m2eprobe.cast.push(a);
    rig.onStep = () => audio.footstep('pave', 0.35);
    rig.setBackpack(false);
    return a;
  };
  const amma = mkCast(FAMILY_SPECS.amma, 'Amma');
  const appa = mkCast(FAMILY_SPECS.appa, 'Appa');
  const sister = mkCast(FAMILY_SPECS.sister, 'Sister');
  const bMom = mkCast(BUBU_FAMILY.mother, "Bubu's mother");
  const bDad = mkCast(BUBU_FAMILY.father, "Bubu's father");
  const bBro = mkCast(BUBU_FAMILY.brother, "Bubu's brother");
  const aunt = mkCast(AUNT_SPEC, "Bubu's aunt");
  const everyone = (): Actor[] => [dudu, bubu, ...cast];

  // ---------- camera ----------
  let camFn: ((dt: number) => void) | null = null;
  const shot = (px: number, py: number, pz: number, lx: number, ly: number, lz: number, dur: number): Promise<void> => {
    camFn = null;
    return d.camMove(V(px, py, pz), V(lx, ly, lz), dur);
  };
  const cut = (px: number, py: number, pz: number, lx: number, ly: number, lz: number): void => {
    camFn = null;
    d.camSet(V(px, py, pz), V(lx, ly, lz));
  };
  const follow = (target: () => THREE.Vector3, offset: (t: THREE.Vector3) => THREE.Vector3, look: () => THREE.Vector3, rate = 3.2): void => {
    const p = d.cameraPos();
    const l = d.cameraLook();
    camFn = (dt) => {
      const t = target();
      p.lerp(offset(t), 1 - Math.exp(-rate * dt));
      l.lerp(look(), 1 - Math.exp(-5 * dt));
      d.camSet(p.clone(), l.clone());
    };
  };

  // ---------- split-screen video call ----------
  const camA = new THREE.PerspectiveCamera(38, 1, 0.05, 400);
  const camB = new THREE.PerspectiveCamera(38, 1, 0.05, 400);
  let splitFn: ((dt: number) => void) | null = null;
  let callOn = false;
  let callT = 0;
  /** A face-on mid shot of `who`, `dist` metres in front of them and `lift` above the floor. */
  const faceCam = (cam: THREE.PerspectiveCamera, who: { x: number; z: number; y: number; heading: number }, dist: number, lift: number, side = 0, fov = 38, toward?: { x: number; z: number }): void => {
    let hx = Math.sin(who.heading);
    let hz = Math.cos(who.heading);
    if (toward) {
      // Stand between the person and the middle of the room, so the camera is never behind a wall.
      const dx = toward.x - who.x;
      const dz = toward.z - who.z;
      const l = Math.hypot(dx, dz) || 1;
      hx = dx / l;
      hz = dz / l;
    }
    cam.fov = fov;
    cam.position.set(who.x + hx * dist + hz * side, who.y + lift, who.z + hz * dist - hx * side);
    cam.lookAt(who.x, who.y + lift - 0.1, who.z);
    cam.updateProjectionMatrix();
  };
  const startCall = (ahead: () => void): void => {
    callOn = true;
    callT = 0;
    m2eprobe.split.calls++;
    d.setSplit({ a: camA, b: camB });
    d.setSunScale(0);
    d.hud.set({ call: { left: { name: 'Dudu', place: 'Home' }, right: { name: 'Bubu', place: 'UAE' }, seconds: 0 }, letterbox: false });
    splitFn = () => ahead();
  };
  const endCall = (): void => {
    callOn = false;
    splitFn = null;
    d.setSplit(null);
    d.hud.set({ call: null });
  };

  // ---------- luggage carried by hand, and the framed photographs ----------
  const frames: Array<{ dispose(): void }> = [];
  const hand = (a: Actor, obj: THREE.Object3D, side: 'R' | 'L', hang: number): void => {
    const anchor = side === 'R' ? a.rig.carry : a.rig.carryL;
    anchor.add(obj);
    obj.position.set(0, hang, 0);
    obj.rotation.set(0, Math.PI / 2, 0);
  };
  const stow = async (c: { boot: { cargo: THREE.Group } }, obj: THREE.Object3D, slot: number): Promise<void> => {
    c.boot.cargo.attach(obj);
    const from = obj.position.clone();
    const to = V(-0.1 + (slot % 2) * 0.05, 0.02 + (slot > 1 ? 0.3 : 0), -0.45 + slot * 0.42);
    const r0 = obj.rotation.clone();
    await d.tween(0.7, (u) => {
      const e = smooth(u);
      obj.position.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e + Math.sin(Math.PI * u) * 0.35, from.z + (to.z - from.z) * e);
      obj.rotation.set(r0.x * (1 - e), r0.y * (1 - e), r0.z * (1 - e));
    });
    audio.plate();
    m2eprobe.luggage.loaded++;
  };
  const unstow = async (obj: THREE.Object3D, a: Actor, side: 'R' | 'L', hang: number): Promise<void> => {
    const anchor = side === 'R' ? a.rig.carry : a.rig.carryL;
    anchor.attach(obj);
    const from = obj.position.clone();
    const to = V(0, hang, 0);
    await d.tween(0.6, (u) => {
      const e = smooth(u);
      obj.position.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e + Math.sin(Math.PI * u) * 0.2, from.z + (to.z - from.z) * e);
      obj.rotation.y += (Math.PI / 2 - obj.rotation.y) * 0.2;
    });
    obj.rotation.set(0, Math.PI / 2, 0);
    m2eprobe.luggage.unloaded++;
  };
  const suits: THREE.Group[] = [];
  const mkSuit = (scale: number, color?: number): THREE.Group => {
    const s = makeSuitcase();
    s.scale.setScalar(scale);
    if (color !== undefined) {
      const shell = s.children[0] as THREE.Mesh | undefined;
      if (shell) shell.material = mat(color, 0.4);
    }
    scene.add(s);
    ownGroup(m, s);
    suits.push(s);
    return s;
  };

  // ---------- photographs held in the hand ----------
  const frameHolds: Array<{ who: Actor | null; obj: THREE.Object3D }> = [];
  const holdFrame = (obj: THREE.Object3D, who: Actor | null): void => {
    const e = frameHolds.find((f) => f.obj === obj);
    if (e) e.who = who;
    else frameHolds.push({ who, obj });
    obj.visible = who !== null;
  };

  // ---------- main frame hook ----------
  const unhook = d.onFrame((dt, t) => {
    if (city.group.visible) city.update(dt, t);
    if (air.group.visible || air.field.visible) air.update(dt, t);
    ext.marker.update(t);
    bay.update(t);
    for (const a of cast) {
      if (!a.rig.root.visible) continue;
      if (!a.external) a.updateAuto(dt, nav);
      a.rig.mode = a.poseOverride ?? 'idle';
      a.rig.speed = a.speed;
      a.rig.update(dt);
      a.sync();
    }
    if (callOn) {
      callT += dt;
      m2eprobe.split.frames++;
      m2eprobe.call.seconds = callT;
      const sec = Math.floor(callT);
      const cur = d.hud.get().call;
      if (cur && cur.seconds !== sec) d.hud.set({ call: { ...cur, seconds: sec } });
      splitFn?.(dt);
    }
    for (const f of frameHolds) {
      if (!f.who) continue;
      const h = f.who.heading;
      f.obj.position.set(f.who.x + Math.sin(h) * 0.36, f.who.y + 0.74 + Math.sin(t * 1.3) * 0.006, f.who.z + Math.cos(h) * 0.36);
      f.obj.rotation.set(-0.35, h + Math.PI, 0);
    }
    camFn?.(dt);
  });

  // ---------- helpers ----------
  const burst = (x: number, y: number, z: number, n: number): void => d.fx.burst(V(x, y, z), n);
  const resetActors = (): void => {
    for (const a of [dudu, bubu]) {
      a.goal = null;
      a.lookAt = null;
      a.poseOverride = null;
      a.external = false;
      a.speed = 0;
      a.y = 0;
      a.rig.root.removeFromParent();
      scene.add(a.rig.root);
      a.rig.root.visible = true;
      a.rig.belt.visible = false;
      a.rig.setHeadTurn(0);
      a.rig.setPhone(false);
      a.rig.setBackpack(false);
    }
    for (const a of cast) {
      a.goal = null;
      a.poseOverride = null;
      a.external = false;
      a.speed = 0;
      a.y = 0;
      a.rig.root.removeFromParent();
      scene.add(a.rig.root);
      a.rig.belt.visible = false;
      a.rig.root.visible = false;
    }
    d.setExpr(dudu, 'neutral');
    d.setExpr(bubu, 'happy');
  };
  const setSky = (k: 'morning' | 'day' | 'warm' | 'dusk' | 'night'): void => {
    if (k === 'morning') {
      world.setSkyLook([0.5, 0.7, 1.0], [1.0, 0.9, 0.78], [1.0, 0.86, 0.6]);
      world.sun.color.setHex(0xffe2b0);
    } else if (k === 'day') {
      world.setSkyLook([0.4, 0.66, 1.0], [0.78, 0.9, 1.0], [0.95, 0.96, 0.88]);
      world.sun.color.setHex(0xfff2dc);
    } else if (k === 'warm') {
      world.setSkyLook([0.42, 0.62, 0.95], [0.95, 0.85, 0.7], [1.0, 0.82, 0.55]);
      world.sun.color.setHex(0xffd9a0);
    } else if (k === 'dusk') {
      world.setSkyLook([0.3, 0.32, 0.6], [0.96, 0.58, 0.46], [1.0, 0.72, 0.46]);
      world.sun.color.setHex(0xff9a6a);
    } else {
      world.setSkyLook([0.05, 0.07, 0.18], [0.12, 0.14, 0.3], [0.3, 0.3, 0.5]);
      world.sun.color.setHex(0x8f9ad8);
    }
  };
  const setFog = (color: number, near: number, far: number): void => {
    if (fog) {
      fog.color.setHex(color);
      fog.near = near;
      fog.far = far;
    }
  };
  type Place = 'home' | 'city' | 'airport' | 'uae' | 'none';
  const showPlace = (p: Place): void => {
    home.group.visible = p === 'home';
    for (const l of home.lights) l.visible = p === 'home';
    city.group.visible = p === 'city' || p === 'airport';
    air.group.visible = p === 'airport' || p === 'city';
    for (const l of air.lights) l.visible = p === 'airport';
    audio.setCity(p === 'city' ? 0.45 : p === 'airport' ? 0.3 : 0);
    car.group.visible = p === 'city' || p === 'airport';
    swift.group.visible = p === 'city' || p === 'airport';
    if (p === 'home') home.enableDaylight(true);
    if (p !== 'airport') air.field.visible = false;
    if (fog0) setFog(fog0.color, fog0.near, fog0.far);
  };
  const furnishHome = (): void => {
    for (const [k, g] of Object.entries(home.sets) as Array<[string, THREE.Group]>) {
      g.visible = k !== 'boxes';
      g.scale.set(1, 1, 1);
    }
    for (const it of home.decor) {
      it.obj.visible = true;
      it.obj.scale.set(1, 1, 1);
    }
  };
  let curLook: Look = LOOKS.day;
  const setHomeLook = (l: Look): void => {
    curLook = l;
    home.setLook(l);
    d.setAmbient(l.hemi);
  };
  const lookTo = (to: Look, dur: number): Promise<void> => {
    const from = curLook;
    return d.tween(dur, (u) => {
      const l = mixLook(from, to, u);
      home.setLook(l);
      d.setAmbient(l.hemi);
    }).then(() => {
      curLook = to;
    });
  };
  let flips = 0;
  const calendar = (month: string, day: number, caption: string | null): void => {
    flips++;
    d.hud.set({ calendar: { month, day, flips, caption } });
    m2eprobe.calendar.push(`${month} ${day}${caption ? ` – ${caption}` : ''}`);
    audio.pageFlip();
  };
  const showMail = async (mail: MailView, secs: number): Promise<void> => {
    d.hud.set({ mail });
    m2eprobe.mails.push(`${mail.kind}:${mail.subject}`);
    audio.blip();
    await d.wait(secs);
    d.hud.set({ mail: null });
  };
  const title = async (main: string, sub: string | null, secs: number): Promise<void> => {
    m2eprobe.titles.push(sub ? `${main} | ${sub}` : main);
    d.hud.set({ title: { main, sub } });
    await d.wait(secs);
  };
  const hugPair = async (a: Actor, b: Actor, x: number, z: number, secs = 1.8): Promise<void> => {
    a.goal = null;
    b.goal = null;
    a.place(x, z, a.y, -Math.PI / 2);
    b.place(x + 0.64, z, b.y, Math.PI / 2);
    a.poseOverride = 'hugStand';
    b.poseOverride = 'leanStand';
    audio.chime();
    audio.softKiss();
    burst(x + 0.32, 1.5, z, 5);
    await d.wait(secs);
    a.poseOverride = null;
    b.poseOverride = null;
  };
  const sofaSit = (a: Actor, who: 'dudu' | 'bubu', pose: PoseMode): void => {
    a.goal = null;
    a.place(SOFA[who].x, SOFA[who].z, 0.44, Math.PI / 2);
    a.poseOverride = pose;
  };
  /** Walks round the back of the car to a door on the far side (the driver's), then climbs in. */
  const around = async (c: RideCar, a: Actor, door: DoorId): Promise<void> => {
    const st = c.doorStand[door];
    const back = riders.carW(c, -3.6, st.z * 1.25);
    await a.walkTo(back.x, back.z, 1.7);
  };
  const boardAt = async (c: RideCar, a: Actor, seat: SeatId, door: DoorId, pose: 'drive' | 'sit', walkAround: boolean): Promise<void> => {
    if (walkAround) await around(c, a, door);
    await riders.board(c, a, seat, door, pose);
  };

  // ---------- Dudu's desk (the second bedroom) ----------
  const lap = makeLaptop();
  lap.group.position.set(DESK.x, 0.78, -19.15);
  lap.group.visible = false;
  scene.add(lap.group);
  ownGroup(m, lap.group);
  const homeFrame = makeFrame(wedding);
  own(homeFrame);
  scene.add(homeFrame.group);
  homeFrame.group.visible = false;
  frames.push(homeFrame);
  const slippers = makeSlippers();
  slippers.position.set(599.3, 0.0, -2.2);
  slippers.rotation.y = 0.5;
  slippers.visible = false;
  scene.add(slippers);
  ownGroup(m, slippers);
  const scarf = makeScarf();
  scarf.position.set(607.55, 0.56, -4.6);
  scarf.visible = false;
  scene.add(scarf);
  ownGroup(m, scarf);
  const bmug = makeHeartMug();
  bmug.position.set(613.6, 0.78, -14.4);
  bmug.visible = false;
  scene.add(bmug);
  ownGroup(m, bmug);
  const deskSeat = (a: Actor): void => {
    a.goal = null;
    a.place(DESK.x, DESK.z, DESK.y, Math.PI);
    a.poseOverride = 'type';
  };
  const openLaptop = (on: boolean, dur = 0.9): Promise<void> => {
    const from = on ? 1.45 : -0.28;
    const to = on ? -0.28 : 1.45;
    audio.blip();
    return d.tween(dur, (u) => {
      lap.pivot.rotation.x = from + (to - from) * easeInOut(u);
      lap.screen.emissiveIntensity = on ? 0.9 * u : 0.9 * (1 - u);
    });
  };

  // =========================================================================================
  // 1. THE VISA
  // =========================================================================================
  mark(1, 'visa approved');
  d.hud.set({ step: 1, mission: 'MISSION 2 – UNTIL WE MEET AGAIN', letterbox: true, hud: false, controls: false, fade: 1, mail: null, sign: null, title: null, banner: null, call: null, inbox: null, notice: null });
  d.setCompanionFollow(false);
  resetActors();
  showPlace('home');
  furnishHome();
  setSky('day');
  d.setSunScale(1);
  home.frontDoor.rotation.y = 0;
  setHomeLook(LOOKS.day);
  const blap = makeLaptop();
  blap.group.position.set(608.55, 0.6, -4.0);
  blap.group.rotation.y = Math.PI / 2;
  scene.add(blap.group);
  ownGroup(m, blap.group);
  dudu.rig.root.visible = true;
  bubu.rig.root.visible = true;
  sofaSit(bubu, 'bubu', 'sitChair');
  d.setExpr(bubu, 'neutral');
  deskSeat(dudu);
  lap.group.visible = true;
  lap.pivot.rotation.x = -0.28;
  d.setExpr(dudu, 'neutral');
  cut(613.4, 1.5, -1.0, 607.9, 0.95, -4.2);
  await d.fade(0, 1.2);
  await d.wait(1.2);
  audio.chime();
  m2eprobe.log.push('notice:UAE VISA APPROVED');
  d.hud.set({ notice: { title: 'UAE VISA APPROVED', body: 'Your entry permit has been approved. (fictional notification)' } });
  d.setExpr(bubu, 'surprised');
  await shot(611.6, 1.35, -2.9, 608.0, 0.95, -4.2, 1.8);
  await d.wait(1.4);
  d.hud.set({ notice: null });
  await showMail(VISA, 4.4);
  d.setExpr(bubu, 'excited');
  burst(607.9, 1.5, -4.2, 5);
  audio.chime();
  await d.wait(0.5);
  // she calls him
  bubu.rig.setPhone(true);
  dudu.rig.setPhone(true);
  audio.blip();
  await d.wait(0.6);
  await say(bubu, 'Dudu! My UAE visa is approved!', 'excited');
  cut(626.6, 1.4, -19.5, 624.0, 1.15, -18.7);
  d.setExpr(dudu, 'surprised');
  await say(dudu, 'Really?!', 'surprised');
  cut(613.4, 1.5, -1.0, 607.9, 0.95, -4.2);
  await say(bubu, "Yes! It's finally happening!", 'excited');
  // he runs to her
  dudu.rig.setPhone(false);
  bubu.rig.setPhone(false);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  bubu.place(609.4, -4.4, 0, Math.PI / 2);
  follow(
    () => V(dudu.x, 1.3, dudu.z),
    () => V(616.0, 1.9, -6.5),
    () => V(610.5, 1.1, -4.2),
  );
  lap.group.visible = false;
  dudu.place(DESK.x, DESK.z + 0.6, 0, Math.PI);
  await goHome(m, dudu, 611.4, -4.2, 2.6);
  camFn = null;
  dudu.heading = Math.atan2(bubu.x - dudu.x, bubu.z - dudu.z);
  bubu.heading = Math.atan2(dudu.x - bubu.x, dudu.z - bubu.z);
  d.setExpr(dudu, 'excited');
  await d.wait(0.3);
  cut(613.8, 1.55, -1.6, 610.5, 1.1, -4.2);
  await hugPair(dudu, bubu, 610.4, -4.2, 2.0);
  d.setExpr(dudu, 'love');
  d.setExpr(bubu, 'love');
  await shot(612.6, 1.4, -3.4, 611.0, 1.2, -4.2, 2.0);
  await say(dudu, "I'm so happy for you.", 'happy');
  d.setExpr(dudu, 'sad');
  d.setExpr(bubu, 'sad');
  await say(dudu, "But I'm going to miss you.", 'sad');
  await shot(612.0, 1.35, -3.6, 610.9, 1.25, -4.2, 1.6);
  await say(bubu, "We'll be together again soon. I promise.", 'love');
  await d.wait(0.8);
  await d.fade(1, 1.0);
  if (!alive()) return;

  // =========================================================================================
  // 2. PREPARING TO LEAVE
  // =========================================================================================
  mark(2, 'packing');
  d.hud.set({ step: 2 });
  scarf.visible = true;
  slippers.visible = true;
  resetActors();
  setHomeLook(LOOKS.morning);
  setSky('morning');
  dudu.place(618.8, -5.6, 0, -Math.PI / 2);
  bubu.place(630.6, -2.85, 0, -Math.PI / 2);
  d.setExpr(dudu, 'content');
  d.setExpr(bubu, 'content');
  // the open suitcases lie on the bed
  const case1 = mkSuit(1.0);
  const case2 = mkSuit(0.85, 0xd6567a);
  const cabin = mkSuit(0.62, 0x3a3f4a);
  for (const [s, x, z, ry] of [[case1, 633.2, -5.4, Math.PI / 2], [case2, 634.4, -3.9, Math.PI / 2], [cabin, 632.5, -3.6, Math.PI / 2]] as Array<[THREE.Group, number, number, number]>) {
    s.position.set(x, BED.top + 0.16, z);
    s.rotation.set(Math.PI / 2, 0, ry);
  }
  const clothes: THREE.Mesh[] = [];
  const clothMat = [mat(0xf6c3d3, 0.9), mat(0xb8d6ee, 0.9), mat(0xf4e3a8, 0.9), mat(0xcfe8c8, 0.9)];
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.26), clothMat[i] ?? clothMat[0]);
    c.position.set(633.2 + (i % 2) * 0.1, BED.top + 1.5, -5.4 + (i > 1 ? 0.2 : -0.2));
    c.visible = false;
    scene.add(c);
    ownGroup(m, c);
    clothes.push(c);
  }
  cut(626.0, 1.9, -1.6, 633.0, 0.7, -4.8);
  await d.fade(0, 1.0);
  await shot(627.2, 1.75, -1.9, 633.0, 0.75, -4.6, 2.4);
  // Bubu packs clothes from the wardrobe side
  for (let i = 0; i < clothes.length; i++) {
    const c = clothes[i];
    if (!c) continue;
    await bubu.walkTo(631.2, -2.85, 1.3);
    bubu.heading = Math.PI / 2;
    c.visible = true;
    audio.rustle();
    const y0 = c.position.y;
    await d.tween(0.7, (u) => {
      c.position.y = y0 + (BED.top + 0.34 - y0) * easeInOut(u);
    });
    c.visible = i < 3;
    await bubu.walkTo(629.6, -2.85, 1.3);
  }
  d.setExpr(bubu, 'happy');
  // Dudu brings the documents and checks the list with her
  await goHome(m, dudu, 630.2, -2.85, 1.6);
  dudu.heading = Math.PI / 2;
  cut(627.6, 1.7, -1.5, 631.0, 1.2, -2.85);
  dudu.rig.setPhone(true);
  bubu.rig.setPhone(true);
  d.toast('Passport ✓   Phone ✓   Documents ✓');
  audio.ding();
  await d.wait(2.4);
  dudu.rig.setPhone(false);
  bubu.rig.setPhone(false);
  d.toast("Tickets ✓   Charger ✓   Dudu's hoodie ✓");
  d.setExpr(bubu, 'shy');
  await d.wait(1.8);
  // the wedding photograph goes in last
  homeFrame.group.visible = true;
  homeFrame.group.position.set(630.5, 1.2, -2.4);
  homeFrame.group.rotation.set(-0.2, -0.5, 0);
  dudu.place(630.0, -2.85, 0, Math.PI / 2);
  bubu.place(631.4, -2.85, 0, -Math.PI / 2);
  await shot(628.8, 1.75, -1.2, 630.7, 1.3, -2.6, 1.6);
  await d.wait(1.8);
  d.setExpr(dudu, 'content');
  await d.wait(0.6);
  homeFrame.group.visible = false;
  // a last quiet moment on the edge of the bed
  case1.visible = case2.visible = cabin.visible = false;
  for (const c of clothes) c.visible = false;
  for (const [a, x] of [[dudu, BED.sitX], [bubu, BED.sitX + 1.2]] as Array<[Actor, number]>) {
    a.goal = null;
    a.place(x, BED.sitZ, BED.top, 0);
    a.poseOverride = 'sitEdge';
  }
  audio.rustle();
  d.setExpr(dudu, 'sad');
  d.setExpr(bubu, 'content');
  await shot(633.6, 1.45, -1.8, 633.4, 0.95, -4.0, 2.4);
  await d.wait(3.0);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  // the luggage goes out
  const out1 = mkSuit(1.0);
  const out2 = mkSuit(0.85, 0xd6567a);
  const out3 = mkSuit(0.62, 0x3a3f4a);
  dudu.place(633.0, BED.standZ, 0, Math.PI);
  bubu.place(634.2, BED.standZ, 0, Math.PI);
  hand(dudu, out1, 'R', -0.02);
  hand(dudu, out2, 'L', -0.02);
  hand(bubu, out3, 'R', -0.02);
  bubu.rig.setBackpack(true);
  follow(
    () => V(dudu.x, 1.2, dudu.z),
    () => V(dudu.x + 3.4, 2.2, dudu.z + 1.2),
    () => V(dudu.x - 1.5, 1.0, dudu.z),
  );
  void goHome(m, bubu, 600.4, -3.5, 1.5);
  await goHome(m, dudu, 599.8, -3.0, 1.55);
  camFn = null;
  await d.fade(1, 0.9);
  if (!alive()) return;


  // =========================================================================================
  // 3. TWO CARS
  // =========================================================================================
  mark(3, 'two cars');
  d.hud.set({ step: 3, letterbox: true, hud: false, controls: false });
  showPlace('city');
  setSky('morning');
  d.setSunScale(1);
  d.setAmbient(null);
  d.setFocus(ext.carSpot);
  city.removeVehicles((v) => v.axis === 'x' && Math.abs(v.pos - ext.carSpot.x) < 130);
  const luggageHolders = [dudu, bubu];
  void luggageHolders;
  resetActors();
  car.group.position.set(ext.carSpot.x, 0, ext.carSpot.z);
  car.group.rotation.y = Math.PI;
  car.setBoot(0);
  car.setHeadlights(false);
  car.update(0.001, 0, 0, 0);
  swift.group.position.set(ext.carSpot.x + 9.6, 0, ext.carSpot.z);
  swift.group.rotation.y = Math.PI;
  swift.setBoot(0);
  swift.setHeadlights(false);
  swift.update(0.001, 0, 0, 0);
  const padZ = 9.5 + CITY_Z;
  const gather: Array<[Actor, number]> = [[amma, -2.2], [appa, -0.9], [sister, 0.6], [bMom, 11.4], [bDad, 12.8], [bBro, 14.2], [aunt, 15.6]];
  for (const [a, dx] of gather) {
    a.rig.root.visible = true;
    a.place(HOME_X + dx, padZ, 0, dx < 6 ? Math.PI / 2 : Math.PI / 2);
    d.setExpr(a, 'happy');
  }
  // Dudu and Bubu step out of the building with the luggage
  for (const s of suits) s.visible = false;
  const o1 = mkSuit(1.0);
  const o2 = mkSuit(0.85, 0xd6567a);
  const o3 = mkSuit(0.62, 0x3a3f4a);
  hand(dudu, o1, 'R', -0.02);
  hand(dudu, o2, 'L', -0.02);
  hand(bubu, o3, 'R', -0.02);
  bubu.rig.setBackpack(true);
  dudu.place(HOME_X + 1.4, 11.2 + CITY_Z, 0, Math.PI);
  bubu.place(HOME_X + 2.4, 11.2 + CITY_Z, 0, Math.PI);
  d.setExpr(dudu, 'content');
  d.setExpr(bubu, 'content');
  cut(HOME_X + 22, 3.4, 1.0 + CITY_Z, HOME_X + 8, 1.2, 8.4 + CITY_Z);
  await d.fade(0, 1.1);
  await shot(HOME_X + 20, 3.0, 2.0 + CITY_Z, HOME_X + 7, 1.1, 7.6 + CITY_Z, 3.4);
  // the two cars, parked: the XUV in front, the Swift behind it
  await shot(HOME_X + 12, 1.7, 14.0 + CITY_Z, HOME_X + 11, 1.0, 5.6 + CITY_Z, 2.6);
  // luggage into the XUV's boot
  void dudu.walkTo(HOME_X + 4.4, 7.7 + CITY_Z, 1.5);
  void bubu.walkTo(HOME_X + 5.6, 7.7 + CITY_Z, 1.5);
  cut(HOME_X + 7.2, 1.9, 12.4 + CITY_Z, HOME_X + 11.6, 0.9, 6.2 + CITY_Z);
  await d.wait(2.4);
  await d.tween(0.9, (u) => car.setBoot(easeInOut(u)));
  audio.carDoor();
  await dudu.walkTo(HOME_X + 11.4, 5.6 + CITY_Z, 1.4);
  dudu.heading = Math.PI / 2 * -1;
  await shot(HOME_X + 14.0, 1.8, 9.6 + CITY_Z, HOME_X + 9.8, 0.8, 5.6 + CITY_Z, 1.6);
  await stow(car, o1, 0);
  await stow(car, o2, 1);
  void bubu.walkTo(HOME_X + 11.2, 7.0 + CITY_Z, 1.4);
  await d.wait(1.4);
  await stow(car, o3, 2);
  d.setExpr(bubu, 'happy');
  bubu.rig.setBackpack(false);
  await d.tween(0.8, (u) => car.setBoot(1 - easeInOut(u)));
  audio.doorClose();
  // everyone gets in
  mark(3, 'boarding');
  void bubu.walkTo(HOME_X + 12.4, 8.4 + CITY_Z, 1.5);
  const xuvPeople: Array<[Actor, SeatId, DoorId, 'drive' | 'sit', boolean]> = [
    [amma, 'front', 'fl', 'sit', false],
    [appa, 'rearL', 'rl', 'sit', false],
    [sister, 'rearM', 'rl', 'sit', false],
    [dudu, 'driver', 'fr', 'drive', true],
  ];
  const swiftPeople: Array<[Actor, SeatId, DoorId, 'drive' | 'sit', boolean]> = [
    [bMom, 'front', 'fl', 'sit', false],
    [bubu, 'rearL', 'rl', 'sit', false],
    [bBro, 'rearM', 'rl', 'sit', false],
    [aunt, 'rearR', 'rl', 'sit', false],
    [bDad, 'driver', 'fr', 'drive', true],
  ];
  cut(HOME_X + 13.0, 2.6, 13.4 + CITY_Z, HOME_X + 11.4, 0.9, 5.6 + CITY_Z);
  const chain = async (c: RideCar, list: Array<[Actor, SeatId, DoorId, 'drive' | 'sit', boolean]>, log: string[]): Promise<void> => {
    for (const [a, seat, door, pose, wa] of list) {
      if (!alive()) return;
      await boardAt(c, a, seat, door, pose, wa);
      log.push(a.name);
    }
  };
  follow(
    () => V(HOME_X + 11.6, 1.0, 5.6 + CITY_Z),
    () => V(HOME_X + 14.5, 3.4, 12.4 + CITY_Z),
    () => V(HOME_X + 11.6, 0.9, 5.6 + CITY_Z),
    1.6,
  );
  await Promise.all([chain(xr, xuvPeople, m2eprobe.occupants.xuv), chain(sr, swiftPeople, m2eprobe.occupants.swift)]);
  camFn = null;
  d.setExpr(dudu, 'content');
  car.setHeadlights(true);
  swift.setHeadlights(true);
  audio.engineStart();
  await d.wait(0.8);
  // both cars pull away together (wide shot)
  mark(3, 'leaving');
  audio.startEngine();
  const roll = (c: { group: THREE.Group; update(dt: number, v: number, s: number, a: number): void }, x0: number, x1: number, e0: number, e1: number): ((u: number) => void) => {
    return (u) => {
      const k = Math.max(0, Math.min(1, (u - e0) / (e1 - e0)));
      const e = k * k * (3 - 2 * k);
      c.group.position.x = x0 + (x1 - x0) * e;
      c.update(0.016, (Math.abs(x1 - x0) / 7) * 1.5 * Math.sin(Math.PI * k * 0.5 + 0.2), 0, 0);
    };
  };
  const rx0 = ext.carSpot.x;
  const toX = rx0 - 80;
  const rollX = roll(car, rx0, toX, 0, 1);
  const rollS = roll(swift, rx0 + 9.6, toX + 9.6, 0.1, 1);
  follow(
    () => V((car.group.position.x + swift.group.position.x) / 2, 1.0, car.group.position.z),
    (t) => V(t.x + 6.0, 4.2, car.group.position.z - 14.0),
    () => V(car.group.position.x - 6, 1.1, car.group.position.z),
    1.8,
  );
  d.hud.set({ title: { main: 'Destination: Airport', sub: null } });
  await d.tween(7.0, (u) => {
    rollX(u);
    rollS(u);
    audio.setEngine(0.2 + 0.4 * Math.sin(Math.PI * Math.min(1, u * 1.2)), 0.5);
  });
  d.hud.set({ title: null });
  camFn = null;
  audio.stopEngine();
  await d.fade(1, 0.9);
  if (!alive()) return;

  // =========================================================================================
  // 4. THE DRIVE TO THE AIRPORT (playable) – the Swift follows in convoy
  // =========================================================================================
  mark(4, 'drive');
  d.hud.set({ step: 4 });
  showPlace('airport');
  air.group.visible = true;
  setSky('day');
  setFog(0xbfd8ee, 90, 420);
  city.removeVehicles((v) => v.axis === 'x' && v.dir < 0 && v.pos > 225 && v.pos < 290);
  city.removeVehicles((v, i) => v.axis === 'x' && v.dir < 0 && Math.abs(v.lane - 5.3) < 0.5 && i % 2 === 0);
  const phys = new CarPhysics();
  phys.road = (x, z) => onRoad(x, z) || airRoad(x, z);
  phys.zOff = CITY_Z;
  const cam = new DriveCamera();
  const proxy: Vehicle = { group: new THREE.Group(), axis: 'x', dir: -1, lane: START.z, pos: START.x, speed: 0, vmax: 22, len: CAR.length, kind: 'car', external: true, halfWidth: CAR.width / 2 };
  const swiftProxy: Vehicle = { group: new THREE.Group(), axis: 'x', dir: -1, lane: START.z, pos: START.x + 8.5, speed: 0, vmax: 22, len: SWIFT.length, kind: 'car', external: true, halfWidth: SWIFT.width / 2 };
  city.vehicles.push(proxy, swiftProxy);
  phys.place(START.x, START.z, Math.PI);
  car.group.visible = true;
  swift.group.visible = true;
  car.setBoot(0);
  swift.setBoot(0);
  applyCar(car, phys);
  car.setHeadlights(false);
  swift.setHeadlights(false);
  // everyone is already seated; re-seat them in the cars at the start of the route
  for (const [a, seat, , pose] of xuvPeople) riders.mount(xr, a, seat, pose);
  for (const [a, seat, , pose] of swiftPeople) riders.mount(sr, a, seat, pose);
  for (const a of [dudu, bubu, ...cast]) a.rig.root.visible = true;
  // the convoy's memory of the road
  const trail: TrailPoint[] = [];
  for (let i = 60; i >= 0; i--) trail.push({ x: START.x + i * 0.25, z: START.z, yaw: Math.PI, s: -i * 0.25 });
  let sNow = 0;
  let sSwift = -8.5;
  let ti = 0;
  let swiftV = 0;
  let lastYaw = Math.PI;
  let swiftX = START.x + 8.5;
  let swiftZ = START.z;
  let swiftYaw = Math.PI;
  const trailAt = (s: number): { x: number; z: number; yaw: number } => {
    while (ti + 1 < trail.length && (trail[ti + 1]?.s ?? Infinity) <= s) ti++;
    const a = trail[ti];
    const b = trail[ti + 1];
    if (!a) return { x: START.x, z: START.z, yaw: Math.PI };
    if (!b) return { x: a.x, z: a.z, yaw: a.yaw };
    const f = Math.max(0, Math.min(1, (s - a.s) / Math.max(1e-6, b.s - a.s)));
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, yaw: a.yaw + angleDiff(b.yaw, a.yaw) * f };
  };
  swift.group.position.set(swiftX, 0, swiftZ + CITY_Z);
  swift.group.rotation.y = swiftYaw;
  bay.setVisible(true);
  const bayWorld = V(AIR.xuvSpot.x, 0, AIR.xuvSpot.z + CITY_Z);
  d.setFocus(V(phys.x, 0, phys.z + CITY_Z));
  d.hud.set({ letterbox: false });
  const dpos = new THREE.Vector3();
  const dlook = new THREE.Vector3();
  cam.reset();
  cam.update(1, phys, dpos, dlook, CAR.seatY);
  cut(dpos.x, dpos.y, dpos.z, dlook.x, dlook.y, dlook.z);
  await d.fade(0, 1.0);
  d.setDriving(true);
  d.beginControl();
  d.setCompanionFollow(false);
  d.objective('Destination: Airport', "Follow the airport signs. Your family's Swift is right behind you.", 4);
  d.hud.set({ hud: true, controls: true, driving: { kmh: 0, gear: 'N', cam: 'Chase', braking: false, message: null } });
  d.toast('W/S drive · A/D steer · Space brake · C camera');
  audio.startEngine();
  m2eprobe.drive.active = true;
  const zone = { x0: AIR.xuvSpot.x - 4.5, x1: AIR.xuvSpot.x + 4.5, z0: 8.2 + CITY_Z, z1: 13.4 + CITY_Z };
  let stillT = 0;
  let toastCool = 0;
  let lastBump = -9;
  let tAll = 0;
  let finished = false;
  let hornT = 0;
  let arrived!: () => void;
  const arrivedP = new Promise<void>((res) => {
    arrived = res;
  });
  const convoy = (dt: number): void => {
    const gap = sNow - sSwift;
    let want = Math.abs(phys.v) + (gap - 8.5) * 0.9;
    want = Math.max(0, Math.min(want, 24));
    // the Swift keeps a safe distance from any car in front of it, too
    for (const v of city.vehicles) {
      if (v.external || v.axis !== 'x' || v.dir !== -1) continue;
      if (Math.abs(v.lane - swiftZ) > 2.0) continue;
      const ahead = swiftX - v.pos - (v.len + SWIFT.length) / 2;
      if (ahead > -0.5 && ahead < 9) want = Math.min(want, Math.max(0, v.speed + (ahead - 4.5) * 0.7));
    }
    swiftV += (want - swiftV) * (1 - Math.exp(-3.2 * dt));
    if (swiftV < 0.03 && want < 0.05) swiftV = 0;
    sSwift += swiftV * dt;
    // never closer than a car length plus a margin to the player
    if (sNow - sSwift < 6.9) sSwift = sNow - 6.9;
    const p = trailAt(sSwift);
    const step = Math.hypot(p.x - swiftX, p.z - swiftZ);
    m2eprobe.drive.maxSwiftStep = Math.max(m2eprobe.drive.maxSwiftStep, step);
    const dyaw = angleDiff(p.yaw, swiftYaw);
    swiftX = p.x;
    swiftZ = p.z;
    swiftYaw = p.yaw;
    swift.group.position.set(swiftX, 0, swiftZ + CITY_Z);
    swift.group.rotation.y = swiftYaw;
    swift.setBrake(want < swiftV - 0.4);
    swift.update(dt, swiftV, Math.max(-1, Math.min(1, -(dyaw / Math.max(dt, 1e-3)) * 0.5)), want - swiftV);
    swiftProxy.pos = swiftX;
    swiftProxy.lane = swiftZ;
    swiftProxy.speed = swiftV;
    const euclid = Math.hypot(swiftX - phys.x, swiftZ - phys.z);
    m2eprobe.drive.minConvoyGap = Math.min(m2eprobe.drive.minConvoyGap, euclid);
    m2eprobe.drive.maxConvoyGap = Math.max(m2eprobe.drive.maxConvoyGap, euclid);
    // overlap in the player's own frame: along the car and across it
    const pfx = Math.cos(phys.yaw);
    const pfz = -Math.sin(phys.yaw);
    const ddx = swiftX - phys.x;
    const ddz = swiftZ - phys.z;
    const along = Math.abs(ddx * pfx + ddz * pfz);
    const across = Math.abs(-ddx * pfz + ddz * pfx);
    if (along < (CAR.length + SWIFT.length) / 2 - 0.15 && across < (CAR.width + SWIFT.width) / 2 - 0.15) m2eprobe.drive.swiftOverlap++;
  };
  const driveHook = d.onFrame((dt) => {
    if (!m2eprobe.drive.active) return;
    tAll += dt;
    m2eprobe.drive.frames++;
    if (!finished) {
      const live = d.driveInput();
      const inp = m2eprobe.autoInput ? m2eprobe.autoInput(phys, city) : { throttle: live.throttle, steer: live.steer, brake: live.brake };
      if (live.camToggle) {
        const mode = cam.toggle();
        d.hud.set({ driving: { ...(d.hud.get().driving ?? { kmh: 0, gear: 'N', braking: false, message: null }), cam: mode === 'chase' ? 'Chase' : 'Cockpit' } });
      }
      const px = phys.x;
      const pz = phys.z;
      const ev = phys.step(Math.min(dt, 0.05), inp, city.vehicles, 20);
      // reversing into the convoy is not allowed
      if (phys.v < 0 && Math.hypot(swiftX - phys.x, swiftZ - phys.z) < 6.4) {
        phys.x = px;
        phys.z = pz;
        phys.v = 0;
      }
      const moved = Math.hypot(phys.x - px, phys.z - pz);
      m2eprobe.drive.distance += moved;
      if (phys.v >= -0.05) {
        sNow += moved;
        const last = trail[trail.length - 1];
        if (!last || Math.hypot(phys.x - last.x, phys.z - last.z) >= 0.3) trail.push({ x: phys.x, z: phys.z, yaw: phys.yaw, s: sNow });
      }
      proxy.pos = phys.x;
      proxy.lane = phys.z;
      proxy.speed = Math.abs(phys.v);
      toastCool -= dt;
      hornT -= dt;
      if (ev.bump > 0.05 && tAll - lastBump > 0.4) {
        lastBump = tAll;
        m2eprobe.drive.bumps++;
        audio.horn();
        cam.bump(ev.bump * 1.6);
        if (toastCool <= 0) {
          d.toast('Mind the traffic!');
          toastCool = 2.5;
        }
      }
      if (ev.scrape) {
        m2eprobe.drive.scrapes++;
        cam.bump(0.5);
        if (toastCool <= 0) {
          d.toast('Stay on the road');
          toastCool = 2.5;
        }
      }
      m2eprobe.drive.maxSpeed = Math.max(m2eprobe.drive.maxSpeed, Math.abs(phys.v));
      lastYaw = phys.yaw;
      applyCar(car, phys);
      car.setBrake(inp.brake || (inp.throttle < -0.05 && phys.v > 0.3));
      car.update(dt, phys.v, phys.steer / 0.62, Math.max(-9, Math.min(6, phys.accel)));
      dudu.rig.rep = phys.steer / 0.62;
      dudu.x = phys.x;
      dudu.z = phys.z + CITY_Z;
      cam.update(dt, phys, dpos, dlook, CAR.seatY);
      d.camSet(dpos.clone(), dlook.clone());
      d.setFocus(V(phys.x, 0, phys.z + CITY_Z));
      audio.setEngine(Math.min(1, Math.abs(phys.v) / 22), 0.5 + 0.3 * Math.max(0, inp.throttle));
      const gear = phys.v < -0.2 ? 'R' : Math.abs(phys.v) < 0.2 && !inp.throttle ? 'N' : 'D';
      d.hud.set({ driving: { kmh: Math.round(phys.kmh), gear, cam: cam.mode === 'chase' ? 'Chase' : 'Cockpit', braking: inp.brake, message: null } });
      d.setGuide({ x: bayWorld.x, z: bayWorld.z, label: 'Airport' });
      const wz = phys.z + CITY_Z;
      const inZone = phys.x >= zone.x0 && phys.x <= zone.x1 && wz >= zone.z0 && wz <= zone.z1 && Math.cos(phys.yaw) < -0.85;
      if (inZone && Math.abs(phys.v) < 1.2) stillT += dt;
      else stillT = 0;
      if (stillT > 0.8) {
        finished = true;
        arrived();
      }
    }
    convoy(dt);
  });
  void lastYaw;
  await arrivedP;
  m2eprobe.drive.arrived = true;
  d.setDriving(false);
  d.endControl();
  d.setGuide(null);
  d.hud.set({ driving: null, controls: false, hud: false, letterbox: true, prompt: null, promptTouch: null, guide: null });
  d.objective('', null, 4);
  bay.setVisible(false);
  car.setBrake(true);
  phys.v = 0;
  car.update(0.05, 0, 0, -2);
  audio.stopEngine();
  d.setAmbient(null);
  // the Swift settles behind the XUV
  await d.wait(2.4);
  m2eprobe.drive.active = false;
  driveHook();
  city.vehicles.splice(city.vehicles.indexOf(proxy), 1);
  city.vehicles.splice(city.vehicles.indexOf(swiftProxy), 1);
  car.setBrake(false);
  swift.setBrake(false);
  swift.update(0.05, 0, 0, 0);
  if (!alive()) return;

  // =========================================================================================
  // 5. ARRIVAL AT THE AIRPORT
  // =========================================================================================
  mark(5, 'arrival');
  d.hud.set({ step: 5 });
  const cp = car.group.position;
  m2eprobe.parked = { gap: Math.abs(swift.group.position.x - cp.x), dz: Math.abs(swift.group.position.z - cp.z), inBay: cp.x < AIR.xuvSpot.x + 5 && cp.x > AIR.xuvSpot.x - 5 };
  const wz = (z: number): number => z + CITY_Z;
  car.setHeadlights(false);
  swift.setHeadlights(false);
  cut(cp.x + 12, 2.7, wz(0.9), cp.x - 3, 1.6, wz(16));
  await d.wait(0.5);
  await shot(cp.x + 8.5, 2.3, wz(2.2), cp.x - 2, 1.5, wz(15), 3.4);
  const unloadList = async (c: RideCar, list: Array<[Actor, SeatId, DoorId, number]>): Promise<void> => {
    for (const [a, seat, door, heading] of list) {
      if (!alive()) return;
      await riders.alight(c, a, seat, door, 0, heading);
      d.setExpr(a, a === dudu || a === bubu ? 'content' : 'happy');
    }
  };
  await Promise.all([
    unloadList(xr, [
      [amma, 'front', 'fl', 0],
      [appa, 'rearL', 'rl', 0],
      [sister, 'rearM', 'rl', 0],
      [dudu, 'driver', 'fr', Math.PI],
    ]),
    unloadList(sr, [
      [bMom, 'front', 'fl', 0],
      [bubu, 'rearL', 'rl', 0],
      [bBro, 'rearM', 'rl', 0],
      [aunt, 'rearR', 'rl', 0],
      [bDad, 'driver', 'fr', Math.PI],
    ]),
  ]);
  audio.chime();
  // the drivers walk round to the pavement; the boot opens and the luggage comes out
  void around(sr, bDad, 'fr');
  await around(xr, dudu, 'fr');
  const rear = riders.carW(xr, -3.6, 0);
  await dudu.walkTo(rear.x, rear.z, 1.5);
  dudu.heading = Math.atan2(car.group.position.x - dudu.x, car.group.position.z - dudu.z);
  const rearBubu = riders.carW(xr, -3.4, 1.0);
  void bubu.walkTo(rearBubu.x, rearBubu.z, 1.5);
  cut(rear.x + 3.4, 1.9, rear.z + 5.6, rear.x - 2.4, 0.9, rear.z);
  await d.tween(0.9, (u) => car.setBoot(easeInOut(u)));
  audio.carDoor();
  const pickUp = async (obj: THREE.Object3D, a: Actor, side: 'R' | 'L', hang: number): Promise<void> => {
    const anchor = side === 'R' ? a.rig.carry : a.rig.carryL;
    anchor.attach(obj);
    const from = obj.position.clone();
    const to = V(0, hang, 0);
    await d.tween(0.6, (u) => {
      const e = smooth(u);
      obj.position.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e + Math.sin(Math.PI * u) * 0.2, from.z + (to.z - from.z) * e);
      obj.rotation.y += (Math.PI / 2 - obj.rotation.y) * 0.2;
    });
    obj.rotation.set(0, Math.PI / 2, 0);
  };
  const putDown = async (obj: THREE.Object3D, x: number, z: number, ry: number): Promise<void> => {
    scene.attach(obj);
    const from = obj.position.clone();
    const r0 = obj.rotation.y;
    await d.tween(0.55, (u) => {
      const e = smooth(u);
      obj.position.set(from.x + (x - from.x) * e, from.y * (1 - e), from.z + (z - from.z) * e);
      obj.rotation.set(0, r0 + (ry - r0) * e, 0);
    });
    audio.plate();
  };
  await unstow(o1, dudu, 'R', -0.02);
  await unstow(o2, dudu, 'L', -0.02);
  await d.wait(0.5);
  await bubu.walkTo(rearBubu.x, rearBubu.z, 1.2);
  await unstow(o3, bubu, 'R', -0.02);
  bubu.rig.setBackpack(true);
  await d.tween(0.8, (u) => car.setBoot(1 - easeInOut(u)));
  audio.doorClose();

  // everyone gathers in front of the terminal
  const X0 = AIR.entranceX;
  const stageZ = 20.4;
  const spots: Array<[Actor, number, number]> = [
    [dudu, X0 - 0.5, stageZ],
    [bubu, X0 + 0.5, stageZ - 0.1],
    [amma, X0 - 4.0, stageZ + 0.8],
    [appa, X0 - 5.4, stageZ - 0.2],
    [sister, X0 - 3.4, stageZ - 1.5],
    [bMom, X0 + 4.2, stageZ + 0.8],
    [bDad, X0 + 5.6, stageZ - 0.3],
    [bBro, X0 + 3.6, stageZ - 1.6],
    [aunt, X0 + 6.8, stageZ + 0.6],
  ];
  follow(
    () => V(X0, 1.2, wz(stageZ - 1)),
    () => V(X0 + 4.0, 2.4, wz(9.6)),
    () => V(X0, 1.2, wz(stageZ + 1)),
    1.4,
  );
  const walks: Array<Promise<void>> = [];
  for (const [a, x, z] of spots) {
    if (a === dudu || a === bubu) continue;
    walks.push(a.walkTo(x, wz(z), 1.5));
  }
  walks.push(dudu.walkTo(X0 - 0.5, wz(stageZ), 1.5));
  walks.push(bubu.walkTo(X0 + 0.5, wz(stageZ - 0.1), 1.5));
  void bDad.walkTo(X0 + 5.6, wz(stageZ - 0.3), 1.5);
  await Promise.all(walks);
  camFn = null;
  for (const [a] of spots) a.heading = Math.atan2(X0 - a.x, wz(stageZ) - a.z + 0.2);
  // Dudu sets the luggage down and Bubu takes hers
  const bagX = X0 + 1.7;
  await Promise.all([putDown(o1, bagX, wz(stageZ + 0.3), 0.3), putDown(o2, bagX + 0.5, wz(stageZ + 0.55), 0.1)]);
  await putDown(o3, bagX + 1.0, wz(stageZ + 0.2), 0.4);
  bubu.rig.setBackpack(true);
  d.setExpr(bubu, 'content');
  d.setExpr(dudu, 'content');
  m2eprobe.log.push('luggage:gathered');
  await shot(X0 + 3.0, 1.7, wz(11.4), X0, 1.2, wz(stageZ + 0.4), 2.4);
  await d.wait(0.8);
  if (!alive()) return;

  // =========================================================================================
  // 6. THE FAREWELL
  // =========================================================================================
  mark(6, 'farewell');
  d.hud.set({ step: 6 });
  audio.setPlayful(false);
  // the group, the family lines first
  cut(X0 + 5.5, 1.5, wz(12.6), X0 + 0.4, 1.25, wz(stageZ));
  for (const a of everyone()) d.setExpr(a, 'sad');
  d.setExpr(bubu, 'sad');
  await say(bubu, "I'll miss everyone so much.", 'sad');
  await hugPair(bMom, bubu, X0 + 1.8, wz(stageZ + 1.6), 0.4);
  cut(X0 + 0.4, 1.4, wz(14.2), X0 + 2.1, 1.35, wz(stageZ + 1.6));
  await say(bMom, "We'll all miss you.", 'sad');
  await d.wait(0.7);
  bMom.poseOverride = null;
  bubu.poseOverride = null;
  await hugPair(amma, bubu, X0 - 2.2, wz(stageZ + 1.4), 1.6);
  bMom.place(X0 + 4.2, wz(stageZ + 0.8), 0, Math.atan2(-4.2, -0.8));
  amma.place(X0 - 4.0, wz(stageZ + 0.8), 0, Math.atan2(4.0, -0.8));
  cut(X0 + 4.2, 1.5, wz(13.4), X0 - 1.6, 1.2, wz(stageZ));
  for (const a of [appa, bDad, bBro, aunt, sister]) a.poseOverride = 'wave';
  await d.wait(0.9);
  for (const a of [appa, bDad, bBro, aunt, sister]) a.poseOverride = null;
  await say(sister, 'I wish we could travel together.', 'sad');
  bubu.place(X0 + 0.5, wz(stageZ - 0.1), 0, 0);
  dudu.place(X0 - 0.5, wz(stageZ), 0, 0);
  d.setExpr(dudu, 'content');
  d.setExpr(bubu, 'sad');
  cut(X0 - 0.5, 1.5, wz(stageZ - 3.6), X0, 1.3, wz(stageZ + 0.4));
  await say(dudu, "We'll be together soon. Don't worry.", 'content');
  // the family steps back; the couple have their moment
  void amma.walkTo(X0 - 6.8, wz(stageZ + 1.4), 1.0);
  void appa.walkTo(X0 - 7.8, wz(stageZ + 0.2), 1.0);
  void sister.walkTo(X0 - 6.4, wz(stageZ - 1.2), 1.0);
  void bMom.walkTo(X0 + 7.2, wz(stageZ + 1.4), 1.0);
  void bDad.walkTo(X0 + 8.2, wz(stageZ + 0.2), 1.0);
  void bBro.walkTo(X0 + 6.8, wz(stageZ - 1.2), 1.0);
  void aunt.walkTo(X0 + 9.0, wz(stageZ + 1.0), 1.0);
  // they hold hands
  dudu.rig.holdSide = 1;
  bubu.rig.holdSide = -1;
  dudu.place(X0 - 0.35, wz(stageZ), 0, 0);
  bubu.place(X0 + 0.35, wz(stageZ), 0, 0);
  dudu.poseOverride = 'holdWalk';
  bubu.poseOverride = 'holdWalk';
  await shot(X0 - 0.4, 1.35, wz(stageZ + 3.8), X0, 1.2, wz(stageZ), 2.0);
  await say(bubu, "Promise you'll call me every day?", 'sad');
  await say(dudu, 'Every morning and every night.', 'love');
  await shot(X0 + 0.2, 0.95, wz(stageZ + 1.5), X0, 0.85, wz(stageZ), 2.2);
  audio.chime();
  await d.wait(1.4);
  await shot(X0 - 1.6, 1.4, wz(stageZ - 2.4), X0, 1.25, wz(stageZ), 1.6);
  await say(bubu, 'Come to UAE soon, okay?', 'love');
  await say(dudu, "I'm working on it. I promise.", 'love');
  // the final goodbye: they turn to face each other
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  dudu.place(X0 - 0.45, wz(stageZ), 0, Math.PI / 2);
  bubu.place(X0 + 0.45, wz(stageZ), 0, -Math.PI / 2);
  d.setExpr(dudu, 'sad');
  d.setExpr(bubu, 'sad');
  cut(X0, 1.35, wz(stageZ - 3.2), X0, 1.2, wz(stageZ));
  await d.wait(1.2);
  dudu.poseOverride = 'cry';
  bubu.poseOverride = 'comfort';
  await shot(X0 + 0.1, 1.4, wz(stageZ - 2.0), X0, 1.3, wz(stageZ), 2.6);
  await d.wait(2.4);
  // a tight hug
  await hugPair(dudu, bubu, X0 - 0.32, wz(stageZ), 2.6);
  dudu.poseOverride = 'hugStand';
  bubu.poseOverride = 'leanStand';
  // the forehead kiss
  await shot(X0, 1.62, wz(stageZ - 1.2), X0, 1.55, wz(stageZ), 1.8);
  audio.softKiss();
  d.setExpr(dudu, 'love');
  d.setExpr(bubu, 'love');
  burst(X0, 1.8, wz(stageZ), 6);
  await d.wait(1.8);
  // a long hug
  await shot(X0 + 1.2, 1.6, wz(stageZ - 3.6), X0, 1.2, wz(stageZ), 3.4);
  await d.wait(2.4);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  if (!alive()) return;

  // =========================================================================================
  // 7. BUBU WALKS INTO THE TERMINAL – THEN THE AEROPLANE
  // =========================================================================================
  mark(7, 'bubu enters');
  d.hud.set({ step: 7 });
  dudu.place(X0, wz(stageZ - 1.0), 0, 0);
  bubu.place(X0, wz(stageZ + 0.4), 0, 0);
  d.setExpr(dudu, 'sad');
  d.setExpr(bubu, 'content');
  // she takes her bags
  await Promise.all([pickUp(o1, bubu, 'R', -0.02), pickUp(o2, bubu, 'L', -0.02)]);
  bubu.rig.setBackpack(true);
  cut(X0, 1.55, wz(stageZ - 4.2), X0, 1.3, wz(stageZ + 7));
  await d.wait(1.0);
  // she walks away slowly
  void air.setDoors;
  const open = (to: number, dur: number): Promise<void> => {
    const from = air.doors();
    audio.doorOpen();
    return d.tween(dur, (u) => air.setDoors(from + (to - from) * easeInOut(u)));
  };
  await bubu.walkTo(X0, wz(23.4), 0.85);
  // she turns, smiles sadly and waves; he waves back
  bubu.heading = Math.PI;
  bubu.poseOverride = 'wave';
  dudu.poseOverride = 'wave';
  d.setExpr(bubu, 'content');
  d.setExpr(dudu, 'sad');
  await d.wait(2.6);
  bubu.poseOverride = null;
  dudu.poseOverride = null;
  void open(1, 1.2);
  await bubu.walkTo(X0, wz(26.0), 0.9);
  await bubu.walkTo(X0, wz(30.5), 1.0);
  bubu.rig.root.visible = false;
  await d.wait(0.5);
  await open(0, 1.0);
  d.hud.set({ subtitle: null });
  // hold on Dudu
  cut(X0, 1.3, wz(stageZ + 2.4), X0, 1.05, wz(stageZ - 1));
  d.setExpr(dudu, 'sad');
  await shot(X0, 1.28, wz(stageZ + 1.4), X0, 1.1, wz(stageZ - 1), 3.0);
  await d.wait(2.4);
  // the departures board
  air.setBoard('BOARDING');
  m2eprobe.boards.push('BOARDING');
  const bp = air.boardPos;
  await shot(bp.x + 3.6, bp.y - 0.4, bp.z + 8.6, bp.x, bp.y, bp.z, 2.2);
  await d.wait(1.0);
  air.setBoard('GATE CLOSING');
  m2eprobe.boards.push('GATE CLOSING');
  await d.wait(2.2);
  air.setBoard('DEPARTED');
  m2eprobe.boards.push('DEPARTED');
  audio.ding();
  await d.wait(1.6);
  // the aircraft on the runway
  await d.fade(1, 0.9);
  const fp = (x: number, y: number, z: number): THREE.Vector3 => V(AIR.fieldX + x, y, AIR.fieldZ + z);
  air.field.visible = true;
  setSky('day');
  setFog(0xcfe4f5, 300, 4200);
  d.setFocus(fp(-300, 0, 0));
  air.plane.setGear(1);
  air.plane.setBeacon(true);
  air.plane.group.position.set(-640, 0, 0);
  air.plane.group.rotation.set(0, 0, 0);
  const planeWorld = (): THREE.Vector3 => V(AIR.fieldX + air.plane.group.position.x, air.plane.group.position.y, AIR.fieldZ + air.plane.group.position.z);
  cut(fp(-540, 6, 70).x, 6, fp(-540, 6, 70).z, fp(-640, 4, 0).x, 4, fp(-640, 4, 0).z);
  await d.fade(0, 1.0);
  await shot(fp(-470, 5, 60).x, 5, fp(-470, 5, 60).z, fp(-620, 4, 0).x, 4, fp(-620, 4, 0).z, 2.6);
  await d.wait(0.8);
  // wide takeoff: the camera follows the aircraft from the side
  const camP = fp(-250, 9, 78);
  cut(camP.x, camP.y, camP.z, planeWorld().x, 4, planeWorld().z);
  camFn = () => {
    const pw = planeWorld();
    d.camSet(camP.clone(), V(pw.x, pw.y * 0.8 + 3, pw.z));
  };
  const T = 15;
  let gearUp = false;
  await d.tween(T, (u) => {
    const t = u * T;
    let x: number;
    let y = 0;
    let pitch = 0;
    if (t <= 9) {
      x = -640 + 4 * t * t;
      pitch = t > 7.4 ? ((t - 7.4) / 1.6) * 0.14 : 0;
    } else {
      const k = t - 9;
      x = -316 + (72 + k * 3) * k;
      y = 9 * Math.pow(k, 1.5);
      pitch = 0.14 + Math.min(0.12, k * 0.03);
    }
    air.plane.group.position.set(x, y, 0);
    air.plane.group.rotation.z = pitch;
    air.plane.setThrottle(Math.min(1, t / 3));
    if (!gearUp && t > 10.5) {
      gearUp = true;
      air.plane.setGear(0);
      m2eprobe.plane.gearUp = true;
    }
    m2eprobe.plane.maxY = Math.max(m2eprobe.plane.maxY, y);
    m2eprobe.plane.maxX = Math.max(m2eprobe.plane.maxX, x);
    audio.setEngine(Math.min(1, 0.3 + t * 0.06), 0.9);
  });
  camFn = null;
  audio.stopEngine();
  await d.wait(1.8);
  await d.fade(1, 1.2);
  air.field.visible = false;
  if (fog0) setFog(fog0.color, fog0.near, fog0.far);
  if (!alive()) return;

  // =========================================================================================
  // 8. THE DRIVE HOME – AND THE QUIET HOUSE
  // =========================================================================================
  mark(8, 'return home');
  d.hud.set({ step: 8 });
  resetActors();
  bubu.rig.root.visible = false;
  for (const s of suits) s.visible = false;
  showPlace('city');
  swift.group.visible = false;
  setSky('dusk');
  d.setSunScale(0.55);
  d.setAmbient(0.7);
  d.setFocus(ext.carSpot);
  car.setBoot(0);
  car.setHeadlights(true);
  for (const a of [dudu, amma, appa, sister]) a.rig.root.visible = true;
  riders.mount(xr, dudu, 'driver', 'drive');
  riders.mount(xr, amma, 'front', 'sit');
  riders.mount(xr, appa, 'rearL', 'sit');
  riders.mount(xr, sister, 'rearM', 'sit');
  d.setExpr(dudu, 'sad');
  d.setExpr(amma, 'content');
  d.setExpr(appa, 'content');
  d.setExpr(sister, 'sad');
  const hx = ext.carSpot.x;
  car.group.position.set(hx + 76, 0, ext.carSpot.z);
  car.group.rotation.y = Math.PI;
  car.update(0.001, 0, 0, 0);
  follow(
    () => car.group.position,
    (p) => V(p.x + 7.2, 2.0, p.z - 7.4),
    () => V(car.group.position.x - 5, 1.0, car.group.position.z),
    2.4,
  );
  await d.fade(0, 1.0);
  audio.startEngine();
  d.hud.set({ title: { main: 'Back home', sub: null } });
  await d.tween(8.0, (u) => {
    const e = u * u * (3 - 2 * u);
    car.group.position.x = hx + 76 * (1 - e);
    car.update(0.016, (76 / 8) * 6 * u * (1 - u) + 0.2, 0, 0);
    audio.setEngine(Math.min(1, (6 * u * (1 - u)) * 0.9), 0.4);
  });
  d.hud.set({ title: null });
  camFn = null;
  audio.stopEngine();
  car.setBrake(true);
  await d.wait(0.6);
  cut(hx + 6, 2.0, wz(2.0), hx, 1.3, wz(7.5));
  await unloadList(xr, [
    [amma, 'front', 'fl', 0],
    [appa, 'rearL', 'rl', 0],
    [sister, 'rearM', 'rl', 0],
    [dudu, 'driver', 'fr', Math.PI],
  ]);
  car.setBrake(false);
  car.setHeadlights(false);
  await around(xr, dudu, 'fr');
  const padHomeZ = wz(9.4);
  void dudu.walkTo(hx - 1.4, padHomeZ, 1.4);
  void amma.walkTo(hx - 3.0, padHomeZ, 1.4);
  void appa.walkTo(hx - 4.4, padHomeZ - 0.5, 1.4);
  void sister.walkTo(hx - 2.2, padHomeZ - 1.1, 1.4);
  follow(
    () => V(hx - 2.4, 1.2, padHomeZ),
    () => V(hx + 3.0, 1.7, wz(3.6)),
    () => V(hx - 2.4, 1.2, padHomeZ),
    2.0,
  );
  await d.wait(3.0);
  camFn = null;
  dudu.heading = Math.atan2(-2.0, 0);
  // the family says goodbye and leaves
  await hugPair(amma, dudu, hx - 3.6, padHomeZ, 2.0);
  amma.poseOverride = null;
  dudu.poseOverride = null;
  dudu.place(hx - 2.0, padHomeZ, 0, -Math.PI / 2);
  cut(hx + 1.0, 1.6, wz(3.4), hx - 4, 1.2, padHomeZ);
  for (const a of [amma, appa, sister]) a.poseOverride = 'wave';
  dudu.poseOverride = 'wave';
  d.setExpr(dudu, 'content');
  await d.wait(1.8);
  for (const a of [amma, appa, sister, dudu]) a.poseOverride = null;
  void amma.walkTo(hx - 46, padHomeZ, 1.3).then(() => {
    amma.rig.root.visible = false;
  });
  void appa.walkTo(hx - 47.5, padHomeZ - 0.4, 1.3).then(() => {
    appa.rig.root.visible = false;
  });
  void sister.walkTo(hx - 45, padHomeZ - 0.9, 1.3).then(() => {
    sister.rig.root.visible = false;
  });
  await shot(hx + 6, 2.0, wz(4.4), hx - 12, 1.2, padHomeZ, 3.6);
  // Dudu goes in alone
  follow(
    () => V(dudu.x, 1.2, dudu.z),
    () => V(HOME_X - 4.6, 2.0, wz(7.2)),
    () => V(HOME_X, 1.3, wz(12)),
    2.6,
  );
  await dudu.walkTo(HOME_X - 0.2, wz(11.4), 1.3);
  camFn = null;
  await shot(HOME_X - 3.4, 1.9, wz(7.0), HOME_X, 1.3, wz(12), 1.2);
  audio.doorOpen();
  await d.tween(1.0, (u) => ext.setDoorOpen(easeInOut(u)));
  await dudu.walkTo(HOME_X - 0.1, wz(16.8), 1.2);
  await d.fade(1, 1.0);
  if (!alive()) return;

  // ---- inside the quiet 2BHK ----
  car.group.visible = false;
  showPlace('home');
  setSky('dusk');
  d.setFocus(null);
  d.setSunScale(0.4);
  setHomeLook(LOOKS.evening);
  resetActors();
  bubu.rig.root.visible = false;
  homeFrame.group.visible = true;
  homeFrame.group.position.set(617.15, 0.56, -3.9);
  homeFrame.group.rotation.set(-0.12, -Math.PI / 2, 0);
  bmug.visible = true;
  home.frontDoor.rotation.y = -1.5;
  dudu.place(592.0, -3.5, 0, Math.PI / 2);
  d.setExpr(dudu, 'sad');
  cut(606.0, 1.8, -1.6, 598.5, 1.3, -3.5);
  await d.fade(0, 1.0);
  await goHome(m, dudu, 598.8, -3.5, 1.2);
  audio.doorClose();
  await d.tween(0.9, (u) => {
    home.frontDoor.rotation.y = -1.5 * (1 - easeInOut(u));
  });
  await d.wait(0.6);
  // her slippers by the door
  await goHome(m, dudu, 600.9, -2.7, 1.0);
  dudu.heading = Math.atan2(599.3 - dudu.x, -2.2 - dudu.z);
  await shot(601.4, 0.95, -0.5, 599.3, 0.08, -2.2, 2.0);
  await d.wait(1.4);
  // her scarf on the sofa
  void goHome(m, dudu, 609.8, -5.2, 1.1);
  await shot(611.4, 1.25, -2.2, 607.55, 0.6, -4.6, 2.6);
  await d.wait(1.6);
  // her mug on the table
  await goHome(m, dudu, 613.6, -12.9, 1.1);
  await shot(614.8, 1.3, -11.8, 613.6, 0.8, -14.4, 2.0);
  await d.wait(1.2);
  // the wedding photograph on the console
  await goHome(m, dudu, 615.6, -3.9, 1.1);
  dudu.heading = Math.PI / 2;
  cut(613.4, 1.25, -2.5, 617.2, 0.75, -3.9);
  await d.wait(1.3);
  holdFrame(homeFrame.group, dudu);
  audio.rustle();
  // the empty bedroom
  d.setExpr(dudu, 'sad');
  cut(620.2, 1.7, -2.6, 633.4, 0.7, -4.9);
  void goHome(m, dudu, 632.75, BED.standZ, 1.1);
  await d.wait(3.6);
  await dudu.walkTo(632.75, BED.standZ, 1.1);
  dudu.goal = null;
  dudu.place(BED.sitX, BED.sitZ, BED.top, 0);
  dudu.poseOverride = 'sitEdge';
  audio.rustle();
  await shot(632.8, 1.35, -1.6, 632.75, 0.95, -4.0, 2.2);
  await d.wait(3.2);
  // his phone rings
  for (let i = 0; i < 3; i++) {
    audio.blip();
    await d.wait(0.65);
  }
  d.hud.set({ notice: { title: 'Incoming video call', body: 'Bubu ❤️' } });
  await d.waitInteract('E – Answer call', 'Interact – Answer call');
  d.hud.set({ notice: null });
  if (!alive()) return;

  // =========================================================================================
  // 9. THE FIRST VIDEO CALL
  // =========================================================================================
  mark(9, 'video call');
  d.hud.set({ step: 9 });
  holdFrame(homeFrame.group, null);
  homeFrame.group.visible = false;
  uae.setVisible(true);
  uae.setTime('evening');
  bubu.rig.root.visible = true;
  let dudSpot = { x: BED.sitX, z: BED.sitZ, y: BED.top, heading: 0 };
  let bubSpot = { ...uae.spots.loveseat };
  const sit = (a: Actor, s: { x: number; z: number; y: number; heading: number }, pose: PoseMode): void => {
    a.goal = null;
    a.lookAt = null;
    a.place(s.x, s.z, s.y, s.heading);
    a.poseOverride = pose;
  };
  let dudLift = 1.05;
  const callCams = (): void => {
    const w = Math.sin(callT * 0.9) * 0.018;
    faceCam(camA, dudSpot, 2.3, dudLift + w, w * 2, 36);
    faceCam(camB, bubSpot, 1.9, 1.03 - w, -w * 2, 36, { x: UAE.x, z: UAE.z });
    // she turns to her phone, so she always looks into her own camera
    bubu.place(bubSpot.x, bubSpot.z, bubSpot.y, Math.atan2(camB.position.x - bubSpot.x, camB.position.z - bubSpot.z));
  };
  await d.fade(1, 0.5);
  sit(dudu, dudSpot, 'sitEdge');
  sit(bubu, bubSpot, 'sitChair');
  dudu.rig.setPhone(true);
  bubu.rig.setPhone(true);
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'excited');
  d.hud.set({ letterbox: false });
  startCall(callCams);
  callCams();
  await d.fade(0, 0.6);
  await d.wait(0.5);
  await say(bubu, 'Dudu! I reached safely!', 'excited');
  await say(dudu, "I'm happy you're safe.", 'happy');
  d.setExpr(bubu, 'sad');
  await say(bubu, 'I miss you already.', 'sad');
  d.setExpr(dudu, 'sad');
  await say(dudu, 'The house feels so empty without you.', 'sad');
  d.setExpr(bubu, 'love');
  await say(bubu, "It's only temporary. We'll be together soon.", 'love');
  d.setExpr(dudu, 'content');
  d.setExpr(bubu, 'excited');
  await say(bubu, 'I have something to tell you.', 'excited');
  d.setExpr(dudu, 'surprised');
  await say(dudu, 'What happened?', 'surprised');
  d.setExpr(bubu, 'shy');
  await say(bubu, 'Open your laptop, Dudu.', 'shy');
  await d.fade(1, 0.5);
  endCall();
  uae.setVisible(false);
  bubu.rig.setPhone(false);
  bubu.rig.root.visible = false;
  if (!alive()) return;

  // =========================================================================================
  // 10. THE LAPTOP (playable): open it, find the ADCB email, read it, close it
  // =========================================================================================
  mark(10, 'laptop');
  d.hud.set({ step: 10 });
  dudu.rig.setPhone(false);
  dudu.goal = null;
  dudu.poseOverride = null;
  dudu.place(625.6, -15.8, 0, Math.PI);
  d.setExpr(dudu, 'neutral');
  lap.group.visible = true;
  lap.pivot.rotation.x = 1.45;
  lap.screen.emissiveIntensity = 0;
  setHomeLook(LOOKS.evening);
  d.setSunScale(0.4);
  cut(627.2, 1.6, -14.4, 624.2, 0.95, -18.6);
  await d.fade(0, 0.8);
  d.objective('Check your laptop', 'Something has just arrived', 4);
  await d.waitInteract('E – Open Laptop', 'Interact – Open Laptop');
  d.objective('', null, 4);
  d.hud.set({ letterbox: true });
  await goHome(m, dudu, 624.0, -17.3, 1.4);
  deskSeat(dudu);
  audio.chairScrape();
  await shot(626.4, 1.4, -19.6, 624.0, 1.15, -18.8, 1.4);
  await openLaptop(true, 1.0);
  await shot(624.0, 1.22, -17.5, 624.0, 1.02, -19.2, 1.6);
  m2eprobe.inbox.reached = true;
  await runInbox(d, INBOX, 'adcb');
  m2eprobe.inbox.opened = [...inboxLog.opened];
  m2eprobe.mails.push(`selection:${ADCB.subject}`);
  await openLaptop(false, 0.8);
  d.setExpr(dudu, 'excited');
  await shot(626.4, 1.5, -19.0, 624.0, 1.15, -18.6, 1.2);
  dudu.poseOverride = null;
  dudu.place(624.0, -17.4, 0, 0);
  dudu.poseOverride = 'cheer';
  audio.chime();
  burst(624.0, 1.6, -17.4, 8);
  await d.wait(1.8);
  dudu.poseOverride = null;
  lap.group.visible = false;
  d.hud.set({ letterbox: false });
  if (!alive()) return;

  // =========================================================================================
  // 11. SHARING THE NEWS
  // =========================================================================================
  mark(11, 'good news');
  d.hud.set({ step: 11 });
  uae.setVisible(true);
  uae.setTime('evening');
  bubu.rig.root.visible = true;
  dudSpot = { x: 624.0, z: -17.2, y: 0, heading: 0 };
  dudLift = 1.5;
  bubSpot = { ...uae.spots.loveseat };
  sit(bubu, bubSpot, 'sitChair');
  dudu.goal = null;
  dudu.place(dudSpot.x, dudSpot.z, 0, 0);
  dudu.poseOverride = null;
  dudu.rig.setPhone(true);
  bubu.rig.setPhone(true);
  d.setExpr(dudu, 'excited');
  d.setExpr(bubu, 'happy');
  await d.fade(1, 0.3);
  startCall(callCams);
  callCams();
  await d.fade(0, 0.5);
  await say(dudu, 'Bubu! I got selected!', 'excited');
  d.setExpr(bubu, 'surprised');
  await say(bubu, 'What?! Really?', 'surprised');
  await say(dudu, 'ADCB! I got the job!', 'excited');
  d.setExpr(bubu, 'excited');
  burst(bubSpot.x, 1.7, bubSpot.z, 6);
  await say(bubu, "Duduuuu! I'm so happy!", 'excited');
  await say(dudu, "Now I'm coming to UAE!", 'excited');
  d.setExpr(bubu, 'love');
  await say(bubu, "I'll be waiting for you!", 'love');
  d.setExpr(dudu, 'love');
  await say(dudu, "We're finally going to be together again.", 'love');
  await say(bubu, 'I knew we could do this.', 'love');
  // he kisses the phone screen; she blows a kiss back
  dudu.poseOverride = 'selfie';
  bubu.poseOverride = 'wave';
  audio.softKiss();
  burst(dudSpot.x, 1.75, dudSpot.z + 0.5, 7);
  await d.wait(1.2);
  audio.chime();
  burst(bubSpot.x + 0.4, 1.5, bubSpot.z, 7);
  await d.wait(1.8);
  dudu.poseOverride = null;
  bubu.poseOverride = 'sitChair';
  if (!alive()) return;

  // =========================================================================================
  // 12. LONG-DISTANCE LOVE (montage)
  // =========================================================================================
  mark(12, 'montage');
  d.hud.set({ step: 12 });
  type Spot = { x: number; z: number; y: number; heading: number };
  const plateH = makePlate();
  const pastaH = makePasta();
  const plateU = makePlate();
  const pastaU = makePasta();
  for (const g of [plateH, pastaH, plateU, pastaU]) {
    g.visible = false;
    scene.add(g);
    ownGroup(m, g);
  }
  const bFrame = makeFrame(wedding);
  own(bFrame);
  scene.add(bFrame.group);
  bFrame.group.visible = false;
  const beat = async (cfg: {
    month: string;
    day: number;
    caption: string;
    look: Look;
    part: DayPart;
    sky: 'morning' | 'day' | 'warm' | 'dusk' | 'night';
    dSpot: Spot;
    dPose: PoseMode;
    bSpot: Spot;
    bPose: PoseMode;
    meal?: boolean;
    photos?: boolean;
    secs: number;
  }): Promise<void> => {
    await d.fade(1, 0.35);
    calendar(cfg.month, cfg.day, cfg.caption);
    setSky(cfg.sky);
    setHomeLook(cfg.look);
    uae.setTime(cfg.part);
    dudSpot = cfg.dSpot;
    bubSpot = cfg.bSpot;
    dudLift = 1.05;
    sit(dudu, dudSpot, cfg.dPose);
    sit(bubu, bubSpot, cfg.bPose);
    for (const [g, x, y, z] of [[plateH, 612.5, 0.77, -14.45], [plateU, bubSpot.x - 0.0, 0.76, bubSpot.z - 0.45]] as Array<[THREE.Group, number, number, number]>) {
      g.visible = cfg.meal === true;
      g.position.set(x, y, z);
    }
    pastaH.visible = pastaU.visible = cfg.meal === true;
    pastaH.position.copy(plateH.position);
    pastaU.position.copy(plateU.position);
    holdFrame(homeFrame.group, cfg.photos ? dudu : null);
    holdFrame(bFrame.group, cfg.photos ? bubu : null);
    dudu.rig.setPhone(!cfg.photos);
    bubu.rig.setPhone(!cfg.photos);
    d.setExpr(dudu, 'happy');
    d.setExpr(bubu, 'happy');
    callCams();
    await d.fade(0, 0.4);
    await d.wait(cfg.secs);
  };
  const sofaSpot: Spot = { x: SOFA.dudu.x, z: SOFA.dudu.z, y: 0.44, heading: Math.PI / 2 };
  const dineSpot: Spot = { x: 612.5, z: -13.9, y: 0.46, heading: Math.PI };
  const bedSpot: Spot = { x: BED.sitX, z: BED.sitZ, y: BED.top, heading: 0 };
  const U = uae.spots;
  startCall(callCams);
  d.hud.set({ call: { left: { name: 'Dudu', place: 'Home' }, right: { name: 'Bubu', place: 'UAE' }, seconds: 0 } });
  await beat({ month: 'NOVEMBER', day: 2, caption: 'Good morning, every morning', look: LOOKS.morning, part: 'morning', sky: 'morning', dSpot: sofaSpot, dPose: 'sitChair', bSpot: { ...U.loveseat }, bPose: 'sitChair', secs: 3.4 });
  await beat({ month: 'NOVEMBER', day: 9, caption: 'Evening calls after work', look: LOOKS.evening, part: 'evening', sky: 'dusk', dSpot: sofaSpot, dPose: 'sitChair', bSpot: { ...U.desk }, bPose: 'sitChair', secs: 3.2 });
  await beat({ month: 'NOVEMBER', day: 16, caption: 'Dinner together, apart', look: LOOKS.evening, part: 'evening', sky: 'dusk', dSpot: dineSpot, dPose: 'eat', bSpot: { ...U.table }, bPose: 'eat', meal: true, secs: 3.8 });
  audio.clink();
  await beat({ month: 'DECEMBER', day: 3, caption: 'Our wedding photographs', look: LOOKS.day, part: 'day', sky: 'day', dSpot: sofaSpot, dPose: 'sitChair', bSpot: { ...U.loveseat }, bPose: 'sitChair', photos: true, secs: 1.6 });
  await say(dudu, 'Distance is only temporary.', 'content');
  await say(bubu, 'Our life together is waiting for us.', 'love');
  await beat({ month: 'DECEMBER', day: 20, caption: 'Goodnight, my love', look: LOOKS.night, part: 'night', sky: 'night', dSpot: bedSpot, dPose: 'sitEdge', bSpot: { ...U.bedEdge }, bPose: 'sitEdge', secs: 1.4 });
  d.setExpr(bubu, 'love');
  await say(bubu, 'See you soon, husband.', 'love');
  d.setExpr(dudu, 'love');
  await say(dudu, 'See you soon, wife.', 'love');
  burst(bubSpot.x, 1.6, bubSpot.z, 5);
  burst(dudSpot.x, 1.6, dudSpot.z + 0.4, 5);
  audio.softKiss();
  await d.wait(1.8);
  // the countdown calendar (no date: only the days going by)
  const flipDays: Array<[string, number]> = [['JANUARY', 9], ['JANUARY', 10], ['JANUARY', 11], ['JANUARY', 12], ['JANUARY', 13]];
  for (const [mo, dy] of flipDays) {
    calendar(mo, dy, 'Counting the days…');
    await d.wait(0.7);
  }
  await d.wait(1.4);
  await d.fade(1, 0.8);
  endCall();
  uae.setVisible(false);
  bubu.rig.setPhone(false);
  bubu.rig.root.visible = false;
  holdFrame(bFrame.group, null);
  for (const g of [plateH, pastaH, plateU, pastaU]) g.visible = false;
  d.hud.set({ calendar: null });
  if (!alive()) return;

  // =========================================================================================
  // ENDING
  // =========================================================================================
  mark(13, 'ending');
  d.hud.set({ step: 12, letterbox: true });
  d.setSunScale(0.45);
  setSky('dusk');
  await lookTo(LOOKS.evening, 0.01);
  dudu.rig.setPhone(false);
  sit(dudu, sofaSpot, 'sitChair');
  holdFrame(homeFrame.group, dudu);
  d.setExpr(dudu, 'sad');
  cut(610.4, 1.3, -3.55, 607.9, 1.12, -3.55);
  await d.fade(0, 1.4);
  await d.wait(2.2);
  // the phone: a message from Bubu
  audio.blip();
  d.hud.set({ notice: { title: 'Bubu', body: 'Waiting for you ❤️' } });
  m2eprobe.log.push('message:Waiting for you');
  await shot(610.2, 1.3, -3.5, 607.9, 1.14, -3.55, 2.2);
  await d.wait(2.2);
  d.hud.set({ notice: null });
  d.setExpr(dudu, 'happy');
  audio.chime();
  await shot(610.0, 1.28, -3.55, 607.9, 1.14, -3.55, 2.4);
  await d.wait(2.0);
  // the wide shot
  await shot(620.4, 2.7, -3.9, 607.6, 1.0, -3.55, 6.0);
  await title('MISSION 2 – COMPLETE', null, 3.4);
  d.hud.set({ title: null });
  await d.wait(0.5);
  await title('UNTIL WE MEET AGAIN ❤️', ctx.story ? null : 'Two hearts. Two countries. One future.', 5.6);
  await d.fade(1, 3.4);
  d.hud.set({ title: null, calendar: null, mail: null, call: null, inbox: null, notice: null, letterbox: false });
  audio.setCity(0);
  audio.stopEngine();
  d.setSplit(null);
  if (fog && fog0) setFog(fog0.color, fog0.near, fog0.far);
  unhook();
}
