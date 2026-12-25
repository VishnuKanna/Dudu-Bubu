import * as THREE from 'three';
import { Actor } from './actors';
import { AudioEngine } from './audio';
import { Expression } from './characters';
import { HeartFx } from './fx';
import { Nav } from './nav';
import { AlbumPhoto, HudState, Store } from './store';

export interface Interactable {
  id: string;
  x: number;
  z: number;
  y: number;
  radius: number;
  /** Optional rectangular trigger zone; when present it replaces the circular radius. */
  zone?: { x0: number; x1: number; z0: number; z1: number };
  label: string;
  touch: string;
  enabled: () => boolean;
  run: () => void;
}

/** Two cameras drawn side by side (landscape) or stacked (portrait): the split-screen video call. */
export interface SplitViews {
  a: THREE.PerspectiveCamera;
  b: THREE.PerspectiveCamera;
}

export interface GuideTarget {
  x: number;
  z: number;
  label: string;
}

/**
 * The narrow set of engine services a scene script may use. Game implements it, so scripted scenes
 * reuse the existing camera, dialogue, interaction, tween, companion and HUD systems.
 */
export interface Director {
  readonly dudu: Actor;
  readonly bubu: Actor;
  readonly fx: HeartFx;
  readonly nav: Nav;
  readonly audio: AudioEngine;
  readonly hud: Store<HudState>;
  isAlive(): boolean;
  wait(sec: number): Promise<void>;
  tween(dur: number, fn: (u: number) => void): Promise<void>;
  camSet(pos: THREE.Vector3, look: THREE.Vector3): void;
  camMove(pos: THREE.Vector3, look: THREE.Vector3, dur: number): Promise<void>;
  camFollow(dur: number): Promise<void>;
  fade(to: number, dur: number): Promise<void>;
  say(actor: Actor, text: string, expression?: Expression): Promise<void>;
  setExpr(actor: Actor, e: Expression): void;
  toast(text: string): void;
  objective(text: string, subtitle?: string | null, step?: number): void;
  /** Shows a prompt (desktop + touch Interact button) and resolves when the player presses it. */
  waitInteract(label: string, touch: string): Promise<void>;
  addInteractable(it: Interactable): () => void;
  beginControl(): void;
  endControl(): void;
  initTrail(): void;
  setGuide(target: GuideTarget | null): void;
  /** Overrides the indoor ambient light level (null = default). Used for time-of-day changes. */
  setAmbient(level: number | null): void;
  /** Turns Bubu's follow-the-player behaviour on/off (she stays put when off). */
  setCompanionFollow(on: boolean): void;
  /** Registers a callback that runs every frame (traffic, vehicles...). Returns a function that removes it. */
  onFrame(fn: (dt: number, t: number) => void): () => void;
  /** Where the sun's shadows and the sky are centred (null = on Dudu). Needed when the characters ride in a vehicle. */
  setFocus(p: THREE.Vector3 | null): void;
  /** Multiplies the outdoor sun intensity (1 = normal). */
  setSunScale(v: number): void;
  /** Current camera position / look-at (so a new shot can start exactly where the last one ended). */
  cameraPos(): THREE.Vector3;
  cameraLook(): THREE.Vector3;
  /** Next workout action ('rep' | 'up' | 'down' | 'finish') or null. */
  pollAction(): string | null;
  clearActions(): void;
  /** Lets a scene route the guide beacon to its own world (gym, 2BHK). Pass null to use the default. */
  setBeaconSink(fn: ((p: { x: number; z: number } | null) => void) | null): void;
  /** While driving, Dudu is not walked by the player; the scene moves him with the car. */
  setDriving(on: boolean): void;
  /** Draws two cameras in one frame (video call). Null returns to the normal single camera. */
  setSplit(v: SplitViews | null): void;
  /** Driving controls: throttle -1..1 (W/S, joystick up/down), steer -1..1 (positive = right), brake (Space / touch), camera toggle (C / touch, once per press). */
  /** A second contextual action on the Space bar / touch context button (null = none). */
  setContext(c: { label: string; enabled: () => boolean; run: () => void } | null): void;
  /** Takes a photograph through the game camera and puts it in the travel album. */
  capturePhoto(title: string, caption: string, place: string): AlbumPhoto;
  driveInput(): { throttle: number; steer: number; brake: boolean; camToggle: boolean };
}
