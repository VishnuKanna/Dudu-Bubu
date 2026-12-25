import * as THREE from 'three';
import { Actor } from './actors';
import { easeInOut } from './camera';
import { createXuv3xo, Xuv3xo } from './car';
import { BearRig, BearSpec, PoseMode } from './characters';
import { City, createCity } from './city';
import { Director } from './director';
import { createHome2, Home2 } from './home2';
import { createHomeExterior, FAMILY_SPECS, HomeExterior } from './homeext';
import { goHome, M2, V, ownGroup } from './m2ctx';
import { Nav } from './nav';
import { photoSession, PhotoSubject } from './photo';
import { createRegistry, Registry, rx, rz } from './registry';
import { askSignature, MARRIAGE_DATE, resetSignBridge, reviewForm, viewForm } from './signing';
import { Stroke, MailView } from './store';
import { LOOKS, mixLook } from './timeofday';
import { box, mat, rbox, World } from './world';

export interface Mission2dCtx {
  d: Director;
  scene: THREE.Scene;
  nav: Nav;
  world: World;
  home: Home2 | null;
  onHome(h: Home2): void;
  own: <T extends { dispose(): void }>(x: T) => T;
}

/** Handles the tests use to look inside a running Mission 2 - Scene 4. */
export const m2dprobe: {
  seq: number;
  log: string[];
  dialogue: string[];
  calendar: string[];
  mails: string[];
  photoLog: string[];
  cast: Actor[];
  registry: Registry | null;
  signatures: { groom: Stroke[] | null; bride: Stroke[] | null };
  signSteps: string[];
  certificateHeld: boolean;
  certificateStored: boolean;
  outfits: string[];
} = {
  seq: 0,
  log: [],
  dialogue: [],
  calendar: [],
  mails: [],
  photoLog: [],
  cast: [],
  registry: null,
  signatures: { groom: null, bride: null },
  signSteps: [],
  certificateHeld: false,
  certificateStored: false,
  outfits: [],
};

/** Bubu's family (fictional, no further details invented). */
export const BUBU_FAMILY: Record<'mother' | 'father' | 'brother', BearSpec> = {
  mother: { fur: 0xe8dfd2, muzzle: 0xfaf3ea, inner: 0xf2c9c9, nose: 0x3b2a2a, hoodie: 0x2f8f8a, cuff: 0xe8dfd2, pants: 0x4a3a5a, shoes: 0xe8b04a, pack: 0xe8b04a, bow: false, scale: 0.8, skirt: true, extras: ['bindi', 'jasmine'], festive: { top: 0x2f8f8a, bottom: 0xd6513a, border: 0xf2c14e } },
  father: { fur: 0xdcd2c4, muzzle: 0xf7efe4, inner: 0xe6c0b8, nose: 0x3b2a2a, hoodie: 0xb8c6d9, cuff: 0xdcd2c4, pants: 0x3a3a44, shoes: 0x5a4a3a, pack: 0x2a2a30, bow: false, scale: 0.87, extras: ['glasses', 'moustache'], festive: { top: 0xf1ead6, bottom: 0xfbf8f0, border: 0x2f6f4a } },
  brother: { fur: 0xeee6da, muzzle: 0xfbf5ec, inner: 0xf0cfcf, nose: 0x3b2a2a, hoodie: 0x6fa08a, cuff: 0xeee6da, pants: 0x30343f, shoes: 0xf4f1ee, pack: 0x2a2a30, bow: false, scale: 0.74, festive: { top: 0xe8e0c4, bottom: 0xf6f2e8, border: 0xb8402a } },
};
const REGISTRAR_SPEC: BearSpec = { fur: 0x8a5a2e, muzzle: 0xdcbf96, inner: 0xb98458, nose: 0x2a1a10, hoodie: 0x6a2e3f, cuff: 0x8a5a2e, pants: 0x2e2e36, shoes: 0x2a2a2a, pack: 0x2a2a30, bow: false, scale: 0.88, extras: ['glasses', 'moustache'] };
const CLERK_SPEC: BearSpec = { fur: 0xb98a5a, muzzle: 0xf2d9b4, inner: 0xdea878, nose: 0x3b2417, hoodie: 0x4f7fb8, cuff: 0xb98a5a, pants: 0x3a3a44, shoes: 0x3a2a1a, pack: 0x2a2a30, bow: false, scale: 0.78, skirt: true, extras: ['bun'] };

const SOFA = { dudu: { x: 607.9, z: -3.55 }, bubu: { x: 607.9, z: -4.2 } };
const DESK = { x: 624, z: -18.5, y: 0.45 };
const MONTHS = ['AUGUST', 'SEPTEMBER', 'OCTOBER'];

const REJECTIONS: MailView[] = [
  { kind: 'reject', from: 'Talent Team, Northwind Software (fictional)', subject: 'Update on your application', fields: [], body: ['Dear Dudu,', 'Thank you for taking the time to interview with us.', 'After careful consideration, we have decided to move forward with other candidates.', 'We wish you every success in your search.'], sign: ['Regards,', 'Recruitment Team'] },
  { kind: 'reject', from: 'Hiring Team, Bluebird Systems (fictional)', subject: 'Interview feedback', fields: [], body: ['Dear Dudu,', 'We enjoyed meeting you and learning about your work.', 'Unfortunately we will not be taking your application further at this time.', 'Thank you again for your interest.'], sign: ['Regards,', 'Hiring Team'] },
  { kind: 'reject', from: 'Careers, Harbor Digital (fictional)', subject: 'Your application', fields: [], body: ['Dear Dudu,', 'Thank you for your interest in the role.', 'We have chosen to proceed with another candidate. We will keep your details on file.'], sign: ['Best wishes,', 'Careers Team'] },
];
const OFFER: MailView = {
  kind: 'offer',
  from: 'Khalifa University',
  subject: 'Official Employment Offer – Khalifa University',
  fields: [
    ['Position', '[To be confirmed in the formal offer]'],
    ['Monthly Salary', 'AED 10,000'],
    ['Location', 'UAE'],
  ],
  body: ['Dear Bubu,', 'Congratulations!', 'We are pleased to offer you an employment opportunity at Khalifa University, UAE.', 'We look forward to welcoming you to our university.', 'Please review your offer details and complete the required formalities.'],
  sign: ['Best regards,', 'Human Resources Team', 'Khalifa University'],
};
const SECOND_ROUND: MailView = {
  kind: 'interview',
  from: 'Recruitment Team',
  subject: 'Interview Update – Selected for Next Round',
  fields: [],
  body: ['Congratulations!', 'We are pleased to inform you that you have successfully cleared the initial interview stage and have been shortlisted for the second round of interviews.', 'Further details will be shared with you shortly.'],
  sign: ['Regards,', 'Recruitment Team'],
};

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

function makeSafeBox(): THREE.Group {
  const g = new THREE.Group();
  rbox(g, 0.5, 0.26, 0.36, 0, 0.13, 0, mat(0x7a4a32, 0.55), 0.03);
  box(g, -0.26, 0.26, 0.26, 0.3, -0.19, 0.19, mat(0x8a5a40, 0.5), true, false);
  box(g, -0.04, 0.04, 0.16, 0.24, 0.17, 0.2, mat(0xe8c77a, 0.3), false, false);
  return g;
}

export async function runMission2d(ctx: Mission2dCtx): Promise<void> {
  const { d, scene, nav, world, own } = ctx;
  const { dudu, bubu, audio } = d;
  const alive = () => d.isAlive();
  m2dprobe.log.length = 0;
  m2dprobe.cast.length = 0;
  m2dprobe.dialogue.length = 0;
  m2dprobe.calendar.length = 0;
  m2dprobe.mails.length = 0;
  m2dprobe.photoLog.length = 0;
  m2dprobe.signSteps.length = 0;
  m2dprobe.outfits.length = 0;
  m2dprobe.signatures = { groom: null, bride: null };
  m2dprobe.certificateHeld = false;
  m2dprobe.certificateStored = false;
  resetSignBridge();
  const mark = (n: number, what: string): void => {
    m2dprobe.seq = n;
    m2dprobe.log.push(`${n}:${what}`);
  };
  const say = (a: Actor, text: string, e?: Parameters<Director['say']>[2]): Promise<void> => {
    m2dprobe.dialogue.push(text);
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
  scene.add(car.group);
  car.group.visible = false;
  const reg: Registry = own(createRegistry(scene));
  m2dprobe.registry = reg;
  reg.group.visible = false;
  city.group.visible = false;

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
    m2dprobe.cast.push(a);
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
  const registrar = mkCast(REGISTRAR_SPEC, 'Registrar');
  const clerk = mkCast(CLERK_SPEC, 'Clerk');
  const dFamily = [amma, appa, sister];
  const bFamily = [bMom, bDad, bBro];
  const family = [...dFamily, ...bFamily];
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

  // ---------- the certificate (a prop that the carrier holds at his chest) ----------
  let carrier: Actor | null = null;
  let certT = 0;
  const holdCert = (a: Actor | null): void => {
    carrier = a;
    reg.certificate.visible = a !== null;
    m2dprobe.certificateHeld = a !== null;
  };

  let mugCarrier: Actor | null = null;

  // ---------- main frame hook ----------
  const unhook = d.onFrame((dt, t) => {
    if (city.group.visible) city.update(dt, t);
    ext.marker.update(t);
    reg.update(t);
    for (const a of cast) {
      if (!a.rig.root.visible) continue;
      if (!a.external) a.updateAuto(dt, nav);
      a.rig.mode = a.poseOverride ?? 'idle';
      a.rig.speed = a.speed;
      a.rig.update(dt);
      a.sync();
    }
    if (carrier) {
      certT += dt;
      const h = carrier.heading;
      reg.certificate.position.set(carrier.x + Math.sin(h) * 0.42, carrier.y + 1.18 + Math.sin(certT * 1.3) * 0.008, carrier.z + Math.cos(h) * 0.42);
      reg.certificate.rotation.set(-0.5, h, 0);
    }
    if (mugCarrier) {
      const h = mugCarrier.heading;
      mug.position.set(mugCarrier.x + Math.sin(h) * 0.38, mugCarrier.y + 0.95, mugCarrier.z + Math.cos(h) * 0.38);
    }
    camFn?.(dt);
  });

  // ---------- helpers ----------
  const burst = (x: number, y: number, z: number, n: number): void => d.fx.burst(V(x, y, z), n);
  const faceTo = (a: Actor, tx: number, tz: number): void => {
    a.heading = Math.atan2(tx - a.x, tz - a.z);
  };
  const resetActors = (): void => {
    for (const a of [dudu, bubu]) {
      a.goal = null;
      a.lookAt = null;
      a.poseOverride = null;
      a.external = false;
      a.speed = 0;
      a.y = 0;
      a.rig.root.visible = true;
      a.rig.belt.visible = false;
      a.rig.setHeadTurn(0);
      a.rig.setPhone(false);
      a.rig.setBackpack(false);
    }
    for (const a of cast) {
      a.goal = null;
      a.poseOverride = null;
      a.speed = 0;
      a.y = 0;
      a.rig.root.visible = false;
    }
    d.setExpr(dudu, 'neutral');
    d.setExpr(bubu, 'happy');
  };
  const setOutfits = (o: 'home' | 'festive'): void => {
    for (const a of everyone()) a.rig.setOutfit(o);
    m2dprobe.outfits.push(o);
  };
  const setSky = (k: 'morning' | 'day' | 'warm' | 'dusk'): void => {
    if (k === 'morning') {
      world.setSkyLook([0.5, 0.7, 1.0], [1.0, 0.9, 0.78], [1.0, 0.86, 0.6]);
      world.sun.color.setHex(0xffe2b0);
    } else if (k === 'day') {
      world.setSkyLook([0.4, 0.66, 1.0], [0.78, 0.9, 1.0], [0.95, 0.96, 0.88]);
      world.sun.color.setHex(0xfff2dc);
    } else if (k === 'warm') {
      world.setSkyLook([0.42, 0.62, 0.95], [0.95, 0.85, 0.7], [1.0, 0.82, 0.55]);
      world.sun.color.setHex(0xffd9a0);
    } else {
      world.setSkyLook([0.3, 0.32, 0.6], [0.96, 0.58, 0.46], [1.0, 0.72, 0.46]);
      world.sun.color.setHex(0xff9a6a);
    }
  };
  const setFog = (color: number, near: number, far: number): void => {
    if (fog) {
      fog.color.setHex(color);
      fog.near = near;
      fog.far = far;
    }
  };
  type Place = 'home' | 'city' | 'registry';
  const showPlace = (p: Place): void => {
    home.group.visible = p === 'home';
    for (const l of home.lights) l.visible = p === 'home';
    city.group.visible = p === 'city';
    reg.group.visible = p === 'registry';
    for (const l of reg.lights) l.visible = p === 'registry';
    if (p === 'home') home.enableDaylight(true);
    audio.setCity(p === 'city' ? 0.45 : 0);
    car.group.visible = p === 'city' || p === 'registry';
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
  let curLook = LOOKS.morning;
  const setHomeLook = (l: typeof LOOKS.morning): void => {
    curLook = l;
    home.setLook(l);
    d.setAmbient(l.hemi);
  };
  const lookTo = (to: typeof LOOKS.morning, dur: number): Promise<void> => {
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
    m2dprobe.calendar.push(`${month} ${day}${caption ? ` – ${caption}` : ''}`);
    audio.pageFlip();
  };
  const showMail = async (mail: MailView, secs: number): Promise<void> => {
    d.hud.set({ mail });
    m2dprobe.mails.push(`${mail.kind}:${mail.subject}`);
    audio.blip();
    await d.wait(secs);
    d.hud.set({ mail: null });
  };
  const hugPair = async (a: Actor, b: Actor, x: number, z: number, secs = 1.8): Promise<void> => {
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

  // ---------- Dudu's desk (the second bedroom) ----------
  const lap = makeLaptop();
  lap.group.position.set(DESK.x, 0.78, -19.15);
  lap.group.visible = false;
  scene.add(lap.group);
  ownGroup(m, lap.group);
  const blap = makeLaptop();
  blap.group.position.set(608.55, 0.6, -4.0);
  blap.group.rotation.y = Math.PI / 2;
  blap.group.visible = false;
  scene.add(blap.group);
  ownGroup(m, blap.group);
  const diagramTex = (() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 320;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = '#fbf8ef';
      g.fillRect(0, 0, 512, 320);
      g.strokeStyle = '#2b3a6b';
      g.fillStyle = '#2b3a6b';
      g.lineWidth = 4;
      g.font = '700 28px system-ui, sans-serif';
      const boxes: Array<[string, number, number]> = [['Client', 20, 120], ['API', 190, 120], ['Cache', 360, 40], ['DB', 360, 200]];
      for (const [t, x, y] of boxes) {
        g.strokeRect(x, y, 130, 70);
        g.fillText(t, x + 18, y + 44);
      }
      for (const [x1, y1, x2, y2] of [[150, 155, 190, 155], [320, 140, 360, 85], [320, 175, 360, 230]] as Array<[number, number, number, number]>) {
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    own(t);
    return t;
  })();
  const diagram = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshStandardMaterial({ map: diagramTex, roughness: 0.8 }));
  diagram.position.set(DESK.x - 1.0, 1.55, -19.92);
  diagram.visible = false;
  scene.add(diagram);
  ownGroup(m, diagram);
  const notes = new THREE.Group();
  box(notes, -0.12, 0.12, 0, 0.02, -0.09, 0.09, mat(0xfdfcf6, 0.9), false, false);
  box(notes, -0.07, 0.0, 0.02, 0.04, -0.04, 0.03, mat(0xf9e8a8, 0.9), false, false);
  notes.position.set(DESK.x + 0.55, 0.78, -19.1);
  notes.visible = false;
  scene.add(notes);
  ownGroup(m, notes);
  const mug = new THREE.Group();
  const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 14), mat(0xfff5ee, 0.4));
  mugBody.position.y = 0.05;
  mug.add(mugBody);
  const tea = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.01, 14), mat(0x9a5a30, 0.3));
  tea.position.y = 0.095;
  mug.add(tea);
  mug.visible = false;
  scene.add(mug);
  ownGroup(m, mug);
  const deskSeat = (a: Actor): void => {
    a.goal = null;
    a.place(DESK.x, DESK.z, DESK.y, Math.PI);
    a.poseOverride = 'type';
  };
  const openLaptop = (on: boolean, dur = 0.9): Promise<void> => {
    const from = on ? 1.45 : -0.28;
    const to = on ? -0.28 : 1.45;
    lap.screen.emissiveIntensity = on ? 0 : 0.9;
    audio.blip();
    return d.tween(dur, (u) => {
      lap.pivot.rotation.x = from + (to - from) * easeInOut(u);
      lap.screen.emissiveIntensity = on ? 0.9 * u : 0.9 * (1 - u);
    });
  };
  const deskShot = (dur = 0): Promise<void> | void => (dur > 0 ? shot(626.6, 1.4, -19.5, 624.0, 1.15, -18.7, dur) : cut(626.6, 1.4, -19.5, 624.0, 1.15, -18.7));
  const deskBack = (dur = 0): Promise<void> | void => (dur > 0 ? shot(625.8, 1.9, -15.8, 624, 1.0, -19.0, dur) : cut(625.8, 1.9, -15.8, 624, 1.0, -19.0));

  /** Sofa pair for the quiet scenes. */
  const sofaSit = (a: Actor, who: 'dudu' | 'bubu', pose: PoseMode): void => {
    a.goal = null;
    a.place(SOFA[who].x, SOFA[who].z, 0.44, Math.PI / 2);
    a.poseOverride = pose;
  };

  // =========================================================================================
  // 1. DUDU'S JOB STRUGGLES
  // =========================================================================================
  mark(1, 'job struggles');
  d.hud.set({ step: 1, mission: 'MISSION 2 – TOGETHER FOREVER', letterbox: true, hud: false, controls: false, fade: 1, mail: null, sign: null, title: null, banner: null });
  d.setCompanionFollow(false);
  resetActors();
  showPlace('home');
  furnishHome();
  home.frontDoor.rotation.y = 0;
  for (const a of everyone()) a.rig.setOutfit('home');
  setHomeLook(LOOKS.morning);
  setSky('morning');
  d.setFocus(null);
  d.setSunScale(0.5);
  lap.group.visible = true;
  diagram.visible = true;
  notes.visible = true;
  lap.pivot.rotation.x = 1.45;
  lap.screen.emissiveIntensity = 0;
  deskSeat(dudu);
  dudu.poseOverride = 'sitChair';
  bubu.place(605.2, -15.4, 0, 0);
  bubu.poseOverride = null;
  d.setExpr(dudu, 'neutral');
  deskShot();
  d.hud.set({ calendar: null });
  calendar(MONTHS[0] ?? 'AUGUST', 24, 'Morning');
  await d.fade(0.35, 0.8);
  await d.wait(1.2);
  d.hud.set({ calendar: null });
  // day 1: opens the laptop, checks the portals
  await d.fade(0, 0.8);
  await openLaptop(true);
  dudu.poseOverride = 'type';
  d.hud.set({ title: { main: 'Checking job portals', sub: null } });
  await d.wait(2.2);
  d.hud.set({ title: { main: 'Updating his resume', sub: null } });
  await deskBack(2.4);
  await d.wait(0.8);
  d.hud.set({ title: { main: 'Applying for jobs', sub: null } });
  await d.wait(2.0);
  d.hud.set({ title: null });
  // day 2: interview preparation, an online interview, the wait
  await d.fade(1, 0.7);
  calendar(MONTHS[0] ?? 'AUGUST', 26, 'Preparing for interviews');
  await d.wait(1.3);
  d.hud.set({ calendar: null });
  await lookTo(LOOKS.day, 0.01);
  deskShot();
  await d.fade(0, 0.7);
  d.hud.set({ title: { main: 'An online interview', sub: null } });
  dudu.poseOverride = 'type';
  d.setExpr(dudu, 'content');
  await d.wait(2.6);
  d.hud.set({ title: { main: 'Waiting for the result', sub: null } });
  d.setExpr(dudu, 'neutral');
  dudu.poseOverride = 'sitChair';
  await d.wait(2.4);
  d.hud.set({ title: null });
  await showMail(REJECTIONS[0] ?? OFFER, 5.2);
  d.setExpr(dudu, 'sad');
  await d.wait(1.6);
  // day 3: the same routine again, a second rejection (evening light)
  await d.fade(1, 0.7);
  calendar(MONTHS[0] ?? 'AUGUST', 28, 'Another morning');
  await d.wait(1.2);
  d.hud.set({ calendar: null });
  await lookTo(LOOKS.morning, 0.01);
  d.setExpr(dudu, 'neutral');
  dudu.poseOverride = 'type';
  deskBack();
  await d.fade(0, 0.7);
  await d.wait(2.0);
  await lookTo(LOOKS.evening, 4.5);
  await showMail(REJECTIONS[1] ?? OFFER, 5.2);
  d.setExpr(dudu, 'sad');
  dudu.poseOverride = 'cry';
  await deskShot(2.2);
  await d.wait(2.0);
  // day 4: frustration - the head lowers, rubbing his face, one more rejection
  await d.fade(1, 0.7);
  calendar(MONTHS[1] ?? 'SEPTEMBER', 1, 'Still no good news');
  await d.wait(1.3);
  d.hud.set({ calendar: null });
  await lookTo(LOOKS.day, 0.01);
  dudu.poseOverride = 'sitChair';
  deskShot();
  await d.fade(0, 0.7);
  await d.wait(2.2);
  await showMail(REJECTIONS[2] ?? OFFER, 5.0);
  dudu.poseOverride = 'cry';
  d.setExpr(dudu, 'sad');
  await d.wait(2.6);
  await openLaptop(false);
  await d.wait(1.0);
  // Bubu notices
  await lookTo(LOOKS.evening, 0.01);
  dudu.poseOverride = null;
  dudu.place(DESK.x, DESK.z + 0.25, 0, Math.PI);
  lap.group.visible = false;
  diagram.visible = false;
  notes.visible = false;
  await d.fade(1, 0.8);
  // the living room: Dudu sits alone on the sofa
  sofaSit(dudu, 'dudu', 'sitRest');
  d.setExpr(dudu, 'sad');
  bubu.place(605.2, -15.4, 0, 0);
  cut(611.8, 1.45, -1.8, 607.9, 0.95, -3.7);
  await d.fade(0, 1.0);
  await d.wait(1.8);
  bubu.lookAt = V(SOFA.dudu.x, 1.2, SOFA.dudu.z);
  d.setExpr(bubu, 'sad');
  void goHome(m, bubu, 609.1, -4.4, 1.7);
  await shot(612.2, 1.5, -6.6, 608.2, 0.95, -3.9, 3.4);
  await bubu.walkTo(608.9, -4.2, 1.5);
  bubu.lookAt = null;
  sofaSit(bubu, 'bubu', 'sitChair');
  d.setExpr(bubu, 'sad');
  await d.wait(0.5);
  d.toast('Bubu gently holds his hand');
  burst(SOFA.dudu.x + 0.1, 1.0, (SOFA.dudu.z + SOFA.bubu.z) / 2, 3);
  await shot(611.4, 1.25, -2.4, 607.9, 0.9, -3.9, 2.0);
  await say(dudu, "I'm trying every day, but nothing is working.", 'sad');
  await say(bubu, "Don't lose hope. You're doing your best.", 'sad');
  await say(dudu, 'What if I never get selected?', 'sad');
  await say(bubu, "I'll always believe in you, even when you stop believing in yourself.", 'love');
  await say(dudu, "I don't want to disappoint you.", 'sad');
  await say(bubu, 'You could never disappoint me. We\'ll figure everything out together.', 'love');
  // she hugs him; he feels a little better
  dudu.poseOverride = 'hug';
  bubu.poseOverride = 'cuddle';
  audio.softKiss();
  burst(SOFA.dudu.x + 0.1, 1.4, (SOFA.dudu.z + SOFA.bubu.z) / 2, 5);
  d.setExpr(bubu, 'love');
  d.setExpr(dudu, 'content');
  await shot(611.0, 1.3, -6.0, 607.9, 1.0, -3.9, 2.4);
  await d.wait(2.6);
  d.setExpr(dudu, 'happy');
  await d.wait(1.6);
  dudu.poseOverride = null;
  bubu.poseOverride = null;

  // =========================================================================================
  // 2. BUBU RECEIVES HER KHALIFA UNIVERSITY OFFER
  // =========================================================================================
  mark(2, "Bubu's offer");
  d.hud.set({ step: 2 });
  await d.fade(1, 0.9);
  calendar(MONTHS[1] ?? 'SEPTEMBER', 3, 'A few days later');
  await d.wait(1.4);
  d.hud.set({ calendar: null });
  await lookTo(LOOKS.day, 0.01);
  blap.group.visible = true;
  dudu.place(DESK.x + 0.4, DESK.z, 0.0, Math.PI);
  lap.group.visible = true;
  lap.pivot.rotation.x = -0.28;
  lap.screen.emissiveIntensity = 0.9;
  deskSeat(dudu);
  dudu.poseOverride = 'type';
  d.setExpr(dudu, 'neutral');
  sofaSit(bubu, 'bubu', 'type');
  d.setExpr(bubu, 'content');
  cut(612.2, 1.6, -2.6, 608.0, 0.95, -4.0);
  await d.fade(0, 1.0);
  await shot(611.4, 1.45, -3.0, 608.1, 0.95, -4.0, 2.4);
  audio.chime();
  d.setExpr(bubu, 'surprised');
  d.toast('New email');
  await d.wait(1.0);
  await showMail(OFFER, 9.0);
  d.setExpr(bubu, 'excited');
  bubu.poseOverride = 'sitCheer';
  await shot(610.6, 1.4, -2.8, 607.9, 1.2, -4.1, 1.4);
  await say(bubu, 'Dudu! Dudu! My offer letter arrived!', 'excited');
  d.setExpr(dudu, 'surprised');
  dudu.poseOverride = null;
  lap.group.visible = false;
  dudu.place(DESK.x, DESK.z + 0.2, 0, Math.PI);
  void goHome(m, dudu, 609.0, -2.7, 2.0);
  await say(dudu, 'Really? Let me see!', 'surprised');
  await say(bubu, 'Khalifa University!', 'excited');
  d.setExpr(dudu, 'excited');
  await say(dudu, "That's amazing!", 'excited');
  await say(bubu, 'Ten thousand dirhams!', 'excited');
  bubu.poseOverride = null;
  bubu.place(607.9, -4.1, 0, Math.PI / 2);
  blap.group.visible = false;
  const hx = 609.2;
  const hz = -2.9;
  dudu.place(hx, hz, 0, -Math.PI / 2);
  bubu.place(hx + 0.64, hz, 0, Math.PI / 2);
  dudu.poseOverride = 'hugStand';
  bubu.poseOverride = 'leanStand';
  await shot(hx + 0.3, 1.5, hz - 2.0, hx + 0.32, 1.45, hz, 1.6);
  audio.softKiss();
  audio.chime();
  burst(hx + 0.32, 1.9, hz, 8);
  d.setExpr(dudu, 'love');
  d.setExpr(bubu, 'love');
  await say(dudu, "I'm so proud of you!", 'love');
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  audio.setPlayful(true);
  // both celebrate
  dudu.place(hx - 0.2, hz, 0, Math.PI / 2);
  bubu.place(hx + 0.7, hz, 0, -Math.PI / 2);
  dudu.poseOverride = 'cheer';
  bubu.poseOverride = 'cheer';
  burst(hx + 0.25, 2.0, hz, 10);
  await d.wait(2.4);
  audio.setPlayful(false);
  // but Dudu is still waiting for his own breakthrough, and Bubu keeps supporting him
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  dudu.place(hx - 0.1, hz, 0, Math.PI / 2);
  bubu.place(hx + 0.6, hz, 0, -Math.PI / 2);
  d.setExpr(dudu, 'content');
  d.setExpr(bubu, 'love');
  await shot(hx + 0.3, 1.5, hz - 2.2, hx + 0.25, 1.4, hz, 2.4);
  await d.wait(0.8);
  d.setExpr(dudu, 'neutral');
  await d.wait(1.1);
  d.setExpr(bubu, 'love');
  burst(hx + 0.25, 1.8, hz, 4);
  d.toast('Bubu keeps believing in him');
  await d.wait(2.2);

  // =========================================================================================
  // 3. ONE MONTH OF TRYING
  // =========================================================================================
  mark(3, 'one month of trying');
  d.hud.set({ step: 3 });
  await d.fade(1, 0.9);
  const morningAt = async (day: number, month: string, caption: string): Promise<void> => {
    calendar(month, day, caption);
    await d.wait(1.5);
    d.hud.set({ calendar: null });
  };
  // (a) Dudu wakes up
  home.enableDaylight(true);
  await lookTo(LOOKS.morning, 0.01);
  bubu.place(606.0, -13.0, 0, 0);
  dudu.poseOverride = null;
  dudu.place(631.4, -6.4, 0, Math.PI);
  dudu.poseOverride = 'stretch';
  d.setExpr(dudu, 'content');
  bubu.rig.root.visible = false;
  cut(629.6, 1.7, -1.8, 631.4, 1.15, -6.2);
  await morningAt(5, MONTHS[1] ?? 'SEPTEMBER', 'Another morning');
  await d.fade(0, 0.8);
  await shot(629.9, 1.55, -2.6, 631.4, 1.15, -6.2, 3.0);
  // (b) the laptop: applications and interview topics
  await d.fade(1, 0.6);
  bubu.rig.root.visible = true;
  lap.group.visible = true;
  diagram.visible = true;
  notes.visible = true;
  deskSeat(dudu);
  d.setExpr(dudu, 'neutral');
  await lookTo(LOOKS.day, 0.01);
  deskBack();
  await morningAt(9, MONTHS[1] ?? 'SEPTEMBER', 'Checking applications');
  await d.fade(0, 0.7);
  await d.wait(2.2);
  d.hud.set({ title: { main: 'Java and system design', sub: null } });
  await shot(626.2, 1.45, -18.0, 624, 1.1, -18.9, 3.0);
  d.hud.set({ title: null });
  await d.fade(1, 0.6);
  // (c) an online interview, with notes
  await morningAt(15, MONTHS[1] ?? 'SEPTEMBER', 'Another interview');
  deskShot();
  d.setExpr(dudu, 'content');
  await d.fade(0, 0.7);
  await d.wait(3.2);
  d.setExpr(dudu, 'neutral');
  d.toast('Taking notes');
  await d.wait(1.8);
  // (d) Bubu brings tea
  await d.fade(1, 0.6);
  await morningAt(21, MONTHS[1] ?? 'SEPTEMBER', 'Keep going');
  await lookTo(LOOKS.evening, 0.01);
  bubu.place(622.6, -14.6, 0, 0);
  mug.visible = true;
  mugCarrier = bubu;
  d.setExpr(bubu, 'happy');
  deskBack();
  await d.fade(0, 0.7);
  await bubu.walkTo(624.9, -17.4, 1.5);
  mugCarrier = null;
  mug.position.set(DESK.x + 0.55, 0.8, -18.95);
  faceTo(bubu, DESK.x, DESK.z);
  await shot(627.0, 1.6, -15.9, 624.3, 1.2, -18.0, 1.8);
  d.setExpr(bubu, 'love');
  await say(bubu, "You've got this. I made you some tea.", 'love');
  d.setExpr(dudu, 'happy');
  await say(dudu, 'Thank you, Bubu.', 'happy');
  burst(624.6, 1.9, -18.0, 4);
  await d.wait(1.0);
  d.hud.set({ title: { main: 'Keep trying', sub: null } });
  await d.wait(1.6);
  d.hud.set({ title: null });
  await d.fade(1, 0.6);
  // (e) occasional updates
  mug.visible = false;
  await morningAt(27, MONTHS[1] ?? 'SEPTEMBER', 'Almost a month');
  await lookTo(LOOKS.morning, 0.01);
  bubu.rig.root.visible = false;
  deskShot();
  await d.fade(0, 0.7);
  d.toast('New email: Application received');
  audio.blip();
  await d.wait(2.6);
  d.setExpr(dudu, 'neutral');
  await d.wait(1.6);
  // ----- the positive result -----
  await d.fade(1, 0.6);
  await morningAt(3, MONTHS[2] ?? 'OCTOBER', 'One more morning');
  deskShot();
  await d.fade(0, 0.7);
  await d.wait(1.4);
  audio.chime();
  d.toast('New email');
  d.setExpr(dudu, 'surprised');
  await d.wait(1.0);
  await showMail(SECOND_ROUND, 8.0);
  d.setExpr(dudu, 'happy');
  await shot(625.6, 1.35, -17.4, 624, 1.25, -18.6, 1.6);
  await say(dudu, 'Bubu! Come here!', 'excited');
  bubu.rig.root.visible = true;
  bubu.place(622.8, -13.6, 0, 0);
  void goHome(m, bubu, 623.4, -16.4, 2.0);
  await say(bubu, 'What happened?', 'surprised');
  dudu.poseOverride = 'cheer';
  d.setExpr(dudu, 'excited');
  await say(dudu, 'I cleared the first round!', 'excited');
  await say(bubu, 'Really?!', 'surprised');
  await say(dudu, "I'm selected for the second round!", 'excited');
  dudu.poseOverride = null;
  lap.group.visible = false;
  audio.setPlayful(true);
  d.setExpr(bubu, 'excited');
  await hugPair(dudu, bubu, 623.1, -16.5, 0.5);
  dudu.place(623.1, -16.5, 0, -Math.PI / 2);
  bubu.place(623.74, -16.5, 0, Math.PI / 2);
  dudu.poseOverride = 'hugStand';
  bubu.poseOverride = 'leanStand';
  void shot(623.5, 1.55, -13.9, 623.42, 1.4, -16.5, 2.0);
  await say(bubu, 'I told you! I knew you could do it!', 'excited');
  await say(dudu, "I couldn't have done it without you.", 'love');
  dudu.poseOverride = 'cheer';
  bubu.poseOverride = 'cheer';
  dudu.place(622.9, -16.5, 0, 0);
  bubu.place(624.0, -16.5, 0, 0);
  burst(623.45, 2.2, -16.5, 10);
  d.hud.set({ title: { main: 'Second round shortlist', sub: 'A milestone, not the finish line.' } });
  await shot(623.5, 1.6, -13.4, 623.45, 1.5, -16.5, 2.6);
  await d.wait(2.4);
  d.hud.set({ title: null });
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  audio.setPlayful(false);

  // =========================================================================================
  // 4. PREPARING FOR OUR COURT MARRIAGE
  // =========================================================================================
  mark(4, 'getting ready');
  d.hud.set({ step: 4 });
  await d.fade(1, 0.9);
  diagram.visible = false;
  notes.visible = false;
  dudu.rig.root.visible = true;
  bubu.rig.root.visible = true;
  for (const [day, cap] of [[5, null], [8, null], [10, null], [12, 'Marriage day']] as Array<[number, string | null]>) {
    calendar(MONTHS[2] ?? 'OCTOBER', day, cap);
    await d.wait(day === 12 ? 2.0 : 0.9);
  }
  await d.wait(0.6);
  d.hud.set({ calendar: null });
  setOutfits('festive');
  await lookTo(LOOKS.morning, 0.01);
  // Bubu adjusts her outfit and her pink bow
  bubu.place(612.4, -4.0, 0, Math.PI / 2);
  bubu.poseOverride = 'adjustBow';
  d.setExpr(bubu, 'happy');
  dudu.place(615.0, -6.6, 0, Math.PI);
  dudu.poseOverride = null;
  d.setExpr(dudu, 'neutral');
  cut(609.4, 1.5, -2.0, 612.4, 1.25, -4.0);
  await d.fade(0, 1.0);
  await shot(609.6, 1.45, -3.2, 612.4, 1.25, -4.0, 3.4);
  // Dudu gets ready, then sees her
  bubu.poseOverride = null;
  bubu.place(612.4, -4.0, 0, Math.PI / 2);
  dudu.poseOverride = 'stretch';
  d.setExpr(dudu, 'content');
  await shot(617.8, 1.5, -8.6, 615.0, 1.2, -6.6, 2.4);
  dudu.poseOverride = null;
  faceTo(dudu, 612.4, -4.0);
  d.setExpr(dudu, 'surprised');
  await d.wait(1.0);
  d.setExpr(dudu, 'love');
  burst(614.0, 1.9, -5.4, 5);
  audio.chime();
  await shot(615.4, 1.55, -2.2, 613.6, 1.35, -5.0, 2.4);
  await d.wait(1.0);
  // the family arrives
  audio.knock();
  await d.wait(1.2);
  bubu.place(612.4, -4.0, 0, Math.PI / 2);
  const arrivals: Array<[Actor, number, number]> = [
    [amma, 616.4, -2.4], [appa, 617.2, -3.6], [sister, 616.4, -4.8],
    [bMom, 616.4, -6.0], [bDad, 617.2, -7.2], [bBro, 616.0, -8.2],
  ];
  for (const [a, x, z] of arrivals) {
    a.rig.setOutfit('festive');
    a.rig.root.visible = true;
    a.place(x + 4.0, z, 0, -Math.PI / 2);
    d.setExpr(a, 'happy');
  }
  await d.fade(1, 0.5);
  cut(619.4, 1.8, -0.8, 614.8, 1.3, -5.2);
  await d.fade(0, 0.6);
  audio.setPlayful(true);
  await Promise.all(arrivals.map(([a, x, z]) => a.walkTo(x, z, 1.8)));
  for (const [a] of arrivals) {
    faceTo(a, 613.6, -4.4);
    a.poseOverride = 'wave';
  }
  dudu.place(613.6, -5.0, 0, Math.PI / 2);
  d.setExpr(dudu, 'happy');
  burst(615.4, 2.0, -4.6, 8);
  await shot(620.6, 1.9, -3.2, 614.6, 1.3, -5.2, 3.4);
  for (const [a] of arrivals) a.poseOverride = null;
  audio.setPlayful(false);
  d.hud.set({ title: { main: "It's marriage day", sub: null } });
  await d.wait(2.4);
  d.hud.set({ title: null });
  // the drive to the registration office
  await d.fade(1, 0.8);
  d.setCompanionFollow(false);
  for (const a of cast) a.rig.root.visible = false;
  dudu.rig.root.visible = false;
  bubu.rig.root.visible = false;
  showPlace('city');
  setSky('morning');
  d.setSunScale(1);
  d.setFocus(ext.carSpot);
  city.removeVehicles((v) => v.axis === 'x' && Math.abs(v.pos - ext.carSpot.x) < 90);
  const driveCar = (x0: number, z0: number, x1: number, z1: number, secs: number): Promise<void> => {
    const yaw = Math.atan2(-(z1 - z0), x1 - x0);
    car.group.rotation.y = yaw;
    const dist = Math.hypot(x1 - x0, z1 - z0);
    return d.tween(secs, (u) => {
      const e = u * u * (3 - 2 * u);
      car.group.position.set(x0 + (x1 - x0) * e, 0, z0 + (z1 - z0) * e);
      car.update(0.016, (dist / secs) * 1.2, 0, 0);
    });
  };
  car.group.position.set(ext.carSpot.x, 0, ext.carSpot.z);
  car.group.rotation.y = Math.PI;
  car.setBoot(0);
  cut(ext.carSpot.x + 7, 2.2, ext.carSpot.z + 7.0, ext.carSpot.x - 2, 1.0, ext.carSpot.z);
  await d.fade(0, 0.9);
  audio.startEngine();
  follow(
    () => car.group.position,
    (p) => V(p.x + 9.0, 2.6, p.z + 5.2),
    () => V(car.group.position.x - 4, 1.0, car.group.position.z),
    2.6,
  );
  d.hud.set({ title: { main: 'On the way to the registration office', sub: null } });
  await driveCar(ext.carSpot.x, ext.carSpot.z, ext.carSpot.x - 70, ext.carSpot.z, 6.4);
  d.hud.set({ title: null });
  audio.stopEngine();
  await d.fade(1, 0.8);
  // arrival at the registration office
  showPlace('registry');
  d.setFocus(V(rx(14), 0, rz(-8)));
  setSky('day');
  d.setSunScale(1);
  d.setAmbient(0.8);
  car.group.position.set(rx(2.0), 0, rz(-14.2));
  car.group.rotation.y = 0;
  car.update(0.001, 0, 0, 0);
  for (const a of [dudu, bubu]) {
    a.rig.root.visible = true;
    a.poseOverride = null;
    a.rig.setOutfit('festive');
  }
  const waiting: Array<[Actor, number, number]> = [
    [amma, 9.6, -3.2], [appa, 10.8, -3.5], [sister, 12.0, -3.2],
    [bMom, 16.0, -3.2], [bDad, 17.2, -3.5], [bBro, 18.4, -3.2],
  ];
  for (const [a, x, z] of waiting) {
    a.rig.root.visible = true;
    a.place(rx(x), rz(z), 0.1, Math.PI);
    d.setExpr(a, 'happy');
  }
  dudu.place(rx(3.4), rz(-12.0), 0, Math.PI / 2);
  bubu.place(rx(4.5), rz(-12.0), 0, Math.PI / 2);
  cut(rx(24), 2.4, rz(-11), rx(10), 1.4, rz(-3));
  await d.fade(0, 0.9);
  audio.setPlayful(true);
  await shot(rx(21), 2.2, rz(-9.4), rx(11), 1.4, rz(-3.4), 3.0);
  // the couple walk up to the steps, holding hands
  dudu.rig.holdSide = 1;
  bubu.rig.holdSide = -1;
  dudu.poseOverride = 'holdWalk';
  bubu.poseOverride = 'holdWalk';
  const walkPair = (zEnd: number, xEnd: number): Promise<void> => Promise.all([dudu.walkTo(rx(xEnd) - 0.51, rz(zEnd), 1.5), bubu.walkTo(rx(xEnd) + 0.51, rz(zEnd), 1.5)]).then(() => undefined);
  void follow(
    () => V((dudu.x + bubu.x) / 2, 1.2, (dudu.z + bubu.z) / 2),
    (p) => V(p.x + 5.4, 1.9, p.z - 4.2),
    () => V((dudu.x + bubu.x) / 2, 1.2, (dudu.z + bubu.z) / 2 + 0.5),
    2.6,
  );
  await Promise.all([dudu.walkTo(rx(8.0), rz(-8.2), 1.6), bubu.walkTo(rx(9.2), rz(-8.2), 1.6)]);
  await walkPair(-5.2, 13);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  faceTo(dudu, rx(13), rz(0));
  faceTo(bubu, rx(13), rz(0));
  // the family waits for them and cheers
  for (const [a] of waiting) a.poseOverride = 'cheer';
  burst(rx(13), 2.2, rz(-3.6), 10);
  audio.chime();
  await shot(rx(20), 1.9, rz(-9.0), rx(13), 1.4, rz(-3.6), 2.2);
  await d.wait(2.0);
  for (const [a] of waiting) a.poseOverride = null;
  audio.setPlayful(false);

  // =========================================================================================
  // 5. COURT MARRIAGE AND THE SIGNATURES
  // =========================================================================================
  mark(5, 'court marriage');
  d.hud.set({ step: 5 });
  await d.fade(1, 0.9);
  d.setAmbient(0.85);
  d.setSunScale(0.3);
  d.setFocus(V(rx(14), 0, rz(10)));
  reg.setLook(1);
  const S = reg.seats;
  const sit = (a: Actor, x: number, z: number, heading: number): void => {
    a.goal = null;
    a.place(rx(x), rz(z), 0.46, heading);
    a.poseOverride = 'sitChair';
  };
  sit(registrar, S.registrar.x, S.registrar.z, Math.PI);
  registrar.rig.root.visible = true;
  clerk.rig.root.visible = true;
  clerk.place(rx(S.clerk.x), rz(S.clerk.z), 0, Math.PI);
  d.setExpr(registrar, 'content');
  d.setExpr(clerk, 'happy');
  for (const [a, x, z] of [[dudu, 13.5, -1.4], [bubu, 14.6, -1.4]] as Array<[Actor, number, number]>) {
    a.poseOverride = null;
    a.place(rx(x), rz(z), 0, 0);
  }
  const lineup: Array<[Actor, number, number]> = [
    [amma, 12.4, -2.6], [appa, 13.5, -3.0], [sister, 14.6, -2.6],
    [bMom, 15.7, -3.0], [bDad, 12.9, -3.9], [bBro, 14.9, -3.9],
  ];
  for (const [a, x, z] of lineup) {
    a.poseOverride = null;
    a.place(rx(x), rz(z), 0, 0);
  }
  cut(rx(14), 2.5, rz(-1.0), rx(14), 1.3, rz(12));
  await d.fade(0, 1.0);
  audio.setPlayful(false);
  // everyone walks in through the door and down the aisle
  const seatOf = (a: Actor): { x: number; z: number } => {
    const i = [amma, appa, sister, bMom, bDad, bBro].indexOf(a);
    return S.family[i] ?? { x: 14, z: 11.8 };
  };
  const toSeat = async (a: Actor): Promise<void> => {
    const s2 = seatOf(a);
    await a.walkTo(rx(14), rz(8.4), 1.7);
    await a.walkTo(rx(s2.x), rz(9.4), 1.7);
    await a.walkTo(rx(s2.x), rz(11.1), 1.4);
    sit(a, s2.x, s2.z, 0);
    a.rig.root.visible = true;
  };
  const walkIn = async (): Promise<void> => {
    dudu.rig.holdSide = 1;
    bubu.rig.holdSide = -1;
    dudu.poseOverride = 'holdWalk';
    bubu.poseOverride = 'holdWalk';
    void Promise.all([
      dudu.walkTo(rx(13.5), rz(8.0), 1.6),
      bubu.walkTo(rx(14.5), rz(8.0), 1.6),
    ]);
    await d.wait(2.4);
    for (const [i, [a]] of lineup.entries()) {
      void (async () => {
        await d.wait(i * 0.35);
        await toSeat(a);
      })();
    }
    await shot(rx(14), 2.2, rz(1.6), rx(14), 1.2, rz(11.0), 3.2);
    await Promise.all([dudu.walkTo(rx(13.5), rz(12.9), 1.6), bubu.walkTo(rx(14.5), rz(12.9), 1.6)]);
    dudu.poseOverride = null;
    bubu.poseOverride = null;
    await Promise.all([dudu.walkTo(rx(12.7), rz(13.2), 1.2), bubu.walkTo(rx(15.3), rz(13.2), 1.2)]);
    sit(dudu, S.couple[0]?.x ?? 12.7, S.couple[0]?.z ?? 14.1, 0);
    sit(bubu, S.couple[1]?.x ?? 15.3, S.couple[1]?.z ?? 14.1, 0);
  };
  await walkIn();
  await d.wait(1.8);
  await shot(rx(14), 1.9, rz(8.6), rx(14), 1.2, rz(16.6), 2.4);
  // the registrar places the form on the desk
  d.setExpr(registrar, 'content');
  await say(registrar, 'Please read the form carefully, and sign where it is indicated.', 'content');
  registrar.poseOverride = 'reach';
  reg.form.visible = true;
  reg.form.position.y = 1.15;
  audio.rustle();
  await d.tween(1.2, (u) => {
    reg.form.position.y = 1.15 - 0.325 * easeInOut(u);
  });
  registrar.poseOverride = 'sitChair';
  await d.wait(0.5);
  // the camera slowly moves towards the document
  await shot(rx(14), 1.75, rz(12.4), rx(14), 0.95, rz(16.5), 2.4);
  await shot(rx(14), 1.5, rz(15.1), rx(14), 0.82, rz(16.5), 3.2);
  // ----- the signing interface -----
  d.hud.set({ letterbox: false, controls: false, hud: false });
  let groomS: Stroke[] | null = null;
  let brideS: Stroke[] | null = null;
  let regDone = false;
  let stampDone = false;
  const base = () => ({ groom: groomS, bride: brideS, registrar: regDone, stamp: stampDone, date: MARRIAGE_DATE });
  const noteSign = (text: string): void => {
    const cur = d.hud.get().sign;
    if (cur) d.hud.set({ sign: { ...cur, note: text } });
    void d.wait(2.6).then(() => {
      const s3 = d.hud.get().sign;
      if (s3 && s3.note === text) d.hud.set({ sign: { ...s3, note: null } });
    });
  };
  m2dprobe.signSteps.push('groom');
  groomS = await askSignature(d, 'groom', { ...base(), groom: null });
  m2dprobe.signatures.groom = groomS;
  audio.chime();
  m2dprobe.signSteps.push('bride');
  const brideP = askSignature(d, 'bride', base());
  noteSign("Dudu's signature completed.");
  brideS = await brideP;
  m2dprobe.signatures.bride = brideS;
  audio.chime();
  m2dprobe.signSteps.push('review');
  for (;;) {
    const rp = reviewForm(d, base());
    noteSign(m2dprobe.signSteps.includes('redo') ? 'Signature updated.' : "Bubu's signature completed.");
    const r = await rp;
    if (r === 'submit') break;
    m2dprobe.signSteps.push('redo');
    if (r === 'groom') {
      groomS = await askSignature(d, 'groom', { ...base(), groom: null });
      m2dprobe.signatures.groom = groomS;
    } else {
      brideS = await askSignature(d, 'bride', { ...base(), bride: null });
      m2dprobe.signatures.bride = brideS;
    }
    audio.chime();
  }
  m2dprobe.signSteps.push('submitted');
  // the registrar adds the in-game signature and stamp
  await d.wait(0.8);
  regDone = true;
  d.hud.set({ sign: { ...base(), phase: 'review', note: null, zoom: 'out' } });
  await d.wait(2.8);
  stampDone = true;
  audio.knock();
  d.hud.set({ sign: { ...base(), phase: 'review', note: null, zoom: 'out' } });
  m2dprobe.signSteps.push('stamped');
  await d.wait(2.4);
  d.hud.set({ sign: null, letterbox: true });
  // the registrar acknowledges the completed (fictional, in-game) registration
  await shot(rx(14), 1.9, rz(11.4), rx(14), 1.25, rz(17.0), 1.8);
  audio.chime();
  await say(registrar, 'Congratulations. Your in-game registration is complete.', 'happy');
  // the certificate is handed over
  for (const a of [dudu, bubu]) {
    a.goal = null;
    a.poseOverride = null;
  }
  dudu.place(rx(13.5), rz(15.0), 0, 0);
  bubu.place(rx(14.7), rz(15.0), 0, 0);
  registrar.poseOverride = 'reach';
  reg.certificate.visible = true;
  reg.certificate.position.set(rx(15.6), 1.15, rz(17.0));
  reg.certificate.rotation.set(-0.5, Math.PI, 0);
  audio.setPlayful(true);
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  await shot(rx(15.6), 1.7, rz(20.2), rx(14), 1.15, rz(15.4), 1.8);
  await d.tween(1.4, (u) => {
    const e = easeInOut(u);
    reg.certificate.position.set(rx(15.6 - 2.0 * e), 1.15 + 0.08 * e, rz(17.0 - 1.6 * e));
  });
  registrar.poseOverride = 'sitChair';
  dudu.heading = Math.PI;
  bubu.heading = Math.PI;
  holdCert(dudu);
  await shot(rx(11.6), 1.7, rz(11.6), rx(14), 1.25, rz(15.0), 2.4);
  d.setExpr(dudu, 'love');
  d.setExpr(bubu, 'love');
  await d.wait(1.2);
  await say(dudu, "So, we're officially married now!", 'love');
  await say(bubu, 'Forever, Dudu.', 'love');
  await say(dudu, 'Forever.', 'love');
  // holding hands
  dudu.rig.holdSide = 1;
  bubu.rig.holdSide = -1;
  dudu.place(rx(13.5), rz(15.0), 0, Math.PI);
  bubu.place(rx(14.52), rz(15.0), 0, Math.PI);
  dudu.poseOverride = 'holdWalk';
  bubu.poseOverride = 'holdWalk';
  burst(rx(14.0), 1.9, rz(15.0), 6);
  await shot(rx(12.2), 1.6, rz(11.9), rx(14), 1.3, rz(15.0), 1.6);
  await d.wait(1.8);
  // the gentle kiss on the forehead
  holdCert(null);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  await hugPair(dudu, bubu, rx(13.4), rz(15.0), 0.4);
  dudu.place(rx(13.4), rz(15.0), 0, -Math.PI / 2);
  bubu.place(rx(14.04), rz(15.0), 0, Math.PI / 2);
  dudu.poseOverride = 'hugStand';
  bubu.poseOverride = 'leanStand';
  d.setExpr(dudu, 'love');
  d.setExpr(bubu, 'love');
  await shot(rx(12.2), 1.65, rz(12.6), rx(13.72), 1.45, rz(15.0), 1.6);
  audio.softKiss();
  burst(rx(13.72), 1.95, rz(15.0), 8);
  await d.wait(2.6);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  dudu.place(rx(13.5), rz(15.0), 0, Math.PI);
  bubu.place(rx(14.52), rz(15.0), 0, Math.PI);
  holdCert(dudu);
  // the family congratulates them
  for (const [i, a] of [amma, appa, sister, bMom, bDad, bBro].entries()) {
    const s2 = seatOf(a);
    a.place(rx(s2.x), rz(s2.z), 0, 0);
    a.poseOverride = 'cheer';
    d.setExpr(a, 'excited');
    void i;
  }
  audio.chime();
  burst(rx(14), 2.4, rz(12.4), 14);
  await shot(rx(14), 2.0, rz(9.0), rx(14), 1.3, rz(14.4), 2.4);
  await d.wait(3.0);
  for (const a of family) a.poseOverride = null;
  audio.setPlayful(false);

  // =========================================================================================
  // 6. FAMILY PHOTOGRAPHS
  // =========================================================================================
  mark(6, 'family photographs');
  d.hud.set({ step: 6 });
  // hugs and congratulations first
  holdCert(null);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  const clap = (): void => {
    for (const a of family) {
      a.poseOverride = 'cheer';
      d.setExpr(a, 'happy');
    }
  };
  amma.place(rx(10.4), rz(8.6), 0, 0);
  appa.place(rx(11.6), rz(8.6), 0, 0);
  bMom.place(rx(16.6), rz(8.6), 0, 0);
  bDad.place(rx(17.8), rz(8.6), 0, 0);
  sister.place(rx(9.6), rz(7.2), 0, 0);
  bBro.place(rx(18.6), rz(7.2), 0, 0);
  for (const a of family) a.poseOverride = null;
  await hugPair(dudu, amma, rx(10.4), rz(10.4), 2.0);
  amma.place(rx(10.6), rz(8.6), 0, 0);
  dudu.place(rx(12.4), rz(9.4), 0, Math.PI);
  await hugPair(bubu, bMom, rx(16.0), rz(10.4), 2.0);
  bMom.place(rx(16.6), rz(8.6), 0, 0);
  bubu.place(rx(14.6), rz(9.4), 0, Math.PI);
  clap();
  audio.setPlayful(true);
  audio.chime();
  burst(rx(14), 2.3, rz(9.4), 12);
  await shot(rx(14), 1.8, rz(3.0), rx(14), 1.3, rz(9.0), 2.6);
  await d.wait(0.6);
  for (const a of family) a.poseOverride = null;

  // the viewfinder: the player picks the picture and takes it with the in-game camera
  const CX = 14;
  const CZ = 8.2;
  type Slot = [Actor, number, number, PoseMode | null];
  const arrange = (slots: Slot[], cam: [number, number, number], look: [number, number, number], certIn = false): void => {
    for (const a of everyone()) a.rig.root.visible = false;
    for (const [a, ox, oz, pose] of slots) {
      a.rig.root.visible = true;
      a.goal = null;
      a.place(rx(CX + ox), rz(CZ + oz), 0, Math.PI);
      a.poseOverride = pose;
      d.setExpr(a, 'happy');
    }
    holdCert(certIn ? dudu : null);
    cut(rx(cam[0]), cam[1], rz(cam[2]), rx(look[0]), look[1], rz(look[2]));
  };
  const couple2 = (l: PoseMode | null = 'posePic'): Slot[] => [[dudu, -0.55, 0, l], [bubu, 0.55, 0, l]];
  const subjects: PhotoSubject[] = [
    {
      id: 'certificate',
      label: 'With the certificate',
      title: 'Our marriage certificate',
      caption: 'Dudu and Bubu holding their signed marriage certificate.',
      frame: () => arrange([[dudu, -0.5, 0, null], [bubu, 0.55, 0, null]], [14, 1.55, 4.6], [14, 1.3, 8.2], true),
    },
    {
      id: 'together',
      label: 'Just the two of us',
      title: 'Standing together',
      caption: 'Dudu and Bubu standing together.',
      frame: () => arrange(couple2(), [14, 1.5, 4.6], [14, 1.35, 8.2]),
    },
    {
      id: 'dudu-family',
      label: "With Dudu's family",
      title: "With Dudu's family",
      caption: "Dudu and Bubu with Dudu's family.",
      frame: () =>
        arrange([...couple2(), [amma, -1.7, 0.4, null], [appa, -2.7, 0.4, null], [sister, 1.7, 0.4, 'wave']], [14, 1.7, 3.4], [14, 1.3, 8.2]),
    },
    {
      id: 'bubu-family',
      label: "With Bubu's family",
      title: "With Bubu's family",
      caption: "Dudu and Bubu with Bubu's family.",
      frame: () =>
        arrange([...couple2(), [bMom, 1.7, 0.4, null], [bDad, 2.7, 0.4, null], [bBro, -1.7, 0.4, 'wave']], [14, 1.7, 3.4], [14, 1.3, 8.2]),
    },
    {
      id: 'both-families',
      label: 'Both families',
      title: 'Both families together',
      caption: 'The two families together.',
      frame: () =>
        arrange(
          [...couple2(null), [amma, -1.7, 0.5, null], [appa, -2.7, 0.5, null], [sister, -3.7, 0.5, 'wave'], [bMom, 1.7, 0.5, null], [bDad, 2.7, 0.5, null], [bBro, 3.7, 0.5, 'wave']],
          [14, 1.9, 1.8],
          [14, 1.25, 8.2],
        ),
    },
    {
      id: 'group',
      label: 'Final group photograph',
      title: 'One big family',
      caption: 'The final large family group photograph.',
      frame: () =>
        arrange(
          [
            [dudu, -0.55, -0.7, 'posePic'], [bubu, 0.55, -0.7, 'posePic'],
            [amma, -1.8, -0.3, 'cheer'], [appa, -2.9, -0.3, null], [sister, -4.0, -0.3, 'wave'],
            [bMom, 1.8, -0.3, 'cheer'], [bDad, 2.9, -0.3, null], [bBro, 4.0, -0.3, 'wave'],
            [registrar, -1.2, 0.9, null], [clerk, 1.2, 0.9, 'wave'],
          ],
          [14, 2.1, 0.8],
          [14, 1.3, 8.4],
        ),
    },
  ];
  audio.setPlayful(false);
  d.setAmbient(0.95);
  const shots = await photoSession(d, { place: 'Registration office', hint: 'Choose a picture, then press the shutter', subjects, min: subjects.length });
  for (const p of shots) m2dprobe.photoLog.push(`${p.id}:${p.title}`);
  d.hud.set({ camera: null, photoPreview: null, letterbox: true });
  holdCert(null);

  // =========================================================================================
  // 7. RETURNING HOME
  // =========================================================================================
  mark(7, 'returning home');
  d.hud.set({ step: 7 });
  await d.fade(1, 0.9);
  for (const a of cast) a.rig.root.visible = false;
  dudu.rig.root.visible = false;
  bubu.rig.root.visible = false;
  showPlace('city');
  setSky('warm');
  d.setSunScale(1);
  d.setFocus(ext.carSpot);
  city.removeVehicles((v) => v.axis === 'x' && Math.abs(v.pos - ext.carSpot.x) < 90);
  car.group.position.set(ext.carSpot.x - 70, 0, ext.carSpot.z);
  car.group.rotation.y = 0;
  cut(ext.carSpot.x - 80, 2.4, ext.carSpot.z + 6.5, ext.carSpot.x - 66, 1.0, ext.carSpot.z);
  await d.fade(0, 0.9);
  audio.startEngine();
  follow(
    () => car.group.position,
    (p) => V(p.x - 9.0, 2.6, p.z + 5.2),
    () => V(car.group.position.x + 5, 1.0, car.group.position.z),
    2.6,
  );
  d.hud.set({ title: { main: 'Back home, officially married', sub: null } });
  await driveCar(ext.carSpot.x - 70, ext.carSpot.z, ext.carSpot.x - 8, ext.carSpot.z, 5.2);
  d.hud.set({ title: null });
  audio.stopEngine();
  await d.fade(1, 0.8);

  // they enter the house together
  showPlace('home');
  furnishHome();
  setSky('dusk');
  d.setSunScale(0.5);
  d.setFocus(null);
  await lookTo(LOOKS.evening, 0.01);
  dudu.rig.root.visible = true;
  bubu.rig.root.visible = true;
  resetActors();
  setOutfits('festive');
  const safe = makeSafeBox();
  safe.position.set(617.4, 0.555, -1.3);
  scene.add(safe);
  ownGroup(m, safe);
  home.frontDoor.rotation.y = -1.5;
  dudu.place(591.4, -3.2, 0, Math.PI / 2);
  bubu.place(590.6, -4.1, 0, Math.PI / 2);
  holdCert(dudu);
  cut(602.4, 1.7, -1.0, 597.0, 1.2, -3.6);
  await d.fade(0, 1.0);
  audio.setPlayful(false);
  dudu.rig.holdSide = 1;
  bubu.rig.holdSide = -1;
  dudu.poseOverride = 'holdWalk';
  bubu.poseOverride = 'holdWalk';
  await Promise.all([dudu.walkTo(601.0, -3.4, 1.5), bubu.walkTo(600.9, -4.4, 1.5)]);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  await d.tween(0.9, (u) => (home.frontDoor.rotation.y = -1.5 * (1 - easeInOut(u))));
  audio.doorOpen();
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  // Dudu puts the certificate in a safe place
  void follow(
    () => V(dudu.x, 1.2, dudu.z),
    (p) => V(p.x - 4.4, 1.9, p.z + 3.2),
    () => V(dudu.x + 1.4, 1.1, dudu.z),
    2.4,
  );
  void goHome(m, bubu, 612.4, -3.6, 1.6);
  await goHome(m, dudu, 615.4, -1.4, 1.7);
  faceTo(dudu, 617.4, -1.3);
  camFn = null;
  d.setCompanionFollow(false);
  await shot(612.4, 1.55, -3.6, 616.8, 0.9, -1.4, 2.0);
  await d.waitInteract('E – Look at the certificate', 'Interact – Look at the certificate');
  d.hud.set({ letterbox: false });
  await viewForm(d, { groom: groomS ?? m2dprobe.signatures.groom, bride: brideS ?? m2dprobe.signatures.bride, registrar: true, stamp: true, date: MARRIAGE_DATE });
  d.hud.set({ letterbox: true });
  m2dprobe.signSteps.push('viewed');
  await d.wait(0.6);
  await d.tween(1.2, (u) => {
    const e = easeInOut(u);
    carrier = null;
    reg.certificate.position.set(616.4 + (617.4 - 616.4) * e, 1.25 - (1.25 - 0.85) * e, -1.3);
    reg.certificate.rotation.set(-(Math.PI / 2) * e - 0.5 * (1 - e), 0, 0);
  });
  await d.wait(0.5);
  reg.certificate.visible = false;
  m2dprobe.certificateHeld = false;
  m2dprobe.certificateStored = true;
  audio.chime();
  d.toast('The certificate is safe');
  burst(617.4, 1.1, -1.3, 5);
  await d.wait(1.6);

  // they sit together and look at their marriage photographs
  void goHome(m, bubu, 609.0, -4.9, 1.6);
  await goHome(m, dudu, 609.0, -2.8, 1.6);
  sofaSit(dudu, 'dudu', 'sitChair');
  sofaSit(bubu, 'bubu', 'sitChair');
  audio.setPlayful(false);
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  cut(611.6, 1.35, -2.2, 607.9, 0.95, -3.9);
  await d.wait(1.2);
  d.hud.set({ albumOpen: true });
  await d.wait(5.0);
  d.hud.set({ albumOpen: false });
  d.toast('Holding hands');
  burst(SOFA.dudu.x + 0.2, 1.0, (SOFA.dudu.z + SOFA.bubu.z) / 2, 4);
  await shot(611.4, 1.25, -3.2, 607.9, 0.9, -3.9, 2.0);
  // a gentle hug
  dudu.poseOverride = 'hug';
  bubu.poseOverride = 'cuddle';
  audio.softKiss();
  d.setExpr(dudu, 'love');
  d.setExpr(bubu, 'love');
  burst(SOFA.dudu.x + 0.1, 1.4, (SOFA.dudu.z + SOFA.bubu.z) / 2, 6);
  await shot(611.0, 1.3, -6.0, 607.9, 1.0, -3.9, 2.4);
  await say(dudu, "We've come a long way.", 'love');
  await say(bubu, "And we're only getting started.", 'love');
  await say(dudu, 'So many memories already.', 'happy');
  await say(bubu, 'And a lifetime more to come.', 'love');
  // the final close-up of both of them smiling
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  await shot(610.5, 1.4, -3.9, 607.9, 1.2, -3.9, 2.4);
  await d.wait(2.2);
  // a beautiful pullback
  await shot(620.5, 2.9, -3.9, 607.6, 1.0, -3.9, 6.5);
  audio.setPlayful(false);
  d.hud.set({ title: { main: 'MISSION 2 – SCENE 4 COMPLETE', sub: null } });
  await d.wait(3.6);
  d.hud.set({ title: { main: 'OFFICIALLY, FOREVER.', sub: 'Two people, one journey, one lifetime together.' } });
  await d.wait(4.8);
  await d.fade(1, 1.8);
  d.hud.set({ title: null, calendar: null, mail: null, sign: null, letterbox: false, albumOpen: false });
  audio.setCity(0);
  audio.stopEngine();
  if (fog && fog0) setFog(fog0.color, fog0.near, fog0.far);
  unhook();
}
