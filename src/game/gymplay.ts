import * as THREE from 'three';
import { Actor } from './actors';
import { BearRig } from './characters';
import { Gym, GYM, makeBottle, makeDumbbell } from './gym';
import { M2, V, both, smooth } from './m2ctx';

type Activity = 'none' | 'treadmill' | 'curl' | 'bench' | 'press' | 'water' | 'rest';
type BubuKind = 'treadmill' | 'curl' | 'press' | 'stretch' | 'water' | 'spot';

export interface GymState {
  done: { treadmill: boolean; curl: boolean; bench: boolean; press: boolean; water: boolean; rest: boolean };
  /** Best treadmill stats and rep totals, for the final summary and tests. */
  stats: { km: number; seconds: number; curls: number; benchReps: number; pressReps: number; sips: number };
  activity: Activity;
  /** Seconds Bubu has spent on each kind of equipment (tests check she keeps moving between them). */
  bubuVisited: Set<string>;
}

export const gymProbe: { state: GymState | null; gym: Gym | null } = { state: null, gym: null };

const fmtTime = (s: number): string => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

/**
 * Mission 2 - Scene 1, the gym: a freely explorable room with five optional exercises and a rest, each fully player-driven.
 * Resolves when the player has chosen to leave (after at least one exercise).
 */
export async function runGym(m: M2, gym: Gym): Promise<GymState> {
  const { d } = m;
  const { dudu, bubu, audio } = d;
  const alive = () => d.isAlive();
  const state: GymState = {
    done: { treadmill: false, curl: false, bench: false, press: false, water: false, rest: false },
    stats: { km: 0, seconds: 0, curls: 0, benchReps: 0, pressReps: 0, sips: 0 },
    activity: 'none',
    bubuVisited: new Set<string>(),
  };
  gymProbe.state = state;
  gymProbe.gym = gym;

  // ---------- small helpers ----------
  const route = async (a: Actor, x: number, z: number, speed: number, tokOk: () => boolean = () => true): Promise<void> => {
    for (const [px, pz] of gym.router.route([a.x, a.z], [x, z])) {
      if (!alive() || !tokOk()) return;
      await a.walkTo(px, pz, speed);
    }
  };
  const shot = (px: number, py: number, pz: number, lx: number, ly: number, lz: number, dur = 1.3): void => {
    void d.camMove(V(px, py, pz), V(lx, ly, lz), dur);
  };
  const doneCount = (): number => [state.done.treadmill, state.done.curl, state.done.bench, state.done.press, state.done.water].filter(Boolean).length;
  const repTween = (set: (v: number) => void, dur: number): Promise<void> =>
    d.tween(dur, (u) => set(u < 0.5 ? smooth(u * 2) : smooth(2 - u * 2)));
  /** A finish pressed during a rep animation must not be lost; extra rep presses are dropped. */
  let finishQueued = false;
  const drainAfterRep = (): void => {
    for (let a = d.pollAction(); a !== null; a = d.pollAction()) if (a === 'finish') finishQueued = true;
  };
  const nextAction = async (): Promise<string> => {
    if (finishQueued) {
      finishQueued = false;
      return 'finish';
    }
    for (;;) {
      const a = d.pollAction();
      if (a) return a;
      if (!alive()) return 'finish';
      await d.wait(0.05);
    }
  };
  const attach = (rig: BearRig, color: number): THREE.Group[] => {
    const out: THREE.Group[] = [];
    for (const anchor of [rig.carry, rig.carryL]) {
      const db = makeDumbbell(color, 0.9);
      db.scale.setScalar(1 / rig.spec.scale);
      db.position.set(0, 0, 0.04);
      anchor.add(db);
      out.push(db);
    }
    return out;
  };
  const detach = (dbs: THREE.Group[]): void => {
    for (const db of dbs) db.removeFromParent();
    dbs.length = 0;
  };
  const setPair = (pairs: THREE.Group[], on: boolean): void => {
    for (const p of pairs) p.visible = on;
  };

  // ---------- frame hook: NPCs, treadmill belts, the bench-press bar follows Dudu's hands, soft separation ----------
  let barAttached = false;
  const wp = new THREE.Vector3();
  const wp2 = new THREE.Vector3();
  const unhook = d.onFrame((dt, t) => {
    gym.update(dt, t);
    if (barAttached) {
      dudu.rig.carry.getWorldPosition(wp);
      dudu.rig.carryL.getWorldPosition(wp2);
      gym.bar.position.copy(wp).add(wp2).multiplyScalar(0.5);
    }
    // the two never walk through each other
    if (!dudu.external && !bubu.external && Math.abs(bubu.y - dudu.y) < 0.3) {
      let sx = bubu.x - dudu.x;
      let sz = bubu.z - dudu.z;
      const sd = Math.hypot(sx, sz);
      if (sd < 0.5) {
        if (sd < 1e-3) {
          sx = 1;
          sz = 0;
        } else {
          sx /= sd;
          sz /= sd;
        }
        const push = (0.5 - sd) * Math.min(1, dt * 8) * 0.5;
        dudu.x -= sx * push * 0.4;
        dudu.z -= sz * push * 0.4;
        bubu.x += sx * push;
        bubu.z += sz * push;
      }
    }
  });

  // ---------- Bubu: an independent workout buddy ----------
  let tok = 0;
  let bubuDB: THREE.Group[] = [];
  let bubuOnTread = false;
  let spotterCheer = 0;
  const T1 = gym.treadmills[0];
  const bubuReset = (): void => {
    detach(bubuDB);
    bubu.poseOverride = null;
    bubu.lookAt = null;
    bubu.rig.treadSpeed = 0;
    bubu.rig.rep = 0;
    bubu.rig.rep2 = 0;
    if (bubuOnTread && T1) {
      bubuOnTread = false;
      T1.setSpeed(0);
      bubu.y = 0;
      bubu.z = T1.approach.z;
    }
    if (!bubu.external) bubu.y = bubu.y > 0.1 && !bubuOnTread ? bubu.y : 0;
  };
  const bubuCancel = (): void => {
    tok++;
    bubuReset();
  };
  const SPOT: Record<BubuKind, { x: number; z: number; h: number }> = {
    treadmill: { x: T1?.approach.x ?? 904, z: T1?.approach.z ?? -16.1, h: Math.PI },
    curl: { x: GYM.curlSpots[1]?.x ?? 933, z: -11.4, h: Math.PI / 2 },
    press: { x: GYM.pressSpots[1]?.x ?? 910.2, z: -3.0, h: 0 },
    stretch: { x: 903.4, z: -7.6, h: Math.PI / 2 },
    water: { x: 902.3, z: -15.4, h: -Math.PI / 2 },
    spot: { x: 920.5, z: -9.6, h: Math.PI / 2 },
  };
  const bubuDo = async (kind: BubuKind, my: number, secs: number): Promise<void> => {
    const ok = (): boolean => my === tok && alive();
    const s = SPOT[kind];
    await route(bubu, s.x, s.z, 1.9, ok);
    if (!ok()) return;
    bubu.heading = s.h;
    state.bubuVisited.add(kind);
    if (kind === 'treadmill' && T1) {
      bubuOnTread = true;
      bubu.y = T1.belt.y;
      bubu.z = T1.belt.z;
      bubu.x = T1.belt.x;
      bubu.heading = Math.PI;
      bubu.poseOverride = 'treadmill';
    } else if (kind === 'curl') {
      bubuDB = attach(bubu.rig, 0xf49ab0);
      bubu.poseOverride = 'curl';
    } else if (kind === 'press') {
      bubuDB = attach(bubu.rig, 0xb48be0);
      bubu.poseOverride = 'press';
    } else if (kind === 'stretch') {
      bubu.poseOverride = 'stretch';
    } else if (kind === 'water') {
      bubu.poseOverride = 'reach';
      await d.wait(0.7);
      if (!ok()) return;
      const b = gym.bottles[0];
      if (b) b.visible = false;
      const held = makeBottle(0xf49ab0);
      held.scale.setScalar(1 / bubu.rig.spec.scale);
      held.position.set(0, -0.02, 0.05);
      bubu.rig.carry.add(held);
      bubu.poseOverride = 'drinkStand';
      await d.wait(2.4);
      held.removeFromParent();
      if (b) b.visible = true;
      audio.plate();
    } else if (kind === 'spot') {
      bubu.poseOverride = null;
    }
    let t = 0;
    while (ok() && t < secs) {
      await d.wait(0.1);
      t += 0.1;
      if (kind === 'treadmill' && T1) {
        const v = 2.15 + 0.5 * Math.sin(t * 0.35);
        bubu.rig.treadSpeed = v;
        T1.setSpeed(v);
      } else if (kind === 'curl') {
        const ph = t * 2.0;
        bubu.rig.rep = (1 - Math.cos(ph)) / 2;
        bubu.rig.rep2 = (1 - Math.cos(ph + Math.PI)) / 2;
      } else if (kind === 'press') {
        bubu.rig.rep = (1 - Math.cos(t * 1.7 + 0.8)) / 2;
      } else if (kind === 'spot' && spotterCheer > 0) {
        spotterCheer--;
        bubu.poseOverride = 'cheer';
        await d.wait(0.8);
        if (ok()) bubu.poseOverride = null;
      }
      // she glances over at Dudu now and then
      const glance = t % 7 > 5.2 && kind !== 'water';
      bubu.lookAt = glance ? V(dudu.x, 1.1, dudu.z) : null;
    }
    if (my === tok) bubuReset();
  };
  const IDLE_ROUTINE: BubuKind[] = ['stretch', 'curl', 'treadmill', 'press', 'water', 'stretch', 'press', 'curl'];
  const bubuIdleLoop = async (my: number): Promise<void> => {
    let i = Math.floor(Math.random() * IDLE_ROUTINE.length);
    while (my === tok && alive()) {
      const kind = IDLE_ROUTINE[i % IDLE_ROUTINE.length] ?? 'stretch';
      i++;
      await bubuDo(kind, my, kind === 'water' ? 3 : 13);
      if (my !== tok) return;
      await d.wait(0.4);
    }
  };
  const setActivity = (a: Activity): void => {
    bubuCancel();
    state.activity = a;
    const my = tok;
    if (a === 'none') void bubuIdleLoop(my);
    else if (a === 'treadmill') void bubuDo('treadmill', my, 9999);
    else if (a === 'curl') void bubuDo('curl', my, 9999);
    else if (a === 'press') void bubuDo('press', my, 9999);
    else if (a === 'bench') void bubuDo('spot', my, 9999);
    else if (a === 'water') void bubuDo('water', my, 9999).then(() => (my === tok ? bubuDo('stretch', my, 9999) : undefined));
  };

  // ---------- objective / guidance ----------
  const stationPts = {
    treadmill: { x: 907.4, z: -16.1, label: 'Treadmill' },
    curl: { x: 932.4, z: -9.9, label: 'Dumbbells' },
    bench: { x: 922.0, z: -7.2, label: 'Bench Press' },
    press: { x: 908.6, z: -4.2, label: 'Shoulder Press' },
    water: { x: 903.0, z: -14.3, label: 'Water' },
    rest: { x: 929.8, z: -19.0, label: 'Rest Bench' },
  } as const;
  const refreshGuide = (): void => {
    const n = doneCount();
    d.hud.set({ step: Math.min(6, 1 + n) });
    const order: Array<keyof typeof stationPts> = ['treadmill', 'curl', 'bench', 'press', 'water', 'rest'];
    const nextKey = order.find((k) => !state.done[k]);
    if (!nextKey) {
      d.objective('Objective: Workout done – head for the exit', null, 6);
      d.setGuide({ x: 902.2, z: -6.0, label: 'Exit' });
      return;
    }
    d.objective(`Objective: Work out together (${n}/5 exercises)`, 'Any exercise, at your own pace', Math.min(6, 1 + n));
    const p = stationPts[nextKey];
    d.setGuide({ x: p.x, z: p.z, label: p.label });
  };

  // ---------- generic station wrapper ----------
  let busy = false;
  let started = false;
  const takeControl = (): void => {
    d.beginControl();
    d.setCompanionFollow(false);
    d.hud.set({ workout: null, letterbox: false, hud: true, controls: true });
    setActivity('none');
    refreshGuide();
  };
  const station = async (act: Activity, body: () => Promise<void>): Promise<void> => {
    if (busy || !started) return;
    busy = true;
    d.endControl();
    d.setGuide(null);
    d.clearActions();
    d.hud.set({ prompt: null, promptTouch: null, guide: null, controls: false });
    setActivity(act);
    try {
      await body();
    } finally {
      d.hud.set({ workout: null });
      if (alive()) {
        await d.camFollow(0.9);
        d.beginControl();
        d.hud.set({ controls: true });
        d.setCompanionFollow(false);
        busy = false;
        setActivity('none');
        refreshGuide();
      }
    }
  };

  const workout = (
    name: string,
    instr: string,
    reps: number,
    target: number,
    progress: number,
    stats: string[],
    actions: Array<{ id: string; label: string }>,
  ): void => {
    d.hud.set({ workout: { name, instr, reps, target, progress, stats, actions } });
  };

  // ======================= A. TREADMILL =======================
  const doTreadmill = async (): Promise<void> => {
    const tm = gym.treadmills[1];
    if (!tm) return;
    await route(dudu, tm.approach.x, tm.approach.z, 2.2);
    dudu.heading = Math.PI;
    shot(tm.x + 3.4, 1.55, tm.z + 2.4, tm.x - 0.4, 1.0, tm.z + 0.2, 1.5);
    await d.wait(0.4);
    // step onto the belt
    const z0 = dudu.z;
    await d.tween(0.6, (u) => {
      dudu.z = z0 + (tm.belt.z - z0) * smooth(u);
      dudu.y = tm.belt.y * smooth(u);
    });
    dudu.poseOverride = 'treadmill';
    dudu.rig.treadSpeed = 0;
    audio.blip();
    let kmh = 4;
    let secs = 0;
    let km = 0;
    let v = 0;
    const push = (): void =>
      workout(
        'Treadmill',
        'W / S (or ↑ / ↓) change speed · F to stop',
        0,
        0,
        km / 0.3,
        [`Speed ${kmh.toFixed(1)} km/h`, `Time ${fmtTime(secs)}`, `Distance ${km.toFixed(2)} km`],
        [
          { id: 'down', label: 'Slower' },
          { id: 'up', label: 'Faster' },
          { id: 'finish', label: 'Stop' },
        ],
      );
    push();
    d.clearActions();
    for (;;) {
      const target = kmh / 3.6;
      v += (target - v) * 0.12;
      dudu.rig.treadSpeed = v;
      tm.setSpeed(v);
      const a = d.pollAction();
      if (a === 'up') {
        kmh = Math.min(12, kmh + 1);
        audio.blip();
      } else if (a === 'down') {
        kmh = Math.max(2, kmh - 1);
        audio.blip();
      } else if (a === 'finish') break;
      await d.wait(0.05);
      if (!alive()) return;
      secs += 0.05;
      km += (v * 0.05) / 1000;
      tm.setScreen(kmh, secs, km);
      if (Math.round(secs * 20) % 4 === 0) push();
      if (secs > 600) break;
    }
    state.stats.km = Math.max(state.stats.km, km);
    state.stats.seconds = Math.max(state.stats.seconds, secs);
    // slow down and step off
    await d.tween(1.3, (u) => {
      const s = v * (1 - u);
      dudu.rig.treadSpeed = s;
      tm.setSpeed(s);
    });
    tm.setSpeed(0);
    dudu.poseOverride = null;
    dudu.rig.treadSpeed = 0;
    tm.setScreen(0, secs, km);
    const zb = dudu.z;
    await d.tween(0.6, (u) => {
      dudu.z = zb + (tm.approach.z - zb) * smooth(u);
      dudu.y = tm.belt.y * (1 - smooth(u));
    });
    dudu.y = 0;
    d.setExpr(dudu, 'happy');
    d.toast(`${km.toFixed(2)} km in ${fmtTime(secs)}`);
    state.done.treadmill = true;
    await d.wait(0.6);
  };

  // ======================= B. DUMBBELL CURLS =======================
  const doCurls = async (): Promise<void> => {
    const spot = GYM.curlSpots[0];
    if (!spot) return;
    await route(dudu, spot.x + 0.8, spot.z, 2.2);
    dudu.heading = Math.PI / 2;
    shot(spot.x - 1.3, 1.5, spot.z + 3.4, spot.x + 0.1, 1.05, spot.z - 0.2, 1.5);
    dudu.poseOverride = 'reach';
    await d.wait(0.7);
    setPair(gym.curlPairs, false);
    const dbs = attach(dudu.rig, 0x3a7bd5);
    audio.plate();
    dudu.poseOverride = null;
    await d.tween(0.5, () => undefined);
    const x0 = dudu.x;
    await d.tween(0.5, (u) => (dudu.x = x0 + (spot.x - x0) * smooth(u)));
    dudu.poseOverride = 'curl';
    dudu.rig.rep = 0;
    dudu.rig.rep2 = 0;
    const target = 10;
    let reps = 0;
    const push = (): void =>
      workout('Dumbbell Curls', 'Press E / Space (or tap Curl) for each rep · F to finish', reps, target, reps / target, [], [
        { id: 'rep', label: 'Curl' },
        { id: 'finish', label: 'Finish' },
      ]);
    push();
    d.clearActions();
    finishQueued = false;
    while (alive()) {
      const a = await nextAction();
      if (a === 'finish') break;
      if (a !== 'rep') continue;
      await repTween((v) => {
        dudu.rig.rep = v;
        dudu.rig.rep2 = v;
      }, 1.1);
      reps++;
      state.stats.curls++;
      audio.blip();
      push();
      drainAfterRep();
      if (reps >= target) {
        audio.chime();
        d.toast('Set complete!');
        break;
      }
    }
    await d.wait(0.4);
    dudu.poseOverride = 'reach';
    dudu.rig.rep = 0;
    dudu.rig.rep2 = 0;
    const x1 = dudu.x;
    await d.tween(0.5, (u) => (dudu.x = x1 + (spot.x + 0.8 - x1) * smooth(u)));
    await d.wait(0.4);
    detach(dbs);
    setPair(gym.curlPairs, true);
    audio.plate();
    dudu.poseOverride = null;
    d.setExpr(dudu, 'happy');
    if (reps > 0) state.done.curl = true;
    await d.wait(0.5);
  };

  // ======================= C. BENCH PRESS =======================
  const doBench = async (): Promise<void> => {
    const b = GYM.bench;
    const lieZ = (b.z0 + b.z1) / 2 + 0.25;
    await route(dudu, b.x, b.z1 + 0.9, 2.2);
    dudu.heading = Math.PI;
    shot(b.x + 3.1, 1.7, b.z1 + 1.2, b.x - 0.1, 0.9, lieZ - 0.4, 1.5);
    await d.wait(0.5);
    // lie back on the bench, hands already reaching for the bar on its hooks
    dudu.rig.rep = 1;
    dudu.poseOverride = 'benchPress';
    const z0 = dudu.z;
    const h0 = dudu.heading;
    await d.tween(1.4, (u) => {
      const e = smooth(u);
      dudu.z = z0 + (lieZ - z0) * e;
      dudu.y = b.top * e;
      dudu.heading = h0 + (0 - h0) * e;
    });
    dudu.heading = 0;
    {
      const from = gym.bar.position.clone();
      dudu.rig.carry.getWorldPosition(wp);
      dudu.rig.carryL.getWorldPosition(wp2);
      const to = wp.clone().add(wp2).multiplyScalar(0.5);
      await d.tween(0.4, (u) => gym.bar.position.lerpVectors(from, to, smooth(u)));
    }
    barAttached = true;
    audio.plate();
    const target = 8;
    let reps = 0;
    const push = (): void =>
      workout('Bench Press', 'Press E / Space (or tap Press) for each rep · F to finish', reps, target, reps / target, [], [
        { id: 'rep', label: 'Press' },
        { id: 'finish', label: 'Finish' },
      ]);
    push();
    d.clearActions();
    finishQueued = false;
    while (alive()) {
      const a = await nextAction();
      if (a === 'finish') break;
      if (a !== 'rep') continue;
      // lower to the chest, press back up
      await d.tween(1.5, (u) => {
        dudu.rig.rep = u < 0.5 ? 1 - smooth(u * 2) : smooth(u * 2 - 1);
      });
      dudu.rig.rep = 1;
      reps++;
      state.stats.benchReps++;
      spotterCheer++;
      audio.blip();
      push();
      drainAfterRep();
      if (reps >= target) {
        audio.chime();
        d.toast('Set complete!');
        break;
      }
    }
    // rack the bar and sit up
    await d.wait(0.3);
    const from = gym.bar.position.clone();
    barAttached = false;
    await d.tween(0.5, (u) => gym.bar.position.lerpVectors(from, gym.barRest, smooth(u)));
    audio.plate();
    const zl = dudu.z;
    dudu.rig.rep = 0;
    dudu.poseOverride = null;
    dudu.heading = Math.PI;
    await d.tween(0.9, (u) => {
      const e = smooth(u);
      dudu.z = zl + (b.z1 + 0.9 - zl) * e;
      dudu.y = b.top * (1 - e);
    });
    dudu.y = 0;
    d.setExpr(dudu, 'happy');
    if (reps > 0) state.done.bench = true;
    await d.wait(0.5);
  };

  // ======================= D. SHOULDER PRESS =======================
  const doPress = async (): Promise<void> => {
    const spot = GYM.pressSpots[0];
    if (!spot) return;
    await route(dudu, spot.x, spot.z + 0.8, 2.2);
    dudu.heading = 0;
    shot(spot.x + 3.0, 1.75, spot.z - 2.4, spot.x, 1.3, spot.z + 0.4, 1.5);
    dudu.poseOverride = 'reach';
    await d.wait(0.7);
    setPair(gym.pressPairs, false);
    const dbs = attach(dudu.rig, 0xf2c94c);
    audio.plate();
    dudu.poseOverride = null;
    await d.wait(0.2);
    const z0 = dudu.z;
    await d.tween(0.5, (u) => (dudu.z = z0 + (spot.z - z0) * smooth(u)));
    dudu.poseOverride = 'press';
    dudu.rig.rep = 0;
    const target = 10;
    let reps = 0;
    const push = (): void =>
      workout('Shoulder Press', 'Press E / Space (or tap Press) for each rep · F to finish', reps, target, reps / target, [], [
        { id: 'rep', label: 'Press' },
        { id: 'finish', label: 'Finish' },
      ]);
    push();
    d.clearActions();
    finishQueued = false;
    while (alive()) {
      const a = await nextAction();
      if (a === 'finish') break;
      if (a !== 'rep') continue;
      await repTween((v) => (dudu.rig.rep = v), 1.2);
      reps++;
      state.stats.pressReps++;
      audio.blip();
      push();
      drainAfterRep();
      if (reps >= target) {
        audio.chime();
        d.toast('Set complete!');
        break;
      }
    }
    await d.wait(0.3);
    dudu.poseOverride = 'reach';
    dudu.rig.rep = 0;
    const z1 = dudu.z;
    await d.tween(0.5, (u) => (dudu.z = z1 + (spot.z + 0.8 - z1) * smooth(u)));
    await d.wait(0.4);
    detach(dbs);
    setPair(gym.pressPairs, true);
    audio.plate();
    dudu.poseOverride = null;
    d.setExpr(dudu, 'happy');
    if (reps > 0) state.done.press = true;
    await d.wait(0.5);
  };

  // ======================= E. WATER BREAK =======================
  const doWater = async (): Promise<void> => {
    await route(dudu, 902.4, -14.3, 2.2);
    dudu.heading = -Math.PI / 2;
    shot(904.9, 1.5, -12.6, 902.0, 1.1, -14.6, 1.4);
    dudu.poseOverride = 'reach';
    await d.wait(0.7);
    const bottle = gym.bottles[4];
    if (bottle) bottle.visible = false;
    const held = makeBottle(0xf2c94c);
    held.scale.setScalar(1 / dudu.rig.spec.scale);
    held.position.set(0, -0.02, 0.05);
    dudu.rig.carry.add(held);
    audio.plate();
    workout('Water Break', 'Stay hydrated!', 0, 0, 0.3, [], []);
    dudu.poseOverride = 'drinkStand';
    await d.wait(1.4);
    state.stats.sips++;
    workout('Water Break', 'Stay hydrated!', 0, 0, 0.7, [], []);
    await d.wait(1.6);
    state.stats.sips++;
    dudu.poseOverride = 'reach';
    await d.wait(0.6);
    held.removeFromParent();
    if (bottle) bottle.visible = true;
    audio.plate();
    workout('Water Break', 'Stay hydrated!', 0, 0, 1, [], []);
    dudu.poseOverride = null;
    d.setExpr(dudu, 'content');
    state.done.water = true;
    await d.wait(0.6);
  };

  // ======================= F. REST =======================
  const doRest = async (): Promise<void> => {
    const r = GYM.rest;
    bubuCancel();
    const seatZ = r.z + 0.02;
    const apZ = r.z + 0.9;
    shot(r.x - 2.6, 1.35, r.z + 3.1, r.x + 0.1, 0.95, r.z, 1.6);
    await both(
      route(dudu, r.seat.dudu, apZ, 2.2),
      (async () => {
        await d.wait(0.5);
        await route(bubu, r.seat.bubu, apZ, 2.2);
      })(),
    );
    dudu.heading = 0;
    bubu.heading = 0;
    dudu.poseOverride = 'sitRest';
    bubu.poseOverride = 'sitRest';
    const dz0 = dudu.z;
    const bz0 = bubu.z;
    await d.tween(0.9, (u) => {
      const e = smooth(u);
      dudu.z = dz0 + (seatZ - dz0) * e;
      bubu.z = bz0 + (seatZ - bz0) * e;
      dudu.y = GYM.benchTop * e;
      bubu.y = GYM.benchTop * e;
    });
    d.setExpr(dudu, 'content');
    d.setExpr(bubu, 'happy');
    await d.wait(0.8);
    await d.say(bubu, 'That was a good workout!', 'happy');
    await d.say(dudu, 'We make a pretty good team.', 'love');
    d.fx.burst(V(r.x, 1.6, r.z + 0.1), 5);
    await d.say(bubu, 'Same time tomorrow?', 'love');
    await d.say(dudu, 'Every day!', 'excited');
    await d.wait(0.4);
    dudu.poseOverride = null;
    bubu.poseOverride = null;
    await d.tween(0.8, (u) => {
      const e = smooth(u);
      dudu.z = seatZ + (apZ - seatZ) * e;
      bubu.z = seatZ + (apZ - seatZ) * e;
      dudu.y = GYM.benchTop * (1 - e);
      bubu.y = GYM.benchTop * (1 - e);
    });
    dudu.y = 0;
    bubu.y = 0;
    state.done.rest = true;
  };

  // ---------- interactables ----------
  const removers: Array<() => void> = [];
  const free = (): boolean => started && !busy && alive();
  const addStation = (id: string, key: keyof typeof stationPts, label: string, touch: string, act: Activity, fn: () => Promise<void>, radius = 1.15): void => {
    const p = stationPts[key];
    removers.push(d.addInteractable({ id, x: p.x, z: p.z, y: 0, radius, label, touch, enabled: free, run: () => void station(act, fn) }));
  };
  addStation('gym-treadmill', 'treadmill', 'Press E – Start Treadmill', 'Start Treadmill', 'treadmill', doTreadmill);
  addStation('gym-curl', 'curl', 'Press E – Pick up Dumbbells', 'Pick up Dumbbells', 'curl', doCurls);
  addStation('gym-bench', 'bench', 'Press E – Use Bench Press', 'Use Bench Press', 'bench', doBench);
  addStation('gym-press', 'press', 'Press E – Shoulder Press', 'Shoulder Press', 'press', doPress);
  addStation('gym-water', 'water', 'Press E – Take a Water Break', 'Water Break', 'water', doWater);
  addStation('gym-rest', 'rest', 'Press E – Sit and Rest', 'Sit and Rest', 'rest', doRest, 1.3);

  let leaving = false;
  let leaveResolve: (() => void) | null = null;
  const leave = async (): Promise<void> => {
    if (!free()) return;
    if (doneCount() === 0) {
      d.toast('Try at least one exercise first');
      return;
    }
    leaving = true;
    busy = true;
    d.endControl();
    d.setGuide(null);
    d.hud.set({ prompt: null, promptTouch: null, guide: null, controls: false });
    bubuCancel();
    if (!state.done.rest) {
      // they still get their moment together, right at the exit
      await both(route(dudu, 902.6, -6.2, 2.2), route(bubu, 902.8, -5.2, 2.2));
      dudu.lookAt = V(bubu.x, 1.1, bubu.z);
      bubu.lookAt = V(dudu.x, 1.1, dudu.z);
      await d.say(bubu, 'That was a good workout!', 'happy');
      await d.say(dudu, 'We make a pretty good team.', 'love');
      await d.say(bubu, 'Same time tomorrow?', 'love');
      await d.say(dudu, 'Every day!', 'excited');
      dudu.lookAt = null;
      bubu.lookAt = null;
      state.done.rest = true;
    }
    leaveResolve?.();
  };
  removers.push(d.addInteractable({
    id: 'gym-exit',
    x: 902.2,
    z: -6.0,
    y: 0,
    radius: 1,
    zone: GYM.exit.zone,
    label: 'Press E – Leave Gym',
    touch: 'Leave Gym',
    enabled: () => free() && !leaving,
    run: () => void leave(),
  }));

  // ---------- go ----------
  d.initTrail();
  started = true;
  takeControl();
  d.toast('Gym time!');
  await new Promise<void>((res) => {
    leaveResolve = res;
  });
  bubuCancel();
  for (const r of removers) r();
  d.setGuide(null);
  unhook();
  barAttached = false;
  d.hud.set({ workout: null });
  return state;
}
