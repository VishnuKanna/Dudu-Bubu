import { Director } from './director';
import { SignHud, Stroke } from './store';

/** The fictional in-game marriage date used on the registration form. */
export const MARRIAGE_DATE = '12 October (in-game date)';

/**
 * Connects the signing screen (React) to the scene script. The scene awaits `ask`; the screen calls
 * `confirm` when the player presses "Confirm Signature" and `submit` / `redo` on the review page.
 */
interface Waiter {
  resolve: (v: Stroke[]) => void;
}

const waiters: Partial<Record<'groom' | 'bride', Waiter>> = {};
let reviewWaiter: ((r: 'submit' | 'groom' | 'bride') => void) | null = null;
let closeWaiter: (() => void) | null = null;

export const signLog: { confirmed: string[]; cleared: number; redone: string[]; submitted: number; rejectedEmpty: number } = {
  confirmed: [],
  cleared: 0,
  redone: [],
  submitted: 0,
  rejectedEmpty: 0,
};

/** How much ink a signature needs before it can be confirmed (a dot or a scribble in the corner is not a signature). */
export const MIN_POINTS = 12;
export const MIN_LENGTH = 0.35;

export function strokeLength(strokes: Stroke[]): number {
  let len = 0;
  for (const s of strokes) {
    for (let i = 2; i < s.length; i += 2) len += Math.hypot((s[i] ?? 0) - (s[i - 2] ?? 0), (s[i + 1] ?? 0) - (s[i - 1] ?? 0));
  }
  return len;
}

export function pointCount(strokes: Stroke[]): number {
  return strokes.reduce((n, s) => n + s.length / 2, 0);
}

export function enoughInk(strokes: Stroke[]): boolean {
  return pointCount(strokes) >= MIN_POINTS && strokeLength(strokes) >= MIN_LENGTH;
}

export const signBridge = {
  /** Called by the screen. Returns false when the signature is too small to count. */
  confirm(who: 'groom' | 'bride', strokes: Stroke[]): boolean {
    if (!enoughInk(strokes)) {
      signLog.rejectedEmpty++;
      return false;
    }
    const w = waiters[who];
    if (!w) return false;
    delete waiters[who];
    signLog.confirmed.push(who);
    w.resolve(strokes);
    return true;
  },
  cleared(): void {
    signLog.cleared++;
  },
  submit(): void {
    const f = reviewWaiter;
    reviewWaiter = null;
    if (f) {
      signLog.submitted++;
      f('submit');
    }
  },
  close(): void {
    const f = closeWaiter;
    closeWaiter = null;
    f?.();
  },
  redo(who: 'groom' | 'bride'): void {
    const f = reviewWaiter;
    reviewWaiter = null;
    if (f) {
      signLog.redone.push(who);
      f(who);
    }
  },
  waitingFor(): 'groom' | 'bride' | null {
    return waiters.groom ? 'groom' : waiters.bride ? 'bride' : null;
  },
};

/** Shows the document with the pad for `who` active and resolves with the strokes once the player confirms. */
export function askSignature(d: Director, who: 'groom' | 'bride', base: Pick<SignHud, 'groom' | 'bride' | 'registrar' | 'stamp' | 'date'>, note: string | null = null): Promise<Stroke[]> {
  d.hud.set({ sign: { ...base, phase: who, note, zoom: 'in' } });
  return new Promise<Stroke[]>((resolve) => {
    waiters[who] = { resolve };
  });
}

/** Review page: both signatures on the form. Resolves 'submit', or the name of the signature the player wants to redo. */
export function reviewForm(d: Director, base: Pick<SignHud, 'groom' | 'bride' | 'registrar' | 'stamp' | 'date'>): Promise<'submit' | 'groom' | 'bride'> {
  d.hud.set({ sign: { ...base, phase: 'review', note: null, zoom: 'out' } });
  return new Promise((resolve) => {
    reviewWaiter = resolve;
  });
}

/** Read-only look at the finished certificate; resolves when the player closes it. */
export function viewForm(d: Director, base: Pick<SignHud, 'groom' | 'bride' | 'registrar' | 'stamp' | 'date'>): Promise<void> {
  d.hud.set({ sign: { ...base, phase: 'view', note: null, zoom: 'out' } });
  return new Promise<void>((resolve) => {
    closeWaiter = () => {
      d.hud.set({ sign: null });
      resolve();
    };
  });
}

export function resetSignBridge(): void {
  delete waiters.groom;
  delete waiters.bride;
  reviewWaiter = null;
  closeWaiter = null;
  signLog.confirmed.length = 0;
  signLog.redone.length = 0;
  signLog.cleared = 0;
  signLog.submitted = 0;
  signLog.rejectedEmpty = 0;
}
