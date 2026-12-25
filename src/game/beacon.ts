import * as THREE from 'three';

export interface BeaconOptions {
  /** Height of the floating arrow above the ground. */
  arrowY: number;
  /** Arrow offset along z relative to the ground marker. */
  arrowZ?: number;
  /** Height of the faint light beam. */
  beamH: number;
  /** Scale of the whole marker (1 = entrance size). */
  scale?: number;
}

export interface Beacon {
  group: THREE.Group;
  update(t: number): void;
  dispose(): void;
}

/** Floating bobbing arrow + pulsing ground ring. Shared by the building entrance (Scene 1) and the apartment (Scene 2). */
export function createBeacon(halo: THREE.Texture, opts: BeaconOptions): Beacon {
  const group = new THREE.Group();
  const s = opts.scale ?? 1;
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff7aa8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const discMat = new THREE.MeshBasicMaterial({ color: 0xffb3cf, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffc2d8, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const arrowMat = new THREE.MeshStandardMaterial({ color: 0xffd36b, emissive: 0xffb23e, emissiveIntensity: 1.6, roughness: 0.4 });
  const haloMat = new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 });
  const geos: THREE.BufferGeometry[] = [];
  const geo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const ring = new THREE.Mesh(geo(new THREE.RingGeometry(1.2 * s, 1.5 * s, 56)), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.07;
  const disc = new THREE.Mesh(geo(new THREE.CircleGeometry(1.2 * s, 48)), discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.065;
  const beam = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.9 * s, 1.3 * s, opts.beamH, 28, 1, true)), beamMat);
  beam.position.y = opts.beamH / 2;

  const arrow = new THREE.Group();
  const head = new THREE.Mesh(geo(new THREE.ConeGeometry(0.62 * s, 0.95 * s, 4)), arrowMat);
  head.rotation.x = Math.PI; // tip points down
  head.rotation.y = Math.PI / 4;
  head.position.y = 0.45 * s;
  const shaft = new THREE.Mesh(geo(new THREE.BoxGeometry(0.36 * s, 0.8 * s, 0.36 * s)), arrowMat);
  shaft.position.y = 1.3 * s;
  const arrowHalo = new THREE.Sprite(haloMat);
  arrowHalo.scale.set(3.4 * s, 3.4 * s, 1);
  arrowHalo.position.y = 1.0 * s;
  arrow.add(head, shaft, arrowHalo);
  arrow.position.set(0, opts.arrowY, opts.arrowZ ?? 0);
  group.add(disc, ring, beam, arrow);

  return {
    group,
    update(t: number): void {
      arrow.position.y = opts.arrowY + Math.sin(t * 3) * 0.28 * s;
      arrow.rotation.y = t * 1.6;
      const pulse = 1 + Math.sin(t * 3) * 0.05;
      ring.scale.set(pulse, pulse, 1);
      ringMat.opacity = 0.65 + Math.sin(t * 3) * 0.25;
      discMat.opacity = 0.2 + Math.sin(t * 3 + 1) * 0.08;
    },
    dispose(): void {
      for (const g of geos) g.dispose();
      for (const m of [ringMat, discMat, beamMat, arrowMat, haloMat]) m.dispose();
    },
  };
}
