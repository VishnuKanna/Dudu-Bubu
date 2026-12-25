// Headless playthrough of Mission 2 - Scene 3, started directly (as from the main menu after Mission 2 Scene 1 is complete).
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
dom.window.localStorage.setItem('dudu-bubu-save-v1', JSON.stringify({ scene1Complete: true, scene2Complete: true, scene3Complete: true, scene4Complete: true, m2s1Complete: true, m2s2Complete: true, home: '2bhk' }));

const { Game } = await import('../src/game/game');
const { playMission2c, M2C_LINES } = await import('./mission2c-play');
const game = new Game(
  dom.window.document.getElementById('c') as unknown as HTMLCanvasElement,
  dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  { setSize() {}, render() {}, dispose() {} },
  { scene: 7 },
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
    throw new Error(`Timed out waiting for: ${name} (scene=${s.scene} dudu=${s.x.toFixed(1)},${s.y.toFixed(2)},${s.z.toFixed(1)} prompt=${game.hud.get().prompt})`);
  },
  async steer() {
    throw new Error('not used');
  },
};
game.start();
const r = await playMission2c(harness);
const fail = (m: string): never => {
  throw new Error(m);
};
for (const [i, l] of M2C_LINES.entries()) if (!r.lines.includes(l)) fail(`missing spec line ${i}: ${l}`);
harness.step(`all ${M2C_LINES.length} spec dialogue lines were spoken`);
const order = M2C_LINES.map((l) => r.lines.indexOf(l));
if (order.some((v, i) => i > 0 && v < (order[i - 1] ?? -1))) fail('dialogue out of order');
harness.step('dialogue is in script order');
const wantSeq = ['1:five months later', '2:highway', '3:stop:COUNTRYSIDE VIEWPOINT', '3:stop:GREEN HILLS VIEW POINT', '4:arrival', '5:engagement', '5:engagement photos', '6:week', 'day:1', 'day:2', 'day:3', 'day:4', 'day:5', 'day:6', 'day:7', '7:goodbye', '8:email'];
if (r.seqs.join('|') !== wantSeq.join('|')) fail(`sequences ran as ${r.seqs.join(' | ')}`);
harness.step('sequences ran in order: calendar, highway, two stops, arrival, engagement, seven days, goodbye, email');
const cal = ['MARCH 1', 'APRIL 1', 'MAY 1', 'JUNE 1', 'JULY 1', 'AUGUST 1'];
if (!cal.every((c) => r.calendars.includes(c))) fail(`five-month calendar flips: ${r.calendars.join(', ')}`);
if (!r.titles.includes('Five months later…')) fail('"Five months later" title missing');
harness.step('the calendar flipped forward five months (March to August)');
const days = [1, 2, 3, 4, 5, 6, 7].map((n) => `DAY ${n}`);
if (!days.every((c) => r.calendars.includes(c)) || !r.calendars.includes('WEEK 7')) fail(`week calendar: ${r.calendars.join(', ')}`);
harness.step('the week montage showed Day 1 to Day 7 and the one-week page');
const d = r.drive;
if (!d.inputs.accel || !d.inputs.left || !d.inputs.right || !d.inputs.brake || !d.inputs.reverse) fail(`driving inputs: ${JSON.stringify(d.inputs)}`);
if (!['Chase', 'Side', 'Front', 'Wide', 'Cockpit'].every((c) => r.cameraModes.includes(c))) fail(`camera modes: ${r.cameraModes.join(',')}`);
harness.step('drive controls verified: accelerate, steer, brake, reverse, and all five cameras');
if (!d.bump.passed) fail(`collision: ${JSON.stringify(d.bump)}`);
harness.step('collisions: the car stops against traffic and never overlaps it');
if (d.offRoad > 0) fail(`car left the road on ${d.offRoad} frames`);
if (d.floating > 0) fail(`car floated on ${d.floating} frames`);
if (d.maxTilt > 0.12) fail(`suspension tilt ${d.maxTilt}`);
if (d.maxKmh < 60) fail(`top speed only ${d.maxKmh.toFixed(0)} km/h`);
harness.step(`${d.frames} driving frames on the road, never floating, top speed ${d.maxKmh.toFixed(0)} km/h`);
if (!d.tollSlow) fail('the toll plaza did not slow the car');
if (d.lanes < 2) fail('only one lane used');
const tr = d.traffic;
if (!(tr.car && tr.car > 0) || !(tr.bus && tr.bus > 0) || !(tr.bike && tr.bike > 0)) fail(`traffic mix: ${JSON.stringify(tr)}`);
harness.step(`toll plaza slowed the car; traffic mix ${JSON.stringify(tr)}`);
for (const st of r.stops) {
  if (st.parkedSpeed > 1.3) fail(`${st.name}: not stopped (${st.parkedSpeed})`);
}
if (r.stops.length !== 2 || (r.stops[0]?.photos ?? 0) < 5 || (r.stops[1]?.photos ?? 0) < 2) fail(`stops: ${JSON.stringify(r.stops)}`);
harness.step('the car was parked before each stop; photographs only on foot');
if (r.photoWhileMoving > 0) fail(`photography was open while the car moved (${r.photoWhileMoving} frames)`);
harness.step('photography was never available while the vehicle was moving');
const hd = r.hold;
if (hd.holds < 2 || hd.releases < 2 || !hd.synced || !hd.resumedAfterRelease) fail(`hold hands: ${JSON.stringify(hd)}`);
if (hd.minGap < 0.6 || hd.maxGap > 1.6) fail(`hold gap ${hd.minGap}–${hd.maxGap}`);
harness.step(`hands meet: average ${hd.handAvg.toFixed(2)} m apart (max ${hd.handMax.toFixed(2)} m)`);
harness.step(`hold hands: grip distance ${hd.minGap.toFixed(2)}–${hd.maxGap.toFixed(2)} m, same walking speed, release and hold again`);
const ph = r.photos;
if (!ph.previewSeen || !ph.shutterSeen || !ph.albumOpened) fail(`photo UI: ${JSON.stringify(ph)}`);
if (ph.album < 14 || ph.engagement < 5) fail(`album ${ph.album}, engagement photos ${ph.engagement}`);
for (const t of ['Holding hands', 'Bubu in the greenery', 'Selfie together', 'Our XUV 3XO', 'The green valley', 'The family group photo']) if (!ph.titles.includes(t)) fail(`photo missing: ${t}`);
harness.step(`photography: shutter flash, preview and album worked; ${ph.album} photographs in the travel album`);
if (!r.outfits.festive || !r.outfits.restored) fail(`outfits: ${JSON.stringify(r.outfits)}`);
harness.step('traditional outfits for the engagement, everyday clothes restored afterwards');
if (r.cast.family !== 3 || r.cast.relatives < 8) fail(`cast: ${JSON.stringify(r.cast)}`);
harness.step(`family and guests are distinct characters (${r.cast.family} family + ${r.cast.relatives} guests)`);
if (!r.emailSeen.includes('inbox') || !r.emailSeen.includes('open')) fail(`email: ${r.emailSeen.join(',')}`);
if (!r.emailSeen.includes('read')) fail('Dudu never read the email');
harness.step('the email cinematic ran: inbox, Bubu opens it, Dudu reads it (the text itself is checked in the touch HUD test)');
if (r.maxJump > 3) fail(`camera jumped ${r.maxJump.toFixed(2)} m at ${r.jumpAt}`);
harness.step(`camera never jumped (max step ${r.maxJump.toFixed(2)} m)`);
if (r.titles.indexOf('MISSION 2 – SCENE 3 COMPLETE') > r.titles.indexOf('OUR DREAMS ARE TAKING US TO UAE.')) fail('title order');
if (!r.titles.includes('MISSION 2 – SCENE 3 COMPLETE') || !r.titles.includes('OUR DREAMS ARE TAKING US TO UAE.')) fail(`titles: ${r.titles.join(' | ')}`);
if (!r.banner || r.banner.title !== 'MISSION 2 – SCENE 3 COMPLETE') fail('completion banner missing');
harness.step('completion titles shown in order, then the completion banner');
const save = JSON.parse(dom.window.localStorage.getItem('dudu-bubu-save-v1') ?? '{}') as Record<string, unknown>;
if (save.m2s3Complete !== true) fail('save flag m2s3Complete missing');
if (save.m2s1Complete !== true || save.m2s2Complete !== true || save.scene4Complete !== true || save.home !== '2bhk') fail('earlier progress lost');
harness.step('progress saved; earlier scenes preserved');
for (let i = 0; i < 600; i++) await frame();
if (game.snapshot().scene !== 7) fail('another scene started automatically');
harness.step('no other scene was started automatically');
if (errors.length) fail(`console errors: ${errors.join(' | ')}`);
harness.step('no console errors');
game.dispose();
console.log('\nMission 2 – Scene 3 playthrough passed');
process.exit(0);
