// Shared Mission 2 - Scene 2 playthrough ("A New Journey"): the cinematics are watched, the drive is played.
import * as THREE from 'three';
import { onRoad } from '../src/game/drive';
import { m2bprobe } from '../src/game/mission2b';
import type { Harness } from './scene2-play';

export const M2B_LINES = [
  'This bike was with me through so many memories.',
  'I know how much it means to you.',
  "I'm really going to miss it.",
  "I know, Dudu. But we'll make so many more beautiful memories together.",
  'You always know how to make me feel better.',
  "I'm always here for you.",
  'Is this our new car?',
  'Yes! Our very own black 3XO.',
  'It looks beautiful!',
  'Ready for our new journeys?',
  'Always!',
  'Your new home looks wonderful!',
  "We're so happy you all came.",
  "Today wouldn't be complete without everyone.",
  "Let's enjoy dinner together.",
  'I wish they could stay a little longer.',
  "We'll visit them again soon.",
  'Today was really special.',
  'Yes. A new car, a temple visit and a beautiful day with our family.',
];

export interface M2bResult {
  lines: string[];
  seqs: string[];
  banner: { title: string; sub: string } | null;
  titles: string[];
  maxJump: number;
  jumpAt: string;
  controlsOutsideDrive: number;
  drive: {
    frames: number;
    offRoad: number;
    floating: number;
    maxTilt: number;
    maxKmh: number;
    minGap: number;
    objective: string;
    toasts: string[];
    sawGuide: boolean;
    cockpitFrames: number;
    reverseSeen: boolean;
    brakeStops: boolean;
    bumpTest: { bumps: number; overlapFrames: number; speedBefore: number; speedAfter: number; passed: boolean };
    inputTest: { accel: boolean; left: boolean; right: boolean; brake: boolean; camera: boolean };
    arrived: boolean;
    stoppedSpeed: number;
  };
  boarded: { driver: boolean; seats: number; belts: number };
  cast: number;
  wheelSpin: boolean;
}

export async function playMission2b(h: Harness): Promise<M2bResult> {
  const { game } = h;
  const hud = () => game.hud.get();
  const res: M2bResult = {
    lines: [],
    seqs: [],
    banner: null,
    titles: [],
    maxJump: 0,
    jumpAt: '',
    controlsOutsideDrive: 0,
    drive: {
      frames: 0,
      offRoad: 0,
      floating: 0,
      maxTilt: 0,
      maxKmh: 0,
      minGap: Infinity,
      objective: '',
      toasts: [],
      sawGuide: false,
      cockpitFrames: 0,
      reverseSeen: false,
      brakeStops: false,
      bumpTest: { bumps: 0, overlapFrames: 0, speedBefore: 0, speedAfter: 0, passed: false },
      inputTest: { accel: false, left: false, right: false, brake: false, camera: false },
      arrived: false,
      stoppedSpeed: 99,
    },
    boarded: { driver: false, seats: 0, belts: 0 },
    cast: 0,
    wheelSpin: false,
  };
  const seen = new Set<string>();
  let lastCam: THREE.Vector3 | null = null;
  let lastFade = 1;
  let camFrames = 0;
  let frames = 0;
  let lastWheel = 0;
  let lastCamMode = '';
  h.onFrame(() => {
    const s = game.snapshot();
    if (s.scene !== 6) return;
    frames++;
    const hs = hud();
    const b = h.overlay.querySelector('.bubble.show .bubble-text');
    const tx = b?.textContent;
    if (tx && !seen.has(tx)) {
      seen.add(tx);
      res.lines.push(tx);
    }
    const tag = m2bprobe.log[m2bprobe.log.length - 1];
    if (tag && res.seqs[res.seqs.length - 1] !== tag) res.seqs.push(tag);
    if (hs.title && hs.title.main && !res.titles.includes(hs.title.main)) res.titles.push(hs.title.main);
    if (hs.banner?.scene === 6) res.banner = { title: hs.banner.title, sub: hs.banner.sub };
    if (hs.controls && !hs.driving) res.controlsOutsideDrive++;
    const cam = game.cameraPosition;
    const camMode = hs.driving?.cam ?? '';
    // a deliberate camera toggle is a cut by design
    const black = hs.fade > 0.9 || lastFade > 0.9 || camMode !== lastCamMode;
    lastCamMode = camMode;
    lastFade = hs.fade;
    if (lastCam && ++camFrames > 3 && !black) {
      const j = cam.distanceTo(lastCam);
      if (j > res.maxJump) {
        res.maxJump = j;
        res.jumpAt = `from ${lastCam.x.toFixed(1)},${lastCam.y.toFixed(1)},${lastCam.z.toFixed(1)} to ${cam.x.toFixed(1)},${cam.y.toFixed(1)},${cam.z.toFixed(1)} fade ${hs.fade.toFixed(2)} frame ${frames} seq ${tag}`;
      }
    }
    lastCam = cam.clone();
    const car = m2bprobe.car;
    if (car) {
      const w = car.wheelAngle.front;
      if (Math.abs(w - lastWheel) > 0.01) res.wheelSpin = true;
      lastWheel = w;
    }
    if (m2bprobe.drive.active && m2bprobe.phys && car) {
      const p = m2bprobe.phys;
      const d = res.drive;
      d.frames++;
      const fx = Math.cos(p.yaw);
      const fz = -Math.sin(p.yaw);
      const rx = -fz;
      const rz = fx;
      let ok = true;
      for (const [l, w2] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as Array<[number, number]>) {
        if (!onRoad(p.x + fx * l * p.halfLen + rx * w2 * p.halfWidth, p.z + fz * l * p.halfLen + rz * w2 * p.halfWidth)) ok = false;
      }
      if (!ok) d.offRoad++;
      if (Math.abs(car.group.position.y) > 0.001 || Math.abs(car.shell.position.y) > 0.12) d.floating++;
      d.maxTilt = Math.max(d.maxTilt, Math.abs(car.shell.rotation.x), Math.abs(car.shell.rotation.z));
      d.maxKmh = Math.max(d.maxKmh, p.kmh);
      d.minGap = Math.min(d.minGap, m2bprobe.drive.minGap);
      if (hs.objective) d.objective = hs.objective;
      if (hs.guide) d.sawGuide = true;
      if (hs.driving?.cam === 'Cockpit') d.cockpitFrames++;
      if (hs.driving?.gear === 'R') d.reverseSeen = true;
    }
  });

  const fail = (m: string): never => {
    throw new Error(m);
  };
  const frames_ = async (n: number): Promise<void> => {
    for (let i = 0; i < n; i++) await h.frame();
  };

  // ---------- 1..3: cinematics until the player gets the wheel ----------
  await h.until('motorcycle farewell', () => m2bprobe.log.includes('1:bike farewell'), 8);
  h.step('Mission 2 – Scene 2 starts with the motorcycle farewell');
  await h.until('showroom', () => m2bprobe.log.includes('2:showroom'), 260);
  h.step('showroom reached');
  await h.until('family boarding', () => m2bprobe.log.includes('3:family boarding'), 120);
  h.step('family boarding reached');
  await h.until('temple', () => m2bprobe.log.includes('3:temple'), 160);
  h.step('temple reached');
  await h.until('drive starts', () => m2bprobe.drive.active, 260);
  h.step('the player gets the wheel');
  const p = m2bprobe.phys;
  const car = m2bprobe.car;
  const city = m2bprobe.city;
  if (!p || !car || !city) return fail('driving state missing');
  // everyone is aboard
  res.boarded.driver = game.rigs.dudu.mode === 'drive';
  res.boarded.seats = [game.rigs.dudu, game.rigs.bubu, ...m2bprobe.cast.slice(0, 3).map((a) => a.rig)].filter((r) => r.root.parent === car.group).length;
  res.boarded.belts = [game.rigs.dudu, game.rigs.bubu, ...m2bprobe.cast.slice(0, 3).map((a) => a.rig)].filter((r) => r.belt.visible).length;
  res.cast = m2bprobe.cast.length;
  res.drive.objective = hud().objective;

  // ---------- A. the real controls: accelerate, steer, brake, camera ----------
  const d = res.drive;
  const x0 = p.x;
  game.input.joyY = 1;
  await frames_(150);
  d.inputTest.accel = p.v > 3 && p.x < x0 - 2;
  const yawA = p.yaw;
  game.input.joyX = -1; // left
  await frames_(30);
  const leftYaw = p.yaw - yawA;
  game.input.joyX = 1;
  await frames_(60);
  const rightYaw = p.yaw - yawA - leftYaw;
  game.input.joyX = 0;
  // heading west, a left turn turns the car towards +z (yaw grows) and a right turn the other way
  d.inputTest.left = Math.abs(leftYaw) > 0.01;
  d.inputTest.right = Math.sign(rightYaw) === -Math.sign(leftYaw) && Math.abs(rightYaw) > 0.01;
  // straighten out while rolling gently
  game.input.joyY = 0.6;
  for (let i = 0; i < 420 && (Math.abs(p.yaw - Math.PI) > 0.03 || p.z < 3 || p.z > 6.5); i++) {
    const wantYaw = Math.PI - Math.max(-0.25, Math.min(0.25, (p.z - 4.8) * 0.25));
    game.input.joyX = Math.max(-1, Math.min(1, (p.yaw - wantYaw) * 3));
    await h.frame();
  }
  game.input.joyX = 0;
  game.input.joyY = 1;
  await frames_(100);
  game.input.joyY = 0;
  game.input.touchBrake = true;
  const vBrake = p.v;
  await frames_(80);
  d.inputTest.brake = vBrake > 3 && p.v < 0.2;
  d.brakeStops = d.inputTest.brake;
  game.input.touchBrake = false;
  game.input.pressCamera();
  await frames_(30);
  const camChanged = hud().driving?.cam === 'Cockpit';
  game.input.pressCamera();
  await frames_(30);
  d.inputTest.camera = camChanged && hud().driving?.cam === 'Chase';
  // reverse
  game.input.joyY = -1;
  await frames_(90);
  game.input.joyY = 0;
  await frames_(40);
  game.input.touchBrake = true;
  await frames_(40);
  game.input.touchBrake = false;
  h.step(`controls: accelerate ${d.inputTest.accel}, steer ${d.inputTest.left && d.inputTest.right}, brake ${d.inputTest.brake}, camera ${d.inputTest.camera}, reverse ${d.reverseSeen}`);

  // ---------- B. traffic: drive into a stopped car; it must not be passed through ----------
  const lane = p.z;
  const obs = city.vehicles.find((v) => !v.external && v.axis === 'x' && Math.abs(v.lane - 5.3) < 0.5 && v.pos < p.x - 30);
  void obs;
  const hit = city.vehicles.find((v) => v.kind === 'car' && !v.external);
  if (!hit) return fail('no traffic car found');
  const hitHalfLen = hit.len / 2;
  hit.axis = 'x';
  hit.dir = -1;
  hit.lane = lane;
  hit.pos = p.x - 28;
  hit.speed = 0;
  hit.vmax = 0;
  const before = { bumps: m2bprobe.drive.bumps };
  let overlap = 0;
  let vMax = 0;
  m2bprobe.autoInput = (ph) => {
    // hold the lane straight and keep the throttle down
    const e = ph.yaw - Math.PI + (ph.z - lane) * 0.25;
    return { throttle: 1, steer: Math.max(-1, Math.min(1, e * 2.5)), brake: false };
  };
  for (let i = 0; i < 60 * 14; i++) {
    await h.frame();
    vMax = Math.max(vMax, p.v);
    const gapX = p.x - hit.pos - (hitHalfLen + p.halfLen);
    if (Math.abs(p.z - hit.lane) < 1.5 && gapX < -0.25) overlap++;
    if (m2bprobe.drive.bumps > before.bumps && p.v < 2.5) break;
  }
  d.bumpTest = { bumps: m2bprobe.drive.bumps - before.bumps, overlapFrames: overlap, speedBefore: vMax, speedAfter: p.v, passed: m2bprobe.drive.bumps > before.bumps && overlap === 0 && p.v < vMax - 3 };
  m2bprobe.autoInput = () => ({ throttle: 0, steer: 0, brake: true });
  await frames_(60);
  city.removeVehicles((v) => v === hit);
  h.step(`collision: ${d.bumpTest.bumps} bump(s), top speed ${vMax.toFixed(1)} m/s, speed after ${p.v.toFixed(1)}, overlap frames ${overlap}`);

  // ---------- C. drive the whole avenue to the building ----------
  m2bprobe.autoInput = (ph, c) => {
    const zT = ph.x > 40 ? 5.3 : 5.5;
    // keep the lane: yaw error towards a target heading
    const want = Math.PI - Math.max(-0.3, Math.min(0.3, (ph.z - zT) * 0.3));
    let steer = Math.max(-1, Math.min(1, (ph.yaw - want) * 2.6));
    // look ahead for traffic in the lane
    let lead = Infinity;
    let leadV = 0;
    for (const v of c.vehicles) {
      if (v.external || v.axis !== 'x' || v.dir !== -1 || Math.abs(v.lane - ph.z) > 1.9) continue;
      const gap = ph.x - v.pos - v.len / 2 - ph.halfLen;
      if (gap > -1 && gap < lead) {
        lead = gap;
        leadV = v.speed;
      }
    }
    const nearEnd = ph.x < 40;
    const vWant = nearEnd ? Math.max(0, Math.min(9, (ph.x - 8) * 0.45)) : 13;
    let vTarget = vWant;
    if (lead < 30) vTarget = Math.min(vTarget, Math.max(0, leadV + (lead - 7) * 0.5));
    const err = vTarget - ph.v;
    const brake = err < -1.5 || (nearEnd && ph.x < 9.5 && ph.v > 0.3);
    steer = ph.x < 9 ? Math.max(-1, Math.min(1, (ph.yaw - Math.PI) * 2.6)) : steer;
    return { throttle: brake ? 0 : Math.max(-0.3, Math.min(1, err * 0.6)), steer, brake };
  };
  await h.until('arrive home', () => m2bprobe.drive.arrived, 260);
  d.arrived = true;
  d.stoppedSpeed = Math.abs(p.v);
  m2bprobe.autoInput = null;
  h.step(`drove the avenue: top speed ${d.maxKmh.toFixed(0)} km/h, arrived and stopped`);
  d.minGap = m2bprobe.drive.minGap;

  // ---------- 5, 6: dinner and goodbye ----------
  await h.until('dinner', () => m2bprobe.log.includes('5:dinner'), 120);
  h.step('arrival cinematic finished, dinner reached');
  await h.until('goodbye', () => m2bprobe.log.includes('6:goodbye'), 200);
  h.step('goodbye reached');
  await h.until('completion banner', () => res.banner !== null, 160);
  return res;
}
