import * as THREE from 'three';
import { BearSpec } from './characters';
import { CITY_Z } from './city';
import { ball, box, cyl, glow, mat, sign } from './world';

/** The street-side entrance of the couple's apartment building, added to the city avenue (world coordinates include CITY_Z). */
export interface HomeExterior {
  group: THREE.Group;
  /** Double glass doors; rotation.y of each leaf = open angle. */
  leaves: [THREE.Group, THREE.Group];
  setDoorOpen(open: number): void;
  /** Where the bike is parked, where Dudu stands in front of it, and where to wait on the pavement. */
  bike: THREE.Vector3;
  duduStand: THREE.Vector3;
  doorStand: THREE.Vector3;
  doorInside: THREE.Vector3;
  /** The kerb-side parking spot of the car and the destination zone (x/z ranges, world). */
  carSpot: THREE.Vector3;
  zone: { x0: number; x1: number; z0: number; z1: number };
  marker: { setVisible(on: boolean): void; update(t: number): void };
  dispose(): void;
}

export const HOME_X = 8;

export function createHomeExterior(parent: THREE.Group): HomeExterior {
  const g = new THREE.Group();
  g.name = 'home exterior';
  parent.add(g);
  const disposables: THREE.BufferGeometry[] = [];
  const z0 = 13.9;
  // door surround and steps
  box(g, HOME_X - 2.5, HOME_X + 2.5, 0, 4.2, z0 - 0.15, z0 + 0.5, mat(0xd8cdbd, 0.8));
  box(g, HOME_X - 1.9, HOME_X + 1.9, 0, 3.4, z0 - 0.2, z0 + 0.6, mat(0x20222a, 1)); // dark recess behind the glass
  box(g, HOME_X - 2.3, HOME_X + 2.3, 0.0, 0.34, z0 - 2.4, z0 - 0.2, mat(0xcfc6b8, 0.9)); // landing
  box(g, HOME_X - 2.3, HOME_X + 2.3, 0.0, 0.2, z0 - 3.0, z0 - 2.4, mat(0xcfc6b8, 0.9)); // first step
  // double glass doors with warm light behind them
  const leafGlass = new THREE.MeshPhysicalMaterial({ color: 0xcfe3ee, roughness: 0.08, transparent: true, opacity: 0.35, depthWrite: false });
  const frameM = mat(0x2a2c33, 0.5);
  const makeLeaf = (side: -1 | 1): THREE.Group => {
    const lf = new THREE.Group();
    lf.position.set(HOME_X + side * 1.7, 0.34, z0 - 0.25);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 3.0), leafGlass);
    gl.position.set(-side * 0.85, 1.55, 0);
    lf.add(gl);
    disposables.push(gl.geometry);
    box(lf, -side * 1.7 - 0.04, -side * 1.7 + 0.04, 0, 3.1, -0.03, 0.03, frameM);
    box(lf, -side * 0.04 - 0.04, -side * 0.04 + 0.04, 0, 3.1, -0.03, 0.03, frameM);
    box(lf, -1.7, 0, 3.0, 3.1, -0.03, 0.03, frameM);
    box(lf, -1.7, 0, 0.0, 0.1, -0.03, 0.03, frameM);
    box(lf, -side * 0.15 - 0.02, -side * 0.15 + 0.02, 1.0, 1.9, 0.05, 0.1, mat(0xc4c9d1, 0.3));
    g.add(lf);
    return lf;
  };
  const leaves: [THREE.Group, THREE.Group] = [makeLeaf(-1), makeLeaf(1)];
  // warm glow from the lobby
  const lobby = new THREE.PointLight(0xffd9a0, 10, 9, 1.6);
  lobby.position.set(HOME_X, 2.2, z0 + 0.6);
  g.add(lobby);
  box(g, HOME_X - 1.7, HOME_X + 1.7, 0.34, 3.3, z0 + 0.5, z0 + 0.55, glow(0xffe2b0, 1.2), false, false);
  // name sign above the door (a fictional building)
  sign(g, 'SUNRISE HEIGHTS', 4.6, 0.7, HOME_X, 4.0, z0 - 0.4, Math.PI, '#2a2c33', '#ffe7b3', true, '800 64px "Baloo 2", system-ui, sans-serif');
  sign(g, 'Flat 204', 1.2, 0.3, HOME_X + 3.1, 1.6, z0 - 0.2, Math.PI, '#f1ede0', '#2a2c33', false, '700 54px system-ui, sans-serif');
  // planters
  for (const sx of [-3.4, 3.4]) {
    cyl(g, 0.45, 0.8, HOME_X + sx, 0.16, z0 - 1.1, mat(0xb86a4a, 0.9));
    for (let k = 0; k < 6; k++) ball(g, 0.4, HOME_X + sx + Math.cos(k) * 0.2, 1.1 + (k % 3) * 0.25, z0 - 1.1 + Math.sin(k) * 0.2, mat(0x4aa860, 0.8), 0.9, 1.2, 0.9);
    ball(g, 0.14, HOME_X + sx + 0.2, 1.9, z0 - 1.0, mat(0xff8fb1, 0.7));
  }
  // lamp posts either side
  for (const sx of [-4.4, 4.4]) {
    cyl(g, 0.05, 2.8, HOME_X + sx, 0.16, z0 - 0.5, mat(0x2a2c33));
    ball(g, 0.2, HOME_X + sx, 3.1, z0 - 0.5, glow(0xffe4a8, 1.6));
  }

  // ---------- destination marker on the kerb (ring + light beam + arrow) ----------
  const marker = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.7, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.1, 48), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  marker.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.7, 40), new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.22, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.035;
  marker.add(disc);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.5, 9, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 4.5;
  marker.add(beam);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 4), new THREE.MeshBasicMaterial({ color: 0xffd36b }));
  arrow.rotation.x = Math.PI;
  arrow.position.y = 3.6;
  marker.add(arrow);
  disposables.push(ring.geometry, disc.geometry, beam.geometry, arrow.geometry);
  const carSpot = new THREE.Vector3(HOME_X - 1.0, 0, 5.6 + CITY_Z);
  marker.position.set(carSpot.x, 0, carSpot.z - CITY_Z);
  marker.visible = false;
  g.add(marker);

  const W = (x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, 0.16, z + CITY_Z);
  return {
    group: g,
    leaves,
    setDoorOpen(open) {
      leaves[0].rotation.y = -open * 1.6;
      leaves[1].rotation.y = open * 1.6;
    },
    bike: W(13.2, 9.7),
    duduStand: W(12.2, 11.5),
    doorStand: W(HOME_X, 11.6),
    doorInside: W(HOME_X, 16.5),
    carSpot,
    zone: { x0: HOME_X - 5.5, x1: HOME_X + 3.5, z0: 3.6 + CITY_Z, z1: 7.4 + CITY_Z },
    marker: {
      setVisible(on) {
        marker.visible = on;
      },
      update(t) {
        arrow.position.y = 3.6 + Math.sin(t * 3) * 0.25;
        arrow.rotation.y = t * 1.6;
        ringMat.opacity = 0.55 + Math.sin(t * 4) * 0.2;
      },
    },
    dispose() {
      for (const d of disposables) d.dispose();
      g.removeFromParent();
    },
  };
}

export const FAMILY_SPECS: Record<'amma' | 'appa' | 'sister', BearSpec> = {
  amma: { fur: 0xb9814a, muzzle: 0xf1d0a8, inner: 0xdba67a, nose: 0x3b2417, hoodie: 0xa02a5c, cuff: 0xe8b04a, pants: 0x6a1f45, shoes: 0xe8b04a, pack: 0xe8b04a, bow: false, scale: 0.78, extras: ['bindi', 'jasmine'] },
  appa: { fur: 0x8d5a2c, muzzle: 0xd9bb94, inner: 0xb98458, nose: 0x2a1a10, hoodie: 0xbcd3e6, cuff: 0x8d5a2c, pants: 0x3a3a44, shoes: 0x5a4a3a, pack: 0x2a2a30, bow: false, scale: 0.85, extras: ['glasses', 'moustache'] },
  sister: { fur: 0xc59a6a, muzzle: 0xf2dcc0, inner: 0xe3b890, nose: 0x3b2417, hoodie: 0xf2c14e, cuff: 0xc59a6a, pants: 0x5a6aa8, shoes: 0xf06a8c, pack: 0xf06a8c, bow: false, scale: 0.7, extras: ['ponytail'] },
};
