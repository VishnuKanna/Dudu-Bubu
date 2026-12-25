import * as THREE from 'three';
import { Actor, angleDiff } from './actors';
import { easeInOut } from './camera';
import { CAR, DOOR_STAND, DoorId, SEATS, SeatId, createXuv3xo, Xuv3xo } from './car';
import { BearRig, BearSpec } from './characters';
import { City, CITY_Z, createCity } from './city';
import { Director } from './director';
import { applyCar, CarPhysics, DriveCamera } from './drive';
import { makePasta, makePlate, makeJuice } from './food';
import { createHome2, Home2 } from './home2';
import { createHomeExterior, FAMILY_SPECS, HomeExterior, HOME_X } from './homeext';
import { goHome, M2, V, ownGroup, smooth } from './m2ctx';
import { BIKE, createMotorcycle } from './motorcycle';
import { Nav } from './nav';
import { RIDER } from './scene4';
import { BUYER_SPEC, createShowroom, makeKey, SALES_SPEC, Showroom, SHOWROOM_Z } from './showroom';
import { createTemple, Temple } from './temple';
import { box, mat, rbox, World } from './world';

export interface Mission2bCtx {
  d: Director;
  scene: THREE.Scene;
  nav: Nav;
  world: World;
  home: Home2 | null;
  onHome(h: Home2): void;
  own: <T extends { dispose(): void }>(x: T) => T;
}

/** Handles the tests use to look inside a running Mission 2 - Scene 2. */
export const m2bprobe: {
  seq: number;
  log: string[];
  car: Xuv3xo | null;
  phys: CarPhysics | null;
  city: City | null;
  temple: Temple | null;
  showroom: Showroom | null;
  ext: HomeExterior | null;
  cast: Actor[];
  /** Test hook: when set, the driving loop uses these inputs instead of the player's. */
  autoInput: ((phys: CarPhysics, city: City) => { throttle: number; steer: number; brake: boolean }) | null;
  drive: { active: boolean; bumps: number; scrapes: number; maxSpeed: number; arrived: boolean; minGap: number };
} = {
  seq: 0,
  log: [],
  car: null,
  phys: null,
  city: null,
  temple: null,
  showroom: null,
  ext: null,
  cast: [],
  autoInput: null,
  drive: { active: false, bumps: 0, scrapes: 0, maxSpeed: 0, arrived: false, minGap: Infinity },
};

const CITY_START = { x: 266, z: 5.3 };
/** Heights of things the car's riders stand on. */
const SEAT_ROOT_Y = CAR.seatY - 0.12;

/** The couple's dining set (2BHK). */
const DINE = {
  seatTop: 0.46,
  westX: 612.5,
  eastX: 614.5,
  northZ: -13.9,
  southZ: -16.1,
  endX: 616.0,
  endZ: -15.0,
  tableTop: 0.8,
};

/** A plain chair for the fifth place at the table. */
function makeEndChair(): THREE.Group {
  const g = new THREE.Group();
  const wood = mat(0x8a5a40, 0.7);
  rbox(g, 0.5, 0.06, 0.5, 0, 0.43, 0, mat(0xe9d8c4, 0.8), 0.03);
  for (const [dx, dz] of [[-0.21, -0.21], [0.21, -0.21], [-0.21, 0.21], [0.21, 0.21]] as Array<[number, number]>) box(g, dx - 0.03, dx + 0.03, 0, 0.42, dz - 0.03, dz + 0.03, wood);
  box(g, -0.24, 0.24, 0.45, 0.95, -0.27, -0.22, wood);
  return g;
}

export async function runMission2b(ctx: Mission2bCtx): Promise<void> {
  const { d, scene, nav, world, own } = ctx;
  const { dudu, bubu, audio } = d;
  const alive = () => d.isAlive();
  m2bprobe.log.length = 0;
  m2bprobe.cast.length = 0;
  m2bprobe.drive = { active: false, bumps: 0, scrapes: 0, maxSpeed: 0, arrived: false, minGap: Infinity };
  const mark = (n: number, what: string): void => {
    m2bprobe.seq = n;
    m2bprobe.log.push(`${n}:${what}`);
  };

  const home: Home2 = ctx.home ?? own(createHome2(scene, nav));
  ctx.onHome(home);
  home.group.visible = false;
  for (const l of home.lights) l.visible = false;
  const m: M2 = { d, scene, nav, world, home, own, alive };

  // ---------- the world pieces (all far from each other) ----------
  const city = own(createCity(scene));
  m2bprobe.city = city;
  const ext = createHomeExterior(city.group);
  own(ext);
  m2bprobe.ext = ext;
  const bike = own(createMotorcycle());
  scene.add(bike.group);
  const car = own(createXuv3xo());
  scene.add(car.group);
  m2bprobe.car = car;
  const showroom = own(createShowroom(scene));
  showroom.group.visible = false;
  m2bprobe.showroom = showroom;
  const temple = own(createTemple(scene));
  temple.group.visible = false;
  m2bprobe.temple = temple;
  const phys = new CarPhysics();
  m2bprobe.phys = phys;
  const cam = new DriveCamera();

  // ---------- the supporting cast (distinct bears; the car seats five) ----------
  const cast: Actor[] = [];
  const mkCast = (spec: BearSpec, name: string): Actor => {
    const rig = new BearRig(spec, name);
    scene.add(rig.root);
    own({
      dispose() {
        rig.root.removeFromParent();
      },
    });
    const a = new Actor(rig, name);
    cast.push(a);
    m2bprobe.cast.push(a);
    rig.onStep = () => audio.footstep('pave', 0.4);
    return a;
  };
  const amma = mkCast(FAMILY_SPECS.amma, 'Amma');
  const appa = mkCast(FAMILY_SPECS.appa, 'Appa');
  const sister = mkCast(FAMILY_SPECS.sister, 'Sister');
  const buyer = mkCast(BUYER_SPEC, 'Buyer');
  const sales = mkCast(SALES_SPEC, 'Salesperson');
  for (const a of cast) a.rig.root.visible = false;
  const family = [amma, appa, sister];
  const everyone = (): Actor[] => [dudu, bubu, ...cast];

  // ---------- camera ----------
  let camFn: ((dt: number) => void) | null = null;
  let lastDt = 0.016;
  const shot = (px: number, py: number, pz: number, lx: number, ly: number, lz: number, dur: number): Promise<void> => {
    camFn = null;
    return d.camMove(V(px, py, pz), V(lx, ly, lz), dur);
  };
  const cut = (px: number, py: number, pz: number, lx: number, ly: number, lz: number): void => {
    camFn = null;
    d.camSet(V(px, py, pz), V(lx, ly, lz));
  };
  /** A smoothed live camera that follows a moving target. */
  const follow = (target: () => THREE.Vector3, offset: (t: THREE.Vector3) => THREE.Vector3, lookAhead: () => THREE.Vector3): void => {
    const c0 = d.cameraPos();
    const l0 = d.cameraLook();
    const p = c0.clone();
    const l = l0.clone();
    camFn = (dt) => {
      const t = target();
      p.lerp(offset(t), 1 - Math.exp(-3.2 * dt));
      l.lerp(lookAhead(), 1 - Math.exp(-5 * dt));
      d.camSet(p.clone(), l.clone());
    };
  };

  const unhook = d.onFrame((dt, t) => {
    lastDt = dt;
    city.update(dt, t);
    temple.update(dt, t);
    showroom.update(dt);
    ext.marker.update(t);
    for (const a of cast) {
      if (!a.rig.root.visible) continue;
      if (!a.external) a.updateAuto(dt, nav);
      a.rig.mode = a.poseOverride ?? 'idle';
      a.rig.speed = a.speed;
      a.rig.update(dt);
      a.sync();
    }
    // people never walk through each other
    const walkers = everyone().filter((a) => a.rig.root.visible && !a.external && !a.poseOverride);
    for (let i = 0; i < walkers.length; i++) {
      for (let j = i + 1; j < walkers.length; j++) {
        const a = walkers[i];
        const b = walkers[j];
        if (!a || !b || Math.abs(a.y - b.y) > 0.4) continue;
        let sx = b.x - a.x;
        let sz = b.z - a.z;
        const sd = Math.hypot(sx, sz);
        if (sd < 0.42) {
          if (sd < 1e-3) {
            sx = 1;
            sz = 0;
          } else {
            sx /= sd;
            sz /= sd;
          }
          const push = (0.42 - sd) * Math.min(1, dt * 8) * 0.5;
          if (a !== dudu) {
            a.x -= sx * push;
            a.z -= sz * push;
          }
          if (b !== dudu) {
            b.x += sx * push;
            b.z += sz * push;
          }
        }
      }
    }
    camFn?.(dt);
  });

  // ---------- helpers ----------
  const burst = (x: number, y: number, z: number, n: number): void => d.fx.burst(V(x, y, z), n);
  const resetActors = (): void => {
    for (const a of [dudu, bubu]) {
      a.goal = null;
      a.lookAt = null;
      a.poseOverride = null;
      a.external = false;
      a.speed = 0;
      a.y = 0;
      a.rig.root.visible = true;
      a.rig.setHeadTurn(0);
    }
  };
  const faceTo = (a: Actor, tx: number, tz: number): void => {
    a.heading = Math.atan2(tx - a.x, tz - a.z);
  };
  const setSky = (k: 'day' | 'warm' | 'dusk'): void => {
    if (k === 'day') {
      world.setSkyLook([0.45, 0.68, 1.0], [0.8, 0.9, 1.0], [1.0, 0.92, 0.82]);
      world.sun.color.setHex(0xfff0d8);
    } else if (k === 'warm') {
      world.setSkyLook([0.42, 0.62, 0.95], [0.95, 0.85, 0.7], [1.0, 0.82, 0.55]);
      world.sun.color.setHex(0xffd9a0);
    } else {
      world.setSkyLook([0.3, 0.32, 0.6], [0.96, 0.58, 0.46], [1.0, 0.72, 0.46]);
      world.sun.color.setHex(0xff9a6a);
    }
  };
  const showPlace = (p: 'city' | 'showroom' | 'temple' | 'home'): void => {
    city.group.visible = p === 'city';
    showroom.group.visible = p === 'showroom';
    temple.group.visible = p === 'temple';
    home.group.visible = p === 'home';
    for (const l of home.lights) l.visible = p === 'home';
    for (const l of showroom.lights) l.visible = p === 'showroom';
    for (const l of temple.lights) l.visible = p === 'temple';
    if (p === 'home') {
      home.enableDaylight(true);
    }
    audio.setCity(p === 'city' ? 0.5 : p === 'temple' ? 0.12 : 0);
  };
  const carYaw = (): number => car.group.rotation.y;
  /** Car-space point to world space. */
  const carW = (lx: number, lz: number, ly = 0): THREE.Vector3 => {
    const yaw = carYaw();
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return V(car.group.position.x + lx * c + lz * s, car.group.position.y + ly, car.group.position.z - lx * s + lz * c);
  };
  const park = (x: number, y: number, z: number, yaw: number): void => {
    car.group.position.set(x, y, z);
    car.group.rotation.y = yaw;
    car.update(0.001, 0, 0, 0);
  };
  const doorTween = (id: DoorId, to: number, dur = 0.7): Promise<void> => {
    audio.doorOpen();
    const from = to > 0.5 ? 0 : 1;
    return d.tween(dur, (u) => car.setDoor(id, from + (to - from) * easeInOut(u)));
  };
  const seatPos = (s: SeatId): THREE.Vector3 => V(SEATS[s].x, SEAT_ROOT_Y, SEATS[s].z);
  const mountCar = (a: Actor, seat: SeatId, pose: 'drive' | 'sit'): void => {
    a.goal = null;
    a.lookAt = null;
    a.external = true;
    car.group.add(a.rig.root);
    const p = seatPos(seat);
    a.rig.root.position.copy(p);
    a.rig.root.rotation.set(0, Math.PI / 2, 0);
    a.poseOverride = pose;
    a.rig.settle(pose);
    a.rig.belt.visible = true;
    a.x = car.group.position.x;
    a.z = car.group.position.z;
  };
  /** Walks to the door, the door swings open, the passenger steps in and sits; the belt goes on. */
  const board = async (a: Actor, seat: SeatId, door: DoorId, pose: 'drive' | 'sit', speed = 1.9): Promise<void> => {
    const st = DOOR_STAND[door];
    const w = carW(st.x, st.z);
    await a.walkTo(w.x, w.z, speed);
    const inward = st.z > 0 ? -Math.PI / 2 : Math.PI / 2;
    // face the cabin
    const cw = carW(st.x, 0);
    faceTo(a, cw.x, cw.z);
    await doorTween(door, 1, 0.6);
    a.goal = null;
    a.external = true;
    car.group.add(a.rig.root);
    const p1 = seatPos(seat);
    a.rig.root.position.set(st.x, 0.0, st.z);
    const localHeading = st.z > 0 ? Math.PI : 0;
    a.rig.root.rotation.set(0, localHeading, 0);
    void inward;
    const startH = localHeading;
    const endH = Math.PI / 2;
    const dh = angleDiff(endH, startH);
    let set = false;
    await d.tween(0.95, (u) => {
      const e = smooth(u);
      const lift = Math.sin(Math.PI * u) * 0.12;
      a.rig.root.position.set(st.x + (p1.x - st.x) * e, p1.y * e + lift, st.z + (p1.z - st.z) * e);
      a.rig.root.rotation.y = startH + dh * e;
      if (!set && u > 0.35) {
        set = true;
        a.poseOverride = pose;
      }
    });
    audio.rustle();
    a.rig.belt.visible = true;
    audio.seatbelt();
    await doorTween(door, 0, 0.55);
    audio.doorClose();
    a.x = car.group.position.x;
    a.z = car.group.position.z;
  };
  /** The reverse: door opens, the passenger steps out onto the ground at (gx, gz) and the belt comes off. */
  const alight = async (a: Actor, seat: SeatId, door: DoorId, gy: number, heading: number): Promise<void> => {
    a.rig.belt.visible = false;
    audio.seatbelt();
    await doorTween(door, 1, 0.6);
    const st = DOOR_STAND[door];
    const p0 = seatPos(seat);
    const startH = a.rig.root.rotation.y;
    const outH = st.z > 0 ? 0 : Math.PI;
    const dh = angleDiff(outH, startH);
    let released = false;
    await d.tween(0.9, (u) => {
      const e = smooth(u);
      const lift = Math.sin(Math.PI * u) * 0.12;
      a.rig.root.position.set(p0.x + (st.x - p0.x) * e, p0.y * (1 - e) + lift, p0.z + (st.z - p0.z) * e);
      a.rig.root.rotation.y = startH + dh * e;
      if (!released && u > 0.4) {
        released = true;
        a.poseOverride = null;
      }
    });
    const w = carW(st.x, st.z);
    a.rig.root.removeFromParent();
    scene.add(a.rig.root);
    a.external = false;
    a.poseOverride = null;
    a.place(w.x, w.z, gy, heading);
    await doorTween(door, 0, 0.55);
    audio.doorClose();
  };

  const smoothDrive = async (x0: number, z0: number, x1: number, z1: number, yaw: number, dur: number, gy = 0, startV = 0, endV = 0): Promise<void> => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    let last = 0;
    let vNow = startV;
    await d.tween(dur, (u) => {
      // ease: starts at startV, ends at endV (0 = stop), constant in between
      const s = startV === 0 && endV === 0 ? smooth(u) : u;
      const dist = len * s;
      const x = x0 + ((x1 - x0) * dist) / Math.max(len, 1e-6);
      const z = z0 + ((z1 - z0) * dist) / Math.max(len, 1e-6);
      const v = (dist - last) / Math.max(lastDt, 1e-3);
      last = dist;
      vNow += (v - vNow) * 0.2;
      car.group.position.set(x, gy, z);
      car.group.rotation.y = yaw;
      car.update(lastDt, vNow, 0, 0);
      audio.setEngine(Math.min(1, vNow / 14), 0.45);
    });
    car.update(lastDt, 0, 0, 0);
  };

  // =========================================================================================
  // 1. SAYING GOODBYE TO THE MOTORCYCLE
  // =========================================================================================
  mark(1, 'bike farewell');
  d.hud.set({ step: 1 });
  resetActors();
  showPlace('city');
  setSky('warm');
  for (const [i, v] of city.vehicles.entries()) if (v.axis === 'x' && i % 3 === 0) v.group.visible = true;
  const bikeSpot = ext.bike;
  bike.group.position.copy(bikeSpot);
  bike.group.rotation.y = 0;
  bike.update(0.01, 0, 0);
  const duduSpot = V(bikeSpot.x, 0.16, bikeSpot.z + 1.35);
  dudu.place(duduSpot.x - 0.7, duduSpot.z + 0.5, 0.16, Math.PI);
  bubu.place(duduSpot.x - 7, duduSpot.z + 1.2, 0.16, Math.PI / 2);
  bubu.rig.root.visible = false;
  dudu.rig.setBackpack(false);
  bubu.rig.setBackpack(false);
  for (const a of [dudu, bubu]) a.rig.setOutfit('home');
  buyer.rig.root.visible = false;
  d.setFocus(bikeSpot);
  d.setAmbient(null);
  d.setSunScale(0.85);
  audio.setCity(0.35);
  d.hud.set({ mission: 'MISSION 2 – A NEW JOURNEY', letterbox: true, hud: false, controls: false, fade: 1 });
  cut(bikeSpot.x - 5.5, 2.6, bikeSpot.z - 3.8, bikeSpot.x + 0.5, 1.0, bikeSpot.z + 0.7);
  d.setBeaconSink(null);
  await d.fade(0, 1.2);
  await shot(bikeSpot.x - 4.2, 2.1, bikeSpot.z - 2.8, bikeSpot.x + 0.4, 0.95, bikeSpot.z + 0.9, 3.2);
  d.setExpr(dudu, 'content');
  dudu.lookAt = V(bikeSpot.x, 0.8, bikeSpot.z);
  dudu.heading = Math.PI;
  await shot(bikeSpot.x - 1.4, 1.5, bikeSpot.z + 0.2, bikeSpot.x - 0.55, 1.45, bikeSpot.z + 1.4, 2.2);
  // close-up of his face as he looks at the bike
  await shot(bikeSpot.x + 0.35, 1.5, bikeSpot.z + 0.4, bikeSpot.x - 0.55, 1.4, bikeSpot.z + 1.5, 2.0);
  // he touches the handlebar
  dudu.poseOverride = 'reach';
  audio.rustle();
  await d.wait(1.6);
  dudu.poseOverride = null;
  await d.say(dudu, 'This bike was with me through so many memories.', 'sad');

  // memory montage: the two of them on the bike, three soft shots
  d.hud.set({ title: { main: 'Our rides together…', sub: null } });
  void d.fade(1, 0.8);
  await d.wait(0.9);
  const rideY = RIDER.y;
  const mountBike = (a: Actor, x: number, pose: 'rideFront' | 'ridePillion'): void => {
    a.external = true;
    a.goal = null;
    a.lookAt = null;
    bike.lean.add(a.rig.root);
    a.rig.root.position.set(x, rideY, 0);
    a.rig.root.rotation.set(0, RIDER.yaw, 0);
    a.poseOverride = pose;
    a.rig.settle(pose);
  };
  const unmountBike = (a: Actor, x: number, z: number, heading: number): void => {
    a.rig.root.removeFromParent();
    scene.add(a.rig.root);
    a.external = false;
    a.poseOverride = null;
    a.place(x, z, 0.16, heading);
  };
  bubu.rig.root.visible = true;
  mountBike(dudu, BIKE.duduX, 'rideFront');
  mountBike(bubu, BIKE.bubuX, 'ridePillion');
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'love');
  setSky('day');
  const lane = -2.5 + CITY_Z;
  let rideX = -30;
  let rideSpeed = 7;
  const rideHook = d.onFrame((dt) => {
    rideX += rideSpeed * dt;
    bike.group.position.set(rideX, 0, lane);
    bike.group.rotation.y = 0;
    bike.update(dt, rideSpeed, Math.sin(rideX * 0.08) * 0.1);
    for (const a of [dudu, bubu]) {
      a.x = rideX;
      a.z = lane;
    }
    d.setFocus(bike.group.position);
    audio.setEngine(0.4, 0.4);
  });
  audio.setEngine(0.3, 0.4);
  for (const [i, line] of ['Our first ride together', 'Rainy evenings, warm tea', 'Every road was ours'].entries()) {
    d.hud.set({ title: { main: line, sub: null } });
    if (i === 0) cut(rideX + 6, 1.4, lane - 3.2, rideX, 1.2, lane);
    if (i === 1) cut(rideX + 9, 1.1, lane + 1.4, rideX + 6, 1.4, lane);
    if (i === 2) cut(rideX + 3, 3.4, lane - 4.2, rideX + 6, 1.2, lane);
    follow(
      () => bike.group.position,
      (t) => (i === 0 ? V(t.x + 5.2, 1.5, t.z - 3.3) : i === 1 ? V(t.x + 6.5, 1.0, t.z + 1.8) : V(t.x - 4.8, 2.7, t.z - 3.6)),
      () => V(bike.group.position.x + 1.5, 1.2, lane),
    );
    await d.fade(0, 0.7);
    burst(rideX + 1, 2.2, lane, 3);
    await d.wait(2.6);
    if (i < 2) {
      await d.fade(1, 0.6);
    }
  }
  audio.setEngine(0.1, 0.2);
  rideHook();
  camFn = null;
  await d.fade(1, 0.8);
  d.hud.set({ title: null });
  audio.stopEngine();
  // back to the pavement: the bike is parked again, Bubu waits a few steps away
  bike.group.position.copy(bikeSpot);
  bike.group.rotation.y = 0;
  bike.update(0.01, 0, 0);
  unmountBike(dudu, duduSpot.x - 0.7, duduSpot.z + 0.5, Math.PI);
  unmountBike(bubu, duduSpot.x - 6, duduSpot.z + 1.4, Math.PI / 2);
  setSky('warm');
  d.setFocus(bikeSpot);
  dudu.rig.root.visible = true;
  d.setExpr(dudu, 'content');
  d.setExpr(bubu, 'content');
  cut(bikeSpot.x - 4.6, 2.0, bikeSpot.z - 2.4, bikeSpot.x + 0.6, 1.0, bikeSpot.z + 0.9);
  await d.fade(0, 0.8);

  // the buyer arrives and inspects the bike
  buyer.rig.root.visible = true;
  buyer.place(bikeSpot.x + 22, bikeSpot.z + 1.6, 0.16, -Math.PI / 2);
  void buyer.walkTo(bikeSpot.x + 2.6, bikeSpot.z + 1.4, 1.7);
  dudu.lookAt = V(buyer.x, 1.3, buyer.z);
  follow(
    () => V(buyer.x, 1.2, buyer.z),
    () => V(bikeSpot.x - 4.2, 1.9, bikeSpot.z - 2.7),
    () => V(Math.max(bikeSpot.x + 1.5, Math.min(bikeSpot.x + 6, buyer.x)), 1.1, bikeSpot.z + 1.0),
  );
  await d.wait(4.2);
  camFn = null;
  d.setExpr(buyer, 'happy');
  dudu.lookAt = V(buyer.x, 1.3, buyer.z);
  await shot(bikeSpot.x - 2.2, 1.8, bikeSpot.z - 2.6, bikeSpot.x + 1.2, 1.0, bikeSpot.z + 0.9, 1.8);
  // he walks around it, looking it over
  for (const [wx, wz] of [[bikeSpot.x + 1.7, bikeSpot.z - 0.8], [bikeSpot.x, bikeSpot.z - 1.2], [bikeSpot.x - 1.6, bikeSpot.z - 0.5], [bikeSpot.x - 1.5, bikeSpot.z + 0.9]] as Array<[number, number]>) {
    await buyer.walkTo(wx, wz, 1.0);
    buyer.lookAt = V(bikeSpot.x, 0.8, bikeSpot.z);
    buyer.poseOverride = 'look';
    await d.wait(0.8);
    buyer.poseOverride = null;
  }
  d.setExpr(buyer, 'happy');
  await d.wait(0.4);
  // Dudu hands over the keys
  const key = makeKey();
  scene.add(key);
  ownGroup(m, key);
  key.position.set(dudu.x, 1.0, dudu.z);
  await buyer.walkTo(bikeSpot.x - 0.2, bikeSpot.z + 1.35 + 0.95, 1.2);
  faceTo(buyer, dudu.x, dudu.z);
  faceTo(dudu, buyer.x, buyer.z);
  dudu.lookAt = null;
  d.setExpr(dudu, 'sad');
  await shot(bikeSpot.x - 1.8, 1.5, bikeSpot.z + 0.4, bikeSpot.x - 0.2, 1.1, bikeSpot.z + 2.0, 1.8);
  dudu.poseOverride = 'reach';
  buyer.poseOverride = 'reach';
  await d.wait(0.5);
  const k0 = V(dudu.x - 0.1, 1.05, dudu.z + 0.35);
  const k1 = V(buyer.x, 1.0, buyer.z - 0.35);
  audio.rustle();
  await d.tween(0.8, (u) => key.position.lerpVectors(k0, k1, easeInOut(u)));
  audio.chime();
  key.visible = false;
  dudu.poseOverride = null;
  buyer.poseOverride = null;
  await d.wait(0.5);
  // the buyer rides away
  d.hud.set({ title: null });
  buyer.poseOverride = null;
  await buyer.walkTo(bikeSpot.x - 0.9, bikeSpot.z + 0.0, 1.6);
  buyer.external = true;
  bike.lean.add(buyer.rig.root);
  buyer.rig.root.position.set(BIKE.duduX, rideY, 0);
  buyer.rig.root.rotation.set(0, RIDER.yaw, 0);
  buyer.poseOverride = 'rideFront';
  buyer.rig.settle('rideFront');
  audio.setEngine(0.3, 0.4);
  const bx0 = bikeSpot.x;
  const faceDudu = V(bikeSpot.x, 1.4, bikeSpot.z + 1.4);
  follow(
    () => bike.group.position,
    () => V(bikeSpot.x - 3.6, 1.7, bikeSpot.z + 3.0),
    () => V(Math.min(bikeSpot.x + 6, bike.group.position.x), 1.0, bikeSpot.z),
  );
  void faceDudu;
  d.setExpr(dudu, 'sad');
  dudu.lookAt = V(bikeSpot.x + 6, 1.3, bikeSpot.z);
  await d.tween(5.2, (u) => {
    const e = u * u;
    bike.group.position.set(bx0 + 40 * e, 0.16, bikeSpot.z);
    bike.update(lastDt, 8 * u * 2, 0);
    audio.setEngine(Math.min(1, u * 1.4), 0.5);
  });
  audio.horn();
  bike.group.visible = false;
  buyer.rig.root.visible = false;
  audio.stopEngine();
  camFn = null;

  // Dudu is genuinely moved: ears and head lower, tears fall
  dudu.heading = -Math.PI / 2;
  dudu.lookAt = null;
  const dux = dudu.x;
  const duz = dudu.z;
  void dux;
  d.setExpr(dudu, 'sad');
  dudu.poseOverride = 'cry';
  await shot(dudu.x - 3.0, 1.5, dudu.z - 0.4, dudu.x + 0.1, 1.45, dudu.z + 0.05, 2.6);
  await shot(dudu.x - 1.5, 1.45, dudu.z - 0.2, dudu.x + 0.1, 1.45, dudu.z, 3.2);
  await d.wait(1.2);

  // Bubu comes over, wipes his tears, hugs him and kisses him gently
  bubu.rig.root.visible = true;
  bubu.lookAt = null;
  const meetX = dudu.x + 0.0;
  const meetZ = duz;
  void bubu.walkTo(meetX - 0.62, meetZ + 0.0, 1.5);
  await shot(dudu.x - 1.0, 1.5, dudu.z + 2.4, dudu.x, 1.4, dudu.z, 2.4);
  await d.wait(1.8);
  faceTo(bubu, dudu.x, dudu.z);
  d.setExpr(bubu, 'sad');
  await d.say(bubu, 'I know how much it means to you.', 'sad');
  await d.say(dudu, "I'm really going to miss it.", 'sad');
  bubu.poseOverride = 'comfort';
  dudu.heading = Math.atan2(bubu.x - dudu.x, bubu.z - dudu.z);
  audio.rustle();
  await shot(dudu.x - 0.1, 1.45, dudu.z - 2.4, dudu.x - 0.3, 1.4, dudu.z, 2.2);
  await d.wait(2.6);
  await d.say(bubu, 'I know, Dudu. But we\'ll make so many more beautiful memories together.', 'love');
  bubu.poseOverride = null;
  dudu.poseOverride = null;
  // the hug (and a soft kiss on his cheek)
  dudu.x = meetX;
  bubu.x = meetX - 0.62;
  dudu.z = bubu.z = meetZ;
  dudu.heading = -Math.PI / 2;
  bubu.heading = Math.PI / 2;
  dudu.poseOverride = 'hugStand';
  bubu.poseOverride = 'leanStand';
  d.setExpr(dudu, 'content');
  d.setExpr(bubu, 'love');
  audio.chime();
  void shot(meetX + 0.2, 1.45, meetZ - 3.0, meetX - 0.3, 1.3, meetZ, 3.0);
  await d.wait(2.2);
  audio.softKiss();
  burst(meetX - 0.3, 1.9, meetZ, 6);
  await d.wait(1.8);
  await d.say(dudu, 'You always know how to make me feel better.', 'love');
  await d.say(bubu, "I'm always here for you.", 'love');
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  d.setExpr(dudu, 'content');
  // they hold hands
  dudu.x = meetX;
  bubu.x = meetX - 0.68;
  dudu.heading = Math.PI;
  bubu.heading = Math.PI;
  dudu.poseOverride = 'hold';
  bubu.poseOverride = 'hold';
  void shot(meetX + 0.5, 1.4, meetZ - 3.2, meetX - 0.3, 1.2, meetZ + 0.6, 3.0);
  await d.wait(3.4);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  dudu.lookAt = null;
  bubu.lookAt = null;
  d.setExpr(dudu, 'content');
  d.setExpr(bubu, 'content');
  void d.fade(1, 1.2);
  await d.wait(1.3);
  if (!alive()) return;

  // =========================================================================================
  // 2. THE NEW BLACK MAHINDRA XUV 3XO
  // =========================================================================================
  mark(2, 'showroom');
  d.hud.set({ step: 2 });
  showPlace('showroom');
  setSky('day');
  d.setAmbient(0.5);
  d.setSunScale(0);
  d.setFocus(V(0, 0, SHOWROOM_Z));
  const plat = showroom.spots.platform;
  park(plat.x, plat.y, plat.z, -Math.PI / 2);
  car.setHeadlights(false);
  showroom.setSpin(false);
  showroom.platform.rotation.y = 0;
  const sp = showroom.spots;
  dudu.place(sp.door.x - 1.0, sp.door.z + 3, 0, Math.PI);
  bubu.place(sp.door.x + 0.8, sp.door.z + 3.4, 0, Math.PI);
  sales.rig.root.visible = true;
  sales.place(sp.sales.x - 0.2, sp.sales.z - 2.5, 0, -Math.PI / 2);
  sales.lookAt = V(sp.door.x, 1.3, sp.door.z);
  for (const a of [dudu, bubu]) a.rig.settle('idle');
  const P = car.group.position;
  // reveal one: headlamps
  d.hud.set({ title: null });
  cut(P.x + 1.35, 0.95, P.z + 4.9, P.x + 1.0, 0.85, P.z + 2.3);
  car.setHeadlights(false);
  await d.fade(0, 1.0);
  car.setHeadlights(true);
  audio.chime();
  await shot(P.x + 1.2, 0.95, P.z + 3.9, P.x + 0.9, 0.82, P.z + 2.3, 2.6);
  // reveal two: grille and the Twin Peaks logo
  await shot(P.x + 0.1, 1.05, P.z + 4.3, P.x, 0.82, P.z + 2.3, 2.4);
  await shot(P.x, 0.95, P.z + 3.5, P.x, 0.8, P.z + 2.3, 1.8);
  // reveal three: the whole black car
  await shot(P.x + 6.4, 2.3, P.z + 7.4, P.x, 0.9, P.z, 3.0);
  // reveal four: side profile
  showroom.setSpin(false);
  await shot(P.x + 8.2, 1.25, P.z + 0.3, P.x, 0.95, P.z, 2.8);
  await shot(P.x + 7.6, 1.2, P.z - 3.2, P.x, 0.95, P.z - 0.4, 2.0);
  // reveal five: rear branding
  await shot(P.x + 1.0, 1.25, P.z - 5.2, P.x, 1.0, P.z - 2.2, 2.4);
  await shot(P.x + 0.2, 1.15, P.z - 4.2, P.x, 1.0, P.z - 2.2, 1.8);
  // the couple walk in
  showroom.setSpin(true);
  const duduIn = V(sp.platform.x + 4.2, 0, sp.platform.z + 6.0);
  const bubuIn = V(sp.platform.x + 5.2, 0, sp.platform.z + 6.4);
  void bubu.walkTo(bubuIn.x, bubuIn.z, 1.9);
  void dudu.walkTo(duduIn.x, duduIn.z, 1.9);
  void shot(sp.platform.x - 7, 2.0, sp.platform.z + 11.5, sp.platform.x + 2.6, 1.1, sp.platform.z + 3.5, 5.0);
  await d.wait(5.0);
  showroom.setSpin(false);
  faceTo(bubu, P.x, P.z);
  faceTo(dudu, P.x, P.z);
  bubu.lookAt = V(P.x, 1.0, P.z);
  dudu.lookAt = V(P.x, 1.0, P.z);
  await shot(sp.platform.x + 7.4, 1.7, sp.platform.z + 8.4, sp.platform.x + 5.0, 1.3, sp.platform.z + 6.0, 1.8);
  await d.say(bubu, 'Is this our new car?', 'surprised');
  dudu.lookAt = V(bubu.x, 1.2, bubu.z);
  faceTo(dudu, bubu.x, bubu.z);
  await d.say(dudu, 'Yes! Our very own black 3XO.', 'excited');
  bubu.lookAt = V(P.x, 1.0, P.z);
  await d.say(bubu, 'It looks beautiful!', 'excited');
  burst(bubu.x, 2.1, bubu.z, 5);
  await d.say(dudu, 'Ready for our new journeys?', 'happy');
  await d.say(bubu, 'Always!', 'love');
  dudu.lookAt = null;
  bubu.lookAt = null;
  // the salesperson hands Dudu the keys
  void sales.walkTo(dudu.x + 1.0, dudu.z - 0.6, 1.5);
  await d.wait(1.9);
  faceTo(sales, dudu.x, dudu.z);
  faceTo(dudu, sales.x, sales.z);
  const showKey = makeKey();
  scene.add(showKey);
  ownGroup(m, showKey);
  showKey.position.set(sales.x, 1.0, sales.z);
  sales.poseOverride = 'reach';
  dudu.poseOverride = 'reach';
  await shot(dudu.x + 0.4, 1.5, dudu.z - 2.4, dudu.x + 0.5, 1.15, dudu.z - 0.2, 1.2);
  const s0 = V(sales.x, 1.05, sales.z - 0.35);
  const s1 = V(dudu.x, 1.0, dudu.z + 0.3);
  await d.tween(0.8, (u) => showKey.position.lerpVectors(s0, s1, easeInOut(u)));
  audio.chime();
  showKey.visible = false;
  sales.poseOverride = null;
  dudu.poseOverride = null;
  await d.wait(0.3);
  // they get in
  sales.walkTo(sp.sales.x + 2.0, sp.sales.z - 3.0, 1.2).catch(() => undefined);
  void shot(P.x + 4.6, 2.3, P.z + 7.0, P.x, 1.0, P.z, 2.6);
  car.setHeadlights(true);
  await Promise.all([board(dudu, 'driver', 'fr', 'drive'), board(bubu, 'front', 'fl', 'sit')]);
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  // interior shot: dashboard, steering wheel and seats
  const iw = (lx: number, ly: number, lz: number): THREE.Vector3 => carW(lx, lz, ly);
  await shot(iw(-1.3, 1.45, 0.9).x, iw(-1.3, 1.45, 0.9).y, iw(-1.3, 1.45, 0.9).z, iw(0.9, 0.95, 0.4).x, iw(0.9, 0.95, 0.4).y, iw(0.9, 0.95, 0.4).z, 1.5);
  await shot(iw(-1.0, 1.4, -0.25).x, iw(-1.0, 1.4, -0.25).y, iw(-1.0, 1.4, -0.25).z, iw(0.9, 0.9, 0.55).x, iw(0.9, 0.9, 0.55).y, iw(0.9, 0.9, 0.55).z, 2.6);
  audio.engineStart();
  car.setBrake(true);
  await d.wait(1.0);
  car.setBrake(false);
  // out of the showroom
  void shot(P.x + 3.0, 1.6, P.z + 8.0, P.x, 1.0, P.z + 1.2, 2.2);
  await d.fade(1, 1.0).then(() => undefined);
  if (!alive()) return;

  // =========================================================================================
  // 3. THE FAMILY, AND THE TEMPLE
  // =========================================================================================
  mark(3, 'family boarding');
  d.hud.set({ step: 3 });
  showroom.setSpin(false);
  showPlace('city');
  setSky('warm');
  const curb = ext.carSpot;
  const spotZ = curb.z - CITY_Z;
  void spotZ;
  d.setFocus(V(curb.x, 0, curb.z));
  // the car rolls up to the building; Dudu and Bubu wait inside it
  car.group.position.set(48, 0, curb.z);
  car.group.rotation.y = Math.PI;
  for (const a of [dudu, bubu]) a.rig.root.visible = true;
  car.setHeadlights(false);
  for (const a of family) {
    a.rig.root.visible = true;
    a.rig.setBackpack(false);
    a.place(HOME_X + (family.indexOf(a) - 1) * 0.9, 16.6 + CITY_Z, 0.16, Math.PI);
    a.rig.root.visible = false;
  }
  cut(curb.x + 30, 2.3, curb.z + 4.8, curb.x + 14, 1.0, curb.z);
  await d.fade(0, 1.0);
  audio.setEngine(0.3, 0.4);
  follow(
    () => car.group.position,
    (t) => V(t.x + 6.5, 2.2, t.z + 4.6),
    () => V(Math.max(curb.x, car.group.position.x - 4), 1.0, curb.z),
  );
  await smoothDrive(48, curb.z, curb.x, curb.z, Math.PI, 5.4, 0);
  car.setBrake(true);
  audio.setEngine(0.05, 0.2);
  await d.wait(0.6);
  car.setBrake(false);
  camFn = null;
  // the family comes out through the building door
  ext.setDoorOpen(0);
  audio.doorOpen();
  await d.tween(1.0, (u) => ext.setDoorOpen(easeInOut(u)));
  for (const a of family) {
    a.rig.root.visible = true;
    a.place(HOME_X + (family.indexOf(a) - 1) * 0.85, 15.6 + CITY_Z, 0.16, Math.PI);
  }
  await shot(curb.x + 4.5, 1.9, curb.z + 5.8, HOME_X, 1.2, 13.6 + CITY_Z, 1.6);
  void appa.walkTo(HOME_X + 2.0, 10.6 + CITY_Z, 1.5);
  void sister.walkTo(HOME_X + 0.9, 10.2 + CITY_Z, 1.5);
  await amma.walkTo(HOME_X - 0.3, 10.4 + CITY_Z, 1.5);
  void d.tween(0.8, (u) => ext.setDoorOpen(1 - easeInOut(u)));
  d.setExpr(amma, 'happy');
  d.setExpr(appa, 'happy');
  d.setExpr(sister, 'excited');
  await shot(HOME_X - 4.8, 1.8, 6.4 + CITY_Z, HOME_X + 0.6, 1.0, 10.4 + CITY_Z, 1.4);
  // everyone walks to the car and boards through the pavement-side doors, the rear seat from the far end first
  const rearOrder: Array<[Actor, SeatId]> = [
    [appa, 'rearR'],
    [sister, 'rearM'],
    [amma, 'rearL'],
  ];
  follow(
    () => V((amma.x + sister.x) / 2, 1, (amma.z + sister.z) / 2),
    () => V(curb.x - 3.5, 2.4, curb.z + 5.0),
    () => V(curb.x, 1.0, curb.z + 1.6),
  );
  for (const [a, seat] of rearOrder) {
    await board(a, seat, 'rl', 'sit', 1.7);
    d.setExpr(a, 'happy');
  }
  camFn = null;
  // seatbelts, ignition, the car starts
  await shot(curb.x - 1.5, 3.0, curb.z + 4.0, curb.x, 1.0, curb.z + 0.2, 2.0);
  audio.seatbelt();
  car.setBrake(true);
  audio.engineStart();
  car.setHeadlights(true);
  await d.wait(1.4);
  car.setBrake(false);
  // the road to the temple
  mark(3, 'temple drive');
  follow(
    () => car.group.position,
    (t) => V(t.x + 6.0, 2.3, t.z - 4.8),
    () => V(car.group.position.x - 5, 1.0, curb.z),
  );
  const tStart = car.group.position.x;
  await d.tween(5.2, (u) => {
    const e = u * u * (3 - 2 * u);
    car.group.position.set(tStart - 38 * e, 0, curb.z);
    car.group.rotation.y = Math.PI;
    car.update(lastDt, 8 * e * 2.2 + 0.5, 0, 1.0);
    audio.setEngine(Math.min(1, 0.2 + u * 0.6), 0.5);
  });
  camFn = null;
  await d.fade(1, 0.9);
  if (!alive()) return;

  // ---- temple ----
  mark(3, 'temple');
  showPlace('temple');
  setSky('day');
  for (const a of [dudu, bubu, ...family]) {
    a.rig.belt.visible = true;
  }
  const stop = temple.carStop;
  car.group.position.set(stop.x, 0, stop.z + 14);
  car.group.rotation.y = Math.PI / 2;
  d.setFocus(V(stop.x, 0, stop.z - 8));
  cut(stop.x + 12, 4.2, stop.z - 18, stop.x, 7, stop.z - 40);
  await d.fade(0, 1.0);
  // wide shot of the temple
  await shot(stop.x + 9, 3.4, stop.z + 6, stop.x, 7.2, stop.z - 34, 4.0);
  follow(
    () => car.group.position,
    (t) => V(t.x + 5.4, 2.0, t.z + 5.0),
    () => V(car.group.position.x - 0.3, 1.0, car.group.position.z - 5),
  );
  const z0 = car.group.position.z;
  await d.tween(4.4, (u) => {
    const e = 1 - (1 - u) * (1 - u);
    car.group.position.set(stop.x, 0, z0 + (stop.z - z0) * e);
    car.group.rotation.y = Math.PI / 2;
    car.update(lastDt, 6 * (1 - u), 0, -1);
    audio.setEngine(Math.max(0, 0.5 - u * 0.4), 0.4);
  });
  car.setBrake(true);
  audio.setEngine(0.02, 0.1);
  audio.stopEngine();
  camFn = null;
  await d.wait(0.8);
  car.setBrake(false);
  car.setHeadlights(false);
  // everyone gets down (family through the left doors, Dudu and Bubu through the front ones)
  await shot(stop.x + 4.5, 2.2, stop.z + 3.2, stop.x - 1.0, 1.0, stop.z, 1.6);
  for (const [a, seat] of [[amma, 'rearL'], [sister, 'rearM'], [appa, 'rearR']] as Array<[Actor, SeatId]>) {
    void alight(a, seat, 'rl', 0, Math.PI);
    await d.wait(0.8);
  }
  await d.wait(0.8);
  await Promise.all([alight(bubu, 'front', 'fl', 0, Math.PI), alight(dudu, 'driver', 'fr', 0, Math.PI)]);
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  const pts = temple.points;
  const walkTo = (a: Actor, x: number, z: number, sp2 = 1.5): Promise<void> => a.walkTo(x, z, sp2);
  // Dudu and Bubu lead, the family follows
  void walkTo(amma, stop.x - 3.4, pts.gateway.z + 7, 1.2);
  void walkTo(sister, stop.x - 2.4, pts.gateway.z + 8, 1.3);
  void walkTo(appa, stop.x - 4.4, pts.gateway.z + 8, 1.2);
  void walkTo(bubu, stop.x + 0.4, pts.gateway.z + 6, 1.4);
  void walkTo(dudu, stop.x - 0.5, pts.gateway.z + 7, 1.4);
  follow(
    () => V((dudu.x + amma.x) / 2, 1.2, (dudu.z + amma.z) / 2),
    (t) => V(t.x + 8.5, 2.6, t.z + 7.5),
    () => V(dudu.x - 1.5, 1.3, dudu.z - 5),
  );
  await d.wait(5.0);
  camFn = null;
  // the family walking towards the gopuram
  await Promise.all([
    walkTo(dudu, pts.gateway.x + 1.0, pts.gateway.z + 2.5, 1.4),
    walkTo(bubu, pts.gateway.x + 0.2, pts.gateway.z + 2.8, 1.4),
    walkTo(amma, pts.gateway.x - 1.2, pts.gateway.z + 3.6, 1.3),
    walkTo(sister, pts.gateway.x - 0.2, pts.gateway.z + 4.3, 1.3),
    walkTo(appa, pts.gateway.x - 2.0, pts.gateway.z + 4.1, 1.3),
    shot(pts.gateway.x - 5, 1.8, pts.gateway.z + 15, pts.gateway.x, 2.2, pts.gateway.z + 2, 6.0),
  ]);
  // through the gateway, into the courtyard
  void walkTo(dudu, pts.courtyard.x + 0.9, pts.courtyard.z, 1.3);
  void walkTo(bubu, pts.courtyard.x - 0.1, pts.courtyard.z + 0.4, 1.3);
  void walkTo(amma, pts.courtyard.x - 1.6, pts.courtyard.z + 1.8, 1.2);
  void walkTo(sister, pts.courtyard.x - 0.4, pts.courtyard.z + 2.4, 1.2);
  void walkTo(appa, pts.courtyard.x - 2.4, pts.courtyard.z + 2.3, 1.2);
  await shot(pts.gateway.x + 4, 1.6, pts.gateway.z + 3.6, pts.courtyard.x, 1.5, pts.courtyard.z, 4.0);
  await d.wait(2.0);
  // close-up of flowers and lamps
  const stallC = V(pts.flowerStall.x - 2.2, 1.25, pts.flowerStall.z + 0.6);
  await shot(stallC.x + 0.9, 1.55, stallC.z + 3.4, stallC.x, 1.3, stallC.z + 1.0, 2.2);
  await d.wait(0.8);
  await shot(pts.lampStand.x + 1.0, 1.1, pts.lampStand.z + 1.5, pts.lampStand.x, 1.2, pts.lampStand.z, 2.0);
  await d.wait(0.8);
  // Dudu and Bubu stand together
  for (const a of [dudu, bubu, ...family]) {
    a.goal = null;
  }
  const sx = pts.shrine.x;
  const sz = pts.shrine.z + 6.5;
  void walkTo(dudu, sx + 0.6, sz, 1.4);
  void walkTo(bubu, sx - 0.2, sz, 1.4);
  void walkTo(amma, sx - 2.0, sz + 1.2, 1.3);
  void walkTo(sister, sx - 3.1, sz + 1.0, 1.3);
  await walkTo(appa, sx + 2.2, sz + 1.2, 1.3);
  await d.wait(1.2);
  for (const a of [dudu, bubu, ...family]) a.heading = Math.PI;
  d.setExpr(dudu, 'content');
  d.setExpr(bubu, 'content');
  await shot(sx + 3.2, 1.7, sz + 4.6, sx + 0.2, 1.3, sz, 2.4);
  dudu.poseOverride = 'hold';
  bubu.poseOverride = 'hold';
  await d.wait(2.2);
  // the family prays together
  dudu.poseOverride = 'pray';
  bubu.poseOverride = 'pray';
  for (const a of family) a.poseOverride = 'pray';
  await shot(sx + 0.2, 1.6, sz + 5.4, sx, 1.3, sz, 2.4);
  await shot(sx + 1.4, 1.55, sz - 3.6, sx - 0.3, 1.3, sz + 0.4, 3.4);
  audio.chime();
  await d.wait(3.2);
  await shot(sx + 4.6, 1.9, sz + 3.4, sx + 0.2, 1.4, sz - 0.2, 3.0);
  await d.wait(2.0);
  for (const a of [dudu, bubu, ...family]) a.poseOverride = null;
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  // everyone leaves, a peaceful closing shot
  void walkTo(dudu, stop.x - 1.0, stop.z - 4.0, 1.5);
  void walkTo(bubu, stop.x - 1.9, stop.z - 4.3, 1.5);
  void walkTo(amma, stop.x - 3.0, stop.z - 6.0, 1.3);
  void walkTo(sister, stop.x - 4.0, stop.z - 5.0, 1.3);
  void walkTo(appa, stop.x - 3.6, stop.z - 7.2, 1.3);
  await shot(pts.shrine.x + 9, 3.6, pts.shrine.z + 9, pts.courtyard.x - 1, 3.0, pts.courtyard.z + 6, 5.0);
  await d.wait(4.0);
  void d.fade(1, 1.4);
  await d.wait(1.5);
  if (!alive()) return;
  // back in the car for the drive home
  for (const a of cast) if (a !== amma && a !== appa && a !== sister) a.rig.root.visible = false;
  for (const [a, seat, door, pose] of [[dudu, 'driver', 'fr', 'drive'], [bubu, 'front', 'fl', 'sit'], [appa, 'rearR', 'rl', 'sit'], [sister, 'rearM', 'rl', 'sit'], [amma, 'rearL', 'rl', 'sit']] as Array<[Actor, SeatId, DoorId, 'drive' | 'sit']>) {
    void door;
    mountCar(a, seat, pose);
  }

  // =========================================================================================
  // 4. DRIVING THE FAMILY HOME
  // =========================================================================================
  mark(4, 'drive');
  d.hud.set({ step: 4 });
  showPlace('city');
  setSky('warm');
  city.removeVehicles((v) => v.axis === 'x' && v.dir < 0 && v.pos > 225 && v.pos < 290);
  city.removeVehicles((v, i) => v.axis === 'x' && v.dir < 0 && Math.abs(v.lane - 5.3) < 0.5 && i % 2 === 0);
  const proxy = {
    group: new THREE.Group(),
    axis: 'x' as const,
    dir: -1 as const,
    lane: CITY_START.z,
    pos: CITY_START.x,
    speed: 0,
    vmax: 22,
    len: CAR.length,
    kind: 'car' as const,
    external: true,
    halfWidth: CAR.width / 2,
  };
  city.vehicles.push(proxy);
  phys.place(CITY_START.x, CITY_START.z, Math.PI);
  car.group.visible = true;
  applyCar(car, phys);
  car.setHeadlights(false);
  ext.marker.setVisible(true);
  d.setFocus(V(phys.x, 0, phys.z + CITY_Z));
  d.hud.set({ letterbox: false });
  const dpos = new THREE.Vector3();
  const dlook = new THREE.Vector3();
  cam.reset();
  cam.update(1, phys, dpos, dlook, CAR.seatY);
  cut(dpos.x, dpos.y, dpos.z, dlook.x, dlook.y, dlook.z);
  await d.fade(0, 1.0);
  d.setDriving(true);
  d.beginControl();
  d.setCompanionFollow(false);
  d.objective("Let's take everyone home.", 'Drive to the glowing marker outside your building', 4);
  d.hud.set({ hud: true, controls: true, driving: { kmh: 0, gear: 'N', cam: 'Chase', braking: false, message: null } });
  d.toast('W/S drive · A/D steer · Space brake · C camera');
  audio.startEngine();
  m2bprobe.drive = { active: true, bumps: 0, scrapes: 0, maxSpeed: 0, arrived: false, minGap: Infinity };
  const zone = ext.zone;
  let stillT = 0;
  let toastCool = 0;
  let lastBump = -9;
  let tAll = 0;
  let arrived!: () => void;
  const arrivedP = new Promise<void>((res) => {
    arrived = res;
  });
  let resolved = false;
  const driveHook = d.onFrame((dt) => {
    if (!m2bprobe.drive.active) return;
    tAll += dt;
    const live = d.driveInput();
    const inp = m2bprobe.autoInput ? m2bprobe.autoInput(phys, city) : { throttle: live.throttle, steer: live.steer, brake: live.brake };
    if (live.camToggle) {
      const mode = cam.toggle();
      d.hud.set({ driving: { ...(d.hud.get().driving ?? { kmh: 0, gear: 'N', braking: false, message: null }), cam: mode === 'chase' ? 'Chase' : 'Cockpit' } });
    }
    const ev = phys.step(Math.min(dt, 0.05), inp, city.vehicles, 24);
    proxy.pos = phys.x;
    proxy.lane = phys.z;
    proxy.speed = Math.abs(phys.v);
    proxy.dir = -1;
    toastCool -= dt;
    if (ev.bump > 0.05 && tAll - lastBump > 0.4) {
      lastBump = tAll;
      m2bprobe.drive.bumps++;
      audio.horn();
      cam.bump(ev.bump * 1.6);
      if (toastCool <= 0) {
        d.toast('Mind the traffic!');
        toastCool = 2.5;
      }
    }
    if (ev.scrape) {
      m2bprobe.drive.scrapes++;
      cam.bump(0.5);
      if (toastCool <= 0) {
        d.toast('Stay on the road');
        toastCool = 2.5;
      }
    }
    for (const v of city.vehicles) {
      if (v.external) continue;
      const cx = v.axis === 'x' ? v.pos : v.lane;
      const cz = v.axis === 'x' ? v.lane : v.pos;
      const gap = Math.hypot(cx - phys.x, cz - phys.z);
      if (gap < m2bprobe.drive.minGap) m2bprobe.drive.minGap = gap;
    }
    m2bprobe.drive.maxSpeed = Math.max(m2bprobe.drive.maxSpeed, Math.abs(phys.v));
    applyCar(car, phys);
    car.setBrake(inp.brake || (inp.throttle < -0.05 && phys.v > 0.3));
    car.update(dt, phys.v, phys.steer / 0.62, Math.max(-9, Math.min(6, phys.accel)));
    dudu.rig.rep = phys.steer / 0.62;
    dudu.x = phys.x;
    dudu.z = phys.z + CITY_Z;
    bubu.x = dudu.x;
    bubu.z = dudu.z;
    cam.update(dt, phys, dpos, dlook, CAR.seatY);
    d.camSet(dpos.clone(), dlook.clone());
    d.setFocus(V(phys.x, 0, phys.z + CITY_Z));
    audio.setEngine(Math.min(1, Math.abs(phys.v) / 22), 0.5 + 0.3 * Math.max(0, inp.throttle));
    const gear = phys.v < -0.2 ? 'R' : Math.abs(phys.v) < 0.2 && !inp.throttle ? 'N' : 'D';
    d.hud.set({ driving: { kmh: Math.round(phys.kmh), gear, cam: cam.mode === 'chase' ? 'Chase' : 'Cockpit', braking: inp.brake, message: null } });
    d.setGuide({ x: ext.carSpot.x, z: ext.carSpot.z, label: 'Home' });
    // arrival: stop inside the marked zone
    const wz = phys.z + CITY_Z;
    const inZone = phys.x >= zone.x0 && phys.x <= zone.x1 && wz >= zone.z0 && wz <= zone.z1;
    if (inZone && Math.abs(phys.v) < 1.2) stillT += dt;
    else stillT = 0;
    if (inZone && stillT < 0.8 && d.hud.get().prompt !== null) d.hud.set({ prompt: null });
    if (stillT > 0.8 && !resolved) {
      resolved = true;
      arrived();
    }
  });
  await arrivedP;
  driveHook();
  m2bprobe.drive.active = false;
  m2bprobe.drive.arrived = true;
  city.vehicles.splice(city.vehicles.indexOf(proxy), 1);
  d.setDriving(false);
  d.endControl();
  d.setGuide(null);
  d.hud.set({ driving: null, controls: false, hud: false, letterbox: true, prompt: null, promptTouch: null, guide: null });
  d.objective('', null, 4);
  ext.marker.setVisible(false);
  // the car settles to a natural stop
  car.setBrake(true);
  const vEnd = phys.v;
  const endPos = V(phys.x, 0, phys.z + CITY_Z);
  void vEnd;
  void endPos;
  phys.v = 0;
  car.update(0.05, 0, 0, -2);
  audio.stopEngine();
  d.setAmbient(null);
  await d.wait(0.8);
  car.setBrake(false);
  if (!alive()) return;

  // =========================================================================================
  // 5. FAMILY DINNER AT THE 2BHK
  // =========================================================================================
  mark(5, 'arrival');
  d.hud.set({ step: 5 });
  // arrival cinematic: everyone gets out on the pavement side
  const cp = car.group.position;
  const cy = car.group.rotation.y;
  // face west (near-parallel) so the left (pavement) doors are on the building side
  const quiet = (Math.cos(cy) < -0.6 ? 1 : 0) === 1;
  void quiet;
  car.setHeadlights(true);
  await shot(cp.x + 5.6, 2.2, cp.z - 4.8, cp.x, 1.0, cp.z, 2.2);
  const groundY = 0.16;
  const doorsLeft = Math.sin(cy) * 0 + (Math.cos(cy) < 0 ? 1 : -1);
  void doorsLeft;
  const sideDoor = (leftSide: boolean): DoorId => (leftSide ? 'rl' : 'rr');
  const kerbIsLeft = carW(0, -1.8).z > carW(0, 1.8).z; // the left side of the car is the +z (pavement) side
  const exitSeat: Array<[Actor, SeatId]> = [[amma, 'rearL'], [sister, 'rearM'], [appa, 'rearR']];
  for (const [a, seat] of exitSeat) {
    const sd: DoorId = kerbIsLeft ? sideDoor(true) : sideDoor(false);
    void alight(a, seat, sd, groundY, Math.PI);
    await d.wait(0.9);
  }
  await d.wait(0.7);
  await Promise.all([
    alight(bubu, 'front', kerbIsLeft ? 'fl' : 'fr', groundY, Math.PI),
    alight(dudu, 'driver', kerbIsLeft ? 'fl' : 'fr', groundY, Math.PI),
  ]);
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'happy');
  car.setHeadlights(false);
  audio.chime();
  // everyone walks to the building door; Dudu opens it
  const gx = HOME_X;
  const gz = 11.2 + CITY_Z;
  void bubu.walkTo(gx + 0.8, gz, 1.5);
  void amma.walkTo(gx - 1.6, gz - 0.4, 1.4);
  void sister.walkTo(gx - 0.8, gz - 1.0, 1.4);
  void appa.walkTo(gx + 1.8, gz - 0.9, 1.4);
  follow(
    () => V(dudu.x, 1.2, dudu.z),
    () => V(HOME_X - 5.0, 2.2, 7.6 + CITY_Z),
    () => V(HOME_X, 1.3, 11.2 + CITY_Z),
  );
  await dudu.walkTo(gx - 0.2, gz + 0.3, 1.6);
  camFn = null;
  await shot(HOME_X - 3.4, 1.9, 7.0 + CITY_Z, HOME_X, 1.3, 12 + CITY_Z, 1.4);
  audio.doorOpen();
  await d.tween(1.0, (u) => ext.setDoorOpen(easeInOut(u)));
  for (const a of [dudu, bubu, amma, appa, sister]) void a.walkTo(HOME_X + (a === dudu ? -0.1 : a === bubu ? 0.5 : a === amma ? -0.8 : a === sister ? 0.1 : 1.0), 16.8 + CITY_Z, 1.5);
  await shot(HOME_X - 2.5, 1.7, 9.0 + CITY_Z, HOME_X, 1.3, 14.0 + CITY_Z, 3.0);
  void d.fade(1, 1.0);
  await d.wait(1.1);
  if (!alive()) return;

  // ---- inside the 2BHK ----
  mark(5, 'dinner');
  car.group.visible = false;
  showPlace('home');
  setSky('dusk');
  d.setFocus(null);
  d.setSunScale(0.5);
  d.setAmbient(0.62);
  home.frontDoor.rotation.y = -1.5;
  for (const [k, g] of Object.entries(home.sets) as Array<[string, THREE.Group]>) {
    g.visible = k !== 'boxes';
    g.scale.set(1, 1, 1);
  }
  for (const it of home.decor) {
    it.obj.visible = true;
    it.obj.scale.set(1, 1, 1);
  }
  const all5: Actor[] = [dudu, bubu, amma, appa, sister];
  for (const a of all5) {
    a.rig.root.visible = true;
    a.rig.belt.visible = false;
    a.external = false;
    a.poseOverride = null;
    a.goal = null;
  }
  dudu.place(592.0, -3.2, 0, Math.PI / 2);
  bubu.place(591.4, -4.0, 0, Math.PI / 2);
  amma.place(590.8, -3.0, 0, Math.PI / 2);
  appa.place(590.2, -3.8, 0, Math.PI / 2);
  sister.place(589.8, -3.2, 0, Math.PI / 2);
  cut(606.0, 1.8, -1.6, 598.5, 1.3, -3.5);
  await d.fade(0, 1.0);
  void goHome(m, dudu, 603.0, -3.0, 1.6);
  void goHome(m, bubu, 602.4, -4.0, 1.6);
  void goHome(m, amma, 601.8, -2.4, 1.5);
  void goHome(m, appa, 601.0, -4.3, 1.5);
  await goHome(m, sister, 600.8, -3.0, 1.5);
  await shot(612.6, 1.8, -1.8, 606.4, 1.2, -4.0, 2.4);
  // they relax in the living room; Amma looks around
  void goHome(m, amma, 608.4, -3.4, 1.2);
  void goHome(m, appa, 609.6, -5.2, 1.2);
  void goHome(m, sister, 607.4, -5.6, 1.2);
  void goHome(m, bubu, 606.6, -2.4, 1.4);
  await goHome(m, dudu, 607.2, -3.8, 1.4);
  for (const a of [amma, appa, sister]) a.lookAt = V(615, 1.5, -4);
  await d.wait(1.2);
  await d.say(amma, 'Your new home looks wonderful!', 'excited');
  d.setExpr(bubu, 'happy');
  await d.say(bubu, "We're so happy you all came.", 'love');
  amma.lookAt = V(dudu.x, 1.3, dudu.z);
  await d.say(dudu, "Today wouldn't be complete without everyone.", 'content');
  await d.say(bubu, "Let's enjoy dinner together.", 'happy');
  for (const a of [amma, appa, sister]) a.lookAt = null;

  // food is arranged, everyone takes a seat
  const dish = new THREE.Group();
  scene.add(dish);
  ownGroup(m, dish);
  const endChair = makeEndChair();
  endChair.position.set(DINE.endX, 0, DINE.endZ);
  endChair.rotation.y = -Math.PI / 2;
  scene.add(endChair);
  ownGroup(m, endChair);
  const seatsAt: Array<[Actor, number, number, number]> = [
    [dudu, DINE.westX, DINE.northZ, Math.PI],
    [bubu, DINE.westX, DINE.southZ, 0],
    [appa, DINE.eastX, DINE.northZ, Math.PI],
    [amma, DINE.eastX, DINE.southZ, 0],
    [sister, DINE.endX - 0.05, DINE.endZ, -Math.PI / 2],
  ];
  const plates: THREE.Group[] = [];
  for (const [, x, z] of seatsAt) {
    const pl = makePlate();
    pl.position.set(x + (x === DINE.endX - 0.05 ? -0.4 : 0), DINE.tableTop, z === DINE.endZ ? z : z + (z < DINE.endZ ? 0.38 : -0.38));
    pl.visible = false;
    dish.add(pl);
    plates.push(pl);
    const food = makePasta();
    food.scale.setScalar(1.3);
    food.position.set(0, 0.02, 0);
    pl.add(food);
    const jc = makeJuice();
    jc.position.set(0.22, 0, 0.1);
    pl.add(jc);
  }
  const bowl = new THREE.Group();
  bowl.position.set(613.5, DINE.tableTop, DINE.endZ);
  const bowlMat = mat(0xf2e4d0, 0.4);
  const bowlMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.12, 24), bowlMat);
  bowlMesh.position.y = 0.06;
  bowl.add(bowlMesh);
  const bowlFood = makePasta();
  bowlFood.scale.setScalar(2.4);
  bowlFood.position.y = 0.1;
  bowl.add(bowlFood);
  dish.add(bowl);
  bowl.visible = false;
  d.setAmbient(0.7);
  await shot(609.4, 1.9, -10.8, 613.4, 1.0, -15.0, 1.6);
  // Dudu and Bubu serve first
  void goHome(m, bubu, 611.2, -13.2, 1.7);
  await goHome(m, dudu, 612.2, -12.8, 1.7);
  bowl.visible = true;
  audio.clink();
  for (const [i, pl] of plates.entries()) {
    pl.visible = true;
    pl.scale.setScalar(0.01);
    const e0 = i * 0.18;
    await d.tween(0.28 + e0 * 0.0, (u) => pl.scale.setScalar(Math.max(0.01, smooth(u))));
    audio.clink();
  }
  burst(613.5, 1.4, DINE.endZ, 6);
  d.setExpr(amma, 'happy');
  d.setExpr(appa, 'happy');
  d.setExpr(sister, 'excited');
  await d.wait(0.6);
  const sit = async (a: Actor, x: number, z: number, heading: number): Promise<void> => {
    a.heading = heading;
    a.poseOverride = 'sitChair';
    audio.chairScrape();
    const x0 = a.x;
    const z0 = a.z;
    await d.tween(0.8, (u) => {
      const e = smooth(u);
      a.x = x0 + (x - x0) * e;
      a.z = z0 + (z - z0) * e;
      a.y = DINE.seatTop * e;
    });
  };
  void goHome(m, appa, DINE.eastX, DINE.northZ + 0.9, 1.5).then(() => sit(appa, DINE.eastX, DINE.northZ, Math.PI));
  void goHome(m, amma, DINE.eastX, DINE.southZ - 0.9, 1.5).then(() => sit(amma, DINE.eastX, DINE.southZ, 0));
  void goHome(m, sister, DINE.endX + 0.9, DINE.endZ, 1.5).then(() => sit(sister, DINE.endX, DINE.endZ, -Math.PI / 2));
  void goHome(m, bubu, DINE.westX, DINE.southZ - 0.9, 1.7).then(() => sit(bubu, DINE.westX, DINE.southZ, 0));
  await goHome(m, dudu, DINE.westX, DINE.northZ + 0.9, 1.7);
  await sit(dudu, DINE.westX, DINE.northZ, Math.PI);
  await d.wait(1.6);
  // conversation, eating, laughter
  await shot(610.2, 1.9, -12.0, 614.6, 1.2, -15.2, 2.0);
  const eat = async (secs: number, drink = false): Promise<void> => {
    for (const a of all5) a.poseOverride = drink ? 'drink' : 'eat';
    await d.wait(secs);
    for (const a of all5) a.poseOverride = 'sitChair';
  };
  await eat(2.4);
  audio.clink();
  await shot(616.8, 1.7, -17.4, 613.2, 1.15, -14.8, 2.2);
  d.setExpr(sister, 'excited');
  audio.giggle();
  await eat(2.2);
  await eat(1.8, true);
  burst(613.5, 1.8, -15, 6);
  await shot(613.5, 3.0, -11.5, 613.5, 1.0, -15.0, 2.4);
  for (const a of all5) d.setExpr(a, 'happy');
  audio.giggle();
  await d.wait(2.4);
  d.setExpr(dudu, 'love');
  d.setExpr(bubu, 'love');
  await d.wait(1.4);
  void d.fade(1, 1.2);
  await d.wait(1.3);
  if (!alive()) return;

  // =========================================================================================
  // 6. GOODBYE TO THE FAMILY
  // =========================================================================================
  mark(6, 'goodbye');
  d.hud.set({ step: 6 });
  dish.visible = false;
  endChair.visible = false;
  for (const a of all5) {
    a.poseOverride = null;
    a.y = 0;
    a.external = false;
  }
  setSky('dusk');
  // everyone gets ready near the door
  dudu.place(603.4, -3.0, 0, -Math.PI / 2);
  bubu.place(603.4, -4.0, 0, -Math.PI / 2);
  amma.place(601.8, -2.6, 0, -Math.PI / 2);
  appa.place(601.0, -4.0, 0, -Math.PI / 2);
  sister.place(601.6, -3.3, 0, -Math.PI / 2);
  cut(604.0, 1.7, -1.2, 599.4, 1.3, -3.4);
  await d.fade(0, 1.0);
  d.setExpr(amma, 'happy');
  d.setExpr(appa, 'happy');
  d.setExpr(sister, 'happy');
  void dudu.walkTo(599.6, -2.9, 1.2);
  await bubu.walkTo(599.9, -4.2, 1.2);
  // hugs and waves at the entrance
  const hug = async (a: Actor, b: Actor): Promise<void> => {
    a.heading = Math.PI / 2 * -1;
    b.heading = Math.PI / 2;
    a.poseOverride = 'hugStand';
    b.poseOverride = 'leanStand';
    audio.chime();
    await d.wait(1.8);
    a.poseOverride = null;
    b.poseOverride = null;
  };
  void amma.walkTo(598.3, -4.2, 1.2);
  void appa.walkTo(598.3, -3.0, 1.2);
  void sister.walkTo(598.2, -3.6, 1.2);
  await shot(602.4, 1.6, -1.8, 598.8, 1.3, -3.6, 1.8);
  await d.wait(1.0);
  // Bubu hugs Amma, Dudu hugs Appa, the sister waves
  amma.x = 598.3;
  bubu.x = 598.3 + 0.64;
  bubu.z = amma.z;
  await hug(amma, bubu);
  appa.x = 598.2;
  dudu.x = 598.2 + 0.64;
  dudu.z = appa.z;
  await hug(appa, dudu);
  sister.poseOverride = 'wave';
  d.setExpr(sister, 'excited');
  dudu.poseOverride = 'wave';
  bubu.poseOverride = 'wave';
  await d.wait(1.6);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  sister.poseOverride = null;
  // the family walks out through the door
  void sister.walkTo(594.0, -3.5, 1.4);
  void amma.walkTo(593.0, -3.5, 1.4);
  void appa.walkTo(592.0, -3.5, 1.4);
  await shot(603.4, 1.6, -2.4, 596.4, 1.3, -3.5, 2.4);
  for (const a of [amma, appa, sister]) {
    a.poseOverride = null;
  }
  await d.wait(1.2);
  for (const a of [amma, appa, sister]) a.poseOverride = 'wave';
  dudu.poseOverride = 'wave';
  bubu.poseOverride = 'wave';
  dudu.heading = -Math.PI / 2;
  bubu.heading = -Math.PI / 2;
  await d.wait(2.0);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  void amma.walkTo(588.0, -3.5, 1.5);
  void appa.walkTo(588.0, -3.1, 1.5);
  void sister.walkTo(588.0, -3.9, 1.5);
  await d.wait(2.4);
  for (const a of [amma, appa, sister]) a.rig.root.visible = false;
  // the camera stays on the couple
  home.frontDoor.rotation.y = -1.5;
  void d.tween(1.0, (u) => (home.frontDoor.rotation.y = -1.5 * (1 - easeInOut(u))));
  audio.doorClose();
  dudu.heading = -Math.PI / 2;
  bubu.heading = -Math.PI / 2;
  const mx = 599.8;
  dudu.place(mx, -3.0, 0, -Math.PI / 2);
  bubu.place(mx, -4.0, 0, -Math.PI / 2);
  void shot(603.2, 1.55, -1.6, 599.4, 1.3, -3.5, 2.0);
  d.setExpr(bubu, 'sad');
  await d.say(bubu, 'I wish they could stay a little longer.', 'sad');
  d.setExpr(dudu, 'content');
  await d.say(dudu, "We'll visit them again soon.", 'love');
  d.setExpr(bubu, 'content');
  await d.say(bubu, 'Today was really special.', 'love');
  await d.say(dudu, 'Yes. A new car, a temple visit and a beautiful day with our family.', 'happy');
  // hold hands and walk inside
  bubu.x = mx - 0.2;
  dudu.x = mx - 0.2;
  dudu.z = -3.2;
  bubu.z = -3.9;
  dudu.heading = Math.PI / 2;
  bubu.heading = Math.PI / 2;
  dudu.poseOverride = 'hold';
  bubu.poseOverride = 'hold';
  d.setExpr(dudu, 'love');
  d.setExpr(bubu, 'love');
  burst(mx, 2.0, -3.5, 5);
  await d.wait(1.8);
  dudu.poseOverride = 'hold';
  bubu.poseOverride = 'hold';
  void dudu.walkTo(606.6, -3.0, 0.9);
  void bubu.walkTo(606.6, -3.7, 0.9);
  await shot(601.6, 1.55, -1.3, 607.6, 1.2, -3.4, 4.0);
  await d.wait(1.8);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  d.hud.set({ step: 6 });
  void d.fade(1, 1.6);
  await d.wait(1.7);
  unhook();
  camFn = null;
  d.setFocus(null);
  d.setSunScale(1);
  d.setAmbient(null);
  mark(7, 'done');
}
