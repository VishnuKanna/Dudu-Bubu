import * as THREE from 'three';
import { Actor } from './actors';
import { Apartment, createApartment } from './apartment';
import { AudioEngine } from './audio';
import { CameraRig, easeInOut, easeOut } from './camera';
import { BearRig, BUBU_SPEC, DUDU_SPEC, Expression } from './characters';
import { HeartFx } from './fx';
import { Input } from './input';
import { Director, GuideTarget, Interactable, SplitViews } from './director';
import { buildNav, POS } from './layout';
import { Mover, stepMover, TROLLEY_DIST } from './movement';
import { Nav } from './nav';
import { runScene2 } from './scene2';
import { runScene3 } from './scene3';
import { runScene4, probe as scene4Probe } from './scene4';
// (mission2 imported below)
import { runMission2 } from './mission2';
import { runMission2b } from './mission2b';
import { runMission2c } from './mission2c';
import { runMission2d, m2dprobe } from './mission2d';
import { runMission2e } from './mission2e';
import { Home2 } from './home2';
import { loadSave, updateSave } from './save';
import { CREDITS_SECONDS, FINALE, nextStep, sceneDef, SceneId, StepId } from './story';
import { AlbumPhoto, Banner, HudState, INITIAL_HUD, Store } from './store';
import { createWorld, makeSuitcase, World } from './world';

const WALK = 2.5;
const RUN = 4.6;
const PUSH = 1.7;

interface Tween {
  t: number;
  dur: number;
  fn: (u: number) => void;
  res: () => void;
}

interface Timer {
  t: number;
  res: () => void;
}

interface TrailPoint {
  x: number;
  z: number;
  y: number;
}

/** Stages of Mission 1 - Scene 1. */
enum Stage {
  Intro,
  Explore,
  LobbyCine,
  Lobby,
  Stairs,
  Door,
  Knocking,
  Final,
  Done,
  Scene2,
  Scene3,
  Scene4,
  Mission2Scene1,
  Mission2Scene2,
  Mission2Scene3,
  Mission2Scene4,
  Mission2Scene5,
}

/** The small part of the renderer the game uses (lets tests run without a GPU). */
export interface RenderBackend {
  setSize(w: number, h: number, updateStyle: boolean): void;
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  /** Renders the scene and returns a small JPEG data URL of it (the in-game photographs). Absent in headless tests. */
  capture?(scene: THREE.Scene, camera: THREE.Camera): string;
  /** Draws two cameras into the two halves of the canvas (side by side, or stacked in portrait). Absent in headless tests. */
  renderViews?(scene: THREE.Scene, a: THREE.PerspectiveCamera, b: THREE.PerspectiveCamera): void;
  dispose(): void;
}

function createRenderer(canvas: HTMLCanvasElement): RenderBackend {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.0;
  const capture = (scene: THREE.Scene, camera: THREE.Camera): string => {
    // draw first, then copy straight away: the drawing buffer is still valid in the same task
    r.render(scene, camera);
    const src = r.domElement;
    const tw = 480;
    const th = 270;
    const c = document.createElement('canvas');
    c.width = tw;
    c.height = th;
    const g = c.getContext('2d');
    if (!g || src.width < 2 || src.height < 2) return '';
    const sa = src.width / src.height;
    const ta = tw / th;
    let sw = src.width;
    let sh = src.height;
    let sx = 0;
    let sy = 0;
    if (sa > ta) {
      sw = src.height * ta;
      sx = (src.width - sw) / 2;
    } else {
      sh = src.width / ta;
      sy = (src.height - sh) / 2;
    }
    g.drawImage(src, sx, sy, sw, sh, 0, 0, tw, th);
    return c.toDataURL('image/jpeg', 0.8);
  };
  const renderViews = (scene: THREE.Scene, a: THREE.PerspectiveCamera, b: THREE.PerspectiveCamera): void => {
    const size = r.getSize(new THREE.Vector2());
    const portrait = size.y > size.x;
    const w = portrait ? size.x : size.x / 2;
    const h = portrait ? size.y / 2 : size.y;
    r.setScissorTest(true);
    const draw = (cam: THREE.PerspectiveCamera, x: number, y: number): void => {
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      r.setViewport(x, y, w, h);
      r.setScissor(x, y, w, h);
      r.render(scene, cam);
    };
    // left / top half is "a", right / bottom half is "b" (viewport y runs from the bottom)
    if (portrait) {
      draw(a, 0, h);
      draw(b, 0, 0);
    } else {
      draw(a, 0, 0);
      draw(b, w, 0);
    }
    r.setScissorTest(false);
    r.setViewport(0, 0, size.x, size.y);
  };
  Object.assign(r, { capture, renderViews });
  return r as unknown as RenderBackend;
}

export interface GameOptions {
  /** Which scene to start in. Scene 2 needs Scene 1 to have been completed (the menu enforces this). */
  scene?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  /**
   * Story mode (what the main menu always uses): when a scene completes, a short "Our journey continues..." card is shown and the next
   * scene starts by itself, all the way to the finale. Without it a scene ends on its own banner with buttons (used by the scene tests).
   */
  story?: boolean;
}

export interface GameSnapshot {
  scene: number;
  stage: number;
  controls: boolean;
  x: number;
  y: number;
  z: number;
  heading: number;
  attached: boolean;
  loaded: boolean;
  bubu: { x: number; y: number; z: number };
  trolley: { x: number; y: number; z: number };
  beacon: boolean;
  /** How far the entrance doors are open, in radians (0 = closed). */
  entranceOpen: number;
}

export class Game {
  readonly hud = new Store<HudState>({ ...INITIAL_HUD });
  readonly input = new Input();
  private audio = new AudioEngine();
  private renderer: RenderBackend;
  private scene = new THREE.Scene();
  private nav: Nav = buildNav();
  private world: World;
  private cam: CameraRig;
  private fx: HeartFx;
  private dudu: Actor;
  private bubu: Actor;
  private carryCase = makeSuitcase();
  private mover: Mover = { x: 0, z: 0, y: 0, heading: 0, ty: 0 };
  private trail: TrailPoint[] = [];
  private interactables: Interactable[] = [];
  private tweens: Tween[] = [];
  private timers: Timer[] = [];
  private raf = 0;
  private last = 0;
  private time = 0;
  private alive = true;
  private paused = false;
  private controls = false;
  private stage: Stage = Stage.Intro;
  private bubuFollow = false;
  private idleTime = 0;
  private bubuIdleSpot: { x: number; z: number } | null = null;
  private attached = false;
  private loaded = false;
  private trolleyPos = { x: POS.trolley.x, z: POS.trolley.z, y: 0 };
  private trolleyHeading = Math.PI;
  private indoorK = 0;
  private floor2Seen = false;
  private floor3Seen = false;
  private hintedTrolley = false;
  private startedAt = 0;
  private cabX = -70;
  private cabVel = 0;
  private speaker: Actor | null = null;
  private lineTime = 0;
  private lineMin = 0;
  private lineDone: (() => void) | null = null;
  private bubble: HTMLDivElement;
  private bubbleName: HTMLDivElement;
  private bubbleText: HTMLDivElement;
  private resizeObs: ResizeObserver;
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private focus = new THREE.Vector3();
  private toastTimer = 0;
  /** World position the on-screen guide arrow points to (null = no guidance). */
  private guideTarget: GuideTarget | null = null;
  private sceneId: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 = 1;
  private split: SplitViews | null = null;
  private photoSeq = 0;
  /** A scene's own Space-bar action (e.g. "Take a photograph"). */
  private customContext: { label: string; enabled: () => boolean; run: () => void } | null = null;
  private previewT = 0;
  private driving = false;
  private beaconSink: ((p: { x: number; z: number } | null) => void) | null = null;
  private home2: Home2 | null = null;
  private fastForwarding = false;
  private frameHooks: Array<(dt: number, t: number) => void> = [];
  private focusOverride: THREE.Vector3 | null = null;
  private sunScale = 1;
  private owned: Array<{ dispose(): void }> = [];
  private ambientOverride: number | null = null;
  private apartment: Apartment | null = null;
  private pendingPrompt: { res: () => void; restoreControls: boolean } | null = null;
  readonly dir: Director;

  constructor(
    private canvas: HTMLCanvasElement,
    private overlay: HTMLElement,
    renderer?: RenderBackend,
    private opts: GameOptions = {},
  ) {
    this.renderer = renderer ?? createRenderer(canvas);
    this.scene.fog = new THREE.Fog(0xf6cfae, 70, 260);

    this.world = createWorld(this.scene, this.nav);
    this.cam = new CameraRig(this.nav);
    this.fx = new HeartFx(this.scene);

    const duduRig = new BearRig(DUDU_SPEC, 'Dudu');
    const bubuRig = new BearRig(BUBU_SPEC, 'Bubu');
    this.dudu = new Actor(duduRig, 'Dudu');
    this.bubu = new Actor(bubuRig, 'Bubu');
    this.scene.add(duduRig.root, bubuRig.root);
    this.carryCase.scale.setScalar(1.1);
    this.carryCase.position.set(-0.78, 0, 0.1);
    this.carryCase.rotation.y = Math.PI / 2;
    this.carryCase.visible = false;
    duduRig.root.add(this.carryCase);
    duduRig.onStep = () => this.audio.footstep(this.surfaceFor(this.dudu), 1);
    bubuRig.onStep = () => {
      const d = Math.hypot(this.bubu.x - this.dudu.x, this.bubu.z - this.dudu.z);
      if (d < 9) this.audio.footstep(this.surfaceFor(this.bubu), 0.55);
    };

    // Speech bubble (DOM, positioned each frame)
    this.bubble = document.createElement('div');
    this.bubble.className = 'bubble';
    this.bubbleName = document.createElement('div');
    this.bubbleName.className = 'bubble-name';
    this.bubbleText = document.createElement('div');
    this.bubbleText.className = 'bubble-text';
    this.bubble.append(this.bubbleName, this.bubbleText);
    overlay.appendChild(this.bubble);

    this.interactables = [
      {
        id: 'entrance',
        x: POS.entrance.x,
        z: POS.entrance.z,
        y: 0,
        radius: 2.6,
        // Rectangular trigger zone on the pavement directly in front of the doors
        zone: { x0: -2.2, x1: 2.2, z0: -4.0, z1: -0.6 },
        label: 'E – Enter Building',
        touch: 'Enter Building',
        enabled: () => this.stage === Stage.Explore,
        run: () => void this.enterBuilding().catch(this.fail),
      },
      {
        id: 'trolley',
        x: POS.trolley.x,
        z: POS.trolley.z,
        y: 0,
        radius: 2.4,
        label: 'Press E to load the luggage',
        touch: 'Load',
        enabled: () => this.stage === Stage.Lobby && !this.loaded,
        run: () => void this.loadTrolley().catch(this.fail),
      },
      {
        id: 'knock',
        x: POS.knock.x,
        z: POS.knock.z,
        y: 8,
        radius: 2.6,
        label: 'Press E to knock',
        touch: 'Knock',
        enabled: () => this.stage === Stage.Door,
        run: () => void this.knockSequence().catch(this.fail),
      },
    ];

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(canvas.parentElement ?? canvas);
    this.resize();
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.dir = this.makeDirector();
  }

  // ---------- lifecycle ----------
  start(): void {
    this.audio.start();
    this.startedAt = performance.now();
    this.last = performance.now();
    this.hud.set({ ...INITIAL_HUD, fade: 1, hud: false, controls: false });
    this.raf = requestAnimationFrame(this.tick);
    void this.launch(this.opts.scene ?? 1).catch(this.fail);
  }

  dispose(): void {
    this.alive = false;
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.input.dispose();
    this.audio.dispose();
    this.fx.dispose();
    this.bubble.remove();
    for (const a of [this.dudu, this.bubu]) {
      a.rig.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach((mm) => mm.dispose());
      });
    }
    this.frameHooks = [];
    for (const o of this.owned) o.dispose();
    this.owned = [];
    this.apartment?.dispose();
    this.world.dispose();
    this.tweens = [];
    this.timers = [];
    this.renderer.dispose();
  }

  private fail = (e: unknown): void => {
    console.error('Game sequence error', e);
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.hud.set({ toast: 'Graphics were interrupted. Please reload the page.' });
  };

  private onVisibility = (): void => {
    if (document.hidden) this.pause();
  };

  private resize(): void {
    const host = this.canvas.parentElement ?? this.canvas;
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.cam.resize(w, h);
  }

  pause(): void {
    if (this.paused || this.stage === Stage.Done) return;
    this.paused = true;
    this.hud.set({ paused: true });
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.last = performance.now();
    this.input.clearQueues();
    this.hud.set({ paused: false });
  }

  setMusic(on: boolean): void {
    this.audio.setMusic(on);
    this.hud.set({ musicOn: on });
  }

  setSfx(on: boolean): void {
    this.audio.setSfx(on);
    this.hud.set({ sfxOn: on });
  }

  snapshot(): GameSnapshot {
    return {
      scene: this.sceneId,
      stage: this.stage,
      controls: this.controls,
      x: this.dudu.x,
      y: this.dudu.y,
      z: this.dudu.z,
      heading: this.dudu.heading,
      attached: this.attached,
      loaded: this.loaded,
      bubu: { x: this.bubu.x, y: this.bubu.y, z: this.bubu.z },
      trolley: { ...this.trolleyPos },
      beacon: this.world.beaconVisible(),
      entranceOpen: Math.abs(this.world.entranceDoors[0]?.pivot.rotation.y ?? 0),
    };
  }

  // ---------- async helpers ----------
  private wait(sec: number): Promise<void> {
    return new Promise((res) => this.timers.push({ t: sec, res }));
  }

  private tween(dur: number, fn: (u: number) => void): Promise<void> {
    return new Promise((res) => this.tweens.push({ t: 0, dur: Math.max(0.001, dur), fn, res }));
  }

  /** The camera move currently in flight (only one may drive the camera at a time). */
  private camTween: Tween | null = null;

  private cancelCamTween(): void {
    const t = this.camTween;
    if (!t) return;
    this.camTween = null;
    const i = this.tweens.indexOf(t);
    if (i >= 0) this.tweens.splice(i, 1);
    t.res(); // anything awaiting the old move simply carries on
  }

  private camMove(pos: THREE.Vector3, look: THREE.Vector3, dur: number): Promise<void> {
    this.cam.beginCine();
    // A new move starts from wherever the camera is now and replaces the previous one (no fighting tweens)
    this.cancelCamTween();
    const p0 = this.cam.cinePos.clone();
    const l0 = this.cam.cineLook.clone();
    return new Promise<void>((res) => {
      const t: Tween = {
        t: 0,
        dur: Math.max(0.001, dur),
        fn: (u) => {
          const e = easeInOut(u);
          this.cam.cinePos.lerpVectors(p0, pos, e);
          this.cam.cineLook.lerpVectors(l0, look, e);
        },
        res: () => {
          if (this.camTween === t) this.camTween = null;
          res();
        },
      };
      this.camTween = t;
      this.tweens.push(t);
    });
  }

  private camSet(pos: THREE.Vector3, look: THREE.Vector3): void {
    this.cam.beginCine();
    this.cancelCamTween();
    this.cam.cinePos.copy(pos);
    this.cam.cineLook.copy(look);
  }

  private v(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z);
  }

  private fade(to: number, dur: number): Promise<void> {
    const from = this.hud.get().fade;
    return this.tween(dur, (u) => this.hud.set({ fade: from + (to - from) * u }));
  }

  private setExpr(a: Actor, e: Expression): void {
    a.rig.setExpression(e);
  }

  private say(actor: Actor, text: string, expression?: Expression): Promise<void> {
    this.lineDone?.();
    if (expression) this.setExpr(actor, expression);
    this.speaker = actor;
    this.bubbleName.textContent = actor.name;
    this.bubbleText.textContent = text;
    this.bubble.className = `bubble show ${actor.name === 'Bubu' ? 'bubu' : 'dudu'}`;
    this.lineTime = 1.4 + text.length * 0.055;
    this.lineMin = 0.7;
    this.audio.blip();
    this.audio.setDuck(true);
    return new Promise((res) => {
      this.lineDone = () => {
        this.speaker = null;
        this.bubble.className = 'bubble';
        this.audio.setDuck(false);
        this.lineDone = null;
        res();
      };
    });
  }

  private toast(text: string, sec = 2.6): void {
    this.hud.set({ toast: text });
    this.toastTimer = sec;
  }

  private objective(text: string, subtitle: string | null = null, step?: number): void {
    this.hud.set({ objective: text, subtitle, ...(step !== undefined ? { step } : {}) });
    this.audio.ding();
  }

  private surfaceFor(a: Actor): 'pave' | 'wood' | 'stair' {
    if (a.x > 150) return 'wood';
    if (a.z > -4.3) return 'pave';
    if (a.x > 5 && a.y > 7.5) return 'wood';
    if (a.x > -5.4 && a.x < 1.4 && a.z < -15) return 'stair';
    return 'wood';
  }

  // ---------- scripted sequences ----------
  private seat(a: Actor, anchor: THREE.Object3D): void {
    anchor.add(a.rig.root);
    a.rig.root.position.set(0, 0, 0);
    a.rig.root.rotation.y = Math.PI / 2;
    a.external = true;
    a.poseOverride = 'sit';
  }

  private getOut(a: Actor): void {
    a.rig.root.updateWorldMatrix(true, false);
    this.scene.attach(a.rig.root);
    a.x = a.rig.root.position.x;
    a.y = a.rig.root.position.y;
    a.z = a.rig.root.position.z;
    a.heading = Math.PI / 2;
    a.external = false;
    a.poseOverride = null;
  }

  private async runIntro(): Promise<void> {
    const cab = this.world.cab;
    this.stage = Stage.Intro;
    this.controls = false;
    this.cabX = -70;
    cab.group.position.x = this.cabX;
    this.seat(this.dudu, cab.seatDudu);
    this.seat(this.bubu, cab.seatBubu);
    this.setExpr(this.dudu, 'happy');
    this.setExpr(this.bubu, 'excited');
    this.hud.set({ letterbox: true, hud: false, controls: false, fade: 1 });
    this.audio.startEngine();
    this.camSet(this.v(-52, 2.6, 13.5), this.v(-60, 1.4, 6.2));
    void this.fade(0, 1.6);

    const stopX = POS.cabStop.x;
    const startX = -70;
    await this.tween(7.0, (u) => {
      const e = 1 - Math.pow(1 - u, 2.2);
      this.cabX = startX + (stopX - startX) * e;
      const camX = -50 + 26 * easeInOut(u);
      this.cam.cinePos.set(camX, 2.4 - 0.5 * u, 13.2 - 2.2 * u);
      this.cam.cineLook.set(this.cabX + 1.0, 1.3, POS.cabStop.z - 0.4);
    });
    this.cabX = stopX;
    this.audio.setEngine(0, 0.35);
    await this.wait(0.5);

    // Door opens, they climb out
    await this.camMove(this.v(stopX - 3.2, 2.0, 10.4), this.v(stopX - 0.4, 1.5, POS.cabStop.z - 0.7), 1.6);
    this.audio.carDoor();
    await this.tween(0.7, (u) => {
      cab.door.rotation.y = -1.15 * easeOut(u);
    });
    const exitX = stopX - 0.15;
    this.getOut(this.dudu);
    this.carryCase.visible = true;
    const duduOut = (async () => {
      await this.dudu.walkTo(exitX, 5.3, 1.6, 1.0);
      await this.dudu.walkTo(stopX + 0.5, 3.9, 2.0, 0);
    })();
    await this.wait(0.7);
    this.getOut(this.bubu);
    const bubuOut = (async () => {
      await this.bubu.walkTo(exitX - 0.3, 5.3, 1.8, 1.0);
      await this.bubu.walkTo(stopX - 0.7, 2.7, 2.2, 0);
    })();
    await this.camMove(this.v(stopX - 5.5, 1.8, 7.6), this.v(stopX, 1.3, 4.4), 2.4);
    await Promise.all([duduOut, bubuOut]);

    // Two-shot dialogue, characters facing the camera
    await this.camMove(this.v(stopX - 6.6, 1.65, 3.3), this.v(stopX - 0.6, 1.35, 3.3), 1.4);
    const camTarget = this.cam.cinePos.clone();
    this.dudu.lookAt = camTarget;
    this.bubu.lookAt = camTarget;
    this.dudu.place(this.dudu.x, this.dudu.z, 0, this.dudu.heading);
    await this.wait(1.2);
    this.bubu.poseOverride = 'cheer';
    this.fx.burst(this.tmp.set(this.bubu.x, 1.9, this.bubu.z), 5);
    await this.say(this.bubu, 'We finally made it!', 'excited');
    this.bubu.poseOverride = null;
    await this.say(this.dudu, 'Our new beginning starts here.', 'happy');
    this.fx.burst(this.tmp.set(this.dudu.x, 1.9, this.dudu.z), 4);
    await this.wait(0.5);

    // Cab pulls away
    this.audio.setEngine(0.3, 0.5);
    const from = this.cabX;
    void this.tween(6.5, (u) => {
      this.cabX = from + (100 - from) * (u * u);
      this.audio.setEngine(Math.min(1, u * 1.6), 0.5 * (1 - u * 0.7));
    }).then(() => this.audio.stopEngine());
    cab.door.rotation.y = 0;
    this.audio.carDoor();
    await this.wait(1.2);

    // Hand control to the player
    this.dudu.lookAt = null;
    this.bubu.lookAt = null;
    await Promise.all([this.dudu.walkTo(stopX + 1.6, 3.2, 2.2), this.bubu.walkTo(stopX + 0.2, 2.5, 2.4)]);
    this.initTrail();
    this.bubuFollow = true;
    this.beginControl();
    this.cam.snapFollow(this.followTarget(), false);
    this.cam.beginCine();
    this.cam.cinePos.copy(this.cam.camera.position);
    this.cam.cineLook.set(stopX + 2, 1.3, 3);
    this.hud.set({ letterbox: false, hud: true, controls: true });
    this.stage = Stage.Explore;
    this.guideTarget = { x: POS.entrance.x, z: POS.entrance.z, label: 'Entrance' };
    this.world.setBeacon(true);
    this.objective('Objective: Enter your apartment building', "Let's get to our new home!", 0);
    await this.cam.toFollow(1.8);
  }

  private async enterBuilding(): Promise<void> {
    this.endControl();
    this.stage = Stage.LobbyCine;
    this.hud.set({ prompt: null, promptTouch: null, context: null, letterbox: true, subtitle: null });
    this.audio.blip();
    this.cam.beginCine();
    this.cam.cinePos.copy(this.cam.camera.position);
    this.guideTarget = null;
    this.world.setBeacon(false);
    this.hud.set({ guide: null });
    const open = this.openEntrance();
    const entering = Promise.all([
      (async () => {
        await this.dudu.walkTo(0.1, -3.0, 2.4);
        await open;
        await this.dudu.walkTo(0.5, -5.6, 2.4);
        await this.dudu.walkTo(1.0, -8.2, 2.2);
      })(),
      (async () => {
        await this.bubu.walkTo(-1.0, -2.7, 2.6);
        await open;
        await this.bubu.walkTo(-0.9, -5.3, 2.5);
        await this.bubu.walkTo(-1.0, -8.6, 2.2);
      })(),
    ]);
    await this.camMove(this.v(0.3, 2.1, -1.6), this.v(0, 1.4, -8), 2.2);
    await this.camMove(this.v(0.4, 1.75, -5.0), this.v(0.0, 1.45, -8.2), 2.4);
    await entering;
    const lookPoint = this.cam.cinePos.clone();
    this.dudu.lookAt = lookPoint;
    this.bubu.lookAt = lookPoint;
    await this.wait(0.8);
    this.dudu.poseOverride = 'look';
    this.bubu.poseOverride = 'look';
    await this.wait(2.0);
    this.dudu.poseOverride = null;
    this.bubu.poseOverride = null;
    await this.say(this.bubu, "It's really nice here!", 'excited');
    await this.say(this.dudu, 'Wait until you see our home.', 'happy');
    this.dudu.lookAt = null;
    this.bubu.lookAt = null;
    this.setExpr(this.bubu, 'happy');

    await Promise.all([this.dudu.walkTo(-5.2, -8.2, 2.3), this.bubu.walkTo(-4.2, -7.0, 2.4)]);
    this.initTrail();
    this.beginControl();
    this.stage = Stage.Lobby;
    this.hud.set({ letterbox: false });
    this.objective('Objective: Take the luggage to the third floor.', 'Load your luggage onto the trolley.', 1);
    await this.cam.toFollow(1.6);
  }

  /** Swing both lobby doors inwards. */
  private openEntrance(): Promise<void> {
    this.audio.doorOpen();
    const doors = this.world.entranceDoors;
    return this.tween(1.0, (u) => {
      const e = easeInOut(u);
      for (const d of doors) d.pivot.rotation.y = -d.side * 1.5 * e;
    });
  }

  /** Points the HUD arrow at guideTarget, relative to where the camera is looking. */
  private updateGuide(): void {
    const target = this.guideTarget;
    const h = this.hud.get();
    if (!target || !this.controls || h.prompt) {
      if (h.guide) this.hud.set({ guide: null });
      return;
    }
    this.cam.camera.getWorldDirection(this.tmp);
    const camYaw = Math.atan2(this.tmp.x, this.tmp.z);
    const dx = target.x - this.dudu.x;
    const dz = target.z - this.dudu.z;
    let rel = Math.atan2(dx, dz) - camYaw;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const angle = -rel;
    const dist = Math.round(Math.hypot(dx, dz));
    const g = h.guide;
    if (!g || Math.abs(g.angle - angle) > 0.03 || g.dist !== dist || g.label !== target.label) this.hud.set({ guide: { angle, dist, label: target.label } });
  }

  private async loadTrolley(): Promise<void> {
    this.endControl();
    this.hud.set({ prompt: null, promptTouch: null });
    const h = this.trolleyHeading;
    const bx = this.trolleyPos.x - Math.sin(h) * TROLLEY_DIST;
    const bz = this.trolleyPos.z - Math.cos(h) * TROLLEY_DIST;
    await this.dudu.walkTo(bx, bz, 2.4, 0);
    this.dudu.heading = h;
    this.dudu.poseOverride = 'reach';
    await this.wait(0.5);
    this.carryCase.visible = false;
    this.world.trolley.suitcase.visible = true;
    this.audio.wheels(1);
    this.dudu.poseOverride = null;
    this.loaded = true;
    this.attached = true;
    this.stage = Stage.Stairs;
    this.beginControl();
    this.mover.ty = this.trolleyPos.y;
    this.objective('Take the luggage to Floor 3.', 'Push the trolley up the stairs. Press Space to hold or release it.', 1);
    this.setExpr(this.bubu, 'happy');
    this.setExpr(this.dudu, 'happy');
  }

  private async holdTrolley(): Promise<void> {
    this.endControl();
    const h = this.trolleyHeading;
    const tp = this.trolleyPos;
    const bx = tp.x - Math.sin(h) * TROLLEY_DIST;
    const bz = tp.z - Math.cos(h) * TROLLEY_DIST;
    await this.dudu.walkTo(bx, bz, 2.2, tp.y);
    this.dudu.heading = h;
    this.attached = true;
    this.beginControl();
    this.mover.ty = tp.y;
  }

  private releaseTrolley(): void {
    this.attached = false;
    this.trolleyHeading = this.mover.heading;
    this.mover.ty = this.mover.y;
  }

  private arriveFloor3(): void {
    this.stage = Stage.Door;
    this.hud.set({ subtitle: null });
    this.objective('Objective: Reach your apartment.', null, 2);
    this.toast('Floor 3');
    this.bubuFollow = false;
    this.bubu.lookAt = null;
    void this.bubu.walkTo(3.7, -9.4, 2.6, 8).then(() => {
      this.bubu.lookAt = this.tmp2.set(5, 8, -11.5).clone();
      this.setExpr(this.bubu, 'happy');
    });
  }

  private async knockSequence(): Promise<void> {
    this.endControl();
    this.stage = Stage.Knocking;
    this.hud.set({ prompt: null, promptTouch: null, context: null, letterbox: true, subtitle: null });
    if (this.attached) this.releaseTrolley();
    this.bubu.lookAt = null;
    this.cam.beginCine();
    this.cam.cinePos.copy(this.cam.camera.position);
    const camP = this.v(0.2, 9.7, -8.9);
    const camL = this.v(4.4, 9.3, -11.4);
    void this.camMove(camP, camL, 2.0);
    await this.dudu.walkTo(3.6, -10.9, 2.0, 8);
    this.dudu.lookAt = this.v(5.2, 8, -10.9);
    await this.wait(0.7);
    this.dudu.poseOverride = 'knock';
    this.audio.knock();
    await this.wait(0.9);
    this.dudu.poseOverride = null;
    await this.wait(1.1);
    this.setExpr(this.bubu, 'shy');
    await this.wait(0.9);
    this.setExpr(this.bubu, 'excited');
    await this.bubu.walkTo(4.15, -12.3, 2.2, 8);
    this.bubu.heading = Math.PI / 2;
    this.bubu.poseOverride = 'openDoor';
    await this.wait(0.6);
    this.audio.doorOpen();
    this.nav.setWallEnabled('aptDoor', false);
    const door = this.world.aptDoor;
    void this.tween(1.8, (u) => {
      door.rotation.y = -1.75 * easeInOut(u);
      this.world.doorLight.intensity = 90 * easeInOut(u);
      this.world.aptLight.intensity = 6 + 110 * easeInOut(u);
    });
    await this.wait(1.2);
    this.bubu.poseOverride = null;
    await this.say(this.bubu, 'Welcome home, Dudu!', 'excited');
    this.dudu.lookAt = null;
    this.setExpr(this.dudu, 'love');
    await this.say(this.dudu, 'Home at last.', 'love');
    this.hud.set({ step: 3 });
    await this.finalCinematic();
  }

  private async finalCinematic(): Promise<void> {
    this.stage = Stage.Final;
    this.setExpr(this.dudu, 'happy');
    this.setExpr(this.bubu, 'happy');
    void this.camMove(this.v(2.4, 9.7, -8.6), this.v(8.0, 9.1, -11.6), 2.2);
    const d = (async () => {
      await this.dudu.walkTo(6.4, -11.4, 1.9, 8);
      await this.dudu.walkTo(9.6, -11.4, 1.9, 8);
    })();
    const b = (async () => {
      await this.wait(0.7);
      await this.bubu.walkTo(5.8, -11.9, 2.0, 8);
      await this.bubu.walkTo(8.4, -12.0, 2.0, 8);
    })();
    await Promise.all([d, b]);
    await this.camMove(this.v(7.4, 9.7, -7.2), this.v(9.2, 9.1, -11.6), 1.6);
    this.dudu.poseOverride = 'look';
    this.bubu.poseOverride = 'look';
    await this.wait(2.6);
    this.dudu.poseOverride = null;
    this.bubu.poseOverride = null;

    // Bubu comes close; they face the camera
    const finalCam = this.v(10.4, 9.55, -6.9);
    await this.camMove(finalCam, this.v(10.4, 9.2, -11.4), 1.8);
    this.dudu.lookAt = finalCam.clone();
    this.bubu.lookAt = finalCam.clone();
    await Promise.all([this.dudu.walkTo(9.8, -11.4, 1.6, 8), this.bubu.walkTo(10.95, -11.4, 1.6, 8)]);
    await this.wait(0.8);
    this.dudu.poseOverride = 'hold';
    this.bubu.poseOverride = 'hold';
    this.setExpr(this.dudu, 'love');
    this.setExpr(this.bubu, 'shy');
    this.audio.chime();
    this.fx.burst(this.tmp.set(10.4, 2.2, -11.4), 10);
    // Slow push-in, then fade
    const p0 = this.cam.cinePos.clone();
    const l0 = this.cam.cineLook.clone();
    const closePos = this.v(10.4, 9.35, -9.0);
    const closeLook = this.v(10.4, 9.35, -11.4);
    let burstAt = 0;
    await this.tween(5.0, (u) => {
      const e = easeInOut(u);
      this.cam.cinePos.lerpVectors(p0, closePos, e);
      this.cam.cineLook.lerpVectors(l0, closeLook, e);
      if (u > burstAt) {
        this.fx.burst(this.tmp.set(10.4 + (Math.random() - 0.5) * 0.8, 2.1, -11.4), 2);
        burstAt += 0.22;
      }
      if (u > 0.55) this.setExpr(this.bubu, 'happy');
    });
    await this.fade(1, 1.6);
    this.stage = Stage.Done;
    this.hud.set({ letterbox: false, hud: false, controls: false, step: 4 });
    const seconds = Math.round((performance.now() - this.startedAt) / 1000);
    updateSave({ scene1Complete: true, completedAt: new Date().toISOString(), seconds });
    this.audio.chime();
    this.showCompletion(1, { title: 'MISSION 1 – SCENE 1 COMPLETE', sub: 'Our new journey begins.', scene: 1 });
    void this.fade(0.35, 1.2);
  }

  // ---------- control ----------
  private followTarget(): { x: number; y: number; z: number; heading: number } {
    return { x: this.dudu.x, y: this.dudu.y, z: this.dudu.z, heading: this.dudu.heading };
  }

  private beginControl(): void {
    this.mover.x = this.dudu.x;
    this.mover.z = this.dudu.z;
    this.mover.y = this.dudu.y;
    this.mover.heading = this.dudu.heading;
    this.mover.ty = this.attached ? this.trolleyPos.y : this.dudu.y;
    this.dudu.goal = null;
    this.dudu.lookAt = null;
    this.controls = true;
    this.bubuFollow = true;
    this.input.clearQueues();
  }

  private endControl(): void {
    this.controls = false;
    this.bubuFollow = false;
    this.dudu.goal = null;
    this.bubu.goal = null;
    this.hud.set({ prompt: null, promptTouch: null, context: null });
  }

  private initTrail(): void {
    this.trail = [
      { x: this.bubu.x, z: this.bubu.z, y: this.bubu.y },
      { x: this.dudu.x, z: this.dudu.z, y: this.dudu.y },
    ];
  }

  private updateTrail(): void {
    const t = this.trail[this.trail.length - 1];
    if (!t || Math.hypot(this.dudu.x - t.x, this.dudu.z - t.z) > 0.15) {
      this.trail.push({ x: this.dudu.x, z: this.dudu.z, y: this.dudu.y });
      if (this.trail.length > 320) this.trail.shift();
    }
  }

  private updateBubuFollow(dt: number): void {
    const b = this.bubu;
    const d = this.dudu;
    this.updateTrail();
    const FOLLOW = 1.7;
    let acc = 0;
    let px = d.x;
    let pz = d.z;
    let py = d.y;
    let tx = px;
    let tz = pz;
    let ty = py;
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const p = this.trail[i];
      if (!p) continue;
      const seg = Math.hypot(px - p.x, pz - p.z);
      if (acc + seg >= FOLLOW && seg > 1e-6) {
        const u = (FOLLOW - acc) / seg;
        tx = px + (p.x - px) * u;
        tz = pz + (p.z - pz) * u;
        ty = py + (p.y - py) * u;
        break;
      }
      acc += seg;
      px = p.x;
      pz = p.z;
      py = p.y;
      tx = px;
      tz = pz;
      ty = py;
    }

    // When Dudu is idle in the open, Bubu steps up beside him
    this.idleTime = Math.abs(d.speed) < 0.1 ? this.idleTime + dt : 0;
    if (this.idleTime > 0.5 && !this.attached) {
      if (!this.bubuIdleSpot) {
        const sx = Math.cos(d.heading);
        const sz = -Math.sin(d.heading);
        const cx = d.x - sx * 0.95 - Math.sin(d.heading) * 0.5;
        const cz = d.z - sz * 0.95 - Math.cos(d.heading) * 0.5;
        const nearFloor = Math.abs(d.y / 4 - Math.round(d.y / 4)) < 0.02;
        if (nearFloor && this.nav.surfaceHeight(cx, cz, d.y) !== null && !this.nav.blocked(cx, cz, d.y, 0.5)) this.bubuIdleSpot = { x: cx, z: cz };
      }
      if (this.bubuIdleSpot) {
        tx = this.bubuIdleSpot.x;
        tz = this.bubuIdleSpot.z;
        ty = d.y;
      }
    } else this.bubuIdleSpot = null;

    const dx = tx - b.x;
    const dz = tz - b.z;
    const dist = Math.hypot(dx, dz);
    const distToDudu = Math.hypot(d.x - b.x, d.z - b.z);
    let speed = 0;
    if (dist > 0.18) speed = distToDudu > 3.2 ? RUN * 1.05 : Math.min(3.4, 0.8 + dist * 2.6);
    if (distToDudu < 1.0) speed = 0;
    if (speed > 0) {
      const ox = b.x;
      const oz = b.z;
      b.heading += turnDelta(b.heading, Math.atan2(dx, dz)) * Math.min(1, dt * 10);
      const step = Math.min(dist, speed * dt);
      b.x += (dx / dist) * step;
      b.z += (dz / dist) * step;
      // In the furnished apartment Bubu never walks into furniture
      if (this.sceneId >= 2 && this.nav.blocked(b.x, b.z, b.y, 0.3)) {
        b.x = ox;
        b.z = oz;
        speed = 0;
      }
    }
    // Never overlap Dudu: in the apartment Bubu is gently nudged aside if he walks into her
    if (this.sceneId >= 2) {
      const sx = b.x - d.x;
      const sz = b.z - d.z;
      const sd = Math.hypot(sx, sz);
      if (sd < 0.8) {
        const push = (0.8 - sd) * Math.min(1, dt * 12);
        const ux = sd > 1e-4 ? sx / sd : 1;
        const uz = sd > 1e-4 ? sz / sd : 0;
        const nx = b.x + ux * push;
        const nz = b.z + uz * push;
        if (!this.nav.blocked(nx, nz, b.y, 0.3)) {
          b.x = nx;
          b.z = nz;
        }
      }
    }
    b.y += (ty - b.y) * Math.min(1, dt * 12);
    b.speed += (speed - b.speed) * Math.min(1, dt * 10);
    if (speed === 0) {
      b.faceTowards(d.x, d.z, dt, 5);
    }
    b.rig.running = speed > WALK + 0.8;
  }

  private updatePlayer(dt: number): void {
    const inp = this.input;
    const dudu = this.dudu;
    const run = inp.run && !this.attached;
    const fwd = inp.forward;
    const turn = inp.turn;
    let speed = this.attached ? PUSH : run ? RUN : WALK;
    if (fwd < 0) speed *= 0.55;
    const trav = stepMover(this.nav, this.mover, fwd, turn, speed, dt, this.attached);
    dudu.x = this.mover.x;
    dudu.z = this.mover.z;
    dudu.y = this.mover.y;
    dudu.heading = this.mover.heading;
    const v = trav / Math.max(dt, 1e-4);
    dudu.speed += (v - dudu.speed) * Math.min(1, dt * 14);
    if (Math.abs(dudu.speed) < 0.05) dudu.speed = 0;
    dudu.rig.running = run && fwd > 0;
    if (this.attached) this.world.trolley.wheels.forEach((w) => (w.rotation.x += trav / 0.11));
  }

  private nearTrolley(): boolean {
    const d = Math.hypot(this.dudu.x - this.trolleyPos.x, this.dudu.z - this.trolleyPos.z);
    return d < 2.6 && Math.abs(this.dudu.y - this.trolleyPos.y) < 1.2;
  }

  private updateInteraction(): void {
    if (!this.controls) return;
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const it of this.interactables) {
      if (!it.enabled()) continue;
      const dist = Math.hypot(this.dudu.x - it.x, this.dudu.z - it.z);
      const z = it.zone;
      const inside = z
        ? this.dudu.x >= z.x0 && this.dudu.x <= z.x1 && this.dudu.z >= z.z0 && this.dudu.z <= z.z1
        : dist < it.radius;
      if (inside && Math.abs(this.dudu.y - it.y) < 2 && dist < bestD) {
        best = it;
        bestD = dist;
      }
    }
    const h = this.hud.get();
    const prompt = best ? best.label : null;
    if (h.prompt !== prompt) this.hud.set({ prompt, promptTouch: best ? best.touch : null });

    let context: string | null = null;
    if (this.loaded && this.stage === Stage.Stairs) {
      if (this.attached) context = 'Release';
      else if (this.nearTrolley()) context = 'Hold';
    }
    if (!context && this.customContext?.enabled()) context = this.customContext.label;
    if (h.context !== context) this.hud.set({ context });

    if (this.input.takeInteract() && best) {
      this.audio.blip();
      best.run();
    }
    if (this.input.takeContext() && context) {
      if (this.customContext && context === this.customContext.label) this.customContext.run();
      else if (this.attached) this.releaseTrolley();
      else void this.holdTrolley().catch(this.fail);
    }
  }

  private checkStairs(): void {
    if (this.stage !== Stage.Stairs) return;
    const y = this.dudu.y;
    if (!this.floor2Seen && y >= 3.85) {
      this.floor2Seen = true;
      this.toast('Floor 2');
      this.audio.ding();
      void this.say(this.bubu, 'One more floor!', 'excited');
    }
    if (y >= 7.85) {
      if (this.loaded && this.trolleyPos.y >= 7.5 && (this.attached ? this.mover.ty >= 7.5 : true)) {
        if (!this.floor3Seen) {
          this.floor3Seen = true;
          this.arriveFloor3();
        }
      } else if (!this.hintedTrolley) {
        this.hintedTrolley = true;
        this.hud.set({ subtitle: 'Bring the luggage trolley up with you.' });
      }
    }
  }

  // ---------- Scene 2 plumbing ----------
  private isIndoor(): boolean {
    return (this.dudu.z < -4.4 && Math.abs(this.dudu.x) < 16) || (this.dudu.x > 150 && this.dudu.z < 20);
  }

  private ensureApartment(): Apartment {
    if (!this.apartment) this.apartment = createApartment(this.scene, this.nav);
    return this.apartment;
  }

  // ---------- the story manager: one chronological story, scenes chain by themselves ----------
  /** Scenes whose successor has already been started (a scene can never trigger its successor twice). */
  private advanced = new Set<number>();
  private skipCredits = false;

  /** Starts a scene (or the finale) by its story id. The only place that maps story ids onto scene scripts. */
  private launch(id: StepId): Promise<void> {
    if (this.opts.story) updateSave({ storyScene: id, storyStarted: true });
    switch (id) {
      case 1:
        return this.runIntro();
      case 2:
        return this.beginScene2();
      case 3:
        return this.beginScene3();
      case 4:
        return this.beginScene4();
      case 5:
        return this.beginMission2();
      case 6:
        return this.beginMission2b();
      case 7:
        return this.beginMission2c();
      case 8:
        return this.beginMission2d();
      case 9:
        return this.beginMission2e();
      case FINALE:
        return this.runFinale();
    }
  }

  /** Records the scene's mandatory objectives as done (the script only gets here after the player performed each of them). */
  private recordObjectives(id: SceneId): void {
    const have = new Set(loadSave().objectives ?? []);
    for (const o of sceneDef(id).required) have.add(`${id}:${o}`);
    updateSave({ objectives: [...have] });
  }

  /** The end of a scene. Story mode: a card with no buttons, then the next scene by itself. Otherwise: the banner with its buttons. */
  private showCompletion(id: SceneId, banner: Banner | null, holdSeconds = 4.2): void {
    this.recordObjectives(id);
    if (!this.opts.story) {
      if (banner) this.hud.set({ banner });
      return;
    }
    if (banner) this.hud.set({ banner: { ...banner, auto: true } });
    void this.advanceStory(id, holdSeconds).catch(this.fail);
  }

  private async advanceStory(from: SceneId, holdSeconds: number): Promise<void> {
    if (this.advanced.has(from)) return;
    this.advanced.add(from);
    const next = nextStep(from);
    await this.wait(holdSeconds);
    if (!this.alive) return;
    await this.fade(1, 1.0);
    if (!this.alive) return;
    this.hud.set({ banner: null });
    await this.launch(next);
  }

  /** After the last scene: "Our story continues...", the credits, then the completion screen. */
  private async runFinale(): Promise<void> {
    this.sceneId = FINALE;
    this.stage = Stage.Done;
    this.paused = false;
    this.skipCredits = false;
    this.audio.setCity(0);
    this.audio.stopEngine();
    this.hud.set({ letterbox: false, hud: false, controls: false, banner: null, title: null, calendar: null, fade: 1, finale: { phase: 'title' } });
    await this.wait(7);
    if (!this.alive) return;
    this.hud.set({ finale: { phase: 'credits' } });
    for (let t = 0; t < CREDITS_SECONDS && !this.skipCredits; t += 0.25) {
      await this.wait(0.25);
      if (!this.alive) return;
    }
    updateSave({ storyDone: true, storyScene: FINALE });
    this.audio.chime();
    this.hud.set({ finale: { phase: 'done' } });
  }

  /** The player skipped the credits. */
  skipCreditRoll(): void {
    this.skipCredits = true;
  }

  /** Called from the Scene 1 completion banner (same Game instance, so Dudu and Bubu carry over). */
  async continueToScene2(): Promise<void> {
    if (this.stage !== Stage.Done || this.sceneId === 2) return;
    this.hud.set({ banner: null });
    await this.fade(1, 0.9);
    await this.beginScene2();
  }

  /** Shared set-up for the two scenes that take place in the apartment. */
  private enterApartment(id: 2 | 3, mission: string, steps: number): Apartment {
    const apt = this.ensureApartment();
    this.sceneId = id;
    this.stage = id === 2 ? Stage.Scene2 : Stage.Scene3;
    this.paused = false;
    // The apartment has its own lighting rig: the street lights go off so the shader stays cheap
    for (const l of this.world.lights) l.visible = false;
    for (const l of apt.lights) l.visible = true;
    this.world.setOutdoor(false);
    this.world.setBeacon(false);
    this.ambientOverride = null;
    this.guideTarget = null;
    for (const a of [this.dudu, this.bubu]) {
      a.goal = null;
      a.lookAt = null;
      a.poseOverride = null;
      a.external = false;
      a.speed = 0;
    }
    this.carryCase.visible = false;
    this.attached = false;
    this.controls = false;
    this.bubuFollow = false;
    this.audio.stopEngine();
    this.input.clearQueues();
    this.hud.set({
      mission,
      banner: null,
      hud: false,
      controls: false,
      letterbox: true,
      prompt: null,
      promptTouch: null,
      context: null,
      guide: null,
      floor: null,
      subtitle: null,
      objective: '',
      step: 0,
      steps,
      fade: 1,
    });
    this.startedAt = performance.now();
    return apt;
  }

  private async beginScene2(): Promise<void> {
    const apt = this.enterApartment(2, 'MISSION 1 – OUR FIRST NIGHT AT HOME', 5);
    await runScene2(this.dir, apt);
    if (!this.alive) return;
    this.stage = Stage.Done;
    this.hud.set({ letterbox: false, hud: false, controls: false, step: 5 });
    const seconds = Math.round((performance.now() - this.startedAt) / 1000);
    updateSave({ scene2Complete: true, completedAt: new Date().toISOString(), seconds });
    this.audio.chime();
    this.showCompletion(2, { title: 'MISSION 1 – SCENE 2 COMPLETE', sub: 'Our first night in our new home.', scene: 2 });
    void this.fade(0.35, 1.2);
  }

  /** Called from the Scene 2 completion banner (same Game instance: the bears are already in bed). */
  async continueToScene3(): Promise<void> {
    if (this.stage !== Stage.Done || this.sceneId !== 2) return;
    this.hud.set({ banner: null });
    await this.fade(1, 0.9);
    await this.beginScene3();
  }

  private async beginScene3(): Promise<void> {
    const apt = this.enterApartment(3, 'MISSION 1 – A DAY TOGETHER', 6);
    for (const l of apt.kitchen.extraLamps) l.visible = false;
    apt.enableDaylight(true);
    await runScene3(this.dir, apt);
    if (!this.alive) return;
    this.stage = Stage.Done;
    this.audio.setBirds(0);
    this.audio.setNight(0);
    this.audio.setPlayful(false);
    this.hud.set({ letterbox: false, hud: false, controls: false, step: 6 });
    const seconds = Math.round((performance.now() - this.startedAt) / 1000);
    updateSave({ scene3Complete: true, completedAt: new Date().toISOString(), seconds });
    this.audio.chime();
    this.showCompletion(3, { title: 'MISSION 1 – SCENE 3 COMPLETE', sub: "Every day is beautiful when I'm with you.", scene: 3 }, 4.5);
    void this.fade(0.35, 1.2);
    if (!this.opts.story) {
      // Scene 4 follows automatically (no input needed): let the completion card breathe, then continue
      void this.wait(4.5).then(() => {
        if (this.alive) void this.continueToScene4().catch(this.fail);
      });
    }
  }

  /** Scene 4 starts by itself after Scene 3's completion card. */
  async continueToScene4(): Promise<void> {
    if (this.stage !== Stage.Done || this.sceneId !== 3) return;
    this.hud.set({ banner: null });
    await this.fade(1, 1.0);
    await this.beginScene4();
  }

  private async beginScene4(): Promise<void> {
    const apt = this.ensureApartment();
    this.sceneId = 4;
    this.stage = Stage.Scene4;
    this.paused = false;
    this.ambientOverride = null;
    this.guideTarget = null;
    this.sunScale = 1;
    this.focusOverride = null;
    for (const a of [this.dudu, this.bubu]) {
      a.goal = null;
      a.lookAt = null;
      a.poseOverride = null;
      a.external = false;
      a.speed = 0;
      a.rig.root.visible = true;
    }
    this.carryCase.visible = false;
    this.attached = false;
    this.controls = false;
    this.bubuFollow = false;
    this.audio.stopEngine();
    this.input.clearQueues();
    this.hud.set({
      mission: 'MISSION 1 – A BIGGER DREAM',
      banner: null,
      hud: false,
      controls: false,
      letterbox: true,
      prompt: null,
      promptTouch: null,
      context: null,
      guide: null,
      floor: null,
      subtitle: null,
      objective: '',
      calendar: null,
      endButtons: false,
      step: 0,
      steps: 7,
      fade: 1,
    });
    this.startedAt = performance.now();
    await runScene4({
      d: this.dir,
      scene: this.scene,
      nav: this.nav,
      world: this.world,
      oldApt: apt,
      own: <T extends { dispose(): void }>(x: T): T => {
        this.owned.push(x);
        return x;
      },
    });
    this.home2 = scene4Probe.home;
    if (!this.alive) return;
    // Title card over the final wide shot, then a slow fade to black
    this.hud.set({ letterbox: false, hud: false, controls: false, calendar: null, step: 7 });
    this.audio.chime();
    this.hud.set({ banner: { title: 'A NEW CHAPTER BEGINS', sub: "Every new beginning is beautiful when we're together.", scene: 4 } });
    await this.wait(5.5);
    await this.fade(1, 2.6);
    if (!this.alive) return;
    this.hud.set({ banner: null });
    this.stage = Stage.Done;
    const seconds = Math.round((performance.now() - this.startedAt) / 1000);
    updateSave({ scene4Complete: true, home: '2bhk', completedAt: new Date().toISOString(), seconds });
    if (this.opts.story) this.showCompletion(4, null, 0.8);
    else {
      this.recordObjectives(4);
      this.hud.set({ endButtons: true });
    }
  }

  /** Called from the Scene 4 end card ("Continue to Mission 2"). Same Game instance, so Dudu and Bubu carry over. */
  async continueToMission2(): Promise<void> {
    if (this.stage !== Stage.Done || this.sceneId !== 4) return;
    this.hud.set({ endButtons: false });
    await this.fade(1, 0.9);
    await this.beginMission2();
  }

  /** Mission 2 - Scene 1: Our Everyday Routine (wake-up, gym, breakfast, commute, evening, dinner, bedtime). */
  private async beginMission2(): Promise<void> {
    this.sceneId = 5;
    this.stage = Stage.Mission2Scene1;
    this.paused = false;
    for (const l of this.world.lights) l.visible = false;
    this.world.setOutdoor(false);
    this.world.setBeacon(false);
    this.ambientOverride = null;
    this.guideTarget = null;
    this.sunScale = 1;
    this.focusOverride = null;
    this.interactables.length = 0;
    for (const a of [this.dudu, this.bubu]) {
      a.goal = null;
      a.lookAt = null;
      a.poseOverride = null;
      a.external = false;
      a.speed = 0;
      a.rig.root.visible = true;
    }
    this.carryCase.visible = false;
    this.attached = false;
    this.controls = false;
    this.bubuFollow = false;
    this.audio.stopEngine();
    this.input.clearQueues();
    this.input.clearActions();
    if (this.apartment) this.apartment.group.visible = false;
    this.hud.set({
      mission: 'MISSION 2 – OUR EVERYDAY ROUTINE',
      banner: null,
      endButtons: false,
      workout: null,
      hud: false,
      controls: false,
      letterbox: true,
      prompt: null,
      promptTouch: null,
      context: null,
      guide: null,
      floor: null,
      subtitle: null,
      objective: '',
      calendar: null,
      step: 0,
      steps: 7,
      fade: 1,
    });
    this.startedAt = performance.now();
    try {
      await runMission2({
        d: this.dir,
        scene: this.scene,
        nav: this.nav,
        world: this.world,
        home: this.home2,
        onHome: (h) => {
          this.home2 = h;
        },
        own: <T extends { dispose(): void }>(x: T): T => {
          this.owned.push(x);
          return x;
        },
      });
    } finally {
      this.beaconSink = null;
    }
    if (!this.alive) return;
    this.hud.set({ letterbox: false, hud: false, controls: false, workout: null, calendar: null, step: 7, guide: null });
    this.audio.chime();
    this.showCompletion(5, { title: 'MISSION 2 – SCENE 1 COMPLETE', sub: 'Our little everyday moments become our favourite memories.', scene: 5 });
    this.stage = Stage.Done;
    const seconds = Math.round((performance.now() - this.startedAt) / 1000);
    updateSave({ m2s1Complete: true, home: '2bhk', completedAt: new Date().toISOString(), seconds });
  }

  /** Called from the Mission 2 - Scene 1 banner ("Continue to Mission 2 – Scene 2"). */
  async continueToMission2b(): Promise<void> {
    if (this.stage !== Stage.Done || this.sceneId !== 5) return;
    this.hud.set({ banner: null });
    await this.fade(1, 0.9);
    await this.beginMission2b();
  }

  /** Mission 2 - Scene 2: A New Journey (motorcycle farewell, the XUV 3XO, the temple, the drive home, dinner, goodbye). */
  private async beginMission2b(): Promise<void> {
    this.sceneId = 6;
    this.stage = Stage.Mission2Scene2;
    this.paused = false;
    for (const l of this.world.lights) l.visible = false;
    this.world.setOutdoor(false);
    this.world.setBeacon(false);
    this.ambientOverride = null;
    this.guideTarget = null;
    this.sunScale = 1;
    this.focusOverride = null;
    this.interactables.length = 0;
    for (const a of [this.dudu, this.bubu]) {
      a.goal = null;
      a.lookAt = null;
      a.poseOverride = null;
      a.external = false;
      a.speed = 0;
      a.y = 0;
      a.rig.root.visible = true;
      a.rig.root.removeFromParent();
      this.scene.add(a.rig.root);
    }
    this.carryCase.visible = false;
    this.attached = false;
    this.controls = false;
    this.bubuFollow = false;
    this.driving = false;
    this.audio.stopEngine();
    this.input.clearQueues();
    this.input.clearActions();
    if (this.apartment) this.apartment.group.visible = false;
    this.hud.set({
      mission: 'MISSION 2 – A NEW JOURNEY',
      banner: null,
      endButtons: false,
      workout: null,
      hud: false,
      controls: false,
      letterbox: true,
      prompt: null,
      promptTouch: null,
      context: null,
      guide: null,
      floor: null,
      subtitle: null,
      objective: '',
      calendar: null,
      driving: null,
      title: null,
      step: 0,
      steps: 6,
      fade: 1,
    });
    this.startedAt = performance.now();
    try {
      await runMission2b({
        d: this.dir,
        scene: this.scene,
        nav: this.nav,
        world: this.world,
        home: this.home2,
        onHome: (h) => {
          this.home2 = h;
        },
        own: <T extends { dispose(): void }>(x: T): T => {
          this.owned.push(x);
          return x;
        },
      });
    } finally {
      this.beaconSink = null;
      this.driving = false;
    }
    if (!this.alive) return;
    this.hud.set({ letterbox: false, hud: false, controls: false, driving: null, step: 6, guide: null, title: null });
    this.audio.chime();
    this.showCompletion(6, { title: 'MISSION 2 – SCENE 2 COMPLETE', sub: 'New memories, new journeys, and the people who make life beautiful.', scene: 6 });
    this.stage = Stage.Done;
    const seconds = Math.round((performance.now() - this.startedAt) / 1000);
    updateSave({ m2s2Complete: true, home: '2bhk', completedAt: new Date().toISOString(), seconds });
  }

  /** Called from the Mission 2 - Scene 2 banner ("Continue to Mission 2 – Scene 3"). */
  async continueToMission2c(): Promise<void> {
    if (this.stage !== Stage.Done || this.sceneId !== 6) return;
    this.hud.set({ banner: null });
    await this.fade(1, 0.9);
    await this.beginMission2c();
  }

  /** Mission 2 - Scene 3: A Journey Home (five months later, the highway, the photographs, the hometown, the engagement, the week, the email). */
  private async beginMission2c(): Promise<void> {
    this.sceneId = 7;
    this.stage = Stage.Mission2Scene3;
    this.paused = false;
    for (const l of this.world.lights) l.visible = false;
    this.world.setOutdoor(false);
    this.world.setBeacon(false);
    this.ambientOverride = null;
    this.guideTarget = null;
    this.sunScale = 1;
    this.focusOverride = null;
    this.interactables.length = 0;
    for (const a of [this.dudu, this.bubu]) {
      a.goal = null;
      a.lookAt = null;
      a.poseOverride = null;
      a.external = false;
      a.speed = 0;
      a.y = 0;
      a.rig.root.visible = true;
      a.rig.root.removeFromParent();
      this.scene.add(a.rig.root);
    }
    this.carryCase.visible = false;
    this.attached = false;
    this.controls = false;
    this.bubuFollow = false;
    this.driving = false;
    this.audio.stopEngine();
    this.input.clearQueues();
    this.input.clearActions();
    this.photoSeq = 0;
    if (this.apartment) this.apartment.group.visible = false;
    this.hud.set({
      mission: 'MISSION 2 – A JOURNEY HOME',
      banner: null,
      endButtons: false,
      workout: null,
      hud: false,
      controls: false,
      letterbox: true,
      prompt: null,
      promptTouch: null,
      context: null,
      guide: null,
      floor: null,
      subtitle: null,
      objective: '',
      calendar: null,
      driving: null,
      title: null,
      camera: null,
      photoPreview: null,
      album: [],
      albumOpen: false,
      email: null,
      step: 0,
      steps: 8,
      fade: 1,
    });
    this.startedAt = performance.now();
    try {
      await runMission2c({
        d: this.dir,
        scene: this.scene,
        nav: this.nav,
        world: this.world,
        home: this.home2,
        onHome: (h) => {
          this.home2 = h;
        },
        own: <T extends { dispose(): void }>(x: T): T => {
          this.owned.push(x);
          return x;
        },
      });
    } finally {
      this.beaconSink = null;
      this.driving = false;
    }
    if (!this.alive) return;
    this.hud.set({ letterbox: false, hud: false, controls: false, driving: null, step: 8, guide: null, title: null, camera: null, email: null });
    this.audio.chime();
    this.showCompletion(7, { title: 'MISSION 2 – SCENE 3 COMPLETE', sub: 'OUR DREAMS ARE TAKING US TO UAE.', scene: 7 });
    this.stage = Stage.Done;
    const seconds = Math.round((performance.now() - this.startedAt) / 1000);
    updateSave({ m2s3Complete: true, home: '2bhk', photos: this.hud.get().album.length, completedAt: new Date().toISOString(), seconds });
  }

  /** Called from the Mission 2 - Scene 3 banner ("Continue to Mission 2 – Scene 4"). */
  async continueToMission2d(): Promise<void> {
    if (this.stage !== Stage.Done || this.sceneId !== 7) return;
    this.hud.set({ banner: null });
    await this.fade(1, 0.9);
    await this.beginMission2d();
  }

  /** Mission 2 - Scene 4: Together Forever (job struggles, the offer, the second round, the court marriage and its signatures, photographs, home). */
  private async beginMission2d(): Promise<void> {
    this.sceneId = 8;
    this.stage = Stage.Mission2Scene4;
    this.paused = false;
    for (const l of this.world.lights) l.visible = false;
    this.world.setOutdoor(false);
    this.world.setBeacon(false);
    this.ambientOverride = null;
    this.guideTarget = null;
    this.sunScale = 1;
    this.focusOverride = null;
    this.interactables.length = 0;
    for (const a of [this.dudu, this.bubu]) {
      a.goal = null;
      a.lookAt = null;
      a.poseOverride = null;
      a.external = false;
      a.speed = 0;
      a.y = 0;
      a.rig.root.visible = true;
      a.rig.root.removeFromParent();
      this.scene.add(a.rig.root);
    }
    this.carryCase.visible = false;
    this.attached = false;
    this.controls = false;
    this.bubuFollow = false;
    this.driving = false;
    this.audio.stopEngine();
    this.input.clearQueues();
    this.input.clearActions();
    this.photoSeq = 0;
    if (this.apartment) this.apartment.group.visible = false;
    this.hud.set({
      mission: 'MISSION 2 – TOGETHER FOREVER',
      banner: null,
      endButtons: false,
      workout: null,
      hud: false,
      controls: false,
      letterbox: true,
      prompt: null,
      promptTouch: null,
      context: null,
      guide: null,
      floor: null,
      subtitle: null,
      objective: '',
      calendar: null,
      driving: null,
      title: null,
      camera: null,
      photoPreview: null,
      album: [],
      albumOpen: false,
      email: null,
      mail: null,
      sign: null,
      step: 0,
      steps: 7,
      fade: 1,
    });
    this.startedAt = performance.now();
    try {
      await runMission2d({
        d: this.dir,
        scene: this.scene,
        nav: this.nav,
        world: this.world,
        home: this.home2,
        onHome: (h) => {
          this.home2 = h;
        },
        own: <T extends { dispose(): void }>(x: T): T => {
          this.owned.push(x);
          return x;
        },
      });
    } finally {
      this.beaconSink = null;
      this.driving = false;
    }
    if (!this.alive) return;
    this.hud.set({ letterbox: false, hud: false, controls: false, step: 7, guide: null, title: null, camera: null, email: null, mail: null, sign: null });
    this.audio.chime();
    this.showCompletion(8, { title: 'MISSION 2 – SCENE 4 COMPLETE', sub: 'OFFICIALLY, FOREVER.', scene: 8 });
    this.stage = Stage.Done;
    const seconds = Math.round((performance.now() - this.startedAt) / 1000);
    const sig = m2dprobe.signatures;
    updateSave({
      m2s4Complete: true,
      home: '2bhk',
      photos: this.hud.get().album.length,
      signatures: sig.groom && sig.bride ? { groom: sig.groom, bride: sig.bride } : undefined,
      completedAt: new Date().toISOString(),
      seconds,
    });
  }

  /** Called from the Mission 2 - Scene 4 banner ("Continue to Mission 2 – Final Scene"). */
  async continueToMission2e(): Promise<void> {
    if (this.stage !== Stage.Done || this.sceneId !== 8) return;
    this.hud.set({ banner: null });
    await this.fade(1, 0.9);
    await this.beginMission2e();
  }

  /** Mission 2 - Final Scene: Until We Meet Again (the visa, the airport, the video calls, the laptop, the long distance). Nothing starts after it. */
  private async beginMission2e(): Promise<void> {
    this.sceneId = 9;
    this.stage = Stage.Mission2Scene5;
    this.paused = false;
    for (const l of this.world.lights) l.visible = false;
    this.world.setOutdoor(false);
    this.world.setBeacon(false);
    this.ambientOverride = null;
    this.guideTarget = null;
    this.sunScale = 1;
    this.focusOverride = null;
    this.split = null;
    this.interactables.length = 0;
    for (const a of [this.dudu, this.bubu]) {
      a.goal = null;
      a.lookAt = null;
      a.poseOverride = null;
      a.external = false;
      a.speed = 0;
      a.y = 0;
      a.rig.root.visible = true;
      a.rig.root.removeFromParent();
      this.scene.add(a.rig.root);
    }
    this.carryCase.visible = false;
    this.attached = false;
    this.controls = false;
    this.bubuFollow = false;
    this.driving = false;
    this.audio.stopEngine();
    this.input.clearQueues();
    this.input.clearActions();
    this.photoSeq = 0;
    if (this.apartment) this.apartment.group.visible = false;
    this.hud.set({
      mission: 'MISSION 2 – UNTIL WE MEET AGAIN',
      banner: null,
      endButtons: false,
      workout: null,
      hud: false,
      controls: false,
      letterbox: true,
      prompt: null,
      promptTouch: null,
      context: null,
      guide: null,
      floor: null,
      subtitle: null,
      objective: '',
      calendar: null,
      driving: null,
      title: null,
      camera: null,
      photoPreview: null,
      album: [],
      albumOpen: false,
      email: null,
      mail: null,
      sign: null,
      inbox: null,
      call: null,
      notice: null,
      step: 0,
      steps: 12,
      fade: 1,
    });
    this.startedAt = performance.now();
    try {
      await runMission2e({
        d: this.dir,
        scene: this.scene,
        nav: this.nav,
        world: this.world,
        home: this.home2,
        story: this.opts.story === true,
        onHome: (h) => {
          this.home2 = h;
        },
        own: <T extends { dispose(): void }>(x: T): T => {
          this.owned.push(x);
          return x;
        },
      });
    } finally {
      this.beaconSink = null;
      this.driving = false;
      this.split = null;
      this.audio.stopEngine();
    }
    if (!this.alive) return;
    this.hud.set({ letterbox: false, hud: false, controls: false, step: 12, guide: null, title: null, camera: null, email: null, mail: null, sign: null, inbox: null, call: null, notice: null, calendar: null });
    this.audio.chime();
    // In story mode the finale (not a banner) follows the last scene
    this.showCompletion(9, this.opts.story ? null : { title: 'MISSION 2 – COMPLETE', sub: 'UNTIL WE MEET AGAIN ❤️', scene: 9 }, 0.6);
    this.stage = Stage.Done;
    const seconds = Math.round((performance.now() - this.startedAt) / 1000);
    updateSave({ m2s5Complete: true, home: '2bhk', completedAt: new Date().toISOString(), seconds });
  }

  /** Opens / closes the travel album. */
  toggleAlbum(open?: boolean): void {
    const cur = this.hud.get().albumOpen;
    this.hud.set({ albumOpen: open ?? !cur });
  }

  /** Takes a photograph with the game's own camera (no device camera involved) and adds it to the travel album. */
  private capturePhoto(title: string, caption: string, place: string): AlbumPhoto {
    let dataUrl = '';
    try {
      dataUrl = this.renderer.capture ? this.renderer.capture(this.scene, this.cam.camera) : '';
    } catch {
      dataUrl = '';
    }
    const photo: AlbumPhoto = { id: ++this.photoSeq, title, caption, place, dataUrl };
    this.hud.set({ album: [...this.hud.get().album, photo], photoPreview: photo });
    this.previewT = 2.8;
    this.audio.shutter();
    return photo;
  }

  private setGuide(target: GuideTarget | null): void {
    this.guideTarget = target;
    if (this.beaconSink) this.beaconSink(target);
    else this.apartment?.setBeacon(target);
    if (!target) this.hud.set({ guide: null });
  }

  private waitInteract(label: string, touch: string): Promise<void> {
    return new Promise((res) => {
      this.input.clearQueues();
      this.pendingPrompt = { res, restoreControls: this.hud.get().controls };
      this.hud.set({ prompt: label, promptTouch: touch, controls: true });
    });
  }

  private makeDirector(): Director {
    return {
      dudu: this.dudu,
      bubu: this.bubu,
      fx: this.fx,
      nav: this.nav,
      audio: this.audio,
      hud: this.hud,
      isAlive: () => this.alive,
      wait: (sec) => this.wait(sec),
      tween: (dur, fn) => this.tween(dur, fn),
      camSet: (pos, look) => this.camSet(pos, look),
      camMove: (pos, look, dur) => this.camMove(pos, look, dur),
      camFollow: (dur) => this.cam.toFollow(dur),
      fade: (to, dur) => this.fade(to, dur),
      say: (actor, text, expression) => this.say(actor, text, expression),
      setExpr: (actor, e) => this.setExpr(actor, e),
      toast: (text) => this.toast(text),
      objective: (text, subtitle, step) => this.objective(text, subtitle ?? null, step),
      waitInteract: (label, touch) => this.waitInteract(label, touch),
      addInteractable: (it) => {
        this.interactables.push(it);
        return () => {
          const i = this.interactables.indexOf(it);
          if (i >= 0) this.interactables.splice(i, 1);
        };
      },
      beginControl: () => this.beginControl(),
      endControl: () => this.endControl(),
      initTrail: () => this.initTrail(),
      setGuide: (t) => this.setGuide(t),
      setAmbient: (v) => {
        this.ambientOverride = v;
      },
      setSplit: (v) => {
        this.split = v;
      },
      setDriving: (on) => {
        this.driving = on;
        if (!on) this.input.touchBrake = false;
      },
      setContext: (c) => {
        this.customContext = c;
        if (!c) this.hud.set({ context: null });
      },
      capturePhoto: (title, caption, place) => this.capturePhoto(title, caption, place),
      driveInput: () => ({ throttle: this.input.forward, steer: -this.input.turn, brake: this.input.brake, camToggle: this.input.takeCamToggle() }),
      setCompanionFollow: (on) => {
        this.bubuFollow = on;
      },
      onFrame: (fn) => {
        this.frameHooks.push(fn);
        return () => {
          const i = this.frameHooks.indexOf(fn);
          if (i >= 0) this.frameHooks.splice(i, 1);
        };
      },
      setFocus: (p) => {
        this.focusOverride = p ? p.clone() : null;
      },
      setSunScale: (v) => {
        this.sunScale = v;
      },
      cameraPos: () => this.cam.camera.position.clone(),
      cameraLook: () => this.cam.cineLook.clone(),
      pollAction: () => this.input.takeAction(),
      clearActions: () => this.input.clearActions(),
      setBeaconSink: (fn) => {
        this.beaconSink = fn;
      },
    };
  }

  /** Current camera position (tests use it to check the camera never jumps). */
  /** True while the split-screen video call is being drawn (read by tests). */
  get splitActive(): boolean {
    return this.split !== null;
  }

  get cameraPosition(): THREE.Vector3 {
    return this.cam.camera.position.clone();
  }

  /** The two character rigs (used by tests to verify poses such as the head kiss). */
  get rigs(): { dudu: BearRig; bubu: BearRig } {
    return { dudu: this.dudu.rig, bubu: this.bubu.rig };
  }

  /** Where the Scene 2 apartment objects are (tests only). */
  get apartmentRef(): Apartment | null {
    return this.apartment;
  }

  // ---------- frame ----------
  private tick = (now: number): void => {
    if (!this.alive) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;

    if (this.input.takePause()) {
      if (this.paused) this.resume();
      else if (this.stage !== Stage.Done) this.pause();
    }
    if (this.fastForwarding) return;
    if (this.paused) {
      this.renderer.render(this.scene, this.cam.camera);
      return;
    }
    this.time += dt;
    this.step(dt);
    this.drawFrame();
  };

  /** Draws the frame: the single game camera, or the two video-call cameras when a split view is active. */
  private drawFrame(): void {
    const sp = this.split;
    if (sp && this.renderer.renderViews) this.renderer.renderViews(this.scene, sp.a, sp.b);
    else this.renderer.render(this.scene, this.cam.camera);
  }

  /** Dev/testing aid: advances the simulation by the given number of seconds without rendering (used with ?debug). */
  async fastForward(seconds: number): Promise<void> {
    const n = Math.max(0, Math.round(seconds * 60));
    const channel = new MessageChannel();
    // the scripted scenes are async: let their continuations run between simulation steps
    const yieldTick = (): Promise<void> =>
      new Promise<void>((res) => {
        channel.port1.onmessage = () => res();
        channel.port2.postMessage(0);
      });
    this.fastForwarding = true;
    for (let i = 0; i < n && this.alive; i++) {
      this.time += 1 / 60;
      this.step(1 / 60);
      await yieldTick();
    }
    this.fastForwarding = false;
    channel.port1.close();
    channel.port2.close();
  }

  private step(dt: number): void {
    if (this.previewT > 0) {
      this.previewT -= dt;
      if (this.previewT <= 0 && this.hud.get().photoPreview) this.hud.set({ photoPreview: null });
    }
    // timers + tweens
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      if (!t) continue;
      t.t -= dt;
      if (t.t <= 0) {
        this.timers.splice(i, 1);
        t.res();
      }
    }
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      if (!tw) continue;
      tw.t += dt;
      const u = Math.min(1, tw.t / tw.dur);
      tw.fn(u);
      if (u >= 1) {
        this.tweens.splice(i, 1);
        tw.res();
      }
    }

    // dialogue
    if (this.lineDone) {
      this.lineTime -= dt;
      this.lineMin -= dt;
      const skip = this.input.takeSkip();
      if (this.lineTime <= 0 || (skip && this.lineMin <= 0)) this.lineDone();
    } else this.input.takeSkip();

    // player + companions
    if (this.controls && this.driving) {
      // the scene script drives the car and places the passengers
    } else if (this.controls) {
      this.updatePlayer(dt);
      if (this.bubuFollow) this.updateBubuFollow(dt);
      else this.bubu.updateAuto(dt, this.nav);
    } else {
      this.dudu.updateAuto(dt, this.nav);
      if (this.bubuFollow) this.updateBubuFollow(dt);
      else this.bubu.updateAuto(dt, this.nav);
    }
    this.dudu.sync();
    this.bubu.sync();

    // rigs
    for (const a of [this.dudu, this.bubu]) {
      const attachedPush = a === this.dudu && this.attached;
      a.rig.mode = a.poseOverride ?? (attachedPush ? 'push' : 'idle');
      const turning = a === this.dudu && this.controls && this.input.turn !== 0 && Math.abs(a.speed) < 0.1;
      a.rig.speed = turning ? 0.8 : a.speed;
      if (a !== this.dudu) a.rig.running = a.rig.running && a.speed > 3;
      a.rig.update(dt);
    }

    // trolley
    this.updateTrolley();

    // cab
    const cab = this.world.cab;
    const px = cab.group.position.x;
    cab.group.position.x = this.cabX;
    this.cabVel = dt > 0 ? (this.cabX - px) / dt : 0;
    cab.wheels.forEach((w) => (w.rotation.z -= (this.cabVel * dt) / 0.46));
    if (this.stage === Stage.Intro) this.audio.setEngine(Math.min(1, Math.abs(this.cabVel) / 14), 0.45);

    // world, fx, lighting
    for (const fn of [...this.frameHooks]) fn(dt, this.time);
    if (this.focusOverride) this.focus.copy(this.focusOverride);
    else this.focus.set(this.dudu.x, this.dudu.y, this.dudu.z);
    this.world.update(dt, this.time, this.focus);
    this.fx.update(dt);
    const indoor = this.isIndoor() ? 1 : 0;
    this.indoorK += (indoor - this.indoorK) * Math.min(1, dt * 3);
    this.world.hemi.intensity = this.ambientOverride ?? 1.0 - 0.45 * this.indoorK;
    this.world.sun.intensity = 2.6 * (1 - this.indoorK) * this.sunScale;

    // interaction, stairs
    this.updateInteraction();
    this.updateGuide();
    this.checkStairs();
    const inside = this.isIndoor();
    const floorLabel = inside && this.sceneId === 1 ? `${Math.min(3, Math.max(1, Math.floor((this.dudu.y + 0.5) / 4) + 1))}F` : null;
    if (this.hud.get().floor !== floorLabel) this.hud.set({ floor: floorLabel });
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.hud.set({ toast: null });
    }
    // Pause key lets the player see the hint; running flag for the touch UI
    const run = this.input.run && this.controls;
    if (this.hud.get().running !== run) this.hud.set({ running: run });

    if (this.apartment) this.apartment.update(dt, this.time);
    if (this.pendingPrompt && this.input.takeInteract()) {
      const p = this.pendingPrompt;
      this.pendingPrompt = null;
      this.hud.set({ prompt: null, promptTouch: null, controls: p.restoreControls });
      this.audio.blip();
      p.res();
    }

    // camera
    this.cam.update(dt, this.followTarget(), this.isIndoor() || this.dudu.z < -4.4);
    this.updateBubble();
    this.audio.update(dt, inside, true);
  }

  private updateTrolley(): void {
    const t = this.world.trolley.group;
    t.rotation.order = 'YXZ';
    if (this.attached) {
      const m = this.mover;
      const tx = m.x + Math.sin(m.heading) * TROLLEY_DIST;
      const tz = m.z + Math.cos(m.heading) * TROLLEY_DIST;
      const fx = tx + Math.sin(m.heading) * 0.4;
      const fz = tz + Math.cos(m.heading) * 0.4;
      const bx = tx - Math.sin(m.heading) * 0.4;
      const bz = tz - Math.cos(m.heading) * 0.4;
      const hf = this.nav.surfaceHeight(fx, fz, m.ty) ?? m.ty;
      const hb = this.nav.surfaceHeight(bx, bz, m.ty) ?? m.ty;
      const pitch = Math.atan2(hf - hb, 0.8);
      this.trolleyPos.x = tx;
      this.trolleyPos.z = tz;
      this.trolleyPos.y = m.ty;
      this.trolleyHeading = m.heading;
      t.position.set(tx, m.ty, tz);
      t.rotation.set(-pitch * 0.8, m.heading, 0);
    } else {
      t.position.set(this.trolleyPos.x, this.trolleyPos.y, this.trolleyPos.z);
      t.rotation.set(0, this.trolleyHeading, 0);
    }
  }

  private updateBubble(): void {
    const s = this.speaker;
    if (!s) return;
    s.rig.headTop(this.tmp);
    this.tmp.project(this.cam.camera);
    const w = this.overlay.clientWidth;
    const h = this.overlay.clientHeight;
    if (this.tmp.z > 1) {
      this.bubble.style.opacity = '0';
      return;
    }
    const bw = this.bubble.offsetWidth || 200;
    const bh = this.bubble.offsetHeight || 70;
    let x = (this.tmp.x * 0.5 + 0.5) * w;
    let y = (-this.tmp.y * 0.5 + 0.5) * h - 14;
    x = Math.max(bw / 2 + 12, Math.min(w - bw / 2 - 12, x));
    y = Math.max(bh + 70, Math.min(h - 120, y));
    this.bubble.style.opacity = '';
    this.bubble.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  }
}

function turnDelta(cur: number, want: number): number {
  let d = want - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

