import * as THREE from 'three';
import { Actor } from './actors';
import { Apartment, P } from './apartment';
import { PoseMode } from './characters';
import { easeInOut } from './camera';
import { City, createCity } from './city';
import { Director } from './director';
import { createHome2, Home2 } from './home2';
import { BIKE, BikeRunner, createMotorcycle, Motorcycle } from './motorcycle';
import { Nav } from './nav';
import { Look, LOOKS, mixLook } from './timeofday';
import { mat, rbox, World } from './world';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const smooth = (u: number): number => u * u * (3 - 2 * u);

export interface Scene4Ctx {
  d: Director;
  scene: THREE.Scene;
  nav: Nav;
  world: World;
  oldApt: Apartment;
  /** Registers something that must be disposed together with the game. */
  own: <T extends { dispose(): void }>(x: T) => T;
}

/** Read-only handles on the objects a running Scene 4 owns, so tests can inspect them. Cleared when the scene ends. */
export const probe: { city: City | null; runner: BikeRunner | null; bike: Motorcycle | null; home: Home2 | null } = {
  city: null,
  runner: null,
  bike: null,
  home: null,
};

/** Where a rider sits on the motorcycle (the bike faces +x, riders are parented to bike.lean). */
export const RIDER = { y: BIKE.seatTop - 0.06, yaw: Math.PI / 2 };

interface Shot {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}
type ShotFn = (out: Shot) => void;

/** Furniture footprints in the 2BHK (mirrors the collision blocks in home2.ts); a footprint only matters once its set has been placed. */
const FOOTPRINTS: Array<{ r: [number, number, number, number]; set: keyof Home2['sets'] | null }> = [
  { r: [606.8, 609.0, -5.9, -2.1], set: 'sofa' },
  { r: [610.8, 612.4, -4.5, -3.5], set: 'tv' },
  { r: [617.1, 617.8, -3.7, -0.5], set: 'tv' },
  { r: [612.1, 615.0, -15.7, -14.3], set: 'dining' },
  { r: [630.4, 636, -6.3, -3.5], set: 'mainBed' },
  { r: [630.4, 636, -16.0, -14.0], set: 'secondBed' },
  { r: [600.1, 601.0, -9.7, -6.3], set: 'shelf' },
  { r: [600.1, 609.6, -20, -18.9], set: null },
  { r: [600.1, 601.3, -19.2, -9.6], set: null },
  { r: [603.7, 607.3, -15.6, -14.0], set: null },
];
/** Key points of the 2BHK floor plan (doorways and room centres) used to route the couple around furniture and walls. */
const NODES: Array<[number, number]> = [
  [598.0, -3.5], [603.0, -2.0], [610.0, -0.9], [610.0, -8.5], [604.5, -9.5], [616.2, -8.5], [616.0, -5.9], [618.15, -5.9], [621.5, -5.9],
  [616.0, -15.6], [618.15, -15.6], [621.5, -15.6], [610.0, -12.3], [606.5, -12.5], [613.6, -8.5], [604.0, -6.5], [614.0, -2.0],
];

function homeBlocked(home: Home2, x: number, z: number, rad: number): boolean {
  for (const f of FOOTPRINTS) {
    if (f.set && !home.sets[f.set].visible) continue;
    const r = f.r;
    if (x > r[0] - rad && x < r[1] + rad && z > r[2] - rad && z < r[3] + rad) return true;
  }
  // the partition between the living area and the bedrooms has two doorways
  if (x > 617.9 && x < 618.4 && z < 0 && z > -20 && !(z > -6.5 && z < -4.7) && !(z > -16.3 && z < -14.5)) return true;
  return false;
}

function homeClear(home: Home2, x0: number, z0: number, x1: number, z1: number, rad: number): boolean {
  const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.12));
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    if (homeBlocked(home, x0 + (x1 - x0) * u, z0 + (z1 - z0) * u, rad)) return false;
  }
  return true;
}

/** Shortest walkable route between two points of the 2BHK that avoids placed furniture and the partition walls. */
export function homeRoute(home: Home2, from: [number, number], to: [number, number]): Array<[number, number]> {
  const rad = 0.3;
  if (homeClear(home, from[0], from[1], to[0], to[1], rad)) return [to];
  const pts: Array<[number, number]> = [from, ...NODES.filter((n) => !homeBlocked(home, n[0], n[1], rad)), to];
  const dist = new Array<number>(pts.length).fill(Infinity);
  const prev = new Array<number>(pts.length).fill(-1);
  const done = new Array<boolean>(pts.length).fill(false);
  dist[0] = 0;
  for (let it = 0; it < pts.length; it++) {
    let u = -1;
    for (let i = 0; i < pts.length; i++) if (!done[i] && (u < 0 || (dist[i] ?? Infinity) < (dist[u] ?? Infinity))) u = i;
    if (u < 0 || !Number.isFinite(dist[u] ?? Infinity)) break;
    done[u] = true;
    const pu = pts[u];
    if (!pu) break;
    for (let v = 0; v < pts.length; v++) {
      const pv = pts[v];
      if (!pv || done[v]) continue;
      if (!homeClear(home, pu[0], pu[1], pv[0], pv[1], rad)) continue;
      const nd = (dist[u] ?? Infinity) + Math.hypot(pu[0] - pv[0], pu[1] - pv[1]);
      if (nd < (dist[v] ?? Infinity)) {
        dist[v] = nd;
        prev[v] = u;
      }
    }
  }
  const path: Array<[number, number]> = [];
  let c = pts.length - 1;
  if (prev[c] === -1) return [to];
  while (c > 0) {
    const pc = pts[c];
    if (pc) path.unshift(pc);
    c = prev[c] ?? 0;
  }
  return path;
}

const isEmbrace = (m: PoseMode | null): boolean => m === 'hugStand' || m === 'leanStand';

/** A small office tote for Bubu. */
export function makeBag(): THREE.Group {
  const g = new THREE.Group();
  rbox(g, 0.34, 0.26, 0.12, 0, 0.13, 0, mat(0x6a3f55, 0.7), 0.04);
  rbox(g, 0.36, 0.05, 0.14, 0, 0.27, 0, mat(0xd9708f, 0.6), 0.02);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.015, 8, 16, Math.PI), mat(0xe8c77a, 0.4));
  handle.position.set(0, 0.27, 0);
  g.add(handle);
  return g;
}

/** Squash-and-stretch growth from the floor (the furniture groups keep world coordinates, so only Y scales). */
function growUp(d: Director, g: THREE.Object3D, dur = 0.55): Promise<void> {
  g.visible = true;
  g.scale.y = 0.001;
  return d.tween(dur, (u) => {
    const c1 = 1.70158;
    const s = 1 + (c1 + 1) * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
    g.scale.y = Math.max(0.001, s);
  }).then(() => {
    g.scale.y = 1;
  });
}

/** Pops a decor item in place. */
function popIn(d: Director, g: THREE.Object3D, dur = 0.4): Promise<void> {
  g.visible = true;
  g.scale.setScalar(0.001);
  return d.tween(dur, (u) => {
    const c1 = 1.70158;
    const s = 1 + (c1 + 1) * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
    g.scale.setScalar(Math.max(0.001, s));
  }).then(() => {
    g.scale.setScalar(1);
  });
}

/**
 * Mission 1 - Scene 4: A Bigger Dream. A fully cinematic scene (no player input).
 *  1 bedroom morning -> 2 motorcycle ride -> 3 drop-off at GT -> 4 three weeks pass -> 5 visiting the 2BHK
 *  -> 6 moving day -> 7 our new beginning. The title card and the fade-out are handled by Game.
 */
export async function runScene4(ctx: Scene4Ctx): Promise<void> {
  const { d, scene, nav, world, oldApt: apt, own } = ctx;
  const { dudu, bubu, audio } = d;
  const alive = () => d.isAlive();

  // ---------- helpers ----------
  const setOldLook = (l: Look): void => {
    apt.setLook(l);
    d.setAmbient(l.hemi);
  };
  const fadeOldLook = (from: Look, to: Look, dur: number): Promise<void> => d.tween(dur, (u) => setOldLook(mixLook(from, to, easeInOut(u))));
  const burst = (x: number, y: number, z: number, n: number) => d.fx.burst(V(x, y, z), n);
  const face = (a: Actor, tx: number, tz: number): number => Math.atan2(tx - a.x, tz - a.z);
  const both = (a: Promise<void>, b: Promise<void>): Promise<void> => Promise.all([a, b]).then(() => undefined);
  let home: Home2 | null = null;
  /** Walks inside the 2BHK along a route that avoids placed furniture and the partition walls. */
  /** Both walk, but the one whose goal is further from where they are now sets off first so they never pass through each other. */
  const pair = async (dx: number, dz: number, ds: number, bx: number, bz: number, bs: number): Promise<void> => {
    const cx = (dudu.x + bubu.x) / 2;
    const cz = (dudu.z + bubu.z) / 2;
    const dDudu = Math.hypot(dx - cx, dz - cz);
    const dBubu = Math.hypot(bx - cx, bz - cz);
    const duduFirst = dDudu >= dBubu;
    await both(
      (async () => {
        if (!duduFirst) await d.wait(0.9);
        await go(dudu, dx, dz, ds);
      })(),
      (async () => {
        if (duduFirst) await d.wait(0.9);
        await go(bubu, bx, bz, bs);
      })(),
    );
  };
  const go = async (a: Actor, x: number, z: number, speed: number): Promise<void> => {
    if (!home) return a.walkTo(x, z, speed);
    for (const [px, pz] of homeRoute(home, [a.x, a.z], [x, z])) await a.walkTo(px, pz, speed);
  };

  const sunBase = world.sun.color.getHex();
  const sky = {
    morning: { top: [0.45, 0.68, 1.0], mid: [0.8, 0.9, 1.0], low: [1.0, 0.92, 0.82] },
    evening: { top: [0.36, 0.36, 0.64], mid: [0.98, 0.62, 0.5], low: [1.0, 0.78, 0.52] },
  } as const;
  const setSky = (k: 'morning' | 'evening'): void => world.setSkyLook([...sky[k].top], [...sky[k].mid], [...sky[k].low]);

  // ---------- per-frame state ----------
  const state = { city: null as City | null, runner: null as BikeRunner | null, bike: null as Motorcycle | null, riding: false };
  let cur: ShotFn | null = null;
  let hasFrom = false;
  let bt = 1;
  let bdur = 1;
  const sB: Shot = { pos: V(0, 0, 0), look: V(0, 0, 0) };
  const fromPos = V(0, 0, 0);
  const fromLook = V(0, 0, 0);
  const camPos = V(0, 0, 0);
  const camLook = V(0, 0, 0);
  /** Switches to a new live camera shot, gliding from wherever the camera is right now (no hard cut). */
  const setShot = (fn: ShotFn, dur: number, fromCurrent = false): void => {
    hasFrom = cur !== null || fromCurrent;
    if (cur !== null) {
      fromPos.copy(camPos);
      fromLook.copy(camLook);
    } else if (fromCurrent) {
      fromPos.copy(d.cameraPos());
      fromLook.copy(d.cameraLook());
    }
    cur = fn;
    bt = hasFrom ? 0 : 1;
    bdur = Math.max(0.2, dur);
  };
  const stopShots = (): void => {
    cur = null;
    hasFrom = false;
  };

  // live camera that follows the couple through the 2BHK, kept inside the room they are in
  const ROOMS: Array<[number, number, number, number]> = [
    [590.15, 599.4, -5.3, -1.7],
    [600.4, 617.6, -19.6, 3.3],
    [618.7, 635.6, -9.6, -0.5],
    [618.7, 635.6, -19.6, -10.4],
  ];
  const roomOf = (x: number, z: number): [number, number, number, number] => ROOMS.find((r) => x >= r[0] - 0.4 && x <= r[1] + 0.4 && z >= r[2] - 0.4 && z <= r[3] + 0.4) ?? ROOMS[1] ?? [600, 617, -19, 3];
  let frameDt = 1 / 60;
  const couple = { h: 0, cx: 0, cz: 0, init: false };
  const coupleShot =
    (back: number, side: number, height: number, lookAhead = 1.2): ShotFn => {
    const sm = { init: false, x: 0, y: 0, z: 0 };
    return (o) => {
      const cx = couple.cx;
      const cz = couple.cz;
      const fx = Math.sin(couple.h);
      const fz = Math.cos(couple.h);
      const room = roomOf(cx, cz);
      const px = Math.min(room[1], Math.max(room[0], cx - fx * back - fz * side));
      const pz = Math.min(room[3], Math.max(room[2], cz - fz * back + fx * side));
      const close = Math.hypot(px - cx, pz - cz) < 2.6;
      const py = close ? Math.max(height, 2.6) : height;
      // the room clamp changes at doorways, so ease towards the target instead of snapping
      if (!sm.init || Math.hypot(px - sm.x, pz - sm.z) > 12) {
        sm.init = true;
        sm.x = px;
        sm.y = py;
        sm.z = pz;
      } else {
        const k = 1 - Math.exp(-3.2 * Math.min(frameDt, 0.1));
        sm.x += (px - sm.x) * k;
        sm.y += (py - sm.y) * k;
        sm.z += (pz - sm.z) * k;
      }
      o.pos.set(sm.x, sm.y, sm.z);
      o.look.set(cx + fx * lookAhead, 1.1, cz + fz * lookAhead);
    };
    };

  const unhook = d.onFrame((dt, t) => {
    frameDt = dt;
    const city = state.city;
    if (city) city.update(dt, t);
    const runner = state.runner;
    if (runner && state.riding) {
      runner.update(dt);
      for (const a of [dudu, bubu]) {
        a.x = runner.pos.x;
        a.z = runner.pos.z;
        a.y = 0;
      }
      d.setFocus(runner.pos);
      audio.setEngine(Math.min(1, runner.v / 10), 0.5);
    }
    // soft separation: when the two walk past each other they sidestep instead of passing through
    if (!dudu.external && !bubu.external && !isEmbrace(dudu.poseOverride) && !isEmbrace(bubu.poseOverride) && Math.abs(bubu.y - dudu.y) < 0.3) {
      let sx = bubu.x - dudu.x;
      let sz = bubu.z - dudu.z;
      const sd = Math.hypot(sx, sz);
      if (sd < 0.46) {
        if (sd < 1e-3) {
          sx = 1;
          sz = 0;
        } else {
          sx /= sd;
          sz /= sd;
        }
        const push = (0.46 - sd) * Math.min(1, dt * 8) * 0.5;
        dudu.x -= sx * push;
        dudu.z -= sz * push;
        bubu.x += sx * push;
        bubu.z += sz * push;
      }
    }
    // smoothed couple pose for the follow camera (heading changes while they turn must not whip the camera round)
    {
      const tx = (dudu.x + bubu.x) / 2;
      const tz = (dudu.z + bubu.z) / 2;
      if (!couple.init || Math.hypot(tx - couple.cx, tz - couple.cz) > 3) {
        couple.init = true;
        couple.h = dudu.heading;
        couple.cx = tx;
        couple.cz = tz;
      } else {
        const k = Math.min(1, dt * 2.2);
        let dh = dudu.heading - couple.h;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        couple.h += dh * k;
        couple.cx += (tx - couple.cx) * Math.min(1, dt * 5);
        couple.cz += (tz - couple.cz) * Math.min(1, dt * 5);
      }
    }
    if (cur) {
      cur(sB);
      if (hasFrom && bt < 1) {
        bt = Math.min(1, bt + dt / bdur);
        const u = smooth(bt);
        camPos.lerpVectors(fromPos, sB.pos, u);
        camLook.lerpVectors(fromLook, sB.look, u);
        if (bt >= 1) hasFrom = false;
      } else {
        camPos.copy(sB.pos);
        camLook.copy(sB.look);
      }
      d.camSet(camPos, camLook);
    }
  });

  const restoreWorld = (): void => {
    world.sun.color.setHex(sunBase);
    d.setSunScale(1);
  };

  try {
    // =====================================================================================
    // 1. THE BEDROOM, MORNING
    // =====================================================================================
    apt.group.visible = true;
    apt.prepareForScene3(nav);
    apt.enableDaylight(true);
    setOldLook(LOOKS.morning);
    for (const a of [dudu, bubu]) {
      a.goal = null;
      a.lookAt = null;
      a.external = false;
      a.poseOverride = null;
      a.rig.setHeadTurn(0);
      a.rig.setBackpack(false);
      a.rig.root.visible = true;
    }
    d.setFocus(null);
    d.setSunScale(1);
    d.setCompanionFollow(false);
    d.hud.set({ step: 1, letterbox: true, hud: false, controls: false });
    audio.setNight(0);
    audio.setBirds(0.9);

    // a standing mirror and Bubu's office bag
    const mirror = new THREE.Group();
    rbox(mirror, 0.8, 1.75, 0.06, 0, 0.9, 0, mat(0xe8c77a, 0.35), 0.03);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 1.58), new THREE.MeshStandardMaterial({ color: 0xcfe8f2, emissive: 0xbfdcec, emissiveIntensity: 0.55, roughness: 0.1 }));
    pane.position.set(0, 0.9, 0.035);
    mirror.add(pane);
    mirror.position.set(319.4, 0, -13.8);
    scene.add(mirror);
    own({
      dispose() {
        pane.geometry.dispose();
        (pane.material as THREE.Material).dispose();
        mirror.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry && m !== pane) m.geometry.dispose();
        });
        scene.remove(mirror);
      },
    });
    const bag = makeBag();
    bag.position.set(323.5, 0.66, -6.65);
    scene.add(bag);
    own({
      dispose() {
        bag.removeFromParent();
        bag.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
        });
      },
    });

    dudu.place(322.1, -11.6, 0, -Math.PI / 2);
    bubu.place(319.4, -12.2, 0, Math.PI);
    d.setExpr(dudu, 'happy');
    d.setExpr(bubu, 'happy');
    d.camSet(V(315.9, 1.7, -10.2), V(319.9, 1.2, -12.2));
    void d.fade(0, 1.8);
    void d.camMove(V(317.4, 1.55, -10.7), V(320.0, 1.2, -12.3), 8);
    await d.wait(1.4);

    // Bubu gets ready: adjusts her bow in the mirror, smooths her hoodie
    bubu.poseOverride = 'adjustBow';
    await d.wait(2.6);
    bubu.poseOverride = null;
    d.setExpr(bubu, 'shy');
    await d.wait(0.6);
    // Dudu waits patiently
    dudu.lookAt = V(bubu.x, 1.0, bubu.z);
    await d.wait(0.4);
    // she turns to him
    const h0 = bubu.heading;
    const h1 = face(bubu, dudu.x, dudu.z);
    await d.tween(0.9, (u) => (bubu.heading = h0 + ((h1 - h0 + Math.PI * 3) % (Math.PI * 2) - Math.PI) * easeInOut(u)));
    bubu.heading = h1;
    await d.say(bubu, 'How do I look?', 'shy');
    await d.say(dudu, 'Like the best part of my morning.', 'love');
    burst(318.4, 1.9, -11.0, 3);

    // she fetches her office bag from the bedside table
    void d.camMove(V(316.6, 1.85, -4.9), V(320.8, 1.0, -7.2), 4.5);
    dudu.lookAt = null;
    await bubu.walkTo(319.0, -9.0, 1.7);
    await bubu.walkTo(319.4, -6.3, 1.7);
    await bubu.walkTo(322.3, -6.3, 1.7);
    bubu.lookAt = V(323.5, 0.8, -6.65);
    await d.wait(0.4);
    bubu.poseOverride = 'reach';
    await d.wait(0.6);
    bag.removeFromParent();
    bag.position.set(0.32, 0.5, 0.06);
    bubu.rig.root.add(bag);
    bubu.poseOverride = null;
    bubu.lookAt = null;
    d.setExpr(bubu, 'happy');
    audio.rustle();
    await d.wait(0.4);
    if (!alive()) return;

    // they meet at the bedroom door; Dudu fixes her bow, a sweet moment
    void d.camMove(V(318.2, 1.55, -8.8), V(315.5, 1.15, -6.1), 3.6);
    void dudu.walkTo(319.4, -10.5, 1.8).then(() => dudu.walkTo(316.4, -5.7, 1.8));
    await bubu.walkTo(315.5, -6.1, 1.6);
    await d.wait(1.0);
    dudu.lookAt = V(bubu.x, 1.0, bubu.z);
    bubu.lookAt = V(dudu.x, 1.0, dudu.z);
    await d.wait(0.5);
    dudu.poseOverride = 'adjustBow';
    d.setExpr(bubu, 'shy');
    await d.wait(1.6);
    dudu.poseOverride = null;
    burst(315.5, 1.9, -6.1, 4);
    await d.say(dudu, "You're going to be amazing today.", 'happy');
    await d.say(bubu, 'Because you believe in me.', 'love');
    dudu.lookAt = null;
    bubu.lookAt = null;
    // out through the bedroom door while the picture fades
    void d.fade(1, 1.4);
    void both(bubu.walkTo(311.0, -5.8, 1.6), dudu.walkTo(311.8, -5.4, 1.6));
    await d.wait(1.5);
    audio.setBirds(0);
    if (!alive()) return;

    // =====================================================================================
    // 2. THE MOTORCYCLE RIDE
    // =====================================================================================
    d.hud.set({ step: 2 });
    apt.group.visible = false;
    bag.removeFromParent();
    const city = own(createCity(scene));
    const bike = own(createMotorcycle());
    scene.add(bike.group);
    const runner = new BikeRunner(bike, city.route);
    state.city = city;
    state.bike = bike;
    state.runner = runner;
    probe.city = city;
    probe.bike = bike;
    probe.runner = runner;
    setSky('morning');
    world.sun.color.setHex(0xfff0d8);
    d.setAmbient(null);
    d.setSunScale(0.95);

    const mount = (a: Actor, x: number, pose: 'rideFront' | 'ridePillion'): void => {
      a.external = true;
      a.goal = null;
      a.lookAt = null;
      bike.lean.add(a.rig.root);
      a.rig.root.position.set(x, RIDER.y, 0);
      a.rig.root.rotation.set(0, RIDER.yaw, 0);
      a.poseOverride = pose;
      a.rig.settle(pose);
    };
    const dismount = (a: Actor, x: number, z: number, heading: number): void => {
      a.rig.root.removeFromParent();
      scene.add(a.rig.root);
      a.external = false;
      a.poseOverride = null;
      a.place(x, z, 0, heading);
    };
    mount(dudu, BIKE.duduX, 'rideFront');
    mount(bubu, BIKE.bubuX, 'ridePillion');
    bag.position.set(0, 0.12, 0);
    bike.rack.add(bag);
    bag.rotation.set(0, 0, 0);
    d.setExpr(dudu, 'happy');
    d.setExpr(bubu, 'happy');
    audio.setCity(0.8);
    state.riding = true;
    runner.update(0.001);
    const p0 = runner.pos.clone();

    // camera shots (all live, relative to the bike)
    const up = (y: number): THREE.Vector3 => V(0, y, 0);
    const pr = runner.pos;
    const fw = runner.forward;
    const shotWideAhead = (ax: number, ay: number, az: number): ShotFn => {
      const anchor = V(ax, ay, az);
      return (o) => {
        o.pos.copy(anchor);
        o.look.copy(pr).add(up(1.0));
      };
    };
    const shotSide: ShotFn = (o) => {
      // from the median strip, looking at the bike side-on while keeping pace
      o.pos.set(pr.x + 0.8, 1.1, 800.0 + 0.3);
      o.look.set(pr.x + 0.4, 1.0, pr.z);
    };
    const shotRear: ShotFn = (o) => {
      o.pos.set(pr.x - fw.x * 4.4, 1.7, pr.z - fw.z * 4.4 + 0.5);
      o.look.set(pr.x + fw.x * 4, 1.0, pr.z + fw.z * 4);
    };
    const shotFront: ShotFn = (o) => {
      o.pos.set(pr.x + fw.x * 4.6 - fw.z * 0.4, 1.35, pr.z + fw.z * 4.6 + fw.x * 0.4);
      o.look.set(pr.x, 1.05, pr.z);
    };
    const shotClose: ShotFn = (o) => {
      // front three-quarter close-up of the pair
      o.pos.set(pr.x + fw.x * 2.1 + 1.3, 1.35, pr.z + fw.z * 2.1 + 0.9);
      o.look.set(pr.x - fw.x * 0.35, 1.2, pr.z - fw.z * 0.35);
    };
    const shotHigh: ShotFn = (o) => {
      // wide city traffic: high above the avenue, trailing behind
      o.pos.set(pr.x - fw.x * 13 + 4, 8.5, pr.z - fw.z * 13 + 10);
      o.look.set(pr.x + fw.x * 6, 0.8, pr.z + fw.z * 6);
    };

    setShot(shotWideAhead(p0.x + 15, 4.2, 800 - 9.5), 1);
    void d.fade(0, 1.4);
    d.audio.horn();
    await d.wait(1.0);
    city.holdRed(0, true); // the first signal is red when we reach it
    await runner.goTo(14, 9, false);
    setShot(shotSide, 2.2);
    await runner.goTo(52, 9, false);
    setShot(shotRear, 2.4);
    await d.say(dudu, 'Ready for your big day?', 'happy');
    await runner.goTo(city.stopLineS[0] - 14, 9, false);
    setShot(shotHigh, 3);
    d.audio.horn();
    await runner.goTo(city.stopLineS[0], 9, true); // brakes to a halt at the stop line
    audio.setEngine(0.05, 0.4);
    setShot(shotClose, 1.8);
    await d.say(bubu, 'As long as you are driving, always.', 'love');
    await d.wait(1.8);
    city.holdRed(0, false);
    let guard = 0;
    while (city.signal(0) !== 'green' && guard++ < 160 && alive()) await d.wait(0.25);
    setShot(shotFront, 2.0);
    await runner.goTo(city.stopLineS[0] + 40, 9.5, false);

    // second signal: obey whatever it shows
    setShot(shotRear, 2.5);
    await runner.goTo(city.stopLineS[1] - 10, 9, false);
    if (city.signal(1) !== 'green') {
      await runner.goTo(city.stopLineS[1], 9, true);
      setShot(shotClose, 1.6);
      guard = 0;
      while (city.signal(1) !== 'green' && guard++ < 160 && alive()) await d.wait(0.25);
    }
    setShot(shotSide, 2.0);
    await runner.goTo(city.stopLineS[1] + 36, 9.5, false);
    setShot(shotHigh, 3.2);
    await runner.goTo(city.parkS - 38, 9, false);
    setShot(shotFront, 2.4);
    if (!alive()) return;

    // =====================================================================================
    // 3. DROP-OFF AT THE GT OFFICE
    // =====================================================================================
    d.hud.set({ step: 3 });
    const doorPos = city.campus.door;
    await runner.goTo(city.parkS, 7.5, true);
    audio.stopEngine();
    state.riding = true;
    const park = V(runner.pos.x, 0, runner.pos.z);
    setShot((o) => {
      o.pos.set(park.x - 3.4, 1.5, park.z - 2.6);
      o.look.set(park.x, 1.15, park.z + 0.4);
    }, 2.4);
    await d.wait(1.2);
    d.setExpr(dudu, 'happy');
    d.setExpr(bubu, 'happy');
    // Bubu steps down on the near (west) side and takes her bag
    state.riding = false;
    const bx = park.x - 0.95;
    const bz = park.z + 0.55;
    dismount(bubu, bx, bz, Math.PI / 2);
    bubu.rig.settle('idle');
    bag.removeFromParent();
    bag.position.set(0.32, 0.5, 0.06);
    bubu.rig.root.add(bag);
    audio.rustle();
    dudu.x = park.x;
    dudu.z = park.z;
    audio.setCity(0.45);
    bubu.lookAt = V(park.x, 1.0, park.z);
    await d.say(bubu, 'Thank you for the ride!', 'happy');
    await d.say(dudu, 'Go show them what you have got.', 'love');
    burst(park.x - 0.5, 1.9, park.z, 4);
    // a goodbye wave, then she walks to the doors
    bubu.lookAt = null;
    bubu.poseOverride = 'wave';
    await d.wait(1.3);
    bubu.poseOverride = null;
    city.campus.setDoorsOpen(true);
    d.audio.whoosh();
    // the camera stays on Dudu (over his shoulder) as she walks away and disappears inside
    setShot((o) => {
      o.pos.set(park.x + 1.7, 1.75, park.z + 3.0);
      o.look.set(park.x - 0.3, 1.25, park.z - 6);
    }, 2.4);
    dudu.rig.setHeadTurn(0.9);
    void bubu.walkTo(doorPos.x, park.z - 6, 1.7).then(() => bubu.walkTo(doorPos.x, doorPos.z + 2.0, 1.7)).then(() => bubu.walkTo(doorPos.x, doorPos.z - 4, 1.7));
    await d.wait(5.5);
    d.setExpr(dudu, 'content');
    await d.wait(2.6); // Dudu lingers on the spot where she went in
    city.campus.setDoorsOpen(false);
    await d.wait(1.6);
    dudu.rig.setHeadTurn(0);
    bubu.rig.root.visible = false;
    if (!alive()) return;
    void d.fade(1, 1.3);
    await d.wait(1.4);

    // =====================================================================================
    // 4. THREE WEEKS PASS (calendar montage)
    // =====================================================================================
    d.hud.set({ step: 4 });
    // Dudu steps off the bike for the montage
    dismount(dudu, park.x - 1.0, park.z + 1.2, Math.PI);
    bubu.rig.root.visible = true;
    bag.removeFromParent();
    stopShots();
    audio.setCity(0);

    let flips = 0;
    const month = 'MARCH';
    const showDay = (day: number): void => {
      const cap = day >= 24 ? '3 weeks later' : day >= 17 ? 'Week 3' : day >= 10 ? 'Week 2' : 'Week 1';
      flips++;
      d.hud.set({ calendar: { day, month, flips, caption: cap } });
    };
    showDay(3);
    audio.pageFlip();
    const flipper = (async () => {
      for (let day = 4; day <= 24; day++) {
        await d.wait(0.95);
        if (!alive()) return;
        audio.pageFlip();
        showDay(day);
      }
    })();

    // beat A (days 3-9): morning at the old apartment, Dudu hands Bubu her bag and waves her off
    apt.group.visible = true;
    apt.enableDaylight(true);
    setOldLook(LOOKS.morning);
    audio.setBirds(0.7);
    d.setFocus(null);
    d.setSunScale(1);
    for (const a of [dudu, bubu]) {
      a.external = false;
      a.rig.settle('idle');
    }
    bubu.rig.root.add(bag);
    dudu.place(303.6, -3.4, 0, -Math.PI / 2);
    bubu.place(302.6, -3.0, 0, Math.PI / 2);
    d.camSet(V(306.8, 1.7, -0.9), V(302.4, 1.2, -3.2));
    void d.fade(0, 1.0);
    void d.camMove(V(306.4, 1.55, -1.4), V(301.8, 1.2, -3.3), 5.0);
    d.setExpr(dudu, 'happy');
    d.setExpr(bubu, 'happy');
    await d.wait(1.6);
    dudu.poseOverride = 'wave';
    await both(bubu.walkTo(298.6, -3.5, 1.6), d.wait(2.6));
    bubu.rig.root.visible = true;
    bubu.lookAt = V(dudu.x, 1.0, dudu.z);
    await d.wait(1.0);
    dudu.poseOverride = null;
    void d.fade(1, 0.9);
    await d.wait(1.0);
    if (!alive()) return;

    // beat B (days 10-15): evening outside the office, Dudu waits for Bubu
    apt.group.visible = false;
    audio.setBirds(0);
    audio.setCity(0.4);
    setSky('evening');
    world.sun.color.setHex(0xff9a5a);
    d.setSunScale(0.55);
    d.setAmbient(0.6);
    bubu.lookAt = null;
    bag.removeFromParent();
    bubu.rig.root.add(bag);
    bubu.place(doorPos.x + 0.4, doorPos.z - 3.0, 0, 0);
    dudu.place(park.x - 3.1, park.z + 0.6, 0, -Math.PI / 4);
    d.setFocus(V(park.x - 1.5, 0, park.z - 2));
    d.camSet(V(park.x - 8.5, 1.9, park.z + 5.0), V(park.x - 2.0, 1.3, park.z - 4.5));
    city.campus.setDoorsOpen(true);
    void d.fade(0, 1.0);
    void d.camMove(V(park.x - 7.4, 1.7, park.z + 2.8), V(park.x - 2.1, 1.3, park.z - 3.2), 5.0);
    dudu.poseOverride = 'wave';
    d.setExpr(dudu, 'excited');
    await d.wait(1.2);
    await bubu.walkTo(doorPos.x, doorPos.z + 2.4, 1.6);
    d.setExpr(bubu, 'excited');
    city.campus.setDoorsOpen(false);
    bubu.poseOverride = 'wave';
    await d.wait(0.8);
    bubu.poseOverride = null;
    // she hurries to him and they hug (Dudu stands to Bubu's right, i.e. at smaller x when both face +z)
    const meetX = park.x - 3.1;
    const meetZ = park.z - 1.4;
    dudu.poseOverride = null;
    await both(bubu.walkTo(meetX + 0.62, meetZ, 2.3), dudu.walkTo(meetX, meetZ, 1.3));
    await d.tween(0.6, (u) => {
      dudu.heading += (Math.PI - dudu.heading) * Math.min(1, u * 0.2);
    });
    dudu.heading = Math.PI;
    bubu.heading = Math.PI;
    dudu.poseOverride = 'hugStand';
    bubu.poseOverride = 'leanStand';
    d.setExpr(dudu, 'love');
    d.setExpr(bubu, 'love');
    burst(meetX + 0.3, 2.0, meetZ, 5);
    audio.chime();
    void d.camMove(V(meetX + 1.0, 1.4, meetZ - 3.2), V(meetX + 0.3, 1.2, meetZ), 3.0);
    await d.wait(2.8);
    dudu.poseOverride = null;
    bubu.poseOverride = null;
    void d.fade(1, 0.9);
    await d.wait(1.0);
    if (!alive()) return;

    // beat C (days 16-24): evenings on the old sofa, house-hunting, the sun rises and sets again and again
    audio.setCity(0);
    city.campus.setDoorsOpen(false);
    state.city = null;
    restoreWorld();
    apt.group.visible = true;
    apt.enableDaylight(true);
    bubu.rig.root.visible = true;
    bag.removeFromParent();
    const sofa = P.sofa;
    const tablet = new THREE.Group();
    rbox(tablet, 0.3, 0.02, 0.2, 0, 0, 0, new THREE.MeshStandardMaterial({ color: 0x2b2733, emissive: 0xbfe0ff, emissiveIntensity: 0.9, roughness: 0.3 }), 0.01);
    tablet.position.set(sofa.seatX - 0.15, 0.78, sofa.bubuZ);
    tablet.rotation.set(0, 0, 0.35);
    scene.add(tablet);
    own({
      dispose() {
        tablet.removeFromParent();
        tablet.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          if (m.material) (m.material as THREE.Material).dispose();
        });
      },
    });
    setOldLook(LOOKS.evening);
    dudu.place(sofa.seatX, sofa.duduZ, sofa.top, -Math.PI / 2);
    bubu.place(sofa.seatX, sofa.bubuZ, sofa.top, -Math.PI / 2);
    dudu.poseOverride = 'sitChair';
    bubu.poseOverride = 'sitChair';
    dudu.rig.settle('sitChair');
    bubu.rig.settle('sitChair');
    d.setExpr(dudu, 'content');
    d.setExpr(bubu, 'excited');
    d.camSet(V(304.6, 1.3, -1.0), V(309.4, 1.0, -2.9));
    void d.fade(0, 1.0);
    void d.camMove(V(305.4, 1.2, -1.6), V(309.6, 1.0, -2.6), 11.0);
    // time passes at the window: evening -> night -> morning -> day -> evening
    await d.wait(1.0);
    await fadeOldLook(LOOKS.evening, LOOKS.night, 2.4);
    d.setExpr(dudu, 'happy');
    burst(309.6, 1.7, -2.6, 3);
    await fadeOldLook(LOOKS.night, LOOKS.morning, 2.4);
    await fadeOldLook(LOOKS.morning, LOOKS.day, 1.6);
    await fadeOldLook(LOOKS.day, LOOKS.evening, 2.4);
    d.setExpr(bubu, 'love');
    await flipper;
    await d.wait(1.8); // "3 weeks later" stays on screen for a moment
    void d.fade(1, 1.2);
    await d.wait(1.3);
    tablet.visible = false;
    d.hud.set({ calendar: null });
    dudu.poseOverride = null;
    bubu.poseOverride = null;
    if (!alive()) return;

    // =====================================================================================
    // 5. VISITING THE 2BHK
    // =====================================================================================
    d.hud.set({ step: 5 });
    apt.group.visible = false;
    audio.setBirds(0);
    const h2: Home2 = own(createHome2(scene, nav));
    home = h2;
    probe.home = h2;
    const home2 = h2;
    probe.city = null;
    home2.group.visible = true;
    for (const l of home2.lights) l.visible = true;
    home2.enableDaylight(true);
    home2.setLook(LOOKS.day);
    d.setAmbient(LOOKS.day.hemi);
    d.setFocus(null);
    d.setSunScale(1);
    bag.removeFromParent();
    dudu.rig.settle('idle');
    bubu.rig.settle('idle');
    dudu.place(591.0, -3.2, 0, Math.PI / 2);
    bubu.place(590.5, -3.9, 0, Math.PI / 2);
    d.setExpr(dudu, 'happy');
    d.setExpr(bubu, 'excited');
    d.camSet(V(590.1, 1.75, -2.4), V(595.5, 1.3, -3.5));
    void d.fade(0, 1.2);
    // in front of the door
    setSky('morning');
    world.sun.color.setHex(0xfff0d8);
    stopShots();
    setShot(coupleShot(4.4, 0.5, 2.0), 0.5);
    await pair(595.2, -3.2, 1.5, 594.5, -3.9, 1.5);
    dudu.lookAt = V(596.1, 1.2, -3.4);
    bubu.lookAt = V(596.1, 1.2, -3.4);
    await d.wait(0.5);
    dudu.poseOverride = 'openDoor';
    const door = home2.frontDoor;
    audio.rustle();
    await d.tween(1.3, (u) => (door.rotation.y = -1.5 * easeInOut(u)));
    dudu.poseOverride = null;
    dudu.lookAt = null;
    bubu.lookAt = null;
    await both(go(dudu, 600.8, -3.5, 1.6), (async () => {
      await d.wait(0.5);
      await go(bubu, 600.0, -4.2, 1.6);
    })());
    // living room: the big reveal
    stopShots();
    void d.camMove(V(616.4, 2.4, -0.9), V(606.0, 1.3, -5.2), 3.4);
    await pair(609.5, -4.6, 1.7, 608.9, -3.6, 1.7);
    dudu.lookAt = V(610, 1.3, -10);
    bubu.lookAt = V(610, 1.3, -10);
    await d.wait(0.8);
    bubu.poseOverride = 'cheer';
    await d.say(bubu, 'This place is so much bigger!', 'excited');
    bubu.poseOverride = null;
    dudu.lookAt = null;
    bubu.lookAt = null;
    burst(609.2, 2.0, -4.0, 4);

    // main bedroom
    setShot(coupleShot(4.2, 1.0, 1.9), 2.4, true);
    await pair(615.8, -5.9, 1.7, 615.0, -5.1, 1.7);
    await pair(624.2, -5.9, 1.7, 623.4, -5.1, 1.7);
    d.setExpr(bubu, 'surprised');
    setShot(coupleShot(-3.6, 1.4, 1.7, 0), 2.6, true);
    dudu.poseOverride = 'look';
    bubu.poseOverride = 'look';
    await d.wait(2.6);
    dudu.poseOverride = null;
    bubu.poseOverride = null;
    d.setExpr(bubu, 'happy');

    // second bedroom
    setShot(coupleShot(4.0, 1.0, 1.9), 2.4, true);
    await pair(616.4, -9.0, 1.8, 615.4, -8.2, 1.8);
    await pair(616.2, -15.7, 1.8, 615.6, -14.9, 1.8);
    await pair(623.5, -15.7, 1.7, 622.8, -14.9, 1.7);
    setShot(coupleShot(-3.6, 1.4, 1.7, 0), 2.6, true);
    dudu.poseOverride = 'look';
    bubu.poseOverride = 'look';
    await d.wait(2.4);
    dudu.poseOverride = null;
    bubu.poseOverride = null;

    // the modern kitchen
    setShot(coupleShot(4.0, 1.4, 2.0), 2.4, true);
    await pair(612.6, -12.2, 1.8, 612.0, -11.2, 1.8);
    await pair(606.6, -13.0, 1.7, 606.0, -12.1, 1.7);
    setShot(coupleShot(-3.4, 1.6, 1.6, 0), 2.4, true);
    d.setExpr(bubu, 'excited');
    burst(606.0, 1.9, -12.0, 3);
    await d.wait(2.0);

    // the balcony with a view
    setShot(coupleShot(4.0, 0.6, 1.8), 2.4, true);
    await pair(610.0, -2.6, 1.8, 609.2, -3.3, 1.8);
    await pair(610.4, 2.2, 1.5, 609.7, 1.6, 1.5);
    dudu.heading = 0;
    bubu.heading = 0;
    stopShots();
    void d.camMove(V(605.6, 1.55, 1.7), V(611.2, 1.4, 2.3), 3.2);
    d.setExpr(dudu, 'content');
    d.setExpr(bubu, 'surprised');
    await d.wait(2.2);
    await d.say(dudu, 'I think we found our next home.', 'happy');
    // the camera swings round in front of them so we see their faces
    void d.camMove(V(607.4, 1.5, 3.2), V(610.0, 1.4, 2.2), 2.6);
    await d.say(bubu, 'Can we really make this ours?', 'shy');
    await d.say(dudu, "Of course. Let's start our next chapter.", 'love');
    // they smile and hold hands
    const hx = 610.4;
    await pair(hx, 2.3, 0.6, hx - 0.68, 2.3, 0.6);
    dudu.poseOverride = 'hold';
    bubu.poseOverride = 'hold';
    d.setExpr(dudu, 'love');
    d.setExpr(bubu, 'love');
    burst(hx - 0.3, 2.0, 2.3, 5);
    audio.chime();
    void d.camMove(V(612.2, 1.6, -0.2), V(609.8, 1.35, 2.9), 3.2);
    await d.wait(3.2);
    dudu.poseOverride = null;
    bubu.poseOverride = null;
    void d.fade(1, 1.1);
    await d.wait(1.2);
    if (!alive()) return;

    // =====================================================================================
    // 6. MOVING DAY
    // =====================================================================================
    d.hud.set({ step: 6 });
    audio.setBirds(0);
    d.hud.set({ calendar: null });
    const trolley = world.trolley.group;
    trolley.visible = true;
    const pushing = { on: true };
    const offTrolley = d.onFrame(() => {
      if (!pushing.on) return;
      trolley.position.set(dudu.x + Math.sin(dudu.heading) * 1.0, dudu.y, dudu.z + Math.cos(dudu.heading) * 1.0);
      trolley.rotation.set(0, dudu.heading, 0);
    });
    // Bubu's tote travels with her; the hall already holds the front-door light
    bubu.rig.root.add(bag);
    bag.position.set(0.32, 0.5, 0.06);
    dudu.place(592.2, -3.5, 0, Math.PI / 2);
    bubu.place(591.4, -4.1, 0, Math.PI / 2);
    dudu.poseOverride = 'push';
    d.setExpr(dudu, 'happy');
    d.setExpr(bubu, 'excited');
    home2.setLook(LOOKS.morning);
    d.setAmbient(LOOKS.morning.hemi);
    d.camSet(V(590.4, 1.7, -2.4), V(596.0, 1.2, -3.7));
    void d.fade(0, 1.0);
    void d.camMove(V(593.4, 1.8, -5.2), V(598.5, 1.1, -3.5), 3.4);
    await pair(603.0, -3.5, 1.7, 602.2, -4.4, 1.7);
    void d.camMove(V(616.4, 2.5, -9.5), V(607.0, 1.1, -4.0), 3.0);
    await go(dudu, 610.2, -4.0, 1.6);
    pushing.on = false;
    dudu.poseOverride = null;
    d.audio.whoosh();
    await growUp(d, home2.sets.boxes, 0.7);
    trolley.visible = false;
    bubu.poseOverride = 'cheer';
    burst(609.8, 2.0, -4.0, 5);
    await d.wait(1.0);
    bubu.poseOverride = null;

    // furniture arrives and is placed, room by room
    const place = async (g: THREE.Object3D, ax: number, az: number, bx2: number, bz2: number, hold = 0.5): Promise<void> => {
      dudu.poseOverride = 'push';
      await pair(ax, az, 1.9, bx2, bz2, 1.9);
      dudu.poseOverride = null;
      audio.rustle();
      await growUp(d, g, 0.6);
      await d.wait(hold);
    };
    void d.camMove(V(613.4, 2.6, -1.0), V(608.5, 1.0, -4.0), 3.0);
    await place(home2.sets.rug, 611.4, -2.3, 610.4, -1.6, 0.2);
    await place(home2.sets.sofa, 609.6, -2.4, 609.8, -5.8);
    await place(home2.sets.tv, 613.2, -2.2, 612.4, -5.6);
    bubu.poseOverride = 'cheer';
    d.setExpr(dudu, 'excited');
    await d.wait(1.2);
    bubu.poseOverride = null;

    void d.camMove(V(611.8, 2.7, -9.0), V(612.5, 1.0, -15.2), 3.0);
    await place(home2.sets.dining, 612.2, -13.0, 614.8, -13.0);
    await place(home2.sets.kitchenStuff, 607.6, -12.4, 606.4, -12.2);
    audio.chime();

    void d.camMove(V(613.6, 1.9, -7.4), V(624.0, 1.2, -5.2), 3.0);
    await place(home2.sets.mainBed, 617.0, -5.6, 617.2, -4.9, 0.7);
    void d.camMove(V(613.6, 1.9, -12.8), V(624.0, 1.2, -15.0), 3.0);
    await place(home2.sets.secondBed, 617.0, -15.0, 617.2, -14.2, 0.7);
    void d.camMove(V(609.8, 1.8, -3.4), V(600.5, 1.3, -8.0), 3.0);
    await place(home2.sets.shelf, 603.0, -8.0, 603.2, -7.0, 0.3);
    await growUp(d, home2.sets.plants, 0.5);
    await growUp(d, home2.sets.curtains, 0.6);
    // the boxes get unpacked and fold away
    await d.tween(1.2, (u) => (home2.sets.boxes.scale.y = Math.max(0.001, 1 - easeInOut(u))));
    home2.sets.boxes.visible = false;
    await growUp(d, home2.sets.balcony, 0.5);
    d.setAmbient(LOOKS.day.hemi);
    home2.setLook(LOOKS.day);

    // Bubu decorates, Dudu helps
    void d.camMove(V(612.8, 2.2, -1.4), V(610.0, 1.3, -4.6), 3.0);
    bubu.lookAt = null;
    const taller = new Set(['frame1', 'frame2', 'frame3', 'floorLamp', 'heart']);
    let prevStand = { x: dudu.x, z: dudu.z };
    for (const item of home2.decor) {
      const sp = item.stand;
      let vantage: { p: THREE.Vector3; l: THREE.Vector3 } | null = null;
      // the camera settles behind the couple, looking at the spot the item is going to
      {
        const room = roomOf(sp.x, sp.z);
        let ux = sp.x - item.to.x;
        let uz = sp.z - item.to.z;
        const ul = Math.hypot(ux, uz) || 1;
        ux /= ul;
        uz /= ul;
        // pick the vantage point that is clear of the line the couple walk in along
        let best = { x: sp.x, z: sp.z, score: -1 };
        for (const [a, b] of [[2.8, 0.9], [2.8, -0.9], [2.4, 1.6], [2.4, -1.6], [3.4, 0]] as const) {
          const x = Math.min(room[1], Math.max(room[0], sp.x + ux * a + uz * b));
          const z = Math.min(room[3], Math.max(room[2], sp.z + uz * a - ux * b));
          const sx = sp.x - prevStand.x;
          const sz = sp.z - prevStand.z;
          const sl2 = sx * sx + sz * sz || 1;
          const t = Math.min(1, Math.max(0, ((x - prevStand.x) * sx + (z - prevStand.z) * sz) / sl2));
          const score = Math.hypot(x - (prevStand.x + sx * t), z - (prevStand.z + sz * t)) + Math.hypot(x - sp.x, z - sp.z) * 0.4;
          if (score > best.score) best = { x, z, score };
        }
        prevStand = { x: sp.x, z: sp.z };
        vantage = { p: V(best.x, 1.7, best.z), l: V((item.to.x + sp.x) / 2, 1.2, (item.to.z + sp.z) / 2) };
      }
      // the camera follows the couple on their way, then settles on the spot where the item goes
      setShot(coupleShot(3.8, 0.9, 1.8), 1.0, true);
      await pair(sp.x + 0.75, sp.z + 0.1, 1.9, sp.x, sp.z, 1.9);
      stopShots();
      if (vantage) void d.camMove(vantage.p, vantage.l, 1.6);
      bubu.lookAt = V(item.to.x, 1.0, item.to.z);
      dudu.lookAt = V(item.to.x, 1.0, item.to.z);
      bubu.poseOverride = 'reach';
      if (taller.has(item.name)) dudu.poseOverride = 'reach';
      await d.wait(0.45);
      await popIn(d, item.obj, 0.4);
      d.setExpr(bubu, 'happy');
      burst(item.to.x, item.to.y + 0.4, item.to.z, 2);
      bubu.poseOverride = null;
      dudu.poseOverride = null;
      bubu.lookAt = null;
      dudu.lookAt = null;
    }
    audio.chime();
    // they explore their new home: Bubu bounds from room to room with Dudu behind her
    d.setExpr(bubu, 'excited');
    d.setExpr(dudu, 'happy');
    stopShots();
    void d.camMove(V(611.4, 2.0, -1.6), V(619.5, 1.2, -5.6), 2.4);
    await both(go(bubu, 623.5, -5.6, 2.5), (async () => {
      await d.wait(0.6);
      await go(dudu, 621.6, -5.2, 2.3);
    })());
    bubu.poseOverride = 'cheer';
    await d.wait(1.0);
    bubu.poseOverride = null;
    setShot(coupleShot(4.2, 1.2, 1.9), 2.4, true);
    await pair(613.6, -11.2, 2.3, 612.0, -12.0, 2.5);
    await pair(611.2, -2.0, 2.2, 609.8, -1.9, 2.5);
    stopShots();
    offTrolley();
    trolley.visible = false;
    bag.removeFromParent();
    if (!alive()) return;

    // =====================================================================================
    // 7. OUR NEW BEGINNING
    // =====================================================================================
    d.hud.set({ step: 7 });
    const lx = 611.0;
    const lz = -2.4;
    const bzx = lx - 0.62; // when facing -z, Dudu's left is -x
    void d.camMove(V(606.4, 1.8, -6.0), V(610.4, 1.3, -2.4), 3.6);
    await pair(lx, lz, 1.2, bzx, lz, 1.2);
    dudu.heading = Math.PI;
    bubu.heading = Math.PI;
    dudu.lookAt = null;
    bubu.lookAt = null;
    d.setExpr(dudu, 'content');
    d.setExpr(bubu, 'love');
    // Bubu takes his hand
    dudu.poseOverride = 'hold';
    bubu.poseOverride = 'hold';
    await d.wait(0.8);
    void d.tween(14, (u) => {
      const l = mixLook(LOOKS.day, LOOKS.evening, easeInOut(u));
      home2.setLook(l);
      d.setAmbient(l.hemi);
    });
    await d.say(bubu, 'Our own little bigger world!', 'excited');
    burst(610.7, 2.0, -2.4, 4);
    await d.say(dudu, 'A bigger home, and a lifetime of memories to make.', 'happy');
    // a gentle hug
    void d.camMove(V(607.4, 1.6, -5.0), V(610.5, 1.3, -2.4), 3.4);
    await both(go(bubu, lx - 0.5, lz + 0.05, 0.4), d.wait(0.6));
    dudu.poseOverride = 'hugStand';
    bubu.poseOverride = 'leanStand';
    d.setExpr(dudu, 'love');
    d.setExpr(bubu, 'love');
    audio.chime();
    burst(610.6, 2.1, -2.4, 6);
    await d.wait(1.4);
    await d.say(bubu, 'I love our new home.', 'love');
    await d.say(dudu, "As long as we're together, any place is home.", 'love');
    burst(610.6, 2.2, -2.4, 8);
    // wide final shot: the couple in their living room, golden light from the balcony
    void d.camMove(V(610.9, 2.3, -10.6), V(610.6, 1.2, 1.0), 5.2);
    await d.wait(5.6);
  } finally {
    probe.city = null;
    probe.runner = null;
    probe.bike = null;
    unhook();
    restoreWorld();
    state.riding = false;
  }
  d.setFocus(null);
}
