// Shared Mission 2 - Final Scene playthrough ("Until We Meet Again"): the cinematics are watched; the drive, the laptop prompts and the inbox are played.
import * as THREE from 'three';
import { inboxBridge } from '../src/game/inbox';
import { m2eprobe } from '../src/game/mission2e';
import type { Harness } from './scene2-play';

export const M2E_LINES = [
  'Dudu! My UAE visa is approved!',
  'Really?!',
  "Yes! It's finally happening!",
  "I'm so happy for you.",
  "But I'm going to miss you.",
  "We'll be together again soon. I promise.",
  "I'll miss everyone so much.",
  "We'll all miss you.",
  'I wish we could travel together.',
  "We'll be together soon. Don't worry.",
  "Promise you'll call me every day?",
  'Every morning and every night.',
  'Come to UAE soon, okay?',
  "I'm working on it. I promise.",
  'Dudu! I reached safely!',
  "I'm happy you're safe.",
  'I miss you already.',
  'The house feels so empty without you.',
  "It's only temporary. We'll be together soon.",
  'I have something to tell you.',
  'What happened?',
  'Bubu! I got selected!',
  'What?! Really?',
  'ADCB! I got the job!',
  "Duduuuu! I'm so happy!",
  "Now I'm coming to UAE!",
  "I'll be waiting for you!",
  "We're finally going to be together again.",
  'I knew we could do this.',
  'Distance is only temporary.',
  'Our life together is waiting for us.',
  'See you soon, husband.',
  'See you soon, wife.',
];

export interface Result {
  lines: string[];
  seqs: string[];
  titles: string[];
  calendars: string[];
  mails: string[];
  mailBodies: Record<string, string>;
  notices: string[];
  prompts: string[];
  banner: { title: string; sub: string } | null;
  driveJump: number;
  driveJumpAt: string;
  laptopJump: number;
  callSeen: { left: string; right: string } | null;
  callFrames: number;
  splitDuringCall: boolean;
  bubuVisibleInFlight: boolean;
  controlsDuringCinematic: number;
  hudDuringDrive: { driving: boolean; objective: string; guide: boolean; controls: boolean };
  inbox: {
    seen: boolean;
    idleOpen: boolean;
    minimiseRefused: boolean;
    minimiseLockedAfterOther: boolean;
    openedNews: boolean;
    openedAdcb: boolean;
    minimiseLockedWhileOpen: boolean;
    adcbBody: string;
    adcbFrom: string;
    adcbSubject: string;
    finished: boolean;
  };
  carDoorsOpenedDuringDrive: boolean;
}

export async function playMission2e(h: Harness, opts: { story?: boolean } = {}): Promise<Result> {
  const { game } = h;
  const hud = () => game.hud.get();
  const res: Result = {
    lines: [],
    seqs: [],
    titles: [],
    calendars: [],
    mails: [],
    mailBodies: {},
    notices: [],
    prompts: [],
    banner: null,
    driveJump: 0,
    driveJumpAt: '',
    laptopJump: 0,
    callSeen: null,
    callFrames: 0,
    splitDuringCall: true,
    bubuVisibleInFlight: false,
    controlsDuringCinematic: 0,
    hudDuringDrive: { driving: false, objective: '', guide: false, controls: false },
    inbox: { seen: false, idleOpen: false, minimiseRefused: false, minimiseLockedAfterOther: false, openedNews: false, openedAdcb: false, minimiseLockedWhileOpen: false, adcbBody: '', adcbFrom: '', adcbSubject: '', finished: false },
    carDoorsOpenedDuringDrive: false,
  };
  const seen = new Set<string>();
  let lastCam: THREE.Vector3 | null = null;
  let lastFade = 1;
  let camFrames = 0;
  let lastTitle = '';
  let lastNotice = '';
  let lastMail = '';
  let lastPrompt = '';
  let ibStep = 0;
  let ibWait = 0;
  let ibIdle = 0;

  h.onFrame(() => {
    const s = game.snapshot();
    if (s.scene !== 9) return;
    const hs = hud();
    const b = h.overlay.querySelector('.bubble.show .bubble-text');
    const tx = b?.textContent;
    if (tx && !seen.has(tx)) {
      seen.add(tx);
      res.lines.push(tx);
    }
    const tag = m2eprobe.log.filter((l) => /^\d+:/.test(l)).slice(-1)[0];
    if (tag && res.seqs[res.seqs.length - 1] !== tag) res.seqs.push(tag);
    if (hs.title?.main && hs.title.main !== lastTitle) {
      lastTitle = hs.title.main;
      res.titles.push(hs.title.main + (hs.title.sub ? ` / ${hs.title.sub}` : ''));
    }
    if (!hs.title) lastTitle = '';
    if (hs.calendar) {
      const k = `${hs.calendar.month} ${hs.calendar.day}`;
      if (!res.calendars.includes(k)) res.calendars.push(k);
    }
    if (hs.notice) {
      const k = `${hs.notice.title}: ${hs.notice.body}`;
      if (k !== lastNotice) {
        lastNotice = k;
        res.notices.push(k);
      }
    } else lastNotice = '';
    if (hs.mail) {
      const k = `${hs.mail.kind}:${hs.mail.subject}`;
      if (k !== lastMail) {
        lastMail = k;
        res.mails.push(k);
        res.mailBodies[k] = [hs.mail.from, ...hs.mail.fields.map(([a, c]) => `${a}: ${c}`), ...hs.mail.body, ...hs.mail.sign].join(' | ');
      }
    } else lastMail = '';
    if (hs.call) {
      res.callFrames++;
      if (!res.callSeen) res.callSeen = { left: `${hs.call.left.name}@${hs.call.left.place}`, right: `${hs.call.right.name}@${hs.call.right.place}` };
    }
    if (hs.banner?.scene === 9) res.banner = { title: hs.banner.title, sub: hs.banner.sub };
    // the Bubu rig must never be visible once the aircraft is rolling
    if (m2eprobe.plane.maxX > -600 && m2eprobe.seq === 7 && game.rigs.bubu.root.visible) res.bubuVisibleInFlight = true;
    // the drive: HUD state and camera continuity
    if (m2eprobe.drive.active) {
      res.hudDuringDrive.driving = res.hudDuringDrive.driving || hs.driving !== null;
      res.hudDuringDrive.objective = res.hudDuringDrive.objective || hs.objective;
      res.hudDuringDrive.guide = res.hudDuringDrive.guide || hs.guide !== null;
      res.hudDuringDrive.controls = res.hudDuringDrive.controls || hs.controls;
    } else if (hs.controls && !hs.prompt && !hs.inbox && hs.fade < 0.5 && m2eprobe.seq !== 10 && m2eprobe.seq !== 8 && m2eprobe.seq !== 9) res.controlsDuringCinematic++;
    const cam = game.cameraPosition;
    const black = hs.fade > 0.9 || lastFade > 0.9;
    lastFade = hs.fade;
    if (lastCam && ++camFrames > 3 && !black && !hs.call) {
      const j = cam.distanceTo(lastCam);
      if (m2eprobe.drive.active && j > res.driveJump) {
        res.driveJump = j;
        res.driveJumpAt = `from ${lastCam.x.toFixed(1)},${lastCam.y.toFixed(1)},${lastCam.z.toFixed(1)} to ${cam.x.toFixed(1)},${cam.y.toFixed(1)},${cam.z.toFixed(1)}`;
      }
      if (m2eprobe.seq === 10 && j > res.laptopJump) res.laptopJump = j;
    }
    lastCam = cam.clone();
    if (hs.call && !game.splitActive) res.splitDuringCall = false;

    // ---------- the player's part ----------
    if (hs.prompt && hs.prompt !== lastPrompt) {
      lastPrompt = hs.prompt;
      res.prompts.push(hs.prompt);
      if (hs.prompt.includes('Open Laptop') || hs.prompt.includes('Answer call')) game.input.pressInteract();
    }
    if (!hs.prompt) lastPrompt = '';
    const ib = hs.inbox;
    if (ib) {
      res.inbox.seen = true;
      ibWait++;
      if (ibStep === 0) {
        // nothing opens by itself
        ibIdle++;
        if (ib.openId !== null) res.inbox.idleOpen = true;
        if (ibIdle > 150) {
          inboxBridge.minimise(); // not allowed before the email was read
          ibStep = 1;
          ibWait = 0;
        }
      } else if (ibWait > 20) {
        ibWait = 0;
        if (ibStep === 1) {
          res.inbox.minimiseRefused = hs.inbox !== null && ib.phase === 'inbox';
          inboxBridge.open('news');
          ibStep = 2;
        } else if (ibStep === 2) {
          res.inbox.openedNews = ib.phase === 'open' && ib.openId === 'news';
          inboxBridge.back();
          ibStep = 3;
        } else if (ibStep === 3) {
          res.inbox.minimiseLockedAfterOther = ib.phase === 'inbox' && !ib.canMinimise;
          inboxBridge.open('adcb');
          ibStep = 4;
        } else if (ibStep === 4) {
          const it = ib.items.find((i) => i.id === 'adcb');
          res.inbox.openedAdcb = ib.phase === 'open' && ib.openId === 'adcb';
          if (it) {
            res.inbox.adcbFrom = it.mail.from;
            res.inbox.adcbSubject = it.mail.subject;
            res.inbox.adcbBody = [...it.mail.body, ...it.mail.sign].join(' | ');
          }
          inboxBridge.minimise(); // no effect while an email is open
          ibStep = 5;
        } else if (ibStep === 5) {
          res.inbox.minimiseLockedWhileOpen = ib.phase === 'open';
          inboxBridge.back();
          ibStep = 6;
        } else if (ibStep === 6) {
          if (ib.phase === 'inbox' && ib.canMinimise) {
            inboxBridge.minimise();
            ibStep = 7;
          }
        }
      }
    } else if (ibStep === 7) {
      res.inbox.finished = true;
    }
  });
  
  // ---------- the drive: a simple lane-keeping autopilot with traffic look-ahead ----------
  let dbg = 0;
  const BAY = { stopX: -312, z: 10.8 };
  m2eprobe.autoInput = (ph, c) => {
    const zT = ph.x > -274 ? 5.3 : Math.min(BAY.z, 5.3 + (-274 - ph.x) * 0.16);
    const want = Math.PI - Math.max(-0.32, Math.min(0.32, (ph.z - zT) * 0.3));
    let steer = Math.max(-1, Math.min(1, (ph.yaw - want) * 2.6));
    let lead = Infinity;
    let leadV = 0;
    for (const v of c.vehicles) {
      if (v.external || v.axis !== 'x' || v.dir !== -1 || Math.abs(v.lane - ph.z) > 1.9) continue;
      const gap = ph.x - v.pos - v.len / 2 - ph.halfLen;
      if (gap > -1 && gap < lead) {
        lead = gap;
        leadV = v.speed;
      }
    }
    const toStop = ph.x - BAY.stopX;
    const vWant = Math.max(0, Math.min(15, toStop * 0.42));
    let vTarget = vWant;
    if (lead < 30) vTarget = Math.min(vTarget, Math.max(0, leadV + (lead - 7) * 0.5));
    // stop for a red or yellow signal
    for (const [i, ix] of [90, 170].entries()) {
      const dist = ph.x - (ix + 9.5);
      if (dist > -0.5 && dist < 55 && c.signal(i) !== 'green') vTarget = Math.min(vTarget, Math.max(0, (dist - 1.0) * 0.5));
    }
    const err = vTarget - ph.v;
    dbg++;
    if (process.env.M2E_DEBUG && dbg % 240 === 0) console.log(`drive x=${ph.x.toFixed(1)} z=${ph.z.toFixed(2)} yaw=${ph.yaw.toFixed(2)} v=${ph.v.toFixed(2)} lead=${lead.toFixed(1)} leadV=${leadV.toFixed(1)} vT=${vTarget.toFixed(1)}`);
    const brake = err < -1.5 || (toStop < 3.5 && ph.v > 0.3) || (vTarget < 0.3 && ph.v < 1.2 && ph.v > 0.05);
    if (toStop < 6) steer = Math.max(-1, Math.min(1, (ph.yaw - Math.PI) * 2.6));
    return { throttle: brake ? 0 : Math.max(-0.3, Math.min(1, err * 0.6)), steer, brake };
  };

  if (opts.story) await h.until('the Final Scene completes (story mode shows no banner)', () => (JSON.parse(h.storage.getItem('dudu-bubu-save-v1') ?? '{}') as { m2s5Complete?: boolean }).m2s5Complete === true, 2400);
  else await h.until('the Final Scene ends with its banner', () => hud().banner?.scene === 9, 2400);
  return res;
}
