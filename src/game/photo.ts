import { Director } from './director';
import { AlbumPhoto } from './store';

/** One thing the player can photograph: a composition (angle) with its own camera and poses. */
export interface PhotoSubject {
  id: string;
  /** Short button label in the viewfinder, e.g. "Selfie together". */
  label: string;
  /** Album title and caption for the photograph. */
  title: string;
  caption: string;
  /** Sets up the poses and the camera for this angle. Called when the player picks it (and again before the shutter). */
  frame(): void;
  /** Optional: runs every frame while this angle is selected (slow camera drift, breathing...). */
  tick?(dt: number, t: number): void;
}

export interface PhotoSessionOptions {
  place: string;
  hint: string;
  subjects: PhotoSubject[];
  /** How many different photographs are needed before "Done" is allowed. */
  min: number;
  /** Test hook / automation: returns the next action instead of reading the player's keys (null = none this frame). */
  auto?: () => string | null;
}

/**
 * The in-game camera. Uses the game's own virtual camera and renderer, so nothing depends on a real device camera.
 * Controls: A/D (or the arrow keys / on-screen arrows) choose an angle, E/Space/Enter (or the shutter button) takes the photo,
 * Q (or Done) finishes once enough photographs have been taken.
 */
export async function photoSession(d: Director, o: PhotoSessionOptions): Promise<AlbumPhoto[]> {
  const taken: AlbumPhoto[] = [];
  const done = new Set<string>();
  let sel = 0;
  let live = true;
  const first = o.subjects[0];
  if (!first) return taken;
  const publish = (flash = 0): void => {
    d.hud.set({
      camera: {
        place: o.place,
        hint: o.hint,
        subjects: o.subjects.map((s) => ({ id: s.id, label: s.label, done: done.has(s.id) })),
        selected: sel,
        min: o.min,
        taken: done.size,
        flash,
      },
    });
  };
  const select = (i: number): void => {
    sel = (i + o.subjects.length) % o.subjects.length;
    o.subjects[sel]?.frame();
    publish();
  };
  d.clearActions();
  d.hud.set({ controls: false, hud: false, prompt: null, promptTouch: null, letterbox: false });
  select(0);
  const unhook = d.onFrame((dt, t) => {
    if (live) o.subjects[sel]?.tick?.(dt, t);
  });
  while (live && d.isAlive()) {
    const act = o.auto ? o.auto() : d.pollAction();
    if (act && act.startsWith('pick:')) select(Number(act.slice(5)) || 0);
    else if (act === 'album') d.hud.set({ albumOpen: !d.hud.get().albumOpen });
    else if (act === 'next' || act === 'down') select(sel + 1);
    else if (act === 'prev' || act === 'up') select(sel - 1);
    else if (act === 'rep') {
      const s = o.subjects[sel];
      if (s) {
        s.frame();
        // the shutter: a white flash, then the picture goes into the album and a preview pops up
        const photo = d.capturePhoto(s.title, s.caption, o.place);
        taken.push(photo);
        done.add(s.id);
        publish(1);
        void d.tween(0.45, (u) => {
          const cam = d.hud.get().camera;
          if (cam) d.hud.set({ camera: { ...cam, flash: 1 - u } });
        });
      }
    } else if (act === 'finish') {
      if (done.size >= o.min) live = false;
      else d.toast(`Take at least ${o.min} photographs first (${done.size}/${o.min})`);
    }
    await d.wait(0.03);
  }
  unhook();
  d.hud.set({ camera: null });
  return taken;
}
