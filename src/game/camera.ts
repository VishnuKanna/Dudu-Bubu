import * as THREE from 'three';
import { Nav } from './nav';
import { angleDiff } from './actors';

export interface FollowTarget {
  x: number;
  y: number;
  z: number;
  heading: number;
}

export const easeInOut = (u: number): number => u * u * (3 - 2 * u);
export const easeOut = (u: number): number => 1 - Math.pow(1 - u, 3);

type Mode = 'follow' | 'cine' | 'blend';

/** Third-person chase camera with wall avoidance, plus a scripted "cine" mode that blends smoothly in and out. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.1, 600);
  mode: Mode = 'cine';
  readonly cinePos = new THREE.Vector3(0, 3, 10);
  readonly cineLook = new THREE.Vector3(0, 1, 0);

  private yaw = 0;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private curLook = new THREE.Vector3();
  private blendFromPos = new THREE.Vector3();
  private blendFromLook = new THREE.Vector3();
  private blendU = 0;
  private blendDur = 1;
  private blendDone: (() => void) | null = null;
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();
  private initialised = false;
  private prevOut = new THREE.Vector3();
  private hasPrev = false;
  /** Re-initialise the chase state at the start of the next blend (it may be stale from an earlier scene). */
  private snapNext = false;

  constructor(private nav: Nav) {}

  resize(w: number, h: number): void {
    this.camera.aspect = w / Math.max(1, h);
    // Keep the characters well framed in portrait by widening the vertical FOV
    this.camera.fov = this.camera.aspect < 1 ? 64 : 52;
    this.camera.updateProjectionMatrix();
  }

  /** Switch from chasing to scripted control without a visual jump. */
  beginCine(): void {
    if (this.mode === 'cine') return;
    this.cinePos.copy(this.mode === 'blend' ? this.camera.position : this.pos);
    this.cineLook.copy(this.curLook);
    this.mode = 'cine';
    this.blendDone?.();
    this.blendDone = null;
  }

  /** Smoothly return to the chase camera. */
  toFollow(dur: number): Promise<void> {
    // already chasing: blending from the stale cinematic pose would make the camera jump
    if (this.mode === 'follow') return Promise.resolve();
    return new Promise((resolve) => {
      this.blendFromPos.copy(this.cinePos);
      this.blendFromLook.copy(this.cineLook);
      this.blendU = 0;
      this.blendDur = Math.max(0.01, dur);
      this.blendDone = resolve;
      this.snapNext = true;
      this.mode = 'blend';
    });
  }

  snapFollow(target: FollowTarget, interior: boolean): void {
    this.yaw = target.heading;
    this.compute(0, target, interior, this.pos, this.look, true);
    this.curLook.copy(this.look);
    this.mode = 'follow';
    this.initialised = true;
    this.apply(this.pos, this.look);
  }

  private compute(dt: number, t: FollowTarget, interior: boolean, outPos: THREE.Vector3, outLook: THREE.Vector3, snap: boolean): void {
    const k = snap ? 1 : 1 - Math.exp(-3.0 * dt);
    this.yaw += angleDiff(t.heading, this.yaw) * k;
    const dist = interior ? 4.7 : 5.6;
    const height = interior ? 2.5 : 2.9;
    const sx = Math.sin(this.yaw);
    const sz = Math.cos(this.yaw);
    const lookX = t.x + sx * 0.9;
    const lookZ = t.z + sz * 0.9;
    const lookY = t.y + 1.15;
    const wantX = t.x - sx * dist;
    const wantZ = t.z - sz * dist;
    const wantY = t.y + height;
    // Smooth position
    if (snap || !this.initialised) outPos.set(wantX, wantY, wantZ);
    else {
      const p = 1 - Math.exp(-7 * dt);
      outPos.x += (wantX - outPos.x) * p;
      outPos.y += (wantY - outPos.y) * p;
      outPos.z += (wantZ - outPos.z) * p;
    }
    outLook.set(lookX, lookY, lookZ);
    // Wall avoidance: cast from the character's head to the camera
    const hx = t.x;
    const hy = t.y + 1.4;
    const hz = t.z;
    const frac = this.nav.rayHit(hx, hy, hz, outPos.x, outPos.y, outPos.z);
    if (frac < 1) {
      const f = Math.max(0.18, frac - 0.06);
      outPos.set(hx + (outPos.x - hx) * f, hy + (outPos.y - hy) * f, hz + (outPos.z - hz) * f);
    }
    if (outPos.y < t.y + 0.7) outPos.y = t.y + 0.7;
    // A wall can pull the camera in suddenly (e.g. at a doorway): limit how far it may travel in one frame so it glides
    if (!snap && this.hasPrev) {
      const step = outPos.distanceTo(this.prevOut);
      const maxStep = 0.3;
      if (step > maxStep) outPos.lerpVectors(this.prevOut, outPos, maxStep / step);
    }
    this.prevOut.copy(outPos);
    this.hasPrev = true;
  }

  private apply(pos: THREE.Vector3, look: THREE.Vector3): void {
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
  }

  update(dt: number, target: FollowTarget, interior: boolean): void {
    if (this.mode === 'cine') {
      this.curLook.copy(this.cineLook);
      this.apply(this.cinePos, this.cineLook);
      return;
    }
    if (this.mode === 'follow') {
      this.compute(dt, target, interior, this.pos, this.look, false);
      this.curLook.lerp(this.look, 1 - Math.exp(-10 * dt));
      this.apply(this.pos, this.curLook);
      return;
    }
    // blend: cine -> follow
    this.blendU = Math.min(1, this.blendU + dt / this.blendDur);
    this.tmpPos.copy(this.pos);
    this.tmpLook.copy(this.look);
    if (!this.initialised || this.snapNext) {
      this.yaw = target.heading;
      this.compute(0, target, interior, this.pos, this.look, true);
      this.curLook.copy(this.look);
      this.initialised = true;
      this.snapNext = false;
    }
    // advance the follow state while blending so the hand-off is seamless
    this.compute(dt, target, interior, this.pos, this.look, false);
    const e = easeInOut(this.blendU);
    this.tmpPos.lerpVectors(this.blendFromPos, this.pos, e);
    this.tmpLook.lerpVectors(this.blendFromLook, this.look, e);
    this.curLook.copy(this.tmpLook);
    this.apply(this.tmpPos, this.tmpLook);
    if (this.blendU >= 1) {
      this.mode = 'follow';
      this.curLook.copy(this.look);
      const done = this.blendDone;
      this.blendDone = null;
      done?.();
    }
  }
}
