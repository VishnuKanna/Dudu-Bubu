// Mobile (touch) test for Mission 2 Scene 3: no controls in the cinematics, the driving HUD with a camera cycle,
// then on foot: Interact (hold hands), the photograph context button, the touch viewfinder, the album and the Mission 2 Scene 2 banner.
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
  JSON.stringify({ scene1Complete: true, scene2Complete: true, scene3Complete: true, scene4Complete: true, m2s1Complete: true, m2s2Complete: true, home: '2bhk' }),
);

const { createElement, useSyncExternalStore } = await import('react');
const { createRoot } = await import('react-dom/client');
const { flushSync } = await import('react-dom');
const { Game } = await import('../src/game/game');
const { GameHud } = await import('../src/ui/GameHud');
const { m2cprobe } = await import('../src/game/mission2c');

const game = new Game(
  dom.window.document.getElementById('c') as unknown as HTMLCanvasElement,
  dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  { setSize() {}, render() {}, dispose() {} },
  { scene: 7 },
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
const frames = async (n: number): Promise<void> => {
  for (let i = 0; i < n; i++) await frame();
};

game.start();
await until('Mission 2 Scene 3 title', () => game.hud.get().mission === 'MISSION 2 – A JOURNEY HOME', 10);
ok('Mission 2 – Scene 3 started, mission title shown');
await until('calendar', () => !!game.hud.get().calendar, 10);
if (q('.joystick') || q('.act.interact') || q('.drive-panel')) throw new Error('touch controls during the calendar cinematic');
ok('no touch controls during the five-months-later cinematic');

// ---- the drive
await until('drive', () => m2cprobe.drive.active, 600);
await frames(3);
if (!q('.joystick')) throw new Error('no joystick while driving');
const brake = q('.act.brake');
const camBtn = q('.act.camera');
if (!brake || !camBtn) throw new Error('missing Brake / Camera touch buttons');
if (q('.act.interact') || q('.act.run') || q('.act.context')) throw new Error('walking buttons are shown while driving');
if (!q('.drive-panel')) throw new Error('no speed panel');
ok('driving HUD on touch: joystick, Brake and Camera buttons, speed panel; no Interact / Run / Photograph');
const modes: string[] = [];
for (let i = 0; i < 5; i++) {
  tapEl(q('.act.camera') as Element);
  await frames(8);
  const c = game.hud.get().driving?.cam;
  if (c && !modes.includes(c)) modes.push(c);
}
if (modes.length < 5) throw new Error(`camera button cycled ${modes.join(',')}`);
ok(`Camera button cycles ${modes.join(' → ')}`);
game.input.joyY = 1;
await frames(120);
const kmh = game.hud.get().driving?.kmh ?? 0;
if (kmh < 10) throw new Error(`joystick forward gave only ${kmh} km/h`);
game.input.joyY = 0;
ok(`joystick accelerates (${kmh} km/h)`);

// ---- the first stop, on foot
const p = m2cprobe.phys;
const country = m2cprobe.country;
if (!p || !country) throw new Error('state');
const stop = country.stops.a;
m2cprobe.autoInput = (ph) => {
  let tz = -6.1;
  const into = ph.x - (stop.area.x0 + 6);
  if (into > 0) tz = -6.1 + (stop.spot.z + 6.1) * Math.max(0, Math.min(1, into / 22));
  const dx = stop.spot.x - ph.x;
  let vMax = Math.min(22, Math.max(0, dx * 0.4 - 1));
  if (dx < 25) vMax = Math.min(vMax, Math.max(2.2, dx * 0.32));
  if (dx < 0.6 || ph.x > stop.spot.x + 0.4) vMax = 0;
  if (Math.abs(ph.x - 640) < 40) vMax = Math.min(vMax, 8.5);
  const wantYaw = Math.max(-0.5, Math.min(0.5, (ph.z - tz) * 0.22));
  const steer = Math.max(-1, Math.min(1, (ph.yaw - wantYaw) * 2.8));
  const err = vMax - ph.v;
  const b = err < -1.4 || (vMax === 0 && ph.v > 0.2);
  return { throttle: b ? 0 : Math.max(-0.2, Math.min(1, err * 0.55)), steer, brake: b };
};
await until('first stop', () => !m2cprobe.drive.active, 300);
m2cprobe.autoInput = null;
await until('on foot', () => game.hud.get().controls && !game.hud.get().driving && game.hud.get().letterbox === false, 80);
await frames(80);
if (!q('.act.interact') || !q('.joystick')) throw new Error('no touch walking controls at the viewpoint');
const ctx = q('.act.context');
if (!ctx) throw new Error('no touch "Take a photograph" button');
ok(`on foot: joystick, Interact and the "${ctx.getAttribute('aria-label')}" touch button`);
if (!/hold bubu/i.test(game.hud.get().prompt ?? '') && !/hold bubu/i.test(q('.act.interact')?.textContent ?? '') && !/hold bubu/i.test(ui.textContent ?? '')) throw new Error(`no hold-hands prompt: ${game.hud.get().prompt}`);
if (!/Hold Bubu/i.test(game.hud.get().promptTouch ?? '')) throw new Error(`touch prompt: ${game.hud.get().promptTouch}`);
ok(`touch prompt: ${game.hud.get().promptTouch}`);
tapEl(q('.act.interact') as Element);
await frames(20);
if (!m2cprobe.hold.on) throw new Error('Interact did not hold hands');
ok("tapping Interact holds Bubu's hand");
tapEl(q('.act.interact') as Element);
await frames(20);
if (m2cprobe.hold.on) throw new Error('Interact did not release');
ok('tapping Interact again releases it');

// ---- the touch viewfinder
tapEl(q('.act.context') as Element);
await until('viewfinder', () => !!q('.vf-bottom'), 8);
if (q('.joystick')) throw new Error('walking joystick is shown over the viewfinder');
const chips = [...ui.querySelectorAll('.vf-subjects .chip')];
const shutter = q('.shutter');
if (chips.length < 5 || !shutter) throw new Error(`viewfinder: ${chips.length} chips, shutter ${!!shutter}`);
ok(`viewfinder on touch: ${chips.length} subject chips, shutter, angle arrows`);
const n0 = game.hud.get().album.length;
tapEl(chips[1] as Element);
await frames(6);
tapEl(q('.shutter') as Element);
await frames(10);
if (game.hud.get().album.length !== n0 + 1) throw new Error('shutter tap did not add a photograph');
if (!q('.photo-preview')) throw new Error('no photo preview card');
ok('tapping a chip and the shutter takes a photograph; the preview card appears');
const done = [...ui.querySelectorAll('.vf-actions button')].find((b) => /done/i.test(b.textContent ?? ''));
if (!done) throw new Error('no Done button');
for (const i of [0, 2]) {
  tapEl([...ui.querySelectorAll('.vf-subjects .chip')][i] as Element);
  await frames(5);
  tapEl(q('.shutter') as Element);
  await frames(40);
}
tapEl(done);
await until('viewfinder closed', () => !q('.vf-bottom'), 6);
tapEl(q('.album-btn') as Element);
await frames(6);
if (!q('.album-item')) throw new Error('album did not open');
ok(`album opens from its button (${ui.querySelectorAll('.album-item').length} photographs)`);
game.toggleAlbum(false);
await frames(4);

// ---- the Mission 2 Scene 2 banner offers the way into this scene
game.hud.set({ driving: null, controls: false, camera: null, album: [], banner: { title: 'MISSION 2 – SCENE 2 COMPLETE', sub: 'x', scene: 6 } });
await frames(3);
const bl = [...ui.querySelectorAll('.banner-actions button')].map((b) => b.textContent);
if (!bl.includes('Continue to Mission 2 – Scene 3')) throw new Error(`banner buttons: ${bl.join('|')}`);
ok('Mission 2 Scene 2 banner offers "Continue to Mission 2 – Scene 3"');
// ---- the fictional in-game email (inbox, then the opened message with its fiction notice)
game.hud.set({ banner: null, email: 'inbox' });
await frames(3);
const inbox = ui.querySelector('.email-screen')?.textContent ?? '';
if (!inbox.includes('Khalifa University Admissions') || !inbox.includes('Selection Confirmation – Khalifa University')) throw new Error('inbox row missing');
if (!q('.mail-list li.unread')) throw new Error('the Khalifa email is not marked unread');
game.hud.set({ email: 'open' });
await frames(3);
const mail = ui.querySelector('.email-screen')?.textContent ?? '';
for (const frag of ['From:', 'Khalifa University Admissions', 'Subject:', 'Selection Confirmation – Khalifa University', 'Dear Bubu,', 'Congratulations!', 'We are pleased to inform you that you have been selected for an opportunity at Khalifa University, UAE.', 'We congratulate you on this achievement and look forward to welcoming you.', 'Best regards,', 'Admissions Team', 'Khalifa University', 'Fictional email shown as part of the story. It is not a real message or admission document.']) {
  if (!mail.includes(frag)) throw new Error(`email text missing: ${frag}`);
}
ok('the email screen shows the exact fictional message, readable on a phone, with its fiction notice');
game.hud.set({ email: null });
if (errors.length) throw new Error(`console.error: ${errors[0]}`);
root.unmount();
game.dispose();
console.log('\nMission 2 Scene 3 mobile HUD test passed');
process.exit(0);
