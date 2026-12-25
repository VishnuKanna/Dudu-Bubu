// Mobile (touch) test: renders the real HUD, walks into the entrance zone with the joystick state, and taps the Interact button.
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
const origError = console.error;
const errors: string[] = [];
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
type GameT = InstanceType<typeof Game>;

const game: GameT = new Game(
  dom.window.document.getElementById('c') as unknown as HTMLCanvasElement,
  dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  { setSize() {}, render() {}, dispose() {} },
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
  throw new Error(`Timed out: ${name}`);
}
const q = (sel: string): Element | null => ui.querySelector(sel);
const ok = (m: string) => console.log(`  ok - ${m}`);

game.start();
await until('control', () => game.snapshot().controls && game.snapshot().stage === 1, 90);
for (let i = 0; i < 5; i++) await frame();
if (!q('.joystick')) throw new Error('virtual joystick missing on touch devices');
if (!q('.act.interact')) throw new Error('Interact button missing on touch devices');
if (q('.legend')) throw new Error('keyboard legend should not show on touch devices');
ok('touch HUD shows joystick + Interact button, no keyboard legend');
if (q('.act.interact')?.classList.contains('active')) throw new Error('Interact should be idle away from the entrance');
if (q('.guide') === null) throw new Error('navigation indicator should be visible');
ok('navigation indicator visible; Interact button idle away from the entrance');

// Walk with joystick values only (what the touch joystick writes)
for (let i = 0; i < 60 * 40; i++) {
  const s = game.snapshot();
  const dx = 0 - s.x;
  const dz = -1.2 - s.z;
  if (Math.hypot(dx, dz) < 0.5) break;
  let diff = Math.atan2(dx, dz) - s.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  game.input.joyX = Math.abs(diff) < 0.05 ? 0 : -Math.sign(diff);
  game.input.joyY = Math.abs(diff) < 0.5 ? 1 : 0;
  await frame();
}
game.input.joyX = 0;
game.input.joyY = 0;
for (let i = 0; i < 5; i++) await frame();
const pill = q('.prompt');
if (!pill || pill.textContent !== 'Interact – Enter Building') throw new Error(`touch prompt wrong: ${pill?.textContent}`);
if (!q('.act.interact')?.classList.contains('active')) throw new Error('Interact button should light up in the zone');
if (q('.guide')) throw new Error('guide arrow should hide once the player is at the entrance');
ok('prompt "Interact – Enter Building" shown and the Interact button is active in the zone');

const btn = q('.act.interact') as HTMLElement;
btn.dispatchEvent(new dom.window.Event('pointerdown', { bubbles: true, cancelable: true }));
await until('doors opening from the tap', () => game.snapshot().entranceOpen > 0.3, 5);
await until('lobby', () => game.snapshot().stage === 3 && game.snapshot().controls, 60);
const s = game.snapshot();
if (s.z > -4.4) throw new Error('not in lobby');
if (Math.hypot(s.x - s.bubu.x, s.z - s.bubu.z) > 4) throw new Error('Bubu did not follow');
ok(`tapping Interact opened the doors and entered the lobby (z=${s.z.toFixed(1)}), Bubu followed`);
if (errors.length) throw new Error(`console.error: ${errors[0]}`);
root.unmount();
game.dispose();
console.log('\nMobile interaction test passed');
process.exit(0);
