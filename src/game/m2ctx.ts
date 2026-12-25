import * as THREE from 'three';
import { Actor } from './actors';
import { Director } from './director';
import { Home2 } from './home2';
import { Nav } from './nav';
import { homeRoute } from './scene4';
import { World } from './world';

/** Everything the Mission 2 sequences share. */
export interface M2 {
  d: Director;
  scene: THREE.Scene;
  nav: Nav;
  world: World;
  home: Home2;
  own: <T extends { dispose(): void }>(x: T) => T;
  alive: () => boolean;
}

export const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
export const smooth = (u: number): number => u * u * (3 - 2 * u);
export const both = (a: Promise<void>, b: Promise<void>): Promise<void> => Promise.all([a, b]).then(() => undefined);

/** Walks inside the 2BHK along a route that avoids furniture and the partition walls. */
export async function goHome(m: M2, a: Actor, x: number, z: number, speed: number): Promise<void> {
  for (const [px, pz] of homeRoute(m.home, [a.x, a.z], [x, z])) {
    if (!m.alive()) return;
    await a.walkTo(px, pz, speed);
  }
}

/** Heading that makes `a` face the point (tx, tz). */
export const facing = (a: Actor, tx: number, tz: number): number => Math.atan2(tx - a.x, tz - a.z);

/** Registers a group of meshes so its geometry and materials are freed together with the game. */
export function ownGroup<T extends THREE.Object3D>(m: M2, g: T): T {
  m.own({
    dispose() {
      g.removeFromParent();
      g.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
    },
  });
  return g;
}
