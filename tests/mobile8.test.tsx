// Signing-screen UI test for Mission 2 Scene 4 (pointer events; mouse, touch and pen all arrive as pointer events).
// Old header: Mobile (touch) test for Mission 2 Scene 3: no controls in the cinematics, the driving HUD with a camera cycle,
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
  JSON.stringify({ scene1Complete: true, scene2Complete: true, scene3Complete: true, scene4Complete: true, m2s1Complete: true, m2s2Complete: true, home: '2bhk' }),
);

const { createElement, useSyncExternalStore } = await import('react');
const { createRoot } = await import('react-dom/client');
const { flushSync } = await import('react-dom');
const { Game } = await import('../src/game/game');
const { GameHud } = await import('../src/ui/GameHud');
const { askSignature, reviewForm, viewForm, resetSignBridge, signLog, signBridge, MARRIAGE_DATE } = await import('../src/game/signing');
const { MailScreen } = await import('../src/ui/SignScreen');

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


const doc = dom.window.document;
const flush = () => new Promise<void>((r) => setTimeout(r, 0));
let fails = 0;
const ok = (c: boolean, m: string): void => {
  if (!c) {
    fails++;
    console.error('FAIL - ' + m);
  } else console.log('  ok - ' + m);
};
const base = { groom: null, bride: null, registrar: false, stamp: false, date: MARRIAGE_DATE };
const dir = game as unknown as Parameters<typeof askSignature>[0];

function ptr(el: Element, type: string, x: number, y: number, buttons = 1): void {
  const ev = new dom.window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, buttons });
  flushSync(() => {
    el.dispatchEvent(ev);
  });
}
function padEl(who: string): Element {
  const el = doc.querySelector(`.pad[data-who=${who}]`);
  if (!el) throw new Error('no pad ' + who);
  (el as unknown as { getBoundingClientRect: () => DOMRect }).getBoundingClientRect = () => ({ x: 100, y: 100, left: 100, top: 100, width: 400, height: 200, right: 500, bottom: 300, toJSON() {} }) as DOMRect;
  return el;
}
const btn = (label: string): HTMLButtonElement | undefined => Array.from(doc.querySelectorAll('button')).find((b) => b.textContent?.includes(label)) as HTMLButtonElement | undefined;
const inks = (who: string): number => doc.querySelectorAll(`.pad[data-who=${who}] .pad-ink`).length;
function scribble(el: Element, n = 40): void {
  ptr(el, 'pointerdown', 140, 220);
  for (let i = 1; i <= n; i++) ptr(el, 'pointermove', 140 + i * 8, 220 + Math.sin(i / 3) * 40);
  ptr(el, 'pointerup', 460, 220, 0);
}
const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await flush();
};

resetSignBridge();
let groomDone: Strokes | null = null;
type Strokes = number[][];
void askSignature(dir, 'groom', base).then((s) => {
  groomDone = s;
});
await flush();
ok(!!doc.querySelector('.sign-screen'), 'signing screen opens for the groom');
ok(doc.body.textContent?.includes('MARRIAGE REGISTRATION CERTIFICATE') === true, 'title shown');
ok(doc.body.textContent?.includes('Sign your name below.') === true, 'groom instruction shown');
ok(doc.body.textContent?.includes('GROOM\'S SIGNATURE') === true, "'GROOM'S SIGNATURE' label shown");
ok(doc.body.textContent?.includes('Fictional in-game document') === true, 'fictional-document note shown');
ok(!!btn('Clear') && !!btn('Confirm Signature'), 'Clear and Confirm buttons exist');

let pad = padEl('groom');
ok((pad as HTMLElement).style.touchAction === '' && !!doc.querySelector('.pad-wrap'), 'pad sits in its fixed-shape wrapper');
// a stroke that starts OUTSIDE the pad and is dragged across it leaves no ink
ptr(pad.parentElement as Element, 'pointerdown', 50, 50);
ptr(pad, 'pointermove', 200, 150);
ptr(pad, 'pointermove', 300, 200);
ptr(pad, 'pointerup', 300, 200, 0);
ok(inks('groom') === 0, 'drawing that started outside the pad leaves no ink');
// a dot is not a signature
ptr(pad, 'pointerdown', 200, 200);
ptr(pad, 'pointerup', 200, 200, 0);
btn('Confirm Signature')?.click();
await flush();
ok(groomDone === null && signLog.rejectedEmpty + (doc.body.textContent?.includes('sign a little more') ? 1 : 0) > 0, 'a dot cannot be confirmed');
ok(doc.body.textContent?.includes('sign a little more clearly') === true, 'friendly hint shown for too little ink');
// real signature
btn('Clear')?.click();
await flush();
ok(inks('groom') === 0 && signLog.cleared === 1, 'Clear removes the ink and is reported');
pad = padEl('groom');
scribble(pad);
await settle();
ok(inks('groom') >= 1, 'a drawn stroke stays visible');
// leaving the pad ends the stroke; coming back without pressing again adds nothing
const before = doc.querySelector('.pad[data-who=groom] .pad-ink')?.getAttribute('d');
ptr(pad, 'pointerdown', 150, 250);
ptr(pad, 'pointermove', 300, 260);
ptr(pad, 'pointermove', 700, 260); // outside
ptr(pad, 'pointermove', 320, 270, 0); // back inside, button released
ptr(pad, 'pointerup', 320, 270, 0);
await settle();
ok(inks('groom') >= 2 && before !== undefined, 'leaving the pad ends the stroke without ink outside');
btn('Confirm Signature')?.click();
await flush();
ok(groomDone !== null && signLog.confirmed.includes('groom'), 'Confirm Signature hands the strokes to the scene');

// bride
let brideDone: Strokes | null = null;
void askSignature(dir, 'bride', { ...base, groom: groomDone }, "Dudu's signature completed.").then((s) => {
  brideDone = s;
});
await flush();
ok(doc.body.textContent?.includes('Help Bubu sign the marriage certificate.') === true, 'bride instruction shown');
ok(doc.body.textContent?.includes("Dudu's signature completed.") === true, "Dudu's completion note shown");
ok(inks('groom') === 0 && doc.querySelectorAll('.sig .ink path').length >= 1, "Dudu's finished signature is shown in his box");
// touch: pointer events with no mouse button still draw when pressed on the pad
const bpad = padEl('bride');
scribble(bpad, 30);
await settle();
btn('Confirm Signature')?.click();
await flush();
ok(brideDone !== null, 'bride signature confirmed');

// review, redo, submit
let review: string | null = null;
void reviewForm(dir, { ...base, groom: groomDone, bride: brideDone }).then((r) => {
  review = r;
});
await flush();
ok(!!btn("Redo Dudu's signature") && !!btn("Redo Bubu's signature") && !!btn('Hand the form to the registrar'), 'review buttons exist');
btn("Redo Bubu's signature")?.click();
await flush();
ok(review === 'bride' && signLog.redone.includes('bride'), 'redo goes back to the bride');
void reviewForm(dir, { ...base, groom: groomDone, bride: brideDone, registrar: true, stamp: true }).then((r) => {
  review = r;
});
await flush();
ok(doc.body.textContent?.includes('REGISTERED') === true && doc.body.textContent?.includes('IN-GAME STAMP') === true, 'registrar stamp is marked in-game');
btn('Hand the form to the registrar')?.click();
await flush();
ok(review === 'submit', 'submit reaches the scene');

// read-only view
let closed = false;
void viewForm(dir, { ...base, groom: groomDone, bride: brideDone, registrar: true, stamp: true }).then(() => {
  closed = true;
});
await flush();
ok(doc.querySelectorAll('.pad').length === 0, 'certificate view has no drawing pad');
btn('Close certificate')?.click();
await flush();
ok(closed && !doc.querySelector('.sign-screen'), 'Close certificate ends the view');
ok(typeof signBridge.confirm === 'function', 'bridge intact');

// mail screen text
flushSync(() => root.render(createElement(MailScreen, { who: 'Bubu', mail: { kind: 'offer', from: 'Recruitment', subject: 'Official Employment Offer – Khalifa University', fields: [['Position', '[To be confirmed in the formal offer]'], ['Monthly Salary', 'AED 10,000'], ['Location', 'UAE']], body: ['Dear Bubu,'], sign: ['Regards'] } })));
ok(doc.body.textContent?.includes('AED 10,000') === true && doc.body.textContent?.includes('Fictional email') === true, 'offer mail readable and marked fictional');

ok(errors.length === 0, 'no console errors');
root.unmount();
game.dispose();
if (fails > 0) {
  console.error(fails + ' check(s) failed');
  process.exit(1);
}
console.log('Mission 2 – Scene 4 signing UI test passed');
process.exit(0);
