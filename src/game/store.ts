/** Tiny observable store so React can subscribe to game state with useSyncExternalStore. */
export class Store<T extends object> {
  private state: T;
  private listeners = new Set<() => void>();

  constructor(initial: T) {
    this.state = initial;
  }

  get = (): T => this.state;

  set(patch: Partial<T>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

export interface Banner {
  title: string;
  sub: string;
  /** Which scene this banner closes (decides the buttons shown). */
  scene: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  /** Story mode: a card with no buttons ("Our journey continues...") that the story manager closes by itself. */
  auto?: boolean;
}

/** The ending after the last scene: the "Our story continues..." card, the credits, then the completion screen. */
export interface FinaleHud {
  phase: 'title' | 'credits' | 'done';
}

export interface GuideState {
  /** Screen-space rotation in radians (0 = up/forward, positive = clockwise/right). */
  angle: number;
  /** Distance to the target in metres. */
  dist: number;
  /** What the arrow points at, e.g. "Entrance" or "Bedroom". */
  label: string;
}

export interface CalendarState {
  /** Day number shown on the page (1..31). */
  day: number;
  month: string;
  /** Increments on every page flip so the UI can replay the flip animation. */
  flips: number;
  /** Caption under the calendar, e.g. "3 weeks later". */
  caption: string | null;
}

/** The workout panel shown while an exercise is running. */
export interface WorkoutHud {
  name: string;
  instr: string;
  reps: number;
  target: number;
  /** 0..1 */
  progress: number;
  stats: string[];
  /** Buttons for touch players (keys do the same on desktop). */
  actions: Array<{ id: string; label: string }>;
}

export interface PhotoSubjectHud {
  id: string;
  label: string;
  done: boolean;
}

/** The in-game camera (viewfinder). The player picks an angle and takes the picture; nothing touches a real device camera. */
export interface CameraHud {
  place: string;
  hint: string;
  subjects: PhotoSubjectHud[];
  selected: number;
  /** Photos needed before the player may finish. */
  min: number;
  taken: number;
  /** 0..1 white flash that fades out. */
  flash: number;
}

export interface AlbumPhoto {
  id: number;
  title: string;
  caption: string;
  place: string;
  /** JPEG data URL rendered from the game's own camera (empty in headless tests). */
  dataUrl: string;
}

/** A fictional in-game email (story content). Scene 4 shows several: rejections, Bubu's offer, Dudu's second-round news. */
export interface MailView {
  kind: 'reject' | 'offer' | 'interview' | 'visa' | 'selection' | 'other';
  from: string;
  subject: string;
  /** Labelled lines such as Position / Monthly Salary / Location. */
  fields: Array<[string, string]>;
  body: string[];
  sign: string[];
}

/** One freehand stroke: flat x,y pairs normalised to 0..1 inside the signature pad. */
export type Stroke = number[];

/** The marriage-registration document screen (fictional, in-game). */
export interface SignHud {
  /** groom / bride: the player is drawing; review: both are on the form; view: read-only look at the certificate. */
  phase: 'groom' | 'bride' | 'review' | 'view';
  groom: Stroke[] | null;
  bride: Stroke[] | null;
  /** A short confirmation such as "Dudu's signature completed." */
  note: string | null;
  /** The document eases from a close-up (in) to the whole form (out). */
  zoom: 'in' | 'out';
  /** The registrar's in-game signature and stamp have been added. */
  registrar: boolean;
  stamp: boolean;
  date: string;
}

/** One line of the laptop inbox. */
export interface InboxItem {
  id: string;
  from: string;
  subject: string;
  preview: string;
  unread: boolean;
  mail: MailView;
}
/** Dudu's laptop: the inbox list, or one opened email. The player really clicks (or taps) the emails. */
export interface InboxHud {
  phase: 'inbox' | 'open';
  items: InboxItem[];
  openId: string | null;
  /** The target email has been read, so the laptop can now be minimised. */
  canMinimise: boolean;
}
/** The split-screen video call: who is on each half, and a ticking call timer. */
export interface CallHud {
  left: { name: string; place: string };
  right: { name: string; place: string };
  /** Seconds since the call connected (the overlay shows mm:ss). */
  seconds: number;
}
/** A phone-style notification that slides in at the top of the screen. */
export interface NoticeHud {
  title: string;
  body: string;
}

export interface HudState {
  inbox: InboxHud | null;
  call: CallHud | null;
  notice: NoticeHud | null;
  mail: MailView | null;
  sign: SignHud | null;
  camera: CameraHud | null;
  /** The little preview that pops up after a photo. */
  photoPreview: AlbumPhoto | null;
  album: AlbumPhoto[];
  albumOpen: boolean;
  /** A fictional in-game email on Bubu's laptop (story content, not a real message). */
  email: 'inbox' | 'open' | null;
  workout: WorkoutHud | null;
  /** Driving panel (speedometer, gear, camera) shown while the player is behind the wheel. */
  driving: { kmh: number; gear: 'D' | 'R' | 'N'; cam: string; braking: boolean; message: string | null } | null;
  /** Big centred title card (e.g. WORKOUT COMPLETE!). */
  title: { main: string; sub: string | null } | null;
  mission: string;
  subtitle: string | null;
  objective: string;
  step: number;
  steps: number;
  /** Desktop prompt, e.g. "Press E to enter". Also activates the touch Interact button. */
  prompt: string | null;
  promptTouch: string | null;
  context: string | null;
  floor: string | null;
  guide: GuideState | null;
  calendar: CalendarState | null;
  /** End-of-cinematic card with Play again / Main menu. */
  endButtons: boolean;
  toast: string | null;
  fade: number;
  letterbox: boolean;
  banner: Banner | null;
  finale: FinaleHud | null;
  paused: boolean;
  controls: boolean;
  hud: boolean;
  musicOn: boolean;
  sfxOn: boolean;
  running: boolean;
}

export const INITIAL_HUD: HudState = {
  inbox: null,
  call: null,
  notice: null,
  mail: null,
  sign: null,
  camera: null,
  photoPreview: null,
  album: [],
  albumOpen: false,
  email: null,
  workout: null,
  driving: null,
  title: null,
  mission: 'MISSION 1 – A NEW BEGINNING',
  subtitle: null,
  objective: '',
  step: 0,
  steps: 4,
  prompt: null,
  promptTouch: null,
  context: null,
  floor: null,
  guide: null,
  calendar: null,
  endButtons: false,
  toast: null,
  fade: 1,
  letterbox: false,
  banner: null,
  finale: null,
  paused: false,
  controls: false,
  hud: false,
  musicOn: true,
  sfxOn: true,
  running: false,
};
