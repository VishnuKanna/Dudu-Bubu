// Headless playthrough of Mission 2 - Scene 2, started directly (as from the main menu after Mission 2 Scene 1 is complete).
import { JSDOM } from 'jsdom';
import type { Harness } from './scene2-play';

const dom = new JSDOM('<!doctype html><div id="overlay"></div><div id="host"><canvas id="c"></canvas></div>', { url: 'http://localhost/' });
const g = globalThis as unknown as Record<string, unknown>;
g.window = dom.window;
g.document = dom.window.document;
g.localStorage = dom.window.localStorage;
g.HTMLElement = dom.window.HTMLElement;
g.ResizeObserver = class {
  observe(): void {}
  disconnect(): void {}
};
let pending: ((t: number) => void) | null = null;
g.requestAnimationFrame = (cb: (t: number) => void): number => {
  pending = cb;
  return 1;
};
g.cancelAnimationFrame = (): void => {
  pending = null;
};
const errors: string[] = [];
const origError = console.error;
console.error = (...a: unknown[]) => {
  const t = a.map(String).join(' ');
  if (t.includes("HTMLCanvasElement's getContext()")) return;
  errors.push(t);
  origError(...a);
};
dom.window.localStorage.setItem('dudu-bubu-save-v1', JSON.stringify({ scene1Complete: true, scene2Complete: true, scene3Complete: true, scene4Complete: true, m2s1Complete: true, home: '2bhk' }));

const { Game } = await import('../src/game/game');
const { playMission2b, M2B_LINES } = await import('./mission2b-play');
const game = new Game(
  dom.window.document.getElementById('c') as unknown as HTMLCanvasElement,
  dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  { setSize() {}, render() {}, dispose() {} },
  { scene: 6 },
);
let simT = performance.now();
const hooks: Array<() => void> = [];
const flush = () => new Promise<void>((r) => setImmediate(r));
async function frame(): Promise<void> {
  const cb = pending;
  simT += 1000 / 60;
  if (cb) cb(simT);
  await flush();
  for (const fn of hooks) fn();
}
const harness: Harness = {
  game,
  overlay: dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  storage: dom.window.localStorage,
  errors,
  frame,
  onFrame: (fn) => hooks.push(fn),
  step: (m) => console.log(`  ok - ${m}`),
  async until(name, cond, maxSeconds) {
    for (let i = 0; i < maxSeconds * 60; i++) {
      if (cond()) return;
      await frame();
    }
    const s = game.snapshot();
    throw new Error(`Timed out waiting for: ${name} (scene=${s.scene} dudu=${s.x.toFixed(1)},${s.y.toFixed(2)},${s.z.toFixed(1)} prompt=${game.hud.get().prompt})`);
  },
  async steer() {
    throw new Error('not used');
  },
};
game.start();
const r = await playMission2b(harness);
const fail = (m: string): never => {
  throw new Error(m);
};
for (const [i, l] of M2B_LINES.entries()) if (!r.lines.includes(l)) fail(`missing spec line ${i}: ${l}`);
harness.step(`all ${M2B_LINES.length} spec dialogue lines were spoken`);
const order = M2B_LINES.map((l) => r.lines.indexOf(l));
if (order.some((v, i) => i > 0 && v < (order[i - 1] ?? -1))) fail('dialogue out of order');
harness.step('dialogue is in script order');
const wantSeq = ['1:bike farewell', '2:showroom', '3:family boarding', '3:temple drive', '3:temple', '4:drive', '5:arrival', '5:dinner', '6:goodbye', '7:done'];
if (r.seqs.join('|') !== wantSeq.join('|')) fail(`sequences ran as ${r.seqs.join(' | ')}`);
harness.step('sequences ran in order: farewell, showroom, family, temple, drive, arrival, dinner, goodbye');
if (r.boarded.seats !== 5 || r.boarded.belts !== 5 || !r.boarded.driver) fail(`boarding: ${JSON.stringify(r.boarded)}`);
harness.step('five aboard (Dudu driving, Bubu and three family members), all belted');
if (r.cast < 5) fail('cast too small');
if (!r.wheelSpin) fail('wheels never rotated');
harness.step('wheels rotated');
const d = r.drive;
if (!d.inputTest.accel) fail('accelerate input did nothing');
if (!d.inputTest.left || !d.inputTest.right) fail(`steering inputs: ${JSON.stringify(d.inputTest)}`);
if (!d.inputTest.brake) fail('brake did not stop the car');
if (!d.inputTest.camera) fail('camera toggle failed');
if (!d.reverseSeen) fail('reverse never engaged');
harness.step('controls verified: accelerate, steer left/right, brake, camera toggle, reverse');
if (!d.bumpTest.passed) fail(`collision test: ${JSON.stringify(d.bumpTest)}`);
harness.step('collisions: the car stops against traffic and never overlaps it');
if (d.offRoad > 0) fail(`car left the road on ${d.offRoad} frames`);
harness.step(`the car stayed on the road for ${d.frames} frames`);
if (d.floating > 0) fail(`car floated on ${d.floating} frames`);
if (d.maxTilt > 0.12) fail(`suspension tilt too large ${d.maxTilt}`);
harness.step(`never floating; suspension tilt peaked at ${d.maxTilt.toFixed(3)} rad`);
if (d.maxKmh < 35) fail(`top speed only ${d.maxKmh.toFixed(0)} km/h`);
if (!d.arrived || d.stoppedSpeed > 1.3) fail(`arrival: ${d.arrived} at ${d.stoppedSpeed}`);
harness.step(`arrived at the marker at ${d.stoppedSpeed.toFixed(2)} m/s`);
if (!/take everyone home/i.test(d.objective)) fail(`objective was "${d.objective}"`);
if (!d.sawGuide) fail('no guide arrow while driving');
harness.step(`objective "${d.objective}" and guide arrow shown`);
if (r.controlsOutsideDrive > 0) fail(`controls shown outside the drive: ${r.controlsOutsideDrive}`);
harness.step('no controls shown outside the drive');
if (r.maxJump > 3) fail(`camera jumped ${r.maxJump.toFixed(2)} m at ${r.jumpAt}`);
harness.step(`camera never jumped (max step ${r.maxJump.toFixed(2)} m)`);
if (!r.banner || r.banner.title !== 'MISSION 2 – SCENE 2 COMPLETE') fail('completion banner missing');
if (r.banner?.sub !== 'New memories, new journeys, and the people who make life beautiful.') fail('banner subtitle wrong');
const save = JSON.parse(dom.window.localStorage.getItem('dudu-bubu-save-v1') ?? '{}') as Record<string, unknown>;
if (save.m2s2Complete !== true) fail('save flag m2s2Complete missing');
if (save.m2s1Complete !== true || save.scene4Complete !== true || save.home !== '2bhk') fail('earlier progress lost');
harness.step('progress saved; earlier scenes preserved');
for (let i = 0; i < 600; i++) await frame();
if (game.snapshot().scene !== 6) fail('another scene started automatically');
harness.step('no other scene was started automatically');
if (errors.length) fail(`console errors: ${errors.join(' | ')}`);
harness.step('no console errors');
game.dispose();
console.log('\nMission 2 – Scene 2 playthrough passed');
process.exit(0);
