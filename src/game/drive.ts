import * as THREE from 'three';
import { CAR, Xuv3xo } from './car';
import { CITY_Z, INTERSECTIONS, Vehicle } from './city';

/** City-local coordinates (add CITY_Z to z for world space). Forward vector for a yaw is (cos yaw, -sin yaw); group.rotation.y = yaw. */
export const fwdX = (yaw: number): number => Math.cos(yaw);
export const fwdZ = (yaw: number): number => -Math.sin(yaw);

/** The drivable surface: the west-bound half of the avenue plus the two side streets. */
export function onRoad(x: number, z: number): boolean {
  const avenue = x >= -26 && x <= 277 && z >= 0.7 && z <= 7.75;
  if (avenue) return true;
  for (const ix of INTERSECTIONS) if (x >= ix - 4.8 && x <= ix + 4.8 && z >= -58 && z <= 58) return true;
  return false;
}

export interface DriveInput {
  throttle: number;
  /** -1..1, positive = right. */
  steer: number;
  brake: boolean;
}

export interface DriveEvents {
  /** Strength of a collision this frame (0 = none). */
  bump: number;
  /** True on the frame the car touched the road edge. */
  scrape: boolean;
}

interface Obb {
  cx: number;
  cz: number;
  hl: number;
  hw: number;
  yaw: number;
}

/** Separating-axis test of the car (rotated box) against an axis-aligned vehicle box. Returns the push-out vector or null. */
function overlap(a: Obb, bx: number, bz: number, bhx: number, bhz: number): { x: number; z: number } | null {
  const c = Math.cos(a.yaw);
  const s = Math.sin(a.yaw);
  // car axes: forward (c, -s), right (s, c)... (right = +z when yaw = 0)
  const axes: Array<[number, number]> = [
    [1, 0],
    [0, 1],
    [c, -s],
    [s, c],
  ];
  let best = Infinity;
  let bx2 = 0;
  let bz2 = 0;
  for (const [ax, az] of axes) {
    const ra = a.hl * Math.abs(ax * c + az * -s) + a.hw * Math.abs(ax * s + az * c);
    const rb = bhx * Math.abs(ax) + bhz * Math.abs(az);
    const d = (a.cx - bx) * ax + (a.cz - bz) * az;
    const pen = ra + rb - Math.abs(d);
    if (pen <= 0) return null;
    if (pen < best) {
      best = pen;
      const sign = d >= 0 ? 1 : -1;
      bx2 = ax * sign;
      bz2 = az * sign;
    }
  }
  return { x: bx2 * best, z: bz2 * best };
}

/** Arcade-realistic car: smooth acceleration, speed-sensitive steering (no sideways sliding), braking, reverse, collisions, road edges. */
export class CarPhysics {
  x = 0;
  z = 0;
  yaw = Math.PI;
  /** Which ground the car may use (defaults to the city avenue) and where this world sits along z. */
  road: (x: number, z: number) => boolean = onRoad;
  zOff = CITY_Z;
  v = 0;
  steer = 0;
  accel = 0;
  readonly halfLen = CAR.length / 2;
  readonly halfWidth = CAR.width / 2 - 0.02;
  private readonly wheelBase = 2.56 * CAR.K;

  place(x: number, z: number, yaw: number): void {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.v = 0;
    this.steer = 0;
    this.accel = 0;
  }

  get kmh(): number {
    return Math.abs(this.v) * 3.6;
  }

  private corners(): Array<[number, number]> {
    const fx = fwdX(this.yaw);
    const fz = fwdZ(this.yaw);
    const rx = -fz;
    const rz = fx;
    const out: Array<[number, number]> = [];
    for (const [l, w] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1]] as Array<[number, number]>) {
      out.push([this.x + fx * l * this.halfLen + rx * w * this.halfWidth, this.z + fz * l * this.halfLen + rz * w * this.halfWidth]);
    }
    return out;
  }

  private fits(): boolean {
    return this.corners().every(([x, z]) => this.road(x, z));
  }

  step(dt: number, inp: DriveInput, vehicles: Vehicle[], speedCap = 24): DriveEvents {
    const ev: DriveEvents = { bump: 0, scrape: false };
    const v0 = this.v;
    let a: number;
    if (inp.brake) {
      a = -Math.sign(this.v) * Math.min(Math.abs(this.v) / Math.max(dt, 1e-3), 13);
    } else if (inp.throttle > 0.05) {
      a = this.v < -0.3 ? 11 : inp.throttle * 5.6 * Math.max(0, 1 - this.v / speedCap);
    } else if (inp.throttle < -0.05) {
      a = this.v > 0.3 ? -10 * -inp.throttle : inp.throttle * 2.8 * Math.max(0, 1 + this.v / 5);
    } else {
      a = -Math.sign(this.v) * Math.min(Math.abs(this.v) / Math.max(dt, 1e-3), 0.7 + 0.011 * this.v * this.v);
    }
    this.v += a * dt;
    if (!inp.brake && Math.abs(inp.throttle) < 0.05 && Math.abs(this.v) < 0.12) this.v = 0;
    this.v = Math.max(-5, Math.min(speedCap, this.v));
    // steering gets lighter with speed, so the car never twitches or slides
    const maxSteer = 0.62 / (1 + Math.abs(this.v) * 0.11);
    const targetSteer = inp.steer * maxSteer;
    this.steer += (targetSteer - this.steer) * (1 - Math.exp(-7 * dt));
    const px = this.x;
    const pz = this.z;
    const pyaw = this.yaw;
    this.yaw -= (this.v / this.wheelBase) * Math.tan(this.steer) * dt;
    this.x += fwdX(this.yaw) * this.v * dt;
    this.z += fwdZ(this.yaw) * this.v * dt;

    // road edges and the median: go back to the last good spot and lose speed
    if (!this.fits()) {
      this.x = px;
      this.z = pz;
      this.yaw = pyaw;
      if (Math.abs(this.v) > 1.5) ev.scrape = true;
      this.v *= 0.55;
    }
    // other vehicles
    const me: Obb = { cx: this.x, cz: this.z, hl: this.halfLen, hw: this.halfWidth, yaw: this.yaw };
    for (const o of vehicles) {
      if (o.external) continue;
      const half = o.kind === 'bus' ? 1.15 : o.kind === 'bike' ? 0.45 : 0.85;
      const cx = o.axis === 'x' ? o.pos : o.lane;
      const cz = o.axis === 'x' ? o.lane : o.pos;
      const hx = o.axis === 'x' ? o.len / 2 : half;
      const hz = o.axis === 'x' ? half : o.len / 2;
      if (Math.abs(cx - me.cx) > 9 || Math.abs(cz - me.cz) > 9) continue;
      const push = overlap(me, cx, cz, hx, hz);
      if (!push) continue;
      this.x += push.x * 1.02;
      this.z += push.z * 1.02;
      me.cx = this.x;
      me.cz = this.z;
      // lose the speed difference: the car never ploughs through another vehicle
      const ovx = (o.axis === 'x' ? o.dir * o.speed : 0) * fwdX(this.yaw) + (o.axis === 'z' ? o.dir * o.speed : 0) * fwdZ(this.yaw);
      const rel = this.v - ovx;
      if (rel > 0.5) {
        ev.bump = Math.max(ev.bump, Math.min(1, rel / 10));
        this.v = ovx + Math.min(rel, 12) * 0.12;
      }
      if (!this.fits()) {
        this.x = px;
        this.z = pz;
        me.cx = px;
        me.cz = pz;
      }
    }
    this.accel = (this.v - v0) / Math.max(dt, 1e-4);
    return ev;
  }
}

/** Third-person camera that follows the car (chase) or sits at the driver's eye (cockpit). */
export type DriveCamMode = 'chase' | 'cockpit' | 'side' | 'front' | 'wide';

export const CAM_LABEL: Record<DriveCamMode, string> = { chase: 'Chase', cockpit: 'Cockpit', side: 'Side', front: 'Front', wide: 'Wide' };

export class DriveCamera {
  mode: DriveCamMode = 'chase';
  /** The camera views the toggle cycles through (Scene 3 adds the cinematic ones). */
  modes: DriveCamMode[] = ['chase', 'cockpit'];
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private init = false;
  private shake = 0;

  toggle(): DriveCamMode {
    const i = this.modes.indexOf(this.mode);
    this.mode = this.modes[(i + 1) % this.modes.length] ?? 'chase';
    this.init = false;
    return this.mode;
  }

  bump(strength: number): void {
    this.shake = Math.max(this.shake, strength);
  }

  /** Writes the wanted camera into outPos / outLook (world space). */
  update(dt: number, p: CarPhysics, outPos: THREE.Vector3, outLook: THREE.Vector3, seatY: number): void {
    const fx = fwdX(p.yaw);
    const fz = fwdZ(p.yaw);
    const rx = -fz;
    const rz = fx;
    const wx = p.x;
    const wz = p.z + p.zOff;
    let tp: THREE.Vector3;
    let tl: THREE.Vector3;
    if (this.mode === 'chase') {
      const back = 8.2 + Math.min(2.2, Math.abs(p.v) * 0.09);
      tp = new THREE.Vector3(wx - fx * back - rx * p.steer * 1.2, 3.5 + Math.min(1.0, Math.abs(p.v) * 0.03), wz - fz * back - rz * p.steer * 1.2);
      tl = new THREE.Vector3(wx + fx * 5.5, 1.15, wz + fz * 5.5);
    } else if (this.mode === 'side') {
      tp = new THREE.Vector3(wx - rx * 8.5 + fx * 1.5, 2.2, wz - rz * 8.5 + fz * 1.5);
      tl = new THREE.Vector3(wx + fx * 2.5, 1.0, wz + fz * 2.5);
    } else if (this.mode === 'front') {
      tp = new THREE.Vector3(wx + fx * 9.5 + rx * 0.8, 2.0, wz + fz * 9.5 + rz * 0.8);
      tl = new THREE.Vector3(wx, 1.2, wz);
    } else if (this.mode === 'wide') {
      tp = new THREE.Vector3(wx - fx * 15 - rx * 11, 8.5, wz - fz * 15 - rz * 11);
      tl = new THREE.Vector3(wx + fx * 22, 2.0, wz + fz * 22);
    } else {
      tp = new THREE.Vector3(wx + fx * -0.15 + rx * 0.5, seatY + 1.02, wz + fz * -0.15 + rz * 0.5);
      tl = new THREE.Vector3(wx + fx * 12 - rx * p.steer * 6, seatY + 0.85, wz + fz * 12 - rz * p.steer * 6);
    }
    if (!this.init) {
      this.pos.copy(tp);
      this.look.copy(tl);
      this.init = true;
    } else {
      const k = 1 - Math.exp(-(this.mode === 'chase' || this.mode === 'wide' ? 5.5 : this.mode === 'cockpit' ? 14 : 8) * dt);
      this.pos.lerp(tp, k);
      this.look.lerp(tl, 1 - Math.exp(-9 * dt));
    }
    outPos.copy(this.pos);
    outLook.copy(this.look);
    if (this.shake > 0.01) {
      outPos.x += (Math.random() - 0.5) * this.shake * 0.35;
      outPos.y += (Math.random() - 0.5) * this.shake * 0.25;
      this.shake *= Math.exp(-6 * dt);
    }
  }

  reset(): void {
    this.init = false;
  }
}

/** Convenience for scenes: places the visual car from the physics state. */
export function applyCar(car: Xuv3xo, p: CarPhysics): void {
  car.group.position.set(p.x, 0.0, p.z + p.zOff);
  car.group.rotation.y = p.yaw;
}
