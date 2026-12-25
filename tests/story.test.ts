// The whole story in one run: a fresh game started the way the menu starts it ({ story: true }), played from Scene 1 to the credits.
// Scenes are played with the same real input as the per-scene tests. Nothing here calls a continueTo* function or presses a banner button:
// every hand-over between scenes has to happen by itself.
import { JSDOM } from 'jsdom';
import type { Harness } from './scene2-play';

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
console.error = (...a: unknown[]) => {
  const t = a.map(String).join(' ');
  if (t.includes("HTMLCanvasElement's getContext()")) return;
  errors.push(t);
  origError(...a);
};

const { Game } = await import('../src/game/game');
const { STORY, FINALE, resumePoint, menuState } = await import('../src/game/story');
const { loadSave } = await import('../src/game/save');
const { playScene1 } = await import('./scene1-play');
const { playScene2 } = await import('./scene2-play');
const { playScene3 } = await import('./scene3-play');
const { playScene4 } = await import('./scene4-play');
const { playMission2 } = await import('./mission2-play');
const { playMission2b } = await import('./mission2b-play');
const { playMission2c } = await import('./mission2c-play');
const { playMission2d } = await import('./mission2d-play');
const { playMission2e } = await import('./mission2e-play');

let fails = 0;
const ok = (c: boolean, m: string): void => {
  if (!c) {
    fails++;
    console.error('FAIL - ' + m);
  } else console.log('  ok - ' + m);
};

ok(loadSave().scene1Complete === false && menuState(loadSave()) === 'start', 'a fresh browser: the menu offers START OUR JOURNEY');

const game = new Game(
  dom.window.document.getElementById('c') as unknown as HTMLCanvasElement,
  dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  { setSize() {}, render() {}, dispose() {} },
  { scene: 1, story: true },
);
let simT = performance.now();
const hooks: Array<() => void> = [];
const flush = () => new Promise<void>((r) => setImmediate(r));
async function frame(): Promise<void> {
  const cb = pending;
  simT += 1000 / 60;
  if (cb) cb(simT);
  await flush();
  for (const fn of hooks) fn();
}
const harness: Harness = {
  game,
  overlay: dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  storage: dom.window.localStorage,
  errors,
  frame,
  onFrame: (fn) => hooks.push(fn),
  step: (m) => console.log(`  ok - ${m}`),
  async until(name, cond, maxSeconds) {
    for (let i = 0; i < maxSeconds * 60; i++) {
      if (cond()) return;
      await frame();
    }
    const s = game.snapshot();
    throw new Error(`Timed out waiting for: ${name} (scene=${s.scene} stage=${s.stage} pos=${s.x.toFixed(1)},${s.y.toFixed(2)},${s.z.toFixed(1)})`);
  },
  async steer(x, z, tol = 0.5, maxSeconds = 40) {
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
    }
    const s = game.snapshot();
    throw new Error(`steer to (${x},${z}) timed out at ${s.x.toFixed(2)},${s.y.toFixed(2)},${s.z.toFixed(2)}`);
  },
};

// Every banner / end-card / title the player would see, in order, to prove there is never a manual hand-over.
const seenCards: string[] = [];
const sceneSeq: number[] = [];
let sawButtons = 0;
let sawEndButtons = 0;
const lastScene = { v: 0 };
hooks.push(() => {
  const hs = game.hud.get();
  if (hs.banner && !seenCards.includes(hs.banner.title)) seenCards.push(hs.banner.title);
  if (hs.banner && !hs.banner.auto && hs.banner.scene !== 4) sawButtons++;
  if (hs.endButtons) sawEndButtons++;
  const sc = game.snapshot().scene;
  if (sc !== lastScene.v) {
    lastScene.v = sc;
    sceneSeq.push(sc);
  }
});

const saveSnap: Array<{ scene: number; flags: Record<string, boolean | undefined>; storyScene?: number }> = [];
const checkpoint = (after: number): void => {
  const sv = loadSave();
  const def = STORY[after - 1];
  if (!def) throw new Error('bad scene ' + after);
  ok(sv[def.flag] === true, `scene ${after} (${def.title}) is saved as complete`);
  saveSnap.push({ scene: after, flags: { [def.flag]: sv[def.flag] }, storyScene: sv.storyScene });
};

game.start();
await playScene1(harness);
checkpoint(1);
await playScene2(harness);
ok(sceneSeq.includes(2) && game.snapshot().scene === 2, 'Scene 2 started by itself after Scene 1 (no Continue button pressed)');
checkpoint(2);
await playScene3(harness);
ok(sceneSeq.includes(3), 'Scene 3 started by itself after Scene 2');
checkpoint(3);
await playScene4(harness, { fromScene3: true, story: true });
ok(sceneSeq.includes(4), 'Scene 4 started by itself after Scene 3');
checkpoint(4);
await playMission2(harness);
ok(sceneSeq.includes(5), 'Mission 2 Scene 1 started by itself after Scene 4 (no "Continue to Mission 2" button)');
checkpoint(5);
await playMission2b(harness);
ok(sceneSeq.includes(6), 'Mission 2 Scene 2 started by itself');
checkpoint(6);
await playMission2c(harness);
ok(sceneSeq.includes(7), 'Mission 2 Scene 3 started by itself');
checkpoint(7);
await playMission2d(harness);
ok(sceneSeq.includes(8), 'Mission 2 Scene 4 started by itself');
checkpoint(8);
await playMission2e(harness, { story: true });
ok(sceneSeq.includes(9), 'the Final Scene started by itself');
checkpoint(9);

// ---- the finale: "Our story continues...", the credits, the completion screen ----
await harness.until('the finale title card', () => game.hud.get().finale?.phase === 'title', 30);
ok(game.snapshot().scene === FINALE, 'the finale follows the last scene by itself');
await harness.until('the credits', () => game.hud.get().finale?.phase === 'credits', 20);
ok(loadSave().storyDone !== true, 'the story is not marked complete until the credits are over');
await harness.until('the completion screen', () => game.hud.get().finale?.phase === 'done', 60);
const sv = loadSave();
ok(sv.storyDone === true, 'storyDone is saved after the credits');
ok(menuState(sv) === 'replay' && resumePoint(sv) === null, 'the menu now offers REPLAY OUR STORY');
ok(STORY.every((s) => sv[s.flag] === true), 'all nine scenes are saved as complete');

// ---- whole-run checks ----
ok(sawButtons === 0, `no Continue / Play again / Main menu card was ever shown between scenes (${sawButtons} frames)`);
ok(sawEndButtons === 0, 'the Scene 4 "Continue to Mission 2" end card never appeared');
const expectedOrder = [1, 2, 3, 4, 5, 6, 7, 8, 9, FINALE];
const compact = sceneSeq.filter((n, i) => n !== sceneSeq[i - 1]);
ok(JSON.stringify(compact) === JSON.stringify(expectedOrder), `scenes ran once each, in story order: ${compact.join(' → ')}`);
const doneCards = seenCards.filter((t) => /COMPLETE/.test(t));
ok(doneCards.length >= 7, `the completion cards appeared and closed by themselves (${doneCards.length} seen)`);
ok((loadSave().objectives ?? []).length >= 20, `mandatory objectives were recorded (${(loadSave().objectives ?? []).length})`);
const before = game.snapshot().scene;
for (let i = 0; i < 600; i++) await frame();
ok(game.snapshot().scene === before, 'nothing starts after the completion screen');
ok(errors.length === 0, `no console errors (${errors.length})`);
game.dispose();
if (fails) {
  console.error(`${fails} check(s) failed`);
  process.exit(1);
}
console.log('\nWhole-story playthrough passed');
process.exit(0);
