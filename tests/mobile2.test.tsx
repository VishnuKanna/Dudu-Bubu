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
  { scene: 2 },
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
await until('control', () => game.snapshot().scene === 2 && game.snapshot().controls, 120);
for (let i = 0; i < 5; i++) await frame();
if (!q('.joystick') || !q('.act.interact') || !q('.act.run')) throw new Error('touch controls missing in Scene 2');
if (q('.legend')) throw new Error('keyboard legend must not show on touch devices');
ok('Scene 2 shows the virtual joystick, Interact and Run buttons on touch devices');
await until('dinner objective', () => game.hud.get().objective === "Objective: Let's have dinner together.", 30);
await steer(311, -8.4, 0.5);
await tapWhen('Sit for Dinner', 'Sit for Dinner');
await tapWhen('Start dinner', 'Start dinner', 60);
await tapWhen('Another bite', 'Another bite', 80);
await until('control after dinner', () => game.snapshot().controls && game.hud.get().objective === "Objective: Let's clear the table.", 80);
await tapWhen('Clear the Table', 'Clear the Table', 10);
await until('bed objective', () => game.hud.get().objective === "Objective: Let's get ready for bed." && game.snapshot().controls, 30);
await until('bedroom guide arrow', () => q('.guide')?.textContent?.includes('Bedroom') === true, 3);
ok('bedroom guide arrow is shown on the touch HUD');
await steer(312.6, -5.8, 0.5);
await tapWhen('Enter Bedroom', 'Enter Bedroom', 5);
await until('bedroom entered', () => game.snapshot().x > 316, 30);
ok('tapping Interact entered the bedroom');
if (errors.length) throw new Error(`console.error: ${errors[0]}`);
root.unmount();
game.dispose();
console.log('\nScene 2 mobile interaction test passed');
process.exit(0);
