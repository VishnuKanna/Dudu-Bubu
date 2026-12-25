import { Director } from './director';
import { InboxItem } from './store';

/**
 * Connects the laptop inbox screen (React) to the scene script. The scene awaits `runInbox`; the screen calls
 * `open`, `back` and `minimise` when the player clicks or taps. Nothing advances without those real inputs.
 */
type Ev = { kind: 'open'; id: string } | { kind: 'back' } | { kind: 'minimise' };
const queue: Ev[] = [];
let wake: (() => void) | null = null;
let mode: 'inbox' | 'open' | null = null;
let canMinimise = false;

export const inboxLog: { opened: string[]; backs: number; minimised: number } = { opened: [], backs: 0, minimised: 0 };

const push = (e: Ev): void => {
  queue.push(e);
  const w = wake;
  wake = null;
  w?.();
};

export const inboxBridge = {
  open(id: string): void {
    if (mode === 'inbox') push({ kind: 'open', id });
  },
  back(): void {
    if (mode === 'open') push({ kind: 'back' });
  },
  minimise(): void {
    if (mode === 'inbox' && canMinimise) push({ kind: 'minimise' });
  },
};

export function resetInboxBridge(): void {
  queue.length = 0;
  wake = null;
  mode = null;
  canMinimise = false;
  inboxLog.opened.length = 0;
  inboxLog.backs = 0;
  inboxLog.minimised = 0;
}

const next = (d: Director): Promise<Ev | null> =>
  new Promise((resolve) => {
    const tryTake = (): void => {
      const e = queue.shift();
      if (e) resolve(e);
      else if (!d.isAlive()) resolve(null);
      else wake = tryTake;
    };
    tryTake();
  });

/**
 * Shows the inbox and lets the player read emails. Resolves once the target email has been opened, read and closed
 * and the laptop has been minimised.
 */
export async function runInbox(d: Director, items: InboxItem[], targetId: string): Promise<void> {
  let list = items.map((i) => ({ ...i }));
  let read = false;
  mode = 'inbox';
  canMinimise = false;
  d.hud.set({ inbox: { phase: 'inbox', items: list, openId: null, canMinimise: false } });
  for (;;) {
    const ev = await next(d);
    if (!ev) return;
    if (ev.kind === 'open') {
      const it = list.find((i) => i.id === ev.id);
      if (!it) continue;
      inboxLog.opened.push(ev.id);
      if (ev.id === targetId) read = true;
      list = list.map((i) => (i.id === ev.id ? { ...i, unread: false } : i));
      mode = 'open';
      d.hud.set({ inbox: { phase: 'open', items: list, openId: ev.id, canMinimise: false } });
    } else if (ev.kind === 'back') {
      inboxLog.backs++;
      mode = 'inbox';
      canMinimise = read;
      d.hud.set({ inbox: { phase: 'inbox', items: list, openId: null, canMinimise: read } });
    } else {
      inboxLog.minimised++;
      mode = null;
      canMinimise = false;
      d.hud.set({ inbox: null });
      return;
    }
  }
}
