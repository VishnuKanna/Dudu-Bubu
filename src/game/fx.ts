import * as THREE from 'three';
import { makeHeartTexture } from './characters';

interface Heart {
  sprite: THREE.Sprite;
  life: number;
  max: number;
  vx: number;
  vy: number;
  vz: number;
  sway: number;
}

/** Floating hearts. A fixed pool of sprites is reused, so nothing is allocated per burst. */
export class HeartFx {
  private pool: Heart[] = [];
  private tex = [makeHeartTexture('#ff5c8a'), makeHeartTexture('#ff8fb1'), makeHeartTexture('#ff3d6e')];

  constructor(private parent: THREE.Object3D, size = 28) {
    for (let i = 0; i < size; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex[i % 3], transparent: true, depthWrite: false }));
      sprite.visible = false;
      parent.add(sprite);
      this.pool.push({ sprite, life: 0, max: 1, vx: 0, vy: 0, vz: 0, sway: 0 });
    }
  }

  burst(origin: THREE.Vector3, count: number): void {
    let n = 0;
    for (const h of this.pool) {
      if (h.life > 0) continue;
      h.life = h.max = 1.8 + Math.random() * 1.2;
      h.sprite.position.copy(origin).add(new THREE.Vector3((Math.random() - 0.5) * 0.7, Math.random() * 0.3, (Math.random() - 0.5) * 0.7));
      h.vx = (Math.random() - 0.5) * 0.3;
      h.vy = 0.6 + Math.random() * 0.5;
      h.vz = (Math.random() - 0.5) * 0.3;
      h.sway = Math.random() * 6;
      const s = 0.28 + Math.random() * 0.25;
      h.sprite.scale.set(s, s, s);
      h.sprite.visible = true;
      if (++n >= count) break;
    }
  }

  update(dt: number): void {
    for (const h of this.pool) {
      if (h.life <= 0) continue;
      h.life -= dt;
      if (h.life <= 0) {
        h.sprite.visible = false;
        continue;
      }
      const u = h.life / h.max;
      h.sway += dt * 3;
      h.sprite.position.x += (h.vx + Math.sin(h.sway) * 0.25) * dt;
      h.sprite.position.y += h.vy * dt;
      h.sprite.position.z += h.vz * dt;
      h.sprite.material.opacity = Math.min(1, u * 2.2);
    }
  }

  dispose(): void {
    for (const h of this.pool) {
      this.parent.remove(h.sprite);
      h.sprite.material.dispose();
    }
    for (const t of this.tex) t.dispose();
    this.pool = [];
  }
}
