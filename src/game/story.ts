import type { SaveData } from './save';

/**
 * The whole game as ONE chronological story. Every scene the game contains is registered here, in narrative order, with its
 * real scene id (the same number `Game` already dispatches on), its kind, the objectives the player must perform before it
 * may finish, and the scene that follows it. Nothing else in the code base decides the order.
 */
export type SceneId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
/** 10 is the finale (the "Our story continues..." card, the credits and the completion screen). It is not a scene. */
export const FINALE = 10;
export type StepId = SceneId | typeof FINALE;

export interface SceneDef {
  id: SceneId;
  /** 1-based position in the story. */
  order: number;
  chapter: 'MISSION 1 – A NEW BEGINNING' | 'MISSION 2 – OUR LIFE TOGETHER' | 'FINAL CHAPTER – UNTIL WE MEET AGAIN';
  title: string;
  /** Cinematic scenes finish by themselves; playable scenes finish once the required objectives are done. */
  kind: 'playable' | 'cinematic';
  /** Things the player must do. The scene script waits for real input on each, so the scene cannot finish without them. */
  required: string[];
  /** Things the player may do. They never block the story. */
  optional: string[];
  /** The scene that starts automatically afterwards (FINALE after the last one). */
  next: StepId;
  /** The save flag set when the scene completes. */
  flag: 'scene1Complete' | 'scene2Complete' | 'scene3Complete' | 'scene4Complete' | 'm2s1Complete' | 'm2s2Complete' | 'm2s3Complete' | 'm2s4Complete' | 'm2s5Complete';
}

export const STORY: readonly SceneDef[] = [
  { id: 1, order: 1, chapter: 'MISSION 1 – A NEW BEGINNING', title: 'The Arrival', kind: 'playable', required: ['find the entrance', 'enter the building', 'load the luggage', 'push the trolley to floor 3', 'knock on the door'], optional: [], next: 2, flag: 'scene1Complete' },
  { id: 2, order: 2, chapter: 'MISSION 1 – A NEW BEGINNING', title: 'Our First Night', kind: 'playable', required: ['sit for dinner', 'clear the table', 'go to bed'], optional: [], next: 3, flag: 'scene2Complete' },
  { id: 3, order: 3, chapter: 'MISSION 1 – A NEW BEGINNING', title: 'A Day Together', kind: 'playable', required: ['make the tea', 'carry the cups', 'prepare breakfast', 'serve breakfast'], optional: [], next: 4, flag: 'scene3Complete' },
  { id: 4, order: 4, chapter: 'MISSION 1 – A NEW BEGINNING', title: 'A Bigger Dream', kind: 'cinematic', required: [], optional: [], next: 5, flag: 'scene4Complete' },
  { id: 5, order: 5, chapter: 'MISSION 2 – OUR LIFE TOGETHER', title: 'Our Everyday Routine', kind: 'playable', required: ['ride the motorcycle to the gym', 'work out', 'prepare breakfast'], optional: ['extra repetitions'], next: 6, flag: 'm2s1Complete' },
  { id: 6, order: 6, chapter: 'MISSION 2 – OUR LIFE TOGETHER', title: 'A New Journey', kind: 'playable', required: ['drive the XUV 3XO'], optional: [], next: 7, flag: 'm2s2Complete' },
  { id: 7, order: 7, chapter: 'MISSION 2 – OUR LIFE TOGETHER', title: 'A Journey Home', kind: 'playable', required: ['drive the highway', 'hold hands', 'take the photographs'], optional: ['extra photographs'], next: 8, flag: 'm2s3Complete' },
  { id: 8, order: 8, chapter: 'MISSION 2 – OUR LIFE TOGETHER', title: 'Together Forever', kind: 'playable', required: ['sign as the groom', 'sign as the bride'], optional: [], next: 9, flag: 'm2s4Complete' },
  { id: 9, order: 9, chapter: 'FINAL CHAPTER – UNTIL WE MEET AGAIN', title: 'UAE Visa, Airport Farewell and ADCB Selection', kind: 'playable', required: ['drive to the airport', 'open the laptop', 'read the ADCB email'], optional: [], next: FINALE, flag: 'm2s5Complete' },
];

export const FIRST_SCENE: SceneId = 1;
export const LAST_SCENE: SceneId = 9;

export function sceneDef(id: SceneId): SceneDef {
  const d = STORY.find((s) => s.id === id);
  if (!d) throw new Error(`unknown scene ${id}`);
  return d;
}

export function isSceneId(n: number): n is SceneId {
  return Number.isInteger(n) && n >= 1 && n <= 9;
}

/** What follows a scene (the next scene's id, or FINALE after the last one). */
export function nextStep(id: SceneId): StepId {
  return sceneDef(id).next;
}

/**
 * Where "Continue" resumes: the first scene (in story order) that is not complete. If every scene is complete but the
 * credits were never finished, the finale; null once the whole story has been completed.
 */
export function resumePoint(save: SaveData): StepId | null {
  for (const s of STORY) if (!save[s.flag]) return s.id;
  return save.storyDone ? null : FINALE;
}

export type MenuState = 'start' | 'continue' | 'replay';

/** START OUR JOURNEY / CONTINUE OUR JOURNEY / REPLAY OUR STORY. */
export function menuState(save: SaveData): MenuState {
  if (save.storyDone) return 'replay';
  const started = STORY.some((s) => save[s.flag]) || (save.storyScene ?? 0) > 1 || save.storyStarted === true;
  return started ? 'continue' : 'start';
}

export const MENU_LABEL: Record<MenuState, string> = {
  start: 'START OUR JOURNEY',
  continue: 'CONTINUE OUR JOURNEY',
  replay: 'REPLAY OUR STORY',
};

/** A human line for the menu under the main button, e.g. "Mission 2 · Scene 3 – A Journey Home". */
export function describe(step: StepId): string {
  if (step === FINALE) return 'The ending';
  const s = sceneDef(step);
  const place = s.chapter.startsWith('FINAL') ? 'Final Chapter' : `Mission ${s.chapter.charAt(8)}`;
  return `${place} · ${s.title}`;
}

/** Credits text (characters and story, nothing invented about real people). */
export const CREDITS: ReadonlyArray<{ role: string; names: string[] }> = [
  { role: 'Starring', names: ['Dudu', 'Bubu'] },
  { role: 'With', names: ['Amma', 'Appa', 'Dudu’s sister', 'Bubu’s family'] },
  { role: 'Mission 1 – A New Beginning', names: ['The Arrival', 'Our First Night', 'A Day Together', 'A Bigger Dream'] },
  { role: 'Mission 2 – Our Life Together', names: ['Our Everyday Routine', 'A New Journey', 'A Journey Home', 'Together Forever'] },
  { role: 'Final Chapter', names: ['Until We Meet Again'] },
  { role: 'Story', names: ['Two hearts, two countries, one future'] },
  { role: 'Made with love', names: ['For my wife'] },
];

/** How long the credits roll (the stylesheet animates them for exactly this long). */
export const CREDITS_SECONDS = 28;
