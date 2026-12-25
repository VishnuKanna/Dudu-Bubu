import * as THREE from 'three';
import { Apartment, P } from './apartment';
import { easeInOut } from './camera';
import { Director } from './director';
import { SIT } from './apartment-poses';
import { lieDown, pullBlanket, sitAtChair, sitOnBed, standFromChair } from './furniture-moves';

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/**
 * Mission 1 - Scene 2: Our First Night at Home.
 * Resolves when the scene is complete (the completion banner is shown by the caller).
 */
export async function runScene2(d: Director, apt: Apartment): Promise<void> {
  const { dudu, bubu, audio } = d;
  const alive = () => d.isAlive();

  // ---------- Step 1: enter and explore ----------
  dudu.place(297.1, -3.1, 0, Math.PI / 2);
  bubu.place(296.4, -4.1, 0, Math.PI / 2);
  dudu.rig.setBackpack(true);
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'excited');
  d.camSet(v(304.8, 1.7, -0.9), v(299.4, 1.2, -3.5));
  void d.fade(0, 1.6);
  const camIn = d.camMove(v(305.4, 1.9, -5.8), v(300.6, 1.1, -2.9), 4.2);
  await d.wait(0.5);
  const duduIn = (async () => {
    await dudu.walkTo(301.9, -2.3, 2.0);
    dudu.lookAt = v(300.55, 0.9, -0.85);
    await d.wait(0.7);
    // take the backpack off and put it on the entry console
    dudu.poseOverride = 'reach';
    audio.footstep('wood', 0.6);
    await d.wait(0.7);
    dudu.rig.setBackpack(false);
    apt.backpackProp.visible = true;
    audio.plate();
    dudu.poseOverride = null;
    dudu.lookAt = null;
    await dudu.walkTo(303.0, -3.8, 1.9);
    dudu.poseOverride = 'look';
  })();
  const bubuIn = (async () => {
    await bubu.walkTo(302.4, -4.6, 2.6);
    await bubu.walkTo(304.6, -6.3, 2.8);
    bubu.poseOverride = 'cheer';
    await d.wait(0.9);
    bubu.poseOverride = null;
    await bubu.walkTo(307.0, -6.2, 2.8);
    await bubu.walkTo(305.4, -3.4, 2.6);
  })();
  await Promise.all([camIn, duduIn, bubuIn]);
  await d.wait(0.4);
  dudu.poseOverride = null;
  const camPos = v(306.4, 1.5, -3.3);
  await d.camMove(camPos, v(303.9, 1.3, -3.5), 1.4);
  dudu.lookAt = camPos.clone();
  bubu.lookAt = camPos.clone();
  await dudu.walkTo(302.9, -3.9, 1.6);
  await bubu.walkTo(304.4, -3.0, 1.6);
  await d.wait(0.7);
  bubu.poseOverride = 'cheer';
  d.fx.burst(v(304.4, 1.9, -3.0), 4);
  await d.say(bubu, "I can't believe this is our home!", 'excited');
  bubu.poseOverride = null;
  await d.say(dudu, "It's just the beginning of our little world.", 'happy');
  d.fx.burst(v(302.9, 1.9, -3.9), 4);
  dudu.lookAt = null;
  bubu.lookAt = null;
  await d.wait(0.3);

  d.hud.set({ letterbox: false, hud: true, controls: true, steps: 5 });
  d.initTrail();
  d.beginControl();
  d.objective("Objective: Let's get comfortable in our new home.", 'Explore the living room and dining area.', 0);
  await d.camFollow(1.8);
  if (!alive()) return;

  // ---------- Step 2: prepare for dinner ----------
  await d.wait(9);
  let resolveDinner: () => void = () => undefined;
  const dinnerReady = new Promise<void>((res) => (resolveDinner = res));
  let dinnerOn = true;
  const removeDinner = d.addInteractable({
    id: 'dinner',
    x: P.guideDining.x,
    z: P.guideDining.z,
    y: 0,
    radius: 2,
    zone: P.dineZone,
    label: 'E – Sit for Dinner',
    touch: 'Sit for Dinner',
    enabled: () => dinnerOn,
    run: () => {
      dinnerOn = false;
      resolveDinner();
    },
  });
  d.objective("Objective: Let's have dinner together.", 'Walk to the dining table.', 1);
  d.setGuide({ x: P.guideDining.x, z: P.guideDining.z, label: 'Dining table' });
  await dinnerReady;
  removeDinner();
  if (!alive()) return;
  d.endControl();
  d.setGuide(null);
  d.hud.set({ letterbox: true, subtitle: null });

  // ---------- Step 2b: sit down ----------
  void d.camMove(v(311.0, 1.6, -7.2), v(311.0, 0.95, -11.0), 2.4);
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  await Promise.all([sitAtChair(d, dudu, apt.chairs.dudu, P.chairW, -1, 0), sitAtChair(d, bubu, apt.chairs.bubu, P.chairE, 1, 0.5)]);
  audio.plate();
  d.fx.burst(v(311, 1.3, -11), 3);
  await d.wait(0.6);

  // ---------- Step 3: dinner together ----------
  dudu.poseOverride = 'sitChair';
  bubu.poseOverride = 'sitChair';
  await d.waitInteract('E – Start dinner together', 'Start dinner');
  dudu.poseOverride = 'eat';
  bubu.poseOverride = 'eat';
  const clinks = (async () => {
    for (let i = 0; i < 5 && alive(); i++) {
      await d.wait(0.55);
      audio.clink();
    }
  })();
  await d.wait(1.6);
  void d.camMove(v(311.9, 1.35, -8.3), v(312.1, 1.15, -11.0), 2.2);
  await d.say(bubu, 'The food tastes even better here.', 'excited');
  await d.say(dudu, "Because we're finally home.", 'happy');
  d.fx.burst(v(311.2, 1.5, -11), 4);
  await clinks;
  dudu.poseOverride = 'sitChair';
  bubu.poseOverride = 'sitChair';
  d.setExpr(bubu, 'shy');
  await d.waitInteract('E – Share another bite', 'Another bite');
  dudu.poseOverride = 'eat';
  bubu.poseOverride = 'eat';
  void d.camMove(v(310.1, 1.35, -8.3), v(309.9, 1.15, -11.0), 2.2);
  audio.clink();
  await d.wait(1.4);
  await d.say(bubu, 'I hope we have thousands of dinners like this.', 'shy');
  d.fx.burst(v(312.1, 1.6, -11), 4);
  await d.say(dudu, 'We will. Every little moment together.', 'love');
  d.fx.burst(v(309.9, 1.6, -11), 5);
  d.fx.burst(v(312.1, 1.6, -11), 5);
  void d.camMove(v(311.0, 1.7, -7.0), v(311.0, 1.0, -11.0), 2.0);
  await d.wait(2.0);
  dudu.poseOverride = 'sitChair';
  bubu.poseOverride = 'sitChair';
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  d.hud.set({ step: 2 });
  if (!alive()) return;

  // ---------- Step 4: stand up, clear the table, go to the bedroom ----------
  await Promise.all([standFromChair(d, dudu, apt.chairs.dudu, P.chairW, -1), standFromChair(d, bubu, apt.chairs.bubu, P.chairE, 1)]);
  await Promise.all([dudu.walkTo(310.3, -9.2, 1.8), bubu.walkTo(311.9, -9.2, 1.8)]);
  d.hud.set({ letterbox: false });
  d.initTrail();
  d.beginControl();
  let clearOn = true;
  let resolveClear: () => void = () => undefined;
  const clearDone = new Promise<void>((res) => (resolveClear = res));
  const removeClear = d.addInteractable({
    id: 'clear',
    x: P.guideDining.x,
    z: P.guideDining.z,
    y: 0,
    radius: 2,
    zone: P.dineZone,
    label: 'E – Clear the Table',
    touch: 'Clear the Table',
    enabled: () => clearOn,
    run: () => {
      clearOn = false;
      resolveClear();
    },
  });
  d.objective("Objective: Let's clear the table.", 'Press Interact at the table.', 2);
  await d.camFollow(1.2);
  await clearDone;
  removeClear();
  if (!alive()) return;
  d.endControl();
  await Promise.all([dudu.walkTo(310.4, -9.65, 1.8), bubu.walkTo(311.8, -9.65, 1.8)]);
  dudu.lookAt = v(310.4, 0.7, -11);
  bubu.lookAt = v(311.8, 0.7, -11);
  await d.wait(0.5);
  dudu.poseOverride = 'reach';
  bubu.poseOverride = 'reach';
  await d.wait(0.7);
  apt.tableware.visible = false;
  audio.plate();
  await d.wait(0.2);
  audio.clink();
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  dudu.lookAt = null;
  bubu.lookAt = null;
  d.fx.burst(v(311.1, 1.8, -9.65), 4);
  d.toast('Table cleared');
  d.setExpr(bubu, 'happy');
  await d.wait(0.8);

  let bedOn = true;
  let resolveBed: () => void = () => undefined;
  const bedPressed = new Promise<void>((res) => (resolveBed = res));
  const removeBed = d.addInteractable({
    id: 'bedroom',
    x: P.guideBedroom.x,
    z: P.guideBedroom.z,
    y: 0,
    radius: 2,
    zone: P.bedZone,
    label: 'E – Enter Bedroom',
    touch: 'Enter Bedroom',
    enabled: () => bedOn,
    run: () => {
      bedOn = false;
      resolveBed();
    },
  });
  d.initTrail();
  d.beginControl();
  d.objective("Objective: Let's get ready for bed.", null, 3);
  d.setGuide({ x: P.guideBedroom.x, z: P.guideBedroom.z, label: 'Bedroom' });
  await bedPressed;
  removeBed();
  if (!alive()) return;
  d.endControl();
  d.setGuide(null);

  // ---------- Step 5: enter the bedroom ----------
  d.hud.set({ letterbox: true, subtitle: null });
  audio.doorOpen();
  d.nav.setWallEnabled('bedDoor', false);
  void d.tween(1.3, (u) => (apt.bedroomDoor.rotation.y = -1.65 * easeInOut(u)));
  void d.camMove(v(310.6, 1.7, -3.4), v(314.3, 1.2, -5.8), 1.4);
  await dudu.walkTo(312.9, -5.8, 2.2);
  const duduWalk = (async () => {
    await dudu.walkTo(316.4, -5.7, 2.2);
    await dudu.walkTo(320.2, -6.0, 2.2);
    await dudu.walkTo(SIT.duduX, P.bedStandZ, 1.8);
  })();
  const bubuWalk = (async () => {
    await d.wait(0.7);
    await bubu.walkTo(313.0, -5.5, 2.4);
    await bubu.walkTo(316.6, -5.2, 2.4);
    await bubu.walkTo(321.0, -5.5, 2.4);
    await bubu.walkTo(SIT.bubuX, P.bedStandZ, 1.8);
  })();
  await d.camMove(v(317.4, 1.8, -2.8), v(315.4, 1.2, -5.6), 2.2);
  void d.camMove(v(319.6, 1.5, -3.2), v(321.9, 1.0, -7.2), 3.4);
  await Promise.all([duduWalk, bubuWalk]);

  // ---------- Step 6: the romantic moment ----------
  const faceCamera = v(322.0, 1.2, 20);
  dudu.lookAt = faceCamera;
  bubu.lookAt = faceCamera;
  await d.wait(0.9);
  dudu.lookAt = null;
  bubu.lookAt = null;
  dudu.heading = 0;
  bubu.heading = 0;
  await Promise.all([sitOnBed(d, dudu, 0, SIT.duduX), sitOnBed(d, bubu, 0.35, SIT.bubuX)]);
  d.setExpr(bubu, 'happy');
  d.setExpr(dudu, 'happy');
  // Dudu starts a little way off, then gently moves closer
  await d.wait(1.4);
  await d.wait(0.6);
  void d.camMove(v(321.5, 1.4, -4.6), v(322.15, 1.3, -7.8), 3.2);
  const dx1 = dudu.x;
  await d.tween(1.0, (u) => (dudu.x = dx1 + (SIT.duduKissX - dx1) * easeInOut(u)));
  dudu.poseOverride = 'kiss';
  bubu.poseOverride = 'cuddle';
  await d.wait(0.9);
  d.setExpr(dudu, 'content');
  d.setExpr(bubu, 'content');
  audio.softKiss();
  d.fx.burst(v(322.0, 1.9, -7.75), 6);
  await d.wait(2.2);
  d.fx.burst(v(322.1, 1.9, -7.75), 4);
  await d.say(bubu, 'This is all I ever wanted. A little home with you.', 'content');
  await d.say(dudu, "And I'll make every day special for us.", 'content');
  d.fx.burst(v(322.1, 1.9, -7.75), 6);
  await d.wait(1.0);
  d.hud.set({ step: 4 });

  // ---------- Step 7: go to sleep ----------
  dudu.poseOverride = 'sleep';
  bubu.poseOverride = 'sleep';
  audio.rustle();
  d.setExpr(dudu, 'content');
  d.setExpr(bubu, 'content');
  void d.camMove(v(320.6, 1.9, -5.4), v(322.2, 0.9, -8.6), 3.0);
  await Promise.all([lieDown(d, dudu, P.lie.duduZ, 0), lieDown(d, bubu, P.lie.bubuZ, 0.7)]);
  // pull the blanket up
  await pullBlanket(d, apt);
  d.fx.burst(v(322.9, 1.5, -8.6), 4);
  await d.wait(1.0);

  // final pull-away
  const lamps = apt.bedLamps;
  const lampBase = lamps.map((l) => l.intensity);
  void d.tween(6, (u) => lamps.forEach((l, i) => (l.intensity = (lampBase[i] ?? 0) * (1 - 0.45 * u))));
  const p0 = v(320.6, 1.9, -5.4);
  const l0 = v(322.2, 0.9, -8.6);
  const p1 = v(315.6, 2.7, -2.0);
  const l1 = v(321.8, 0.9, -8.4);
  let burstAt = 0;
  const pull = d.tween(9, (u) => {
    const e = easeInOut(u);
    d.camSet(new THREE.Vector3().lerpVectors(p0, p1, e), new THREE.Vector3().lerpVectors(l0, l1, e));
    if (u > burstAt) {
      d.fx.burst(v(322.4 + (Math.random() - 0.5) * 0.5, 1.4, -8.6 + (Math.random() - 0.5) * 0.8), 1);
      burstAt += 0.18;
    }
  });
  await d.wait(6.0);
  const fadeOut = d.fade(1, 2.6);
  await Promise.all([pull, fadeOut]);
}
