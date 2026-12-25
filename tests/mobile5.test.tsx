// Mobile (touch) + chain test for Mission 2 Scene 1: Scene 4 end card -> "Continue to Mission 2" -> wake-up -> gym with the real touch HUD.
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
dom.window.localStorage.setItem(
  'dudu-bubu-save-v1',
  JSON.stringify({ scene1Complete: true, scene2Complete: true, scene3Complete: true, scene4Complete: false }),
);

const { createElement, useSyncExternalStore } = await import('react');
const { createRoot } = await import('react-dom/client');
const { flushSync } = await import('react-dom');
const { Game } = await import('../src/game/game');
const { GameHud } = await import('../src/ui/GameHud');

const game = new Game(
  dom.window.document.getElementById('c') as unknown as HTMLCanvasElement,
  dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  { setSize() {}, render() {}, dispose() {} },
  { scene: 4 },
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
const q = (sel: string): Element | null => ui.querySelector(sel);
const ok = (m: string) => console.log(`  ok - ${m}`);
async function until(name: string, cond: () => boolean, seconds: number): Promise<void> {
  for (let i = 0; i < seconds * 60; i++) {
    if (cond()) return;
    await frame();
  }
  throw new Error(`timed out waiting for: ${name}`);
}
const tapEl = (el: Element): void => {
  el.dispatchEvent(new dom.window.Event('pointerdown', { bubbles: true }));
  el.dispatchEvent(new dom.window.Event('pointerup', { bubbles: true }));
  el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
};

// ---- chain: Scene 4 -> end card -> Continue to Mission 2
game.start();
await until('Scene 4 end card', () => !!q('.end-card'), 560);
const labels = [...ui.querySelectorAll('.end-card button')].map((b) => b.textContent);
if (!labels.includes('Continue to Mission 2')) throw new Error(`end card buttons: ${labels.join('|')}`);
ok('Scene 4 end card offers "Continue to Mission 2"');
const cont = [...ui.querySelectorAll('.end-card button')].find((b) => b.textContent === 'Continue to Mission 2');
if (!cont) throw new Error('no continue button');
tapEl(cont);
await until('Mission 2 title', () => game.hud.get().mission === 'MISSION 2 – OUR EVERYDAY ROUTINE', 10);
ok('Mission 2 started from the Scene 4 end card, mission title shown');
if (q('.end-card')) throw new Error('end card still visible');
if (q('.joystick') || q('.act.interact')) throw new Error('touch controls during the wake-up cinematic');
ok('no touch controls during the wake-up cinematic');

// ---- gym with touch controls
await until('gym control', () => !!game.hud.get().controls && /Work out together/.test(game.hud.get().objective), 200);
await frame();
if (!q('.joystick')) throw new Error('no joystick in the gym');
const interact = q('.act.interact');
if (!interact) throw new Error('no Interact button in the gym');
if (interact.className.includes('active')) throw new Error('Interact button is lit while nowhere near equipment');
ok('joystick visible; Interact button inactive away from equipment');
if (q('.prompt')) throw new Error('a prompt is showing away from equipment');

// walk to the treadmill (private fields are reachable at runtime)
const priv = game as unknown as {
  dudu: { place(x: number, z: number, y: number, h: number): void };
  mover: { x: number; z: number; heading: number };
};
priv.dudu.place(907.4, -16.1, 0, Math.PI);
priv.mover.x = 907.4;
priv.mover.z = -16.1;
priv.mover.heading = Math.PI;
await until('treadmill prompt', () => !!q('.prompt') && /Treadmill/.test(q('.prompt')?.textContent ?? ''), 4);
if (!(q('.act.interact')?.className ?? '').includes('active')) throw new Error('Interact button not lit at the treadmill');
ok(`prompt near equipment: "${q('.prompt')?.textContent}", Interact button lit`);
tapEl(q('.act.interact') as Element);
await until('workout panel', () => !!q('.workout'), 5);
const btns = [...ui.querySelectorAll('.workout-actions button')].map((b) => b.textContent);
if (btns.length < 2) throw new Error(`workout touch buttons: ${btns.join('|')}`);
ok(`treadmill panel with touch buttons: ${btns.join(' / ')}`);
const faster = [...ui.querySelectorAll('.workout-actions button')][0];
if (faster) tapEl(faster);
await frame();
const finish = [...ui.querySelectorAll('.workout-actions button')].find((b) => /finish|stop/i.test(b.textContent ?? ''));
if (!finish) throw new Error('no finish/stop touch button');
tapEl(finish);
await until('control returned', () => !q('.workout') && !!q('.joystick'), 12);
ok('tapping Stop returns control with the joystick');
if (errors.length) throw new Error(`console.error: ${errors[0]}`);
root.unmount();
game.dispose();
console.log('\nMission 2 Scene 1 mobile HUD + chain test passed');
process.exit(0);
