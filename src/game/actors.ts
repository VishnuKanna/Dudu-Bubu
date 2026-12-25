import * as THREE from 'three';
import { BearRig, PoseMode } from './characters';
import { Nav } from './nav';

export interface Goal {
  x: number;
  z: number;
  speed: number;
  y?: number;
  resolve: () => void;
}

/** A character in the world: logical position + a visual rig. */
export class Actor {
  x = 0;
  z = 0;
  y = 0;
  heading = 0;
  /** Smoothed forward speed (for animation). */
  speed = 0;
  goal: Goal | null = null;
  /** If set, the actor turns to face this point when idle. */
  lookAt: THREE.Vector3 | null = null;
  /** When true, root transform is driven externally (e.g. parented to the cab). */
  external = false;
  /** Scripted pose (knock, look around, hold hands...). null = normal locomotion. */
  poseOverride: PoseMode | null = null;

  constructor(
    readonly rig: BearRig,
    readonly name: string,
  ) {}

  place(x: number, z: number, y: number, heading: number): void {
    this.x = x;
    this.z = z;
    this.y = y;
    this.heading = heading;
    this.sync();
  }

  sync(): void {
    if (this.external) return;
    this.rig.root.position.set(this.x, this.y, this.z);
    this.rig.root.rotation.y = this.heading;
  }

  walkTo(x: number, z: number, speed: number, y?: number): Promise<void> {
    return new Promise((resolve) => {
      this.goal?.resolve();
      this.goal = { x, z, speed, y, resolve };
    });
  }

  faceTowards(tx: number, tz: number, dt: number, rate = 6): void {
    const want = Math.atan2(tx - this.x, tz - this.z);
    this.heading = turnToward(this.heading, want, rate * dt);
  }

  /** Scripted movement (cinematics). The player-controlled actor is moved by stepMover instead. */
  updateAuto(dt: number, nav: Nav): void {
    const g = this.goal;
    let travelled = 0;
    if (g) {
      const dx = g.x - this.x;
      const dz = g.z - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.06) {
        this.goal = null;
        g.resolve();
      } else {
        const want = Math.atan2(dx, dz);
        this.heading = turnToward(this.heading, want, 8 * dt);
        const diff = Math.abs(angleDiff(want, this.heading));
        const step = Math.min(dist, g.speed * dt * (diff > 1.0 ? 0.2 : 1));
        this.x += Math.sin(this.heading) * step;
        this.z += Math.cos(this.heading) * step;
        travelled = step;
      }
      const h = nav.surfaceHeight(this.x, this.z, this.y);
      const ty = g.y ?? h ?? this.y;
      this.y += (ty - this.y) * Math.min(1, dt * 14);
    } else if (this.lookAt) {
      this.faceTowards(this.lookAt.x, this.lookAt.z, dt, 5);
    }
    this.speed += (travelled / Math.max(dt, 1e-4) - this.speed) * Math.min(1, dt * 12);
    if (!g && this.speed < 0.05) this.speed = 0;
  }
}

export function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function turnToward(cur: number, want: number, maxStep: number): number {
  const d = angleDiff(want, cur);
  if (Math.abs(d) <= maxStep) return want;
  return cur + Math.sign(d) * maxStep;
}
