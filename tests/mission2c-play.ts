// Shared Mission 2 - Scene 3 playthrough ("A Journey Home"): the cinematics are watched; the drive, hand-holding and photography are played.
import * as THREE from 'three';
import { DOOR_STAND } from '../src/game/car';
import { COUNTRY_Z, LANES_OUT, Stop } from '../src/game/countryside';
import { m2cprobe } from '../src/game/mission2c';
import type { Harness } from './scene2-play';

export const M2C_LINES = [
  'Are we finally going to your hometown?',
  "Yes! I can't wait to show you where I grew up.",
  "I'm so excited!",
  "Then let's start our journey.",
  'Dudu! Look at all this greenery!',
  'Welcome to my hometown!',
  "It's so beautiful here!",
  'I told you that you would love it.',
  'I already do!',
  'Welcome to my home!',
  'Your hometown is even more beautiful than I imagined.',
  'Wait until you see everything else.',
  "I'm so happy to be here.",
  "I don't want this week to end.",
  'We can always come back.',
  'I have so many beautiful memories here.',
  'And we have many more to make.',
  "We'll miss you all.",
  "We'll come back soon.",
  'Dudu! Dudu! Come here!',
  'What happened?',
  'Look at this!',
  'Wait... Khalifa University?',
  'I got selected!',
  'Really?!',
  "Yes! We're going to UAE!",
  "I'm so proud of you!",
  'We did it!',
  'A new chapter is waiting for us.',
  'Our next adventure!',
];

export interface M2cResult {
  lines: string[];
  seqs: string[];
  titles: string[];
  calendars: string[];
  banner: { title: string; sub: string } | null;
  maxJump: number;
  jumpAt: string;
  controlsOutsideScripted: number;
  photoWhileMoving: number;
  cameraModes: string[];
  drive: { frames: number; offRoad: number; floating: number; maxTilt: number; maxKmh: number; inputs: { accel: boolean; left: boolean; right: boolean; brake: boolean; reverse: boolean }; bump: { bumps: number; overlap: number; passed: boolean }; tollSlow: boolean; lanes: number; traffic: Record<string, number> };
  stops: Array<{ name: string; parkedSpeed: number; photos: number }>;
  hold: { holds: number; releases: number; minGap: number; maxGap: number; maxSpeedDiff: number; synced: boolean; resumedAfterRelease: boolean; handMax: number; handAvg: number };
  photos: { album: number; titles: string[]; previewSeen: boolean; shutterSeen: boolean; albumOpened: boolean; engagement: number };
  emailSeen: string[];
  emailText: string;
  cast: { family: number; relatives: number };
  outfits: { festive: boolean; restored: boolean };
}

export async function playMission2c(h: Harness): Promise<M2cResult> {
  const { game } = h;
  const hud = () => game.hud.get();
  const res: M2cResult = {
    lines: [],
    seqs: [],
    titles: [],
    calendars: [],
    banner: null,
    maxJump: 0,
    jumpAt: '',
    controlsOutsideScripted: 0,
    photoWhileMoving: 0,
    cameraModes: [],
    drive: { frames: 0, offRoad: 0, floating: 0, maxTilt: 0, maxKmh: 0, inputs: { accel: false, left: false, right: false, brake: false, reverse: false }, bump: { bumps: 0, overlap: 0, passed: false }, tollSlow: false, lanes: 0, traffic: {} },
    stops: [],
    hold: { holds: 0, releases: 0, minGap: Infinity, maxGap: 0, maxSpeedDiff: 0, synced: false, resumedAfterRelease: false, handMax: 0, handAvg: 0 },
    photos: { album: 0, titles: [], previewSeen: false, shutterSeen: false, albumOpened: false, engagement: 0 },
    emailSeen: [],
    emailText: '',
    cast: { family: 0, relatives: 0 },
    outfits: { festive: false, restored: false },
  };
  const seen = new Set<string>();
  let lastCam: THREE.Vector3 | null = null;
  let lastFade = 1;
  let camFrames = 0;
  let lastCamMode = '';
  let lastTitle = '';
  let frames = 0;
  h.onFrame(() => {
    const s = game.snapshot();
    if (s.scene !== 7) return;
    frames++;
    const hs = hud();
    const b = h.overlay.querySelector('.bubble.show .bubble-text');
    const tx = b?.textContent;
    if (tx && !seen.has(tx)) {
      seen.add(tx);
      res.lines.push(tx);
    }
    const tag = m2cprobe.log[m2cprobe.log.length - 1];
    if (tag && res.seqs[res.seqs.length - 1] !== tag) res.seqs.push(tag);
    if (hs.title?.main && hs.title.main !== lastTitle) {
      lastTitle = hs.title.main;
      res.titles.push(hs.title.main);
    }
    if (hs.banner?.scene === 7) res.banner = { title: hs.banner.title, sub: hs.banner.sub };
    if (hs.camera && m2cprobe.phys && (m2cprobe.drive.active || Math.abs(m2cprobe.phys.v) > 0.3)) res.photoWhileMoving++;
    if (hs.camera && hs.photoPreview) res.photos.previewSeen = true;
    if (hs.camera && hs.camera.flash > 0.2) res.photos.shutterSeen = true;
    const cam = game.cameraPosition;
    const mode = hs.driving?.cam ?? '';
    const black = hs.fade > 0.9 || lastFade > 0.9 || mode !== lastCamMode || !!hs.camera;
    lastCamMode = mode;
    lastFade = hs.fade;
    if (lastCam && ++camFrames > 3 && !black) {
      const j = cam.distanceTo(lastCam);
      if (j > res.maxJump) {
        res.maxJump = j;
        res.jumpAt = `from ${lastCam.x.toFixed(1)},${lastCam.y.toFixed(1)},${lastCam.z.toFixed(1)} to ${cam.x.toFixed(1)},${cam.y.toFixed(1)},${cam.z.toFixed(1)} frame ${frames} seq ${tag}`;
      }
    }
    lastCam = cam.clone();
    if (m2cprobe.drive.active && m2cprobe.phys && m2cprobe.car) {
      const p = m2cprobe.phys;
      const car = m2cprobe.car;
      const d = res.drive;
      d.frames++;
      if (!m2cprobe.country?.road(p.x, p.z)) d.offRoad++;
      if (Math.abs(car.group.position.y) > 0.001 || Math.abs(car.shell.position.y) > 0.12) d.floating++;
      d.maxTilt = Math.max(d.maxTilt, Math.abs(car.shell.rotation.x), Math.abs(car.shell.rotation.z));
      d.maxKmh = Math.max(d.maxKmh, p.kmh);
      if (mode && !res.cameraModes.includes(mode)) res.cameraModes.push(mode);
    }
    if (hs.controls && !hs.driving && !m2cprobe.stops.some((st) => st.parkedAt > 0) && m2cprobe.seq < 3) res.controlsOutsideScripted++;
    if (hs.calendar) {
      const k = `${hs.calendar.month} ${hs.calendar.day}`;
      if (!res.calendars.includes(k)) res.calendars.push(k);
    }
  });

  const fail = (m: string): never => {
    throw new Error(m);
  };
  const frames_ = async (n: number): Promise<void> => {
    for (let i = 0; i < n; i++) await h.frame();
  };
  const walkTo = async (x: number, z: number, tol = 0.6, maxSeconds = 40): Promise<void> => {
    for (let i = 0; i < maxSeconds * 60; i++) {
      const s = game.snapshot();
      const dx = x - s.x;
      const dz = z - s.z;
      if (Math.hypot(dx, dz) < tol) {
        game.input.joyX = 0;
        game.input.joyY = 0;
        return;
      }
      let diff = Math.atan2(dx, dz) - s.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      game.input.joyX = Math.abs(diff) < 0.05 ? 0 : -Math.sign(diff);
      game.input.joyY = Math.abs(diff) < 0.5 ? 1 : 0;
      await h.frame();
    }
    game.input.joyX = 0;
    game.input.joyY = 0;
    const s = game.snapshot();
    throw new Error(`walk to (${x.toFixed(1)},${z.toFixed(1)}) timed out at ${s.x.toFixed(2)},${s.z.toFixed(2)}`);
  };

  // ---------- 1. five months later ----------
  await h.until('five months later', () => m2cprobe.log.includes('1:five months later'), 8);
  h.step('Mission 2 – Scene 3 starts with the calendar');
  await h.until('highway', () => m2cprobe.log.includes('2:highway'), 160);
  h.step('the highway reached');
  await h.until('drive starts', () => m2cprobe.drive.active, 60);
  h.step('the player gets the wheel');
  const p = m2cprobe.phys;
  const car = m2cprobe.car;
  const country = m2cprobe.country;
  if (!p || !car || !country) return fail('driving state missing');
  const d = res.drive;

  // ---------- A. the real controls ----------
  const x0 = p.x;
  game.input.joyY = 1;
  await frames_(150);
  d.inputs.accel = p.v > 3 && p.x > x0 + 2;
  const yawA = p.yaw;
  game.input.joyX = -1;
  await frames_(14);
  const leftYaw = p.yaw - yawA;
  game.input.joyX = 1;
  await frames_(28);
  const rightYaw = p.yaw - yawA - leftYaw;
  game.input.joyX = 0;
  d.inputs.left = Math.abs(leftYaw) > 0.005;
  d.inputs.right = Math.sign(rightYaw) === -Math.sign(leftYaw) && Math.abs(rightYaw) > 0.005;
  // straighten up
  for (let i = 0; i < 300 && (Math.abs(p.yaw) > 0.03 || p.z < -8 || p.z > -4); i++) {
    const want = Math.max(-0.25, Math.min(0.25, (p.z + 6.1) * 0.25));
    game.input.joyX = Math.max(-1, Math.min(1, (p.yaw - want) * 3));
    game.input.joyY = 0.6;
    await h.frame();
  }
  game.input.joyX = 0;
  game.input.joyY = 0;
  game.input.touchBrake = true;
  const vBrake = p.v;
  await frames_(90);
  d.inputs.brake = vBrake > 3 && p.v < 0.2;
  game.input.touchBrake = false;
  for (let i = 0; i < 6; i++) {
    game.input.pressCamera();
    await frames_(25);
  }
  game.input.joyY = -1;
  await frames_(80);
  d.inputs.reverse = hud().driving?.gear === 'R' || p.v < -0.3;
  game.input.joyY = 0;
  game.input.touchBrake = true;
  await frames_(40);
  game.input.touchBrake = false;
  h.step(`controls: accelerate ${d.inputs.accel}, steer ${d.inputs.left && d.inputs.right}, brake ${d.inputs.brake}, reverse ${d.inputs.reverse}, cameras ${res.cameraModes.join('/')}`);

  // ---------- an autopilot that keeps the lane, follows traffic and aims at a stop ----------
  const autopilot = (target: Stop | null, endX: number) => (ph: typeof p, c: NonNullable<typeof country>): { throttle: number; steer: number; brake: boolean } => {
    let tz = -6.1;
    let vMax = 22;
    if (target) {
      const dx = target.spot.x - ph.x;
      const into = ph.x - (target.area.x0 + 6);
      if (into > 0) tz = -6.1 + (target.spot.z + 6.1) * Math.max(0, Math.min(1, into / 22));
      vMax = Math.min(22, Math.max(0, dx * 0.4 - 1));
      if (dx < 25) vMax = Math.min(vMax, Math.max(2.2, dx * 0.32));
      if (dx < 0.6 || ph.x > target.spot.x + 0.4) vMax = 0;
    } else {
      vMax = ph.x > endX - 40 ? 8 : 22;
    }
    if (Math.abs(ph.x - 640) < 40) vMax = Math.min(vMax, 8.5);
    const wantYaw = Math.max(-0.5, Math.min(0.5, (ph.z - tz) * 0.22));
    const steer = Math.max(-1, Math.min(1, (ph.yaw - wantYaw) * 2.8));
    let lead = Infinity;
    let leadV = 0;
    for (const v of c.vehicles) {
      if (v.external || v.axis !== 'x' || v.dir !== 1 || Math.abs(v.lane - ph.z) > 2.0) continue;
      const gap = v.pos - ph.x - v.len / 2 - ph.halfLen;
      if (gap > -1 && gap < lead) {
        lead = gap;
        leadV = v.speed;
      }
    }
    let vTarget = vMax;
    if (lead < 32) vTarget = Math.min(vTarget, Math.max(0, leadV + (lead - 7) * 0.5));
    const err = vTarget - ph.v;
    const brake = err < -1.4 || (vMax === 0 && ph.v > 0.2);
    return { throttle: brake ? 0 : Math.max(-0.2, Math.min(1, err * 0.55)), steer, brake };
  };

  // ---------- B. traffic: a stopped car ahead must stop us, never be passed through ----------
  const lead = country.vehicles.find((v) => !v.external && v.kind === 'car');
  if (!lead) return fail('no traffic car found');
  const lane = p.z;
  lead.axis = 'x';
  lead.dir = 1;
  lead.lane = lane;
  lead.pos = p.x + 34;
  lead.speed = 0;
  lead.vmax = 0;
  let overlap = 0;
  let vTop = 0;
  const b0 = m2cprobe.drive.bumps;
  m2cprobe.autoInput = (ph) => ({ throttle: 1, steer: Math.max(-1, Math.min(1, (ph.yaw + (ph.z - lane) * -0.2) * 2.5)), brake: false });
  for (let i = 0; i < 60 * 14; i++) {
    await h.frame();
    vTop = Math.max(vTop, p.v);
    const gapX = lead.pos - p.x - (lead.len / 2 + p.halfLen);
    if (Math.abs(p.z - lead.lane) < 1.5 && gapX < -0.25) overlap++;
    if (m2cprobe.drive.bumps > b0 && p.v < 2.5) break;
  }
  d.bump = { bumps: m2cprobe.drive.bumps - b0, overlap, passed: m2cprobe.drive.bumps > b0 && overlap === 0 && p.v < vTop - 3 };
  m2cprobe.autoInput = () => ({ throttle: 0, steer: 0, brake: true });
  await frames_(60);
  country.vehicles.splice(country.vehicles.indexOf(lead), 1);
  lead.group.visible = false;
  h.step(`collision: ${d.bump.bumps} bump(s), top ${vTop.toFixed(1)} m/s, overlap frames ${overlap}`);

  // ---------- C. the highway to the first scenic stop ----------
  const stopA = country.stops.a;
  m2cprobe.autoInput = autopilot(stopA, 0);
  await h.until('parked at the first viewpoint', () => !m2cprobe.drive.active, 260);
  m2cprobe.autoInput = null;
  d.tollSlow = m2cprobe.drive.tollSlow;
  d.lanes = m2cprobe.drive.lanesUsed.length;
  d.traffic = country.census();
  res.stops.push({ name: stopA.name, parkedSpeed: Math.abs(p.v), photos: 0 });
  h.step(`parked at ${stopA.name} (${Math.abs(p.v).toFixed(2)} m/s); toll slow-down ${d.tollSlow}; lanes used ${d.lanes}`);

  // ---------- 3A. on foot: hold hands, photographs, back to the car ----------
  await h.until('free roaming at the viewpoint', () => hud().controls && !hud().driving && hud().letterbox === false, 80);
  await frames_(60);
  const g = game.snapshot();
  h.step(`Dudu is out of the car at ${g.x.toFixed(1)},${g.z.toFixed(1)}`);
  // hold Bubu's hand
  game.input.pressInteract();
  await frames_(20);
  if (!m2cprobe.hold.on) return fail("E did not take Bubu's hand");
  await frames_(90);
  m2cprobe.hold.minGap = Infinity;
  m2cprobe.hold.maxGap = 0;
  m2cprobe.hold.maxSpeedDiff = 0;
  m2cprobe.hold.samples = 0;
  const s0 = game.snapshot();
  const hv = new THREE.Vector3();
  const hv2 = new THREE.Vector3();
  let handSum = 0;
  let handN = 0;
  h.onFrame(() => {
    if (!m2cprobe.hold.on) return;
    // Dudu's left hand (partner on his left) and Bubu's right hand must be together
    game.rigs.dudu.carryL.getWorldPosition(hv);
    game.rigs.bubu.carry.getWorldPosition(hv2);
    const dist = hv.distanceTo(hv2);
    res.hold.handMax = Math.max(res.hold.handMax, dist);
    handSum += dist;
    handN++;
  });
  await walkTo(s0.x + 6, s0.z + 0, 0.5, 20).catch(() => undefined);
  await walkTo(s0.x + 6, s0.z - 5, 0.5, 20).catch(() => undefined);
  const hs = m2cprobe.hold;
  res.hold.handAvg = handN ? handSum / handN : 99;
  res.hold = { ...res.hold, holds: hs.holds, minGap: hs.minGap, maxGap: hs.maxGap, maxSpeedDiff: hs.maxSpeedDiff, synced: hs.samples > 60 && hs.maxSpeedDiff < 0.9 && hs.maxGap < 1.6 };
  h.step(`holding hands while walking: gap ${hs.minGap.toFixed(2)}–${hs.maxGap.toFixed(2)} m, speed difference ≤ ${hs.maxSpeedDiff.toFixed(2)} m/s (${hs.samples} samples)`);
  // release and hold again
  game.input.pressInteract();
  await frames_(20);
  if (m2cprobe.hold.on) return fail('the hand was not released');
  const sR = game.snapshot();
  await walkTo(sR.x - 5, sR.z, 0.6, 20).catch(() => undefined);
  await frames_(120);
  const gapAfter = Math.hypot(game.snapshot().x - game.snapshot().bubu.x, game.snapshot().z - game.snapshot().bubu.z);
  res.hold.resumedAfterRelease = gapAfter < 4.5;
  game.input.pressInteract();
  await frames_(30);
  if (!m2cprobe.hold.on) return fail('could not hold hands a second time');
  res.hold.holds = m2cprobe.hold.holds;
  game.input.pressInteract();
  await frames_(20);
  res.hold.releases = m2cprobe.hold.releases;
  h.step(`released and held again (${res.hold.holds} holds, ${res.hold.releases} releases)`);

  // photography
  game.input.pressContext();
  await h.until('camera opens', () => !!hud().camera, 8);
  const cam0 = hud().camera;
  if (!cam0 || cam0.subjects.length < 5) return fail(`camera subjects: ${cam0?.subjects.length}`);
  h.step(`camera interface open with ${cam0.subjects.length} subjects: ${cam0.subjects.map((x) => x.label).join(', ')}`);
  game.input.pushAction('finish');
  await frames_(10);
  if (!hud().camera) return fail('Done was accepted before the minimum photographs');
  for (const i of [0, 1, 2, 3, 4]) {
    game.input.pushAction(`pick:${i}`);
    await frames_(6);
    game.input.pushAction('rep');
    await frames_(40);
  }
  if (hud().album.length < 5) return fail(`album has ${hud().album.length} photographs`);
  game.input.pushAction('album');
  await frames_(8);
  res.photos.albumOpened = hud().albumOpen;
  game.input.pushAction('album');
  await frames_(8);
  game.input.pushAction('finish');
  await h.until('camera closes', () => !hud().camera, 6);
  h.step(`photographs taken: ${hud().album.map((a) => a.title).join(' | ')}`);
  res.stops[0]!.photos = hud().album.length;
  // back to the car
  const door = (): { x: number; z: number } => {
    const c = car.group;
    const yaw = c.rotation.y;
    const lx = DOOR_STAND.fl.x;
    const lz = DOOR_STAND.fl.z - 0.2;
    return { x: c.position.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z: c.position.z - lx * Math.sin(yaw) + lz * Math.cos(yaw) };
  };
  await frames_(30);
  const dd = door();
  await walkTo(dd.x, dd.z, 1.2, 40);
  await frames_(10);
  game.input.pressInteract();
  await h.until('driving again', () => m2cprobe.drive.active, 40);
  h.step('back in the car, the drive continues');

  // ---------- D. the second stop ----------
  const stopB = country.stops.b;
  m2cprobe.autoInput = autopilot(stopB, 0);
  await h.until('parked at the second viewpoint', () => !m2cprobe.drive.active, 260);
  m2cprobe.autoInput = null;
  res.stops.push({ name: stopB.name, parkedSpeed: Math.abs(p.v), photos: 0 });
  await h.until('free roaming at the second viewpoint', () => hud().controls && !hud().driving && hud().letterbox === false, 80);
  await frames_(40);
  game.input.pressContext();
  await h.until('camera opens at B', () => !!hud().camera, 8);
  const before = hud().album.length;
  game.input.pushAction('pick:0');
  await frames_(6);
  game.input.pushAction('rep');
  await frames_(40);
  game.input.pushAction('pick:1');
  await frames_(6);
  game.input.pushAction('rep');
  await frames_(40);
  game.input.pushAction('finish');
  await h.until('camera closes at B', () => !hud().camera, 6);
  res.stops[1]!.photos = hud().album.length - before;
  h.step(`second stop: ${res.stops[1]!.photos} more photographs (album ${hud().album.length})`);
  const d2 = door();
  await walkTo(d2.x, d2.z, 1.2, 40);
  game.input.pressInteract();
  await h.until('driving the last leg', () => m2cprobe.drive.active, 40);
  m2cprobe.autoInput = autopilot(null, 2040);
  await h.until('leaves the highway', () => !m2cprobe.drive.active, 260);
  m2cprobe.autoInput = null;
  h.step('the highway is done; the village road begins');

  // ---------- 4..8: the cinematics ----------
  await h.until('arrival', () => m2cprobe.log.includes('4:arrival'), 30);
  res.cast.family = m2cprobe.cast.length >= 3 ? 3 : 0;
  res.cast.relatives = m2cprobe.cast.length - 4;
  await h.until('engagement', () => m2cprobe.log.includes('5:engagement'), 200);
  h.step('arrival finished, engagement reached');
  await frames_(60 * 20);
  res.outfits.festive = game.rigs.dudu.outfitName === 'festive' && game.rigs.bubu.outfitName === 'festive';
  await h.until('engagement photos', () => m2cprobe.log.includes('5:engagement photos'), 200);
  await h.until('camera at the engagement', () => !!hud().camera, 40);
  const e0 = hud().album.length;
  for (const i of [0, 1, 2, 3, 4]) {
    game.input.pushAction(`pick:${i}`);
    await frames_(6);
    game.input.pushAction('rep');
    await frames_(40);
  }
  game.input.pushAction('finish');
  await h.until('engagement camera closes', () => !hud().camera, 6);
  res.photos.engagement = hud().album.length - e0;
  h.step(`engagement photographs: ${res.photos.engagement}`);
  await h.until('week', () => m2cprobe.log.includes('6:week'), 120);
  await h.until('goodbye', () => m2cprobe.log.includes('7:goodbye'), 360);
  res.outfits.restored = game.rigs.dudu.outfitName === 'home';
  h.step('the week is over, goodbye reached');
  await h.until('email', () => m2cprobe.log.includes('8:email'), 360);
  h.step('back home, the email scene reached');
  await h.until('email opened', () => hud().email === 'open', 60);
  await h.until('email read', () => m2cprobe.email.includes('read'), 60);
  res.emailSeen = [...m2cprobe.email];
  await h.until('completion banner', () => res.banner !== null, 160);
  res.photos.album = hud().album.length;
  res.photos.titles = hud().album.map((a) => a.title);
  void COUNTRY_Z;
  void LANES_OUT;
  return res;
}
