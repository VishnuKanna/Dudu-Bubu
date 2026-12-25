import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type Expression = 'happy' | 'excited' | 'love' | 'surprised' | 'shy' | 'neutral' | 'content' | 'sad';
export type PoseMode =
  | 'idle'
  | 'locomotion'
  | 'push'
  | 'knock'
  | 'look'
  | 'cheer'
  | 'hold'
  | 'sit'
  | 'openDoor'
  | 'reach'
  | 'sitChair'
  | 'eat'
  | 'sitEdge'
  | 'kiss'
  | 'cuddle'
  | 'sleep'
  | 'tease'
  | 'pout'
  | 'hug'
  | 'drink'
  | 'toast'
  | 'rideFront'
  | 'ridePillion'
  | 'adjustBow'
  | 'wave'
  | 'hugStand'
  | 'leanStand'
  | 'treadmill'
  | 'curl'
  | 'press'
  | 'benchPress'
  | 'drinkStand'
  | 'stretch'
  | 'cook'
  | 'sitRest'
  | 'cry'
  | 'comfort'
  | 'drive'
  | 'pray'
  | 'holdWalk'
  | 'shoot'
  | 'selfie'
  | 'posePic'
  | 'point'
  | 'type'
  | 'sitPoint'
  | 'sitCheer';

export interface BearSpec {
  fur: number;
  muzzle: number;
  inner: number;
  nose: number;
  hoodie: number;
  cuff: number;
  pants: number;
  shoes: number;
  pack: number;
  bow: boolean;
  scale: number;
  /** Small accessories that tell family members apart. */
  extras?: Array<'glasses' | 'bindi' | 'jasmine' | 'moustache' | 'bun' | 'ponytail'>;
  /** Draws the long skirt (instead of a veshti) in festive wear. Bubu (bow) always wears the skirt. */
  skirt?: boolean;
  /** Colours of this character's festive wear: top, skirt/veshti, border. */
  festive?: { top: number; bottom: number; border: number };
}

// Colours and proportions follow the character reference sheet.
export const DUDU_SPEC: BearSpec = {
  fur: 0xa8672e,
  muzzle: 0xf2cc9f,
  inner: 0xd99a6c,
  nose: 0x3b2417,
  hoodie: 0xead7bb,
  cuff: 0xa8672e,
  pants: 0x2f2d33,
  shoes: 0xf4f1ee,
  pack: 0x2a2a30,
  bow: false,
  scale: 0.82,
};

export const BUBU_SPEC: BearSpec = {
  fur: 0xfffaf5,
  muzzle: 0xfff0ea,
  inner: 0xf9c4d1,
  nose: 0x2e2429,
  hoodie: 0xf49ab0,
  cuff: 0xfffaf5,
  pants: 0x453a42,
  shoes: 0xf06a8c,
  pack: 0xf6d6cf,
  bow: true,
  scale: 0.78,
};

interface Pose {
  lArmX: number;
  rArmX: number;
  lArmZ: number;
  rArmZ: number;
  /** Elbow bend: X swings the forearm forwards/up, Z swings it sideways (used when the upper arm is raised out to the side). */
  lForeX: number;
  rForeX: number;
  lForeZ: number;
  rForeZ: number;
  lLegX: number;
  rLegX: number;
  lean: number;
  bob: number;
  headYaw: number;
  headPitch: number;
  headRoll: number;
  drop: number;
  roll: number;
}

const REST: Pose = {
  lArmX: 0,
  rArmX: 0,
  lArmZ: 0.08,
  rArmZ: -0.08,
  lForeX: 0,
  rForeX: 0,
  lForeZ: 0,
  rForeZ: 0,
  lLegX: 0,
  rLegX: 0,
  lean: 0,
  bob: 0,
  headYaw: 0,
  headPitch: 0,
  headRoll: 0,
  drop: 0,
  roll: 0,
};

/** Head-kiss pose parameters (tuned numerically with tools/tune-kiss.mts, verified in tests/kiss.test.ts, so the kiss lands on Bubu's head). */
export const KISS = { roll: 0.016, yaw: 1.474, pitch: 0.013, headRoll: -0.124 };
export const CUDDLE = { roll: 0.128, headRoll: 0.756, yaw: 0.1, drop: -0.158 };

const POSE_KEYS = Object.keys(REST) as Array<keyof Pose>;

const sphereGeo = new THREE.SphereGeometry(1, 28, 20);
const capsuleGeo = new THREE.CapsuleGeometry(1, 1, 8, 16);

function mat(color: number, rough = 0.62): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
}

function ball(m: THREE.Material, r: number, sx = 1, sy = 1, sz = 1): THREE.Mesh {
  const mesh = new THREE.Mesh(sphereGeo, m);
  mesh.scale.set(r * sx, r * sy, r * sz);
  mesh.castShadow = true;
  return mesh;
}

interface OutfitParts {
  homeOnly: THREE.Object3D[];
  gymOnly: THREE.Object3D[];
  festiveOnly: THREE.Object3D[];
  hoodMats: THREE.MeshStandardMaterial[];
  pantsLegs: THREE.Mesh[];
  sleeves: THREE.Mesh[];
}

export type Outfit = 'home' | 'gym' | 'festive';

export class BearRig {
  readonly root = new THREE.Group();
  mode: PoseMode = 'idle';
  /** Signed forward speed in m/s (negative when walking backwards). */
  speed = 0;
  running = false;
  /** Called on every footfall. */
  onStep: (() => void) | null = null;

  private pivot = new THREE.Group();
  private head = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private foreL = new THREE.Group();
  private foreR = new THREE.Group();
  private outfitParts: OutfitParts = { homeOnly: [], gymOnly: [], festiveOnly: [], hoodMats: [], pantsLegs: [], sleeves: [] };
  private outfit: Outfit = 'home';
  /** The outfit currently worn (used by the tests). */
  get outfitName(): Outfit {
    return this.outfit;
  }
  /** Which side the partner is on while holding hands (+1 = the character's left / local +x). */
  holdSide: 1 | -1 = 1;
  private phone: THREE.Group | null = null;
  private pantsMat: THREE.MeshStandardMaterial = mat(0, 1);
  /** Exercise repetition phase (0 = start, 1 = top of the movement). Driven by the scene; a second one lets the arms alternate. */
  rep = 0;
  rep2 = 0;
  /** Belt speed in m/s while the 'treadmill' pose is active. */
  treadSpeed = 0;
  private legL = new THREE.Group();
  private legR = new THREE.Group();
  private eyes: THREE.Mesh[] = [];
  private pupilScaleY = 1;
  private smile = new THREE.Mesh();
  private mouthOpen = new THREE.Mesh();
  private tongue = new THREE.Mesh();
  private cheeks: THREE.Mesh[] = [];
  private heartEyes: THREE.Sprite[] = [];
  private brows: THREE.Mesh[] = [];
  private ears: Array<{ ear: THREE.Mesh; inner: THREE.Mesh; sx: number }> = [];
  private tears: Array<{ drop: THREE.Mesh; streak: THREE.Mesh; sx: number; ph: number }> = [];
  private wet: THREE.Mesh[] = [];
  private earAmt = 0;
  private tearAmt = 0;
  /** Seat belt strap across the chest (hidden unless a scene fastens it). */
  readonly belt = new THREE.Mesh();
  private cur: Pose = { ...REST };
  private phase = 0;
  private time = Math.random() * 10;
  private blinkIn = 2 + Math.random() * 3;
  private blink = 0;
  private expr: Expression = 'happy';
  private extraHeadYaw = 0;
  private turnCur = 0;
  private turnTarget = 0;
  private lastMode: PoseMode = 'idle';
  private slowT = 0;
  private slowRate = 3;
  private openAmt = 0;
  private openTarget = 0;
  readonly carry: THREE.Group = new THREE.Group();
  /** Anchor in the left hand. */
  readonly carryL: THREE.Group = new THREE.Group();
  /** Backpack, straps and flap. Can be hidden (e.g. when Dudu takes it off at home). */
  readonly packGroup = new THREE.Group();

  constructor(readonly spec: BearSpec, name: string) {
    this.root.name = name;
    this.root.scale.setScalar(spec.scale);
    this.root.add(this.pivot);
    this.build();
    this.setExpression('happy');
  }

  private build(): void {
    const s = this.spec;
    const fur = mat(s.fur, 0.72);
    const hood = mat(s.hoodie, 0.8);
    const pants = mat(s.pants, 0.8);
    this.pantsMat = pants;
    const shoes = mat(s.shoes, 0.5);
    const dark = mat(0x1d1519, 0.3);
    const p = this.pivot;
    p.add(this.packGroup);

    // Legs
    for (const side of [1, -1]) {
      const leg = side === 1 ? this.legL : this.legR;
      leg.position.set(side * 0.18, 0.44, 0);
      const l = new THREE.Mesh(capsuleGeo, pants);
      l.scale.set(0.15, 0.12, 0.15);
      l.position.y = -0.14;
      l.castShadow = true;
      this.outfitParts.pantsLegs.push(l);
      // gym shorts: the trouser leg is cut short and the bare fur shows below it
      const bare = new THREE.Mesh(capsuleGeo, fur);
      bare.scale.set(0.125, 0.075, 0.125);
      bare.position.y = -0.2;
      bare.visible = false;
      this.outfitParts.gymOnly.push(bare);
      leg.add(bare);
      const shoe = ball(shoes, 0.17, 1, 0.68, 1.4);
      shoe.position.set(0, -0.35, 0.06);
      const sole = ball(mat(0xfdfdfd, 0.9), 0.17, 1.02, 0.25, 1.42);
      sole.position.set(0, -0.44, 0.06);
      leg.add(l, shoe, sole);
      p.add(leg);
    }

    // Body (hoodie)
    const body = ball(hood, 0.43, 1.02, 1.1, 0.92);
    body.position.y = 0.8;
    p.add(body);
    const hemMat = mat(s.hoodie, 0.9);
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 10, 28), hemMat);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = 0.42;
    hem.scale.set(1.2, 1, 1.0);
    p.add(hem);
    const hoodRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.085, 12, 28), hood);
    hoodRing.rotation.x = Math.PI / 2;
    hoodRing.position.set(0, 1.2, -0.02);
    hoodRing.castShadow = true;
    p.add(hoodRing);
    this.outfitParts.homeOnly.push(hoodRing);
    this.outfitParts.hoodMats.push(hood, hemMat);
    for (const sx of [-0.09, 0.09]) {
      const string = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 6), mat(0xd7c4a6));
      string.position.set(sx, 0.98, 0.37);
      p.add(string);
      this.outfitParts.homeOnly.push(string);
    }
    // Pocket
    const pocketMat = mat(s.hoodie, 0.9);
    this.outfitParts.hoodMats.push(pocketMat);
    const pocket = ball(pocketMat, 0.2, 1.4, 0.4, 0.2);
    this.outfitParts.homeOnly.push(pocket);
    pocket.position.set(0, 0.62, 0.38);
    p.add(pocket);

    // Backpack
    if (s.bow) {
      const pack = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.46, 0.2, 3, 0.08), mat(s.pack, 0.7));
      pack.position.set(0, 0.8, -0.43);
      pack.castShadow = true;
      const heart = ball(mat(0xf0708f, 0.5), 0.07, 1, 1, 0.3);
      heart.position.set(0, 0.8, -0.54);
      this.packGroup.add(pack, heart);
    } else {
      const pack = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.58, 0.26, 3, 0.09), mat(s.pack, 0.7));
      pack.position.set(0, 0.82, -0.45);
      pack.castShadow = true;
      const flap = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.22, 0.04, 2, 0.02), mat(0x3a3a42, 0.7));
      flap.position.set(0, 0.97, -0.59);
      this.packGroup.add(pack, flap);
    }
    for (const sx of [-0.17, 0.17]) {
      const strap = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.5, 0.05, 2, 0.02), mat(s.bow ? 0xe9a5b5 : 0x1e1e24, 0.7));
      strap.position.set(sx, 0.95, 0.31);
      strap.rotation.x = -0.2;
      this.packGroup.add(strap);
    }

    // Arms: a shoulder joint (the upper sleeve) and an elbow joint (forearm group with cuff, hand and the carry anchor)
    for (const side of [1, -1]) {
      const arm = side === 1 ? this.armL : this.armR;
      const fore = side === 1 ? this.foreL : this.foreR;
      arm.position.set(side * 0.45, 1.02, 0);
      const sleeve = new THREE.Mesh(capsuleGeo, hood);
      sleeve.scale.set(0.12, 0.075, 0.12);
      sleeve.position.y = -0.1;
      sleeve.castShadow = true;
      this.outfitParts.sleeves.push(sleeve);
      const furUpper = new THREE.Mesh(capsuleGeo, fur);
      furUpper.scale.set(0.105, 0.07, 0.105);
      furUpper.position.y = -0.16;
      furUpper.visible = false;
      furUpper.castShadow = true;
      this.outfitParts.gymOnly.push(furUpper);
      fore.position.y = -0.2;
      const foreSleeve = new THREE.Mesh(capsuleGeo, hood);
      foreSleeve.scale.set(0.115, 0.06, 0.115);
      foreSleeve.position.y = -0.07;
      foreSleeve.castShadow = true;
      this.outfitParts.homeOnly.push(foreSleeve);
      const furFore = new THREE.Mesh(capsuleGeo, fur);
      furFore.scale.set(0.1, 0.065, 0.1);
      furFore.position.y = -0.08;
      furFore.visible = false;
      this.outfitParts.gymOnly.push(furFore);
      const cuff = ball(mat(s.cuff, 0.75), 0.125, 1, 0.55, 1);
      cuff.position.y = -0.13;
      this.outfitParts.homeOnly.push(cuff);
      const hand = ball(fur, 0.13);
      hand.position.y = -0.22;
      fore.add(foreSleeve, furFore, cuff, hand);
      arm.add(sleeve, furUpper, fore);
      p.add(arm);
    }
    // Festive wear (engagement): a long skirt / veshti with a gold border, a shawl over one shoulder, and jasmine for Bubu
    {
      const skirtOn = s.bow || s.skirt === true;
      const bottomCol = s.festive?.bottom ?? (skirtOn ? 0xf2b83a : 0xfbf8f0);
      const borderCol = s.festive?.border ?? (skirtOn ? 0x8e1b4a : 0xd4a017);
      const bm = mat(bottomCol, 0.7);
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(skirtOn ? 0.34 : 0.3, skirtOn ? 0.5 : 0.4, 0.46, 28, 1, true), bm);
      skirt.material.side = THREE.DoubleSide;
      skirt.position.y = 0.42;
      skirt.castShadow = true;
      const hemB = new THREE.Mesh(new THREE.TorusGeometry(skirtOn ? 0.5 : 0.4, 0.028, 8, 32), mat(borderCol, 0.5));
      hemB.rotation.x = Math.PI / 2;
      hemB.position.y = 0.2;
      const waist = new THREE.Mesh(new THREE.TorusGeometry(skirtOn ? 0.34 : 0.3, 0.03, 8, 28), mat(borderCol, 0.5));
      waist.rotation.x = Math.PI / 2;
      waist.position.y = 0.65;
      const shawl = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.95, 0.06, 2, 0.02), mat(s.festive?.border ?? (skirtOn ? 0xf7e7b4 : 0xd4a017), 0.55));
      shawl.position.set(-0.05, 0.88, 0.4);
      shawl.rotation.z = 0.62;
      p.add(skirt, hemB, waist, shawl);
      this.outfitParts.festiveOnly.push(skirt, hemB, waist, shawl);
      for (const x of this.outfitParts.festiveOnly) x.visible = false;
    }
    // Carry anchors in the hands (they follow the elbow)
    this.carry.position.set(0, -0.3, 0.05);
    this.foreR.add(this.carry);
    this.carryL.position.set(0, -0.3, 0.05);
    this.foreL.add(this.carryL);

    // Head
    this.head.position.set(0, 1.26, 0);
    this.head.rotation.order = 'YXZ';
    p.add(this.head);
    const skull = ball(fur, 0.54, 1.1, 0.96, 1.0);
    skull.position.y = 0.38;
    this.head.add(skull);
    for (const sx of [-1, 1]) {
      const ear = ball(fur, 0.17, 1, 1, 0.65);
      ear.position.set(sx * 0.4, 0.82, -0.02);
      const inner = ball(mat(s.inner, 0.7), 0.1, 1, 1, 0.5);
      inner.position.set(sx * 0.4, 0.82, 0.06);
      this.head.add(ear, inner);
      this.ears.push({ ear, inner, sx });
    }
    const muzzle = ball(mat(s.muzzle, 0.7), 0.21, 1.15, 0.82, 0.75);
    muzzle.position.set(0, 0.27, 0.45);
    this.head.add(muzzle);
    const nose = ball(mat(s.nose, 0.25), 0.058, 1.25, 0.85, 0.8);
    nose.position.set(0, 0.34, 0.6);
    this.head.add(nose);

    // Eyes
    const eyeMat = dark;
    for (const sx of [-1, 1]) {
      const eye = ball(eyeMat, 0.072, 1, 1.25, 0.6);
      eye.position.set(sx * 0.2, 0.46, 0.5);
      const shine = ball(mat(0xffffff, 0.2), 0.022);
      shine.position.set(0.025, 0.04, 0.045);
      eye.add(shine);
      this.eyes.push(eye);
      this.head.add(eye);
      const cheek = ball(new THREE.MeshStandardMaterial({ color: 0xf79bb0, roughness: 1, transparent: true, opacity: s.bow ? 0.7 : 0.6 }), 0.085, 1.2, 0.8, 0.25);
      cheek.position.set(sx * 0.33, 0.29, 0.42);
      cheek.rotation.y = sx * 0.6;
      cheek.castShadow = false;
      this.cheeks.push(cheek);
      this.head.add(cheek);
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.07, 4, 6), eyeMat);
      brow.rotation.z = Math.PI / 2;
      brow.position.set(sx * 0.2, 0.58, 0.46);
      brow.visible = false;
      this.brows.push(brow);
      this.head.add(brow);
      // watery eyes and tears (only shown for the 'sad' expression)
      const tearMat = new THREE.MeshStandardMaterial({ color: 0xaee3ff, roughness: 0.1, transparent: true, opacity: 0.6, emissive: 0x4a8fc0, emissiveIntensity: 0.2 });
      const wet = ball(tearMat, 0.085, 1.15, 0.45, 0.5);
      wet.position.set(sx * 0.2, 0.41, 0.52);
      wet.visible = false;
      wet.castShadow = false;
      this.wet.push(wet);
      this.head.add(wet);
      const streak = ball(tearMat, 0.03, 0.8, 4.2, 0.5);
      streak.position.set(sx * 0.215, 0.34, 0.54);
      streak.visible = false;
      streak.castShadow = false;
      const drop = ball(tearMat, 0.036, 1, 1.35, 1);
      drop.position.set(sx * 0.225, 0.3, 0.55);
      drop.visible = false;
      drop.castShadow = false;
      this.head.add(streak, drop);
      this.tears.push({ drop, streak, sx, ph: sx > 0 ? 0 : 0.5 });
    }

    // Mouth
    const smileGeo = new THREE.TorusGeometry(0.075, 0.013, 8, 20, Math.PI);
    this.smile = new THREE.Mesh(smileGeo, eyeMat);
    this.smile.rotation.z = Math.PI;
    this.smile.position.set(0, 0.255, 0.58);
    this.head.add(this.smile);
    this.mouthOpen = ball(mat(0x6d1f2b, 0.4), 0.075, 1, 0.9, 0.35);
    this.mouthOpen.position.set(0, 0.215, 0.575);
    this.tongue = ball(mat(0xf08aa0, 0.5), 0.04, 1.2, 0.6, 0.3);
    this.tongue.position.set(0, -0.04, 0.02);
    this.mouthOpen.add(this.tongue);
    this.head.add(this.mouthOpen);

    // Heart eyes (shown for the "love" expression)
    const heartTex = makeHeartTexture('#ff3d6e');
    for (const sx of [-1, 1]) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, depthTest: true, transparent: true }));
      sp.scale.set(0.2, 0.2, 0.2);
      sp.position.set(sx * 0.2, 0.46, 0.58);
      sp.visible = false;
      this.heartEyes.push(sp);
      this.head.add(sp);
    }

    // seat belt (diagonal strap, hidden by default)
    this.belt.geometry = new THREE.BoxGeometry(0.1, 1.0, 0.04);
    this.belt.material = mat(0x1c1c22, 0.7);
    this.belt.position.set(0, 0.86, 0.4);
    this.belt.rotation.z = 0.62;
    this.belt.visible = false;
    p.add(this.belt);

    // accessories that tell the family apart
    for (const ex of s.extras ?? []) {
      if (ex === 'glasses') {
        const gm = mat(0x1d1519, 0.3);
        for (const sx of [-1, 1]) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.014, 8, 20), gm);
          ring.position.set(sx * 0.2, 0.46, 0.56);
          this.head.add(ring);
        }
        const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.1, 4, 6), gm);
        bridge.rotation.z = Math.PI / 2;
        bridge.position.set(0, 0.48, 0.58);
        this.head.add(bridge);
      } else if (ex === 'bindi') {
        const b = ball(mat(0xd4202f, 0.4), 0.032, 1, 1.2, 0.5);
        b.position.set(0, 0.62, 0.5);
        this.head.add(b);
      } else if (ex === 'jasmine') {
        const jm = mat(0xfffbf0, 0.6);
        for (let i = 0; i < 9; i++) {
          const a = (i / 8) * Math.PI * 0.9 - Math.PI * 0.45;
          const f = ball(jm, 0.05, 1, 1, 0.8);
          f.position.set(Math.sin(a) * 0.42 + 0.08, 0.78 + Math.cos(a) * 0.04, -0.28 + Math.cos(a) * 0.08);
          this.head.add(f);
        }
      } else if (ex === 'moustache') {
        const mm = mat(0xe8e8ec, 0.8);
        for (const sx of [-1, 1]) {
          const m = ball(mm, 0.07, 1.6, 0.5, 0.6);
          m.position.set(sx * 0.1, 0.22, 0.58);
          m.rotation.z = sx * -0.25;
          this.head.add(m);
        }
      } else if (ex === 'bun') {
        const bn = ball(mat(0x2a2024, 0.8), 0.2, 1, 0.9, 1);
        bn.position.set(0, 0.95, -0.1);
        this.head.add(bn);
      } else if (ex === 'ponytail') {
        const pt = ball(mat(0x2a2024, 0.8), 0.13, 0.9, 1.9, 0.9);
        pt.position.set(0.0, 0.5, -0.55);
        pt.rotation.x = 0.4;
        this.head.add(pt);
        const tie = ball(mat(0xf5679d, 0.5), 0.06);
        tie.position.set(0, 0.74, -0.5);
        this.head.add(tie);
      }
    }

    // Bubu's bow
    if (s.bow) {
      const bowMat = mat(0xf5679d, 0.5);
      const g = new THREE.Group();
      for (const sx of [-1, 1]) {
        const lobe = ball(bowMat, 0.15, 1.2, 0.85, 0.5);
        lobe.position.set(sx * 0.17, 0, 0);
        lobe.rotation.z = sx * 0.3;
        g.add(lobe);
      }
      const knot = ball(bowMat, 0.08);
      g.add(knot);
      g.position.set(0.3, 0.86, 0.18);
      g.rotation.set(-0.25, -0.2, -0.4);
      this.head.add(g);
    }
  }

  setExpression(e: Expression): void {
    this.expr = e;
    const bow = this.spec.bow;
    const blush = e === 'shy' || e === 'love' || e === 'excited' || e === 'content' ? 1.5 : 1;
    for (const c of this.cheeks) c.scale.set(0.085 * 1.2 * blush, 0.085 * 0.8 * blush, 0.085 * 0.25);
    this.openTarget = e === 'content' ? 0 : e === 'excited' ? 1 : e === 'surprised' ? 0.8 : e === 'happy' ? 0.35 : e === 'love' ? 0.25 : 0;
    this.smile.visible = e !== 'surprised';
    this.heartEyes.forEach((h) => (h.visible = e === 'love'));
    for (const b of this.brows) b.visible = e === 'surprised' || e === 'sad';
    this.brows.forEach((b, i) => {
      const sx = i === 0 ? -1 : 1;
      b.rotation.z = e === 'sad' ? Math.PI / 2 + sx * 0.42 : Math.PI / 2;
      b.position.y = e === 'sad' ? 0.6 : 0.58;
    });
    this.smile.rotation.z = e === 'sad' ? 0 : Math.PI;
    this.smile.position.y = e === 'sad' ? 0.215 : 0.255;
    this.pupilScaleY = e === 'content' ? 0.07 : e === 'excited' || e === 'shy' ? 0.2 : e === 'love' ? 0 : e === 'surprised' ? 1.3 : 1;
    if (bow && e === 'shy') this.extraHeadYaw = 0.25;
    else this.extraHeadYaw = 0;
  }

  get expression(): Expression {
    return this.expr;
  }

  private target(): Pose {
    const t: Pose = { ...REST };
    const sp = Math.abs(this.speed);
    const moving = sp > 0.12;
    const time = this.time;
    switch (this.mode) {
      case 'sit':
        t.lLegX = -1.45;
        t.rLegX = -1.45;
        t.lArmX = -0.55;
        t.rArmX = -0.55;
        t.lArmZ = -0.1;
        t.rArmZ = 0.1;
        t.drop = -0.4;
        t.bob = Math.sin(time * 1.6) * 0.012;
        t.headYaw = Math.sin(time * 0.7) * 0.25;
        break;
      case 'sitPoint':
        t.lLegX = -1.45;
        t.rLegX = -1.45;
        t.lArmX = -0.55;
        t.rArmX = -1.45;
        t.rArmZ = -0.5;
        t.lArmZ = -0.1;
        t.drop = -0.4;
        t.headYaw = -0.5;
        t.bob = Math.sin(time * 1.6) * 0.012;
        break;
      case 'sitCheer':
        t.lLegX = -1.45;
        t.rLegX = -1.45;
        t.lArmX = -2.4 + Math.sin(time * 8) * 0.2;
        t.rArmX = -2.4 - Math.sin(time * 8) * 0.2;
        t.lArmZ = 0.3;
        t.rArmZ = -0.3;
        t.drop = -0.4;
        t.bob = Math.abs(Math.sin(time * 6)) * 0.03;
        break;
      case 'rideFront':
        // Dudu on the motorcycle: hands on the handlebars, feet on the pegs
        t.lLegX = -0.9;
        t.rLegX = -0.9;
        t.drop = -0.4;
        t.lean = 0.1;
        t.lArmX = -0.9;
        t.rArmX = -0.9;
        t.lArmZ = 0.04;
        t.rArmZ = -0.04;
        t.bob = Math.sin(time * 11) * 0.006;
        t.headYaw = Math.sin(time * 0.9) * 0.1;
        break;
      case 'ridePillion':
        // Bubu behind him, arms round his waist, cheek close to his shoulder
        t.lLegX = -0.9;
        t.rLegX = -0.9;
        t.drop = -0.4;
        t.lean = 0.1;
        t.lArmX = -0.75;
        t.rArmX = -0.75;
        t.lArmZ = -0.22;
        t.rArmZ = 0.22;
        t.headRoll = 0.15;
        t.headYaw = Math.sin(time * 0.7) * 0.12;
        t.bob = Math.sin(time * 11 + 1) * 0.006;
        break;
      case 'adjustBow':
        t.rArmX = -2.55;
        t.rArmZ = -0.5;
        t.headRoll = -0.12;
        t.headYaw = 0.15;
        t.bob = Math.sin(time * 2) * 0.01;
        break;
      case 'wave':
        t.rArmX = -2.6;
        t.rArmZ = -0.45 + Math.sin(time * 8) * 0.45;
        t.headRoll = 0.1;
        t.bob = Math.sin(time * 2.2) * 0.012;
        break;
      case 'hugStand':
        // Dudu standing, Bubu on his left (+x): his arm round her
        t.roll = -0.08;
        t.headYaw = 0.5;
        t.headRoll = -0.12;
        t.lArmX = -0.45;
        t.lArmZ = 1.15;
        t.rArmX = -0.7;
        t.rArmZ = 0.35;
        t.bob = Math.sin(time * 1.4) * 0.008;
        break;
      case 'leanStand':
        // Bubu standing, leaning her head against Dudu (on her right, -x)
        t.roll = 0.1;
        t.headRoll = 0.55;
        t.headYaw = 0.1;
        t.lArmX = -0.5;
        t.rArmX = -0.85;
        t.rArmZ = -0.4;
        t.bob = Math.sin(time * 1.4) * 0.008;
        break;
      case 'treadmill': {
        const run = this.treadSpeed > 2.3;
        const la = run ? 1.0 : 0.62;
        const aa = run ? 1.05 : 0.5;
        t.lLegX = Math.sin(this.phase) * la;
        t.rLegX = -Math.sin(this.phase) * la;
        t.lArmX = -Math.sin(this.phase) * aa;
        t.rArmX = Math.sin(this.phase) * aa;
        t.lForeX = run ? -1.05 : -0.3;
        t.rForeX = run ? -1.05 : -0.3;
        t.bob = Math.abs(Math.sin(this.phase)) * (run ? 0.09 : 0.045);
        t.lean = run ? 0.2 : 0.05;
        t.roll = Math.sin(this.phase) * (run ? 0.06 : 0.03);
        if (run) {
          t.lArmZ = 0.2;
          t.rArmZ = -0.2;
        }
        break;
      }
      case 'curl':
        // standing bicep curl: upper arms stay at the sides, the forearms swing up (left and right can alternate)
        t.lArmX = -0.06;
        t.rArmX = -0.06;
        t.lArmZ = 0.1;
        t.rArmZ = -0.1;
        t.lForeX = -0.12 - 2.05 * this.rep;
        t.rForeX = -0.12 - 2.05 * this.rep2;
        t.lean = -0.03 * Math.max(this.rep, this.rep2);
        t.bob = Math.sin(time * 1.8) * 0.01;
        t.headYaw = Math.sin(time * 0.6) * 0.05;
        break;
      case 'press':
        // standing dumbbell shoulder press: elbows out at shoulder height, then both arms driven overhead
        t.lArmZ = 1.45 + 1.4 * this.rep;
        t.rArmZ = -(1.45 + 1.4 * this.rep);
        t.lForeZ = 1.5 * (1 - this.rep);
        t.rForeZ = -1.5 * (1 - this.rep);
        t.lean = -0.04 * this.rep;
        t.headPitch = -0.12 * this.rep;
        t.bob = Math.sin(time * 1.8) * 0.01;
        break;
      case 'benchPress':
        // lying on the back (head towards local -z): the arms push straight up from the chest
        t.lean = -Math.PI / 2;
        t.drop = 0.45;
        t.lArmX = -1.5 * this.rep;
        t.rArmX = -1.5 * this.rep;
        t.lArmZ = 1.35 - 1.2 * this.rep;
        t.rArmZ = -(1.35 - 1.2 * this.rep);
        t.lForeX = -1.45 * (1 - this.rep);
        t.rForeX = -1.45 * (1 - this.rep);
        t.bob = Math.sin(time * 1.5) * 0.008;
        break;
      case 'drinkStand': {
        const sip = (Math.sin(time * 1.6) + 1) / 2;
        t.rArmX = -0.55;
        t.rArmZ = -0.12;
        t.rForeX = -1.95 - sip * 0.3;
        t.lArmX = -0.25;
        t.lForeX = -0.7;
        t.headPitch = -sip * 0.32;
        t.bob = Math.sin(time * 1.6) * 0.01;
        break;
      }
      case 'stretch': {
        const w = Math.sin(time * 1.4);
        t.lArmZ = 2.7;
        t.rArmZ = -2.7;
        t.roll = w * 0.2;
        t.headRoll = w * 0.12;
        t.bob = Math.abs(w) * 0.02;
        break;
      }
      case 'cook':
        // at the hob / counter: one hand stirs, the other steadies
        t.rArmX = -0.75;
        t.rForeX = -0.9 + Math.sin(time * 7) * 0.12;
        t.rArmZ = -0.1 + Math.cos(time * 7) * 0.08;
        t.lArmX = -0.5;
        t.lForeX = -0.6;
        t.lean = 0.08;
        t.headPitch = 0.1;
        t.bob = Math.sin(time * 2) * 0.01;
        break;
      case 'cry':
        // Dudu: head bowed, one hand to his eyes, the other trembling
        t.headPitch = 0.5;
        t.headYaw = Math.sin(time * 0.5) * 0.05;
        t.lean = 0.1;
        t.bob = Math.sin(time * 5.5) * 0.012;
        t.rArmX = -0.7 + Math.sin(time * 0.9) * 0.06;
        t.rForeX = -1.75 + Math.sin(time * 0.9) * 0.1;
        t.rArmZ = -0.1;
        t.lArmX = -0.35 + Math.sin(time * 33) * 0.025;
        t.lForeX = -0.55 + Math.sin(time * 29) * 0.03;
        t.lArmZ = 0.12;
        break;
      case 'comfort':
        // Bubu: looks up at him and gently wipes his tear with one hand, the other resting on his arm
        t.headPitch = -0.08;
        t.headRoll = 0.14;
        t.rArmX = -1.15;
        t.rForeX = -1.2;
        t.rArmZ = -0.1 + Math.sin(time * 2.4) * 0.09;
        t.lArmX = -0.6;
        t.lForeX = -0.35;
        t.lArmZ = -0.15;
        t.bob = Math.sin(time * 1.6) * 0.008;
        break;
      case 'drive':
        // seated at the wheel: hands on the steering wheel (rep = steering input -1..1)
        t.lLegX = -1.3;
        t.rLegX = -1.3;
        t.drop = -0.4;
        t.lArmX = -1.0 + this.rep * 0.14;
        t.rArmX = -1.0 - this.rep * 0.14;
        t.lForeX = -0.5;
        t.rForeX = -0.5;
        t.lArmZ = 0.1;
        t.rArmZ = -0.1;
        t.headYaw = this.rep * 0.25;
        t.bob = Math.sin(time * 1.1) * 0.006;
        break;
      case 'pray':
        // palms together in front of the chest, head slightly bowed
        t.lArmX = -0.85;
        t.rArmX = -0.85;
        t.lArmZ = -0.5;
        t.rArmZ = 0.5;
        t.lForeX = -1.25;
        t.rForeX = -1.25;
        t.headPitch = 0.3;
        t.bob = Math.sin(time * 1.3) * 0.006;
        break;
      case 'sitRest':
        // resting on a bench: elbows on knees, leaning forward a little, catching breath
        t.lLegX = -0.25;
        t.rLegX = -0.25;
        t.drop = -0.4;
        t.lean = 0.2;
        t.lArmX = -0.75;
        t.rArmX = -0.75;
        t.lForeX = -0.5;
        t.rForeX = -0.5;
        t.headPitch = 0.12;
        t.bob = Math.sin(time * 3.2) * 0.014;
        break;
      case 'drink': {
        const sip = (Math.sin(time * 1.5) + 1) / 2;
        t.lLegX = -0.25;
        t.rLegX = -0.25;
        t.drop = -0.4;
        t.lArmX = -0.95;
        t.rArmX = -1.0 - sip * 1.2;
        t.lArmZ = 0.12;
        t.rArmZ = -0.05;
        t.headPitch = -sip * 0.16;
        t.bob = Math.sin(time * 1.6) * 0.01;
        break;
      }
      case 'toast':
        t.lLegX = -0.25;
        t.rLegX = -0.25;
        t.drop = -0.4;
        t.lArmX = -0.9;
        t.rArmX = -1.75 + Math.sin(time * 4.5) * 0.05;
        t.rArmZ = -0.2;
        t.headYaw = Math.sin(time * 0.8) * 0.1;
        break;
      case 'tease': {
        const w = Math.sin(time * 9);
        t.lArmX = -2.0 + w * 0.35;
        t.rArmX = -2.0 - w * 0.35;
        t.lArmZ = 0.7;
        t.rArmZ = -0.7;
        t.headRoll = Math.sin(time * 6) * 0.25;
        t.bob = Math.abs(Math.sin(time * 6)) * 0.06;
        t.roll = Math.sin(time * 6) * 0.05;
        break;
      }
      case 'pout':
        t.lArmX = -1.15;
        t.rArmX = -1.15;
        t.lArmZ = -0.55;
        t.rArmZ = 0.55;
        t.headPitch = 0.12;
        t.headYaw = 0.35;
        t.lean = 0.05;
        t.bob = Math.sin(time * 2) * 0.01;
        break;
      case 'hug':
        // Dudu (Bubu on his left/+x side) wraps an arm around her and rests his cheek towards her head
        t.lLegX = -0.25;
        t.rLegX = -0.25;
        t.drop = -0.4;
        t.roll = -0.1;
        t.headYaw = 0.55;
        t.headRoll = -0.15;
        t.headPitch = 0.1;
        t.lArmX = -0.5;
        t.lArmZ = 1.15;
        t.rArmX = -0.85;
        t.rArmZ = 0.35;
        t.bob = Math.sin(time * 1.4) * 0.008;
        break;
      case 'sitChair':
      case 'eat': {
        t.lLegX = -0.25;
        t.rLegX = -0.25;
        t.drop = -0.4;
        t.bob = Math.sin(time * 1.6) * 0.01;
        t.lArmX = -1.0;
        t.rArmX = -1.0;
        t.lArmZ = 0.12;
        t.rArmZ = -0.12;
        t.headYaw = Math.sin(time * 0.7) * 0.12;
        if (this.mode === 'eat') {
          const bite = Math.max(0, Math.sin(time * 3.4));
          t.rArmX = -1.0 - bite * 1.15;
          t.rArmZ = -0.05;
          t.headPitch = bite * 0.14;
          t.lArmX = -0.9;
        }
        break;
      }
      case 'sitEdge':
        t.lLegX = -0.25;
        t.rLegX = -0.25;
        t.drop = -0.4;
        t.lArmX = -0.5;
        t.rArmX = -0.5;
        t.lArmZ = 0.12;
        t.rArmZ = -0.12;
        t.bob = Math.sin(time * 1.6) * 0.01;
        t.headYaw = Math.sin(time * 0.7) * 0.1;
        break;
      case 'kiss':
        // Dudu leans towards Bubu (on his +x side), turns his face to her and tips it down onto her head
        t.lLegX = -0.25;
        t.rLegX = -0.25;
        t.drop = -0.4;
        t.roll = KISS.roll;
        t.headYaw = KISS.yaw;
        t.headPitch = KISS.pitch;
        t.headRoll = KISS.headRoll;
        t.lArmX = -0.45;
        t.lArmZ = 1.05;
        t.rArmX = -0.5;
        t.rArmZ = -0.12;
        break;
      case 'cuddle':
        // Bubu leans her head and body against Dudu (on her -x side)
        t.lLegX = -0.25;
        t.rLegX = -0.25;
        t.drop = -0.4 + CUDDLE.drop;
        t.roll = CUDDLE.roll;
        t.headRoll = CUDDLE.headRoll;
        t.headYaw = CUDDLE.yaw;
        t.lArmX = -0.55;
        t.rArmX = -0.75;
        t.rArmZ = -0.35;
        t.lArmZ = 0.12;
        t.bob = Math.sin(time * 1.4) * 0.008;
        break;
      case 'sleep':
        // Lying on the back; the root's heading decides which way the head points
        t.lean = -Math.PI / 2;
        t.drop = 0.45;
        t.lArmZ = 0.22;
        t.rArmZ = -0.22;
        t.bob = Math.sin(time * 1.5) * 0.012;
        break;
      case 'hold':
        t.lArmZ = 0.5;
        t.rArmZ = -0.5;
        t.bob = Math.sin(time * 2) * 0.012;
        t.roll = Math.sin(time * 1.3) * 0.04;
        break;
      case 'cheer':
        t.lArmX = -2.7 + Math.sin(time * 9) * 0.25;
        t.rArmX = -2.7 - Math.sin(time * 9) * 0.25;
        t.lArmZ = 0.3;
        t.rArmZ = -0.3;
        t.bob = Math.abs(Math.sin(time * 6)) * 0.1;
        break;
      case 'knock': {
        const k = Math.max(0, Math.sin(time * 11));
        t.rArmX = -1.45 - k * 0.35;
        t.rArmZ = -0.1;
        t.lean = 0.06;
        t.headPitch = -0.05;
        break;
      }
      case 'holdWalk': {
        // walking (or standing) side by side with the partner's hand held: the arm on their side reaches out, the other swings
        const inner = this.holdSide;
        const swing = moving ? Math.sin(this.phase) : 0;
        if (moving) {
          t.lLegX = swing * 0.58;
          t.rLegX = -swing * 0.58;
          t.bob = Math.abs(swing) * 0.04;
          t.lean = 0.05;
          t.roll = swing * 0.025;
        } else {
          t.bob = Math.sin(time * 2.2) * 0.012;
          t.headYaw = Math.sin(time * 0.6) * 0.08;
        }
        if (inner === 1) {
          t.lArmZ = 0.42;
          t.lArmX = -0.12 - swing * 0.08;
          t.rArmX = swing * 0.5;
        } else {
          t.rArmZ = -0.42;
          t.rArmX = -0.12 - swing * 0.08;
          t.lArmX = -swing * 0.5;
        }
        t.headRoll = -inner * 0.07;
        t.headYaw += inner * 0.25;
        break;
      }
      case 'shoot':
        // both hands up holding the phone out in front
        t.lArmX = -1.25;
        t.rArmX = -1.25;
        t.lArmZ = 0.12;
        t.rArmZ = -0.12;
        t.lForeX = -1.0;
        t.rForeX = -1.0;
        t.headPitch = 0.04;
        t.bob = Math.sin(time * 1.8) * 0.008;
        break;
      case 'selfie':
        // one arm stretched out and up
        t.rArmX = -1.9;
        t.rArmZ = -0.25;
        t.rForeX = -0.25;
        t.lArmZ = 0.1;
        t.headRoll = 0.14;
        t.headYaw = -0.2;
        t.bob = Math.sin(time * 1.8) * 0.008;
        break;
      case 'posePic':
        // a cheerful pose for the camera: peace sign and a little head tilt
        t.rArmX = -2.35;
        t.rArmZ = -0.4;
        t.rForeX = -0.3;
        t.lArmZ = 0.1;
        t.headRoll = 0.16;
        t.bob = Math.sin(time * 2) * 0.012;
        break;
      case 'point':
        t.rArmX = -1.35;
        t.rArmZ = -0.55;
        t.headYaw = -0.35;
        t.bob = Math.sin(time * 2) * 0.01;
        break;
      case 'type':
        t.lArmX = -1.0;
        t.rArmX = -1.0;
        t.lArmZ = 0.1;
        t.rArmZ = -0.1;
        t.lForeX = -0.7;
        t.rForeX = -0.7;
        t.headPitch = 0.22;
        t.bob = Math.sin(time * 1.8) * 0.01;
        t.lForeZ = Math.sin(time * 9) * 0.05;
        break;
      case 'openDoor':
      case 'reach':
        t.rArmX = -1.55;
        t.rArmZ = -0.12;
        t.lArmX = this.mode === 'openDoor' ? -0.3 : 0;
        t.lean = 0.12;
        break;
      case 'look':
        t.bob = Math.sin(time * 2) * 0.012;
        t.headYaw = Math.sin(time * 1.1) * 0.85;
        t.headPitch = Math.sin(time * 0.8) * 0.12 - 0.05;
        t.lArmX = Math.sin(time * 1.5) * 0.06;
        break;
      case 'push':
        t.lArmX = -1.25;
        t.rArmX = -1.25;
        t.lArmZ = 0.05;
        t.rArmZ = -0.05;
        t.lean = 0.2;
        if (moving) {
          t.lLegX = Math.sin(this.phase) * 0.55;
          t.rLegX = -Math.sin(this.phase) * 0.55;
          t.bob = Math.abs(Math.sin(this.phase)) * 0.025;
        }
        break;
      default: {
        if (moving) {
          const run = this.running && this.speed > 0;
          const la = run ? 1.0 : 0.62;
          const aa = run ? 1.05 : 0.5;
          t.lLegX = Math.sin(this.phase) * la;
          t.rLegX = -Math.sin(this.phase) * la;
          t.lArmX = -Math.sin(this.phase) * aa;
          t.rArmX = Math.sin(this.phase) * aa;
          t.bob = Math.abs(Math.sin(this.phase)) * (run ? 0.09 : 0.045);
          t.lean = (run ? 0.22 : 0.06) * Math.sign(this.speed);
          t.roll = Math.sin(this.phase) * (run ? 0.06 : 0.03);
          if (run) {
            t.lArmZ = 0.2;
            t.rArmZ = -0.2;
          }
        } else {
          t.bob = Math.sin(time * 2.2) * 0.012;
          t.lArmX = Math.sin(time * 1.4) * 0.05;
          t.rArmX = -Math.sin(time * 1.4) * 0.05;
          t.headYaw = Math.sin(time * 0.6) * 0.08;
        }
        break;
      }
    }
    return t;
  }

  update(dt: number): void {
    this.time += dt;
    const prevHalf = Math.floor(this.phase / Math.PI);
    const onBelt = this.mode === 'treadmill';
    const spd = onBelt ? this.treadSpeed : this.speed;
    const runLike = onBelt ? this.treadSpeed > 2.3 : this.running;
    if (Math.abs(spd) > 0.12) this.phase += spd * dt * (runLike ? 3.6 : 4.4);
    const nowHalf = Math.floor(this.phase / Math.PI);
    if (nowHalf !== prevHalf && Math.abs(spd) > 0.12 && this.onStep) this.onStep();

    const tgt = this.target();
    // Leaving a lying / cuddling pose is eased too, so nobody snaps upright
    if (this.mode !== this.lastMode) {
      const lying = this.lastMode === 'benchPress' || this.lastMode === 'sleep' || this.lastMode === 'kiss' || this.lastMode === 'cuddle' || this.lastMode === 'hug' || this.lastMode === 'hugStand' || this.lastMode === 'leanStand';
      const sitting = this.lastMode === 'sitChair' || this.lastMode === 'sitEdge' || this.lastMode === 'eat' || this.lastMode === 'drink' || this.lastMode === 'toast';
      if (lying) {
        this.slowT = 1.6;
        this.slowRate = 3;
      } else if (sitting) {
        this.slowT = 0.6;
        this.slowRate = 6;
      }
      this.lastMode = this.mode;
    }
    if (this.slowT > 0) this.slowT -= dt;
    this.turnCur += (this.turnTarget - this.turnCur) * (1 - Math.exp(-5 * dt));
    const rate = this.slowT > 0 ? this.slowRate : this.mode === 'sleep' ? 2.6 : this.mode === 'kiss' || this.mode === 'cuddle' || this.mode === 'hug' || this.mode === 'hugStand' || this.mode === 'leanStand' ? 4.2 : 14;
    const k = 1 - Math.exp(-rate * dt);
    for (const key of POSE_KEYS) this.cur[key] += (tgt[key] - this.cur[key]) * k;
    const c = this.cur;
    this.armL.rotation.set(c.lArmX, 0, c.lArmZ);
    this.armR.rotation.set(c.rArmX, 0, c.rArmZ);
    this.foreL.rotation.set(c.lForeX, 0, c.lForeZ);
    this.foreR.rotation.set(c.rForeX, 0, c.rForeZ);
    this.legL.rotation.x = c.lLegX;
    this.legR.rotation.x = c.rLegX;
    this.pivot.rotation.set(c.lean, 0, c.roll);
    this.pivot.position.y = c.bob + c.drop;
    this.head.rotation.set(c.headPitch, c.headYaw + this.extraHeadYaw + this.turnCur, c.headRoll);

    // Breathing squash on the whole pivot
    const breath = 1 + Math.sin(this.time * 2.2) * 0.008;
    this.pivot.scale.set(1, breath, 1);

    // ears droop and tears run while sad
    const sad = this.expr === 'sad';
    this.earAmt += ((sad ? 1 : 0) - this.earAmt) * (1 - Math.exp(-3 * dt));
    this.tearAmt += ((sad ? 1 : 0) - this.tearAmt) * (1 - Math.exp(-1.4 * dt));
    for (const e of this.ears) {
      e.ear.position.set(e.sx * (0.4 + 0.07 * this.earAmt), 0.82 - 0.17 * this.earAmt, -0.02);
      e.ear.rotation.z = -e.sx * 0.7 * this.earAmt;
      e.inner.position.set(e.sx * (0.4 + 0.07 * this.earAmt), 0.82 - 0.17 * this.earAmt, 0.06);
      e.inner.rotation.z = -e.sx * 0.7 * this.earAmt;
    }
    for (const w of this.wet) {
      w.visible = this.tearAmt > 0.12;
      w.scale.set(0.085 * 0.95 * (0.6 + 0.6 * this.tearAmt), 0.085 * 0.38 * (0.7 + 0.7 * this.tearAmt), 0.085 * 0.5);
    }
    for (const tr of this.tears) {
      const on = this.tearAmt > 0.3;
      tr.streak.visible = on;
      tr.drop.visible = on;
      if (on) {
        const ph = (this.time * 0.55 + tr.ph) % 1;
        tr.streak.scale.set(0.03 * 0.8, 0.03 * (1.5 + 3.5 * Math.min(1, this.tearAmt) * Math.min(1, ph * 1.6)), 0.03 * 0.5);
        tr.drop.position.set(tr.sx * (0.225 + 0.01 * ph), 0.36 - ph * 0.2, 0.545 + ph * 0.02);
        tr.drop.scale.setScalar(0.036 * (1 - Math.max(0, ph - 0.8) * 4));
      }
    }

    // Face
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blink = 0.12;
      this.blinkIn = 2 + Math.random() * 4;
    }
    if (this.blink > 0) this.blink -= dt;
    const eyeY = this.blink > 0 ? 0.12 : this.pupilScaleY;
    for (const e of this.eyes) {
      e.scale.y += (0.072 * 1.25 * eyeY - e.scale.y) * (1 - Math.exp(-30 * dt));
      e.visible = this.expr !== 'love';
    }
    this.openAmt += (this.openTarget - this.openAmt) * (1 - Math.exp(-12 * dt));
    this.mouthOpen.visible = this.openAmt > 0.08;
    this.mouthOpen.scale.set(0.075 * (0.8 + this.openAmt * 0.4), 0.075 * 0.9 * (0.3 + this.openAmt), 0.075 * 0.35);
    if (sad) this.smile.visible = true;
    else if (this.expr === 'surprised') this.smile.visible = false;
    else this.smile.visible = this.openAmt < 0.5;
  }

  /** Turns the head sideways (radians, relative to the body); eased over time. Used e.g. for looking at a partner while lying down. */
  setHeadTurn(yaw: number): void {
    this.turnTarget = yaw;
  }

  /** Eases the next pose change over `sec` seconds at the given blend rate (used for lying down, stepping onto machines...). */
  softBlend(sec: number, rate = 4): void {
    this.slowT = sec;
    this.slowRate = rate;
  }

  /** Swaps between the everyday hoodie look and gym clothes (sleeveless top, shorts). Faces and proportions stay the same. */
  setOutfit(o: Outfit): void {
    if (o === this.outfit) return;
    this.outfit = o;
    const gym = o === 'gym';
    const fest = o === 'festive';
    const short = gym || fest;
    const part = this.outfitParts;
    for (const m of part.homeOnly) m.visible = o === 'home';
    for (const m of part.gymOnly) m.visible = short;
    for (const m of part.festiveOnly) m.visible = fest;
    const top = this.spec.bow ? 0xb48be0 : 0x4a86c5;
    const shorts = this.spec.bow ? 0x5b3f7a : 0x30343f;
    const festTop = this.spec.festive?.top ?? (this.spec.bow ? 0xd63a74 : 0xf1e4bf);
    for (const m of part.hoodMats) m.color.setHex(gym ? top : fest ? festTop : this.spec.hoodie);
    this.pantsMat.color.setHex(gym ? shorts : this.spec.pants);
    for (const l of part.pantsLegs) {
      l.scale.y = gym ? 0.07 : 0.12;
      l.position.y = gym ? -0.07 : -0.14;
    }
    for (const sl of part.sleeves) {
      sl.scale.y = short ? 0.03 : 0.075;
      sl.position.y = short ? -0.04 : -0.1;
    }
  }

  /** A phone in the right hand (for photographs). */
  setPhone(on: boolean): void {
    if (on && !this.phone) {
      const ph = new THREE.Group();
      ph.add(new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.34, 0.035, 2, 0.015), mat(0x16171b, 0.3)));
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.3), new THREE.MeshBasicMaterial({ color: 0x9ed8ff }));
      scr.position.z = 0.019;
      ph.add(scr);
      ph.position.set(0, 0, 0.1);
      ph.rotation.set(0.1, 0, 0);
      this.carry.add(ph);
      this.phone = ph;
    }
    if (this.phone) this.phone.visible = on;
  }

  get currentOutfit(): Outfit {
    return this.outfit;
  }

  /** Jump straight to the resting pose of a mode (no blend), e.g. when a scene starts with the characters already in bed. */
  settle(mode: PoseMode): void {
    this.mode = mode;
    this.lastMode = mode;
    this.slowT = 0;
    const t = this.target();
    for (const key of POSE_KEYS) this.cur[key] = t[key];
  }

  setBackpack(visible: boolean): void {
    this.packGroup.visible = visible;
  }

  /** World position of the tip of the muzzle (used to check that the kiss really lands). */
  muzzleWorld(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.head.localToWorld(out.set(0, 0.3, 0.66));
  }

  /** World position of the centre of the head. */
  headWorld(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.head.localToWorld(out.set(0, 0.38, 0));
  }

  /** Point at the top of the head in local root space (for speech bubbles). */
  headTop(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateWorldMatrix(true, false);
    return out.set(0, 2.25, 0).applyMatrix4(this.root.matrixWorld);
  }
}

function makeHeartTexture(color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(32, 56);
    g.bezierCurveTo(4, 36, 6, 8, 24, 10);
    g.bezierCurveTo(30, 11, 32, 16, 32, 18);
    g.bezierCurveTo(32, 16, 34, 11, 40, 10);
    g.bezierCurveTo(58, 8, 60, 36, 32, 56);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath();
    g.ellipse(21, 20, 5, 3, -0.6, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export { makeHeartTexture };
