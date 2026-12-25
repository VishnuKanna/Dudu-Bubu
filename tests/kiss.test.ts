// Verifies that the head kiss really lands: Dudu's muzzle touches the surface of Bubu's head.
import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';

const dom = new JSDOM('<!doctype html>');
(globalThis as unknown as Record<string, unknown>).document = dom.window.document;
console.error = () => {};
const THREE = await import('three');
const { BearRig, DUDU_SPEC, BUBU_SPEC } = await import('../src/game/characters');
const { SIT } = await import('../src/game/apartment-poses');
const { P } = await import('../src/game/apartment');

const d = new BearRig(DUDU_SPEC, 'Dudu');
const b = new BearRig(BUBU_SPEC, 'Bubu');
d.root.position.set(SIT.duduKissX, P.mattressTop, P.bedSitZ);
b.root.position.set(SIT.bubuX, P.mattressTop, P.bedSitZ);
d.mode = 'kiss';
b.mode = 'cuddle';
for (let i = 0; i < 300; i++) {
  d.update(1 / 60);
  b.update(1 / 60);
}
const m = d.muzzleWorld(new THREE.Vector3());
const bh = b.headWorld(new THREE.Vector3());
const dh = d.headWorld(new THREE.Vector3());
const rx = 0.54 * 1.1 * 0.78;
const ry = 0.54 * 0.96 * 0.78;
const rz = 0.54 * 0.78;
const surf = Math.sqrt(((m.x - bh.x) / rx) ** 2 + ((m.y - bh.y) / ry) ** 2 + ((m.z - bh.z) / rz) ** 2) - 1;
const up = (m.y - bh.y) / ry;
const headDist = dh.distanceTo(bh);
console.log(`  kiss contact error ${surf.toFixed(3)} (0 = touching), height on her head ${up.toFixed(2)}, head distance ${headDist.toFixed(2)} m`);
assert.ok(Math.abs(surf) < 0.1, 'Dudu\'s muzzle must touch the surface of Bubu\'s head');
assert.ok(up > 0.3 && up < 0.95, 'the kiss must land on the upper part of her head');
assert.ok(headDist > 0.8, 'heads must not intersect');
assert.ok(m.x > dh.x, 'Dudu must be facing towards Bubu');
// Dudu is sat to Bubu's left on screen (smaller x) and the camera looks north: the kiss is visible from the front
assert.ok(SIT.bubuX - SIT.duduKissX > 1.0 && SIT.bubuX - SIT.duduKissX < 1.5, 'sitting gap must match the tuned geometry');
console.log('Kiss geometry test passed');
