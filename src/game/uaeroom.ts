import * as THREE from 'three';
import { box, mat, rbox } from './world';

/**
 * Bubu's small UAE accommodation: a furnished studio with a bed, loveseat, desk, wardrobe, a window onto a generic city skyline and a
 * strip of fairy lights. It sits far from every other set (x = 9000) and has its own two point lights, so it can be shown in one half
 * of the split-screen video call at any time of day. Local origin = ORIGIN; the room spans x -2.7..2.7, z -2.3..2.3.
 */
export const UAE = { x: 9000, z: 0 };

export type DayPart = 'morning' | 'day' | 'evening' | 'night';

export interface UaeRoom {
  group: THREE.Group;
  lights: THREE.PointLight[];
  /** Seats / spots in world coordinates (x, z, y, heading). */
  spots: Record<'loveseat' | 'bedEdge' | 'desk' | 'table' | 'window', { x: number; z: number; y: number; heading: number }>;
  setTime(p: DayPart): void;
  setVisible(on: boolean): void;
  /** Props that move: Bubu's open suitcase etc. stay in place; the framed photo can be swapped for the album picture. */
  setPhoto(url: string | null): void;
  dispose(): void;
}

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createUaeRoom(scene: THREE.Scene): UaeRoom {
  const root = new THREE.Group();
  root.name = 'uae-room';
  root.position.set(UAE.x, 0, UAE.z);
  scene.add(root);
  const geos: THREE.BufferGeometry[] = [];
  const texs: THREE.Texture[] = [];
  const mats: THREE.Material[] = [];
  const rb = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, r = 0.05): THREE.Mesh => {
    const mesh = rbox(root, w, h, d, x, y, z, m, r);
    geos.push(mesh.geometry);
    return mesh;
  };

  // shell
  box(root, -2.7, 2.7, -0.1, 0, -2.3, 2.3, mat(0xb58a62, 0.7), false, true); // wooden floor
  box(root, -2.7, 2.7, 0, 2.8, -2.4, -2.3, mat(0xf3e9db, 0.9), false, true); // north wall
  box(root, -2.8, -2.7, 0, 2.8, -2.4, 2.4, mat(0xf3e9db, 0.9), false, true); // west wall
  box(root, 2.7, 2.8, 0, 2.8, -2.4, 2.4, mat(0xf3e9db, 0.9), false, true); // east wall
  box(root, -2.7, 2.7, 2.8, 2.9, -2.4, 2.4, mat(0xf8f2e8, 0.9), true, false); // ceiling (also blocks the sun)
  // south wall with a window opening (x 0.2 .. 2.4, y 0.9 .. 2.4)
  const wall = mat(0xf3e9db, 0.9);
  box(root, -2.7, 0.2, 0, 2.8, 2.3, 2.4, wall, false, true);
  box(root, 2.4, 2.7, 0, 2.8, 2.3, 2.4, wall, false, true);
  box(root, 0.2, 2.4, 0, 0.9, 2.3, 2.4, wall, false, true);
  box(root, 0.2, 2.4, 2.4, 2.8, 2.3, 2.4, wall, false, true);
  const skyline = (part: DayPart): THREE.CanvasTexture =>
    canvas(512, 384, (g, w, h) => {
      const sky: Record<DayPart, [string, string]> = { morning: ['#8fc4ee', '#ffe2b8'], day: ['#5fa8ee', '#cfe9ff'], evening: ['#4a4a8a', '#ff9a6b'], night: ['#0c1030', '#2b3578'] };
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, sky[part][0]);
      gr.addColorStop(1, sky[part][1]);
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      if (part === 'night') {
        g.fillStyle = '#ffffff';
        for (let i = 0; i < 40; i++) g.fillRect((i * 97) % w, (i * 53) % (h * 0.5), 2, 2);
      }
      const dark = part === 'night' ? '#10152e' : part === 'evening' ? '#3b2f55' : '#6d86a6';
      let x = 0;
      let k = 0;
      while (x < w) {
        const bw = 26 + ((k * 37) % 40);
        const bh = 90 + ((k * 61) % 190);
        g.fillStyle = dark;
        g.fillRect(x, h - bh, bw, bh);
        if (part === 'night' || part === 'evening') {
          g.fillStyle = '#ffd98a';
          for (let wy = h - bh + 10; wy < h - 12; wy += 16) for (let wx = x + 5; wx < x + bw - 6; wx += 11) if (((wx + wy + k) * 7) % 5 < 2) g.fillRect(wx, wy, 5, 7);
        }
        x += bw + 4;
        k++;
      }
    });
  let skyTex = skyline('day');
  texs.push(skyTex);
  const windowMat = new THREE.MeshBasicMaterial({ map: skyTex });
  mats.push(windowMat);
  const view = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.5), windowMat);
  view.position.set(1.3, 1.65, 2.28);
  view.rotation.y = Math.PI;
  root.add(view);
  geos.push(view.geometry);
  const frame = mat(0xffffff, 0.6);
  box(root, 0.15, 2.45, 0.85, 0.95, 2.2, 2.4, frame, false, false);
  box(root, 0.15, 2.45, 2.4, 2.45, 2.2, 2.4, frame, false, false);
  box(root, 0.15, 0.25, 0.9, 2.4, 2.2, 2.4, frame, false, false);
  box(root, 2.35, 2.45, 0.9, 2.4, 2.2, 2.4, frame, false, false);
  box(root, 1.27, 1.33, 0.9, 2.4, 2.25, 2.35, frame, false, false);
  // curtains
  box(root, 0.0, 0.3, 0.2, 2.6, 2.1, 2.2, mat(0xf2c9d6, 0.95), false, false);
  box(root, 2.3, 2.6, 0.2, 2.6, 2.1, 2.2, mat(0xf2c9d6, 0.95), false, false);

  // bed (head at the west wall)
  const wood = mat(0x7a5238, 0.6);
  box(root, -2.65, -0.45, 0.1, 0.34, 0.3, 1.9, wood, true, true);
  rb(2.0, 0.22, 1.5, -1.55, 0.46, 1.1, mat(0xffffff, 0.9), 0.08);
  rb(1.3, 0.1, 1.54, -1.1, 0.6, 1.1, mat(0xf5b8c8, 0.9), 0.05);
  rb(0.5, 0.14, 0.6, -2.4, 0.62, 0.8, mat(0xffffff, 0.9), 0.06);
  rb(0.5, 0.14, 0.6, -2.4, 0.62, 1.4, mat(0xf5d9e2, 0.9), 0.06);
  box(root, -2.7, -2.62, 0.1, 1.2, 0.2, 2.0, wood, true, false);
  // loveseat along the north wall
  rb(1.7, 0.32, 0.8, -1.2, 0.3, -1.85, mat(0x6f9a86, 0.9), 0.08);
  rb(1.7, 0.5, 0.2, -1.2, 0.62, -2.15, mat(0x6f9a86, 0.9), 0.08);
  for (const x of [-1.9, -0.5]) rb(0.2, 0.3, 0.8, x, 0.5, -1.85, mat(0x6f9a86, 0.9), 0.06);
  rb(0.4, 0.34, 0.1, -1.7, 0.62, -1.98, mat(0xf2c14e, 0.9), 0.04);
  // desk and chair on the east side of the north wall, laptop on top
  rb(1.4, 0.06, 0.7, 1.4, 0.74, -1.95, mat(0xdcc7a6, 0.6), 0.02);
  for (const [x, z] of [[0.75, -1.65], [2.05, -1.65], [0.75, -2.25], [2.05, -2.25]] as Array<[number, number]>) box(root, x - 0.03, x + 0.03, 0, 0.74, z - 0.03, z + 0.03, wood, true, false);
  rb(0.5, 0.05, 0.5, 1.3, 0.45, -1.25, mat(0x35373f, 0.9), 0.03);
  box(root, 1.05, 1.55, 0.45, 0.9, -1.1, -1.05, mat(0x35373f, 0.9), true, false);
  rb(0.36, 0.02, 0.26, 1.5, 0.78, -1.95, mat(0x9aa0aa, 0.4), 0.01);
  const lapScreen = rb(0.36, 0.24, 0.015, 1.5, 0.92, -2.08, mat(0x2b2d33, 0.5), 0.01);
  lapScreen.rotation.x = 0.28;
  // wardrobe on the east wall
  rb(0.6, 2.2, 1.6, 2.35, 1.1, 0.4, mat(0xe9dcc8, 0.7), 0.04);
  box(root, 2.04, 2.07, 0.2, 2.0, 0.38, 0.42, mat(0xc8b48e, 0.5), false, false);
  // small round table with two stools in the middle for meals
  const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 20), mat(0xfaf3e8, 0.6));
  tbl.position.set(0.7, 0.72, 0.5);
  tbl.castShadow = true;
  root.add(tbl);
  geos.push(tbl.geometry);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 10), wood);
  leg.position.set(0.7, 0.36, 0.5);
  root.add(leg);
  geos.push(leg.geometry);
  for (const [x, z] of [[0.7, -0.35], [0.7, 1.35]] as Array<[number, number]>) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 14), mat(0xf2c9d6, 0.9));
    st.position.set(x, 0.42, z);
    root.add(st);
    geos.push(st.geometry);
    box(root, x - 0.03, x + 0.03, 0, 0.42, z - 0.03, z + 0.03, wood, true, false);
  }
  // rug
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.15, 28), mat(0xf4e3d8, 1));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0.0, 0.005, 0.1);
  rug.receiveShadow = true;
  root.add(rug);
  geos.push(rug.geometry);
  // Bubu's suitcase, open, near the wardrobe
  rb(0.7, 0.14, 0.5, 1.7, 0.07, 1.65, mat(0x3d8fe0, 0.4), 0.05);
  const lid = rb(0.7, 0.06, 0.5, 1.7, 0.36, 1.98, mat(0x2a6bb0, 0.4), 0.03);
  lid.rotation.x = -1.3;
  // wedding photograph on the wall above the bed
  const photoMat = new THREE.MeshBasicMaterial({
    map: (() => {
      const t = canvas(256, 192, (g, w, h) => {
        g.fillStyle = '#f7d9e3';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#7a4a2a';
        g.beginPath();
        g.arc(95, 100, 32, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#f6efe6';
        g.beginPath();
        g.arc(165, 104, 30, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#e8708f';
        g.fillRect(150, 70, 30, 8);
        g.font = '48px serif';
        g.fillText('♥', 108, 60);
      });
      texs.push(t);
      return t;
    })(),
  });
  mats.push(photoMat);
  rb(0.9, 0.7, 0.04, -2.66, 1.7, 1.1, mat(0x7a5238, 0.5), 0.02).rotation.y = Math.PI / 2;
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.58), photoMat);
  photo.position.set(-2.63, 1.7, 1.1);
  photo.rotation.y = Math.PI / 2;
  root.add(photo);
  geos.push(photo.geometry);
  // fairy lights along the north wall
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff2c8, emissive: 0xffd98a, emissiveIntensity: 1.6 });
  mats.push(bulbMat);
  const bulbGeo = new THREE.SphereGeometry(0.035, 8, 6);
  geos.push(bulbGeo);
  for (let i = 0; i < 26; i++) {
    const u = i / 25;
    const b = new THREE.Mesh(bulbGeo, bulbMat);
    b.position.set(-2.5 + u * 5.0, 2.45 - Math.sin(u * Math.PI * 6) * 0.07 - Math.sin(u * Math.PI) * 0.12, -2.27);
    root.add(b);
  }
  // lamp
  box(root, 1.9, 1.97, 0.78, 1.3, -2.1, -2.04, mat(0x2b2d33, 0.5), false, false);
  rb(0.3, 0.2, 0.3, 1.94, 1.38, -2.07, new THREE.MeshStandardMaterial({ color: 0xffeccc, emissive: 0xffd9a0, emissiveIntensity: 0.9 }), 0.04);

  // lights
  const lamp = new THREE.PointLight(0xffd9a8, 6, 8, 1.6);
  lamp.position.set(0.2, 2.3, 0.2);
  const lamp2 = new THREE.PointLight(0xfff0dc, 3, 6, 1.6);
  lamp2.position.set(-1.6, 1.6, 1.0);
  root.add(lamp, lamp2);
  const lights = [lamp, lamp2];
  const dayLook: Record<DayPart, { l1: number; l2: number; c: number }> = {
    morning: { l1: 1.6, l2: 0.6, c: 0xfff0dc },
    day: { l1: 1.2, l2: 0.5, c: 0xffffff },
    evening: { l1: 2.6, l2: 1.2, c: 0xffd9a8 },
    night: { l1: 2.2, l2: 1.6, c: 0xffcf9a },
  };
  const api: UaeRoom = {
    group: root,
    lights,
    spots: {
      loveseat: { x: UAE.x - 1.2, z: -1.78, y: 0.4, heading: Math.PI / 2 },
      bedEdge: { x: UAE.x - 0.95, z: 1.1, y: 0.44, heading: -Math.PI / 2 },
      desk: { x: UAE.x + 1.3, z: -1.25, y: 0.44, heading: Math.PI },
      table: { x: UAE.x + 0.7, z: 1.35, y: 0.38, heading: Math.PI },
      window: { x: UAE.x + 1.3, z: 1.6, y: 0, heading: 0 },
    },
    setTime(p) {
      skyTex.dispose();
      skyTex = skyline(p);
      windowMat.map = skyTex;
      windowMat.needsUpdate = true;
      const lk = dayLook[p];
      lamp.intensity = lk.l1 * 4;
      lamp2.intensity = lk.l2 * 3;
      lamp.color.setHex(lk.c);
      bulbMat.emissiveIntensity = p === 'night' || p === 'evening' ? 2.0 : 0.6;
    },
    setVisible(on) {
      root.visible = on;
      for (const l of lights) l.visible = on;
    },
    setPhoto(url) {
      if (!url) return;
      const img = new Image();
      img.onload = () => {
        const t = new THREE.Texture(img);
        t.colorSpace = THREE.SRGBColorSpace;
        t.needsUpdate = true;
        texs.push(t);
        photoMat.map = t;
        photoMat.needsUpdate = true;
      };
      img.src = url;
    },
    dispose() {
      root.removeFromParent();
      for (const g of geos) g.dispose();
      for (const t of texs) t.dispose();
      for (const m of mats) m.dispose();
    },
  };
  api.setTime('day');
  return api;
}
