import * as THREE from 'three';
import { Actor } from './actors';
import { Apartment, makeCup, P, setTea } from './apartment';
import { SIT } from './apartment-poses';
import { easeInOut } from './camera';
import { Director } from './director';
import { lieDown, pullBlanket, sitAtChair, sitOnBed, standFromChair } from './furniture-moves';
import { Look, LOOKS, mixLook } from './timeofday';

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

type Zone = { x0: number; x1: number; z0: number; z1: number };

/** Adds a one-shot interaction zone and resolves when the player uses it. */
function interactAt(d: Director, id: string, label: string, touch: string, zone: Zone): Promise<void> {
  return new Promise<void>((resolve) => {
    let remove: () => void = () => undefined;
    remove = d.addInteractable({
      id,
      x: (zone.x0 + zone.x1) / 2,
      z: (zone.z0 + zone.z1) / 2,
      y: 0,
      radius: 2,
      zone,
      label,
      touch,
      enabled: () => true,
      run: () => {
        remove();
        resolve();
      },
    });
  });
}

/**
 * Mission 1 - Scene 3: A Day Together.
 * Morning wake-up (cinematic) -> tea and breakfast (playable) -> breakfast together -> playtime montage (cinematic)
 * -> evening dinner (cinematic) -> night (cinematic).
 */
export async function runScene3(d: Director, apt: Apartment): Promise<void> {
  const { dudu, bubu, audio, nav } = d;
  const alive = () => d.isAlive();
  const kitchen = apt.kitchen;

  const setLook = (l: Look): void => {
    apt.setLook(l);
    d.setAmbient(l.hemi);
  };
  const fadeLook = (from: Look, to: Look, dur: number): Promise<void> => d.tween(dur, (u) => setLook(mixLook(from, to, easeInOut(u))));
  const burst = (x: number, y: number, z: number, n: number) => d.fx.burst(v(x, y, z), n);

  // ---------- state at the end of Scene 2: both in bed, blanket on, door open, table cleared ----------
  apt.prepareForScene3(nav);
  for (const a of [dudu, bubu]) {
    a.goal = null;
    a.lookAt = null;
    a.external = false;
  }
  dudu.rig.setBackpack(false);
  dudu.place(P.lie.x, P.lie.duduZ, P.mattressTop, -Math.PI / 2);
  bubu.place(P.lie.x, P.lie.bubuZ, P.mattressTop, -Math.PI / 2);
  dudu.poseOverride = 'sleep';
  bubu.poseOverride = 'sleep';
  dudu.rig.settle('sleep');
  bubu.rig.settle('sleep');
  d.setExpr(dudu, 'content');
  d.setExpr(bubu, 'content');
  setLook(LOOKS.night);
  d.hud.set({ letterbox: true, hud: false, controls: false });

  // ================= PART 1: morning wake-up =================
  d.camSet(v(319.2, 1.9, -5.3), v(322.2, 0.8, -8.6));
  void d.fade(0, 2.0);
  void fadeLook(LOOKS.night, LOOKS.morning, 9);
  audio.setNight(0.5);
  void d.camMove(v(320.4, 1.75, -5.6), v(322.2, 0.8, -8.6), 7);
  await d.wait(3.2);
  audio.setNight(0);
  audio.setBirds(0.9);
  await d.wait(1.0);
  // Dudu stirs and opens his eyes, then turns to Bubu
  d.setExpr(dudu, 'neutral');
  await d.wait(0.9);
  dudu.rig.setHeadTurn(0.8);
  d.setExpr(dudu, 'happy');
  await d.wait(1.0);
  bubu.rig.setHeadTurn(-0.8);
  d.setExpr(bubu, 'happy');
  burst(322.3, 1.4, -8.6, 2);
  await d.wait(0.5);
  void d.camMove(v(320.9, 1.55, -5.9), v(322.3, 0.85, -8.6), 3.5);
  await d.say(bubu, 'Good morning, Dudu.', 'happy');
  await d.say(dudu, 'Good morning, sleepyhead.', 'happy');
  void d.camMove(v(321.4, 1.9, -5.7), v(322.3, 0.9, -8.6), 4);
  await d.say(bubu, 'I could stay like this forever.', 'shy');
  await d.say(dudu, "Then let's make today a beautiful day.", 'happy');
  burst(322.2, 1.3, -9.0, 3);
  // Dudu sits up on the north edge of the bed, then gets out
  dudu.rig.setHeadTurn(0);
  bubu.rig.setHeadTurn(-0.5);
  dudu.poseOverride = 'sitEdge';
  d.setExpr(dudu, 'happy');
  audio.rustle();
  const dx0 = dudu.x;
  const dz0 = dudu.z;
  await d.tween(1.8, (u) => {
    const e = easeInOut(u);
    dudu.x = dx0 + (321.35 - dx0) * e;
    dudu.z = dz0 + (-9.45 - dz0) * e;
    dudu.heading = -Math.PI / 2 - (Math.PI / 2) * e;
  });
  await d.wait(0.5);
  dudu.poseOverride = null;
  await d.tween(0.9, (u) => {
    const e = easeInOut(u);
    dudu.y = P.mattressTop * (1 - e);
    dudu.z = -9.45 + -0.9 * e;
  });
  dudu.y = 0;
  if (!alive()) return;

  // ================= PART 2: tea and breakfast (playable) =================
  d.hud.set({ letterbox: false, hud: true, controls: true, steps: 6 });
  d.initTrail();
  d.beginControl();
  d.setCompanionFollow(false); // Bubu stays in bed for now
  d.objective("Objective: Let's prepare breakfast for Bubu.", 'Head to the kitchen.', 0);
  d.setGuide({ x: P.kettleStand.x, z: P.kettleStand.z + 0.3, label: 'Kitchen' });
  await d.camFollow(1.8);

  // -- tea --
  await interactAt(d, 'tea', 'E – Prepare Tea', 'Prepare Tea', P.teaZone);
  d.endControl();
  d.setGuide(null);
  await dudu.walkTo(P.kettleStand.x, P.kettleStand.z, 1.9);
  dudu.lookAt = v(302.6, 0.9, -13.55);
  await d.wait(0.5);
  dudu.poseOverride = 'reach';
  await d.wait(0.5);
  kitchen.setBoiling(true);
  audio.kettle(2.6);
  dudu.poseOverride = null;
  await d.wait(2.7);
  dudu.poseOverride = 'reach';
  audio.pour(1.6);
  const kettle = kitchen.kettle;
  const cups = kitchen.cupsCounter.children;
  void d.wait(0.5).then(() => cups[0] && setTea(cups[0], true));
  void d.wait(1.1).then(() => cups[1] && setTea(cups[1], true));
  await d.tween(1.6, (u) => (kettle.rotation.z = Math.sin(u * Math.PI) * 0.55));
  kettle.rotation.z = 0;
  kitchen.setBoiling(false);
  dudu.poseOverride = null;
  dudu.lookAt = null;
  d.toast('Tea is ready');
  d.fx.burst(v(302.2, 1.6, -13.2), 2);
  d.beginControl();
  d.setCompanionFollow(false);
  d.objective('Objective: Pick up the tea cups.', null, 1);

  // -- pick up the cups --
  await interactAt(d, 'cups', 'E – Pick up Cups', 'Pick up Cups', P.teaZone);
  d.endControl();
  await dudu.walkTo(P.kettleStand.x - 0.45, P.kettleStand.z, 1.8);
  dudu.lookAt = v(301.7, 0.9, -13.5);
  await d.wait(0.4);
  dudu.poseOverride = 'reach';
  await d.wait(0.6);
  kitchen.cupsCounter.visible = false;
  const trayCups = kitchen.trayCups;
  dudu.rig.root.add(trayCups);
  trayCups.position.set(0, 0.95, 0.62);
  trayCups.scale.setScalar(1.25);
  trayCups.visible = true;
  audio.plate();
  dudu.lookAt = null;
  dudu.poseOverride = 'push'; // arms held out in front, carrying the tray
  d.beginControl();
  d.setCompanionFollow(false);
  d.objective('Objective: Take the tea to the dining table.', null, 1);
  d.setGuide({ x: P.guideDining.x, z: P.guideDining.z, label: 'Dining table' });

  // -- place the cups --
  await interactAt(d, 'placeCups', 'E – Place Cups', 'Place Cups', P.dineZone);
  d.endControl();
  d.setGuide(null);
  await dudu.walkTo(P.guideDining.x, -9.75, 1.8);
  dudu.lookAt = v(P.tableC.x, 0.7, P.tableC.z);
  await d.wait(0.5);
  await d.tween(0.6, (u) => trayCups.position.set(0, 0.95 - 0.2 * u, 0.62 + 0.08 * u));
  dudu.rig.root.remove(trayCups);
  trayCups.visible = false;
  kitchen.cupsTable.visible = true;
  audio.plate();
  dudu.poseOverride = null;
  dudu.lookAt = null;
  d.fx.burst(v(P.tableC.x, 1.3, -10.6), 2);
  d.beginControl();
  d.setCompanionFollow(false);
  d.objective("Objective: Let's prepare breakfast.", null, 2);
  d.setGuide({ x: P.stoveStand.x, z: P.stoveStand.z + 0.3, label: 'Stove' });

  // -- prepare breakfast --
  await interactAt(d, 'breakfast', 'E – Prepare Breakfast', 'Prepare Breakfast', P.stoveZone);
  d.endControl();
  d.setGuide(null);
  await dudu.walkTo(P.stoveStand.x, P.stoveStand.z, 1.9);
  dudu.lookAt = v(305.0, 0.9, -13.6);
  await d.wait(0.5);
  dudu.poseOverride = 'reach';
  kitchen.eggs.visible = true;
  audio.sizzle(2.6);
  await d.wait(2.6);
  kitchen.toast.visible = true;
  kitchen.toast.position.y = 1.1;
  audio.toastPop();
  await d.tween(0.35, (u) => (kitchen.toast.position.y = 1.1 + 0.16 * u));
  await d.wait(0.7);
  kitchen.eggs.visible = false;
  kitchen.toast.visible = false;
  kitchen.plateCounter.visible = true;
  audio.plate();
  d.toast('Breakfast is ready');
  await d.wait(0.9);
  // pick up the plates
  kitchen.plateCounter.visible = false;
  const trayPlates = kitchen.trayPlates;
  dudu.rig.root.add(trayPlates);
  trayPlates.position.set(0, 0.95, 0.62);
  trayPlates.scale.setScalar(1.2);
  trayPlates.visible = true;
  dudu.lookAt = null;
  dudu.poseOverride = 'push';
  d.beginControl();
  d.setCompanionFollow(false);
  d.objective('Objective: Serve the breakfast at the table.', null, 3);
  d.setGuide({ x: P.guideDining.x, z: P.guideDining.z, label: 'Dining table' });

  // -- serve breakfast --
  await interactAt(d, 'serve', 'E – Serve Breakfast', 'Serve Breakfast', P.dineZone);
  d.endControl();
  d.setGuide(null);
  await dudu.walkTo(P.guideDining.x, -9.75, 1.8);
  dudu.lookAt = v(P.tableC.x, 0.7, P.tableC.z);
  await d.wait(0.5);
  await d.tween(0.6, (u) => trayPlates.position.set(0, 0.95 - 0.2 * u, 0.62 + 0.08 * u));
  dudu.rig.root.remove(trayPlates);
  trayPlates.visible = false;
  kitchen.plateTable.visible = true;
  audio.plate();
  dudu.poseOverride = null;
  dudu.lookAt = null;
  d.fx.burst(v(P.tableC.x, 1.3, -10.6), 3);
  d.hud.set({ step: 4, subtitle: null });
  if (!alive()) return;

  // ================= PART 3: breakfast together =================
  d.hud.set({ letterbox: true });
  dudu.lookAt = v(314.15, 0.9, -5.8);
  d.hud.set({ hud: false });
  // Bubu sits up in bed, stretches and gets out
  void d.camMove(v(319.4, 1.7, -4.2), v(322.0, 0.9, -8.3), 2.4);
  await d.wait(1.0);
  bubu.rig.setHeadTurn(0);
  bubu.poseOverride = 'sitEdge';
  d.setExpr(bubu, 'happy');
  audio.rustle();
  const bx0 = bubu.x;
  const bz0 = bubu.z;
  await d.tween(1.8, (u) => {
    const e = easeInOut(u);
    bubu.x = bx0 + (322.2 - bx0) * e;
    bubu.z = bz0 + (P.bedSitZ - bz0) * e;
    bubu.heading = -Math.PI / 2 + (Math.PI / 2) * e;
  });
  bubu.poseOverride = 'look';
  d.setExpr(bubu, 'excited');
  burst(322.2, 1.8, -7.75, 2);
  await d.wait(1.2);
  bubu.poseOverride = null;
  await d.tween(0.9, (u) => {
    const e = easeInOut(u);
    bubu.y = P.mattressTop * (1 - e);
    bubu.z = P.bedSitZ + (P.bedStandZ - P.bedSitZ) * e;
  });
  bubu.y = 0;
  void d.camMove(v(311.0, 1.7, -6.6), v(311.0, 0.95, -10.8), 4.5);
  const bubuWalk = (async () => {
    await bubu.walkTo(320.0, -6.2, 2.2);
    await bubu.walkTo(316.4, -5.7, 2.4);
    await bubu.walkTo(313.2, -5.8, 2.4);
  })();
  await bubuWalk;
  dudu.lookAt = null;
  const duduSits = sitAtChair(d, dudu, apt.chairs.dudu, P.chairW, -1, 0);
  const bubuSits = sitAtChair(d, bubu, apt.chairs.bubu, P.chairE, 1, 0.3, [[311.7, -8.2]]);
  await Promise.all([duduSits, bubuSits]);
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  await d.wait(0.4);

  // tea cups travel to their hands while they drink
  const duduCup = makeCup(true);
  const bubuCup = makeCup(true);
  for (const [a, c] of [[dudu, duduCup], [bubu, bubuCup]] as Array<[Actor, THREE.Group]>) {
    c.scale.setScalar(1.3);
    c.position.set(0, 0.02, 0.05);
    c.visible = false;
    a.rig.carry.add(c);
  }
  const tableCups = kitchen.cupsTable.children;
  const drinking = (on: boolean): void => {
    duduCup.visible = on;
    bubuCup.visible = on;
    if (tableCups[0]) tableCups[0].visible = !on;
    if (tableCups[1]) tableCups[1].visible = !on;
  };
  const both = (mode: 'sitChair' | 'eat' | 'drink'): void => {
    dudu.poseOverride = mode;
    bubu.poseOverride = mode;
    drinking(mode === 'drink');
  };
  both('eat');
  audio.clink();
  void d.camMove(v(311.0, 1.55, -7.3), v(311.0, 0.95, -11.0), 3);
  await d.wait(1.6);
  await d.say(bubu, 'You made breakfast for me?', 'surprised');
  both('sitChair');
  await d.say(dudu, 'Of course. You deserve the best.', 'happy');
  both('drink');
  d.setExpr(bubu, 'shy');
  burst(312.1, 1.6, -11, 2);
  void d.camMove(v(312.0, 1.3, -8.4), v(312.0, 1.15, -11.0), 2.6);
  await d.wait(2.2);
  both('eat');
  await d.say(bubu, "You're the sweetest.", 'shy');
  both('sitChair');
  void d.camMove(v(310.2, 1.3, -8.4), v(309.9, 1.15, -11.0), 2.6);
  await d.say(dudu, 'Only for you.', 'love');
  burst(309.9, 1.6, -11, 3);
  burst(312.1, 1.6, -11, 3);
  both('drink');
  await d.wait(2.2);
  both('sitChair');
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  d.hud.set({ hud: true });
  await d.waitInteract('E – Continue', 'Continue');
  drinking(false);
  d.hud.set({ step: 5, hud: false, controls: false });
  if (!alive()) return;

  // ================= PART 4: playtime cinematic (no input) =================
  audio.setPlayful(true);
  void fadeLook(LOOKS.morning, LOOKS.day, 14);
  void d.camMove(v(311.0, 1.8, -6.8), v(311.0, 0.95, -10.4), 1.4);
  await Promise.all([standFromChair(d, dudu, apt.chairs.dudu, P.chairW, -1), standFromChair(d, bubu, apt.chairs.bubu, P.chairE, 1)]);
  kitchen.plateTable.visible = false;
  kitchen.cupsTable.visible = false;
  // 1. walking into the living room, side by side
  void d.camMove(v(309.6, 1.9, -8.3), v(306.6, 1.0, -5.2), 3.4);
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'excited');
  const walkIn = Promise.all([
    (async () => {
      await dudu.walkTo(308.0, -7.4, 2.0);
      await dudu.walkTo(305.2, -4.4, 2.0);
    })(),
    (async () => {
      await bubu.walkTo(309.4, -7.8, 2.0);
      await bubu.walkTo(306.4, -5.6, 2.0);
      await bubu.walkTo(304.2, -6.0, 2.0);
    })(),
  ]);
  await walkIn;
  // Dudu looks out of the window while Bubu sneaks up on him
  dudu.lookAt = v(305.2, 1.0, 5);
  void d.camMove(v(302.8, 1.45, -7.0), v(305.0, 1.1, -4.6), 3.0);
  await d.wait(0.6);
  await bubu.walkTo(304.6, -5.4, 1.0);
  bubu.poseOverride = 'reach';
  d.setExpr(bubu, 'excited');
  await d.wait(0.8);
  // 3. Dudu is startled, turns around and teases her
  bubu.poseOverride = null;
  dudu.lookAt = v(304.6, 1.0, -5.4);
  d.setExpr(dudu, 'surprised');
  await d.wait(0.7);
  dudu.lookAt = v(304.6, 1.0, -5.4);
  dudu.poseOverride = 'tease';
  d.setExpr(dudu, 'excited');
  bubu.lookAt = v(305.2, 1.0, -4.4);
  bubu.poseOverride = 'pout';
  d.setExpr(bubu, 'shy');
  await d.wait(2.0);
  // 4. both laugh
  dudu.poseOverride = 'cheer';
  bubu.poseOverride = 'cheer';
  d.setExpr(dudu, 'excited');
  d.setExpr(bubu, 'excited');
  audio.giggle();
  burst(304.9, 1.9, -4.9, 2);
  await d.wait(1.4);
  audio.giggle();
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  dudu.lookAt = null;
  bubu.lookAt = null;
  // 5. the chase around the living room
  const A: [number, number] = [305.6, -4.7];
  const B: [number, number] = [308.5, -4.7];
  const C: [number, number] = [308.5, -1.2];
  const D: [number, number] = [305.6, -1.2];
  void d.camMove(v(303.6, 2.8, -7.4), v(307.0, 0.7, -3.0), 1.6);
  d.setExpr(dudu, 'excited');
  d.setExpr(bubu, 'excited');
  dudu.rig.running = true;
  bubu.rig.running = true;
  const SPEED = 3.4;
  const loop = [B, C, D, A, B, C, D, A, B];
  const duduRun = (async () => {
    for (const [x, z] of loop) await dudu.walkTo(x, z, SPEED);
  })();
  const bubuRun = (async () => {
    await d.wait(0.45);
    // she stops a body-length short of Dudu (his last waypoint) so they never overlap
    for (const [x, z] of loop.slice(0, -1)) await bubu.walkTo(x, z, SPEED + 0.05);
    await bubu.walkTo(307.3, -4.7, SPEED);
  })();
  void d.camMove(v(309.9, 2.9, -7.2), v(307.0, 0.7, -3.0), 5.5);
  void (async () => {
    for (let i = 0; i < 3 && alive(); i++) {
      await d.wait(2.2);
      audio.giggle();
      burst(307.0, 1.9, -3.0, 1);
    }
  })();
  await duduRun;
  dudu.rig.running = false;
  dudu.poseOverride = 'cheer';
  await bubuRun;
  bubu.rig.running = false;
  bubu.poseOverride = 'cheer';
  audio.giggle();
  await d.wait(1.2);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  // 6. sit together on the sofa
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  void d.camMove(v(305.0, 1.35, -2.6), v(309.2, 1.0, -2.6), 3.0);
  const sofa = P.sofa;
  const sofaWalk = Promise.all([
    (async () => {
      await d.wait(1.7); // Bubu passes first to take the south seat
      await dudu.walkTo(sofa.standX, sofa.duduZ, 1.5);
    })(),
    (async () => {
      await bubu.walkTo(308.5, -3.9, 1.5);
      await bubu.walkTo(sofa.standX, sofa.bubuZ, 1.5);
    })(),
  ]);
  await sofaWalk;
  dudu.lookAt = v(300, 0.9, sofa.duduZ);
  bubu.lookAt = v(300, 0.9, sofa.bubuZ);
  await d.wait(0.7);
  dudu.lookAt = null;
  bubu.lookAt = null;
  dudu.heading = -Math.PI / 2;
  bubu.heading = -Math.PI / 2;
  audio.setPlayful(false);
  const sitSofa = async (a: Actor, delay: number) => {
    await d.wait(delay);
    a.poseOverride = 'sitChair';
    audio.rustle();
    const x0 = a.x;
    await d.tween(0.9, (u) => {
      const e = easeInOut(u);
      a.x = x0 + (sofa.seatX - x0) * e;
      a.y = sofa.top * e;
    });
  };
  await Promise.all([sitSofa(dudu, 0), sitSofa(bubu, 0.3)]);
  await d.wait(1.2);
  // 7. Bubu leans against Dudu
  void d.camMove(v(306.4, 1.2, -2.6), v(309.8, 1.0, -2.6), 4.0);
  const bz1 = bubu.z;
  const bz2 = sofa.duduZ + 1.15;
  await d.tween(1.0, (u) => (bubu.z = bz1 + (bz2 - bz1) * easeInOut(u)));
  dudu.poseOverride = 'hug';
  bubu.poseOverride = 'cuddle';
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'content');
  burst(309.8, 1.7, -2.6, 2);
  await d.wait(1.6);
  await d.say(bubu, 'I love spending time with you.', 'content');
  d.setExpr(dudu, 'love');
  await d.say(dudu, 'Every day with you is my favourite day.', 'love');
  burst(309.8, 1.7, -2.6, 3);
  // 9. smiling at each other
  d.setExpr(bubu, 'happy');
  d.setExpr(dudu, 'happy');
  await d.wait(2.2);
  if (!alive()) return;

  // ================= PART 5: evening dinner (cinematic) =================
  const dusk = fadeLook(LOOKS.day, LOOKS.evening, 8);
  void d.camMove(v(307.0, 1.9, -5.4), v(309.2, 1.0, -2.6), 2.2);
  const standSofa = async (a: Actor, delay: number) => {
    await d.wait(delay);
    a.poseOverride = null;
    const x0 = a.x;
    await d.tween(0.8, (u) => {
      const e = easeInOut(u);
      a.x = x0 + (sofa.standX - x0) * e;
      a.y = sofa.top * (1 - e);
    });
    a.y = 0;
  };
  await Promise.all([standSofa(dudu, 0), standSofa(bubu, 0.25)]);
  audio.setBirds(0.2);
  void d.camMove(v(308.2, 1.9, -6.0), v(310.6, 1.0, -9.6), 4.5);
  const toTable = Promise.all([
    sitAtChair(d, dudu, apt.chairs.dudu, P.chairW, -1, 0, [[308.3, -6.7]]),
    sitAtChair(d, bubu, apt.chairs.bubu, P.chairE, 1, 1.0, [[308.4, -4.2], [308.4, -6.9]]),
  ]);
  void d.wait(2.2).then(() => audio.lightSwitch());
  void d.wait(4.0).then(() => audio.lightSwitch());
  await toTable;
  await dusk;
  audio.setBirds(0);
  audio.setNight(0.3);
  // food is served
  apt.tableware.visible = true;
  audio.plate();
  burst(311, 1.4, -11, 2);
  void d.camMove(v(311.0, 1.6, -7.3), v(311.0, 0.95, -11.0), 2.8);
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'excited');
  await d.wait(1.2);
  dudu.poseOverride = 'eat';
  bubu.poseOverride = 'eat';
  const dinnerClinks = (async () => {
    for (let i = 0; i < 4 && alive(); i++) {
      await d.wait(0.6);
      audio.clink();
    }
  })();
  await d.wait(1.8);
  void d.camMove(v(312.0, 1.3, -8.4), v(312.0, 1.15, -11.0), 3.0);
  await d.say(bubu, 'Today was so beautiful.', 'content');
  dudu.poseOverride = 'sitChair';
  bubu.poseOverride = 'sitChair';
  await d.say(dudu, 'Every day will be beautiful with you.', 'happy');
  await dinnerClinks;
  dudu.poseOverride = 'eat';
  bubu.poseOverride = 'eat';
  void d.camMove(v(310.1, 1.3, -8.4), v(309.9, 1.15, -11.0), 3.0);
  await d.wait(1.6);
  await d.say(bubu, 'I love our little home.', 'shy');
  dudu.poseOverride = 'sitChair';
  bubu.poseOverride = 'sitChair';
  await d.say(dudu, 'And I love our little world.', 'love');
  // a cheers with their glasses: the cute affectionate moment
  dudu.poseOverride = 'toast';
  bubu.poseOverride = 'toast';
  d.setExpr(bubu, 'love');
  audio.clink();
  burst(311.0, 1.7, -11, 4);
  void d.camMove(v(311.0, 1.45, -7.9), v(311.0, 1.1, -11.0), 3.2);
  await d.wait(3.2);
  dudu.poseOverride = 'sitChair';
  bubu.poseOverride = 'sitChair';
  if (!alive()) return;

  // ================= PART 6: night and sleeping (cinematic) =================
  void fadeLook(LOOKS.evening, LOOKS.night, 7);
  audio.setNight(0.8);
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  void d.camMove(v(311.5, 1.9, -6.8), v(312.0, 1.0, -9.6), 1.6);
  await Promise.all([standFromChair(d, dudu, apt.chairs.dudu, P.chairW, -1), standFromChair(d, bubu, apt.chairs.bubu, P.chairE, 1)]);
  audio.lightSwitch();
  void d.camMove(v(310.6, 1.7, -3.4), v(314.0, 1.2, -6.0), 2.6);
  const duduWalk = (async () => {
    await dudu.walkTo(311.8, -7.3, 1.9);
    await dudu.walkTo(313.3, -5.8, 1.9);
    await dudu.walkTo(316.4, -5.7, 1.9);
    await dudu.walkTo(320.2, -6.0, 1.9);
    await dudu.walkTo(SIT.duduX, P.bedStandZ, 1.6);
  })();
  const bubuWalk2 = (async () => {
    await d.wait(1.0);
    await bubu.walkTo(312.2, -7.4, 1.9);
    await bubu.walkTo(313.3, -5.8, 1.9);
    await bubu.walkTo(316.6, -5.7, 1.9);
    await bubu.walkTo(321.0, -5.7, 1.9);
    await bubu.walkTo(SIT.bubuX, P.bedStandZ, 1.6);
  })();
  await d.wait(1.8);
  await d.camMove(v(317.4, 1.8, -2.8), v(315.4, 1.2, -5.6), 2.4);
  void d.camMove(v(319.6, 1.5, -3.2), v(321.9, 1.0, -7.2), 4.0);
  await Promise.all([duduWalk, bubuWalk2]);
  // getting ready for bed: a big sleepy stretch
  dudu.poseOverride = 'look';
  bubu.poseOverride = 'cheer';
  audio.rustle();
  await d.wait(1.3);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  const faceCamera = v(322.0, 1.2, 20);
  dudu.lookAt = faceCamera;
  bubu.lookAt = faceCamera;
  await d.wait(0.9);
  dudu.lookAt = null;
  bubu.lookAt = null;
  dudu.heading = 0;
  bubu.heading = 0;
  await Promise.all([sitOnBed(d, dudu, 0, SIT.duduX), sitOnBed(d, bubu, 0.35, SIT.bubuX)]);
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  await d.wait(1.2);
  // Bubu moves close, Dudu hugs her
  void d.camMove(v(321.3, 1.4, -4.7), v(321.8, 1.25, -7.8), 4.5);
  const bx = bubu.x;
  const bxEnd = dudu.x + 1.15;
  await d.tween(1.1, (u) => (bubu.x = bx + (bxEnd - bx) * easeInOut(u)));
  dudu.poseOverride = 'hug';
  bubu.poseOverride = 'cuddle';
  d.setExpr(bubu, 'content');
  d.setExpr(dudu, 'happy');
  burst(321.8, 1.9, -7.75, 3);
  await d.wait(3.2);
  // both get into bed and settle down
  dudu.poseOverride = 'sleep';
  bubu.poseOverride = 'sleep';
  d.setExpr(dudu, 'content');
  d.setExpr(bubu, 'content');
  audio.rustle();
  void d.camMove(v(320.6, 1.9, -5.4), v(322.2, 0.9, -8.6), 3.0);
  await Promise.all([lieDown(d, dudu, P.lie.duduZ, 0), lieDown(d, bubu, P.lie.bubuZ, 0.7)]);
  await pullBlanket(d, apt);
  dudu.rig.setHeadTurn(0.7);
  bubu.rig.setHeadTurn(-0.7);
  burst(322.6, 1.4, -8.6, 2);
  await d.wait(1.4);
  // final shot: a slow push in towards the two sleeping bears, fairy lights glowing behind them
  const lamps = apt.bedLamps;
  const lampBase = lamps.map((l) => l.intensity);
  void d.tween(8, (u) => lamps.forEach((l, i) => (l.intensity = (lampBase[i] ?? 0) * (1 - 0.4 * u))));
  // Pull back to a wide view of the bedroom (continuing from the last shot, no cut), then drift slowly in
  await d.camMove(v(316.0, 2.6, -3.8), v(322.2, 1.0, -8.6), 2.6);
  const finalShot = d.camMove(v(319.9, 1.55, -6.1), v(322.4, 0.95, -8.7), 10);
  void (async () => {
    for (let i = 0; i < 30 && alive(); i++) {
      await d.wait(0.33);
      burst(322.4 + (Math.random() - 0.5) * 0.5, 1.4, -8.6 + (Math.random() - 0.5) * 0.8, 1);
    }
  })();
  await d.wait(7.0);
  const out = d.fade(1, 2.8);
  await Promise.all([finalShot, out]);
}
