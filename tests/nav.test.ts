import assert from 'node:assert/strict';
import { buildNav, POS } from '../src/game/layout';
import { Mover, stepMover } from '../src/game/movement';

const nav = buildNav();
const DT = 1 / 60;

function walkTo(m: Mover, tx: number, tz: number, trolley: boolean, speed = 2.6, maxSeconds = 40): boolean {
  for (let i = 0; i < maxSeconds * 60; i++) {
    const dx = tx - m.x;
    const dz = tz - m.z;
    if (Math.hypot(dx, dz) < 0.25) return true;
    const want = Math.atan2(dx, dz);
    let diff = want - m.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const turn = Math.abs(diff) < 0.04 ? 0 : Math.sign(diff);
    const fwd = Math.abs(diff) < 0.5 ? 1 : 0;
    stepMover(nav, m, fwd, turn, speed, DT, trolley);
  }
  return false;
}

function settle(m: Mover, trolley: boolean): void {
  for (let i = 0; i < 60; i++) stepMover(nav, m, 0, 0, 0, DT, trolley);
}

let passed = 0;
function ok(name: string, cond: boolean): void {
  assert.ok(cond, name);
  passed++;
  console.log('  ok -', name);
}

for (const trolley of [false, true]) {
  console.log(trolley ? 'Run with trolley attached' : 'Run without trolley');
  const m: Mover = { x: -19, z: 3, y: 0, heading: Math.PI / 2, ty: 0 };
  const route: Array<[string, number, number, number?]> = [
    ['to entrance', 0, -2.4],
    ['into lobby', 0, -8],
    ['to stair foot', -3.6, -13.5],
    ['up flight 1', -3.6, -20.5, 1.8],
    ['across landing 1', -1.2, -24],
    ['up flight 2', -0.4, -16.2, 3.8],
    ['floor 2 hall', -0.4, -12.5, 4],
    ['to flight 3', -3.6, -13.5, 4],
    ['up flight 3', -3.6, -20.5, 5.8],
    ['across landing 2', -1.2, -24],
    ['up flight 4', -0.4, -16.2, 7.8],
    ['floor 3 hall', -0.4, -12.5, 8],
    ['along corridor', POS.knock.x - 0.8, POS.knock.z, 8],
  ];
  for (const [name, x, z, y] of route) {
    ok(`reach: ${name}`, walkTo(m, x, z, trolley));
    if (y !== undefined) ok(`height near ${y} at ${name} (got ${m.y.toFixed(2)})`, Math.abs(m.y - y) < 0.6);
  }
  settle(m, trolley);
  ok(`standing on floor 3 (y=${m.y.toFixed(2)})`, Math.abs(m.y - 8) < 0.05);

  // The apartment door is closed: walking into it must not pass through.
  m.heading = Math.PI / 2;
  for (let i = 0; i < 240; i++) stepMover(nav, m, 1, 0, 2.6, DT, false);
  ok(`closed door blocks (x=${m.x.toFixed(2)})`, m.x < 5.0);
  nav.setWallEnabled('aptDoor', false);
  for (let i = 0; i < 300; i++) stepMover(nav, m, 1, 0, 2.6, DT, false);
  ok(`open door lets Dudu inside (x=${m.x.toFixed(2)})`, m.x > 6);
  nav.setWallEnabled('aptDoor', true);
}

// Cannot walk under the stairs or off the building.
{
  const m: Mover = { x: -3.6, z: -12, y: 0, heading: Math.PI, ty: 0 };
  for (let i = 0; i < 600; i++) stepMover(nav, m, 1, 0, 2.6, DT, false);
  ok(`stairs climbed rather than walked under (y=${m.y.toFixed(2)})`, m.y > 1.5);
  const n: Mover = { x: 8, z: -10, y: 0, heading: Math.PI, ty: 0 };
  for (let i = 0; i < 600; i++) stepMover(nav, n, 1, 0, 2.6, DT, false);
  ok(`lobby partition blocks (z=${n.z.toFixed(2)})`, n.z > -15);
  const o: Mover = { x: 0, z: 3, y: 0, heading: 0, ty: 0 };
  for (let i = 0; i < 600; i++) stepMover(nav, o, 1, 0, 2.6, DT, false);
  ok(`road edge blocks (z=${o.z.toFixed(2)})`, o.z < 4.6);
}

console.log(`\n${passed} checks passed`);
