// Mobile (touch) test for the Mission 2 final scene: the Interact prompts (answer the call, open the laptop), the driving HUD,
// the split-screen call overlay, the laptop inbox taps and the banners that lead into and out of the scene.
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
void pending;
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
  JSON.stringify({ scene1Complete: true, scene2Complete: true, scene3Complete: true, scene4Complete: true, m2s1Complete: true, m2s2Complete: true, m2s3Complete: true, m2s4Complete: true, home: '2bhk' }),
);

const { createElement, useSyncExternalStore } = await import('react');
const { createRoot } = await import('react-dom/client');
const { flushSync } = await import('react-dom');
const { Game } = await import('../src/game/game');
const { GameHud } = await import('../src/ui/GameHud');
const { inboxLog, resetInboxBridge } = await import('../src/game/inbox');

const game = new Game(
  dom.window.document.getElementById('c') as unknown as HTMLCanvasElement,
  dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  { setSize() {}, render() {}, dispose() {} },
  { scene: 8 },
);
function Hud() {
  const hud = useSyncExternalStore(game.hud.subscribe, game.hud.get);
  return createElement(GameHud, { game, hud, onExit: () => {}, onReplay: () => {} });
}
const ui = dom.window.document.getElementById('ui') as HTMLElement;
const root = createRoot(ui);
flushSync(() => root.render(createElement(Hud)));

const flush = () => new Promise<void>((r) => setTimeout(r, 0));
const frames = async (n: number): Promise<void> => {
  for (let i = 0; i < n; i++) await flush();
};
let fails = 0;
const ok = (c: boolean, m: string): void => {
  if (!c) {
    fails++;
    console.error('FAIL - ' + m);
  } else console.log('  ok - ' + m);
};
const q = (s: string): Element | null => ui.querySelector(s);
const hudSet = (p: Parameters<typeof game.hud.set>[0]): void => {
  flushSync(() => game.hud.set(p));
};
const tapEl = (el: Element): void => {
  flushSync(() => {
    el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  });
};

// ---- on foot: the "Answer call" and "Open Laptop" prompts on a phone
hudSet({ controls: true, hud: true, driving: null, prompt: 'E – Answer call', promptTouch: 'Answer call' });
await frames(3);
ok(!!q('.joystick'), 'walking joystick is shown');
ok((q('.prompt')?.textContent ?? '') === 'Interact – Answer call', `touch prompt reads "${q('.prompt')?.textContent}"`);
ok(q('.act.interact')?.classList.contains('active') === true, 'the Interact button lights up for the call');
hudSet({ prompt: 'E – Open Laptop', promptTouch: 'Open Laptop' });
await frames(3);
ok((q('.prompt')?.textContent ?? '') === 'Interact – Open Laptop', `touch prompt reads "${q('.prompt')?.textContent}"`);
ok(!ui.textContent?.includes('E – Open Laptop'), 'no keyboard wording is shown on a touch screen');
hudSet({ prompt: null, promptTouch: null });
await frames(3);
ok(!q('.prompt'), 'prompt disappears when it ends');

// ---- the playable drive: joystick steering, Brake, Camera, speed readout
hudSet({ controls: true, driving: { kmh: 42, gear: 'D', cam: 'Chase', braking: false, message: null } });
await frames(3);
ok(!!q('.joystick') && !!q('.act.brake') && !!q('.act.camera'), 'driving: joystick, Brake and Camera buttons');
ok(!q('.act.interact'), 'driving: no Interact button');
ok((q('.drive-panel')?.textContent ?? '').includes('42'), 'driving: speed readout shown');
hudSet({ driving: null, controls: false });

// ---- the split-screen call overlay (portrait phone)
hudSet({ call: { left: { name: 'Dudu', place: 'Home' }, right: { name: 'Bubu', place: 'UAE' }, seconds: 83 }, controls: false });
await frames(3);
const call = q('.call-overlay')?.textContent ?? '';
ok(call.includes('Dudu') && call.includes('Home') && call.includes('Bubu') && call.includes('UAE') && call.includes('01:23'), `call overlay: ${call}`);
hudSet({ call: null, notice: { title: 'Bubu', body: 'Waiting for you ❤️' } });
await frames(3);
ok((q('.notice')?.textContent ?? '').includes('Waiting for you'), 'phone notification card shown');
hudSet({ notice: null });

// ---- the laptop inbox: nothing happens until the player taps
resetInboxBridge();
const item = (id: string, from: string, subject: string, unread: boolean) => ({
  id,
  from,
  subject,
  preview: 'preview',
  unread,
  mail: { kind: 'other' as const, from, subject, fields: [] as Array<[string, string]>, body: ['body'], sign: [] as string[] },
});
hudSet({
  inbox: { phase: 'inbox', items: [item('news', 'Northwind Digest (fictional)', 'Weekly', false), item('adcb', 'ADCB Recruitment Team', 'Congratulations – Selection Confirmation', true)], openId: null, canMinimise: false },
});
await frames(3);
ok(!!q('.email-screen.inbox'), 'inbox opens');
ok(q('.mail-list')?.querySelectorAll('button.mail-row').length === 2, 'two tappable email rows');
ok((q('.email-screen')?.textContent ?? '').includes('Fictional emails'), 'fictional notice shown') ;
ok(inboxLog.opened.length === 0, 'nothing is opened until the player taps');
const mini = Array.from(ui.querySelectorAll('button')).find((b) => /minimise/i.test(b.textContent ?? ''));
ok(!mini || (mini as HTMLButtonElement).disabled, 'Minimise is disabled until the email is read');

// ---- the banners
hudSet({ inbox: null, banner: { title: 'MISSION 2 – SCENE 4 COMPLETE', sub: 'x', scene: 8 } });
await frames(3);
const bl = [...ui.querySelectorAll('.banner-actions button')].map((b) => b.textContent);
ok(bl.includes('Continue to Mission 2 – Final Scene'), 'Scene 4 banner offers "Continue to Mission 2 – Final Scene"');
hudSet({ banner: { title: 'MISSION 2 – COMPLETE', sub: 'UNTIL WE MEET AGAIN ❤️', scene: 9 } });
await frames(3);
const fb = [...ui.querySelectorAll('.banner-actions button')].map((b) => b.textContent ?? '');
ok((q('.banner-ribbon')?.textContent ?? '') === 'MISSION 2 – COMPLETE', 'final banner title');
ok(fb.length === 2 && fb.includes('Play again') && fb.includes('Main menu'), `final banner offers only Play again and Main menu (${fb.join('|')})`);
ok(!fb.some((b) => /Mission 3|Next|Continue/i.test(b)), 'no button starts another mission');
ok(!q('.banner-actions .btn.primary.wide'), 'no continue button');
void tapEl;

root.unmount();
game.dispose();
const real = errors.filter((e) => !e.includes('not wrapped in act'));
ok(real.length === 0, `no console errors (${real.length})`);
if (fails) {
  console.error(`${fails} check(s) failed`);
  process.exit(1);
}
console.log('mobile9 passed');
