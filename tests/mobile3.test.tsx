// Mobile (touch) test for Scene 2: real HUD, joystick values only, and taps on the real Interact button at every prompt.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><div id="overlay"></div><div id="host"><canvas id="c"></canvas></div><div id="ui"></div>', { url: 'http://localhost/' });
const g = globalThis as unknown as Record<string, unknown>;
g.window = dom.window;
g.document = dom.window.document;
g.localStorage = dom.window.localStorage;
g.HTMLElement = dom.window.HTMLElement;
g.IS_REACT_ACT_ENVIRONMENT = false;
(dom.window as unknown as Record<string, unknown>).matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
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

const { createElement, useSyncExternalStore } = await import('react');
const { createRoot } = await import('react-dom/client');
const { flushSync } = await import('react-dom');
const { Game } = await import('../src/game/game');
const { GameHud } = await import('../src/ui/GameHud');

const game = new Game(
  dom.window.document.getElementById('c') as unknown as HTMLCanvasElement,
  dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  { setSize() {}, render() {}, dispose() {} },
  { scene: 3 },
);
function Hud() {
  const hud = useSyncExternalStore(game.hud.subscribe, game.hud.get);
  return createElement(GameHud, { game, hud, onExit: () => {}, onReplay: () => {} });
}
const ui = dom.window.document.getElementById('ui') as HTMLElement;
const root = createRoot(ui);
flushSync(() => root.render(createElement(Hud)));

let simT = performance.now();
const flush = () => new Promise<void>((r) => setImmediate(r));
async function frame(): Promise<void> {
  const cb = pending;
  simT += 1000 / 60;
  if (cb) cb(simT);
  await flush();
}
async function until(name: string, cond: () => boolean, sec: number): Promise<void> {
  for (let i = 0; i < sec * 60; i++) {
    if (cond()) return;
    await frame();
  }
  const s = game.snapshot();
  throw new Error(`Timed out: ${name} (stage=${s.stage} at ${s.x.toFixed(1)},${s.z.toFixed(1)})`);
}
async function steer(x: number, z: number, tol = 0.5): Promise<void> {
  for (let i = 0; i < 60 * 40; i++) {
    const s = game.snapshot();
    const dx = x - s.x;
    const dz = z - s.z;
    if (Math.hypot(dx, dz) < tol) break;
    let diff = Math.atan2(dx, dz) - s.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    game.input.joyX = Math.abs(diff) < 0.05 ? 0 : -Math.sign(diff);
    game.input.joyY = Math.abs(diff) < 0.5 ? 1 : 0;
    await frame();
  }
  game.input.joyX = 0;
  game.input.joyY = 0;
  for (let i = 0; i < 6; i++) await frame();
}
const q = (sel: string): Element | null => ui.querySelector(sel);
const ok = (m: string) => console.log(`  ok - ${m}`);
async function tapWhen(pill: string, button: string, maxSec = 60): Promise<void> {
  await until(`touch prompt "${pill}"`, () => q('.prompt')?.textContent === `Interact – ${pill}`, maxSec);
  for (let i = 0; i < 4; i++) await frame();
  const btn = q('.act.interact') as HTMLElement | null;
  if (!btn || !btn.classList.contains('active')) throw new Error(`Interact button not active for ${pill}`);
  if (btn.textContent !== button) throw new Error(`button label "${btn.textContent}" != "${button}"`);
  btn.dispatchEvent(new dom.window.Event('pointerdown', { bubbles: true, cancelable: true }));
  ok(`tapped Interact for "${pill}"`);
}

game.start();
await until('control', () => game.snapshot().scene === 3 && game.snapshot().controls, 150);
for (let i = 0; i < 5; i++) await frame();
if (!q('.joystick') || !q('.act.interact') || !q('.act.run')) throw new Error('touch controls missing in Scene 3');
if (q('.legend')) throw new Error('keyboard legend must not show on touch devices');
ok('Scene 3 shows the virtual joystick, Interact and Run buttons once the morning cinematic ends');
if (game.hud.get().objective !== "Objective: Let's prepare breakfast for Bubu.") throw new Error('objective wrong');
await until('kitchen guide arrow', () => q('.guide')?.textContent?.includes('Kitchen') === true, 3);
ok('kitchen guide arrow is shown on the touch HUD');
await steer(318.4, -8.8, 0.5);
await steer(316.6, -5.8, 0.5);
await steer(312.0, -5.8, 0.5);
await steer(309.0, -7.8, 0.5);
await steer(303.8, -10.2, 0.5);
await steer(302.5, -12.0, 0.4);
await tapWhen('Prepare Tea', 'Prepare Tea', 5);
await until('tea made', () => game.hud.get().objective === 'Objective: Pick up the tea cups.' && game.snapshot().controls, 40);
await tapWhen('Pick up Cups', 'Pick up Cups', 5);
await until('carrying', () => game.hud.get().objective === 'Objective: Take the tea to the dining table.' && game.snapshot().controls, 30);
await steer(308.0, -8.8, 0.5);
await steer(311.0, -8.8, 0.4);
await tapWhen('Place Cups', 'Place Cups', 5);
await until('breakfast objective', () => game.hud.get().objective === "Objective: Let's prepare breakfast." && game.snapshot().controls, 30);
await steer(307.0, -9.6, 0.5);
await steer(304.9, -12.0, 0.4);
await tapWhen('Prepare Breakfast', 'Prepare Breakfast', 5);
await until('serve objective', () => game.hud.get().objective === 'Objective: Serve the breakfast at the table.' && game.snapshot().controls, 40);
await steer(308.0, -9.6, 0.5);
await steer(311.0, -8.8, 0.4);
await tapWhen('Serve Breakfast', 'Serve Breakfast', 5);
await tapWhen('Continue', 'Continue', 120);
ok('the breakfast "Continue" prompt works on touch');
if (errors.length) throw new Error(`console.error: ${errors[0]}`);
root.unmount();
game.dispose();
console.log('\nScene 3 mobile interaction test passed');
process.exit(0);
