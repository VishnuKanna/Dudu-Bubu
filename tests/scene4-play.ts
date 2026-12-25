// Shared Scene 4 playthrough ("A Bigger Dream"): a fully cinematic scene, so the test only watches it.
import * as THREE from 'three';
import { CITY_Z, INTERSECTIONS } from '../src/game/city';
import { probe } from '../src/game/scene4';
import type { Harness } from './scene2-play';

const SPEC_LINES = [
  'This place is so much bigger!',
  'I think we found our next home.',
  'Can we really make this ours?',
  "Of course. Let's start our next chapter.",
  'Our own little bigger world!',
  'A bigger home, and a lifetime of memories to make.',
  'I love our new home.',
  "As long as we're together, any place is home.",
];

/** Bounding box of the visible meshes only. */
const box = (o: THREE.Object3D): THREE.Box3 => {
  const b = new THREE.Box3();
  o.updateWorldMatrix(true, true);
  o.traverseVisible((c) => {
    if ((c as THREE.Mesh).isMesh) b.union(new THREE.Box3().setFromObject(c, true));
  });
  return b;
};

export async function playScene4(h: Harness, opts: { fromScene3?: boolean; story?: boolean } = {}): Promise<void> {
  const { game, step } = h;
  const fail = (m: string): never => {
    throw new Error(m);
  };
  const hud = () => game.hud.get();

  // a private copy of the 2BHK collision data

  // furniture footprints (mirrors home2.ts); a footprint only counts once its set has been placed
  const RECTS: Array<{ r: [number, number, number, number]; set: 'always' | 'sofa' | 'tv' | 'dining' | 'mainBed' | 'secondBed' | 'shelf' }> = [
    { r: [606.8, 609.0, -5.9, -2.1], set: 'sofa' },
    { r: [610.8, 612.4, -4.5, -3.5], set: 'tv' },
    { r: [617.1, 617.8, -3.7, -0.5], set: 'tv' },
    { r: [612.1, 615.0, -15.7, -14.3], set: 'dining' },
    { r: [630.4, 636, -6.3, -3.5], set: 'mainBed' },
    { r: [630.4, 636, -16.0, -14.0], set: 'secondBed' },
    { r: [600.1, 601.0, -9.7, -6.3], set: 'shelf' },
    { r: [600.1, 609.6, -20, -18.9], set: 'always' },
    { r: [600.1, 601.3, -19.2, -9.6], set: 'always' },
    { r: [603.7, 607.3, -15.6, -14.0], set: 'always' },
  ];
  const hitsFurniture = (home: NonNullable<typeof probe.home>, x: number, z: number, rad: number): boolean => {
    for (const { r, set } of RECTS) {
      if (set !== 'always' && !home.sets[set].visible) continue;
      if (x > r[0] - rad && x < r[1] + rad && z > r[2] - rad && z < r[3] + rad) return true;
    }
    // the partition between the living area and the bedrooms has two doorways
    if (x > 617.85 && x < 618.45 && !(z > -6.6 && z < -4.6) && !(z > -16.4 && z < -14.4) && z < 0 && z > -20) return true;
    return false;
  };
  const lines: string[] = [];
  const lineTimes: string[] = [];
  const seenLine = new Set<string>();
  let controlsShown = 0;
  let promptShown = 0;
  let maxJump = 0;
  let jumpAt = '';
  let lastCam: THREE.Vector3 | null = null;
  let lastFade = 1;
  let camFrames = 0;
  const angles = new Set<string>();
  // ride
  let rideFrames = 0;
  let maxSpeed = 0;
  let stopFrames = 0;
  let stopAt = '';
  let redViolation = '';
  let minBikeY = 9;
  let maxBikeY = -9;
  let minVehicleGap = 99;
  let riderFeetMin = 9;
  let riderFeetMax = -9;
  let wheelSpin = 0;
  let lastWheel = 0;
  const speeds: number[] = [];
  let redStopSeen = false;
  let bubuOffBike = false;
  let bubuInside = false;
  let framesSinceInside = 0;
  let camNearDudu = 0;
  let camFarAfter = 0;
  let bubuOffFrames = 0;
  let maxJumpAfterDrop = 0;
  // calendar
  const days = new Set<number>();
  const captions = new Set<string>();
  let flipsMax = 0;
  // home
  const rooms = new Set<string>();
  let furnMax = 0;
  let furnDecreased = false;
  let lastFurn = 0;
  let blocked = 0;
  let blockedWhere = '';
  let minGap = 99;
  let gapInfo = '';
  let maxHomeGap = 0;
  let overlayEnd = false;
  let bannerTitle = '';
  let bannerSub = '';
  const t0 = performance.now();
  void t0;
  let frames = 0;

  h.onFrame(() => {
    const s = game.snapshot();
    if (s.scene !== 4) return;
    frames++;
    const hs = hud();
    if (hs.controls) controlsShown++;
    if (hs.prompt || hs.promptTouch) promptShown++;
    const b = h.overlay.querySelector('.bubble.show .bubble-text');
    const tx = b?.textContent;
    if (tx && !seenLine.has(tx)) {
      seenLine.add(tx);
      lines.push(tx);
      lineTimes.push(`${(frames / 60).toFixed(0)}s ${tx}`);
    }
    const cam = game.cameraPosition;
    const blackNow = hs.fade > 0.9 || lastFade > 0.9;
    lastFade = hs.fade;
    if (lastCam && ++camFrames > 3 && !blackNow) {
      const j = cam.distanceTo(lastCam);
      if (j > maxJump) {
        maxJump = j;
        jumpAt = `frame ${frames} dudu ${s.x.toFixed(1)},${s.z.toFixed(1)} cal ${hs.calendar?.day ?? '-'} lines ${lines.length}`;
      }
      if (bubuOffBike && !bubuInside && j > maxJumpAfterDrop) maxJumpAfterDrop = j;
    }
    lastCam = cam.clone();
    if (hs.calendar) {
      days.add(hs.calendar.day);
      if (hs.calendar.caption) captions.add(hs.calendar.caption);
      flipsMax = Math.max(flipsMax, hs.calendar.flips);
    }
    if (hs.endButtons) overlayEnd = true;
    if (hs.banner?.scene === 4) {
      bannerTitle = hs.banner.title;
      bannerSub = hs.banner.sub;
    }

    const { dudu, bubu } = game.rigs;
    const runner = probe.runner;
    const city = probe.city;
    const bike = probe.bike;
    const onBike = dudu.root.parent !== null && dudu.root.parent === bike?.lean;
    if (runner && city && bike && onBike) {
      rideFrames++;
      maxSpeed = Math.max(maxSpeed, runner.v);
      speeds.push(runner.v);
      if (runner.v < 0.05 && runner.s > 20) {
        stopFrames++;
        stopAt ||= `s=${runner.s.toFixed(1)} x=${(runner.pos.x).toFixed(1)}`;
        if (city.signal(0) !== 'green' && runner.pos.x > 70 && runner.pos.x < 90) redStopSeen = true;
      }
      for (const [i, ix] of INTERSECTIONS.entries()) {
        if (Math.abs(runner.pos.x - ix) < 5.5 && city.signal(i) === 'red') redViolation ||= `signal ${i} red while bike at x=${runner.pos.x.toFixed(1)} v=${runner.v.toFixed(1)}`;
      }
      const bb = box(bike.group);
      // wheels only: the lowest point of the bike must be the tyres on the road
      minBikeY = Math.min(minBikeY, bb.min.y);
      maxBikeY = Math.max(maxBikeY, bb.min.y);
      wheelSpin += Math.abs(bike.wheelR.rotation.z - lastWheel);
      lastWheel = bike.wheelR.rotation.z;
      for (const v of city.vehicles) {
        const dx = v.group.position.x - runner.pos.x;
        const dz = v.group.position.z + CITY_Z - runner.pos.z;
        // clearance between the bike and the vehicle's footprint (negative = overlapping)
        const along = (v.axis === 'x' ? Math.abs(dx) : Math.abs(dz)) - (v.len / 2 + 0.5);
        const lateral = (v.axis === 'x' ? Math.abs(dz) : Math.abs(dx)) - (v.kind === 'bike' ? 0.5 : 1.0 + 0.25);
        const gap = Math.max(along, lateral);
        if (gap < minVehicleGap) minVehicleGap = gap;
      }
      const dbb = box(dudu.root);
      riderFeetMin = Math.min(riderFeetMin, dbb.min.y);
      riderFeetMax = Math.max(riderFeetMax, dbb.min.y);
      // camera angle classes relative to the bike (bearing sector + low/high)
      const rel = cam.clone().sub(runner.pos);
      const fwd = runner.forward;
      const along = rel.x * fwd.x + rel.z * fwd.z;
      const side = rel.x * -fwd.z + rel.z * fwd.x;
      const high = rel.y > 4 ? 'high' : 'low';
      const dist = Math.hypot(along, side);
      const sector = Math.abs(side) > Math.abs(along) ? 'side' : along > 0 ? 'front' : 'rear';
      angles.add(`${high}-${sector}-${dist < 3 ? 'close' : 'far'}`);
    }
    // drop-off watching
    if (city && onBike && !bubuOffBike && bubu.root.parent !== bike?.lean && rideFrames > 600) bubuOffBike = true;
    if (bubuOffBike) {
      bubuOffFrames++;
      if (!bubuInside && s.bubu.z < (city?.campus.door.z ?? 0) - 0.5) bubuInside = true;
      const dd = cam.distanceTo(new THREE.Vector3(s.x, 1.2, s.z));
      if (bubuInside && city && hs.fade < 0.2 && days.size === 0) {
        framesSinceInside++;
        if (dd < 7) camNearDudu++;
        else camFarAfter++;
      }
    }
    // home
    if (probe.home) {
      const home = probe.home;
      const f = home.furnishedCount();
      if (f < lastFurn) furnDecreased = true;
      lastFurn = f;
      furnMax = Math.max(furnMax, f);
      for (const p of [{ x: s.x, z: s.z, y: s.y, n: 'Dudu' }, { x: s.bubu.x, z: s.bubu.z, y: s.bubu.y, n: 'Bubu' }]) {
        if (p.x < 585 || p.x > 640) continue;
        if (p.z > 0.4) rooms.add('balcony');
        else if (p.x > 619 && p.z > -10) rooms.add('main bedroom');
        else if (p.x > 619 && p.z < -10) rooms.add('second bedroom');
        else if (p.x < 609.5 && p.z < -11) rooms.add('kitchen');
        else if (p.x > 600 && p.x < 618) rooms.add('living room');
        if (p.y < 0.05 && hitsFurniture(home, p.x, p.z, 0.2)) {
          blocked++;
          blockedWhere ||= `${p.n} at ${p.x.toFixed(2)},${p.z.toFixed(2)} (${lines.length} lines, ${f} furnished)`;
        }
      }
      const gap = Math.hypot(s.x - s.bubu.x, s.z - s.bubu.z);
      if (gap < minGap) {
        minGap = gap;
        gapInfo = `[${lines.length} lines, ${f} furnished, frame ${frames}] Dudu ${s.x.toFixed(2)},${s.z.toFixed(2)} ${dudu.mode} / Bubu ${s.bubu.x.toFixed(2)},${s.bubu.z.toFixed(2)} ${bubu.mode}`;
      }
      maxHomeGap = Math.max(maxHomeGap, gap);
    }
  });

  // ---- 1. Scene 4 begins by itself (no input) ----
  await h.until('Scene 4 to start', () => game.snapshot().scene === 4, opts.fromScene3 ? 30 : 5);
  if (hud().mission !== 'MISSION 1 – A BIGGER DREAM') fail(`mission title wrong: ${hud().mission}`);
  if (hud().controls) fail('Scene 4 must have no controls');
  step(opts.fromScene3 ? 'Scene 4 began automatically after Scene 3, with no input' : 'Scene 4 started');

  // ---- 2. watch the whole film ----
  await h.until('the finale title card', () => hud().banner?.scene === 4, 420);
  step(`the cinematic ran to the title card in ${(frames / 60).toFixed(0)} s of film time`);
  if (opts.story) await h.until('Scene 4 completes (story mode shows no end card)', () => (JSON.parse(h.storage.getItem('dudu-bubu-save-v1') ?? '{}') as { scene4Complete?: boolean }).scene4Complete === true, 30);
  else await h.until('the end card', () => hud().endButtons, 30);
  const missing = SPEC_LINES.filter((l) => !seenLine.has(l));
  if (missing.length) fail(`dialogue lines missing: ${missing.join(' | ')}`);
  step(`all ${SPEC_LINES.length} scripted lines were spoken in order (${lines.length} lines in total)`);
  const order = SPEC_LINES.map((l) => lines.indexOf(l));
  if (order.some((v, i) => i > 0 && v <= (order[i - 1] ?? -1))) fail(`scripted lines out of order: ${order.join(',')}`);

  if (controlsShown > 0) fail(`controls were visible for ${controlsShown} frames`);
  if (promptShown > 0) fail(`interaction prompts were shown for ${promptShown} frames`);
  step('no joystick, objective marker or interaction prompt was ever shown');
  if (bannerTitle !== 'A NEW CHAPTER BEGINS') fail(`final title wrong: ${bannerTitle}`);
  if (bannerSub !== "Every new beginning is beautiful when we're together.") fail(`final subtitle wrong: ${bannerSub}`);
  step('the title "A NEW CHAPTER BEGINS" and its subtitle were shown');

  // ride
  if (rideFrames < 1200) fail(`the ride was too short: ${rideFrames} frames`);
  if (maxSpeed < 7 || maxSpeed > 11) fail(`bike top speed odd: ${maxSpeed.toFixed(1)}`);
  if (!redStopSeen) fail(`the bike did not wait at the red signal (stops: ${stopFrames}, first at ${stopAt})`);
  if (redViolation) fail(`ran a red light: ${redViolation}`);
  if (minBikeY < -0.06 || maxBikeY > 0.05) fail(`bike wheels float/sink: lowest point ${minBikeY.toFixed(3)}..${maxBikeY.toFixed(3)}`);
  if (wheelSpin < 20) fail(`wheels barely rotated (${wheelSpin.toFixed(1)} rad)`);
  if (minVehicleGap < 0.3) fail(`the bike got too close to another vehicle (${minVehicleGap.toFixed(2)} m)`);
  step(`bike: ${rideFrames} frames of riding, top speed ${maxSpeed.toFixed(1)} m/s, stopped at the red signal and never ran one, wheels on the road (${minBikeY.toFixed(3)}..${maxBikeY.toFixed(3)} m), closest vehicle ${minVehicleGap.toFixed(1)} m`);
  if (riderFeetMin < 0.2 || riderFeetMax > 0.75) fail(`rider feet not on the pegs: ${riderFeetMin.toFixed(2)}..${riderFeetMax.toFixed(2)}`);
  step(`Dudu's feet stay on the pegs (${riderFeetMin.toFixed(2)}..${riderFeetMax.toFixed(2)} m above the road)`);
  if (angles.size < 5) fail(`only ${angles.size} camera angles: ${[...angles].join(', ')}`);
  step(`${angles.size} different camera angles during the ride: ${[...angles].join(', ')}`);

  // drop-off
  if (!bubuOffBike || !bubuInside) fail('Bubu did not get off and walk into the office');
  if (camNearDudu < 150) fail(`the camera did not stay on Dudu after Bubu went in (${camNearDudu} frames near, ${camFarAfter} far)`);
  if (maxJumpAfterDrop > 0.35) fail(`camera jumped ${maxJumpAfterDrop.toFixed(2)} m right after Bubu got down`);
  step(`Bubu got off, said goodbye and walked in; the camera stayed on Dudu for ${(camNearDudu / 60).toFixed(1)} s afterwards with no cut`);

  // calendar
  if (!days.has(3) || !days.has(24)) fail(`calendar did not run day 3..24: ${[...days].join(',')}`);
  if (days.size < 21) fail(`calendar showed only ${days.size} days`);
  if (!captions.has('3 weeks later')) fail(`caption missing: ${[...captions].join('|')}`);
  step(`calendar flipped through ${days.size} days (day 3 to 24, ${flipsMax} flips), captions: ${[...captions].join(', ')}`);

  // home
  for (const r of ['living room', 'main bedroom', 'second bedroom', 'kitchen', 'balcony']) if (!rooms.has(r)) fail(`room not visited: ${r}`);
  step(`the couple visited the ${[...rooms].join(', ')}`);
  if (furnDecreased) fail('furniture count went down');
  if (furnMax < 19) fail(`the 2BHK was not fully furnished: ${furnMax}`);
  step(`moving day: the 2BHK went from empty to ${furnMax} furnished sets/decor items`);
  if (blocked > 0) fail(`a character stood inside furniture or a wall for ${blocked} frames: ${blockedWhere}`);
  if (minGap < 0.28) fail(`Dudu and Bubu overlapped: ${minGap.toFixed(2)} m (${gapInfo})`);
  if (maxHomeGap > 12) fail(`the couple drifted ${maxHomeGap.toFixed(1)} m apart`);
  step(`they never clip walls or furniture; closest approach ${minGap.toFixed(2)} m, never more than ${maxHomeGap.toFixed(1)} m apart`);
  if (maxJump > 0.45) fail(`camera jumped ${maxJump.toFixed(2)} m in one frame (${jumpAt})`);
  step(`largest camera movement in one frame: ${maxJump.toFixed(2)} m (${jumpAt})`);

  // completion and persistence
  const save = JSON.parse(h.storage.getItem('dudu-bubu-save-v1') ?? '{}') as Record<string, unknown>;
  if (save.scene4Complete !== true) fail(`save missing scene4Complete: ${JSON.stringify(save)}`);
  if (save.home !== '2bhk') fail(`the 2BHK must be the established home: ${String(save.home)}`);
  if (!overlayEnd && !opts.story) fail('the end card never appeared');
  if (hud().fade < 0.95) fail(`the scene should end faded out (fade ${hud().fade})`);
  if (!opts.story && game.snapshot().scene !== 4) fail('another scene started after Scene 4');
  step('the completion is saved (scene4Complete, home = 2bhk); the picture faded out and no other scene started');
  if (h.errors.length) fail(`console errors: ${h.errors.join(' | ')}`);
  step('no console errors');
  if (process.env.TIMELINE) console.log(lineTimes.join('\n'));
}
