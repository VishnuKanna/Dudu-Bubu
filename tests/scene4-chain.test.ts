// Chain test: Scene 3 is played start to finish, then Scene 4 must begin by itself and play to the end.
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
dom.window.localStorage.setItem('dudu-bubu-save-v1', JSON.stringify({ scene1Complete: true, scene2Complete: true, scene3Complete: false }));

const { Game } = await import('../src/game/game');
const { playScene3 } = await import('./scene3-play');
const { playScene4 } = await import('./scene4-play');
const game = new Game(
  dom.window.document.getElementById('c') as unknown as HTMLCanvasElement,
  dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  { setSize() {}, render() {}, dispose() {} },
  { scene: 3 },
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
game.start();
await playScene3(harness);
await playScene4(harness, { fromScene3: true });
game.dispose();
console.log('\nScene 3 -> Scene 4 chain passed');
process.exit(0);
