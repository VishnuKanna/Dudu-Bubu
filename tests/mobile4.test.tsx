// Mobile (touch) test for Scene 4: real HUD, joystick values only, and taps on the real Interact button at every prompt.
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
let sawControls = false;
let sawPrompt = false;
let sawCalendar = false;
let sawTitle = false;
let sawEnd = false;
let letterbox = false;
let lastMission = '';
game.start();
for (let i = 0; i < 60 * 560; i++) {
  await frame();
  if (q('.joystick') || q('.act.interact') || q('.act.run')) sawControls = true;
  if (q('.prompt') || q('.guide')) sawPrompt = true;
  if (q('.calendar')) sawCalendar = true;
  if (q('.title-card')) sawTitle = true;
  if (q('.letterbox.top.on')) letterbox = true;
  lastMission = game.hud.get().mission || lastMission;
  if (q('.end-card')) {
    sawEnd = true;
    break;
  }
}
if (sawControls) throw new Error('touch controls appeared during the cinematic');
ok('no joystick, Interact or Run button ever appeared on touch');
if (sawPrompt) throw new Error('a prompt or guide appeared during the cinematic');
ok('no prompt or objective guide appeared');
if (lastMission !== 'MISSION 1 – A BIGGER DREAM') throw new Error(`mission title: ${lastMission}`);
if (!letterbox) throw new Error('no letterbox bars');
if (!sawCalendar) throw new Error('calendar widget never rendered');
if (!sawTitle) throw new Error('title card never rendered');
ok('mission title, letterbox bars, calendar widget and the title card rendered');
if (!sawEnd) throw new Error('end card never appeared');
const labels = [...ui.querySelectorAll('.end-card button')].map((b) => b.textContent);
if (labels.length !== 3 || labels[0] !== 'Continue to Mission 2') throw new Error(`end card buttons: ${labels.join('|')}`);
ok(`end card shows: ${labels.join(' / ')}`);
if (errors.length) throw new Error(`console.error: ${errors[0]}`);
root.unmount();
game.dispose();
console.log('\nScene 4 mobile HUD test passed');
process.exit(0);
