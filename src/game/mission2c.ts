import * as THREE from 'three';
import { Actor, angleDiff, turnToward } from './actors';
import { easeInOut } from './camera';
import { CAR, DOOR_STAND, DoorId, SEATS, SeatId, createXuv3xo, Xuv3xo } from './car';
import { BearRig, BearSpec } from './characters';
import { City, createCity, Vehicle } from './city';
import { COUNTRY_Z, Countryside, createCountryside, HIGHWAY_END, LANES_OUT, Stop, TOLL_X } from './countryside';
import { Director } from './director';
import { applyCar, CAM_LABEL, CarPhysics, DriveCamera } from './drive';
import { makePlate, makeToast } from './food';
import { createHome2, Home2 } from './home2';
import { createHomeExterior, FAMILY_SPECS, HomeExterior } from './homeext';
import { createHometown, GROOM_SPEC, HOME, Hometown, RELATIVE_SPECS } from './hometown';
import { goHome, M2, V, ownGroup, smooth } from './m2ctx';
import { Nav } from './nav';
import { photoSession, PhotoSubject } from './photo';
import { makeBag } from './scene4';
import { makeKey } from './showroom';
import { LOOKS } from './timeofday';
import { box, makeSuitcase, mat, World } from './world';

export interface Mission2cCtx {
  d: Director;
  scene: THREE.Scene;
  nav: Nav;
  world: World;
  home: Home2 | null;
  onHome(h: Home2): void;
  own: <T extends { dispose(): void }>(x: T) => T;
}

/** Handles the tests use to look inside a running Mission 2 - Scene 3. */
export const m2cprobe: {
  seq: number;
  log: string[];
  car: Xuv3xo | null;
  phys: CarPhysics | null;
  country: Countryside | null;
  town: Hometown | null;
  city: City | null;
  cast: Actor[];
  /** Test hook: when set, the driving loop uses these inputs instead of the player's. */
  autoInput: ((phys: CarPhysics, country: Countryside) => { throttle: number; steer: number; brake: boolean }) | null;
  drive: { active: boolean; bumps: number; scrapes: number; maxSpeed: number; minGap: number; leg: number; tollSlow: boolean; camModes: string[]; lanesUsed: number[] };
  hold: { on: boolean; holds: number; releases: number; minGap: number; maxGap: number; maxSpeedDiff: number; samples: number };
  stops: Array<{ name: string; parkedAt: number; photos: number; held: boolean }>;
  photoLog: string[];
  email: string[];
  dialogue: string[];
  calendar: string[];
} = {
  seq: 0,
  log: [],
  car: null,
  phys: null,
  country: null,
  town: null,
  city: null,
  cast: [],
  autoInput: null,
  drive: { active: false, bumps: 0, scrapes: 0, maxSpeed: 0, minGap: Infinity, leg: 0, tollSlow: false, camModes: [], lanesUsed: [] },
  hold: { on: false, holds: 0, releases: 0, minGap: Infinity, maxGap: 0, maxSpeedDiff: 0, samples: 0 },
  stops: [],
  photoLog: [],
  email: [],
  dialogue: [],
  calendar: [],
};

const SEAT_ROOT_Y = CAR.seatY - 0.12;
const HOLD_S = 1.02;
const CAL_MONTHS = ['MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST'];

export async function runMission2c(ctx: Mission2cCtx): Promise<void> {
  const { d, scene, nav, world, own } = ctx;
  const { dudu, bubu, audio } = d;
  const alive = () => d.isAlive();
  m2cprobe.log.length = 0;
  m2cprobe.cast.length = 0;
  m2cprobe.stops.length = 0;
  m2cprobe.photoLog.length = 0;
  m2cprobe.email.length = 0;
  m2cprobe.dialogue.length = 0;
  m2cprobe.calendar.length = 0;
  m2cprobe.drive = { active: false, bumps: 0, scrapes: 0, maxSpeed: 0, minGap: Infinity, leg: 0, tollSlow: false, camModes: [], lanesUsed: [] };
  m2cprobe.hold = { on: false, holds: 0, releases: 0, minGap: Infinity, maxGap: 0, maxSpeedDiff: 0, samples: 0 };
  const mark = (n: number, what: string): void => {
    m2cprobe.seq = n;
    m2cprobe.log.push(`${n}:${what}`);
  };
  /** Dialogue with a record of every line (the tests check the script word for word). */
  const say = (a: Actor, text: string, e?: Parameters<Director['say']>[2]): Promise<void> => {
    m2cprobe.dialogue.push(text);
    return d.say(a, text, e);
  };

  const home: Home2 = ctx.home ?? own(createHome2(scene, nav));
  ctx.onHome(home);
  home.group.visible = false;
  for (const l of home.lights) l.visible = false;
  const m: M2 = { d, scene, nav, world, home, own, alive };
  const fog = scene.fog instanceof THREE.Fog ? scene.fog : null;
  const fog0 = fog ? { color: fog.color.getHex(), near: fog.near, far: fog.far } : null;

  // ---------- the world pieces (all far from each other) ----------
  const city = own(createCity(scene));
  m2cprobe.city = city;
  const ext: HomeExterior = own(createHomeExterior(city.group));
  const car = own(createXuv3xo());
  scene.add(car.group);
  m2cprobe.car = car;
  const country = own(createCountryside(scene, nav));
  m2cprobe.country = country;
  const town = own(createHometown(country.group));
  m2cprobe.town = town;
  country.group.visible = false;
  const phys = new CarPhysics();
  phys.road = country.road;
  phys.zOff = COUNTRY_Z;
  m2cprobe.phys = phys;
  const cam = new DriveCamera();
  cam.modes = ['chase', 'side', 'front', 'wide', 'cockpit'];

  // ---------- the supporting cast ----------
  const cast: Actor[] = [];
  const mkCast = (spec: BearSpec, name: string): Actor => {
    const rig = new BearRig(spec, name);
    rig.root.visible = false;
    scene.add(rig.root);
    own({
      dispose() {
        rig.root.removeFromParent();
      },
    });
    const a = new Actor(rig, name);
    cast.push(a);
    m2cprobe.cast.push(a);
    rig.onStep = () => audio.footstep('pave', 0.35);
    return a;
  };
  const amma = mkCast(FAMILY_SPECS.amma, 'Amma');
  const appa = mkCast(FAMILY_SPECS.appa, 'Appa');
  const sister = mkCast(FAMILY_SPECS.sister, 'Sister');
  const groom = mkCast(GROOM_SPEC, 'Groom');
  const kin = RELATIVE_SPECS.map((s, i) => mkCast(s, `Relative ${i + 1}`));
  for (const a of cast) a.rig.setBackpack(false);
  for (const a of [amma, appa, sister]) a.rig.setOutfit('home');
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
  const follow = (target: () => THREE.Vector3, offset: (t: THREE.Vector3) => THREE.Vector3, lookAhead: () => THREE.Vector3, rate = 3.2): void => {
    const p = d.cameraPos();
    const l = d.cameraLook();
    camFn = (dt) => {
      const t = target();
      p.lerp(offset(t), 1 - Math.exp(-rate * dt));
      l.lerp(lookAhead(), 1 - Math.exp(-5 * dt));
      d.camSet(p.clone(), l.clone());
    };
  };

  // ---------- hold hands (shared by the player's interaction and the scripted walks) ----------
  const hold = { on: false, side: 1 as 1 | -1 };
  const holdTick = (dt: number): void => {
    if (!hold.on) return;
    const h = dudu.heading;
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    const lx = Math.cos(h);
    const lz = -Math.sin(h);
    const tryPos = (side: 1 | -1): [number, number] => [dudu.x + side * lx * HOLD_S, dudu.z + side * lz * HOLD_S];
    let side = hold.side;
    let [tx, tz] = tryPos(side);
    if (nav.blocked(tx, tz, dudu.y, 0.3)) {
      const other: 1 | -1 = side === 1 ? -1 : 1;
      const [ox, oz] = tryPos(other);
      if (!nav.blocked(ox, oz, dudu.y, 0.3)) {
        side = other;
        tx = ox;
        tz = oz;
      } else {
        // squeezed: Bubu steps just behind him, still holding on
        tx = dudu.x - fx * 0.9 + lx * side * 0.55;
        tz = dudu.z - fz * 0.9 + lz * side * 0.55;
      }
    }
    hold.side = side;
    const k = 1 - Math.exp(-10 * dt);
    bubu.x += (tx - bubu.x) * k;
    bubu.z += (tz - bubu.z) * k;
    bubu.y += (dudu.y - bubu.y) * k;
    bubu.heading = turnToward(bubu.heading, h, 7 * dt);
    bubu.speed = dudu.speed;
    bubu.goal = null;
    dudu.rig.holdSide = side;
    bubu.rig.holdSide = side === 1 ? -1 : 1;
    dudu.poseOverride = 'holdWalk';
    bubu.poseOverride = 'holdWalk';
    bubu.sync();
    const gap = Math.hypot(bubu.x - dudu.x, bubu.z - dudu.z);
    const hp = m2cprobe.hold;
    hp.samples++;
    if (gap < hp.minGap) hp.minGap = gap;
    if (gap > hp.maxGap && hp.samples > 20) hp.maxGap = gap;
    hp.maxSpeedDiff = Math.max(hp.maxSpeedDiff, Math.abs(dudu.speed - bubu.speed));
  };
  let heartT = 0;
  const startHold = async (): Promise<void> => {
    if (hold.on) return;
    hold.on = true;
    m2cprobe.hold.on = true;
    m2cprobe.hold.holds++;
    d.setCompanionFollow(false);
    bubu.lookAt = null;
    d.setExpr(bubu, 'love');
    d.setExpr(dudu, 'happy');
    d.fx.burst(V((dudu.x + bubu.x) / 2, 1.9, (dudu.z + bubu.z) / 2), 5);
    audio.blip();
    d.toast("Holding Bubu's hand");
    heartT = 0;
  };
  const stopHold = (): void => {
    if (!hold.on) return;
    hold.on = false;
    m2cprobe.hold.on = false;
    m2cprobe.hold.releases++;
    dudu.poseOverride = null;
    bubu.poseOverride = null;
    d.setCompanionFollow(true);
    d.setExpr(bubu, 'happy');
    d.toast("Let go of Bubu's hand");
  };

  // ---------- the main frame hook ----------
  let t0 = 0;
  const unhook = d.onFrame((dt, t) => {
    lastDt = dt;
    t0 = t;
    if (city.group.visible) city.update(dt, t);
    if (country.group.visible) town.update(dt, t);
    ext.marker.update(t);
    // the sky rides along with whatever is being filmed in the countryside
    if (country.group.visible && !m2cprobe.drive.active) {
      const cp = d.cameraPos();
      d.setFocus(V(cp.x, 0, cp.z));
    }
    for (const a of cast) {
      if (!a.rig.root.visible) continue;
      if (!a.external) a.updateAuto(dt, nav);
      a.rig.mode = a.poseOverride ?? 'idle';
      a.rig.speed = a.speed;
      a.rig.update(dt);
      a.sync();
    }
    holdTick(dt);
    if (hold.on) {
      heartT += dt;
      if (heartT > 7 && Math.abs(dudu.speed) < 0.1) {
        heartT = 0;
        d.fx.burst(V((dudu.x + bubu.x) / 2, 1.9, (dudu.z + bubu.z) / 2), 2);
      }
    }
    // people never walk through each other (Dudu is never pushed)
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
  void t0;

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
      a.rig.belt.visible = false;
      a.rig.setHeadTurn(0);
      a.rig.setPhone(false);
    }
  };
  const faceTo = (a: Actor, tx: number, tz: number): void => {
    a.heading = Math.atan2(tx - a.x, tz - a.z);
  };
  const setSky = (k: 'morning' | 'day' | 'warm' | 'dusk'): void => {
    if (k === 'morning') {
      world.setSkyLook([0.5, 0.7, 1.0], [1.0, 0.9, 0.78], [1.0, 0.86, 0.6]);
      world.sun.color.setHex(0xffe2b0);
    } else if (k === 'day') {
      world.setSkyLook([0.4, 0.66, 1.0], [0.78, 0.9, 1.0], [0.95, 0.96, 0.88]);
      world.sun.color.setHex(0xfff2dc);
    } else if (k === 'warm') {
      world.setSkyLook([0.42, 0.62, 0.95], [0.95, 0.85, 0.7], [1.0, 0.82, 0.55]);
      world.sun.color.setHex(0xffd9a0);
    } else {
      world.setSkyLook([0.3, 0.32, 0.6], [0.96, 0.58, 0.46], [1.0, 0.72, 0.46]);
      world.sun.color.setHex(0xff9a6a);
    }
  };
  const setFog = (color: number, near: number, far: number): void => {
    if (fog) {
      fog.color.setHex(color);
      fog.near = near;
      fog.far = far;
    }
  };
  type Place = 'city' | 'home' | 'country';
  const showPlace = (p: Place): void => {
    city.group.visible = p === 'city';
    country.group.visible = p === 'country';
    home.group.visible = p === 'home';
    for (const l of home.lights) l.visible = p === 'home';
    if (p === 'home') home.enableDaylight(true);
    audio.setCity(p === 'city' ? 0.45 : 0);
    audio.setBirds(p === 'country' ? 0.5 : 0);
    if (fog0) {
      if (p === 'country') setFog(0xd9e8d4, 140, 760);
      else setFog(fog0.color, fog0.near, fog0.far);
    }
  };
  const furnishHome = (): void => {
    for (const [k, g] of Object.entries(home.sets) as Array<[string, THREE.Group]>) {
      g.visible = k !== 'boxes';
      g.scale.set(1, 1, 1);
    }
    for (const it of home.decor) {
      it.obj.visible = true;
      it.obj.scale.set(1, 1, 1);
    }
  };

  // ---------- the car: doors, boot, boarding, driving along a path ----------
  const carYaw = (): number => car.group.rotation.y;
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
  const bootTween = (to: number, dur = 0.9): Promise<void> => {
    audio.doorOpen();
    const from = to > 0.5 ? 0 : 1;
    return d.tween(dur, (u) => car.setBoot(from + (to - from) * easeInOut(u)));
  };
  const seatPos = (s: SeatId): THREE.Vector3 => V(SEATS[s].x, SEAT_ROOT_Y, SEATS[s].z);
  const mountCar = (a: Actor, seat: SeatId, pose: 'drive' | 'sit'): void => {
    a.goal = null;
    a.lookAt = null;
    a.external = true;
    car.group.add(a.rig.root);
    a.rig.root.position.copy(seatPos(seat));
    a.rig.root.rotation.set(0, Math.PI / 2, 0);
    a.poseOverride = pose;
    a.rig.settle(pose);
    a.rig.belt.visible = true;
    a.x = car.group.position.x;
    a.z = car.group.position.z;
  };
  const board = async (a: Actor, seat: SeatId, door: DoorId, pose: 'drive' | 'sit', speed = 1.9): Promise<void> => {
    const st = DOOR_STAND[door];
    const w = carW(st.x, st.z);
    await a.walkTo(w.x, w.z, speed);
    const cw = carW(st.x, 0);
    faceTo(a, cw.x, cw.z);
    await doorTween(door, 1, 0.6);
    a.goal = null;
    a.external = true;
    car.group.add(a.rig.root);
    const p1 = seatPos(seat);
    a.rig.root.position.set(st.x, 0.0, st.z);
    const startH = st.z > 0 ? Math.PI : 0;
    a.rig.root.rotation.set(0, startH, 0);
    const dh = angleDiff(Math.PI / 2, startH);
    let set = false;
    await d.tween(0.95, (u) => {
      const e = smooth(u);
      a.rig.root.position.set(st.x + (p1.x - st.x) * e, p1.y * e + Math.sin(Math.PI * u) * 0.12, st.z + (p1.z - st.z) * e);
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
      a.rig.root.position.set(p0.x + (st.x - p0.x) * e, p0.y * (1 - e) + Math.sin(Math.PI * u) * 0.12, p0.z + (st.z - p0.z) * e);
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
  /** Drives the (scripted) car along a path of (x, z) points at a speed that eases in and out; the yaw follows the path. */
  const pathDrive = async (pts: Array<[number, number]>, speed: number, opts: { gy?: number; startV?: number; endV?: number; zOff?: number } = {}): Promise<void> => {
    const zo = opts.zOff ?? 0;
    const segLen: number[] = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (!a || !b) continue;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      segLen.push(l);
      total += l;
    }
    const dur = Math.max(0.5, total / Math.max(0.1, speed));
    const v0 = opts.startV ?? 0;
    const v1 = opts.endV ?? 0;
    let yaw = carYaw();
    let prev = 0;
    let vNow = v0;
    await d.tween(dur, (u) => {
      // ease at the start / end only when the car starts or ends at rest
      const s = v0 === 0 && v1 === 0 ? smooth(u) : v0 === 0 ? u * u * (2 - u) : v1 === 0 ? 1 - (1 - u) * (1 - u) : u;
      const dist = total * s;
      let acc = 0;
      let x = 0;
      let z = 0;
      let tx = 1;
      let tz = 0;
      for (let i = 0; i < segLen.length; i++) {
        const L = segLen[i] ?? 0;
        const a = pts[i];
        const b = pts[i + 1];
        if (!a || !b) continue;
        if (dist <= acc + L || i === segLen.length - 1) {
          const f = L > 0 ? Math.min(1, Math.max(0, (dist - acc) / L)) : 0;
          x = a[0] + (b[0] - a[0]) * f;
          z = a[1] + (b[1] - a[1]) * f;
          tx = (b[0] - a[0]) / Math.max(L, 1e-6);
          tz = (b[1] - a[1]) / Math.max(L, 1e-6);
          break;
        }
        acc += L;
      }
      // forward vector is (cos yaw, -sin yaw)
      const want = Math.atan2(-tz, tx);
      yaw += angleDiff(want, yaw) * Math.min(1, lastDt * 4);
      const v = (dist - prev) / Math.max(lastDt, 1e-3);
      prev = dist;
      vNow += (v - vNow) * 0.2;
      car.group.position.set(x, opts.gy ?? 0, z + zo);
      car.group.rotation.y = yaw;
      car.update(lastDt, vNow, 0, 0);
      audio.setEngine(Math.min(1, vNow / 22), 0.45);
    });
    car.update(lastDt, 0, 0, 0);
  };

  // ---------- luggage ----------
  const luggage: THREE.Group[] = [];
  const mkLuggage = (): THREE.Group[] => {
    const suit = makeSuitcase();
    suit.scale.setScalar(0.85);
    const bag1 = makeBag();
    bag1.scale.setScalar(1.15);
    const bag2 = makeBag();
    bag2.scale.setScalar(1.0);
    for (const g of [suit, bag1, bag2]) {
      scene.add(g);
      ownGroup(m, g);
      luggage.push(g);
    }
    return [suit, bag1, bag2];
  };
  /** Puts an item in an actor's hand (R = right, L = left). */
  const carryItem = (a: Actor, obj: THREE.Object3D, hand: 'R' | 'L', hang: number): void => {
    const anchor = hand === 'R' ? a.rig.carry : a.rig.carryL;
    anchor.add(obj);
    obj.position.set(0, hang, 0);
    obj.rotation.set(0, Math.PI / 2, 0);
  };
  /** Moves an item (any parent) into the open boot. */
  const stow = async (obj: THREE.Object3D, slot: number): Promise<void> => {
    car.boot.cargo.attach(obj);
    const from = obj.position.clone();
    const to = V(-0.1 + (slot % 2) * 0.05, 0.02 + (slot > 1 ? 0.3 : 0), -0.45 + slot * 0.42);
    const r0 = obj.rotation.clone();
    await d.tween(0.7, (u) => {
      const e = smooth(u);
      obj.position.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e + Math.sin(Math.PI * u) * 0.35, from.z + (to.z - from.z) * e);
      obj.rotation.set(r0.x * (1 - e), r0.y * (1 - e), r0.z * (1 - e));
    });
    audio.plate();
  };
  /** Takes an item out of the boot into an actor's hand. */
  const unstow = async (obj: THREE.Object3D, a: Actor, hand: 'R' | 'L', hang: number): Promise<void> => {
    const anchor = hand === 'R' ? a.rig.carry : a.rig.carryL;
    anchor.attach(obj);
    const from = obj.position.clone();
    const to = V(0, hang, 0);
    await d.tween(0.6, (u) => {
      const e = smooth(u);
      obj.position.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e + Math.sin(Math.PI * u) * 0.2, from.z + (to.z - from.z) * e);
      obj.rotation.y += (Math.PI / 2 - obj.rotation.y) * 0.2;
    });
    obj.rotation.set(0, Math.PI / 2, 0);
  };

  // ---------- the in-game calendar ----------
  let flips = 0;
  const calendar = (month: string, day: number, caption: string | null): void => {
    flips++;
    d.hud.set({ calendar: { month, day, flips, caption } });
    m2cprobe.calendar.push(`${month} ${day}${caption ? ` – ${caption}` : ''}`);
    audio.pageFlip();
  };

  // =========================================================================================
  // 1. FIVE MONTHS LATER
  // =========================================================================================
  mark(1, 'five months later');
  d.hud.set({ step: 1, mission: 'MISSION 2 – A JOURNEY HOME', letterbox: true, hud: false, controls: false, fade: 1 });
  resetActors();
  showPlace('home');
  furnishHome();
  home.frontDoor.rotation.y = 0;
  const setHomeLook = (l: typeof LOOKS.morning): void => {
    home.setLook(l);
    d.setAmbient(l.hemi);
  };
  setHomeLook(LOOKS.morning);
  d.setFocus(null);
  d.setSunScale(0.5);
  for (const a of [dudu, bubu]) a.rig.setOutfit('home');
  dudu.rig.setBackpack(false);
  bubu.rig.setBackpack(false);
  cut(612, 1.6, -2.2, 610, 1.2, -4.5);
  // the calendar flips five times
  d.hud.set({ title: null });
  calendar(CAL_MONTHS[0] ?? 'MARCH', 1, null);
  await d.fade(0.55, 0.6);
  for (let i = 1; i <= 5; i++) {
    await d.wait(0.75);
    if (!alive()) return;
    calendar(CAL_MONTHS[i] ?? 'AUGUST', 1, i === 5 ? 'Five months later' : null);
  }
  d.hud.set({ title: { main: 'Five months later…', sub: null } });
  await d.wait(2.4);
  d.hud.set({ title: null, calendar: null });

  // morning: sunlight, packing
  const [suitcase, bagA, bagB] = mkLuggage() as [THREE.Group, THREE.Group, THREE.Group];
  suitcase.position.set(601.4, 0, -5.6);
  suitcase.rotation.y = 0.4;
  bagA.position.set(602.4, 0, -6.2);
  bagB.position.set(602.9, 0, -4.8);
  dudu.place(606.6, -3.0, 0, -Math.PI / 2);
  bubu.place(603.6, -5.4, 0, Math.PI / 2);
  dudu.rig.carry.add(makeKey());
  const key = dudu.rig.carry.children[dudu.rig.carry.children.length - 1];
  if (key) key.position.set(0, -0.02, 0.1);
  await d.fade(0, 1.0);
  await shot(609.4, 1.7, -1.8, 603.4, 1.0, -5.3, 3.2);
  // Bubu checks the travel bag
  bubu.poseOverride = 'reach';
  bubu.lookAt = V(bagA.position.x, 0.6, bagA.position.z);
  d.setExpr(bubu, 'content');
  await d.wait(1.8);
  bubu.poseOverride = 'look';
  await d.wait(1.2);
  bubu.poseOverride = null;
  d.setExpr(bubu, 'excited');
  // Dudu checks the key and the list
  await shot(605.2, 1.55, -1.0, 606.8, 1.2, -3.0, 2.2);
  dudu.poseOverride = 'look';
  await d.wait(1.6);
  dudu.poseOverride = null;
  // both pick up the luggage and head out
  carryItem(dudu, suitcase, 'R', -0.88);
  carryItem(dudu, bagB, 'L', -0.3);
  carryItem(bubu, bagA, 'R', -0.3);
  d.setExpr(dudu, 'happy');
  void goHome(m, bubu, 599.0, -3.6, 1.5);
  await d.wait(0.6);
  await shot(603.6, 1.6, -1.6, 599.0, 1.1, -3.6, 2.2);
  await goHome(m, dudu, 598.8, -3.3, 1.5);
  home.frontDoor.rotation.y = -1.5;
  audio.doorOpen();
  await d.wait(0.5);
  void d.fade(1, 0.9);
  await d.wait(1.0);
  if (!alive()) return;

  // outside the building: the XUV 3XO is waiting
  showPlace('city');
  setSky('morning');
  d.setSunScale(0.9);
  d.setAmbient(null);
  d.setFocus(ext.carSpot);
  ext.marker.setVisible(false);
  city.removeVehicles((v) => v.axis === 'x' && Math.abs(v.pos - ext.carSpot.x) < 60);
  car.group.visible = true;
  car.setBoot(0);
  park(ext.carSpot.x, 0, ext.carSpot.z, Math.PI);
  ext.setDoorOpen(1);
  dudu.place(ext.doorStand.x - 0.6, ext.doorStand.z, 0.16, Math.PI);
  bubu.place(ext.doorStand.x + 0.6, ext.doorStand.z + 0.1, 0.16, Math.PI);
  cut(ext.carSpot.x + 9, 2.4, ext.carSpot.z + 7.5, ext.carSpot.x + 1, 1.0, ext.carSpot.z + 2.2);
  await d.fade(0, 0.9);
  await shot(ext.carSpot.x + 6, 2.0, ext.carSpot.z + 6.4, ext.carSpot.x + 0.5, 1.1, ext.carSpot.z + 2.6, 2.6);
  // Dudu checks the car first
  const rear = carW(-(CAR.length / 2 + 0.7), 0.0);
  void bubu.walkTo(rear.x + 0.8, rear.z + 1.6, 1.4);
  await dudu.walkTo(rear.x + 0.3, rear.z + 0.4, 1.5);
  faceTo(dudu, car.group.position.x, car.group.position.z);
  void shot(rear.x + 4.6, 1.9, rear.z + 4.0, rear.x - 1.5, 1.0, rear.z - 0.2, 2.4);
  await bootTween(1, 1.0);
  d.setExpr(dudu, 'content');
  dudu.poseOverride = 'look';
  await d.wait(1.0);
  dudu.poseOverride = null;
  // the luggage goes in
  await Promise.all([stow(suitcase, 0), (async () => { await d.wait(0.3); await stow(bagB, 1); })()]);
  faceTo(bubu, car.group.position.x, car.group.position.z);
  await stow(bagA, 2);
  burst(rear.x, 1.4, rear.z, 3);
  await bootTween(0, 0.8);
  audio.doorClose();
  dudu.rig.carry.remove(...dudu.rig.carry.children.filter((c) => c !== key));
  // get in and fasten the belts
  await Promise.all([board(dudu, 'driver', 'fr', 'drive'), board(bubu, 'front', 'fl', 'sit')]);
  await shot(car.group.position.x - 0.6, 1.9, car.group.position.z + 3.8, car.group.position.x, 1.35, car.group.position.z, 1.8);
  d.setExpr(bubu, 'excited');
  await say(bubu, 'Are we finally going to your hometown?', 'excited');
  d.setExpr(dudu, 'happy');
  await say(dudu, "Yes! I can't wait to show you where I grew up.", 'happy');
  await say(bubu, "I'm so excited!", 'excited');
  d.setExpr(dudu, 'content');
  await say(dudu, "Then let's start our journey.", 'love');
  // the engine starts and the car pulls away in a rear tracking shot
  audio.engineStart();
  audio.startEngine();
  car.setHeadlights(false);
  await d.wait(0.9);
  follow(
    () => car.group.position,
    (p) => V(p.x + 8.5, 3.0, p.z + 1.5),
    () => V(car.group.position.x - 4, 1.2, car.group.position.z),
    3.0,
  );
  void d.fade(1, 2.6);
  await pathDrive(
    [
      [ext.carSpot.x, ext.carSpot.z],
      [ext.carSpot.x - 10, ext.carSpot.z],
      [ext.carSpot.x - 70, ext.carSpot.z],
    ],
    10,
    { zOff: 0 },
  );
  audio.stopEngine();
  camFn = null;
  if (!alive()) return;

  // =========================================================================================
  // 2. THE HIGHWAY (playable) and 3. THE TWO SCENIC STOPS (hold hands, photographs)
  // =========================================================================================
  mark(2, 'highway');
  d.hud.set({ step: 2 });
  showPlace('country');
  setSky('day');
  d.setSunScale(1);
  d.setAmbient(null);
  town.setEngagement(false);
  car.group.visible = true;
  car.setBoot(0);
  car.setHeadlights(false);
  const proxy: Vehicle = {
    group: new THREE.Group(),
    axis: 'x',
    dir: 1,
    lane: LANES_OUT[1] ?? -6.1,
    pos: 4,
    speed: 0,
    vmax: 30,
    len: CAR.length,
    kind: 'car',
    external: true,
    halfWidth: CAR.width / 2,
  };
  country.vehicles.push(proxy);
  phys.place(4, LANES_OUT[1] ?? -6.1, 0);
  phys.v = 0;
  applyCar(car, phys);
  mountCar(dudu, 'driver', 'drive');
  mountCar(bubu, 'front', 'sit');
  const dpos = new THREE.Vector3();
  const dlook = new THREE.Vector3();
  const seatedReact = { t: 4, kind: 0 };

  type LegGoal = { kind: 'stop'; stop: Stop; label: string } | { kind: 'end'; x: number; label: string };
  const driveLeg = async (goal: LegGoal, leg: number, objective: string, sub: string): Promise<void> => {
    m2cprobe.drive.leg = leg;
    d.setDriving(true);
    d.beginControl();
    d.setCompanionFollow(false);
    d.objective(objective, sub, 2);
    d.hud.set({ letterbox: false, hud: true, controls: true, driving: { kmh: Math.round(phys.kmh), gear: 'N', cam: CAM_LABEL[cam.mode], braking: false, message: null } });
    d.toast('W/S drive · A/D steer · Space brake · C camera');
    audio.startEngine();
    car.setBrake(false);
    if (d.hud.get().fade < 0.99) await d.fade(1, 0.45);
    cam.reset();
    cam.update(1, phys, dpos, dlook, CAR.seatY);
    cut(dpos.x, dpos.y, dpos.z, dlook.x, dlook.y, dlook.z);
    await d.fade(0, 0.9);
    if (goal.kind === 'stop') goal.stop.marker.group.visible = true;
    let stillT = 0;
    let toastCool = 0;
    let lastBump = -9;
    let tAll = 0;
    let finish!: () => void;
    const done = new Promise<void>((res) => {
      finish = res;
    });
    let resolved = false;
    m2cprobe.drive.active = true;
    const hook = d.onFrame((dt, t) => {
      if (!m2cprobe.drive.active) return;
      tAll += dt;
      const live = d.driveInput();
      const inp = m2cprobe.autoInput ? m2cprobe.autoInput(phys, country) : { throttle: live.throttle, steer: live.steer, brake: live.brake };
      if (live.camToggle) {
        const mode = cam.toggle();
        m2cprobe.drive.camModes.push(mode);
        d.hud.set({ driving: { ...(d.hud.get().driving ?? { kmh: 0, gear: 'N', braking: false, message: null }), cam: CAM_LABEL[mode] } });
      }
      const inToll = Math.abs(phys.x - TOLL_X) < 26;
      const ev = phys.step(Math.min(dt, 0.05), inp, country.vehicles, inToll ? 9 : 27);
      if (Math.abs(phys.x - TOLL_X) < 8 && Math.abs(phys.v) < 10.2) m2cprobe.drive.tollSlow = true;
      proxy.pos = phys.x;
      proxy.lane = phys.z;
      proxy.speed = Math.abs(phys.v);
      country.update(dt, t, phys.x);
      toastCool -= dt;
      if (ev.bump > 0.05 && tAll - lastBump > 0.4) {
        lastBump = tAll;
        m2cprobe.drive.bumps++;
        audio.horn();
        cam.bump(ev.bump * 1.6);
        if (toastCool <= 0) {
          d.toast('Mind the traffic!');
          toastCool = 2.5;
        }
      }
      if (ev.scrape) {
        m2cprobe.drive.scrapes++;
        cam.bump(0.5);
        if (toastCool <= 0) {
          d.toast('Stay on the road');
          toastCool = 2.5;
        }
      }
      for (const v of country.vehicles) {
        if (v.external) continue;
        const gap = Math.hypot(v.pos - phys.x, v.lane - phys.z);
        if (gap < m2cprobe.drive.minGap) m2cprobe.drive.minGap = gap;
      }
      m2cprobe.drive.maxSpeed = Math.max(m2cprobe.drive.maxSpeed, Math.abs(phys.v));
      const laneIdx = LANES_OUT.findIndex((lz) => Math.abs(lz - phys.z) < 1.5);
      if (laneIdx >= 0 && !m2cprobe.drive.lanesUsed.includes(laneIdx)) m2cprobe.drive.lanesUsed.push(laneIdx);
      applyCar(car, phys);
      car.setBrake(inp.brake || (inp.throttle < -0.05 && phys.v > 0.3));
      car.update(dt, phys.v, phys.steer / 0.62, Math.max(-9, Math.min(6, phys.accel)));
      dudu.rig.rep = phys.steer / 0.62;
      dudu.x = phys.x;
      dudu.z = phys.z + COUNTRY_Z;
      bubu.x = dudu.x;
      bubu.z = dudu.z;
      // Bubu enjoys the view: she looks out of the window, points and cheers
      seatedReact.t -= dt;
      if (seatedReact.t <= 0) {
        seatedReact.kind = (seatedReact.kind + 1) % 5;
        seatedReact.t = seatedReact.kind === 0 ? 5 : 2.6;
        const k = seatedReact.kind;
        bubu.poseOverride = k === 2 ? 'sitPoint' : k === 3 ? 'sitCheer' : 'sit';
        bubu.rig.setHeadTurn(k === 1 ? 0.9 : k === 2 ? 0.7 : k === 4 ? -0.6 : 0.1);
        if (k === 3) d.setExpr(bubu, 'excited');
        else if (k === 1) d.setExpr(bubu, 'surprised');
        else d.setExpr(bubu, 'happy');
      }
      cam.update(dt, phys, dpos, dlook, CAR.seatY);
      d.camSet(dpos.clone(), dlook.clone());
      d.setFocus(V(phys.x, 0, phys.z + COUNTRY_Z));
      audio.setEngine(Math.min(1, Math.abs(phys.v) / 26), 0.5 + 0.3 * Math.max(0, inp.throttle));
      const gear = phys.v < -0.2 ? 'R' : Math.abs(phys.v) < 0.2 && !inp.throttle ? 'N' : 'D';
      d.hud.set({ driving: { kmh: Math.round(phys.kmh), gear, cam: CAM_LABEL[cam.mode], braking: inp.brake, message: inToll ? 'Toll plaza – slow down' : null } });
      if (goal.kind === 'stop') {
        const st = goal.stop;
        st.marker.update(t);
        d.setGuide({ x: st.spot.x, z: st.spot.z + COUNTRY_Z, label: goal.label });
        const yawN = Math.atan2(Math.sin(phys.yaw), Math.cos(phys.yaw));
        const z = st.zone;
        const inZone = phys.x >= z.x0 + st.x - st.x && phys.x >= z.x0 && phys.x <= z.x1 && phys.z >= z.z0 && phys.z <= z.z1 && Math.abs(yawN) < 0.5;
        if (inZone && Math.abs(phys.v) < 1.2) stillT += dt;
        else stillT = 0;
        if (stillT > 0.8 && !resolved) {
          resolved = true;
          finish();
        }
      } else {
        d.setGuide({ x: goal.x, z: COUNTRY_Z - 6, label: goal.label });
        if (phys.x >= goal.x && !resolved) {
          resolved = true;
          finish();
        }
      }
    });
    await done;
    hook();
    m2cprobe.drive.active = false;
    d.setDriving(false);
    d.endControl();
    d.setGuide(null);
    d.hud.set({ driving: null, controls: false, hud: false, prompt: null, promptTouch: null, guide: null });
    if (goal.kind === 'stop') goal.stop.marker.group.visible = false;
  };

  // Bubu's remarks about the countryside, spoken while the player keeps driving
  let greeneryDone: Promise<void> = Promise.resolve();
  let greeneryStarted = false;
  const greeneryHook = d.onFrame(() => {
    if (!greeneryStarted && m2cprobe.drive.active && phys.x > 520) {
      greeneryStarted = true;
      greeneryDone = (async () => {
        d.setExpr(bubu, 'excited');
        await say(bubu, 'Dudu! Look at all this greenery!', 'excited');
        d.setExpr(dudu, 'happy');
        await say(dudu, 'Welcome to my hometown!', 'happy');
        await say(bubu, "It's so beautiful here!", 'love');
        await say(dudu, 'I told you that you would love it.', 'content');
        await say(bubu, 'I already do!', 'love');
      })();
    }
  });

  /** Everything that happens at a scenic stop: park, step out, hold hands, take photographs, get back in. */
  const doStop = async (stop: Stop, minPhotos: number, variant: 'valley' | 'hills'): Promise<void> => {
    mark(3, `stop:${stop.name}`);
    d.hud.set({ step: 3 });
    audio.stopEngine();
    car.setBrake(true);
    // the handbrake is on: the car is completely still while Dudu and Bubu are out of it
    phys.v = 0;
    phys.steer = 0;
    car.update(0.001, 0, 0, 0);
    const rec = { name: stop.name, parkedAt: phys.x, photos: 0, held: false };
    m2cprobe.stops.push(rec);
    await greeneryDone;
    const X = stop.x;
    const wz = (lz: number): number => lz + COUNTRY_Z;
    const cz = car.group.position.z;
    d.hud.set({ letterbox: true });
    await shot(X + 13, 3.2, cz - 14, X, 1.2, cz, 2.0);
    await Promise.all([alight(bubu, 'front', 'fl', 0, Math.PI), alight(dudu, 'driver', 'fr', 0, Math.PI)]);
    d.setExpr(bubu, 'excited');
    d.setExpr(dudu, 'happy');
    dudu.rig.setPhone(false);
    // Dudu walks round the back of the car, never onto the highway side
    const carX = car.group.position.x;
    void bubu.walkTo(X + 2.4, wz(-24.0), 1.5);
    await dudu.walkTo(carX - 4.4, cz + 2.0, 1.6);
    await dudu.walkTo(carX - 4.4, cz - 3.2, 1.6);
    await dudu.walkTo(X + 0.6, wz(-23.0), 1.6);
    d.initTrail();
    // free roaming on the lawn
    d.hud.set({ letterbox: false, hud: true, controls: true });
    d.beginControl();
    d.setCompanionFollow(true);
    d.objective(stop.name === 'COUNTRYSIDE VIEWPOINT' ? 'Enjoy the countryside view' : 'Enjoy the green hills', `E – hold Bubu's hand · Space – take photographs (at least ${minPhotos})`, 3);
    void d.camFollow(1.2);
    d.toast("Hold Bubu's hand with E · Take photographs with Space");

    const holdIt: { x: number; z: number; y: number } = { x: bubu.x, z: bubu.z, y: 0 };
    const holdOn = {
      id: 'hold-hand',
      x: holdIt.x,
      z: holdIt.z,
      y: 0,
      radius: 2.6,
      label: "E – Hold Bubu's hand",
      touch: "Hold Bubu's hand",
      enabled: () => !hold.on,
      run: () => {
        rec.held = true;
        void startHold();
      },
    };
    const holdOff = { ...holdOn, id: 'release-hand', label: "E – Release Bubu's hand", touch: "Release Bubu's hand", enabled: () => hold.on, run: () => stopHold() };
    const rmA = d.addInteractable(holdOn);
    const rmB = d.addInteractable(holdOff);
    const follow2 = d.onFrame(() => {
      for (const it of [holdOn, holdOff]) {
        it.x = bubu.x;
        it.z = bubu.z;
        it.y = bubu.y;
      }
    });

    const framePair = (da: { x: number; z: number; h: number }, ba: { x: number; z: number; h: number }): void => {
      dudu.place(da.x, wz(da.z), 0, da.h);
      bubu.place(ba.x, wz(ba.z), 0, ba.h);
      dudu.speed = 0;
      bubu.speed = 0;
    };
    const subjects: PhotoSubject[] = [];
    const sub = (s: PhotoSubject): void => {
      subjects.push(s);
    };
    const clearPoses = (): void => {
      for (const a of [dudu, bubu]) {
        a.poseOverride = null;
        a.rig.setPhone(false);
        a.lookAt = null;
      }
    };
    const camAt = (px: number, py: number, pz: number, lx: number, ly: number, lz: number): void => {
      cut(px, py, wz(pz), lx, ly, wz(lz));
    };
    if (variant === 'valley') {
      sub({
        id: 'hands',
        label: 'Holding hands',
        title: 'Holding hands',
        caption: 'Looking out over the countryside, hand in hand.',
        frame() {
          clearPoses();
          framePair({ x: X + 0.5, z: -33, h: Math.PI }, { x: X - 0.52, z: -33, h: Math.PI });
          dudu.rig.holdSide = 1;
          bubu.rig.holdSide = -1;
          dudu.poseOverride = 'holdWalk';
          bubu.poseOverride = 'holdWalk';
          d.setExpr(bubu, 'love');
          d.setExpr(dudu, 'content');
          camAt(X + 2.9, 1.15, -29.6, X - 0.2, 1.05, -33);
        },
      });
      sub({
        id: 'bubu',
        label: 'Bubu · greenery',
        title: 'Bubu in the greenery',
        caption: 'Bubu in front of the green hills.',
        frame() {
          clearPoses();
          framePair({ x: X - 6, z: -26, h: Math.PI }, { x: X + 3, z: -40, h: 0 });
          bubu.poseOverride = 'posePic';
          d.setExpr(bubu, 'happy');
          camAt(X + 3, 1.3, -36.4, X + 3, 1.05, -40);
        },
      });
      sub({
        id: 'selfie',
        label: 'Selfie together',
        title: 'Selfie together',
        caption: 'A selfie with the whole valley behind us.',
        frame() {
          clearPoses();
          framePair({ x: X + 3.3, z: -37, h: 0 }, { x: X + 4.15, z: -37, h: 0 });
          dudu.rig.setPhone(true);
          dudu.poseOverride = 'selfie';
          bubu.poseOverride = 'posePic';
          d.setExpr(bubu, 'love');
          d.setExpr(dudu, 'happy');
          camAt(X + 3.8, 1.45, -34.9, X + 3.8, 1.3, -37);
        },
      });
      sub({
        id: 'car',
        label: '3XO · countryside',
        title: 'Our XUV 3XO',
        caption: 'The 3XO parked with the countryside behind it.',
        frame() {
          clearPoses();
          framePair({ x: X + 3.4, z: -19.6, h: Math.PI }, { x: X + 4.6, z: -19.8, h: Math.PI });
          dudu.poseOverride = 'wave';
          bubu.poseOverride = 'wave';
          camAt(X + 12.5, 1.5, -30, X + 0.6, 1.1, -16.4);
        },
      });
      sub({
        id: 'landscape',
        label: 'Landscape',
        title: 'The green valley',
        caption: 'Fields, coconut palms and hills as far as we could see.',
        frame() {
          clearPoses();
          framePair({ x: X - 8, z: -23, h: Math.PI }, { x: X - 7, z: -23, h: Math.PI });
          camAt(X - 2, 2.3, -26, X + 6, 3.2, -80);
        },
      });
    } else {
      sub({
        id: 'hills',
        label: 'Green hills',
        title: 'The green hills',
        caption: 'The big green hill behind the viewpoint.',
        frame() {
          clearPoses();
          framePair({ x: X - 8, z: -23, h: Math.PI }, { x: X - 7, z: -23, h: Math.PI });
          camAt(X + 6, 2.4, -26, X - 6, 9, -90);
        },
      });
      sub({
        id: 'bubu',
        label: 'Bubu · hills',
        title: 'Bubu and the hills',
        caption: 'Bubu with the hills behind her.',
        frame() {
          clearPoses();
          framePair({ x: X - 6, z: -25, h: Math.PI }, { x: X + 1, z: -35, h: 0 });
          bubu.poseOverride = 'posePic';
          d.setExpr(bubu, 'happy');
          camAt(X + 1, 1.35, -31.6, X + 1, 1.2, -35);
        },
      });
      sub({
        id: 'together',
        label: 'Together',
        title: 'Together at the hills',
        caption: 'Together, with the hills behind us.',
        frame() {
          clearPoses();
          framePair({ x: X + 0.2, z: -34, h: 0 }, { x: X + 1.05, z: -34, h: 0 });
          dudu.rig.setPhone(true);
          dudu.poseOverride = 'selfie';
          bubu.poseOverride = 'posePic';
          d.setExpr(bubu, 'love');
          camAt(X + 0.7, 1.45, -31.9, X + 0.7, 1.3, -34);
        },
      });
    }
    const takePhotos = async (): Promise<void> => {
      const resume = hold.on;
      hold.on = false;
      d.endControl();
      d.hud.set({ context: null });
      const got = await photoSession(d, {
        place: stop.name,
        hint: 'Choose an angle, then press the shutter',
        subjects,
        min: minPhotos,
      });
      for (const g of got) m2cprobe.photoLog.push(`${stop.name}: ${g.title}`);
      rec.photos = Math.max(rec.photos, new Set(got.map((g) => g.title)).size);
      clearPoses();
      // back to walking around
      const bx = bubu.x;
      const bz = bubu.z;
      dudu.place(dudu.x, dudu.z, 0, dudu.heading);
      bubu.place(bx, bz, 0, bubu.heading);
      d.hud.set({ letterbox: false, hud: true, controls: true });
      d.beginControl();
      hold.on = resume;
      d.setCompanionFollow(!resume);
      void d.camFollow(0.9);
    };
    d.setContext({ label: 'Take a photograph', enabled: () => !m2cprobe.drive.active, run: () => void takePhotos().catch(() => undefined) });
    // returning to the car
    let ready = false;
    const doorSpot = (): THREE.Vector3 => carW(DOOR_STAND.fl.x, DOOR_STAND.fl.z - 0.2);
    const back = { id: 'back-in-car', x: doorSpot().x, z: doorSpot().z, y: 0, radius: 3.4, label: 'E – Get back in the car', touch: 'Get back in the car', enabled: () => rec.photos >= minPhotos, run: () => (ready = true) };
    const rmC = d.addInteractable(back);
    const readyHook = d.onFrame(() => {
      if (rec.photos >= minPhotos && !d.hud.get().camera) {
        d.setGuide({ x: back.x, z: back.z, label: 'Our car' });
        if (!ready && d.hud.get().objective !== 'Back to the car') d.objective('Back to the car', 'Press E near the car when you are ready to go on', 3);
      }
    });
    while (!ready && alive()) await d.wait(0.1);
    readyHook();
    follow2();
    rmA();
    rmB();
    rmC();
    d.setContext(null);
    d.setGuide(null);
    stopHold();
    d.endControl();
    d.hud.set({ controls: false, hud: false, prompt: null, promptTouch: null, context: null, guide: null, letterbox: true });
    clearPoses();
    if (!alive()) return;
    // both walk back and get in (Dudu round the back of the car)
    void bubu.walkTo(carW(DOOR_STAND.fl.x, DOOR_STAND.fl.z).x, carW(DOOR_STAND.fl.x, DOOR_STAND.fl.z).z, 1.7);
    await dudu.walkTo(carX - 4.4, cz - 3.2, 1.8);
    await dudu.walkTo(carX - 4.4, cz + 2.0, 1.8);
    await Promise.all([board(bubu, 'front', 'fl', 'sit'), board(dudu, 'driver', 'fr', 'drive')]);
    d.setExpr(bubu, 'happy');
    d.setExpr(dudu, 'content');
    await d.wait(0.5);
    // the same car, the same place on the road: the drive goes on
    phys.v = 0;
    phys.steer = 0;
    audio.startEngine();
  };

  await driveLeg({ kind: 'stop', stop: country.stops.a, label: 'Viewpoint' }, 1, 'Drive to the scenic viewpoint', 'Follow the highway · the parking spot is marked at the viewpoint');
  if (!alive()) return;
  await doStop(country.stops.a, 3, 'valley');
  if (!alive()) return;
  // pull back onto the highway
  await driveLeg({ kind: 'stop', stop: country.stops.b, label: 'Viewpoint' }, 2, 'Continue to the green hills viewpoint', 'Keep left · another lay-by is marked ahead');
  if (!alive()) return;
  await doStop(country.stops.b, 1, 'hills');
  if (!alive()) return;
  await driveLeg({ kind: 'end', x: HIGHWAY_END - 30, label: 'Hometown' }, 3, 'Drive on to the hometown', 'Almost there · follow the highway to the village road');
  if (!alive()) return;
  greeneryHook();
  country.vehicles.splice(country.vehicles.indexOf(proxy), 1);
  // =========================================================================================
  // 4. ARRIVAL AT THE HOMETOWN
  // =========================================================================================
  mark(4, 'arrival');
  d.hud.set({ step: 4, letterbox: true, hud: false, controls: false, prompt: null, promptTouch: null, driving: null, guide: null, camera: null });
  const Z = COUNTRY_Z;
  d.setCompanionFollow(false);
  const walkL = (a: Actor, x: number, z: number, sp: number): Promise<void> => a.walkTo(x, z + Z, sp);
  const placeL = (a: Actor, x: number, z: number, y: number, h: number): void => a.place(x, z + Z, y, h);
  const burstL = (x: number, y: number, z: number, n: number): void => burst(x, y, z + Z, n);
  /** Two characters hug, facing each other along x (a on the left, b on the right). */
  const hugPair = async (a: Actor, b: Actor, x: number, z: number, secs = 1.8): Promise<void> => {
    placeL(a, x, z, a.y, -Math.PI / 2);
    placeL(b, x + 0.64, z, b.y, Math.PI / 2);
    a.poseOverride = 'hugStand';
    b.poseOverride = 'leanStand';
    audio.chime();
    audio.softKiss();
    burstL(x + 0.32, 1.5, z, 5);
    await d.wait(secs);
    a.poseOverride = null;
    b.poseOverride = null;
  };
  await d.fade(1, 0.9);
  phys.v = 0;
  phys.steer = 0;
  setSky('warm');
  d.setSunScale(1);
  setFog(0xe3eed6, 120, 820);
  town.setEngagement(false);
  town.setLanterns(false);
  for (const a of [amma, appa, sister]) {
    a.rig.root.visible = false;
    placeL(a, a === amma ? 2438.4 : a === appa ? 2441.6 : 2440, -12.0, 0, 0);
  }
  park(2290, 0, -4.7 + Z, 0);
  car.setBoot(0);
  cut(2262, 7.5, 14 + Z, 2318, 1.6, -6 + Z);
  await d.fade(0, 1.2);
  audio.startEngine();
  await shot(2278, 4.2, 9 + Z, 2318, 1.4, -5 + Z, 3.0);
  follow(
    () => car.group.position,
    (p) => V(p.x - 8.2, 3.0, p.z + 4.2),
    () => V(car.group.position.x + 7, 1.2, car.group.position.z - 1),
    2.8,
  );
  await pathDrive(
    [
      [2290, -4.7],
      [2392, -4.7],
    ],
    9.5,
    { zOff: Z, endV: 8 },
  );
  // the family sees them coming and walks out to the gate
  for (const a of [amma, appa, sister]) {
    a.rig.root.visible = true;
    d.setExpr(a, 'excited');
  }
  void walkL(amma, 2436.4, -8.8, 1.4);
  void walkL(appa, 2442.4, -8.8, 1.4);
  void walkL(sister, 2439.4, -8.4, 1.6);
  camFn = null;
  void shot(2412, 2.6, -2.6 + Z, 2438, 1.4, -8.5 + Z, 3.4);
  await pathDrive(
    [
      [2392, -4.7],
      [2437, -4.7],
    ],
    7,
    { zOff: Z, startV: 8, endV: 0 },
  );
  car.group.rotation.y = 0;
  car.update(0.001, 0, 0, 0);
  audio.stopEngine();
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'excited');
  await d.wait(0.5);
  await Promise.all([alight(bubu, 'front', 'fl', 0, Math.PI), alight(dudu, 'driver', 'fr', 0, Math.PI)]);
  d.setExpr(amma, 'happy');
  d.setExpr(appa, 'happy');
  d.setExpr(sister, 'excited');
  await shot(2430, 1.8, -2.4 + Z, 2438.4, 1.3, -7.6 + Z, 1.8);
  void walkL(bubu, 2437.0, -8.2, 1.7);
  void walkL(dudu, 2441.0, -8.2, 1.7);
  await d.wait(1.6);
  // warm greetings: Amma and Bubu, Appa and Dudu, then the sister
  await shot(2433.4, 1.6, -3.4 + Z, 2438.2, 1.35, -8.2 + Z, 1.2);
  await hugPair(amma, bubu, 2436.0, -8.4, 2.0);
  await hugPair(dudu, appa, 2440.6, -8.4, 1.8);
  faceTo(sister, dudu.x, dudu.z);
  await hugPair(sister, bubu, 2437.4, -9.4, 1.6);
  for (const a of [dudu, bubu, amma, appa, sister]) a.poseOverride = null;
  await shot(2444.6, 1.6, -3.0 + Z, 2439, 1.3, -8.8 + Z, 1.6);
  placeL(dudu, 2441.2, -8.6, 0, Math.PI);
  placeL(bubu, 2438.2, -8.6, 0, Math.PI);
  d.setExpr(dudu, 'happy');
  await say(dudu, 'Welcome to my home!', 'happy');
  d.setExpr(bubu, 'love');
  await say(bubu, 'Your hometown is even more beautiful than I imagined.', 'love');
  await say(dudu, 'Wait until you see everything else.', 'happy');
  await say(bubu, "I'm so happy to be here.", 'love');
  // the luggage comes out of the boot and goes inside
  const bootRear = carW(-(CAR.length / 2 + 0.7), 0);
  void shot(bootRear.x - 4.4, 1.9, bootRear.z - 4.0, bootRear.x, 1.0, bootRear.z, 2.2);
  void walkL(appa, bootRear.x + 0.2, bootRear.z - Z + 0.9, 1.5);
  void walkL(amma, bootRear.x + 0.2, bootRear.z - Z - 0.9, 1.5);
  await walkL(dudu, bootRear.x - 0.4, bootRear.z - Z, 1.6);
  faceTo(dudu, car.group.position.x, car.group.position.z);
  await bootTween(1, 0.9);
  await d.wait(0.3);
  await unstow(suitcase, appa, 'R', -0.88);
  await unstow(bagA, amma, 'R', -0.3);
  await unstow(bagB, dudu, 'L', -0.3);
  await bootTween(0, 0.8);
  d.setExpr(appa, 'content');
  // everyone walks up the yard to the veranda
  void shot(2448, 2.2, -10.0 + Z, 2440, 1.4, -17.5 + Z, 3.0);
  void walkL(amma, 2434.0, -19.0, 1.6);
  void walkL(appa, 2437.0, -19.0, 1.6);
  void walkL(sister, 2439.0, -18.4, 1.5);
  void walkL(bubu, 2441.4, -18.0, 1.5);
  await walkL(dudu, 2443.0, -19.2, 1.6);
  await d.wait(0.5);
  // the bags are set down on the veranda
  const setDown = (obj: THREE.Object3D, x: number, z: number, ry: number): void => {
    scene.attach(obj);
    obj.position.set(x, 0.4, z + Z);
    obj.rotation.set(0, ry, 0);
  };
  setDown(suitcase, 2419.4, -19.6, 0.3);
  setDown(bagA, 2420.4, -20.2, 0.2);
  setDown(bagB, 2420.9, -19.3, -0.3);
  amma.poseOverride = 'wave';
  d.setExpr(amma, 'happy');
  await d.wait(1.2);
  amma.poseOverride = null;
  if (!alive()) return;

  // =========================================================================================
  // 5. THE SISTER'S ENGAGEMENT
  // =========================================================================================
  mark(5, 'engagement');
  d.hud.set({ step: 5 });
  d.hud.set({ title: null });
  await d.fade(1, 0.9);
  resetActors();
  town.setEngagement(true);
  town.setChairs(true);
  setSky('warm');
  d.setSunScale(1.05);
  for (const a of everyone()) a.rig.setOutfit('festive');
  for (const a of [amma, appa, sister, groom, ...kin]) {
    a.poseOverride = null;
    a.goal = null;
    a.lookAt = null;
    a.rig.root.visible = false;
    a.y = 0;
  }
  dudu.rig.root.visible = false;
  bubu.rig.root.visible = false;
  dudu.rig.setBackpack(false);
  bubu.rig.setBackpack(false);
  const ST = HOME.stage;
  // 1. the decorated home
  cut(2426, 5.2, 4 + Z, 2440, 1.6, -13 + Z);
  await d.fade(0, 1.2);
  await shot(2452, 3.8, 0 + Z, 2440, 1.8, -14 + Z, 4.4);
  // 2. the family prepares
  for (const [a, x, z] of [[amma, 2434.4, -17.4], [appa, 2446.0, -16.0], [sister, 2440.0, -13.4]] as Array<[Actor, number, number]>) {
    placeL(a, x, z, 0, a === sister ? Math.PI : 0);
    a.rig.root.visible = true;
  }
  amma.poseOverride = 'reach';
  appa.poseOverride = 'reach';
  sister.poseOverride = 'look';
  d.setExpr(sister, 'happy');
  await shot(2437, 2.0, -9.4 + Z, 2441, 1.3, -15.2 + Z, 3.2);
  amma.poseOverride = null;
  appa.poseOverride = null;
  sister.poseOverride = null;
  // 3. guests arrive and take their seats
  const rows: number[] = [3, 4, 11, 12, 19, 20, 5, 13];
  const seatKin = async (a: Actor, idx: number, wait: number): Promise<void> => {
    const c = town.chairs[idx] ?? { x: 2440, z: -9 };
    placeL(a, 2438 + (idx % 3) * 1.1 - 1.1, -3.4 - (idx % 5) * 0.4, 0, Math.PI);
    a.rig.root.visible = true;
    await d.wait(wait);
    await walkL(a, c.x, c.z + 1.0, 1.7);
    a.heading = Math.PI;
    a.poseOverride = 'sitChair';
    audio.chairScrape();
    const x0 = a.x;
    const z0 = a.z;
    await d.tween(0.6, (u) => {
      const e = smooth(u);
      a.x = x0 + (c.x - x0) * e;
      a.z = z0 + (c.z + Z - z0) * e;
      a.y = 0.47 * e;
    });
    d.setExpr(a, 'happy');
  };
  void shot(2452, 2.0, -3.6 + Z, 2440, 1.2, -9.5 + Z, 3.4);
  const seated = kin.map((a, i) => seatKin(a, rows[i] ?? i, i * 0.7));
  await d.wait(2.4);
  // 4. Dudu and Bubu enter in their traditional outfits
  placeL(dudu, 2439.2, -2.4, 0, Math.PI);
  placeL(bubu, 2440.6, -2.4, 0, Math.PI);
  dudu.rig.root.visible = true;
  bubu.rig.root.visible = true;
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'love');
  await shot(2447, 1.7, 0.8 + Z, 2440, 1.3, -4.6 + Z, 1.6);
  void walkL(dudu, 2439.4, -7.0, 1.4);
  await walkL(bubu, 2440.6, -7.0, 1.4);
  audio.chime();
  await d.wait(0.6);
  void walkL(amma, 2438.6, -9.2, 1.4);
  await Promise.all(seated);
  void walkL(dudu, 2436.0, -10.2, 1.4);
  await walkL(bubu, 2437.2, -10.2, 1.4);
  // Dudu and Bubu take the end seats of the front row
  const frontL = town.chairs[0] ?? { x: 2431, z: -8.4 };
  const frontL2 = town.chairs[1] ?? { x: 2433.5, z: -8.4 };
  const sitDown = async (a: Actor, c: { x: number; z: number }): Promise<void> => {
    await walkL(a, c.x, c.z + 1.0, 1.5);
    a.heading = Math.PI;
    a.poseOverride = 'sitChair';
    audio.chairScrape();
    const x0 = a.x;
    const z0 = a.z;
    await d.tween(0.6, (u) => {
      const e = smooth(u);
      a.x = x0 + (c.x - x0) * e;
      a.z = z0 + (c.z + Z - z0) * e;
      a.y = 0.47 * e;
    });
  };
  void sitDown(dudu, frontL);
  await sitDown(bubu, frontL2);
  // 5. the engagement couple take their places on the stage
  groom.rig.root.visible = true;
  placeL(groom, ST.x + 4.4, -13.6, 0, -Math.PI / 2);
  d.setExpr(groom, 'content');
  void walkL(groom, ST.x + 0.9, ST.z - 0.6, 1.2);
  void walkL(sister, ST.x - 0.9, ST.z - 0.6, 1.2);
  void walkL(amma, ST.x - 2.4, ST.z + 0.6, 1.2);
  void walkL(appa, ST.x + 2.4, ST.z + 0.6, 1.2);
  await shot(ST.x + 0.2, 1.9, -6.6 + Z, ST.x, 1.3, ST.z + Z, 3.0);
  await d.wait(1.6);
  for (const a of [groom, sister]) {
    a.heading = Math.PI / 2 * (a === groom ? -1 : 1);
    a.poseOverride = null;
  }
  groom.heading = -Math.PI / 2;
  sister.heading = Math.PI / 2;
  // 6. the ceremony, shown respectfully
  await shot(ST.x - 4.0, 1.7, -9.2 + Z, ST.x, 1.35, ST.z + Z, 2.0);
  groom.poseOverride = 'reach';
  sister.poseOverride = 'reach';
  audio.chime();
  burstL(ST.x, 1.5, ST.z, 6);
  await d.wait(2.2);
  groom.poseOverride = null;
  sister.poseOverride = null;
  await shot(ST.x + 3.8, 1.6, -11.4 + Z, ST.x, 1.35, ST.z + Z, 1.8);
  await d.wait(1.6);
  // 7. the family congratulates the couple
  for (const a of [amma, appa]) a.heading = a === amma ? Math.PI / 2 : -Math.PI / 2;
  for (const a of [...kin, dudu, bubu]) a.poseOverride = 'sitChair';
  for (const a of [...kin, dudu, bubu]) d.setExpr(a, 'excited');
  audio.giggle();
  await shot(ST.x - 6.0, 2.0, -6.4 + Z, ST.x - 1.0, 1.2, -10.4 + Z, 2.4);
  amma.poseOverride = 'wave';
  appa.poseOverride = 'wave';
  await d.wait(1.8);
  amma.poseOverride = null;
  appa.poseOverride = null;
  await hugPair(amma, sister, ST.x - 2.2, ST.z + 1.2, 2.0);
  d.setExpr(sister, 'excited');
  d.setExpr(groom, 'happy');
  // 8. Dudu and Bubu take photographs (the same camera and album as the countryside)
  mark(5, 'engagement photos');
  for (const a of [dudu, bubu]) {
    a.poseOverride = null;
    a.rig.setPhone(false);
  }
  for (const a of [dudu, bubu]) {
    a.y = 0;
    placeL(a, a === dudu ? 2436.2 : 2437.6, -6.6, 0, Math.PI);
  }
  const reset5 = (): void => {
    for (const a of [dudu, bubu]) {
      a.poseOverride = null;
      a.rig.setPhone(false);
    }
    // out of the frame, behind the lens, unless a subject puts them somewhere
    placeL(dudu, 2446.6, -3.2, 0, Math.PI);
    placeL(bubu, 2447.8, -3.2, 0, Math.PI);
  };
  const camTo = (px: number, py: number, pz: number, lx: number, ly: number, lz: number): void => cut(px, py, pz + Z, lx, ly, lz + Z);
  const subjects5: PhotoSubject[] = [
    {
      id: 'bubu-outfit',
      label: 'Bubu · outfit',
      title: 'Bubu in her outfit',
      caption: 'Bubu in her engagement-day outfit.',
      frame() {
        reset5();
        placeL(bubu, 2444.4, -7.8, 0, 0);
        placeL(dudu, 2442.0, -6.0, 0, Math.PI / 2);
        bubu.poseOverride = 'posePic';
        d.setExpr(bubu, 'love');
        camTo(2444.4, 1.25, -4.6, 2444.4, 1.0, -7.8);
      },
    },
    {
      id: 'decor',
      label: 'Decorations',
      title: 'The decorations',
      caption: 'Flowers, lamps and garlands on the stage.',
      frame() {
        reset5();
        camTo(2446.6, 2.4, -4.4, ST.x, 1.8, ST.z);
      },
    },
    {
      id: 'celebration',
      label: 'The celebration',
      title: 'The sister and the celebration',
      caption: 'My sister and her special day.',
      frame() {
        reset5();
        camTo(ST.x + 7.5, 2.6, -5.8, ST.x, 1.3, ST.z);
      },
    },
    {
      id: 'together',
      label: 'Together',
      title: 'Dudu and Bubu together',
      caption: 'The two of us, all dressed up.',
      frame() {
        reset5();
        placeL(dudu, 2443.9, -7.4, 0, 0);
        placeL(bubu, 2444.8, -7.4, 0, 0);
        dudu.rig.setPhone(true);
        dudu.poseOverride = 'selfie';
        bubu.poseOverride = 'posePic';
        d.setExpr(bubu, 'love');
        d.setExpr(dudu, 'happy');
        camTo(2444.35, 1.45, -5.3, 2444.35, 1.3, -7.4);
      },
    },
    {
      id: 'family',
      label: 'Family photo',
      title: 'The family group photo',
      caption: 'Everyone together in front of the stage.',
      frame() {
        reset5();
        groupUp();
        camTo(ST.x, 1.6, -7.0, ST.x, 1.2, -11.6);
      },
    },
  ];
  /** Everyone lines up in front of the stage for the group photograph. */
  const groupUp = (): void => {
    const front: Actor[] = [amma, appa, sister, groom, dudu, bubu];
    const back = kin;
    for (const a of everyone()) {
      a.poseOverride = null;
      a.y = 0;
      a.rig.root.visible = true;
    }
    front.forEach((a, i) => placeL(a, ST.x - 3.6 + i * 1.44, -11.5, 0, 0));
    back.forEach((a, i) => placeL(a, ST.x - 4.3 + i * 1.22, -12.7, 0, 0));
    sister.heading = 0;
    groom.heading = 0;
    for (const a of everyone()) d.setExpr(a, 'happy');
    town.setChairs(false);
  };
  d.hud.set({ letterbox: false });
  d.toast('Take a few photographs of the celebration');
  const got5 = await photoSession(d, { place: "Sister's engagement", hint: 'Choose a subject, then press the shutter', subjects: subjects5, min: 3 });
  for (const g of got5) m2cprobe.photoLog.push(`engagement: ${g.title}`);
  reset5();
  if (!alive()) return;
  // 9. group family photographs (the whole family lines up in front of the stage)
  d.hud.set({ letterbox: true });
  await d.fade(1, 0.6);
  groupUp();
  camTo(ST.x + 6, 1.9, -5.4, ST.x, 1.2, -11.8);
  await d.fade(0, 0.7);
  await shot(ST.x + 0.4, 1.6, -6.4 + Z, ST.x, 1.2, -11.8 + Z, 2.0);
  if (!got5.some((g) => g.title === 'The family group photo')) {
    const gp = d.capturePhoto('The family group photo', 'Everyone together in front of the stage.', "Sister's engagement");
    m2cprobe.photoLog.push(`engagement: ${gp.title}`);
  }
  audio.shutter();
  await d.wait(1.4);
  // 10. everyone smiling
  for (const a of everyone()) {
    d.setExpr(a, 'excited');
    a.poseOverride = a === dudu || a === bubu || a === sister ? 'wave' : null;
  }
  audio.giggle();
  await shot(ST.x + 5.4, 3.2, -1.6 + Z, ST.x, 1.5, -11.6 + Z, 3.4);
  await d.wait(1.6);
  await d.fade(1, 1.0);
  for (const a of everyone()) {
    a.poseOverride = null;
    a.rig.setOutfit('home');
  }
  town.setEngagement(false);
  town.setChairs(true);
  for (const a of kin) a.rig.root.visible = false;
  groom.rig.root.visible = false;
  d.hud.set({ photoPreview: null });
  // =========================================================================================
  // 6. ONE WEEK AT THE HOMETOWN (montage, day by day)
  // =========================================================================================
  mark(6, 'week');
  d.hud.set({ step: 6, title: null, letterbox: true });
  d.setCompanionFollow(false);
  const DAY_CAPTIONS = ['Family breakfast', 'Showing Bubu around', 'Greenery and photographs', 'Time with family', 'Evenings in the yard', 'A relaxed day', 'Packing up'];
  const dayCard = async (n: number): Promise<void> => {
    await d.fade(1, 0.7);
    for (const a of everyone()) {
      a.poseOverride = null;
      a.goal = null;
      a.lookAt = null;
      a.y = 0;
      a.rig.root.visible = false;
    }
    stopHold();
    d.setCompanionFollow(false);
    calendar('DAY', n, DAY_CAPTIONS[n - 1] ?? null);
    m2cprobe.log.push(`day:${n}`);
    await d.wait(1.5);
  };
  const dayIn = async (): Promise<void> => {
    d.hud.set({ calendar: null });
    await d.fade(0, 0.9);
  };
  const show = (...as: Actor[]): void => {
    for (const a of as) a.rig.root.visible = true;
  };
  const sitAt = (a: Actor, x: number, z: number, y: number, heading: number): void => {
    placeL(a, x, z, y, heading);
    a.poseOverride = 'sitChair';
  };

  // ----- Day 1: family breakfast on the veranda -----
  await dayCard(1);
  setSky('morning');
  d.setSunScale(0.8);
  show(dudu, bubu, amma, appa, sister);
  const TB = town.table;
  const breakfast: THREE.Group[] = [];
  const diners: Actor[] = [sister, amma, dudu, bubu, appa];
  diners.forEach((a, i) => {
    const sp = TB.seats[i];
    if (!sp) return;
    sitAt(a, sp.x, sp.z, 0.86, sp.heading);
    d.setExpr(a, 'happy');
    const plate = makePlate();
    plate.position.set(sp.x - Math.sin(sp.heading) * 0.55, 1.17, sp.z - Math.cos(sp.heading) * 0.55 + Z);
    const egg = makeToast();
    egg.position.set(0, 0.02, 0);
    plate.add(egg);
    scene.add(plate);
    ownGroup(m, plate);
    breakfast.push(plate);
  });
  cut(2421.8, 1.9, -12.4 + Z, 2427, 1.15, -20.2 + Z);
  await dayIn();
  await shot(2423.6, 1.7, -14.8 + Z, 2427.4, 1.3, -20.2 + Z, 2.4);
  for (const a of diners) a.poseOverride = 'eat';
  await d.wait(2.0);
  for (const a of diners) a.poseOverride = 'sitChair';
  audio.giggle();
  await shot(2431.4, 1.6, -15.4 + Z, 2426.8, 1.3, -20.2 + Z, 2.2);
  await d.wait(0.8);
  for (const g of breakfast) g.visible = false;
  for (const a of diners) a.poseOverride = null;

  // ----- Day 2: Dudu shows Bubu around, hand in hand -----
  await dayCard(2);
  setSky('day');
  d.setSunScale(1);
  show(dudu, bubu);
  placeL(dudu, 2440.4, -6.4, 0, -Math.PI / 2);
  placeL(bubu, 2440.4, -5.2, 0, -Math.PI / 2);
  cut(2447, 1.8, -3.6 + Z, 2438, 1.2, -6.4 + Z);
  await dayIn();
  d.setExpr(dudu, 'happy');
  d.setExpr(bubu, 'excited');
  hold.side = 1;
  await startHold();
  follow(
    () => dudu.rig.root.position,
    (p) => V(p.x + 2.6, 1.7, p.z + 5.0),
    () => V(dudu.x - 4, 1.2, dudu.z),
    2.6,
  );
  await walkL(dudu, 2412.0, -1.2, 1.5);
  await walkL(dudu, 2360.0, 0.6, 1.5);
  stopHold();
  d.setCompanionFollow(false);
  dudu.poseOverride = 'point';
  bubu.poseOverride = 'cheer';
  d.setExpr(bubu, 'excited');
  await shot(2350, 1.7, 5.4 + Z, 2338, 1.6, -4 + Z, 2.0);
  await d.wait(1.4);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  camFn = null;

  // ----- Day 3: Bubu enjoys the greenery and takes photographs -----
  await dayCard(3);
  show(bubu, dudu);
  placeL(bubu, 2300.5, 3.2, 0, 0);
  placeL(dudu, 2298.0, 2.4, 0, 0.3);
  /** Bubu / Dudu take a photograph: a shutter blink, the picture is taken from their point of view, then the shot returns. */
  const shootAt = async (title: string, caption: string, px: number, py: number, pz: number, lx: number, ly: number, lz: number): Promise<void> => {
    const keepP = d.cameraPos().clone();
    const keepL = d.cameraLook().clone();
    await d.fade(1, 0.14);
    cut(px, py, pz + Z, lx, ly, lz + Z);
    audio.shutter();
    const ph = d.capturePhoto(title, caption, 'Hometown');
    m2cprobe.photoLog.push(`week: ${ph.title}`);
    await d.wait(0.35);
    cut(keepP.x, keepP.y, keepP.z, keepL.x, keepL.y, keepL.z);
    await d.fade(0, 0.25);
  };
  cut(2305, 1.7, -1.4 + Z, 2300.5, 1.2, 3.2 + Z);
  await dayIn();
  bubu.heading = 0;
  bubu.poseOverride = 'shoot';
  bubu.rig.setPhone(true);
  d.setExpr(bubu, 'excited');
  await d.wait(1.6);
  await shootAt('Village greenery', 'Fields and coconut palms all around.', 2300.5, 1.35, 3.6, 2300, 3.0, 40);
  await d.wait(1.8);
  bubu.heading = Math.PI / 2;
  d.setExpr(bubu, 'happy');
  await d.wait(1.0);
  await shootAt('Morning light', 'The village in morning light.', 2306, 1.4, 3.2, 2340, 2.6, 14);
  await d.wait(1.6);
  bubu.rig.setPhone(false);
  bubu.poseOverride = null;
  void walkL(dudu, 2299.6, 3.0, 1.2);
  cut(2306, 1.7, -1.0 + Z, 2299, 1.2, 3.1 + Z);
  await d.wait(1.6);

  // ----- Day 4: time with the family -----
  await dayCard(4);
  setSky('warm');
  show(dudu, bubu, amma, appa, sister);
  const circle: Array<[Actor, number, number]> = [[amma, 2437.4, -12.4], [appa, 2442.6, -12.4], [sister, 2438.0, -10.4], [bubu, 2442.0, -10.4], [dudu, 2440.0, -14.0]];
  for (const [a, x, z] of circle) {
    placeL(a, x, z, 0, Math.atan2(2440 - x, -12.2 - z));
    d.setExpr(a, 'happy');
  }
  cut(2445.6, 1.7, -7.2 + Z, 2440, 1.3, -12.2 + Z);
  await dayIn();
  await shot(2441, 1.6, -6.8 + Z, 2439.8, 1.3, -12.4 + Z, 2.6);
  amma.poseOverride = 'wave';
  sister.poseOverride = 'cheer';
  audio.giggle();
  await d.wait(1.8);
  amma.poseOverride = null;
  sister.poseOverride = null;
  appa.poseOverride = 'cheer';
  bubu.poseOverride = 'cheer';
  await d.wait(1.4);
  appa.poseOverride = null;
  bubu.poseOverride = null;

  // ----- Day 5: evening conversations in the yard -----
  await dayCard(5);
  setSky('dusk');
  d.setSunScale(0.45);
  town.setLanterns(true);
  show(dudu, bubu, amma, appa, sister);
  sitAt(dudu, 2414.0, -16.0, 0.46, 0);
  sitAt(bubu, 2415.0, -16.0, 0.46, 0);
  sitAt(amma, TB.seats[0]?.x ?? 2425.4, TB.seats[0]?.z ?? -21, 0.86, 0);
  sitAt(appa, TB.seats[1]?.x ?? 2428.6, TB.seats[1]?.z ?? -21, 0.86, 0);
  sitAt(sister, TB.seats[2]?.x ?? 2425.4, TB.seats[2]?.z ?? -18.9, 0.86, Math.PI);
  for (const a of [dudu, bubu, amma, appa, sister]) d.setExpr(a, 'content');
  cut(2410.2, 1.6, -11.8 + Z, 2420, 1.2, -18 + Z);
  await dayIn();
  await shot(2418.4, 1.7, -11.2 + Z, 2420.4, 1.2, -18.4 + Z, 3.2);
  d.setExpr(bubu, 'love');
  audio.chime();
  await d.wait(1.6);
  await shot(2417.6, 1.5, -12.6 + Z, 2414.6, 1.15, -16.0 + Z, 2.4);
  await d.wait(1.0);

  // ----- Day 6: a relaxed day, more photographs -----
  await dayCard(6);
  town.setLanterns(false);
  setSky('day');
  d.setSunScale(1);
  show(dudu, bubu);
  placeL(dudu, 2441.6, -12.0, 0, 0);
  placeL(bubu, 2442.6, -12.0, 0, 0);
  cut(2442.0, 1.5, -9.4 + Z, 2442.0, 1.3, -12 + Z);
  await dayIn();
  dudu.rig.setPhone(true);
  dudu.poseOverride = 'selfie';
  bubu.poseOverride = 'posePic';
  d.setExpr(bubu, 'love');
  d.setExpr(dudu, 'happy');
  await d.wait(1.4);
  await shootAt('Lazy afternoon selfie', 'A slow, happy afternoon at home.', 2442.1, 1.45, -9.9, 2442.1, 1.3, -12);
  await d.wait(1.8);
  dudu.rig.setPhone(false);
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  d.setExpr(bubu, 'happy');
  await d.wait(0.8);

  // ----- Day 7: packing, and the thoughts of the week -----
  await dayCard(7);
  setSky('morning');
  d.setSunScale(0.8);
  show(dudu, bubu);
  const bagsAt: Array<[THREE.Object3D, number, number, number]> = [[suitcase, 2443.4, -14.4, 0.3], [bagA, 2444.3, -14.8, 0.2], [bagB, 2444.7, -14.0, -0.3]];
  for (const [o, x, z, ry] of bagsAt) {
    setDown(o, x, z, ry);
    o.position.y = 0;
  }
  placeL(bubu, 2440.9, -12.4, 0, 0.85);
  placeL(dudu, 2443.0, -12.3, 0, 0.85);
  cut(2447.2, 1.5, -8.4 + Z, 2442.3, 1.15, -12.8 + Z);
  await dayIn();
  bubu.poseOverride = 'reach';
  dudu.poseOverride = 'look';
  d.setExpr(bubu, 'sad');
  await d.wait(1.6);
  bubu.poseOverride = null;
  dudu.poseOverride = null;
  d.setExpr(bubu, 'sad');
  await say(bubu, "I don't want this week to end.", 'sad');
  d.setExpr(dudu, 'content');
  await say(dudu, 'We can always come back.', 'content');
  d.setExpr(bubu, 'love');
  await say(bubu, 'I have so many beautiful memories here.', 'love');
  await say(dudu, 'And we have many more to make.', 'love');
  // a calendar page: one week has passed
  await d.fade(1, 0.8);
  calendar('WEEK', 7, 'One week has passed');
  await d.wait(2.4);
  d.hud.set({ calendar: null });
  if (!alive()) return;

  // =========================================================================================
  // 7. GOODBYE AND THE RETURN JOURNEY
  // =========================================================================================
  mark(7, 'goodbye');
  d.hud.set({ step: 7 });
  resetActors();
  for (const a of [amma, appa, sister]) {
    a.poseOverride = null;
    a.rig.root.visible = true;
    d.setExpr(a, 'content');
  }
  setSky('morning');
  town.setLanterns(false);
  park(2437, 0, -4.7 + Z, 0);
  car.setBoot(0);
  car.group.visible = true;
  for (const [o, x, z] of [[suitcase, 2433.4, -8.0], [bagA, 2434.2, -8.6], [bagB, 2434.8, -7.8]] as Array<[THREE.Object3D, number, number]>) setDown(o, x, z, 0);
  for (const o of [suitcase, bagA, bagB]) o.position.y = 0;
  placeL(dudu, 2437.4, -9.6, 0, Math.PI);
  placeL(bubu, 2438.6, -9.6, 0, Math.PI);
  placeL(amma, 2435.6, -12.4, 0, Math.PI);
  placeL(appa, 2439.4, -12.8, 0, Math.PI);
  placeL(sister, 2437.6, -12.8, 0, Math.PI);
  cut(2444.4, 1.8, -3.2 + Z, 2437, 1.2, -9.6 + Z);
  await d.fade(0, 1.0);
  // the luggage goes into the boot
  const bootRear2 = carW(-(CAR.length / 2 + 0.7), 0);
  carryItem(dudu, suitcase, 'R', -0.88);
  carryItem(dudu, bagB, 'L', -0.3);
  carryItem(bubu, bagA, 'R', -0.3);
  void walkL(bubu, bootRear2.x + 0.2, bootRear2.z - Z + 0.9, 1.6);
  await walkL(dudu, bootRear2.x - 0.4, bootRear2.z - Z, 1.6);
  void shot(bootRear2.x - 4.4, 1.9, bootRear2.z - 4.2, bootRear2.x, 1.0, bootRear2.z, 2.0);
  await bootTween(1, 0.9);
  await Promise.all([stow(suitcase, 0), (async () => { await d.wait(0.3); await stow(bagB, 1); })()]);
  await stow(bagA, 2);
  await bootTween(0, 0.8);
  // the family comes out to say goodbye
  void walkL(amma, 2436.2, -8.6, 1.3);
  void walkL(appa, 2441.8, -8.6, 1.3);
  void walkL(sister, 2439.0, -8.2, 1.3);
  void walkL(bubu, 2437.4, -7.0, 1.4);
  await walkL(dudu, 2440.6, -7.0, 1.4);
  await shot(2432.4, 1.7, -2.4 + Z, 2438.6, 1.3, -8.0 + Z, 2.0);
  await d.wait(0.6);
  d.setExpr(bubu, 'sad');
  await hugPair(amma, bubu, 2435.4, -8.6, 2.2);
  await hugPair(dudu, appa, 2440.4, -8.6, 2.0);
  await hugPair(sister, bubu, 2437.0, -9.8, 1.6);
  for (const a of [dudu, bubu, amma, appa, sister]) a.poseOverride = null;
  placeL(bubu, 2437.4, -8.0, 0, Math.PI);
  placeL(dudu, 2440.4, -8.0, 0, Math.PI);
  placeL(amma, 2435.4, -9.8, 0, 0);
  placeL(appa, 2441.2, -9.8, 0, 0);
  placeL(sister, 2438.4, -10.0, 0, 0);
  await shot(2444.0, 1.6, -3.4 + Z, 2438.4, 1.35, -9.0 + Z, 1.6);
  d.setExpr(bubu, 'love');
  await say(bubu, "We'll miss you all.", 'love');
  d.setExpr(dudu, 'happy');
  await say(dudu, "We'll come back soon.", 'happy');
  // into the car; the family waves
  for (const a of [amma, appa, sister]) {
    a.heading = Math.atan2(2437 - a.x, -4.7 - (a.z - Z));
  }
  void (async () => {
    await d.wait(1.4);
    for (const a of [amma, appa, sister]) a.poseOverride = 'wave';
  })();
  await Promise.all([board(bubu, 'front', 'fl', 'sit'), board(dudu, 'driver', 'fr', 'drive')]);
  d.setExpr(bubu, 'happy');
  d.setExpr(dudu, 'content');
  await shot(2431.6, 2.0, -0.6 + Z, 2438, 1.3, -8.6 + Z, 1.6);
  audio.engineStart();
  audio.startEngine();
  await d.wait(0.9);
  // the car leaves along the green road (a U-turn, then back towards the highway)
  follow(
    () => car.group.position,
    (p) => V(p.x + 9, 3.6, p.z + 6.0),
    () => V(car.group.position.x - 3, 1.2, car.group.position.z),
    2.2,
  );
  void d.wait(2.6).then(() => {
    camFn = null;
    void shot(2470, 5.2, 8 + Z, 2420, 1.6, -4 + Z, 4.4);
  });
  await pathDrive(
    [
      [2437, -4.7],
      [2452, -4.7],
      [2461, -2.6],
      [2457, 0.6],
      [2446, 1.9],
      [2428, 1.9],
      [2300, 1.9],
    ],
    7.5,
    { zOff: Z },
  );
  camFn = null;
  await d.fade(1, 0.9);
  for (const a of [amma, appa, sister]) {
    a.poseOverride = null;
    a.rig.root.visible = false;
  }

  // the return journey: a short montage (no driving)
  setSky('warm');
  d.setSunScale(0.9);
  let montageOn = true;
  const montageHook = d.onFrame((dt, t) => {
    if (montageOn && country.group.visible) country.update(dt, t, car.group.position.x);
  });
  const legs: Array<{ x0: number; x1: number; sky: 'warm' | 'dusk'; cam: number }> = [
    { x0: 1900, x1: 1780, sky: 'warm', cam: 0 },
    { x0: 1380, x1: 1260, sky: 'warm', cam: 1 },
    { x0: 760, x1: 640, sky: 'dusk', cam: 2 },
  ];
  for (const leg of legs) {
    setSky(leg.sky);
    park(leg.x0, 0, 6.1 + Z, Math.PI);
    country.update(0.016, 0, leg.x0);
    if (leg.cam === 0) cut(leg.x0 - 14, 2.4, 11 + Z, leg.x0 - 30, 1.5, 6 + Z);
    else if (leg.cam === 1) cut(leg.x0 + 9, 3.0, 8.4 + Z, leg.x0 - 4, 1.3, 6.1 + Z);
    else cut(leg.x0 - 26, 1.3, 10.4 + Z, leg.x0 - 8, 1.4, 6.1 + Z);
    await d.fade(0, 0.7);
    if (leg.cam === 1) {
      follow(
        () => car.group.position,
        (p) => V(p.x + 9, 3.0, p.z + 3),
        () => V(car.group.position.x - 4, 1.2, car.group.position.z),
        3.0,
      );
    }
    await pathDrive(
      [
        [leg.x0, 6.1],
        [leg.x1, 6.1],
      ],
      24,
      { zOff: Z, startV: 22, endV: 22 },
    );
    camFn = null;
    await d.fade(1, 0.6);
  }
  montageOn = false;
  montageHook();
  // back in the city: the same car pulls up outside the apartment building
  showPlace('city');
  setSky('dusk');
  d.setSunScale(0.5);
  d.setFocus(ext.carSpot);
  city.removeVehicles((v) => v.axis === 'x' && Math.abs(v.pos - ext.carSpot.x) < 60);
  park(ext.carSpot.x + 46, 0, ext.carSpot.z, Math.PI);
  cut(ext.carSpot.x + 10, 2.4, ext.carSpot.z + 7.5, ext.carSpot.x - 1, 1.1, ext.carSpot.z + 1.4);
  await d.fade(0, 0.8);
  await pathDrive(
    [
      [ext.carSpot.x + 46, ext.carSpot.z],
      [ext.carSpot.x, ext.carSpot.z],
    ],
    11,
    { zOff: 0, endV: 0 },
  );
  audio.stopEngine();
  car.group.rotation.y = Math.PI;
  d.hud.set({ title: { main: 'Back home', sub: null } });
  await d.wait(1.8);
  d.hud.set({ title: null });
  await d.fade(1, 0.9);
  car.group.visible = false;
  if (!alive()) return;

  // =========================================================================================
  // 8. THE EMAIL FROM KHALIFA UNIVERSITY
  // =========================================================================================
  mark(8, 'email');
  d.hud.set({ step: 8 });
  d.setFocus(null);
  resetActors();
  for (const a of [dudu, bubu]) {
    a.rig.setOutfit('home');
    a.rig.belt.visible = false;
    a.rig.root.removeFromParent();
    scene.add(a.rig.root);
    a.external = false;
  }
  showPlace('home');
  furnishHome();
  home.frontDoor.rotation.y = 0;
  setHomeLook(LOOKS.evening);
  d.setSunScale(0.5);
  setSky('dusk');
  // Bubu's laptop
  const laptop = new THREE.Group();
  laptop.add(box(laptop, -0.17, 0.17, 0, 0.018, -0.12, 0.12, mat(0x8b8e96, 0.4), true, false));
  const lid = box(laptop, -0.17, 0.17, 0.0, 0.24, -0.008, 0.008, mat(0x2b2d33, 0.5), true, false);
  lid.position.set(0, 0.018, -0.12);
  lid.rotation.x = -0.28;
  const screenM = new THREE.MeshStandardMaterial({ color: 0xcfe6ff, emissive: 0x8fb8f0, emissiveIntensity: 0.9, roughness: 0.4 });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.2), screenM);
  scr.position.set(0, 0.14, -0.108);
  scr.rotation.x = -0.28;
  laptop.add(scr);
  scene.add(laptop);
  ownGroup(m, laptop);
  laptop.position.set(608.55, 0.6, -4.0);
  laptop.rotation.y = Math.PI / 2;
  dudu.rig.root.visible = true;
  bubu.rig.root.visible = true;
  bubu.place(607.7, -4.0, 0.44, Math.PI / 2);
  bubu.poseOverride = 'sitChair';
  dudu.place(604.8, -11.1, 0, -Math.PI / 2);
  dudu.poseOverride = 'drinkStand';
  d.setExpr(bubu, 'content');
  d.setExpr(dudu, 'content');
  cut(612.2, 1.6, -1.4, 607.6, 0.95, -4.0);
  await d.fade(0, 1.2);
  // Bubu scrolls through her email
  await shot(611.6, 1.45, -2.4, 608.0, 0.95, -4.0, 2.6);
  bubu.poseOverride = 'type';
  audio.blip();
  await d.wait(1.4);
  d.hud.set({ email: 'inbox' });
  m2cprobe.email.push('inbox');
  audio.pageFlip();
  await d.wait(3.0);
  // she notices an important email
  d.setExpr(bubu, 'surprised');
  audio.chime();
  await d.wait(1.0);
  d.hud.set({ email: 'open' });
  m2cprobe.email.push('open');
  audio.setPlayful(false);
  await d.wait(6.5);
  d.setExpr(bubu, 'excited');
  d.hud.set({ email: null });
  bubu.poseOverride = 'sitCheer';
  await shot(610.6, 1.4, -2.8, 607.7, 1.2, -4.0, 1.4);
  await say(bubu, 'Dudu! Dudu! Come here!', 'excited');
  d.setExpr(dudu, 'surprised');
  dudu.poseOverride = null;
  void goHome(m, dudu, 608.9, -2.4, 1.8);
  await say(dudu, 'What happened?', 'surprised');
  await say(bubu, 'Look at this!', 'excited');
  await d.wait(0.6);
  bubu.poseOverride = 'type';
  // Dudu reads the email over her shoulder
  d.setExpr(dudu, 'content');
  dudu.heading = Math.atan2(607.7 - dudu.x, -4.0 - dudu.z);
  await d.wait(0.8);
  d.hud.set({ email: 'open' });
  m2cprobe.email.push('read');
  await d.wait(6.0);
  d.hud.set({ email: null });
  d.setExpr(dudu, 'surprised');
  await say(dudu, 'Wait... Khalifa University?', 'surprised');
  d.setExpr(bubu, 'excited');
  bubu.poseOverride = 'sitCheer';
  await say(bubu, 'I got selected!', 'excited');
  await say(dudu, 'Really?!', 'surprised');
  await say(bubu, "Yes! We're going to UAE!", 'excited');
  // the big hug, and a gentle kiss on the forehead
  audio.setPlayful(true);
  bubu.poseOverride = null;
  bubu.place(607.7, -4.0, 0, Math.PI / 2);
  await d.tween(0.5, () => undefined);
  const hx = 609.2;
  const hz = -2.9;
  dudu.place(hx, hz, 0, -Math.PI / 2);
  bubu.place(hx + 0.64, hz, 0, Math.PI / 2);
  dudu.poseOverride = 'hugStand';
  bubu.poseOverride = 'leanStand';
  await shot(hx - 1.2, 1.6, hz - 2.4, hx + 0.32, 1.4, hz, 1.8);
  audio.softKiss();
  audio.chime();
  burst(hx + 0.32, 1.9, hz, 8);
  d.setExpr(bubu, 'love');
  d.setExpr(dudu, 'love');
  await d.wait(2.6);
  await say(dudu, "I'm so proud of you!", 'love');
  await say(bubu, 'We did it!', 'love');
  await say(dudu, 'A new chapter is waiting for us.', 'happy');
  await say(bubu, 'Our next adventure!', 'excited');
  burst(hx + 0.32, 1.9, hz, 8);
  await d.wait(1.6);

  // the ending: evening sunlight at the window
  dudu.poseOverride = null;
  bubu.poseOverride = null;
  await d.fade(1, 0.9);
  setHomeLook(LOOKS.evening);
  setSky('dusk');
  laptop.visible = false;
  dudu.place(601.9, -1.9, 0, Math.PI / 2);
  bubu.place(603.0, -1.9, 0, -Math.PI / 2);
  d.setExpr(dudu, 'love');
  d.setExpr(bubu, 'love');
  cut(602.45, 1.45, -3.9, 602.45, 1.25, -1.9);
  await d.fade(0, 1.0);
  await d.wait(1.4);
  void shot(606.6, 2.1, -8.4, 602.5, 1.3, -1.9, 7.0);
  await d.wait(4.2);
  d.hud.set({ title: { main: 'MISSION 2 – SCENE 3 COMPLETE', sub: 'Some journeys take us home. Others take us closer to our dreams.' } });
  await d.wait(4.2);
  d.hud.set({ title: { main: 'OUR DREAMS ARE TAKING US TO UAE.', sub: null } });
  await d.wait(3.8);
  await d.fade(1, 1.6);
  d.hud.set({ title: null, email: null, calendar: null, letterbox: false });
  audio.setPlayful(false);
  audio.setBirds(0);
  if (fog && fog0) setFog(fog0.color, fog0.near, fog0.far);
  unhook();
}
