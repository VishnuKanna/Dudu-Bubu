// Automatic progression must never skip the player's part. Every playable scene is started in story mode and left completely alone for
// ten minutes of game time (no key, no tap, no steering): none of them may complete or move on by itself.
// Also: resuming from a save starts the right scene, and a saved checkpoint is always the start of a scene.
import { JSDOM } from 'jsdom';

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
const { STORY, resumePoint } = await import('../src/game/story');
const { loadSave } = await import('../src/game/save');
type SceneArg = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

let fails = 0;
const ok = (c: boolean, m: string): void => {
  if (!c) {
    fails++;
    console.error('FAIL - ' + m);
  } else console.log('  ok - ' + m);
};
const flagsUpTo = (n: number): Record<string, boolean> => Object.fromEntries(STORY.slice(0, n).map((s) => [s.flag, true]));

let simT = performance.now();
const flush = () => new Promise<void>((r) => setImmediate(r));
async function frames(n: number, each?: () => void): Promise<void> {
  for (let i = 0; i < n; i++) {
    const cb = pending;
    simT += 1000 / 60;
    if (cb) cb(simT);
    await flush();
    each?.();
  }
}
function boot(scene: SceneArg): InstanceType<typeof Game> {
  const game = new Game(
    dom.window.document.getElementById('c') as unknown as HTMLCanvasElement,
    dom.window.document.getElementById('overlay') as unknown as HTMLElement,
    { setSize() {}, render() {}, dispose() {} },
    { scene, story: true },
  );
  game.start();
  return game;
}

// ---- 1. idle in each playable scene ----
for (const def of STORY.filter((s) => s.kind === 'playable')) {
  dom.window.localStorage.setItem('dudu-bubu-save-v1', JSON.stringify({ ...flagsUpTo(def.id - 1), home: def.id > 4 ? '2bhk' : 'old' }));
  const game = boot(def.id);
  let banners = 0;
  let scenesSeen = new Set<number>();
  let gotControl = false;
  await frames(600 * 60, () => {
    const hs = game.hud.get();
    if (hs.banner) banners++;
    if (hs.controls) gotControl = true;
    scenesSeen.add(game.snapshot().scene);
  });
  const sv = loadSave();
  ok(sv[def.flag] !== true, `Scene ${def.id} (${def.title}) did not complete by itself in 10 minutes of no input`);
  ok(scenesSeen.size === 1 && game.snapshot().scene === def.id, `Scene ${def.id}: the next scene did not start by itself`);
  ok(banners === 0, `Scene ${def.id}: no completion card appeared without the objectives`);
  ok(sv.storyScene === def.id, `Scene ${def.id}: the checkpoint is the start of this scene (${String(sv.storyScene)})`);
  if (def.id !== 9 && def.id !== 6 && def.id !== 7 && def.id !== 8) ok(gotControl, `Scene ${def.id}: the player was handed control`);
  game.dispose();
  scenesSeen = new Set();
}

// ---- 2. resume: the saved progress decides the scene ----
for (const done of [0, 3, 4, 7]) {
  dom.window.localStorage.setItem('dudu-bubu-save-v1', JSON.stringify({ ...flagsUpTo(done), home: done >= 4 ? '2bhk' : 'old' }));
  const at = resumePoint(loadSave());
  const game = boot((at ?? 1) as SceneArg);
  await frames(120);
  ok(at === done + 1 && game.snapshot().scene === done + 1, `with ${done} scene(s) done, CONTINUE starts scene ${done + 1} (running scene ${game.snapshot().scene})`);
  ok(loadSave()[STORY[done]?.flag ?? 'scene1Complete'] !== true, 'resuming does not mark the resumed scene complete');
  game.dispose();
}

// ---- 3. a completed scene starts its successor exactly once ----
{
  dom.window.localStorage.setItem('dudu-bubu-save-v1', JSON.stringify({ ...flagsUpTo(3), home: 'old' }));
  const game = boot(4);
  const starts: number[] = [];
  let last = 0;
  await frames(60 * 600, () => {
    const sc = game.snapshot().scene;
    if (sc !== last) {
      last = sc;
      starts.push(sc);
    }
  });
  ok(starts[0] === 4 && starts[1] === 5 && starts.filter((n) => n === 5).length === 1, `Scene 4 hands over to Mission 2 Scene 1 once (${starts.join(' → ')})`);
  game.dispose();
}

ok(errors.length === 0, `no console errors (${errors.length})`);
if (fails) {
  console.error(`${fails} check(s) failed`);
  process.exit(1);
}
console.log('\nstory gating passed');
process.exit(0);
