import * as THREE from 'three';
import { Actor } from './actors';
import { Apartment, P } from './apartment';
import { easeInOut } from './camera';
import { Director } from './director';

export type Seat = { x: number; z: number; face: number };

/**
 * Walks to a dining chair, pulls it out, sits down and slides the chair back in under them.
 * side: -1 for the west chair (Dudu), +1 for the east chair (Bubu). `via` are optional waypoints for the walk to the table.
 */
export async function sitAtChair(d: Director, actor: Actor, chair: THREE.Group, seat: Seat, side: 1 | -1, delay = 0, via: Array<[number, number]> = []): Promise<void> {
  const fwd = new THREE.Vector3(Math.sin(seat.face), 0, Math.cos(seat.face));
  const base = chair.position.clone();
  await d.wait(delay);
  d.audio.chairScrape();
  void d.tween(0.45, (u) => chair.position.copy(base).addScaledVector(fwd, -0.45 * easeInOut(u)));
  for (const [x, z] of via) await actor.walkTo(x, z, 2.0);
  await actor.walkTo(seat.x - side * 0.05, -9.2, 2.0);
  await actor.walkTo(seat.x - side * 0.05, seat.z, 1.6);
  actor.lookAt = new THREE.Vector3(P.tableC.x, 0.9, P.tableC.z);
  await d.wait(0.5);
  actor.lookAt = null;
  actor.heading = seat.face;
  actor.poseOverride = 'sitChair';
  d.audio.chairScrape();
  const x0 = actor.x;
  const x1 = seat.x + side * 0.25;
  await d.tween(0.8, (u) => {
    const e = easeInOut(u);
    actor.y = P.seatTop * e;
    actor.x = x0 + (x1 - x0) * e;
    chair.position.copy(base).addScaledVector(fwd, -0.45 * (1 - e));
  });
}

/** Stands up from a dining chair, steps away from the table and tucks the chair back in. */
export async function standFromChair(d: Director, actor: Actor, chair: THREE.Group, seat: Seat, side: 1 | -1): Promise<void> {
  const fwd = new THREE.Vector3(Math.sin(seat.face), 0, Math.cos(seat.face));
  const base = chair.position.clone();
  d.audio.chairScrape();
  const x0 = actor.x;
  const x1 = seat.x - side * 0.05;
  actor.poseOverride = null;
  await d.tween(0.7, (u) => {
    const e = easeInOut(u);
    actor.y = P.seatTop * (1 - e);
    actor.x = x0 + (x1 - x0) * e;
    chair.position.copy(base).addScaledVector(fwd, -0.4 * e);
  });
  actor.y = 0;
  await actor.walkTo(seat.x - side * 0.05, -9.3, 1.8);
  await d.tween(0.4, (u) => chair.position.copy(base).addScaledVector(fwd, -0.4 * (1 - easeInOut(u))));
}

/** Sits an actor down on the edge of the bed (they are standing in front of it, facing away from it). */
export async function sitOnBed(d: Director, actor: Actor, delay: number, seatX: number): Promise<void> {
  await d.wait(delay);
  actor.x = seatX; // arrival tolerance is a few cm; snap so the seating (and the kiss) is exact
  actor.poseOverride = 'sitEdge';
  d.audio.rustle();
  const z0 = actor.z;
  await d.tween(0.9, (u) => {
    const e = easeInOut(u);
    actor.z = z0 + (P.bedSitZ - z0) * e;
    actor.y = P.mattressTop * e;
  });
}

/** Swings an actor from sitting on the bed edge to lying on their back, head towards the headboard. */
export async function lieDown(d: Director, actor: Actor, zEnd: number, delay: number): Promise<void> {
  await d.wait(delay);
  const x0 = actor.x;
  const z0 = actor.z;
  const h0 = actor.heading;
  await d.tween(2.4, (u) => {
    const e = easeInOut(u);
    actor.x = x0 + (P.lie.x - x0) * e;
    actor.z = z0 + (zEnd - z0) * e;
    actor.heading = h0 + (-Math.PI / 2 - h0) * e;
  });
}

/** Pulls the folded blanket from the foot of the bed up over the two sleepers. */
export async function pullBlanket(d: Director, apt: Apartment): Promise<void> {
  d.audio.rustle();
  const bl = apt.blanket;
  await d.tween(2.2, (u) => {
    const e = easeInOut(u);
    bl.position.set(321.1 + (322.15 - 321.1) * e, 0.42 + 0.4 * e, bl.position.z);
    bl.scale.set(0.35 + 0.65 * e, 0.45 + 0.55 * e, 1);
  });
}
