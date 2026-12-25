// Headless playthrough of Mission 2 - Scene 1, started directly (as from the main menu after Scene 4 is complete).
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
dom.window.localStorage.setItem('dudu-bubu-save-v1', JSON.stringify({ scene1Complete: true, scene2Complete: true, scene3Complete: true, scene4Complete: true, home: '2bhk' }));

const { Game } = await import('../src/game/game');
const { playMission2, M2_LINES } = await import('./mission2-play');
const game = new Game(
  dom.window.document.getElementById('c') as unknown as HTMLCanvasElement,
  dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  { setSize() {}, render() {}, dispose() {} },
  { scene: 5 },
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
  async steer(x, z, tol = 0.5, maxSeconds = 40) {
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
      await frame();
    }
    const s = game.snapshot();
    throw new Error(`steer to (${x},${z}) timed out at ${s.x.toFixed(2)},${s.y.toFixed(2)},${s.z.toFixed(2)}`);
  },
};
game.start();
const r = await playMission2(harness);
const fail = (m: string): never => {
  throw new Error(m);
};
for (const [i, l] of M2_LINES.entries()) if (!r.lines.includes(l)) fail(`missing spec line ${i}: ${l}`);
harness.step(`all ${M2_LINES.length} spec dialogue lines were spoken`);
const order = M2_LINES.map((l) => r.lines.indexOf(l));
if (order.some((v, i) => i > 0 && v < (order[i - 1] ?? -1))) fail('dialogue out of order');
harness.step('dialogue is in script order');
if (r.seqs.join(',') !== '1,2,3,4,5,6,7') fail(`sequences ran as ${r.seqs.join(',')}`);
harness.step('sequences 1-7 ran in order');
for (const n of ['Treadmill', 'Dumbbell Curls', 'Bench Press', 'Shoulder Press', 'Water Break']) if (!r.workoutNames.has(n)) fail(`no HUD panel for ${n}`);
harness.step('every gym exercise showed its progress panel');
if (r.bubuVisited.length < 3) fail(`Bubu only visited ${r.bubuVisited.join(',')}`);
harness.step(`Bubu used ${r.bubuVisited.length} different stations: ${r.bubuVisited.join(', ')}`);
if (r.bubuMaxStill > 6) fail(`Bubu stood still for ${r.bubuMaxStill.toFixed(1)} s`);
harness.step(`Bubu never froze (longest still spell ${r.bubuMaxStill.toFixed(1)} s)`);
if (r.controlsDuringCinematic > 0) fail(`controls shown during cinematics: ${r.controlsDuringCinematic}`);
harness.step('no controls during the cinematic sequences');
if (r.maxJump > 2.5) fail(`camera jumped ${r.maxJump.toFixed(2)} m at ${r.jumpAt}`);
harness.step(`camera never jumped (max step ${r.maxJump.toFixed(2)} m)`);
if (!r.banner || r.banner.title !== 'MISSION 2 – SCENE 1 COMPLETE') fail('completion banner missing');
if (r.banner?.sub !== 'Our little everyday moments become our favourite memories.') fail('banner subtitle wrong');
const save = JSON.parse(dom.window.localStorage.getItem('dudu-bubu-save-v1') ?? '{}') as Record<string, unknown>;
if (save.m2s1Complete !== true) fail('save flag m2s1Complete missing');
if (save.scene4Complete !== true || save.home !== '2bhk') fail('earlier progress lost');
harness.step('progress saved; earlier scenes preserved');
const s = game.snapshot();
if (s.scene !== 5) fail('next scene started automatically');
harness.step('next scene was not started automatically');
if (errors.length) fail(`console errors: ${errors.join(' | ')}`);
harness.step('no console errors');
game.dispose();
console.log('\nMission 2 – Scene 1 playthrough passed');
process.exit(0);
