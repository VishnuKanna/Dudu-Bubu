// Headless end-to-end playthrough of Scene 1 (no GPU: the renderer is stubbed).
import { JSDOM } from 'jsdom';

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
console.error = (...args: unknown[]) => {
  const text = args.map(String).join(' ');
  // jsdom has no 2D canvas; texture drawing is skipped in tests, which is expected.
  if (text.includes("HTMLCanvasElement's getContext()")) return;
  errors.push(text);
  origError(...args);
};

const { Game } = await import('../src/game/game');

const canvas = dom.window.document.getElementById('c') as unknown as HTMLCanvasElement;
const overlay = dom.window.document.getElementById('overlay') as unknown as HTMLElement;
let renders = 0;
const game = new Game(canvas, overlay, {
  setSize: () => {},
  render: () => {
    renders++;
  },
  dispose: () => {},
});

let simT = performance.now();
const DT = 1000 / 60;
const flush = () => new Promise<void>((r) => setImmediate(r));
const hooks: Array<() => void> = [];
async function frame(): Promise<void> {
  const cb = pending;
  simT += DT;
  if (cb) cb(simT);
  await flush();
  for (const fn of hooks) fn();
}
async function until(name: string, cond: () => boolean, maxSeconds: number): Promise<void> {
  for (let i = 0; i < maxSeconds * 60; i++) {
    if (cond()) return;
    await frame();
  }
  const s = game.snapshot();
  throw new Error(`Timed out waiting for: ${name} (stage=${s.stage} pos=${s.x.toFixed(1)},${s.y.toFixed(1)},${s.z.toFixed(1)})`);
}

let maxGap = 0;
let maxFloorGap = 0;
async function steer(x: number, z: number, tol = 0.5, maxSeconds = 40): Promise<void> {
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
    const b = game.snapshot().bubu;
    const d = game.snapshot();
    maxGap = Math.max(maxGap, Math.hypot(d.x - b.x, d.z - b.z));
    if (Math.abs(d.y - b.y) > 0.01) maxFloorGap = Math.max(maxFloorGap, Math.abs(d.y - b.y));
  }
  const s = game.snapshot();
  throw new Error(`steer to (${x},${z}) timed out at ${s.x.toFixed(2)},${s.y.toFixed(2)},${s.z.toFixed(2)}`);
}
const step = (msg: string) => console.log(`  ok - ${msg}`);

game.start();
// Stage enum: Intro 0, Explore 1, LobbyCine 2, Lobby 3, Stairs 4, Door 5, Knocking 6, Final 7, Done 8
await until('opening cinematic hands over control', () => game.snapshot().controls && game.snapshot().stage === 1, 90);
step('cab cinematic played and Dudu became controllable');
{
  const h = game.hud.get();
  if (h.mission !== 'MISSION 1 – A NEW BEGINNING') throw new Error(`mission title wrong: ${h.mission}`);
  if (h.objective !== 'Objective: Enter your apartment building') throw new Error(`objective text wrong: ${h.objective}`);
  step('HUD shows "MISSION 1 – A NEW BEGINNING" / "Objective: Enter your apartment building"');
  if (!game.snapshot().beacon) throw new Error('entrance beacon is not visible');
  if (game.snapshot().entranceOpen !== 0) throw new Error('entrance doors should start closed');
  step('floating arrow + ground marker are on; entrance doors start closed');
}
// The guide arrow must point at the entrance, relative to the camera, and keep doing so after turning away.
await until('guide arrow', () => game.hud.get().guide !== null, 5);
// let the camera finish blending from the cinematic into the chase view
for (let i = 0; i < 200; i++) await frame();
const g0 = game.hud.get().guide;
if (!g0) throw new Error('no guide');
{
  const s0 = game.snapshot();
  const expectedDist = Math.round(Math.hypot(0 - s0.x, -2.6 - s0.z));
  if (Math.abs(g0.dist - expectedDist) > 1) throw new Error(`guide distance ${g0.dist} != ${expectedDist}`);
  // The chase camera looks along Dudu's heading, so the arrow must equal -(bearing to entrance - heading)
  let rel = Math.atan2(0 - s0.x, -2.6 - s0.z) - s0.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(g0.angle - -rel) > 0.3) throw new Error(`guide angle ${g0.angle.toFixed(2)} does not match bearing ${(-rel).toFixed(2)}`);
  step(`guide arrow bearing ${g0.angle.toFixed(2)} rad matches the direction of the entrance, ${g0.dist} m away`);
}
// Turn around in place: the arrow must swing round to keep pointing at the entrance
game.input.joyX = -1;
for (let i = 0; i < 100; i++) await frame();
game.input.joyX = 0;
for (let i = 0; i < 90; i++) await frame();
const g1 = game.hud.get().guide;
if (!g1 || Math.abs(g1.angle - g0.angle) < 1.0) throw new Error('guide did not follow the turn');
step(`guide keeps pointing at the entrance after turning away (${g1.angle.toFixed(2)} rad)`);
// Walk away from the entrance; the prompt must not show and nothing must trigger on its own
await steer(-8, 1.5, 0.8);
if (game.hud.get().prompt !== null) throw new Error('prompt visible outside the zone');
step('no prompt outside the interaction zone');
await steer(0, 1.5, 0.5);
if (game.hud.get().prompt !== null) throw new Error('prompt visible just outside the zone');
await steer(0, -1.2, 0.4);
if (game.hud.get().prompt !== 'E – Enter Building') throw new Error(`prompt wrong inside zone: ${game.hud.get().prompt}`);
if (game.hud.get().promptTouch !== 'Enter Building') throw new Error('touch label wrong');
step('prompt "E – Enter Building" appears inside the zone; touch label "Enter Building"');
for (let i = 0; i < 180; i++) await frame();
if (game.snapshot().stage !== 1) throw new Error('standing in the zone must not trigger the next stage');
step('standing in the zone does not auto-trigger the lobby');
await steer(0, 1.5, 0.5);
if (game.hud.get().prompt !== null) throw new Error('prompt did not hide after leaving the zone');
step('prompt hides again when leaving the zone');

await steer(0, -2.2, 0.6);
await until('entrance prompt', () => game.hud.get().prompt === 'E – Enter Building', 5);
game.input.pressInteract();
await until('doors start opening', () => game.snapshot().entranceOpen > 0.3, 5);
step('pressing Interact plays the door-opening animation');
let beaconOffDuring = false;
await until('through the doorway', () => {
  const s = game.snapshot();
  if (!s.beacon) beaconOffDuring = true;
  return s.z < -5.5;
}, 20);
if (!beaconOffDuring) throw new Error('beacon should switch off once the player enters');
{
  const s = game.snapshot();
  step(`Dudu walked through the doors (z=${s.z.toFixed(1)}); Bubu at z=${s.bubu.z.toFixed(1)}`);
}
await until('lobby control', () => game.snapshot().stage === 3 && game.snapshot().controls, 60);
{
  const s = game.snapshot();
  if (s.entranceOpen < 1.3) throw new Error('doors should stay open');
  if (s.z > -4.4) throw new Error('Dudu should be inside the lobby');
  if (Math.hypot(s.x - s.bubu.x, s.z - s.bubu.z) > 4) throw new Error('Bubu did not follow into the lobby');
  if (game.hud.get().step !== 1) throw new Error('progress should advance to 1');
  step('lobby reached, control returned, Bubu followed, progress preserved');
}

await steer(-7.2, -8.6, 0.9);
await until('trolley prompt', () => game.hud.get().prompt === 'Press E to load the luggage', 5);
game.input.pressInteract();
await until('trolley attached', () => game.snapshot().attached && game.snapshot().controls, 20);
step('luggage loaded and trolley attached');

const route: Array<[string, number, number]> = [
  ['stair foot', -3.6, -13.5],
  ['flight 1', -3.6, -20.5],
  ['landing 1', -1.2, -24],
  ['flight 2', -0.4, -16.2],
  ['floor 2 hall', -0.4, -12.5],
  ['flight 3 foot', -3.6, -13.5],
  ['flight 3', -3.6, -20.5],
  ['landing 2', -1.2, -24],
  ['flight 4', -0.4, -16.2],
  ['floor 3 hall', -0.4, -12.5],
];
for (const [name, x, z] of route) {
  await steer(x, z, 0.5);
  step(`reached ${name} (y=${game.snapshot().y.toFixed(2)})`);
}
await until('floor 3 objective', () => game.snapshot().stage === 5, 10);
if (game.hud.get().objective !== 'Objective: Reach your apartment.') throw new Error('floor 3 objective wrong');
step('floor 3 reached with luggage; objective updated');
await steer(2.2, -11.5, 0.8);
await until('knock prompt', () => game.hud.get().prompt === 'Press E to knock', 8);
step('knock prompt appears at the apartment door');
game.input.pressInteract();
await until('scene complete', () => game.snapshot().stage === 8, 120);
await frame();
const hud = game.hud.get();
if (!hud.banner || !hud.banner.title.includes('SCENE 1 COMPLETE')) throw new Error('completion banner missing');
step('knock, door, final cinematic and completion banner');
const saved = dom.window.localStorage.getItem('dudu-bubu-save-v1');
if (!saved || !saved.includes('"scene1Complete":true')) throw new Error('progress was not saved');
step('progress saved to LocalStorage');

const s = game.snapshot();
for (const n of [s.x, s.y, s.z, s.bubu.x, s.bubu.y, s.bubu.z]) if (!Number.isFinite(n)) throw new Error('NaN in state');
// ---- Scene 1 -> Scene 2 hand-over on the same Game instance ----
{
  const { playScene2 } = await import('./scene2-play');
  const before = game.snapshot();
  if (before.scene !== 1 || before.stage !== 8) throw new Error('Scene 1 should be complete before continuing');
  console.log('\nContinuing to Scene 2 from the Scene 1 completion banner');
  void game.continueToScene2();
  await playScene2({
    game,
    overlay: overlay,
    storage: dom.window.localStorage,
    errors,
    frame,
    onFrame: (fn) => hooks.push(fn),
    step,
    until,
    steer,
  });
}
console.log(`  info - max Dudu/Bubu gap ${maxGap.toFixed(2)}m, frames rendered ${renders}`);
if (maxGap > 6) throw new Error(`Bubu fell too far behind (${maxGap.toFixed(2)}m)`);
if (errors.length) throw new Error(`console.error was called ${errors.length} time(s): ${errors[0]}`);
game.dispose();
console.log('\nEnd-to-end playthrough passed');
process.exit(0);
