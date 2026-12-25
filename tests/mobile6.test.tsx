// Mobile (touch) test for Mission 2 Scene 2: no controls in the cinematics, then the driving HUD (joystick, Brake, Camera), and the Continue button on the Mission 2 Scene 1 banner.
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
  JSON.stringify({ scene1Complete: true, scene2Complete: true, scene3Complete: true, scene4Complete: true, m2s1Complete: true, home: '2bhk' }),
);

const { createElement, useSyncExternalStore } = await import('react');
const { createRoot } = await import('react-dom/client');
const { flushSync } = await import('react-dom');
const { Game } = await import('../src/game/game');
const { GameHud } = await import('../src/ui/GameHud');
const { m2bprobe } = await import('../src/game/mission2b');

const game = new Game(
  dom.window.document.getElementById('c') as unknown as HTMLCanvasElement,
  dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  { setSize() {}, render() {}, dispose() {} },
  { scene: 6 },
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

game.start();
await until('Mission 2 Scene 2 title', () => game.hud.get().mission === 'MISSION 2 – A NEW JOURNEY', 10);
ok('Mission 2 – Scene 2 started, mission title shown');
await until('showroom', () => m2bprobe.log.includes('2:showroom'), 260);
if (q('.joystick') || q('.act.interact') || q('.drive-panel')) throw new Error('touch controls during the cinematics');
ok('no touch controls or driving panel during the farewell and showroom cinematics');

// ---- the drive
await until('drive', () => m2bprobe.drive.active, 600);
await frame();
await frame();
if (!q('.joystick')) throw new Error('no joystick while driving');
const brake = q('.act.brake');
const camBtn = q('.act.camera');
if (!brake || !camBtn) throw new Error('missing Brake / Camera touch buttons');
if (q('.act.interact') || q('.act.run')) throw new Error('walking buttons are still shown while driving');
if (!q('.drive-panel')) throw new Error('no speed panel');
ok('driving HUD on touch: joystick, Brake and Camera buttons, speed panel; no Interact / Run');
if (!/take everyone home/i.test(game.hud.get().objective)) throw new Error('objective missing');
ok('objective "Let\'s take everyone home." shown');
// Brake button holds the touch brake while pressed
brake.dispatchEvent(new dom.window.Event('pointerdown', { bubbles: true }));
if (!game.input.touchBrake) throw new Error('Brake pointerdown did not set the brake');
brake.dispatchEvent(new dom.window.Event('pointerup', { bubbles: true }));
if (game.input.touchBrake) throw new Error('Brake pointerup did not release the brake');
ok('Brake button applies and releases the brake');
// Camera button toggles chase <-> cockpit
tapEl(camBtn);
await until('cockpit', () => game.hud.get().driving?.cam === 'Cockpit', 2);
ok('Camera button switches to the cockpit view');
tapEl(q('.act.camera') as Element);
await until('chase', () => game.hud.get().driving?.cam === 'Chase', 2);
// throttle through the joystick
game.input.joyY = 1;
for (let i = 0; i < 120; i++) await frame();
const kmh = game.hud.get().driving?.kmh ?? 0;
if (kmh < 10) throw new Error(`joystick forward gave only ${kmh} km/h`);
if (!/km\/h/.test(q('.drive-panel')?.textContent ?? '')) throw new Error('panel text');
game.input.joyY = 0;
ok(`joystick forward accelerates (${kmh} km/h shown on the panel)`);

// ---- the Mission 2 Scene 1 banner offers the way into this scene
game.hud.set({ driving: null, controls: false, banner: { title: 'MISSION 2 – SCENE 1 COMPLETE', sub: 'x', scene: 5 } });
await frame();
await frame();
const bl = [...ui.querySelectorAll('.banner-actions button')].map((b) => b.textContent);
if (!bl.includes('Continue to Mission 2 – Scene 2')) throw new Error(`banner buttons: ${bl.join('|')}`);
ok('Mission 2 Scene 1 banner offers "Continue to Mission 2 – Scene 2"');
if (errors.length) throw new Error(`console.error: ${errors[0]}`);
root.unmount();
game.dispose();
console.log('\nMission 2 Scene 2 mobile HUD test passed');
process.exit(0);
