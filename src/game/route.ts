/**
 * Tiny waypoint router: shortest walkable path between two points on a floor plan made of rectangular obstacles.
 * Used to move the companion (and background characters) around furniture and equipment without clipping.
 */
export type Rect = [number, number, number, number]; // x0, x1, z0, z1

export class Router {
  constructor(
    private readonly rects: Rect[],
    private readonly nodes: Array<[number, number]>,
    private readonly radius = 0.32,
  ) {}

  blocked(x: number, z: number, rad = this.radius): boolean {
    for (const r of this.rects) if (x > r[0] - rad && x < r[1] + rad && z > r[2] - rad && z < r[3] + rad) return true;
    return false;
  }

  clear(x0: number, z0: number, x1: number, z1: number, rad = this.radius): boolean {
    const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.12));
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      if (this.blocked(x0 + (x1 - x0) * u, z0 + (z1 - z0) * u, rad)) return false;
    }
    return true;
  }

  /** Waypoints to walk (excluding the start), ending at `to`. */
  route(from: [number, number], to: [number, number]): Array<[number, number]> {
    if (this.clear(from[0], from[1], to[0], to[1])) return [to];
    const pts: Array<[number, number]> = [from, ...this.nodes.filter((n) => !this.blocked(n[0], n[1])), to];
    const dist = new Array<number>(pts.length).fill(Infinity);
    const prev = new Array<number>(pts.length).fill(-1);
    const done = new Array<boolean>(pts.length).fill(false);
    dist[0] = 0;
    for (let it = 0; it < pts.length; it++) {
      let u = -1;
      for (let i = 0; i < pts.length; i++) if (!done[i] && (u < 0 || (dist[i] ?? Infinity) < (dist[u] ?? Infinity))) u = i;
      if (u < 0 || !Number.isFinite(dist[u] ?? Infinity)) break;
      done[u] = true;
      const pu = pts[u];
      if (!pu) break;
      for (let v = 0; v < pts.length; v++) {
        const pv = pts[v];
        if (!pv || done[v]) continue;
        if (!this.clear(pu[0], pu[1], pv[0], pv[1])) continue;
        const nd = (dist[u] ?? Infinity) + Math.hypot(pu[0] - pv[0], pu[1] - pv[1]);
        if (nd < (dist[v] ?? Infinity)) {
          dist[v] = nd;
          prev[v] = u;
        }
      }
    }
    const path: Array<[number, number]> = [];
    let c = pts.length - 1;
    if (prev[c] === -1) return [to];
    while (c > 0) {
      const pc = pts[c];
      if (pc) path.unshift(pc);
      c = prev[c] ?? 0;
    }
    return path;
  }
}
