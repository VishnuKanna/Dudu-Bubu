import * as THREE from 'three';
import { ball, box, cyl, glow, mat, rbox } from './world';

/** Dimensions shared by the model and the riding poses (metres, bike faces +x). */
export const BIKE = {
  wheelR: 0.36,
  seatTop: 0.82,
  /** Rider root positions along the bike (x). Dudu in front, Bubu behind him. */
  duduX: -0.05,
  bubuX: -0.68,
};

export interface MotorcycleColors {
  body: number;
  seat: number;
}

export interface Motorcycle {
  /** Origin on the ground between the wheels; forward is +x. */
  group: THREE.Group;
  /** Everything that leans into corners (riders are parented here). */
  lean: THREE.Group;
  wheelF: THREE.Group;
  wheelR: THREE.Group;
  fork: THREE.Group;
  /** Hanger for Bubu's office bag on the rear rack. */
  rack: THREE.Group;
  update(dt: number, speed: number, steer: number): void;
  dispose(): void;
}

/** A cute, original motorcycle (there was no motorcycle asset in the project, so this is the project's first). */
export function createMotorcycle(colors: MotorcycleColors = { body: 0x2fb3a8, seat: 0xfff0d9 }): Motorcycle {
  const group = new THREE.Group();
  const lean = new THREE.Group();
  group.add(lean);
  const R = BIKE.wheelR;
  const tireM = mat(0x1d1b20, 0.9);
  const rimM = mat(0xd7dbe0, 0.3);
  const metal = mat(0x4a4552, 0.4);
  const bodyM = mat(colors.body, 0.35);

  const makeWheel = (parent: THREE.Object3D, x: number, y: number): THREE.Group => {
    const w = new THREE.Group();
    w.position.set(x, y, 0);
    const tire = cyl(w, R, 0.16, 0, -0.08, 0, tireM);
    tire.rotation.x = Math.PI / 2;
    const hub = cyl(w, R * 0.62, 0.18, 0, -0.09, 0, rimM);
    hub.rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      const spoke = box(w, -R * 0.92, R * 0.92, -0.012, 0.012, -0.1, 0.1, rimM, false, false);
      spoke.rotation.z = (i * Math.PI) / 3;
    }
    parent.add(w);
    return w;
  };

  const wheelR = makeWheel(lean, -0.75, R);
  // front fork: pivot at the handlebar, wheel on the end of the rake
  const fork = new THREE.Group();
  fork.position.set(0.3, 1.02, 0);
  lean.add(fork);
  const wheelF = makeWheel(fork, 0.45, -(1.02 - R));
  const forkBar = new THREE.Vector3(0.45, -(1.02 - R), 0);
  for (const dz of [-0.09, 0.09]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, forkBar.length(), 8), metal);
    bar.position.set(forkBar.x / 2, forkBar.y / 2, dz);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), forkBar.clone().normalize());
    bar.castShadow = true;
    fork.add(bar);
  }
  box(fork, -0.03, 0.03, -0.02, 0.04, -0.4, 0.4, metal); // handlebar
  for (const dz of [-0.4, 0.4]) rbox(fork, 0.05, 0.05, 0.14, 0, 0.0, dz * 1.0, mat(0x24222a, 0.8), 0.02);
  ball(fork, 0.13, 0.12, -0.05, 0, glow(0xfff2c0, 2.6), 0.8, 1, 1); // headlight
  rbox(fork, 0.7, 0.05, 0.26, 0.5, -0.38, 0, bodyM, 0.02); // front mudguard
  for (const dz of [-0.4, 0.4]) ball(fork, 0.05, 0.0, 0.1, dz, mat(0xd7dbe0, 0.2)); // mirrors
  // body
  rbox(lean, 0.9, 0.28, 0.18, 0.0, 0.46, 0, metal, 0.05); // engine
  rbox(lean, 1.4, 0.16, 0.34, -0.3, 0.7, 0, bodyM, 0.06); // body under the seat
  rbox(lean, 1.3, 0.08, 0.42, -0.33, 0.78, 0, mat(colors.seat, 0.7), 0.03); // seat (top at 0.82)
  rbox(lean, 0.46, 0.22, 0.34, 0.3, 0.64, 0, bodyM, 0.07); // tank
  rbox(lean, 0.8, 0.05, 0.28, -1.0, 0.52, 0, bodyM, 0.02); // rear mudguard
  ball(lean, 0.06, -1.42, 0.64, 0, glow(0xff3b3b, 2), 0.6, 1, 1); // tail light
  cyl(lean, 0.05, 0.9, -0.55, -0.15, 0.22, mat(0xcfd6de, 0.25)).rotation.z = Math.PI / 2; // exhaust
  const rack = new THREE.Group();
  rack.position.set(-1.25, 0.9, 0);
  box(rack, -0.2, 0.2, -0.02, 0.02, -0.22, 0.22, metal);
  lean.add(rack);
  // foot pegs where the riders' feet land
  for (const x of [0.25, -0.38]) for (const dz of [-0.3, 0.3]) box(lean, x - 0.06, x + 0.06, 0.55, 0.59, dz - 0.04, dz + 0.04, metal);

  const geos: THREE.BufferGeometry[] = [];
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !geos.includes(m.geometry)) geos.push(m.geometry);
  });

  return {
    group,
    lean,
    wheelF,
    wheelR,
    fork,
    rack,
    update(dt, speed, steer) {
      wheelF.rotation.z -= (speed * dt) / R;
      wheelR.rotation.z -= (speed * dt) / R;
      fork.rotation.y += (steer - fork.rotation.y) * Math.min(1, dt * 8);
    },
    dispose() {
      for (const g of geos) g.dispose();
    },
  };
}

/** Drives a motorcycle along a curve with believable acceleration, braking and leaning. */
export class BikeRunner {
  s = 0;
  v = 0;
  heading = 0;
  readonly pos = new THREE.Vector3();
  readonly forward = new THREE.Vector3(1, 0, 0);
  private len: number;
  private task: { s: number; vmax: number; stop: boolean; res: () => void } | null = null;
  private lastHeading = NaN;
  readonly accel = 3.4;
  readonly decel = 5.0;

  constructor(
    readonly bike: Motorcycle,
    readonly curve: THREE.Curve<THREE.Vector3>,
  ) {
    this.len = curve.getLength();
    this.place(0);
  }

  get length(): number {
    return this.len;
  }

  /** Drives until arc length sTarget. With stop=true the bike brakes to a halt exactly there; otherwise it passes at vmax. */
  goTo(sTarget: number, vmax: number, stop: boolean): Promise<void> {
    return new Promise((res) => {
      this.task?.res();
      this.task = { s: Math.min(sTarget, this.len), vmax, stop, res };
    });
  }

  update(dt: number): void {
    let target = 0;
    const t = this.task;
    if (t) {
      const remaining = t.s - this.s;
      target = t.stop ? Math.min(t.vmax, Math.sqrt(2 * this.decel * Math.max(0, remaining))) : t.vmax;
    }
    const dv = target - this.v;
    this.v += Math.max(-this.decel * 1.5 * dt, Math.min(this.accel * dt, dv));
    if (this.v < 0) this.v = 0;
    this.s = Math.min(this.len, this.s + this.v * dt);
    if (t) {
      const remaining = t.s - this.s;
      if (!t.stop && this.s >= t.s) {
        this.task = null;
        t.res();
      } else if (t.stop && (remaining < 0.02 || (remaining < 0.1 && this.v < 0.2))) {
        this.s = t.s;
        this.v = 0;
        this.task = null;
        t.res();
      }
    }
    this.place(dt);
  }

  private place(dt: number): void {
    const u = Math.min(1, this.s / this.len);
    this.curve.getPointAt(u, this.pos);
    const tan = this.curve.getTangentAt(u);
    this.heading = Math.atan2(-tan.z, tan.x);
    this.forward.set(tan.x, 0, tan.z).normalize();
    const g = this.bike.group;
    g.position.set(this.pos.x, 0, this.pos.z);
    g.rotation.y = this.heading;
    let turn = 0;
    if (dt > 0 && !Number.isNaN(this.lastHeading)) {
      let dh = this.heading - this.lastHeading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      turn = dh / dt;
    }
    this.lastHeading = this.heading;
    const roll = Math.max(-0.22, Math.min(0.22, -turn * this.v * 0.035));
    this.bike.lean.rotation.x += (roll - this.bike.lean.rotation.x) * Math.min(1, dt * 6);
    this.bike.update(dt, this.v, Math.max(-0.4, Math.min(0.4, turn * 0.35)));
  }
}
