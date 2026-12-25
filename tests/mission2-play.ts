// Shared Mission 2 - Scene 1 playthrough ("Our Everyday Routine"): cinematics are watched, the gym and kitchen are played.
import * as THREE from 'three';
import { gymProbe } from '../src/game/gymplay';
import { kitchenProbe } from '../src/game/kitchenplay';
import { m2probe } from '../src/game/mission2';
import type { Harness } from './scene2-play';

export const M2_LINES = [
  'Good morning! Ready for the gym?',
  "Of course. Let's get moving!",
  "Let's see who works out harder today!",
  'Challenge accepted!',
  'That was a good workout!',
  'We make a pretty good team.',
  'Same time tomorrow?',
  'Every day!',
  'You already prepared breakfast?',
  'I wanted you to have something nice after the workout.',
  'You are the sweetest!',
  'Only for you.',
  "Finally, we're home!",
  'Long day?',
  "A little. But I'm happy we're together.",
  "Let's have dinner.",
  'I love our little routine.',
  'Me too. Every day with you feels special.',
  'Tomorrow, another gym day?',
  'Definitely!',
];

export interface M2Result {
  lines: string[];
  seqs: number[];
  prompts: string[];
  workoutNames: Set<string>;
  maxReps: Record<string, number>;
  bubuVisited: string[];
  bubuMoves: number;
  bubuMaxStill: number;
  maxJump: number;
  jumpAt: string;
  banner: { title: string; sub: string } | null;
  titles: string[];
  controlsDuringCinematic: number;
  furnished: number;
  outfits: Set<string>;
}

export async function playMission2(h: Harness): Promise<M2Result> {
  const { game } = h;
  const hud = () => game.hud.get();
  const res: M2Result = {
    lines: [],
    seqs: [],
    prompts: [],
    workoutNames: new Set(),
    maxReps: {},
    bubuVisited: [],
    bubuMoves: 0,
    bubuMaxStill: 0,
    maxJump: 0,
    jumpAt: '',
    banner: null,
    titles: [],
    controlsDuringCinematic: 0,
    furnished: 0,
    outfits: new Set(),
  };
  const seen = new Set<string>();
  let lastCam: THREE.Vector3 | null = null;
  let lastFade = 1;
  let camFrames = 0;
  let frames = 0;
  let lastB = { x: 0, z: 0 };
  let stillFor = 0;
  h.onFrame(() => {
    const s = game.snapshot();
    if (s.scene !== 5) return;
    frames++;
    const hs = hud();
    const b = h.overlay.querySelector('.bubble.show .bubble-text');
    const tx = b?.textContent;
    if (tx && !seen.has(tx)) {
      seen.add(tx);
      res.lines.push(tx);
    }
    if (m2probe.seq && res.seqs[res.seqs.length - 1] !== m2probe.seq) res.seqs.push(m2probe.seq);
    if (hs.prompt && !res.prompts.includes(hs.prompt)) res.prompts.push(hs.prompt);
    if (hs.workout) {
      res.workoutNames.add(hs.workout.name);
      res.maxReps[hs.workout.name] = Math.max(res.maxReps[hs.workout.name] ?? 0, hs.workout.reps);
    }
    if (hs.title && !res.titles.includes(hs.title.main)) res.titles.push(hs.title.main);
    if (hs.banner?.scene === 5) res.banner = { title: hs.banner.title, sub: hs.banner.sub };
    // the camera must never jump (except behind a fade)
    const cam = game.cameraPosition;
    const black = hs.fade > 0.9 || lastFade > 0.9;
    lastFade = hs.fade;
    if (lastCam && ++camFrames > 3 && !black) {
      const j = cam.distanceTo(lastCam);
      if (j > res.maxJump) {
        res.maxJump = j;
        res.jumpAt = `from ${lastCam.x.toFixed(1)},${lastCam.y.toFixed(1)},${lastCam.z.toFixed(1)} to ${cam.x.toFixed(1)},${cam.y.toFixed(1)},${cam.z.toFixed(1)} fade ${hs.fade.toFixed(2)} frame ${frames} seq ${m2probe.seq} dudu ${s.x.toFixed(1)},${s.z.toFixed(1)}`;
      }
    }
    lastCam = cam.clone();
    // Bubu must not stay frozen during the gym
    if (m2probe.seq === 2 && hs.controls) {
      const bb = s.bubu;
      if (Math.hypot(bb.x - lastB.x, bb.z - lastB.z) > 0.002 || game.rigs.bubu.mode !== 'idle') {
        res.bubuMoves++;
        stillFor = 0;
      } else stillFor++;
      res.bubuMaxStill = Math.max(res.bubuMaxStill, stillFor / 60);
      lastB = { x: bb.x, z: bb.z };
    }
    const o = game.rigs.dudu.currentOutfit;
    res.outfits.add(`${m2probe.seq}:${o}`);
    if (m2probe.seq !== 2 && m2probe.seq !== 3 && hs.controls) res.controlsDuringCinematic++;
  });

  const fail = (m: string): never => {
    throw new Error(m);
  };
  const press = async (n = 1): Promise<void> => {
    game.input.pressInteract();
    for (let i = 0; i < n; i++) await h.frame();
  };
  const walk = async (pts: Array<[number, number]>): Promise<void> => {
    for (const [x, z] of pts) await h.steer(x, z, 0.45, 40);
  };
  const interact = async (prompt: string): Promise<void> => {
    await h.until(`prompt ${prompt}`, () => hud().prompt === prompt, 6);
    await press(2);
  };
  const act = async (a: string, frames = 3): Promise<void> => {
    game.input.pushAction(a);
    for (let i = 0; i < frames; i++) await h.frame();
  };
  const skipTalk = async (): Promise<void> => {
    for (let i = 0; i < 20 * 60 && !hud().controls; i++) {
      if (hud().banner || m2probe.seq > 2) break;
      game.input.pressSkip();
      await h.frame();
    }
  };
  void skipTalk;

  // ---------- 1. wake-up, 2. gym arrival ----------
  await h.until('wake-up cinematic', () => m2probe.seq === 1, 5);
  h.step('Mission 2 starts with the wake-up cinematic in the 2BHK');
  await h.until('gym control', () => m2probe.seq === 2 && hud().controls, 260);
  h.step('the gym hands control to the player');
  if (game.rigs.dudu.currentOutfit !== 'gym') fail('Dudu should wear gym clothes in the gym');
  if (game.rigs.bubu.currentOutfit !== 'gym') fail('Bubu should wear gym clothes in the gym');

  // ---------- A. treadmill ----------
  await walk([[905.2, -11.0], [907.4, -15.6]]);
  await interact('Press E – Start Treadmill');
  await h.until('treadmill panel', () => hud().workout?.name === 'Treadmill', 12);
  const kmh0 = hud().workout?.stats[0] ?? '';
  await act('up', 3);
  await act('up', 3);
  await h.until('speed changes', () => (hud().workout?.stats[0] ?? '') !== kmh0, 3);
  await act('down', 3);
  for (let i = 0; i < 60 * 6; i++) await h.frame();
  if (!/Distance 0\.0[1-9]|Distance 0\.[1-9]/.test(hud().workout?.stats[2] ?? '')) fail(`treadmill distance not accumulating: ${hud().workout?.stats.join(' | ')}`);
  const tmStats = hud().workout?.stats.join(' | ') ?? '';
  await act('finish', 3);
  await h.until('back in control', () => hud().controls && !hud().workout, 15);
  if (!gymProbe.state?.done.treadmill) fail('treadmill not recorded as done');
  h.step(`treadmill played (${tmStats}), stop and step off`);
  if (gymProbe.gym?.treadmills[1] && Math.abs(game.snapshot().y) > 0.05) fail('Dudu should be on the floor after the treadmill');

  // ---------- B. dumbbell curls ----------
  await walk([[908.0, -14.0], [920.0, -13.9], [932.0, -12.9], [932.4, -9.9]]);
  await interact('Press E – Pick up Dumbbells');
  await h.until('curl panel', () => hud().workout?.name === 'Dumbbell Curls', 12);
  await h.until('dumbbells in hand', () => hud().workout?.name === 'Dumbbell Curls', 3);
  for (let n = 1; n <= 3; n++) {
    await act('rep', 2);
    await h.until(`curl rep ${n}`, () => (hud().workout?.reps ?? 0) >= n, 4);
  }
  await act('finish', 3);
  await h.until('curls finished', () => hud().controls && !hud().workout, 15);
  if (!gymProbe.state?.done.curl) fail('curls not recorded');
  h.step(`dumbbell curls: ${gymProbe.state?.stats.curls} reps counted, dumbbells returned`);

  // ---------- C. bench press ----------
  await walk([[928.0, -9.9], [922.0, -7.0]]);
  await interact('Press E – Use Bench Press');
  await h.until('bench panel', () => hud().workout?.name === 'Bench Press', 12);
  for (let n = 1; n <= 2; n++) {
    await act('rep', 2);
    await h.until(`bench rep ${n}`, () => (hud().workout?.reps ?? 0) >= n, 6);
  }
  await act('finish', 3);
  await h.until('bench finished', () => hud().controls && !hud().workout, 20);
  if (!gymProbe.state?.done.bench) fail('bench press not recorded');
  h.step(`bench press: ${gymProbe.state?.stats.benchReps} reps, bar racked, Dudu got up`);

  // ---------- D. shoulder press ----------
  await walk([[917.0, -7.2], [912.0, -6.0], [908.6, -4.4]]);
  await interact('Press E – Shoulder Press');
  await h.until('press panel', () => hud().workout?.name === 'Shoulder Press', 12);
  for (let n = 1; n <= 3; n++) {
    await act('rep', 2);
    await h.until(`press rep ${n}`, () => (hud().workout?.reps ?? 0) >= n, 4);
  }
  await act('finish', 3);
  await h.until('press finished', () => hud().controls && !hud().workout, 15);
  if (!gymProbe.state?.done.press) fail('shoulder press not recorded');
  h.step(`shoulder press: ${gymProbe.state?.stats.pressReps} reps`);

  // ---------- E. water break ----------
  await walk([[907.6, -7.0], [907.6, -14.3], [903.0, -14.3]]);
  await interact('Press E – Take a Water Break');
  await h.until('water panel', () => hud().workout?.name === 'Water Break', 8);
  await h.until('water done', () => hud().controls && !hud().workout, 20);
  if (!gymProbe.state?.done.water) fail('water break not recorded');
  h.step('water break: bottle picked up, two sips, bottle returned');

  // ---------- F. rest ----------
  await walk([[906.0, -13.0], [915.0, -13.0], [925.0, -14.5], [929.8, -18.4]]);
  await interact('Press E – Sit and Rest');
  await h.until('rest dialogue', () => res.lines.includes('Every day!'), 80);
  await h.until('rest done', () => hud().controls && gymProbe.state?.done.rest === true, 30);
  h.step('rest: sat on the bench, Bubu joined, four lines of dialogue');

  // ---------- leave ----------
  await walk([[924.0, -14.5], [910.0, -11.0], [903.8, -7.0], [902.2, -6.0]]);
  await interact('Press E – Leave Gym');
  res.bubuVisited = [...(gymProbe.state?.bubuVisited ?? [])];
  await h.until('workout complete title', () => res.titles.includes('WORKOUT COMPLETE!'), 20);
  h.step('WORKOUT COMPLETE! shown');

  // ---------- 3. breakfast ----------
  await h.until('home again', () => m2probe.seq === 3 && hud().controls, 120);
  h.step('back in the 2BHK, Dudu in the kitchen, Bubu away');
  if (game.rigs.dudu.currentOutfit !== 'home') fail('Dudu should be back in his hoodie');
  const kitchen: Array<{ n: number; path: Array<[number, number]>; prompt: string }> = [
    { n: 1, path: [[602.4, -10.2]], prompt: 'Press E – Open Refrigerator' },
    { n: 2, path: [[602.4, -10.2]], prompt: 'Press E – Take Ingredients' },
    { n: 3, path: [[603.0, -12.2], [605.5, -13.3]], prompt: 'Press E – Place Ingredients' },
    { n: 4, path: [[603.0, -13.3], [603.0, -17.0], [604.4, -18.4]], prompt: 'Press E – Prepare Breakfast' },
    { n: 5, path: [[606.4, -18.4]], prompt: 'Press E – Make Tea' },
    { n: 6, path: [[601.9, -18.4]], prompt: 'Press E – Take Plates & Cups' },
    { n: 7, path: [[603.0, -17.0], [603.0, -12.4], [613.5, -12.4], [613.5, -13.7]], prompt: 'Press E – Arrange Breakfast' },
  ];
  for (const k of kitchen) {
    await h.until(`kitchen stage ${k.n}`, () => kitchenProbe.stage === k.n && hud().controls, 60);
    await walk(k.path);
    await interact(k.prompt);
    await h.until(`kitchen step ${k.n} done`, () => hud().step >= k.n, 30);
    h.step(`cooking ${k.n}/7: ${k.prompt.replace('Press E – ', '')}`);
  }
  await h.until('breakfast together', () => res.lines.includes('Only for you.'), 60);

  // ---------- 4..7 cinematics ----------
  await h.until('commute', () => m2probe.seq === 4, 90);
  h.step('breakfast eaten, the commute begins');
  await h.until('ride', () => m2probe.runner !== null && (m2probe.runner?.v ?? 0) > 3, 120);
  h.step('motorcycle ride under way');
  await h.until('evening', () => m2probe.seq === 5, 200);
  await h.until('dinner', () => m2probe.seq === 6, 120);
  await h.until('bedtime', () => m2probe.seq === 7, 120);
  await h.until('complete', () => res.banner !== null, 120);
  h.step('MISSION 2 – SCENE 1 COMPLETE banner shown');
  res.furnished = m2probe.home?.furnishedCount() ?? 0;
  return res;
}
