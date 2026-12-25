import * as THREE from 'three';
import { makeCup, setTea } from './apartment';
import {
  makeBasket,
  makeBread,
  makeEgg,
  makeEggCarton,
  makeFruitBowl,
  makeJuice,
  makeKettle,
  makeMilk,
  makePan,
  makePlate,
  makeToast,
  makeToaster,
  makeVeg,
  makeCupShelf,
  updateSteam,
} from './food';
import { M2, V, goHome, ownGroup, smooth } from './m2ctx';
import { box, mat, rbox } from './world';

export interface KitchenProps {
  group: THREE.Group;
  /** Plates and cups on the dining table once arranged. */
  table: THREE.Group;
}

export const kitchenProbe: { stage: number; props: KitchenProps | null } = { stage: 0, props: null };

/**
 * Mission 2 - Scene 1: breakfast. Seven contextual interactions at the fridge, island, hob, kettle, shelf and table.
 * Dudu is player-controlled; Bubu is away freshening up. Resolves when the breakfast table is set.
 */
export async function runKitchen(m: M2): Promise<KitchenProps> {
  const { d, scene } = m;
  const { dudu, audio } = d;
  const alive = () => d.isAlive();
  const root = ownGroup(m, new THREE.Group());
  root.name = 'breakfast';
  scene.add(root);

  // ---------- props ----------
  // fridge door + interior
  const FX = 601.45;
  const fridgeDoor = new THREE.Group();
  fridgeDoor.position.set(FX + 0.08, 0, -9.78);
  rbox(fridgeDoor, 0.05, 2.0, 0.78, 0.0, 1.05, -0.39, mat(0xdfe6ea, 0.3), 0.02);
  rbox(fridgeDoor, 0.04, 0.5, 0.04, 0.05, 1.3, -0.1, mat(0x8d949e, 0.3), 0.015);
  root.add(fridgeDoor);
  const inside = new THREE.Group();
  inside.visible = false;
  root.add(inside);
  box(inside, FX, FX + 0.02, 0.1, 2.05, -10.55, -9.85, new THREE.MeshStandardMaterial({ color: 0xf4fbff, emissive: 0xdff3ff, emissiveIntensity: 0.9, roughness: 0.4 }), false, false);
  for (const y of [0.45, 0.95, 1.4, 1.85]) box(inside, FX, FX + 0.1, y - 0.01, y + 0.01, -10.55, -9.85, mat(0xcfe3ee, 0.2), false, false);
  const fridgeItems: Record<'eggs' | 'milk' | 'bread' | 'veg', THREE.Group> = {
    eggs: makeEggCarton(),
    milk: makeMilk(),
    bread: makeBread(),
    veg: makeVeg(),
  };
  fridgeItems.milk.position.set(FX + 0.06, 1.41, -10.3);
  fridgeItems.eggs.position.set(FX + 0.06, 0.96, -10.2);
  fridgeItems.eggs.rotation.y = Math.PI / 2;
  fridgeItems.bread.position.set(FX + 0.06, 1.86, -10.2);
  fridgeItems.bread.rotation.y = Math.PI / 2;
  fridgeItems.veg.position.set(FX + 0.06, 0.46, -10.2);
  fridgeItems.veg.rotation.y = Math.PI / 2;
  for (const g of Object.values(fridgeItems)) inside.add(g);
  // a few extra jars so the shelves look lived in
  for (const [y, z, c] of [[1.41, -10.0, 0xe0483c], [0.96, -9.98, 0xf5b83a], [1.86, -10.45, 0x74c06a]] as Array<[number, number, number]>) {
    rbox(inside, 0.07, 0.1, 0.07, FX + 0.06, y + 0.05, z, mat(c, 0.5), 0.02);
  }
  const fridgeLight = new THREE.PointLight(0xdff3ff, 0, 4, 2);
  fridgeLight.position.set(FX + 0.5, 1.4, -10.2);
  root.add(fridgeLight);

  // basket (carried), then ingredients on the island
  const basket = makeBasket();
  basket.visible = false;
  root.add(basket);
  const onBasket: Record<'eggs' | 'milk' | 'bread' | 'veg', THREE.Group> = { eggs: makeEggCarton(), milk: makeMilk(), bread: makeBread(), veg: makeVeg() };
  onBasket.eggs.position.set(-0.08, 0.14, 0);
  onBasket.milk.position.set(0.1, 0.14, 0.04);
  onBasket.bread.position.set(0, 0.14, -0.06);
  onBasket.veg.position.set(0.06, 0.14, -0.05);
  for (const g of Object.values(onBasket)) basket.add(g);

  const island: Record<'eggs' | 'milk' | 'bread' | 'veg', THREE.Group> = { eggs: makeEggCarton(), milk: makeMilk(), bread: makeBread(), veg: makeVeg() };
  island.eggs.position.set(604.4, 0.98, -14.45);
  island.milk.position.set(604.95, 0.98, -14.45);
  island.bread.position.set(606.1, 0.98, -14.45);
  island.veg.position.set(606.7, 0.98, -14.45);
  for (const g of Object.values(island)) {
    g.visible = false;
    root.add(g);
  }

  // hob, toaster, kettle
  const pan = makePan();
  pan.group.position.set(604.9, 0.98, -19.6);
  root.add(pan.group);
  const toaster = makeToaster();
  toaster.position.set(603.3, 0.96, -19.55);
  root.add(toaster);
  const toastPieces = [makeToast(), makeToast()];
  toastPieces.forEach((t, i) => {
    t.position.set(603.3 + (i - 0.5) * 0.08, 1.04, -19.55);
    t.rotation.x = Math.PI / 2;
    t.visible = false;
    root.add(t);
  });
  const kettle = makeKettle();
  kettle.group.position.set(606.3, 0.96, -19.5);
  root.add(kettle.group);
  const counterCups = [makeCup(false), makeCup(false)];
  counterCups[0]?.position.set(606.85, 0.96, -19.1);
  counterCups[1]?.position.set(607.15, 0.96, -19.1);
  for (const c of counterCups) {
    c.visible = false;
    root.add(c);
  }

  // cup shelf above the counter
  const shelf = makeCupShelf();
  shelf.group.position.set(601.6, 1.55, -19.6);
  root.add(shelf.group);
  const cupPair = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const c = makeCup(false);
    c.position.set(i * 0.12 - 0.06, 0, 0);
    cupPair.add(c);
  }
  // table setting
  const table = new THREE.Group();
  table.visible = true;
  root.add(table);
  const tableItems: THREE.Group[] = [];
  const setting = (z: number): { plate: THREE.Group; cup: THREE.Group; juice: THREE.Group } => {
    const plate = makePlate();
    plate.position.set(612.5, 0.8, z);
    const cup = makeCup(false);
    cup.position.set(613.15, 0.8, z + (z < -15 ? 0.1 : -0.1));
    const juice = makeJuice();
    juice.position.set(613.45, 0.8, z + (z < -15 ? -0.05 : 0.05));
    for (const g of [plate, cup, juice]) {
      g.visible = false;
      table.add(g);
      tableItems.push(g);
    }
    return { plate, cup, juice };
  };
  const duduSetting = setting(-14.55);
  const bubuSetting = setting(-15.45);
  const eggsOnPlate: THREE.Group[] = [];
  const toastOnPlate: THREE.Group[] = [];
  for (const s of [duduSetting, bubuSetting]) {
    const e = makeEgg();
    e.position.set(0.0, 0.02, 0.01);
    const t = makeToast();
    t.position.set(0.0, 0.024, -0.07);
    s.plate.add(e, t);
    eggsOnPlate.push(e);
    toastOnPlate.push(t);
  }
  const bowl = makeFruitBowl();
  bowl.position.set(613.8, 0.8, -15.0);
  bowl.visible = false;
  table.add(bowl);
  const teapotLike = makeKettle();
  teapotLike.group.scale.setScalar(0.7);
  teapotLike.group.position.set(613.4, 0.8, -14.7);
  teapotLike.group.visible = false;
  table.add(teapotLike.group);
  const vase = new THREE.Group();
  rbox(vase, 0.06, 0.16, 0.06, 0, 0.08, 0, mat(0xbfe0d8, 0.3), 0.025);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), mat([0xf49ab0, 0xffd36b, 0xffffff, 0xf49ab0][i] ?? 0xf49ab0, 0.6));
    f.position.set((i - 1.5) * 0.03, 0.2 + (i % 2) * 0.03, 0);
    vase.add(f);
  }
  vase.position.set(613.0, 0.8, -15.0);
  vase.visible = false;
  table.add(vase);
  tableItems.push(bowl, vase);

  // ---------- frame: steam ----------
  const unhook = d.onFrame((_dt, t) => {
    updateSteam(pan.steam, t);
    updateSteam(kettle.steam, t);
    updateSteam(teapotLike.steam, t + 0.3);
  });

  // ---------- helpers ----------
  const held = (g: THREE.Object3D, hand: 'carry' | 'carryL' = 'carry'): void => {
    g.removeFromParent();
    g.scale.setScalar(1 / dudu.rig.spec.scale);
    g.position.set(0, -0.02, 0.06);
    g.rotation.set(0, 0, 0);
    dudu.rig[hand].add(g);
  };
  const drop = (g: THREE.Object3D, parent: THREE.Object3D, x: number, y: number, z: number): void => {
    g.removeFromParent();
    g.scale.setScalar(1);
    g.rotation.set(0, 0, 0);
    parent.add(g);
    g.position.set(x, y, z);
  };
  const shot = (px: number, py: number, pz: number, lx: number, ly: number, lz: number, dur = 1.4): void => {
    void d.camMove(V(px, py, pz), V(lx, ly, lz), dur);
  };
  const pop = async (g: THREE.Object3D, dur = 0.35): Promise<void> => {
    g.visible = true;
    g.scale.setScalar(0.001);
    await d.tween(dur, (u) => g.scale.setScalar(Math.max(0.001, smooth(u))));
    g.scale.setScalar(1);
  };

  type Step = {
    n: number;
    objective: string;
    label: string;
    touch: string;
    stand: [number, number, number];
    radius: number;
    run: () => Promise<void>;
  };

  const steps: Step[] = [
    {
      n: 1,
      objective: 'Open the fridge',
      label: 'Press E – Open Refrigerator',
      touch: 'Open Refrigerator',
      stand: [602.4, -10.2, -Math.PI / 2],
      radius: 1.0,
      run: async () => {
        shot(605.2, 1.75, -8.0, 601.6, 1.25, -10.2);
        dudu.poseOverride = 'openDoor';
        audio.doorOpen();
        inside.visible = true;
        fridgeLight.intensity = 14;
        await d.tween(1.2, (u) => (fridgeDoor.rotation.y = -1.9 * smooth(u)));
        dudu.poseOverride = null;
        d.toast('Fridge open');
      },
    },
    {
      n: 2,
      objective: 'Take the ingredients',
      label: 'Press E – Take Ingredients',
      touch: 'Take Ingredients',
      stand: [602.4, -10.2, -Math.PI / 2],
      radius: 1.0,
      run: async () => {
        basket.visible = true;
        held(basket);
        for (const g of Object.values(onBasket)) g.visible = false;
        dudu.poseOverride = 'reach';
        for (const k of ['eggs', 'milk', 'bread', 'veg'] as const) {
          await d.wait(0.45);
          fridgeItems[k].visible = false;
          onBasket[k].visible = true;
          audio.plate();
        }
        await d.wait(0.3);
        dudu.poseOverride = null;
        await d.tween(1.0, (u) => (fridgeDoor.rotation.y = -1.9 * (1 - smooth(u))));
        inside.visible = false;
        fridgeLight.intensity = 0;
        audio.doorOpen();
      },
    },
    {
      n: 3,
      objective: 'Place the ingredients on the counter',
      label: 'Press E – Place Ingredients',
      touch: 'Place Ingredients',
      stand: [605.5, -13.3, Math.PI],
      radius: 1.0,
      run: async () => {
        shot(608.2, 1.75, -11.3, 605.4, 1.0, -14.3);
        dudu.poseOverride = 'reach';
        await d.wait(0.6);
        basket.removeFromParent();
        drop(basket, root, 605.5, 0.98, -14.05);
        basket.visible = false;
        for (const k of ['eggs', 'milk', 'bread', 'veg'] as const) {
          await d.wait(0.3);
          island[k].visible = true;
          audio.plate();
        }
        dudu.poseOverride = null;
        d.fx.burst(V(605.4, 1.4, -14.4), 3);
      },
    },
    {
      n: 4,
      objective: 'Cook the breakfast',
      label: 'Press E – Prepare Breakfast',
      touch: 'Prepare Breakfast',
      stand: [604.4, -18.4, Math.PI],
      radius: 0.75,
      run: async () => {
        shot(607.4, 1.8, -16.5, 604.4, 1.1, -19.4);
        // eggs into the pan, bread into the toaster
        dudu.poseOverride = 'reach';
        await d.wait(0.5);
        island.eggs.visible = false;
        island.bread.visible = false;
        pan.eggs.visible = true;
        audio.plate();
        await d.wait(0.5);
        dudu.poseOverride = 'cook';
        pan.steam.visible = true;
        audio.sizzle(3.2);
        d.hud.set({ workout: { name: 'Cooking', instr: 'Frying the eggs…', reps: 0, target: 0, progress: 0, stats: [], actions: [] } });
        await d.tween(3.2, (u) => d.hud.set({ workout: { name: 'Cooking', instr: 'Frying the eggs…', reps: 0, target: 0, progress: u, stats: [], actions: [] } }));
        d.hud.set({ workout: null });
        audio.toastPop();
        for (const t of toastPieces) t.visible = true;
        await d.tween(0.45, (u) => toastPieces.forEach((t) => (t.position.y = 1.04 + 0.12 * smooth(u))));
        dudu.poseOverride = null;
        d.fx.burst(V(604.9, 1.5, -19.4), 4);
        d.toast('Smells delicious!');
      },
    },
    {
      n: 5,
      objective: 'Make the tea',
      label: 'Press E – Make Tea',
      touch: 'Make Tea',
      stand: [606.4, -18.4, Math.PI],
      radius: 0.75,
      run: async () => {
        shot(603.2, 1.8, -16.3, 606.5, 1.1, -19.3);
        for (const c of counterCups) c.visible = true;
        dudu.poseOverride = 'reach';
        audio.kettle(2.0);
        kettle.steam.visible = true;
        await d.wait(1.4);
        dudu.poseOverride = 'cook';
        audio.pour(2.0);
        await d.tween(2.0, (u) => {
          kettle.tilt(0.7 * Math.sin(u * Math.PI));
          if (u > 0.4) counterCups.forEach((c) => setTea(c, true));
        });
        kettle.tilt(0);
        dudu.poseOverride = null;
        d.fx.burst(V(606.9, 1.4, -19.1), 4);
        d.toast('Fresh tea');
      },
    },
    {
      n: 6,
      objective: 'Take the plates and cups',
      label: 'Press E – Take Plates & Cups',
      touch: 'Take Plates & Cups',
      stand: [601.9, -18.4, Math.PI],
      radius: 0.8,
      run: async () => {
        shot(604.6, 1.7, -16.2, 601.6, 1.4, -19.2);
        dudu.poseOverride = 'reach';
        await d.wait(0.8);
        shelf.plates.removeFromParent();
        held(shelf.plates);
        for (const c of shelf.cups) c.visible = false;
        held(cupPair, 'carryL');
        audio.plate();
        dudu.poseOverride = null;
        await d.wait(0.4);
      },
    },
    {
      n: 7,
      objective: 'Set the table',
      label: 'Press E – Arrange Breakfast',
      touch: 'Arrange Breakfast',
      stand: [613.5, -13.7, Math.PI],
      radius: 1.0,
      run: async () => {
        shot(610.4, 1.95, -12.2, 613.2, 0.9, -15.0);
        dudu.poseOverride = 'reach';
        await d.wait(0.7);
        shelf.plates.removeFromParent();
        cupPair.removeFromParent();
        // plates, cups and juice appear on the table one by one
        for (const s of [duduSetting, bubuSetting]) {
          s.plate.visible = true;
          audio.plate();
          await d.wait(0.4);
        }
        for (const t of toastPieces) t.visible = false;
        pan.eggs.visible = false;
        pan.steam.visible = false;
        kettle.steam.visible = false;
        for (const c of counterCups) c.visible = false;
        for (const s of [duduSetting, bubuSetting]) {
          s.cup.visible = true;
          setTea(s.cup, true);
          s.juice.visible = true;
          audio.clink();
          await d.wait(0.35);
        }
        await pop(bowl);
        await pop(vase);
        teapotLike.group.visible = true;
        teapotLike.steam.visible = true;
        dudu.poseOverride = null;
        d.fx.burst(V(613.2, 1.3, -15.0), 8);
        audio.chime();
        d.toast('Breakfast is ready!');
      },
    },
  ];
  // fruit bowl is "taken from the fridge" too: it simply appears with the table setting

  // ---------- run the steps ----------
  d.initTrail();
  d.hud.set({ steps: 7, hud: true, letterbox: false });
  for (const step of steps) {
    if (!alive()) break;
    kitchenProbe.stage = step.n;
    d.setCompanionFollow(false);
    d.beginControl();
    d.hud.set({ controls: true });
    d.objective(`Objective: ${step.objective} (${step.n}/7)`, 'Make a nice breakfast for Bubu', step.n - 1);
    d.hud.set({ step: step.n - 1 });
    d.setGuide({ x: step.stand[0], z: step.stand[1], label: step.objective });
    await new Promise<void>((res) => {
      const rm = d.addInteractable({
        id: `kitchen-${step.n}`,
        x: step.stand[0],
        z: step.stand[1],
        y: 0,
        radius: step.radius,
        label: step.label,
        touch: step.touch,
        enabled: () => alive(),
        run: () => {
          rm();
          res();
        },
      });
    });
    if (!alive()) break;
    d.endControl();
    d.setGuide(null);
    d.hud.set({ prompt: null, promptTouch: null, guide: null, controls: false });
    // walk to the exact spot, face the equipment, then play the animation
    await goHome(m, dudu, step.stand[0], step.stand[1], 2.2);
    dudu.heading = step.stand[2];
    await d.wait(0.2);
    await step.run();
    d.hud.set({ step: step.n });
    await d.camFollow(0.8);
  }
  d.hud.set({ workout: null, hud: false });
  unhook();
  kitchenProbe.props = { group: root, table };
  return { group: root, table };
}
