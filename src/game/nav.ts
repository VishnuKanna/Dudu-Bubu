// Pure navigation / collision data. No three.js dependency, so it can be unit-tested in Node.

export interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
}

export type WallKind = 'solid' | 'rail' | 'invisible' | 'door';

export interface Wall extends Box {
  kind: WallKind;
  color: number;
  id?: string;
  enabled: boolean;
}

export interface Surface {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  height: (x: number, z: number) => number;
}

/** Highest a character may step up onto a new surface in one move. */
export const STEP_UP = 0.45;
/** Furthest a character may drop onto a lower surface in one move. */
export const DROP = 0.9;

export class Nav {
  readonly walls: Wall[] = [];
  readonly surfaces: Surface[] = [];
  /** Boxes that block the follow camera (walls, slabs). */
  readonly camBoxes: Box[] = [];

  addWall(box: Box, kind: WallKind, color = 0xffffff, id?: string): Wall {
    const wall: Wall = { ...box, kind, color, id, enabled: true };
    this.walls.push(wall);
    if (kind === 'solid') this.camBoxes.push(box);
    return wall;
  }

  addSurface(s: Surface): void {
    this.surfaces.push(s);
  }

  setWallEnabled(id: string, enabled: boolean): void {
    for (const w of this.walls) if (w.id === id) w.enabled = enabled;
  }

  /** Walkable height at (x,z) for something standing at height y, or null if there is nothing to stand on. */
  surfaceHeight(x: number, z: number, y: number): number | null {
    let best: number | null = null;
    for (const s of this.surfaces) {
      if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
      const h = s.height(x, z);
      if (h > y + STEP_UP || h < y - DROP) continue;
      if (best === null || h > best) best = h;
    }
    return best;
  }

  /** True when a vertical cylinder of radius r at (x,z), standing at y, intersects a wall. */
  blocked(x: number, z: number, y: number, r: number): boolean {
    for (const w of this.walls) {
      if (!w.enabled) continue;
      if (y < w.y0 - 0.9 || y > w.y1 - 0.8) continue;
      const cx = Math.max(w.x0, Math.min(x, w.x1));
      const cz = Math.max(w.z0, Math.min(z, w.z1));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }

  /** Fraction (0..1] along the segment a->b before it first hits a camera blocker. */
  rayHit(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    let nearest = 1;
    for (const b of this.camBoxes) {
      let tmin = 0;
      let tmax = nearest;
      const slabs: Array<[number, number, number, number]> = [
        [ax, dx, b.x0, b.x1],
        [ay, dy, b.y0, b.y1],
        [az, dz, b.z0, b.z1],
      ];
      let hit = true;
      for (const [o, d, lo, hi] of slabs) {
        if (Math.abs(d) < 1e-9) {
          if (o < lo || o > hi) {
            hit = false;
            break;
          }
          continue;
        }
        let t0 = (lo - o) / d;
        let t1 = (hi - o) / d;
        if (t0 > t1) [t0, t1] = [t1, t0];
        tmin = Math.max(tmin, t0);
        tmax = Math.min(tmax, t1);
        if (tmin > tmax) {
          hit = false;
          break;
        }
      }
      if (hit && tmin < nearest) nearest = tmin;
    }
    return nearest;
  }
}
