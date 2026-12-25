import * as THREE from 'three';
import { Actor } from './actors';
import { makeCup, setTea } from './apartment';
import { easeInOut } from './camera';
import { Director } from './director';
import { createCity, City } from './city';
import { createFairyLights, FairyLights } from './fairy';
import { makeEgg, makePasta, makeToast, makeStrawberry } from './food';
import { createGym, Gym } from './gym';
import { runGym, GymState } from './gymplay';
import { createHome2, Home2 } from './home2';
import { runKitchen, KitchenProps } from './kitchenplay';
import { goHome, M2, V, both, ownGroup, smooth } from './m2ctx';
import { BIKE, BikeRunner, createMotorcycle, Motorcycle } from './motorcycle';
import { Nav } from './nav';
import { makeBag, RIDER } from './scene4';
import { LOOKS, Look, mixLook } from './timeofday';
import { box, mat, rbox, World } from './world';

export interface Mission2Ctx {
  d: Director;
  scene: THREE.Scene;
  nav: Nav;
  world: World;
  /** The 2BHK built by Mission 1 - Scene 4, or null when Mission 2 is started straight from the menu. */
  home: Home2 | null;
  onHome(h: Home2): void;
  own: <T extends { dispose(): void }>(x: T) => T;
}

/** Handles the tests use to look inside a running Mission 2. */
export const m2probe: {
  home: Home2 | null;
  gym: Gym | null;
  gymState: GymState | null;
  kitchen: KitchenProps | null;
  city: City | null;
  bike: Motorcycle | null;
  runner: BikeRunner | null;
  fairy: FairyLights | null;
  seq: number;
  log: string[];
} = { home: null, gym: null, gymState: null, kitchen: null, city: null, bike: null, runner: null, fairy: null, seq: 0, log: [] };

/** Bed geometry of the main bedroom (mattress top 0.43, head of the bed to the east). */
const BED = {
  mattressTop: 0.43,
  sitZ: -4.0,
  standZ: -2.85,
  lie: { x: 633.45, duduZ: -5.3, bubuZ: -4.4 },
  duduSitX: 632.75,
  bubuSitX: 634.3,
  duduKissX: 633.05,
};

/** Seat heights / positions in the 2BHK dining area and sofa. */
const DINE = {
  seatTop: 0.46,
  x: 612.5,
  duduZ: -13.9,
  bubuZ: -16.1,
};

const ROOMS: Array<[number, number, number, number]> = [
  [590.15, 599.4, -5.3, -1.7],
  [600.4, 617.6, -19.6, 3.3],
  [618.7, 635.6, -9.6, -0.5],
  [618.7, 635.6, -19.6, -10.4],
];
const roomOf = (x: number, z: number): [number, number, number, number] =>
  ROOMS.find((r) => x >= r[0] - 0.4 && x <= r[1] + 0.4 && z >= r[2] - 0.4 && z <= r[3] + 0.4) ?? ROOMS[1] ?? [600, 617, -19, 3];

const angDiff = (to: number, from: number): number => {
  let dd = to - from;
  while (dd > Math.PI) dd -= Math.PI * 2;
  while (dd < -Math.PI) dd += Math.PI * 2;
  return dd;
};

/** A duffel for the gym. */
function makeGymBag(): THREE.Group {
  const g = new THREE.Group();
  rbox(g, 0.42, 0.22, 0.2, 0, 0.11, 0, mat(0xd9708f, 0.7), 0.07);
  rbox(g, 0.3, 0.04, 0.22, 0, 0.23, 0, mat(0x6a3f55, 0.6), 0.02);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 6, 14, Math.PI), mat(0xe8c77a, 0.5));
  strap.position.set(0, 0.23, 0);
  g.add(strap);
  return g;
}

export async function runMission2(ctx: Mission2Ctx): Promise<void> {
  const { d, scene, nav, world, own } = ctx;
  const { dudu, bubu, audio } = d;
  const alive = () => d.isAlive();
  m2probe.log.length = 0;
  const mark = (n: number, what: string): void => {
    m2probe.seq = n;
    m2probe.log.push(`${n}:${what}`);
  };

  // ---------- the home (built by Scene 4, or created here when Mission 2 starts from the menu) ----------
  const home: Home2 = ctx.home ?? own(createHome2(scene, nav));
  ctx.onHome(home);
  m2probe.home = home;
  const m: M2 = { d, scene, nav, world, home, own, alive };
  home.group.visible = true;
  for (const l of home.lights) l.visible = true;
  for (const [k, g] of Object.entries(home.sets) as Array<[string, THREE.Group]>) {
    g.visible = k !== 'boxes';
    g.scale.set(1, 1, 1);
  }
  for (const it of home.decor) {
    it.obj.visible = true;
    it.obj.scale.set(1, 1, 1);
  }
  home.frontDoor.rotation.y = 0;
  home.enableDaylight(true);
  const setHomeLook = (l: Look): void => {
    home.setLook(l);
    d.setAmbient(l.hemi);
    fairy.setLevel(Math.min(1, l.fairy * 1.0));
  };
  const fairy = own(createFairyLights());
  scene.add(fairy.group);
  m2probe.fairy = fairy;
  const sunBase = world.sun.color.getHex();

  // the gym is built far away and kept hidden until the commute
  const gym = own(createGym(scene, nav));
  gym.group.visible = false;
  m2probe.gym = gym;

  dudu.rig.setBackpack(false);
  bubu.rig.setBackpack(false);
  dudu.rig.setOutfit('home');
  bubu.rig.setOutfit('home');

  // ---------- live camera that follows the couple, kept inside the room they are in ----------
  const trk = { on: false, back: 4, side: 1, h: 1.9, ahead: 1.2, x: 0, y: 0, z: 0, init: false, ch: 0, cx: 0, cz: 0, cinit: false };
  const track = (back: number, side: number, h: number, ahead = 1.2): void => {
    trk.on = true;
    trk.back = back;
    trk.side = side;
    trk.h = h;
    trk.ahead = ahead;
    trk.init = false;
  };
  const untrack = (): void => {
    trk.on = false;
  };
  const unhook = d.onFrame((dt) => {
    // the two never walk through each other
    if (!dudu.external && !bubu.external && Math.abs(bubu.y - dudu.y) < 0.3 && bubu.rig.root.visible && !bubu.poseOverride && !dudu.poseOverride) {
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
    fairy.update(performance.now() / 1000);
    if (!trk.on) return;
    const tx = (dudu.x + bubu.x) / 2;
    const tz = (dudu.z + bubu.z) / 2;
    if (!trk.cinit || Math.hypot(tx - trk.cx, tz - trk.cz) > 3) {
      trk.cinit = true;
      trk.ch = dudu.heading;
      trk.cx = tx;
      trk.cz = tz;
    } else {
      const k = Math.min(1, dt * 2.2);
      trk.ch += angDiff(dudu.heading, trk.ch) * k;
      trk.cx += (tx - trk.cx) * Math.min(1, dt * 6);
      trk.cz += (tz - trk.cz) * Math.min(1, dt * 6);
    }
    const fx = Math.sin(trk.ch);
    const fz = Math.cos(trk.ch);
    const room = roomOf(trk.cx, trk.cz);
    const px = Math.min(room[1], Math.max(room[0], trk.cx - fx * trk.back - fz * trk.side));
    const pz = Math.min(room[3], Math.max(room[2], trk.cz - fz * trk.back + fx * trk.side));
    const py = Math.hypot(px - trk.cx, pz - trk.cz) < 2.6 ? Math.max(trk.h, 2.6) : trk.h;
    if (!trk.init) {
      // glide in from the current camera when it is close; hard-snap only when it is far away
      const c0 = d.cameraPos();
      const near = Math.hypot(px - c0.x, pz - c0.z) < 16;
      trk.init = true;
      trk.x = near ? c0.x : px;
      trk.y = near ? c0.y : py;
      trk.z = near ? c0.z : pz;
    }
    if (Math.hypot(px - trk.x, pz - trk.z) > 16) {
      trk.x = px;
      trk.y = py;
      trk.z = pz;
    } else {
      const k = 1 - Math.exp(-3.2 * Math.min(dt, 0.1));
      trk.x += (px - trk.x) * k;
      trk.y += (py - trk.y) * k;
      trk.z += (pz - trk.z) * k;
    }
    d.camSet(V(trk.x, trk.y, trk.z), V(trk.cx + fx * trk.ahead, 1.1, trk.cz + fz * trk.ahead));
  });

  const burst = (x: number, y: number, z: number, n: number): void => d.fx.burst(V(x, y, z), n);
  const shot = (px: number, py: number, pz: number, lx: number, ly: number, lz: number, dur: number): Promise<void> => {
    untrack();
    return d.camMove(V(px, py, pz), V(lx, ly, lz), dur);
  };
  const cut = (px: number, py: number, pz: number, lx: number, ly: number, lz: number): void => {
    untrack();
    d.camSet(V(px, py, pz), V(lx, ly, lz));
  };
  const lookAtEachOther = (on: boolean): void => {
    dudu.lookAt = on ? V(bubu.x, 1.1, bubu.z) : null;
    bubu.lookAt = on ? V(dudu.x, 1.1, dudu.z) : null;
  };
  const rise = async (a: Actor, x: number, z: number, heading: number, dur: number): Promise<void> => {
    const x0 = a.x;
    const z0 = a.z;
    const y0 = a.y;
    const h0 = a.heading;
    const dh = angDiff(heading, h0);
    await d.tween(dur, (u) => {
      const e = smooth(u);
      a.x = x0 + (x - x0) * e;
      a.z = z0 + (z - z0) * e;
      a.y = y0 * (1 - e);
      a.heading = h0 + dh * e;
    });
    a.y = 0;
  };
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
  const showHome = (on: boolean): void => {
    home.group.visible = on;
    fairy.group.visible = on && fairy.group.visible;
    for (const l of home.lights) l.visible = on;
  };
  const showGym = (on: boolean): void => {
    gym.group.visible = on;
    for (const l of gym.lights) l.visible = on;
  };

  const gymBag = makeGymBag();
  gymBag.position.set(629.3, 0, -2.3);
  scene.add(gymBag);
  ownGroup(m, gymBag);
  const officeBag = makeBag();

  try {
    // =====================================================================================
    // 1. MORNING WAKE-UP (cinematic, in the 2BHK)
    // =====================================================================================
    mark(1, 'wake-up');
    d.hud.set({ step: 1, mission: 'MISSION 2 – OUR EVERYDAY ROUTINE', letterbox: true, hud: false });
    resetActors();
    setHomeLook(mixLook(LOOKS.night, LOOKS.morning, 0.0));
    audio.setNight(0.6);
    audio.setBirds(0);
    dudu.place(BED.lie.x, BED.lie.duduZ, BED.mattressTop, -Math.PI / 2);
    bubu.place(BED.lie.x, BED.lie.bubuZ, BED.mattressTop, -Math.PI / 2);
    dudu.poseOverride = 'sleep';
    bubu.poseOverride = 'sleep';
    dudu.rig.settle('sleep');
    bubu.rig.settle('sleep');
    d.setExpr(dudu, 'content');
    d.setExpr(bubu, 'content');
    cut(627.6, 2.2, -1.9, 633.4, 0.8, -4.9);
    void d.fade(0, 1.6);
    void d.camMove(V(629.4, 1.9, -1.9), V(633.4, 0.75, -4.9), 9.0);
    await d.tween(7.0, (u) => {
      setHomeLook(mixLook(LOOKS.night, LOOKS.morning, easeInOut(u)));
      audio.setNight(0.6 * (1 - u));
      audio.setBirds(0.8 * u);
    });
    if (!alive()) return;
    // Bubu wakes first and gets up on her side of the bed
    d.setExpr(bubu, 'happy');
    audio.rustle();
    bubu.poseOverride = 'stretch';
    await rise(bubu, 632.8, BED.standZ, Math.PI, 1.5);
    bubu.lookAt = V(dudu.x, 0.9, dudu.z);
    void d.camMove(V(628.6, 1.95, -7.4), V(633.1, 0.95, -4.5), 3.0);
    await d.wait(2.0);
    bubu.poseOverride = null;
    d.setExpr(dudu, 'happy');
    await d.say(bubu, 'Good morning! Ready for the gym?', 'happy');
    // Dudu gets up on the other side
    dudu.poseOverride = 'stretch';
    await rise(dudu, 632.8, -6.6, 0, 1.5);
    await d.wait(1.2);
    dudu.poseOverride = null;
    d.setExpr(dudu, 'excited');
    await d.say(dudu, "Of course. Let's get moving!", 'excited');
    bubu.lookAt = null;
    await d.say(bubu, "Let's see who works out harder today!", 'excited');
    bubu.poseOverride = 'cheer';
    await d.say(dudu, 'Challenge accepted!', 'excited');
    bubu.poseOverride = null;
    burst(632.8, 1.9, -4.8, 5);

    // getting ready at the wardrobe: gym clothes on
    const wardrobeShot = shot(629.2, 1.7, -5.8, 626.8, 1.15, -1.0, 2.0);
    await both(goHome(m, dudu, 625.9, -1.75, 2.0), goHome(m, bubu, 627.7, -1.75, 2.0));
    await wardrobeShot;
    dudu.heading = 0;
    bubu.heading = 0;
    dudu.poseOverride = 'reach';
    bubu.poseOverride = 'reach';
    audio.rustle();
    await d.wait(1.0);
    dudu.rig.setOutfit('gym');
    bubu.rig.setOutfit('gym');
    burst(626.8, 1.8, -1.8, 6);
    d.setExpr(dudu, 'happy');
    d.setExpr(bubu, 'happy');
    dudu.poseOverride = null;
    bubu.poseOverride = null;
    await d.wait(0.9);
    // Dudu shoulders his backpack, Bubu picks up her gym bag
    dudu.rig.setBackpack(true);
    audio.rustle();
    await bubu.walkTo(629.3, -1.5, 1.8);
    bubu.heading = Math.PI;
    bubu.poseOverride = 'reach';
    await d.wait(0.7);
    gymBag.removeFromParent();
    bubu.rig.root.add(gymBag);
    gymBag.position.set(0.32, 0.5, 0.06);
    bubu.poseOverride = null;
    d.setExpr(bubu, 'excited');
    audio.rustle();
    await d.wait(0.5);
    if (!alive()) return;

    // out through the living room and the front door
    track(4.2, 1.2, 1.9);
    void goHome(m, dudu, 598.2, -3.2, 2.0);
    await goHome(m, bubu, 598.8, -4.0, 2.0);
    dudu.lookAt = V(596.1, 1.2, -3.4);
    await d.wait(0.2);
    dudu.poseOverride = 'openDoor';
    audio.doorOpen();
    await d.tween(1.1, (u) => (home.frontDoor.rotation.y = -1.5 * easeInOut(u)));
    dudu.poseOverride = null;
    dudu.lookAt = null;
    void goHome(m, bubu, 591.6, -3.9, 2.0);
    await goHome(m, dudu, 591.0, -3.2, 2.0);
    void d.fade(1, 1.2);
    await d.wait(1.3);
    if (!alive()) return;

    // =====================================================================================
    // 2. THE GYM (interactive)
    // =====================================================================================
    mark(2, 'gym');
    untrack();
    resetActors();
    showHome(false);
    fairy.group.visible = false;
    showGym(true);
    gym.setLook(LOOKS.morning);
    d.setAmbient(0.95);
    audio.setBirds(0);
    audio.setNight(0);
    d.hud.set({ step: 2, title: { main: 'FITZONE GYM', sub: 'Time to work out – together' } });
    dudu.place(894.4, -6.5, 0, Math.PI / 2);
    bubu.place(893.4, -5.5, 0, Math.PI / 2);
    bubu.rig.root.add(gymBag);
    gymBag.position.set(0.32, 0.5, 0.06);
    cut(906.6, 1.8, -9.3, 900.6, 1.3, -6.0);
    await d.fade(0, 1.2);
    d.hud.set({ title: null });
    void d.camMove(V(905.6, 1.7, -8.4), V(901.2, 1.2, -5.9), 4.4);
    gym.setDoorOpen(0);
    audio.doorOpen();
    void d.tween(1.0, (u) => gym.setDoorOpen(easeInOut(u)));
    void dudu.walkTo(904.2, -6.4, 1.8);
    await bubu.walkTo(903.9, -5.2, 1.8);
    await d.wait(0.5);
    gym.setDoorOpen(1);
    void d.tween(1.0, (u) => gym.setDoorOpen(1 - easeInOut(u)));
    gymBag.removeFromParent();
    // she leaves her bag by the entrance
    gymBag.position.set(901.8, 0.0, -3.4);
    scene.add(gymBag);
    audio.rustle();
    dudu.heading = Math.PI / 2;
    dudu.rig.setBackpack(false);
    d.hud.set({ letterbox: false, mission: 'MISSION 2 – OUR EVERYDAY ROUTINE' });
    await d.camFollow(1.2);
    d.setBeaconSink((p) => gym.setBeacon(p));
    const gs = await runGym(m, gym);
    gym.setBeacon(null);
    d.setBeaconSink(null);
    m2probe.gymState = gs;
    if (!alive()) return;
    // WORKOUT COMPLETE!
    audio.chime();
    d.hud.set({ title: { main: 'WORKOUT COMPLETE!', sub: null }, hud: false, letterbox: true });
    d.setExpr(dudu, 'happy');
    d.setExpr(bubu, 'happy');
    burst(dudu.x, 2.0, dudu.z, 8);
    await d.wait(3.2);
    d.hud.set({ title: null });
    void d.fade(1, 1.2);
    await d.wait(1.3);
    if (!alive()) return;

    // =====================================================================================
    // 3. BACK HOME AND BREAKFAST (interactive)
    // =====================================================================================
    mark(3, 'breakfast');
    resetActors();
    showGym(false);
    showHome(true);
    fairy.group.visible = false;
    gymBag.removeFromParent();
    dudu.rig.setOutfit('home');
    bubu.rig.setOutfit('home');
    dudu.rig.setBackpack(false);
    bubu.rig.setBackpack(false);
    setHomeLook(LOOKS.day);
    audio.setBirds(0.4);
    home.frontDoor.rotation.y = -1.5;
    dudu.place(591.2, -3.2, 0, Math.PI / 2);
    bubu.place(590.2, -4.0, 0, Math.PI / 2);
    d.hud.set({ step: 3, title: null });
    cut(606.0, 1.9, -1.4, 597.0, 1.2, -3.5);
    void d.fade(0, 1.2);
    track(4.4, 0.6, 2.0);
    void goHome(m, dudu, 604.0, -3.4, 1.9);
    await goHome(m, bubu, 603.2, -4.3, 1.9);
    lookAtEachOther(true);
    await d.say(bubu, "I'll go freshen up.", 'happy');
    await d.say(dudu, 'Take your time.', 'happy');
    lookAtEachOther(false);
    // Bubu goes to the bedroom, Dudu to the kitchen
    void goHome(m, bubu, 626.0, -5.9, 1.9).then(() => {
      bubu.rig.root.visible = false;
    });
    await goHome(m, dudu, 603.0, -12.0, 1.9);
    untrack();
    d.hud.set({ letterbox: false, hud: true });
    await d.camFollow(1.0);
    d.setBeaconSink((p) => home.setBeacon(p));
    const kit = await runKitchen(m);
    home.setBeacon(null);
    d.setBeaconSink(null);
    m2probe.kitchen = kit;
    if (!alive()) return;

    // Bubu returns to a table that is already set
    d.hud.set({ hud: false, letterbox: true, controls: false });
    d.endControl();
    d.setGuide(null);
    dudu.heading = Math.PI;
    bubu.place(619.4, -5.6, 0, Math.PI / 2);
    bubu.rig.root.visible = true;
    d.setExpr(bubu, 'happy');
    track(4.0, 1.4, 1.9);
    void goHome(m, bubu, 611.2, -13.1, 1.7);
    await goHome(m, dudu, 613.5, -13.0, 1.7);
    dudu.heading = Math.PI / 2 + 0.3;
    await d.wait(0.6);
    untrack();
    await shot(609.6, 1.7, -10.8, 612.4, 1.15, -13.5, 1.6);
    lookAtEachOther(true);
    audio.chime();
    await d.say(bubu, 'You already prepared breakfast?', 'surprised');
    await d.say(dudu, 'I wanted you to have something nice after the workout.', 'love');
    burst(612.4, 2.0, -13.3, 5);
    await d.say(bubu, 'You are the sweetest!', 'love');
    await d.say(dudu, 'Only for you.', 'love');
    lookAtEachOther(false);

    // sitting down to eat together
    const sit = async (a: Actor, x: number, z: number, heading: number): Promise<void> => {
      a.heading = heading;
      a.poseOverride = 'sitChair';
      audio.chairScrape();
      const z0 = a.z;
      const x0 = a.x;
      await d.tween(0.8, (u) => {
        const e = smooth(u);
        a.x = x0 + (x - x0) * e;
        a.z = z0 + (z - z0) * e;
        a.y = DINE.seatTop * e;
      });
    };
    void goHome(m, bubu, DINE.x, DINE.bubuZ - 0.9, 1.7).then(() => sit(bubu, DINE.x, DINE.bubuZ, 0));
    await goHome(m, dudu, DINE.x, DINE.duduZ + 0.9, 1.7);
    await sit(dudu, DINE.x, DINE.duduZ, Math.PI);
    await d.wait(0.6);
    const cups = [makeCup(true), makeCup(true)];
    for (const [i, a] of [dudu, bubu].entries()) {
      const c = cups[i];
      if (!c) continue;
      c.scale.setScalar(1 / a.rig.spec.scale);
      c.position.set(0, 0, 0.04);
      a.rig.carry.add(c);
    }
    // close-ups: Bubu, Dudu, then both
    const eatBeat = async (modeA: 'eat' | 'drink', secs: number): Promise<void> => {
      dudu.poseOverride = modeA;
      bubu.poseOverride = modeA;
      await d.wait(secs);
    };
    await shot(611.2, 1.35, -14.9, 612.6, 1.05, -16.1, 1.6);
    d.setExpr(bubu, 'happy');
    d.setExpr(dudu, 'happy');
    await eatBeat('eat', 3.2);
    audio.clink();
    await shot(613.9, 1.3, -16.7, 612.5, 1.1, -13.9, 2.0);
    await eatBeat('drink', 2.4);
    d.setExpr(bubu, 'love');
    await d.say(bubu, 'These eggs are perfect!', 'happy');
    await d.say(dudu, 'Secret recipe.', 'shy');
    audio.giggle();
    await shot(610.4, 1.6, -15.0, 612.5, 1.05, -15.0, 2.2);
    await eatBeat('eat', 2.6);
    burst(612.5, 1.7, -15.0, 6);
    await eatBeat('drink', 2.0);
    for (const c of cups) c.removeFromParent();
    dudu.poseOverride = 'sitChair';
    bubu.poseOverride = 'sitChair';
    await d.wait(0.8);
    void d.fade(1, 1.2);
    await d.wait(1.3);
    if (!alive()) return;

    // =====================================================================================
    // 4. DROPPING BUBU AT THE OFFICE (cinematic motorcycle ride)
    // =====================================================================================
    mark(4, 'commute');
    d.hud.set({ step: 4 });
    // clear the table, they stand up
    for (const g of kit.table.children) g.visible = false;
    kit.group.visible = false;
    resetActors();
    d.hud.set({ letterbox: true });
    dudu.rig.setOutfit('home');
    bubu.rig.setOutfit('home');
    // Bubu gets ready: office bag by the front door; Dudu heads out for the bike
    dudu.place(600.6, -2.4, 0, Math.PI);
    bubu.place(603.6, -2.8, 0, Math.PI);
    d.setExpr(dudu, 'content');
    d.setExpr(bubu, 'happy');
    const officeStandIn = officeBag;
    officeStandIn.position.set(603.6, 0.0, -2.2);
    scene.add(officeStandIn);
    ownGroup(m, officeStandIn);
    setHomeLook(LOOKS.morning);
    cut(608.2, 1.8, -0.6, 602.4, 1.0, -3.3);
    void d.fade(0, 1.1);
    await d.wait(0.5);
    await bubu.walkTo(603.6, -2.2, 1.6);
    bubu.poseOverride = 'reach';
    await d.wait(0.7);
    officeStandIn.removeFromParent();
    officeStandIn.position.set(0.32, 0.5, 0.06);
    bubu.rig.root.add(officeStandIn);
    bubu.poseOverride = null;
    audio.rustle();
    d.setExpr(bubu, 'excited');
    track(4.2, 1.2, 1.9);
    void goHome(m, dudu, 598.2, -3.4, 2.0);
    await goHome(m, bubu, 598.8, -4.0, 2.0);
    void d.fade(1, 1.0);
    await d.wait(1.1);
    if (!alive()) return;

    untrack();
    showHome(false);
    fairy.group.visible = false;
    const city = own(createCity(scene));
    const bike = own(createMotorcycle());
    scene.add(bike.group);
    const runner = new BikeRunner(bike, city.route);
    m2probe.city = city;
    m2probe.bike = bike;
    m2probe.runner = runner;
    let riding = false;
    const hookCity = d.onFrame((dt, t) => {
      city.update(dt, t);
      if (riding) {
        runner.update(dt);
        for (const a of [dudu, bubu]) {
          a.x = runner.pos.x;
          a.z = runner.pos.z;
          a.y = 0;
        }
        d.setFocus(runner.pos);
        audio.setEngine(Math.min(1, runner.v / 10), 0.5);
      }
    });
    world.setSkyLook([0.45, 0.68, 1.0], [0.8, 0.9, 1.0], [1.0, 0.92, 0.82]);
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
    runner.update(0.001);
    const p0 = runner.pos.clone();
    // the bike is parked at the kerb: Dudu gets it ready, Bubu climbs on behind him
    dudu.place(p0.x - 0.2, p0.z + 1.3, 0, Math.PI);
    bubu.place(p0.x - 1.4, p0.z + 1.6, 0, Math.PI / 2);
    officeBag.removeFromParent();
    bubu.rig.root.add(officeBag);
    officeBag.position.set(0.32, 0.5, 0.06);
    audio.setCity(0.6);
    d.setFocus(p0);
    cut(p0.x - 3.6, 1.6, p0.z + 3.6, p0.x - 0.4, 0.9, p0.z + 0.6);
    await d.fade(0, 1.0);
    dudu.poseOverride = 'reach';
    audio.rustle();
    await d.wait(1.0);
    audio.setEngine(0.2, 0.4);
    dudu.poseOverride = null;
    await d.say(dudu, 'Bike is ready. Hop on!', 'happy');
    mount(dudu, BIKE.duduX, 'rideFront');
    await d.wait(0.5);
    mount(bubu, BIKE.bubuX, 'ridePillion');
    officeBag.removeFromParent();
    officeBag.position.set(0, 0.12, 0);
    bike.rack.add(officeBag);
    officeBag.rotation.set(0, 0, 0);
    d.setExpr(dudu, 'happy');
    d.setExpr(bubu, 'happy');
    riding = true;
    runner.update(0.001);

    const pr = runner.pos;
    const fw = runner.forward;
    const live = (fn: (o: { pos: THREE.Vector3; look: THREE.Vector3 }) => void): void => {
      liveShot = fn;
    };
    let liveShot: ((o: { pos: THREE.Vector3; look: THREE.Vector3 }) => void) | null = null;
    const o2 = { pos: V(0, 0, 0), look: V(0, 0, 0) };
    const sm = { x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0, init: false };
    const hookShot = d.onFrame((dt) => {
      if (!liveShot) return;
      liveShot(o2);
      if (!sm.init) {
        sm.init = true;
        // start from the camera as it is now, so the first live shot glides in instead of snapping
        const c0 = d.cameraPos();
        const l0 = d.cameraLook();
        sm.x = c0.x;
        sm.y = c0.y;
        sm.z = c0.z;
        sm.lx = l0.x;
        sm.ly = l0.y;
        sm.lz = l0.z;
      } else {
        const k = 1 - Math.exp(-2.6 * Math.min(dt, 0.1));
        sm.x += (o2.pos.x - sm.x) * k;
        sm.y += (o2.pos.y - sm.y) * k;
        sm.z += (o2.pos.z - sm.z) * k;
        sm.lx += (o2.look.x - sm.lx) * k;
        sm.ly += (o2.look.y - sm.ly) * k;
        sm.lz += (o2.look.z - sm.lz) * k;
      }
      d.camSet(V(sm.x, sm.y, sm.z), V(sm.lx, sm.ly, sm.lz));
    });
    const shotRear = (): void => live((o) => (o.pos.set(pr.x - fw.x * 4.4, 1.7, pr.z - fw.z * 4.4 + 0.5), o.look.set(pr.x + fw.x * 4, 1.0, pr.z + fw.z * 4)));
    const shotHigh = (): void => live((o) => (o.pos.set(pr.x - fw.x * 13 + 4, 8.5, pr.z - fw.z * 13 + 10), o.look.set(pr.x + fw.x * 6, 0.8, pr.z + fw.z * 6)));
    const shotSide = (): void => live((o) => (o.pos.set(pr.x + 0.8, 1.1, 800.3), o.look.set(pr.x + 0.4, 1.0, pr.z)));
    const shotFront = (): void => live((o) => (o.pos.set(pr.x + fw.x * 4.6 - fw.z * 0.4, 1.35, pr.z + fw.z * 4.6 + fw.x * 0.4), o.look.set(pr.x, 1.05, pr.z)));
    const shotClose = (): void => live((o) => (o.pos.set(pr.x + fw.x * 2.1 + 1.3, 1.35, pr.z + fw.z * 2.1 + 0.9), o.look.set(pr.x - fw.x * 0.35, 1.2, pr.z - fw.z * 0.35)));
    live((o) => (o.pos.set(pr.x + 15, 4.2, 800 - 9.5), o.look.set(pr.x, 1.0, pr.z)));
    await d.wait(0.9);
    city.holdRed(0, true);
    d.audio.horn();
    await runner.goTo(14, 9, false);
    shotSide();
    await runner.goTo(52, 9, false);
    shotRear();
    await runner.goTo(city.stopLineS[0] - 14, 9, false);
    shotHigh();
    d.audio.horn();
    await runner.goTo(city.stopLineS[0], 9, true);
    audio.setEngine(0.05, 0.4);
    shotClose();
    await d.wait(1.6);
    city.holdRed(0, false);
    let guard = 0;
    while (city.signal(0) !== 'green' && guard++ < 160 && alive()) await d.wait(0.25);
    shotFront();
    await runner.goTo(city.stopLineS[0] + 40, 9.5, false);
    shotRear();
    await runner.goTo(city.stopLineS[1] - 10, 9, false);
    if (city.signal(1) !== 'green') {
      await runner.goTo(city.stopLineS[1], 9, true);
      shotClose();
      guard = 0;
      while (city.signal(1) !== 'green' && guard++ < 160 && alive()) await d.wait(0.25);
    }
    shotSide();
    await runner.goTo(city.stopLineS[1] + 36, 9.5, false);
    shotHigh();
    await runner.goTo(city.parkS - 38, 9, false);
    shotFront();
    if (!alive()) return;

    // drop-off at the GT campus
    await runner.goTo(city.parkS, 7.5, true);
    audio.stopEngine();
    const park = V(runner.pos.x, 0, runner.pos.z);
    live((o) => (o.pos.set(park.x - 3.4, 1.5, park.z - 2.6), o.look.set(park.x, 1.15, park.z + 0.4)));
    await d.wait(1.2);
    riding = false;
    dismount(bubu, park.x - 0.95, park.z + 0.55, Math.PI / 2);
    bubu.rig.settle('idle');
    officeBag.removeFromParent();
    officeBag.position.set(0.32, 0.5, 0.06);
    bubu.rig.root.add(officeBag);
    audio.rustle();
    dudu.x = park.x;
    dudu.z = park.z;
    audio.setCity(0.45);
    bubu.lookAt = V(park.x, 1.0, park.z);
    await d.say(bubu, 'Thank you for the ride!', 'happy');
    await d.say(dudu, 'Have a great day at work.', 'love');
    burst(park.x - 0.5, 1.9, park.z, 4);
    bubu.lookAt = null;
    bubu.poseOverride = 'wave';
    await d.wait(1.3);
    bubu.poseOverride = null;
    city.campus.setDoorsOpen(true);
    audio.whoosh();
    live((o) => (o.pos.set(park.x + 1.7, 1.75, park.z + 3.0), o.look.set(park.x - 0.3, 1.25, park.z - 6)));
    dudu.rig.setHeadTurn(0.9);
    const doorPos = city.campus.door;
    void bubu.walkTo(doorPos.x, park.z - 6, 1.7).then(() => bubu.walkTo(doorPos.x, doorPos.z + 2.0, 1.7)).then(() => bubu.walkTo(doorPos.x, doorPos.z - 4, 1.7));
    await d.wait(5.5);
    d.setExpr(dudu, 'content');
    await d.wait(2.2);
    city.campus.setDoorsOpen(false);
    dudu.rig.setHeadTurn(0);
    bubu.rig.root.visible = false;
    // Dudu rides away
    mount(dudu, BIKE.duduX, 'rideFront');
    riding = true;
    live((o) => (o.pos.set(pr.x - fw.x * 4.6 + 0.6, 1.5, pr.z - fw.z * 4.6 + 1.0), o.look.set(pr.x + fw.x * 2, 1.0, pr.z + fw.z * 2)));
    audio.setEngine(0.3, 0.5);
    await runner.goTo(Math.min(city.parkS + 24, city.routeLength - 2), 6, false);
    void d.fade(1, 1.2);
    await d.wait(1.3);
    riding = false;
    hookShot();
    hookCity();
    audio.stopEngine();
    audio.setCity(0);
    d.setFocus(null);
    d.setSunScale(1);
    world.sun.color.setHex(sunBase);
    dismount(dudu, 600, -3, 0);
    city.group.visible = false;
    bike.group.visible = false;
    if (!alive()) return;

    // =====================================================================================
    // 5. EVENING RETURN HOME (cinematic)
    // =====================================================================================
    mark(5, 'evening');
    d.hud.set({ step: 5 });
    resetActors();
    showHome(true);
    fairy.group.visible = true;
    home.frontDoor.rotation.y = 0;
    for (const g of kit.table.children) g.visible = false;
    setHomeLook(LOOKS.day);
    d.hud.set({ title: { main: 'LATER THAT DAY…', sub: null } });
    dudu.place(591.0, -3.3, 0, Math.PI / 2);
    bubu.place(590.0, -4.0, 0, Math.PI / 2);
    bubu.rig.root.add(officeBag);
    officeBag.position.set(0.32, 0.5, 0.06);
    dudu.rig.setBackpack(true);
    // afternoon turns to evening in the empty living room
    cut(615.8, 2.2, -0.8, 606.0, 1.4, -6.5);
    d.setAmbient(LOOKS.day.hemi);
    await d.fade(0, 1.2);
    void d.camMove(V(612.6, 2.1, -1.6), V(605.5, 1.3, -7.0), 7.5);
    audio.setBirds(0.3);
    await d.tween(7.5, (u) => {
      setHomeLook(mixLook(LOOKS.day, LOOKS.evening, easeInOut(u)));
      audio.setBirds(0.3 * (1 - u));
    });
    d.hud.set({ title: null });
    // keys in the lock; Dudu opens the door and they come in
    audio.knock();
    await d.wait(0.6);
    audio.doorOpen();
    await d.tween(1.1, (u) => (home.frontDoor.rotation.y = -1.5 * easeInOut(u)));
    void d.camMove(V(606.4, 1.75, -1.6), V(598.0, 1.2, -3.5), 1.8);
    void goHome(m, dudu, 602.6, -3.5, 1.7);
    await goHome(m, bubu, 601.6, -4.3, 1.7);
    d.setExpr(bubu, 'happy');
    // put belongings away: bags go on the sofa
    untrack();
    await shot(613.4, 1.9, -1.2, 608.2, 0.8, -4.0, 1.6);
    void goHome(m, dudu, 606.0, -2.0, 1.8);
    await goHome(m, bubu, 606.0, -5.8, 1.8);
    dudu.heading = Math.PI / 2;
    bubu.heading = Math.PI / 2;
    dudu.poseOverride = 'reach';
    bubu.poseOverride = 'reach';
    await d.wait(0.6);
    dudu.rig.setBackpack(false);
    officeBag.removeFromParent();
    officeBag.position.set(607.9, 0.52, -5.2);
    scene.add(officeBag);
    const duduPack = makeBag();
    duduPack.position.set(607.9, 0.5, -2.7);
    scene.add(duduPack);
    ownGroup(m, duduPack);
    audio.plate();
    await d.wait(0.5);
    dudu.poseOverride = null;
    bubu.poseOverride = null;
    // a hug hello
    await both(goHome(m, dudu, 604.9, -4.1, 1.6), goHome(m, bubu, 604.1, -4.1, 1.6));
    lookAtEachOther(true);
    void shot(607.8, 1.6, -2.2, 604.6, 1.2, -4.2, 2.2);
    await d.wait(0.6);
    dudu.heading = -Math.PI / 2;
    bubu.heading = Math.PI / 2;
    dudu.x = 604.95;
    bubu.x = 604.2;
    dudu.z = -4.1;
    bubu.z = -4.1;
    dudu.poseOverride = 'hugStand';
    bubu.poseOverride = 'leanStand';
    d.setExpr(dudu, 'love');
    d.setExpr(bubu, 'love');
    audio.chime();
    burst(604.6, 2.1, -4.1, 6);
    await d.wait(1.4);
    await d.say(bubu, "Finally, we're home!", 'happy');
    await d.say(dudu, 'Long day?', 'content');
    await d.say(bubu, "A little. But I'm happy we're together.", 'love');
    await d.say(dudu, "Let's have dinner.", 'happy');
    dudu.poseOverride = null;
    bubu.poseOverride = null;
    lookAtEachOther(false);
    // relax on the sofa for a moment
    await both(goHome(m, dudu, 606.3, -4.4, 1.4), goHome(m, bubu, 606.3, -3.2, 1.4));
    void d.fade(1, 1.4);
    await d.wait(1.5);
    if (!alive()) return;

    // =====================================================================================
    // 6. DINNER (cinematic)
    // =====================================================================================
    mark(6, 'dinner');
    d.hud.set({ step: 6 });
    resetActors();
    officeBag.removeFromParent();
    duduPack.visible = false;
    setHomeLook(mixLook(LOOKS.evening, LOOKS.night, 0.45));
    fairy.setLevel(0.5);
    // the table is set for dinner
    kit.group.visible = true;
    for (const g of kit.table.children) g.visible = false;
    const dinnerItems: THREE.Group[] = [];
    for (const z of [-14.55, -15.45]) {
      const plate = kit.table.children.find((c) => Math.abs(c.position.z - z) < 0.01 && Math.abs(c.position.x - 612.5) < 0.01);
      if (plate) {
        plate.visible = true;
        for (const ch of [...plate.children]) if (ch.children.length >= 0) ch.visible = ch.position.y < 0.02;
        const pasta = makePasta();
        pasta.position.set(0, 0.02, 0);
        plate.add(pasta);
        dinnerItems.push(pasta);
      }
    }
    for (const c of kit.table.children) {
      if (c.position.x > 613 && c.position.x < 613.6 && c.position.z < -14 && c.position.z > -16) c.visible = true;
    }
    const candle = new THREE.Group();
    rbox(candle, 0.05, 0.14, 0.05, 0, 0.07, 0, mat(0xfff3e0, 0.6), 0.02);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd36b }));
    flame.position.y = 0.16;
    flame.scale.set(0.8, 1.5, 0.8);
    candle.add(flame);
    candle.position.set(613.4, 0.8, -15.0);
    scene.add(candle);
    ownGroup(m, candle);
    dudu.place(DINE.x, DINE.duduZ, DINE.seatTop, Math.PI);
    bubu.place(DINE.x, DINE.bubuZ, DINE.seatTop, 0);
    dudu.poseOverride = 'sitChair';
    bubu.poseOverride = 'sitChair';
    dudu.rig.settle('sitChair');
    bubu.rig.settle('sitChair');
    d.setExpr(dudu, 'happy');
    d.setExpr(bubu, 'happy');
    audio.setBirds(0);
    audio.setNight(0.5);
    cut(610.2, 1.6, -11.8, 613.0, 1.0, -15.0);
    await d.fade(0, 1.2);
    void d.camMove(V(610.6, 1.5, -12.8), V(612.8, 1.0, -15.0), 5.0);
    dudu.poseOverride = 'eat';
    bubu.poseOverride = 'eat';
    await d.wait(2.4);
    audio.clink();
    await d.say(bubu, 'I love our little routine.', 'love');
    await shot(613.6, 1.3, -16.6, 612.5, 1.1, -13.9, 2.0);
    dudu.poseOverride = 'eat';
    await d.say(dudu, 'Me too. Every day with you feels special.', 'love');
    burst(612.5, 1.8, -15.0, 6);
    await shot(611.0, 1.35, -14.9, 612.5, 1.05, -16.1, 2.0);
    bubu.poseOverride = 'eat';
    audio.giggle();
    await d.wait(1.6);
    await d.say(bubu, 'Tomorrow, another gym day?', 'excited');
    bubu.poseOverride = 'toast';
    dudu.poseOverride = 'toast';
    await shot(610.4, 1.65, -15.0, 612.5, 1.05, -15.0, 1.8);
    await d.say(dudu, 'Definitely!', 'excited');
    audio.clink();
    audio.giggle();
    burst(612.5, 1.8, -15.0, 8);
    await d.wait(1.6);
    // clear up together
    for (const p of dinnerItems) p.removeFromParent();
    for (const g of kit.table.children) g.visible = false;
    candle.visible = false;
    dudu.poseOverride = 'sitChair';
    bubu.poseOverride = 'sitChair';
    await d.wait(0.6);
    void d.fade(1, 1.2);
    await d.wait(1.3);
    if (!alive()) return;

    // =====================================================================================
    // 7. BEDTIME (cinematic)
    // =====================================================================================
    mark(7, 'bedtime');
    d.hud.set({ step: 7 });
    resetActors();
    audio.setNight(1);
    setHomeLook(LOOKS.night);
    fairy.setLevel(1);
    fairy.group.visible = true;
    d.setAmbient(LOOKS.night.hemi);
    dudu.place(613.0, -13.0, 0, -Math.PI / 2);
    bubu.place(612.0, -13.0, 0, -Math.PI / 2);
    cut(608.4, 1.8, -10.8, 612.4, 1.0, -14.0);
    await d.fade(0, 1.0);
    // walk to the bedroom, past the glowing lamps
    track(4.2, 1.2, 1.9);
    void goHome(m, dudu, 625.6, -5.9, 1.7);
    await goHome(m, bubu, 624.8, -5.1, 1.7);
    // Dudu closes the day with a gentle hug at the foot of the bed
    untrack();
    await shot(628.0, 1.7, -1.4, 632.2, 1.0, -4.7, 2.4);
    void goHome(m, dudu, BED.duduSitX, BED.standZ, 1.5);
    await goHome(m, bubu, BED.bubuSitX, BED.standZ, 1.5);
    dudu.heading = Math.PI / 2;
    bubu.heading = -Math.PI / 2;
    await shot(630.2, 1.6, -1.4, 633.5, 1.2, -3.2, 1.8);
    dudu.x = 633.2;
    bubu.x = 634.0;
    dudu.z = BED.standZ - 0.6;
    bubu.z = BED.standZ - 0.6;
    dudu.heading = Math.PI / 2;
    bubu.heading = -Math.PI / 2;
    dudu.poseOverride = 'hugStand';
    bubu.poseOverride = 'leanStand';
    d.setExpr(dudu, 'love');
    d.setExpr(bubu, 'love');
    audio.chime();
    burst(633.6, 2.1, BED.standZ - 0.6, 6);
    await d.wait(2.6);
    dudu.poseOverride = null;
    bubu.poseOverride = null;
    // sit on the edge of the bed
    dudu.x = BED.duduSitX;
    bubu.x = BED.bubuSitX;
    dudu.z = BED.standZ;
    bubu.z = BED.standZ;
    dudu.heading = 0;
    bubu.heading = 0;
    const sitOn = async (a: Actor, delay: number): Promise<void> => {
      await d.wait(delay);
      a.poseOverride = 'sitEdge';
      audio.rustle();
      const z0 = a.z;
      await d.tween(0.9, (u) => {
        const e = smooth(u);
        a.z = z0 + (BED.sitZ - z0) * e;
        a.y = BED.mattressTop * e;
      });
    };
    void shot(633.4, 1.5, -2.0, 633.5, 1.1, -4.6, 2.0);
    await both(sitOn(dudu, 0), sitOn(bubu, 0.35));
    d.setExpr(bubu, 'content');
    d.setExpr(dudu, 'content');
    await d.wait(1.2);
    // Dudu leans in and kisses the top of her head
    void shot(633.4, 1.4, -1.9, 633.6, 1.3, -4.5, 2.4);
    const dx1 = dudu.x;
    await d.tween(1.0, (u) => (dudu.x = dx1 + (BED.duduKissX - dx1) * easeInOut(u)));
    dudu.poseOverride = 'kiss';
    bubu.poseOverride = 'cuddle';
    await d.wait(0.9);
    audio.softKiss();
    burst(633.6, 1.9, -4.0, 6);
    await d.wait(2.0);
    // under the blanket, side by side
    dudu.poseOverride = 'sleep';
    bubu.poseOverride = 'sleep';
    audio.rustle();
    void shot(631.0, 1.9, -1.5, 633.4, 0.8, -4.9, 3.0);
    const lie = async (a: Actor, zEnd: number, delay: number): Promise<void> => {
      await d.wait(delay);
      const x0 = a.x;
      const z0 = a.z;
      const h0 = a.heading;
      await d.tween(2.4, (u) => {
        const e = easeInOut(u);
        a.x = x0 + (BED.lie.x - x0) * e;
        a.z = z0 + (zEnd - z0) * e;
        a.heading = h0 + angDiff(-Math.PI / 2, h0) * e;
      });
    };
    await both(lie(dudu, BED.lie.duduZ, 0), lie(bubu, BED.lie.bubuZ, 0.7));
    d.setExpr(dudu, 'content');
    d.setExpr(bubu, 'content');
    burst(633.5, 1.5, -4.8, 4);
    await d.wait(1.4);
    // the camera slowly pulls back through the glow of the fairy lights
    const lamps = home.lights.filter((l) => l.position.x > 618);
    const base = lamps.map((l) => l.intensity);
    void d.tween(6, (u) => lamps.forEach((l, i) => (l.intensity = (base[i] ?? 0) * (1 - 0.5 * u))));
    const c0 = V(631.0, 1.9, -1.5);
    const l0 = V(633.4, 0.8, -4.9);
    const c1 = V(622.6, 2.9, -0.9);
    const l1 = V(633.0, 1.1, -5.0);
    const pull = d.tween(10, (u) => {
      const e = easeInOut(u);
      d.camSet(new THREE.Vector3().lerpVectors(c0, c1, e), new THREE.Vector3().lerpVectors(l0, l1, e));
    });
    await d.wait(6.5);
    const fade = d.fade(1, 3.0);
    await Promise.all([pull, fade]);
    void box;
    void makeToast;
    void makeEgg;
    void makeStrawberry;
    void setTea;
  } finally {
    unhook();
    audio.setBirds(0);
    audio.setNight(0);
    audio.setCity(0);
    audio.stopEngine();
    world.sun.color.setHex(sunBase);
    d.setFocus(null);
    d.setSunScale(1);
    d.setBeaconSink(null);
  }
}
