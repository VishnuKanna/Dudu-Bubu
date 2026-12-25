// Developer viewer for the XUV 3XO model: /carview.html?view=front|rear|side|top|inside|three&doors=1
import * as THREE from 'three';
import { createXuv3xo, SEATS } from '../src/game/car';
import { BearRig, DUDU_SPEC, BUBU_SPEC } from '../src/game/characters';
import { createSwift, SWIFT_SEATS, SWIFT } from '../src/game/swift';
import { BUBU_FAMILY } from '../src/game/mission2d';
import { FAMILY_SPECS } from '../src/game/homeext';

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(960, 540);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9c8e0);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.25));
const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
sun.position.set(6, 9, 5);
sun.castShadow = true;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x8f949c, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const isSwift = q.get('car') === 'swift';
const car = isSwift ? createSwift() : createXuv3xo();
scene.add(car.group);
if (q.get('doors')) for (const id of ['fl', 'fr', 'rl', 'rr'] as const) car.setDoor(id, 1);
if (isSwift && q.get('riders')) {
  const mk = (spec: typeof DUDU_SPEC, name: string, seat: keyof typeof SWIFT_SEATS, pose: 'drive' | 'sit'): void => {
    const r = new BearRig(spec, name);
    r.mode = pose;
    r.settle(pose);
    car.group.add(r.root);
    r.root.position.set(SWIFT_SEATS[seat].x, SWIFT.seatY - 0.17, SWIFT_SEATS[seat].z);
    r.root.rotation.y = Math.PI / 2;
    r.belt.visible = true;
  };
  mk(BUBU_FAMILY.father, 'Father', 'driver', 'drive');
  mk(BUBU_FAMILY.mother, 'Mother', 'front', 'sit');
  mk(BUBU_SPEC, 'Bubu', 'rearL', 'sit');
  mk(BUBU_FAMILY.brother, 'Brother', 'rearM', 'sit');
  mk(FAMILY_SPECS.sister, 'Aunt', 'rearR', 'sit');
}
if (!isSwift && q.get('riders')) {
  const mk = (spec: typeof DUDU_SPEC, name: string, seat: keyof typeof SEATS, pose: 'drive' | 'sit'): void => {
    const r = new BearRig(spec, name);
    r.mode = pose;
    r.settle(pose);
    car.group.add(r.root);
    r.root.position.set(SEATS[seat].x, Number(q.get('ry') ?? 0.46 * 1.3 - 0.12), SEATS[seat].z);
    r.root.rotation.y = Math.PI / 2;
    r.belt.visible = true;
  };
  mk(DUDU_SPEC, 'Dudu', 'driver', 'drive');
  mk(BUBU_SPEC, 'Bubu', 'front', 'sit');
}
const view = q.get('view') ?? 'three';
const cam = new THREE.PerspectiveCamera(40, 960 / 540, 0.1, 100);
const P: Record<string, [number[], number[]]> = {
  three: [[5.8, 2.6, 5.6], [0, 1.0, 0]],
  front: [[7.2, 1.2, 0.5], [0, 0.9, 0]],
  frontlow: [[3.9, 0.85, 1.6], [2.6, 0.8, 0]],
  rear: [[-7.2, 1.4, -0.8], [0, 1.0, 0]],
  rearclose: [[-4.4, 1.1, -0.9], [-2.7, 0.95, 0]],
  side: [[0, 1.2, 8], [0, 1.0, 0]],
  top: [[0.01, 9, 0], [0, 0, 0]],
  inside: [[-0.4, 2.4, -2.6], [0.1, 1.0, 0.1]],
};
const [cp, cl] = P[view] ?? P.three!;
cam.position.set(cp[0]!, cp[1]!, cp[2]!);
cam.lookAt(cl[0]!, cl[1]!, cl[2]!);
car.setHeadlights(!!q.get('lights'));
car.update(0.016, 0, 0, 0);
renderer.render(scene, cam);
(window as unknown as { done: boolean }).done = true;
