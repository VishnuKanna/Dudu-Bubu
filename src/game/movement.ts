import { Nav } from './nav';

export const PLAYER_R = 0.4;
export const TROLLEY_R = 0.5;
export const TROLLEY_DIST = 1.35;
export const TURN_RATE = 2.4;

/** Kinematic state of something that walks on the nav surfaces. */
export interface Mover {
  x: number;
  z: number;
  y: number;
  /** Heading in radians. Forward = (sin h, cos h). Increasing heading turns left. */
  heading: number;
  /** Height of the pushed trolley (only meaningful while it is attached). */
  ty: number;
}

interface Heights {
  h: number;
  th: number;
}

export function trolleyPoint(m: Pick<Mover, 'x' | 'z' | 'heading'>): { x: number; z: number } {
  return { x: m.x + Math.sin(m.heading) * TROLLEY_DIST, z: m.z + Math.cos(m.heading) * TROLLEY_DIST };
}

function valid(nav: Nav, x: number, z: number, heading: number, y: number, ty: number, trolley: boolean): Heights | null {
  const h = nav.surfaceHeight(x, z, y);
  if (h === null || nav.blocked(x, z, y, PLAYER_R)) return null;
  if (!trolley) return { h, th: h };
  const t = trolleyPoint({ x, z, heading });
  const th = nav.surfaceHeight(t.x, t.z, ty);
  if (th === null || nav.blocked(t.x, t.z, ty, TROLLEY_R)) return null;
  return { h, th };
}

/**
 * Advance a mover by one frame. fwd/turn are in -1..1 (turn > 0 turns left).
 * Returns the signed distance travelled along the heading (for animation).
 */
export function stepMover(nav: Nav, m: Mover, fwd: number, turn: number, speed: number, dt: number, trolley: boolean): number {
  const stuck = valid(nav, m.x, m.z, m.heading, m.y, m.ty, trolley) === null;

  if (turn !== 0) {
    const nh = m.heading + turn * TURN_RATE * dt;
    if (stuck || valid(nav, m.x, m.z, nh, m.y, m.ty, trolley) !== null) m.heading = nh;
  }

  let travelled = 0;
  if (fwd !== 0) {
    const d = fwd * speed * dt;
    const dx = Math.sin(m.heading) * d;
    const dz = Math.cos(m.heading) * d;
    const tries: Array<[number, number]> = [
      [dx, dz],
      [dx, 0],
      [0, dz],
    ];
    for (const [tx, tz] of tries) {
      if (tx === 0 && tz === 0) continue;
      const nx = m.x + tx;
      const nz = m.z + tz;
      if (stuck || valid(nav, nx, nz, m.heading, m.y, m.ty, trolley) !== null) {
        m.x = nx;
        m.z = nz;
        travelled = Math.hypot(tx, tz) * Math.sign(d);
        break;
      }
    }
  }

  const now = valid(nav, m.x, m.z, m.heading, m.y, m.ty, trolley);
  if (now) {
    const k = Math.min(1, dt * 16);
    m.y += (now.h - m.y) * k;
    if (trolley) m.ty += (now.th - m.ty) * k;
    else m.ty = m.y;
  }
  return travelled;
}
