// Shared Mission 2 - Scene 4 playthrough ("Together Forever"): the cinematics are watched; the signing, the viewfinder and the certificate prompt are played.
import * as THREE from 'three';
import { m2dprobe } from '../src/game/mission2d';
import { enoughInk, signBridge, signLog } from '../src/game/signing';
import type { Stroke } from '../src/game/store';
import type { Harness } from './scene2-play';

export const M2D_LINES = [
  "I'm trying every day, but nothing is working.",
  "Don't lose hope. You're doing your best.",
  'What if I never get selected?',
  "I'll always believe in you, even when you stop believing in yourself.",
  "I don't want to disappoint you.",
  "You could never disappoint me. We'll figure everything out together.",
  'Dudu! Dudu! My offer letter arrived!',
  'Really? Let me see!',
  'Khalifa University!',
  "That's amazing!",
  'Ten thousand dirhams!',
  "I'm so proud of you!",
  'Bubu! Come here!',
  'What happened?',
  'I cleared the first round!',
  'Really?!',
  "I'm selected for the second round!",
  'I told you! I knew you could do it!',
  "I couldn't have done it without you.",
  "So, we're officially married now!",
  'Forever, Dudu.',
  'Forever.',
  "We've come a long way.",
  "And we're only getting started.",
  'So many memories already.',
  'And a lifetime more to come.',
];

/** A wavy "signature": a name-like squiggle and an underline, as flat x,y pairs in 0..1. */
export function fakeSignature(seed: number): Stroke[] {
  const a: number[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    a.push(0.08 + t * 0.8, 0.55 + Math.sin(t * 14 + seed) * 0.22 * (1 - t * 0.4));
  }
  const b: number[] = [];
  for (let i = 0; i <= 12; i++) b.push(0.1 + i * 0.065, 0.82 - i * 0.004);
  return [a, b];
}

export interface Result {
  lines: string[];
  seqs: string[];
  calendars: string[];
  mails: string[];
  titles: string[];
  mailBodies: Record<string, string>;
  maxJump: number;
  jumpAt: string;
  banner: { title: string; sub: string } | null;
  sign: {
    tooSmallRejected: boolean;
    groomNote: boolean;
    brideNoteOnReview: boolean;
    seenPhases: string[];
    groomBeforeBride: boolean;
    redoUsed: boolean;
    registrarSeen: boolean;
    stampSeen: boolean;
    viewOk: boolean;
    controlsHidden: boolean;
    docDate: string;
  };
  photos: { titles: string[]; previewSeen: boolean; shutterSeen: boolean; album: number; early: boolean };
  prompt: string[];
  maxLetterboxWhileSigning: number;
}

export async function playMission2d(h: Harness): Promise<Result> {
  const { game } = h;
  const hud = () => game.hud.get();
  const res: Result = {
    lines: [],
    seqs: [],
    calendars: [],
    mails: [],
    titles: [],
    mailBodies: {},
    maxJump: 0,
    jumpAt: '',
    banner: null,
    sign: { tooSmallRejected: false, groomNote: false, brideNoteOnReview: false, seenPhases: [], groomBeforeBride: false, redoUsed: false, registrarSeen: false, stampSeen: false, viewOk: false, controlsHidden: true, docDate: '' },
    photos: { titles: [], previewSeen: false, shutterSeen: false, album: 0, early: false },
    prompt: [],
    maxLetterboxWhileSigning: 0,
  };
  const seen = new Set<string>();
  let lastCam: THREE.Vector3 | null = null;
  let lastFade = 1;
  let camFrames = 0;
  let lastTitle = '';
  let lastMail = '';
  let frames = 0;
  // autopilot state
  let groomDone = false;
  let brideCount = 0;
  let reviewCount = 0;
  let viewDone = false;
  let lastPrompt = '';
  let camStep = 0;
  let camWait = 0;
  let drawnGroom: Stroke[] = [];
  let drawnBride: Stroke[] = [];

  h.onFrame(() => {
    const s = game.snapshot();
    if (s.scene !== 8) return;
    frames++;
    const hs = hud();
    const b = h.overlay.querySelector('.bubble.show .bubble-text');
    const tx = b?.textContent;
    if (tx && !seen.has(tx)) {
      seen.add(tx);
      res.lines.push(tx);
    }
    const tag = m2dprobe.log[m2dprobe.log.length - 1];
    if (tag && res.seqs[res.seqs.length - 1] !== tag) res.seqs.push(tag);
    if (hs.title?.main && hs.title.main !== lastTitle) {
      lastTitle = hs.title.main;
      res.titles.push(hs.title.main + (hs.title.sub ? ` / ${hs.title.sub}` : ''));
    }
    if (hs.calendar) {
      const k = `${hs.calendar.month} ${hs.calendar.day}`;
      if (!res.calendars.includes(k)) res.calendars.push(k);
    }
    if (hs.mail) {
      const k = `${hs.mail.kind}:${hs.mail.subject}`;
      if (k !== lastMail) {
        lastMail = k;
        res.mails.push(k);
        res.mailBodies[k] = [hs.mail.from, ...hs.mail.fields.map(([a, c]) => `${a}: ${c}`), ...hs.mail.body, ...hs.mail.sign].join(' | ');
      }
    } else lastMail = '';
    if (hs.banner?.scene === 8) res.banner = { title: hs.banner.title, sub: hs.banner.sub };
    if (hs.camera && hs.photoPreview) res.photos.previewSeen = true;
    if (hs.camera && hs.camera.flash > 0.2) res.photos.shutterSeen = true;
    if (hs.sign) {
      res.sign.docDate = hs.sign.date;
      if (hs.controls || hs.prompt) res.sign.controlsHidden = false;
      res.maxLetterboxWhileSigning = Math.max(res.maxLetterboxWhileSigning, hs.letterbox ? 1 : 0);
    }
    // camera jumps (cuts hidden by a fade, the viewfinder or the signing screen do not count)
    const cam = game.cameraPosition;
    const black = hs.fade > 0.9 || lastFade > 0.9 || !!hs.camera || !!hs.sign;
    lastFade = hs.fade;
    if (lastCam && ++camFrames > 3 && !black) {
      const j = cam.distanceTo(lastCam);
      if (j > res.maxJump) {
        res.maxJump = j;
        res.jumpAt = `from ${lastCam.x.toFixed(1)},${lastCam.y.toFixed(1)},${lastCam.z.toFixed(1)} to ${cam.x.toFixed(1)},${cam.y.toFixed(1)},${cam.z.toFixed(1)} frame ${frames} seq ${tag}`;
      }
    }
    lastCam = cam.clone();

    // ---------- the player's part ----------
    const sg = hs.sign;
    if (sg && !res.sign.seenPhases.includes(sg.phase)) res.sign.seenPhases.push(sg.phase);
    if (sg?.phase === 'groom' && !groomDone) {
      groomDone = true;
      // a dot is not a signature
      res.sign.tooSmallRejected = !signBridge.confirm('groom', [[0.5, 0.5]]) && signLog.rejectedEmpty > 0;
      drawnGroom = fakeSignature(1);
      if (!enoughInk(drawnGroom)) throw new Error('test signature too small');
      signBridge.confirm('groom', drawnGroom);
    } else if (sg?.phase === 'bride' && sg.bride === null) {
      brideCount++;
      if (brideCount === 1) {
        res.sign.groomBeforeBride = !!sg.groom && sg.groom.length === drawnGroom.length;
        res.sign.groomNote = sg.note === "Dudu's signature completed.";
      }
      drawnBride = fakeSignature(2 + brideCount);
      signBridge.confirm('bride', drawnBride);
    } else if (sg?.phase === 'review') {
      if (sg.registrar) res.sign.registrarSeen = true;
      if (sg.stamp) res.sign.stampSeen = true;
    }
    if (sg?.phase === 'review' && !sg.registrar) {
      const key = reviewCount;
      if (key === lastReviewHandled) return;
      lastReviewHandled = key;
      reviewCount++;
      if (reviewCount === 1) {
        res.sign.brideNoteOnReview = sg.note === "Bubu's signature completed.";
        res.sign.redoUsed = true;
        signBridge.redo('bride');
      } else {
        signBridge.submit();
      }
    }
    if (sg?.phase === 'view' && !viewDone) {
      viewDone = true;
      res.sign.viewOk = !!sg.groom && !!sg.bride && sg.groom.length === drawnGroom.length && sg.bride.length === drawnBride.length && sg.registrar && sg.stamp;
      signBridge.close();
    }
    if (hs.prompt && hs.prompt !== lastPrompt) {
      lastPrompt = hs.prompt;
      res.prompt.push(hs.prompt);
      if (hs.prompt.includes('Look at the certificate')) {
        game.input.pressInteract();
      }
    }
    if (!hs.prompt) lastPrompt = '';
    // the viewfinder: take all six pictures, then finish
    if (hs.camera) {
      camWait++;
      if (camWait > 24) {
        camWait = 0;
        if (camStep < 12) {
          if (camStep % 2 === 0) {
            if (camStep === 0) {
              game.input.pushAction('finish'); // too early: must be refused
            }
            game.input.pushAction(`pick:${camStep / 2}`);
          } else game.input.pushAction('rep');
          camStep++;
        } else if (camStep === 12) {
          camStep++;
          game.input.pushAction('album');
        } else if (camStep === 13) {
          camStep++;
          game.input.pushAction('album');
        } else {
          game.input.pushAction('finish');
        }
      }
      if (camStep === 1 && hs.camera.taken === 0) res.photos.early = true;
    }
  });
  let lastReviewHandled = -1;

  await h.until('Scene 4 ends with its banner', () => hud().banner?.scene === 8, 1500);
  res.photos.titles = m2dprobe.photoLog;
  res.photos.album = hud().album.length;
  return res;
}
