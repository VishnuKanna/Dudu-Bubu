// Shared Scene 2 playthrough, used by the direct-start test and by the Scene 1 -> Scene 2 chain test.
import * as THREE from 'three';
import { createApartment, P } from '../src/game/apartment';
import { SIT } from '../src/game/apartment-poses';
import type { Game } from '../src/game/game';
import { buildNav } from '../src/game/layout';

export interface Harness {
  game: Game;
  overlay: HTMLElement;
  storage: Storage;
  frame(): Promise<void>;
  until(name: string, cond: () => boolean, maxSeconds: number): Promise<void>;
  steer(x: number, z: number, tol?: number, maxSeconds?: number): Promise<void>;
  step(msg: string): void;
  onFrame(fn: () => void): void;
  errors: string[];
}

const EXPECTED_LINES = [
  "I can't believe this is our home!",
  "It's just the beginning of our little world.",
  'The food tastes even better here.',
  "Because we're finally home.",
  'I hope we have thousands of dinners like this.',
  'We will. Every little moment together.',
  'This is all I ever wanted. A little home with you.',
  "And I'll make every day special for us.",
];

const box = (o: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(o);

export async function playScene2(h: Harness): Promise<void> {
  const { game, step } = h;
  const fail = (m: string): never => {
    throw new Error(m);
  };

  // A private copy of the apartment's collision data to check Bubu against furniture and walls
  const nav = buildNav();
  createApartment(new THREE.Scene(), nav);

  const lines = new Set<string>();
  let minGap = 99;
  let maxGap = 0;
  let bubuInFurniture = 0;
  let kiss: { surf: number; up: number; headDist: number; gap: number; sameZ: number; y: number } | null = null;
  let kissFrames = 0;
  let maxJump = 0;
  let lastCam: THREE.Vector3 | null = null;
  let camFrames = 0;
  h.onFrame(() => {
    const bubble = h.overlay.querySelector('.bubble.show .bubble-text');
    if (bubble?.textContent) lines.add(bubble.textContent);
    const s = game.snapshot();
    if (s.scene !== 2 || !s.controls) return;
    const gap = Math.hypot(s.x - s.bubu.x, s.z - s.bubu.z);
    minGap = Math.min(minGap, gap);
    maxGap = Math.max(maxGap, gap);
    if (nav.blocked(s.bubu.x, s.bubu.z, 0, 0.22)) bubuInFurniture++;
  });
  h.onFrame(() => {
    if (game.snapshot().scene !== 2) return;
    const now = game.cameraPosition;
    if (lastCam && ++camFrames > 3) maxJump = Math.max(maxJump, now.distanceTo(lastCam));
    lastCam = now;
  });
  h.onFrame(() => {
    const { dudu, bubu } = game.rigs;
    if (dudu.mode === 'kiss' && bubu.mode === 'cuddle') {
      kissFrames++;
      if (kissFrames === 160) {
        const m = dudu.muzzleWorld(new THREE.Vector3());
        const bh = bubu.headWorld(new THREE.Vector3());
        const dh = dudu.headWorld(new THREE.Vector3());
        const s = game.snapshot();
        const rx = 0.54 * 1.1 * 0.78;
        const ry = 0.54 * 0.96 * 0.78;
        const rz = 0.54 * 0.78;
        kiss = {
          surf: Math.sqrt(((m.x - bh.x) / rx) ** 2 + ((m.y - bh.y) / ry) ** 2 + ((m.z - bh.z) / rz) ** 2) - 1,
          up: (m.y - bh.y) / ry,
          headDist: dh.distanceTo(bh),
          gap: s.bubu.x - s.x,
          sameZ: Math.abs(s.bubu.z - s.z),
          y: s.y,
        };
      }
    }
  });

  // ---- Step 1: enter and explore ----
  await h.until('Scene 2 intro hands over control', () => game.snapshot().scene === 2 && game.snapshot().controls, 120);
  step('Scene 2 started in the apartment; intro cinematic played and Dudu is controllable');
  const hud = () => game.hud.get();
  if (hud().objective !== "Objective: Let's get comfortable in our new home.") fail(`step 1 objective wrong: ${hud().objective}`);
  if (hud().mission !== 'MISSION 1 – OUR FIRST NIGHT AT HOME') fail(`mission title wrong: ${hud().mission}`);
  const apt = game.apartmentRef;
  if (!apt) return fail('apartment missing');
  if (game.rigs.dudu.packGroup.visible || !apt.backpackProp.visible) fail('Dudu should have taken his backpack off');
  step('Dudu took off his backpack (now on the entry console)');
  const s0 = game.snapshot();
  if (s0.x < 300 || s0.x > 324) fail('Dudu is not inside the apartment');
  await h.steer(306, -5.6, 0.6);
  await h.steer(305.2, -1.6, 0.6);
  await h.steer(307, -6.4, 0.6);
  step('Dudu walked around the living room with Bubu following');

  // ---- Step 2: dinner objective ----
  await h.until('dinner objective', () => hud().objective === "Objective: Let's have dinner together.", 30);
  await h.until('guide arrow to the table', () => hud().guide?.label === 'Dining table', 3);
  step('objective "Let\'s have dinner together." with a "Dining table" guide arrow');
  await h.steer(311, -8.2, 0.5);
  await h.until('dinner prompt', () => hud().prompt === 'E – Sit for Dinner', 3);
  if (hud().promptTouch !== 'Sit for Dinner') fail('touch label wrong');
  step('dinner prompt "E – Sit for Dinner" shown at the table');
  game.input.pressInteract();
  await h.until('both seated', () => {
    const { dudu, bubu } = game.rigs;
    return dudu.mode === 'sitChair' && bubu.mode === 'sitChair' && game.snapshot().y > 0.3 && game.snapshot().bubu.y > 0.3;
  }, 40);
  await h.until('seat transitions finished', () => Math.abs(game.snapshot().y - P.seatTop) < 0.005 && Math.abs(game.snapshot().bubu.y - P.seatTop) < 0.005, 10);
  {
    const s = game.snapshot();
    if (Math.abs(s.z - P.chairW.z) > 0.1 || Math.abs(s.bubu.z - P.chairE.z) > 0.1) fail('characters are not at their chairs');
    if (Math.abs(s.x - P.chairW.x) > 0.45 || Math.abs(s.bubu.x - P.chairE.x) > 0.45) fail('characters are not over their seats');
    if (s.bubu.x - s.x < 2.0) fail('characters should sit opposite each other');
    const bd = box(game.rigs.dudu.root);
    const bb = box(game.rigs.bubu.root);
    if (bd.min.y < -0.05 || bd.min.y > 0.2 || bb.min.y < -0.05 || bb.min.y > 0.2) fail(`seated feet are not on the floor (Dudu ${bd.min.y.toFixed(2)}, Bubu ${bb.min.y.toFixed(2)})`);
    // Torsos must stay clear of the table edge (x 310.35..311.65)
    if (bd.max.x > 310.75 || bb.min.x < 310.95) fail('characters intersect the table');
    step(`feet rest on the floor while seated (${bd.min.y.toFixed(2)} m), nobody floats or sinks into the table`);
    step(`both sat on the chairs opposite each other (seat height ${s.y.toFixed(2)} / ${s.bubu.y.toFixed(2)}, table between them)`);
  }

  // ---- Step 3: dinner ----
  await h.until('first dinner prompt', () => hud().prompt === 'E – Start dinner together', 20);
  game.input.pressInteract();
  await h.until('eating', () => game.rigs.dudu.mode === 'eat' && game.rigs.bubu.mode === 'eat', 5);
  step('dinner interaction works; both characters play the eating animation');
  await h.until('second dinner prompt', () => hud().prompt === 'E – Share another bite', 60);
  game.input.pressInteract();
  await h.until('control returns after dinner', () => game.snapshot().controls && hud().objective === "Objective: Let's clear the table.", 80);
  step('dinner dialogue finished; the player is not locked in a cutscene afterwards');

  // ---- Step 4: leave the dining area ----
  {
    const s = game.snapshot();
    if (s.y > 0.05 || s.bubu.y > 0.05) fail('characters should have stood up from the chairs');
    step('both stood up from their chairs and Dudu can walk again');
  }
  await h.until('clear prompt', () => hud().prompt === 'E – Clear the Table', 5);
  game.input.pressInteract();
  await h.until('bed objective', () => hud().objective === "Objective: Let's get ready for bed." && game.snapshot().controls, 30);
  if (apt.tableware.visible) fail('table should be cleared');
  step('table cleared; objective "Let\'s get ready for bed."');
  await h.until('bedroom guide', () => hud().guide?.label === 'Bedroom', 3);
  step('navigation arrow points to the bedroom');
  const before = game.snapshot();
  await h.steer(312.6, -5.8, 0.5);
  await h.until('bedroom prompt', () => hud().prompt === 'E – Enter Bedroom', 4);
  if (hud().promptTouch !== 'Enter Bedroom') fail('bedroom touch label wrong');
  if (game.snapshot().x === before.x) fail('Dudu did not move');
  step('bedroom prompt "E – Enter Bedroom" (touch: Interact – Enter Bedroom) appears at the doorway');
  for (let i = 0; i < 120; i++) await h.frame();
  if (game.snapshot().x > 314) fail('standing at the door must not enter automatically');
  game.input.pressInteract();

  // ---- Steps 5-7: bedroom, kiss, sleep ----
  await h.until('Dudu enters the bedroom', () => game.snapshot().x > 316, 30);
  step('door opened and Dudu entered the bedroom');
  await h.until('sitting on the bed', () => game.rigs.dudu.mode === 'sitEdge' && game.rigs.bubu.mode === 'sitEdge', 60);
  await h.until('seated on the mattress', () => Math.abs(game.snapshot().y - P.mattressTop) < 0.01 && Math.abs(game.snapshot().bubu.y - P.mattressTop) < 0.01, 5);
  {
    const s = game.snapshot();
    if (Math.abs(s.z - P.bedSitZ) > 0.05 || Math.abs(s.bubu.z - P.bedSitZ) > 0.05) fail('not sitting on the bed edge');
    if (Math.abs(s.bubu.x - s.x) > 2) fail('should sit next to each other');
    const bd = box(game.rigs.dudu.root);
    const bb = box(game.rigs.bubu.root);
    if (bd.min.y < -0.05 || bd.min.y > 0.25 || bb.min.y < -0.05 || bb.min.y > 0.25) fail(`feet on the bed edge float (${bd.min.y.toFixed(2)} / ${bb.min.y.toFixed(2)})`);
    step(`feet hang down to the floor from the bed edge (${bd.min.y.toFixed(2)} m)`);
    step(`Dudu and Bubu sit side by side on the bed (gap ${(s.bubu.x - s.x).toFixed(2)} m, seat height ${s.y.toFixed(2)})`);
  }
  await h.until('kiss pose', () => game.rigs.dudu.mode === 'kiss' && game.rigs.bubu.mode === 'cuddle', 30);
  await h.until('kiss measured', () => kiss !== null, 10);
  const k = kiss as { surf: number; up: number; headDist: number; gap: number; sameZ: number; y: number } | null;
  if (!k) return fail('kiss not measured');
  if (Math.abs(k.surf) > 0.08) fail(`kiss does not land: muzzle is ${k.surf.toFixed(2)} from her head`);
  if (k.up < 0.3 || k.up > 0.95) fail('kiss is not on her head');
  if (k.headDist < 0.8) fail('heads intersect');
  if (k.gap < 1.0 || k.gap > 1.5 || k.sameZ > 0.05) fail('not sitting beside each other for the kiss');
  step(`Dudu kisses Bubu on the head: muzzle-to-head error ${k.surf.toFixed(3)} m at ${k.up.toFixed(2)} up her head; Bubu leans in with closed eyes`);
  await h.until('sleep pose', () => game.rigs.dudu.mode === 'sleep' && game.rigs.bubu.mode === 'sleep', 40);
  await h.until('scene complete', () => game.snapshot().stage === 8, 90);
  await h.frame();
  const banner = game.hud.get().banner;
  if (!banner || banner.title !== 'MISSION 1 – SCENE 2 COMPLETE' || banner.sub !== 'Our first night in our new home.') fail('completion banner wrong');
  step('sleeping cinematic played; banner "MISSION 1 – SCENE 2 COMPLETE" / "Our first night in our new home."');
  {
    const s = game.snapshot();
    if (Math.abs(s.y - P.mattressTop) > 0.02 || Math.abs(s.bubu.y - P.mattressTop) > 0.02) fail('both should be lying on the mattress');
    if (Math.abs(s.x - P.lie.x) > 0.05 || Math.abs(s.z - P.lie.duduZ) > 0.05 || Math.abs(s.bubu.z - P.lie.bubuZ) > 0.05) fail('lying positions wrong');
    if (Math.abs(Math.abs(s.heading) - Math.PI / 2) > 0.05) fail('Dudu should be lying head towards the headboard');
    for (const [name, r] of [['Dudu', game.rigs.dudu], ['Bubu', game.rigs.bubu]] as const) {
      const bx = box(r.root);
      if (bx.min.x < 320.45 || bx.max.x > 323.75 || bx.min.z < -9.85 || bx.max.z > -7.35) fail(`${name} lies partly outside the bed (${bx.min.x.toFixed(2)}..${bx.max.x.toFixed(2)}, ${bx.min.z.toFixed(2)}..${bx.max.z.toFixed(2)})`);
      if (bx.min.y < P.mattressTop - 0.25 || bx.min.y > P.mattressTop + 0.3) fail(`${name} is floating or buried (${bx.min.y.toFixed(2)})`);
    }
    step('Dudu and Bubu are lying in bed under the blanket, fully inside the mattress area');
  }
  const save = JSON.parse(h.storage.getItem('dudu-bubu-save-v1') ?? '{}') as Record<string, unknown>;
  if (save.scene2Complete !== true) fail('scene 2 completion not saved');
  step(`Scene 2 completion saved (scene1Complete=${String(save.scene1Complete)})`);

  const bulbs = apt.fairyBulbs;
  const inBedroom = bulbs.filter((b) => b.position.x > 314.3 && b.position.x < 324.1 && b.position.z < 0 && b.visible);
  if (bulbs.length < 100 || inBedroom.length !== bulbs.length) fail(`bedroom fairy lights wrong: ${inBedroom.length}/${bulbs.length}`);
  step(`${bulbs.length} decorative fairy-light bulbs glow on the bedroom walls`);

  for (const l of EXPECTED_LINES) if (!lines.has(l)) fail(`dialogue line never shown: ${l}`);
  step('all 8 scripted dialogue lines were displayed');
  if (minGap < 0.6) fail(`Dudu and Bubu overlapped (min gap ${minGap.toFixed(2)} m)`);
  if (maxGap > 6) fail(`Bubu fell behind (${maxGap.toFixed(2)} m)`);
  if (bubuInFurniture > 0) fail(`Bubu stood inside furniture/walls for ${bubuInFurniture} frames`);
  step(`Bubu followed (gap ${minGap.toFixed(2)}-${maxGap.toFixed(2)} m), never overlapped Dudu and never entered furniture`);
  if (maxJump > 0.35) fail(`Scene 2 camera jumped ${maxJump.toFixed(2)} m in one frame`);
  step(`Scene 2 camera never cut or jumped (largest single-frame move ${(maxJump * 100).toFixed(0)} cm)`);
  if (h.errors.length) fail(`console.error: ${h.errors[0]}`);
  void SIT;
}
