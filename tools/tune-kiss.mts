import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html>');
(globalThis as unknown as Record<string, unknown>).document = dom.window.document;
console.error = () => {};
const THREE = await import('three');
const ch = await import('../src/game/characters');
const { BearRig, DUDU_SPEC, BUBU_SPEC, KISS, CUDDLE } = ch;
const d = new BearRig(DUDU_SPEC, 'd');
const b = new BearRig(BUBU_SPEC, 'b');
d.mode = 'kiss';
b.mode = 'cuddle';
const m = new THREE.Vector3(), bh = new THREE.Vector3(), dh = new THREE.Vector3();
function evalParams(gap: number, k: { roll: number; yaw: number; pitch: number; headRoll: number }, c: { roll: number; headRoll: number; yaw: number; drop: number }) {
  Object.assign(KISS, k); Object.assign(CUDDLE, c);
  d.root.position.set(0, 0.42, -7.75); b.root.position.set(gap, 0.42, -7.75);
  for (let i = 0; i < 240; i++) { d.update(1 / 60); b.update(1 / 60); }
  d.muzzleWorld(m); b.headWorld(bh); d.headWorld(dh);
  const rx = 0.54 * 1.1 * 0.78, ry = 0.54 * 0.96 * 0.78, rz = 0.54 * 0.78;
  const ux = (m.x - bh.x) / rx, uy = (m.y - bh.y) / ry, uz = (m.z - bh.z) / rz;
  const surf = Math.sqrt(ux * ux + uy * uy + uz * uz) - 1;
  const hd = dh.distanceTo(bh);
  const cost = Math.abs(surf) * 4 + Math.abs(uy - 0.6) * 1.5 + Math.max(0, 0.8 - hd) * 6 + Math.abs(m.z - bh.z) * 3 + Math.max(0, uy - 0.95) * 4;
  return { cost, info: `surf=${surf.toFixed(3)} up=${uy.toFixed(2)} headDist=${hd.toFixed(2)} dz=${(m.z - bh.z).toFixed(2)}` };
}
const rnd = (a: number, bb: number) => a + Math.random() * (bb - a);
let best = { cost: 1e9, gap: 0, k: { ...KISS }, c: { ...CUDDLE }, info: '' };
for (let i = 0; i < 9000; i++) {
  const gap = rnd(0.85, 1.3);
  const k = { roll: rnd(-0.5, 0.0), yaw: rnd(0.4, 1.5), pitch: rnd(0.0, 0.9), headRoll: rnd(-0.3, 0.5) };
  const c = { roll: rnd(0.0, 0.6), headRoll: rnd(0.0, 0.7), yaw: rnd(-0.15, 0.15), drop: rnd(-0.25, 0) };
  const r = evalParams(gap, k, c);
  if (r.cost < best.cost) best = { cost: r.cost, gap, k, c, info: r.info };
}
const g = () => (Math.random() + Math.random() + Math.random() - 1.5) * 0.08;
for (let i = 0; i < 9000; i++) {
  const gap = best.gap + g();
  const k = { roll: best.k.roll + g(), yaw: best.k.yaw + g(), pitch: best.k.pitch + g(), headRoll: best.k.headRoll + g() };
  const c = { roll: best.c.roll + g(), headRoll: best.c.headRoll + g(), yaw: Math.max(-0.15, Math.min(0.15, best.c.yaw + g())), drop: Math.min(0, best.c.drop + g()) };
  const r = evalParams(gap, k, c);
  if (r.cost < best.cost) best = { cost: r.cost, gap, k, c, info: r.info };
}
console.log(JSON.stringify(best));
