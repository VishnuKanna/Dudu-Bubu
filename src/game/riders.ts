import * as THREE from 'three';
import { Actor, angleDiff } from './actors';
import { easeInOut } from './camera';
import { CAR, DOOR_STAND, DoorId, SEATS, SeatId, Xuv3xo } from './car';
import { Director } from './director';
import { SWIFT, SWIFT_DOOR_STAND, SWIFT_SEATS, SwiftCar } from './swift';

/** What the riders helpers need to know about a car: its group, seats, door positions, and how to swing a door. */
export interface RideCar {
  group: THREE.Group;
  seats: Record<SeatId, { x: number; z: number }>;
  doorStand: Record<DoorId, { x: number; z: number }>;
  /** Height of a seated bear's root above the car's floor origin. */
  rootY: number;
  setDoor(id: DoorId, open: number): void;
}

export const rideXuv = (car: Xuv3xo): RideCar => ({ group: car.group, seats: SEATS, doorStand: DOOR_STAND, rootY: CAR.seatY - 0.12, setDoor: (i, o) => car.setDoor(i, o) });
export const rideSwift = (car: SwiftCar): RideCar => ({ group: car.group, seats: SWIFT_SEATS, doorStand: SWIFT_DOOR_STAND, rootY: SWIFT.seatY - 0.17, setDoor: (i, o) => car.setDoor(i, o) });

const smooth = (u: number): number => u * u * (3 - 2 * u);

export type RidePose = 'drive' | 'sit';

/** Boarding, sitting and alighting for any car (door swings, the passenger steps in, belt on / off). */
export function createRiders(d: Director, scene: THREE.Scene) {
  const { audio } = d;
  /** Car-space point to world space. */
  const carW = (c: RideCar, lx: number, lz: number, ly = 0): THREE.Vector3 => {
    const yaw = c.group.rotation.y;
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    return new THREE.Vector3(c.group.position.x + lx * cs + lz * sn, c.group.position.y + ly, c.group.position.z - lx * sn + lz * cs);
  };
  const doorTween = (c: RideCar, id: DoorId, to: number, dur = 0.7): Promise<void> => {
    audio.doorOpen();
    const from = to > 0.5 ? 0 : 1;
    return d.tween(dur, (u) => c.setDoor(id, from + (to - from) * easeInOut(u)));
  };
  const seatPos = (c: RideCar, s: SeatId): THREE.Vector3 => new THREE.Vector3(c.seats[s].x, c.rootY, c.seats[s].z);
  /** Puts the actor straight into a seat (no animation). */
  const mount = (c: RideCar, a: Actor, seat: SeatId, pose: RidePose): void => {
    a.goal = null;
    a.lookAt = null;
    a.external = true;
    c.group.add(a.rig.root);
    a.rig.root.position.copy(seatPos(c, seat));
    a.rig.root.rotation.set(0, Math.PI / 2, 0);
    a.poseOverride = pose;
    a.rig.settle(pose);
    a.rig.belt.visible = true;
    a.x = c.group.position.x;
    a.z = c.group.position.z;
  };
  /** Walks to the door, the door swings open, the passenger steps in and sits; the belt goes on and the door closes. */
  const board = async (c: RideCar, a: Actor, seat: SeatId, door: DoorId, pose: RidePose, speed = 1.9): Promise<void> => {
    const st = c.doorStand[door];
    const w = carW(c, st.x, st.z);
    await a.walkTo(w.x, w.z, speed);
    const cw = carW(c, st.x, 0);
    a.heading = Math.atan2(cw.x - a.x, cw.z - a.z);
    await doorTween(c, door, 1, 0.6);
    a.goal = null;
    a.external = true;
    c.group.add(a.rig.root);
    const p1 = seatPos(c, seat);
    a.rig.root.position.set(st.x, 0, st.z);
    const startH = st.z > 0 ? Math.PI : 0;
    a.rig.root.rotation.set(0, startH, 0);
    const dh = angleDiff(Math.PI / 2, startH);
    let set = false;
    await d.tween(0.95, (u) => {
      const e = smooth(u);
      a.rig.root.position.set(st.x + (p1.x - st.x) * e, p1.y * e + Math.sin(Math.PI * u) * 0.12, st.z + (p1.z - st.z) * e);
      a.rig.root.rotation.y = startH + dh * e;
      if (!set && u > 0.35) {
        set = true;
        a.poseOverride = pose;
      }
    });
    audio.rustle();
    a.rig.belt.visible = true;
    audio.seatbelt();
    await doorTween(c, door, 0, 0.55);
    audio.doorClose();
    a.x = c.group.position.x;
    a.z = c.group.position.z;
  };
  /** The reverse: the door opens, the passenger steps out beside the car, the belt comes off. */
  const alight = async (c: RideCar, a: Actor, seat: SeatId, door: DoorId, gy: number, heading: number, closeDoor = true): Promise<void> => {
    a.rig.belt.visible = false;
    audio.seatbelt();
    await doorTween(c, door, 1, 0.6);
    const st = c.doorStand[door];
    const p0 = seatPos(c, seat);
    const startH = a.rig.root.rotation.y;
    const outH = st.z > 0 ? 0 : Math.PI;
    const dh = angleDiff(outH, startH);
    let released = false;
    await d.tween(0.9, (u) => {
      const e = smooth(u);
      a.rig.root.position.set(p0.x + (st.x - p0.x) * e, p0.y * (1 - e) + Math.sin(Math.PI * u) * 0.12, p0.z + (st.z - p0.z) * e);
      a.rig.root.rotation.y = startH + dh * e;
      if (!released && u > 0.4) {
        released = true;
        a.poseOverride = null;
      }
    });
    const w = carW(c, st.x, st.z);
    a.rig.root.removeFromParent();
    scene.add(a.rig.root);
    a.external = false;
    a.poseOverride = null;
    a.place(w.x, w.z, gy, heading);
    if (closeDoor) {
      await doorTween(c, door, 0, 0.55);
      audio.doorClose();
    }
  };
  return { carW, doorTween, mount, board, alight };
}
