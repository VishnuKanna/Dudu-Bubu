import * as THREE from 'three';

export interface FairyLights {
  group: THREE.Group;
  bulbs: number;
  /** 0 = off, 1 = full glow. */
  setLevel(v: number): void;
  update(t: number): void;
  dispose(): void;
}

/** Swags of warm fairy lights along the walls of the main bedroom (one instanced mesh, so it costs a single draw call). */
export function createFairyLights(): FairyLights {
  const group = new THREE.Group();
  group.name = 'fairy-lights';
  const swags: Array<{ a: THREE.Vector3; b: THREE.Vector3; n: number; sag: number }> = [];
  const y = 2.95;
  // above the headboard (east wall) and along the north and south walls
  swags.push({ a: new THREE.Vector3(635.85, y, -9.4), b: new THREE.Vector3(635.85, y, -5.0), n: 18, sag: 0.35 });
  swags.push({ a: new THREE.Vector3(635.85, y, -5.0), b: new THREE.Vector3(635.85, y, -0.8), n: 18, sag: 0.35 });
  swags.push({ a: new THREE.Vector3(635.85, y + 0.25, -4.9), b: new THREE.Vector3(630.2, y + 0.25, -9.45), n: 22, sag: 0.3 });
  swags.push({ a: new THREE.Vector3(619.2, y, -9.45), b: new THREE.Vector3(627.4, y, -9.45), n: 26, sag: 0.4 });
  swags.push({ a: new THREE.Vector3(627.4, y, -9.45), b: new THREE.Vector3(635.6, y, -9.45), n: 26, sag: 0.4 });
  swags.push({ a: new THREE.Vector3(635.6, y, -0.65), b: new THREE.Vector3(627.4, y, -0.65), n: 26, sag: 0.4 });
  swags.push({ a: new THREE.Vector3(627.4, y, -0.65), b: new THREE.Vector3(619.2, y, -0.65), n: 26, sag: 0.4 });
  const total = swags.reduce((s, w) => s + w.n, 0);
  const geo = new THREE.SphereGeometry(0.032, 8, 6);
  const mats = [new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc977, emissiveIntensity: 2.2, roughness: 0.4 })];
  const mesh = new THREE.InstancedMesh(geo, mats[0], total);
  const m4 = new THREE.Matrix4();
  let i = 0;
  const wire = new THREE.LineBasicMaterial({ color: 0x4a3a2c });
  const wireGeoms: THREE.BufferGeometry[] = [];
  for (const w of swags) {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k < w.n; k++) {
      const u = k / (w.n - 1);
      const p = new THREE.Vector3().lerpVectors(w.a, w.b, u);
      p.y -= Math.sin(u * Math.PI) * w.sag;
      m4.makeTranslation(p.x, p.y, p.z);
      mesh.setMatrixAt(i++, m4);
      pts.push(p);
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    wireGeoms.push(g);
    group.add(new THREE.Line(g, wire));
  }
  mesh.instanceMatrix.needsUpdate = true;
  group.add(mesh);
  const m = mats[0];
  let level = 0;
  const apply = (t: number): void => {
    if (!m) return;
    m.emissiveIntensity = level * (2.0 + 0.45 * Math.sin(t * 2.1));
    group.visible = level > 0.02;
  };
  apply(0);
  return {
    group,
    bulbs: total,
    setLevel(v) {
      level = v;
      apply(0);
    },
    update(t) {
      apply(t);
    },
    dispose() {
      geo.dispose();
      for (const x of mats) x.dispose();
      wire.dispose();
      for (const g of wireGeoms) g.dispose();
      group.removeFromParent();
    },
  };
}
