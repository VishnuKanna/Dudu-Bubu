const KEY = 'dudu-bubu-save-v1';

export interface SaveData {
  scene1Complete: boolean;
  scene2Complete: boolean;
  scene3Complete: boolean;
  scene4Complete: boolean;
  /** Mission 2 - Scene 1 (Our Everyday Routine). */
  m2s1Complete: boolean;
  /** Mission 2 - Scene 2 (A New Journey). */
  m2s2Complete: boolean;
  /** Mission 2 - Scene 3 (A Journey Home). */
  m2s3Complete: boolean;
  /** Mission 2 - Scene 4 (Together Forever). */
  m2s4Complete: boolean;
  /** Mission 2 - Final Scene (Until We Meet Again). */
  m2s5Complete: boolean;
  /** The two signatures the player drew on the (fictional) marriage form: strokes as flat x,y pairs, normalised 0..1. */
  signatures?: { groom: number[][]; bride: number[][] };
  /** How many photographs the player kept in the travel album. */
  photos?: number;
  /** Which apartment is the couple's home. Scene 4 moves them to the 2BHK; later scenes must build that one. */
  home: 'old' | '2bhk';
  completedAt?: string;
  seconds?: number;
  /** Story mode: the scene the player is in (the checkpoint is the START of that scene; mid-scene cinematic states are never saved). */
  storyScene?: number;
  /** The player pressed START OUR JOURNEY at least once. */
  storyStarted?: boolean;
  /** The credits finished: the whole story has been completed. */
  storyDone?: boolean;
  /** Mandatory objectives the player has completed, as "<scene id>:<objective>". */
  objectives?: string[];
}

const EMPTY: SaveData = { scene1Complete: false, scene2Complete: false, scene3Complete: false, scene4Complete: false, m2s1Complete: false, m2s2Complete: false, m2s3Complete: false, m2s4Complete: false, m2s5Complete: false, home: 'old' };

function readStrokes(v: unknown): number[][] | null {
  if (!Array.isArray(v)) return null;
  const out: number[][] = [];
  for (const s of v) {
    if (!Array.isArray(s) || !s.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    out.push(s as number[]);
  }
  return out;
}

function readSignatures(v: unknown): SaveData['signatures'] {
  if (typeof v !== 'object' || v === null) return undefined;
  const r = v as Record<string, unknown>;
  const groom = readStrokes(r.groom);
  const bride = readStrokes(r.bride);
  return groom && bride ? { groom, bride } : undefined;
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null) {
      const p = parsed as Record<string, unknown>;
      return {
        scene1Complete: p.scene1Complete === true,
        scene2Complete: p.scene2Complete === true,
        scene3Complete: p.scene3Complete === true,
        scene4Complete: p.scene4Complete === true,
        m2s1Complete: p.m2s1Complete === true,
        m2s2Complete: p.m2s2Complete === true,
        m2s3Complete: p.m2s3Complete === true,
        m2s4Complete: p.m2s4Complete === true,
        m2s5Complete: p.m2s5Complete === true,
        signatures: readSignatures(p.signatures),
        photos: typeof p.photos === 'number' ? p.photos : undefined,
        home: p.home === '2bhk' ? '2bhk' : 'old',
        completedAt: typeof p.completedAt === 'string' ? p.completedAt : undefined,
        seconds: typeof p.seconds === 'number' ? p.seconds : undefined,
        storyScene: typeof p.storyScene === 'number' && Number.isInteger(p.storyScene) && p.storyScene >= 1 && p.storyScene <= 10 ? p.storyScene : undefined,
        storyStarted: p.storyStarted === true ? true : undefined,
        storyDone: p.storyDone === true ? true : undefined,
        objectives: Array.isArray(p.objectives) ? p.objectives.filter((o): o is string => typeof o === 'string') : undefined,
      };
    }
  } catch {
    // Storage may be unavailable (private mode); fall through to the default.
  }
  return { ...EMPTY };
}

export function writeSave(data: SaveData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

/** Merge a change into the stored progress (never loses the other scene's completion). */
export function updateSave(patch: Partial<SaveData>): boolean {
  return writeSave({ ...loadSave(), ...patch });
}

/** Forget the saved story (used by nothing in normal play; tests and "start over" in a new browser profile). */
export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
