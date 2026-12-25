// Shared Scene 3 playthrough: used by the direct-start test and by the Scene 2 -> Scene 3 chain.
import * as THREE from 'three';
import { createApartment, P } from '../src/game/apartment';
import type { Harness } from './scene2-play';
import { buildNav } from '../src/game/layout';

/** Bounding box of the visible meshes only (a hidden backpack must not count). */
const box = (o: THREE.Object3D): THREE.Box3 => {
  const b = new THREE.Box3();
  o.updateWorldMatrix(true, true);
  o.traverseVisible((c) => {
    if ((c as THREE.Mesh).isMesh) b.union(new THREE.Box3().setFromObject(c, true));
  });
  return b;
};

const LINES = [
  'Good morning, Dudu.',
  'Good morning, sleepyhead.',
  'I could stay like this forever.',
  "Then let's make today a beautiful day.",
  'You made breakfast for me?',
  'Of course. You deserve the best.',
  "You're the sweetest.",
  'Only for you.',
  'I love spending time with you.',
  'Every day with you is my favourite day.',
  'Today was so beautiful.',
  'Every day will be beautiful with you.',
  'I love our little home.',
  'And I love our little world.',
];

export async function playScene3(h: Harness): Promise<void> {
  const { game, step } = h;
  const fail = (m: string): never => {
    throw new Error(m);
  };
  const hud = () => game.hud.get();
  const nav = buildNav();
  createApartment(new THREE.Scene(), nav);
  nav.setWallEnabled('bedDoor', false); // Scene 3 starts with the bedroom door already open

  const lines = new Set<string>();
  const modes = new Set<string>();
  const looks: Array<{ sun: number; lamps: number; stars: number; fairy: number }> = [];
  let minGap = 99;
  let minInfo = '';
  let maxJump = 0;
  let jumpAt = '';
  let lastCam: THREE.Vector3 | null = null;
  let camFrames = 0;
  let blockedFrames = 0;
  let blockedWhere = '';
  const corners = new Set<string>();
  let bubuMovedWhileKitchen = 0;
  h.onFrame(() => {
    const b = h.overlay.querySelector('.bubble.show .bubble-text');
    if (b?.textContent) lines.add(b.textContent);
    const s = game.snapshot();
    if (s.scene !== 3) return;
    const camNow = game.cameraPosition;
    if (lastCam && ++camFrames > 3) {
      const jump = camNow.distanceTo(lastCam);
      if (jump > maxJump) {
        maxJump = jump;
        jumpAt = `Dudu at ${s.x.toFixed(1)},${s.z.toFixed(1)} mode ${game.rigs.dudu.mode}`;
      }
    }
    lastCam = camNow;
    const { dudu, bubu } = game.rigs;
    modes.add(`dudu:${dudu.mode}`);
    modes.add(`bubu:${bubu.mode}`);
    const apt = game.apartmentRef;
    if (apt) {
      const l = apt.getLook();
      looks.push({ sun: l.sun, lamps: l.lamps, stars: l.stars, fairy: l.fairy });
    }
    const gapNow = Math.hypot(s.x - s.bubu.x, s.z - s.bubu.z);
    if (gapNow < minGap) {
      minGap = gapNow;
      minInfo = `Dudu ${s.x.toFixed(2)},${s.y.toFixed(2)},${s.z.toFixed(2)} ${dudu.mode} / Bubu ${s.bubu.x.toFixed(2)},${s.bubu.y.toFixed(2)},${s.bubu.z.toFixed(2)} ${bubu.mode}`;
    }
    if (s.y < 0.05 && nav.blocked(s.x, s.z, 0, 0.28)) {
      blockedFrames++;
      blockedWhere ||= `Dudu at ${s.x.toFixed(2)},${s.z.toFixed(2)}`;
    }
    if (s.bubu.y < 0.05 && nav.blocked(s.bubu.x, s.bubu.z, 0, 0.28)) {
      blockedFrames++;
      blockedWhere ||= `Bubu at ${s.bubu.x.toFixed(2)},${s.bubu.z.toFixed(2)}`;
    }
    for (const [name, cx, cz] of [['A', 305.6, -4.7], ['B', 308.5, -4.7], ['C', 308.5, -1.2], ['D', 305.6, -1.2]] as Array<[string, number, number]>) {
      if (Math.hypot(s.x - cx, s.z - cz) < 0.35 && s.bubu.y < 0.05) corners.add(name);
    }
    void bubuMovedWhileKitchen;
  });

  // ---- 1-3. Scene 3 loads, the morning cinematic plays and Dudu becomes controllable ----
  await h.until('Scene 3 morning cinematic', () => game.snapshot().scene === 3 && game.snapshot().controls, 150);
  const apt = game.apartmentRef;
  if (!apt) return fail('apartment missing');
  if (hud().mission !== 'MISSION 1 – A DAY TOGETHER') fail(`mission title wrong: ${hud().mission}`);
  for (const l of LINES.slice(0, 4)) if (!lines.has(l)) fail(`morning line missing: ${l}`);
  step('Scene 3 loaded; the morning wake-up cinematic played (4 lines) and Dudu is controllable');
  {
    const first = looks[0];
    const l = apt.getLook();
    if (!first || first.stars < 0.99 || first.fairy < 0.99) fail('the scene should start at night with the fairy lights on');
    if (l.sun < 0.8 || l.fairy > 0.3 || l.stars > 0.01) fail(`morning look wrong: sun ${l.sun.toFixed(2)} fairy ${l.fairy.toFixed(2)}`);
    step(`it started at night (fairy lights full) and is now morning: sunlight ${l.sun.toFixed(2)}, fairy lights dimmed to ${l.fairy.toFixed(2)}`);
  }
  if (hud().objective !== "Objective: Let's prepare breakfast for Bubu.") fail(`objective wrong: ${hud().objective}`);
  if (game.snapshot().y > 0.05) fail('Dudu should be standing beside the bed');
  const bubuStart = { ...game.snapshot().bubu };
  if (Math.abs(bubuStart.y - P.mattressTop) > 0.02) fail('Bubu should still be in bed');

  // ---- 4-5. Dudu walks to the kitchen and prepares tea ----
  await h.until('kitchen guide', () => hud().guide?.label === 'Kitchen', 3);
  await h.steer(318.4, -8.8, 0.5);
  await h.steer(316.6, -5.8, 0.5);
  await h.steer(312.0, -5.8, 0.5);
  await h.steer(309.0, -7.8, 0.5);
  await h.steer(303.8, -10.2, 0.5);
  await h.steer(302.5, -12.0, 0.4);
  {
    const b = game.snapshot().bubu;
    if (Math.hypot(b.x - bubuStart.x, b.z - bubuStart.z) > 0.05) fail('Bubu must stay in the bedroom while Dudu cooks');
    step('Dudu walked from the bedroom to the kitchen; Bubu stayed in bed');
  }
  await h.until('tea prompt', () => hud().prompt === 'E – Prepare Tea', 3);
  if (hud().promptTouch !== 'Prepare Tea') fail('tea touch label wrong');
  game.input.pressInteract();
  await h.until('tea made', () => hud().objective === 'Objective: Pick up the tea cups.' && game.snapshot().controls, 30);
  let teaCups = 0;
  apt.kitchen.cupsCounter.traverse((o) => {
    if (o.name === 'tea' && o.visible) teaCups++;
  });
  if (teaCups !== 2) fail(`both cups should be filled with tea (${teaCups})`);
  step('"E – Prepare Tea": kettle boiled, tea poured into both cups');
  await h.until('cups prompt', () => hud().prompt === 'E – Pick up Cups', 3);
  game.input.pressInteract();
  await h.until('carrying cups', () => hud().objective === 'Objective: Take the tea to the dining table.' && game.snapshot().controls, 20);
  await h.frame();
  if (!apt.kitchen.trayCups.visible || apt.kitchen.cupsCounter.visible) fail('Dudu should be carrying the cups');
  if (game.rigs.dudu.mode !== 'push') fail('Dudu should hold the tray out in front of him');
  step('picked up the cups: the tray is carried in front of Dudu');
  await h.steer(308.0, -8.8, 0.5);
  await h.steer(311.0, -8.8, 0.4);
  await h.until('place cups prompt', () => hud().prompt === 'E – Place Cups', 4);
  game.input.pressInteract();
  await h.until('cups placed', () => hud().objective === "Objective: Let's prepare breakfast." && game.snapshot().controls, 20);
  if (!apt.kitchen.cupsTable.visible || apt.kitchen.trayCups.visible) fail('cups should be on the table');
  step('"E – Place Cups": the cups of tea are on the dining table');

  // ---- 6. breakfast ----
  await h.until('stove guide', () => hud().guide?.label === 'Stove', 3);
  await h.steer(307.0, -9.6, 0.5);
  await h.steer(304.9, -12.0, 0.4);
  await h.until('breakfast prompt', () => hud().prompt === 'E – Prepare Breakfast', 4);
  game.input.pressInteract();
  await h.until('breakfast ready', () => hud().objective === 'Objective: Serve the breakfast at the table.' && game.snapshot().controls, 30);
  if (!apt.kitchen.trayPlates.visible) fail('Dudu should be carrying the breakfast');
  step('"E – Prepare Breakfast": eggs and toast cooked, plates picked up');
  await h.steer(308.0, -9.6, 0.5);
  await h.steer(311.0, -8.8, 0.4);
  await h.until('serve prompt', () => hud().prompt === 'E – Serve Breakfast', 4);
  game.input.pressInteract();
  await h.until('breakfast served', () => apt.kitchen.plateTable.visible, 10);
  step('"E – Serve Breakfast": breakfast is on the dining table');

  // ---- 7-8. Bubu joins; breakfast together ----
  await h.until('Bubu leaves the bed', () => Math.abs(game.snapshot().bubu.y - P.mattressTop) > 0.03 || game.snapshot().bubu.z > -7.6, 30);
  await h.until('both seated for breakfast', () => game.rigs.dudu.mode === 'sitChair' && game.rigs.bubu.mode === 'sitChair' && game.snapshot().y > 0.3 && game.snapshot().bubu.y > 0.3, 60);
  await h.until('seated', () => Math.abs(game.snapshot().y - P.seatTop) < 0.01 && Math.abs(game.snapshot().bubu.y - P.seatTop) < 0.01, 10);
  step('Bubu woke up, left the bed and joined Dudu at the table; both sat down');
  await h.until('continue prompt', () => hud().prompt === 'E – Continue', 60);
  for (const l of LINES.slice(4, 8)) if (!lines.has(l)) fail(`breakfast line missing: ${l}`);
  for (const m of ['dudu:eat', 'bubu:eat', 'dudu:drink', 'bubu:drink']) if (!modes.has(m)) fail(`missing animation ${m}`);
  step('breakfast together: eating and tea-drinking animations, 4 lines; "E – Continue" shown');
  game.input.pressInteract();

  // ---- 9-10. playtime cinematic, daylight ----
  await h.until('playtime cinematic starts', () => game.rigs.dudu.mode !== 'sitChair' && game.snapshot().y < 0.1, 20);
  if (game.snapshot().controls) fail('the montage must not be playable');
  await h.until('sofa', () => game.rigs.dudu.mode === 'hug' && game.rigs.bubu.mode === 'cuddle', 120);
  if (game.snapshot().controls) fail('the montage must not be playable');
  for (const m of ['dudu:tease', 'bubu:pout', 'dudu:cheer', 'bubu:cheer']) if (!modes.has(m)) fail(`montage animation missing: ${m}`);
  if (corners.size < 4) fail(`chase did not go round the living room (corners ${[...corners].join('')})`);
  step('playtime: Bubu sneaks up, Dudu teases, both laugh, Bubu chases Dudu round the living room, they sit on the sofa and Bubu leans on him');
  {
    const s = game.snapshot();
    if (Math.abs(s.y - P.sofa.top) > 0.02 || Math.abs(s.bubu.y - P.sofa.top) > 0.02) fail('not seated on the sofa');
    if (Math.abs(s.x - P.sofa.seatX) > 0.1 || Math.abs(s.bubu.x - P.sofa.seatX) > 0.1) fail('not on the sofa seat');
    const bd = box(game.rigs.dudu.root);
    const bb = box(game.rigs.bubu.root);
    if (bd.min.y < -0.06 || bd.min.y > 0.25 || bb.min.y < -0.06 || bb.min.y > 0.25) fail(`feet float on the sofa (${bd.min.y.toFixed(2)} / ${bb.min.y.toFixed(2)})`);
    const dh = game.rigs.dudu.headWorld(new THREE.Vector3());
    const bh = game.rigs.bubu.headWorld(new THREE.Vector3());
    if (dh.distanceTo(bh) < 0.75) fail(`heads intersect on the sofa (${dh.distanceTo(bh).toFixed(2)})`);
    if (bd.max.x > 310.2 || bb.max.x > 310.2) fail(`characters sink into the sofa back (Dudu max x ${bd.max.x.toFixed(3)}, Bubu ${bb.max.x.toFixed(3)}, seat x ${s.x.toFixed(2)}/${s.bubu.x.toFixed(2)})`);
    step(`on the sofa: feet near the floor (${bd.min.y.toFixed(2)} m), heads ${dh.distanceTo(bh).toFixed(2)} m apart, nobody inside the sofa back`);
  }
  await h.until('day look', () => looks.some((l) => l.sun >= 0.95 && l.lamps <= 0.11), 5);
  for (const l of LINES.slice(8, 10)) await h.until(`playtime line: ${l}`, () => lines.has(l), 30);

  // ---- 11-12. evening dinner ----
  await h.until('evening dinner', () => apt.tableware.visible && game.rigs.dudu.mode !== 'hug', 120);
  if (!looks.some((l) => l.lamps >= 0.8 && l.sun <= 0.4 && l.stars < 0.5)) {
    await h.until('evening look', () => looks.some((l) => l.lamps >= 0.8 && l.sun <= 0.4 && l.stars < 0.5), 20);
  }
  step('daylight faded to evening: the interior lamps came on and the sun dimmed; dinner was served');
  await h.until('dinner seated', () => game.rigs.dudu.mode === 'eat' && game.rigs.bubu.mode === 'eat', 60);
  await h.until('toast', () => modes.has('dudu:toast'), 90);
  for (const l of LINES.slice(10, 14)) await h.until(`dinner line: ${l}`, () => lines.has(l), 60);
  if (game.snapshot().controls) fail('the dinner must be cinematic');
  step('evening dinner cinematic: 4 lines, eating and a cheers with hearts');

  // ---- 13-14. night, sleeping, completion ----
  await h.until('night look', () => looks.some((l) => l.stars >= 0.99 && l.fairy >= 0.99 && l.sun === 0), 90);
  await h.until('hugging on the bed', () => game.rigs.dudu.mode === 'hug' && game.rigs.bubu.mode === 'cuddle' && game.snapshot().x > 316, 120);
  {
    const s = game.snapshot();
    if (Math.abs(s.y - P.mattressTop) > 0.02) fail('not sitting on the bed for the hug');
    const dh = game.rigs.dudu.headWorld(new THREE.Vector3());
    const bh = game.rigs.bubu.headWorld(new THREE.Vector3());
    if (dh.distanceTo(bh) < 0.75) fail(`heads intersect during the hug (${dh.distanceTo(bh).toFixed(2)})`);
    step(`night: they sit side by side on the bed and Dudu hugs Bubu (heads ${dh.distanceTo(bh).toFixed(2)} m apart)`);
  }
  await h.until('sleeping', () => game.rigs.dudu.mode === 'sleep' && game.rigs.bubu.mode === 'sleep', 60);
  await h.until('scene 3 complete', () => game.snapshot().stage === 8, 150);
  await h.frame();
  const banner = hud().banner;
  if (!banner || banner.title !== 'MISSION 1 – SCENE 3 COMPLETE' || banner.sub !== "Every day is beautiful when I'm with you.") fail('completion banner wrong');
  step('final shot played, faded out and showed "MISSION 1 – SCENE 3 COMPLETE" / "Every day is beautiful when I\'m with you."');
  {
    const s = game.snapshot();
    for (const [name, r] of [['Dudu', game.rigs.dudu], ['Bubu', game.rigs.bubu]] as const) {
      const bx = box(r.root);
      if (bx.min.x < 320.45 || bx.max.x > 323.75 || bx.min.z < -9.85 || bx.max.z > -7.35) fail(`${name} lies partly outside the bed`);
      if (bx.min.y < P.mattressTop - 0.25 || bx.min.y > P.mattressTop + 0.3) {
        const low: string[] = [];
        r.root.traverseVisible((c) => {
          if ((c as THREE.Mesh).isMesh) {
            const mb = new THREE.Box3().setFromObject(c, true);
            if (mb.min.y < P.mattressTop - 0.1) low.push(`${mb.min.y.toFixed(2)} size ${mb.getSize(new THREE.Vector3()).toArray().map((n) => n.toFixed(2)).join('x')} centre ${mb.getCenter(new THREE.Vector3()).toArray().map((n) => n.toFixed(2)).join(',')}`);
          }
        });
        fail(`${name} floats or is buried (${bx.min.y.toFixed(2)}): ${low.slice(0, 4).join(' | ')}`);
      }
    }
    if (Math.abs(s.x - P.lie.x) > 0.05) fail('lying position wrong');
    const l = apt.getLook();
    if (l.fairy < 0.99) fail('fairy lights should be glowing at night');
    step('both are asleep inside the bed, fairy lights at full glow');
  }
  const save = JSON.parse(h.storage.getItem('dudu-bubu-save-v1') ?? '{}') as Record<string, unknown>;
  if (save.scene3Complete !== true) fail('scene 3 completion not saved');
  step(`Scene 3 completion saved (scene1=${String(save.scene1Complete)}, scene2=${String(save.scene2Complete)})`);

  for (const l of LINES) if (!lines.has(l)) fail(`dialogue line never shown: ${l}`);
  step(`all ${LINES.length} Scene 3 dialogue lines were displayed`);
  if (minGap < 0.55) fail(`Dudu and Bubu overlapped (min gap ${minGap.toFixed(2)} m): ${minInfo}`);
  step(`they never passed through each other (closest ${minGap.toFixed(2)} m)`);
  if (blockedFrames > 0) fail(`a character stood inside furniture/walls for ${blockedFrames} frames (${blockedWhere})`);
  step('no character clipped into furniture or walls while standing/walking');
  if (maxJump > 0.35) fail(`the camera jumped ${maxJump.toFixed(2)} m in one frame (${jumpAt})`);
  step(`the camera never cut or jumped: largest single-frame move ${(maxJump * 100).toFixed(0)} cm`);
  if (h.errors.length) fail(`console.error: ${h.errors[0]}`);
}
