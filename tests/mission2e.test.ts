// Headless playthrough of Mission 2 - Final Scene, started directly (as from the main menu after Mission 2 Scene 4 is complete).
import { JSDOM } from 'jsdom';
import type { Harness } from './scene2-play';

const dom = new JSDOM('<!doctype html><div id="overlay"></div><div id="host"><canvas id="c"></canvas></div>', { url: 'http://localhost/' });
const g = globalThis as unknown as Record<string, unknown>;
g.window = dom.window;
g.document = dom.window.document;
g.localStorage = dom.window.localStorage;
g.HTMLElement = dom.window.HTMLElement;
g.ResizeObserver = class {
  observe(): void {}
  disconnect(): void {}
};
let pending: ((t: number) => void) | null = null;
g.requestAnimationFrame = (cb: (t: number) => void): number => {
  pending = cb;
  return 1;
};
g.cancelAnimationFrame = (): void => {
  pending = null;
};
const errors: string[] = [];
const origError = console.error;
console.error = (...a: unknown[]) => {
  const t = a.map(String).join(' ');
  if (t.includes("HTMLCanvasElement's getContext()")) return;
  errors.push(t);
  origError(...a);
};
dom.window.localStorage.setItem('dudu-bubu-save-v1', JSON.stringify({ scene1Complete: true, scene2Complete: true, scene3Complete: true, scene4Complete: true, m2s1Complete: true, m2s2Complete: true, m2s3Complete: true, m2s4Complete: true, home: '2bhk' }));

const { Game } = await import('../src/game/game');
const { playMission2e, M2E_LINES } = await import('./mission2e-play');
const { m2eprobe } = await import('../src/game/mission2e');
const { inboxLog } = await import('../src/game/inbox');
const game = new Game(
  dom.window.document.getElementById('c') as unknown as HTMLCanvasElement,
  dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  { setSize() {}, render() {}, dispose() {} },
  { scene: 9 },
);
let simT = performance.now();
const hooks: Array<() => void> = [];
const flush = () => new Promise<void>((r) => setImmediate(r));
async function frame(): Promise<void> {
  const cb = pending;
  simT += 1000 / 60;
  if (cb) cb(simT);
  await flush();
  for (const fn of hooks) fn();
}
const harness: Harness = {
  game,
  overlay: dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  storage: dom.window.localStorage,
  errors,
  frame,
  onFrame: (fn) => hooks.push(fn),
  step: (m) => console.log(`  ok - ${m}`),
  async until(name, cond, maxSeconds) {
    for (let i = 0; i < maxSeconds * 60; i++) {
      if (cond()) return;
      await frame();
    }
    const s = game.snapshot();
    throw new Error(`Timed out waiting for: ${name} (seq=${m2eprobe.log.slice(-4).join(',')} dudu=${s.x.toFixed(1)},${s.y.toFixed(2)},${s.z.toFixed(1)} prompt=${game.hud.get().prompt} drive=${JSON.stringify(m2eprobe.drive)})`);
  },
  async steer() {
    throw new Error('not used');
  },
};
game.start();
const r = await playMission2e(harness);
const fail = (m: string): never => {
  throw new Error(m);
};
// ---- script ----
for (const [i, l] of M2E_LINES.entries()) if (!r.lines.includes(l)) fail(`missing spec line ${i}: ${l}`);
harness.step(`all ${M2E_LINES.length} scripted dialogue lines were spoken`);
const order = M2E_LINES.map((l) => r.lines.indexOf(l));
if (order.some((v, i) => i > 0 && v < (order[i - 1] ?? -1))) fail(`dialogue out of order: ${order.join(',')}`);
harness.step('dialogue is in script order');
const wantSeq = ['1:visa approved', '2:packing', '3:two cars', '3:boarding', '3:leaving', '4:drive', '5:arrival', '6:farewell', '7:bubu enters', '8:return home', '9:video call', '10:laptop', '11:good news', '12:montage', '13:ending'];
if (r.seqs.join('|') !== wantSeq.join('|')) fail(`sequences ran as ${r.seqs.join(' | ')}`);
harness.step('sequences ran in order: visa, packing, two cars, drive, arrival, farewell, Bubu enters, return home, call, laptop, news, montage, ending');
// ---- 1: the visa ----
if (!r.notices.some((n) => n.startsWith('UAE VISA APPROVED'))) fail(`notifications: ${r.notices.join(' | ')}`);
const visa = r.mails.find((m) => m.startsWith('visa:'));
if (visa !== 'visa:UAE VISA APPROVED') fail(`visa mail: ${visa}`);
const vb = r.mailBodies[visa ?? ''] ?? '';
if (!vb.includes('Applicant: Bubu') || !vb.includes('Status: APPROVED') || !vb.includes('fictional')) fail(`visa body: ${vb}`);
if (/\b[A-Z]{1,2}\d{6,}\b/.test(vb)) fail('the visa shows an official-looking number');
harness.step('a fictional "UAE VISA APPROVED" notification and visa screen were shown (no real template or numbers)');
// ---- 3: the two cars ----
const xo = m2eprobe.occupants.xuv;
const so = m2eprobe.occupants.swift;
if (xo.length !== 4 || !xo.includes('Dudu') || new Set(xo).size !== 4) fail(`XUV occupants: ${xo.join(', ')}`);
if (so.length !== 5 || !so.includes('Bubu') || new Set(so).size !== 5) fail(`Swift occupants: ${so.join(', ')}`);
harness.step(`XUV carries ${xo.length} (${xo.join(', ')}); the Swift carries ${so.length} (${so.join(', ')})`);
if (m2eprobe.luggage.loaded !== 3 || m2eprobe.luggage.unloaded !== 3) fail(`luggage ${JSON.stringify(m2eprobe.luggage)}`);
harness.step('three bags were loaded into the XUV boot at home and unloaded at the airport');
// ---- 4: the drive ----
const dv = m2eprobe.drive;
if (!dv.arrived) fail('the drive did not arrive');
if (!r.hudDuringDrive.driving || !r.hudDuringDrive.guide || r.hudDuringDrive.objective !== 'Destination: Airport') fail(`drive HUD: ${JSON.stringify(r.hudDuringDrive)}`);
harness.step('the drive showed "Destination: Airport", the driving HUD and a guide arrow');
if (dv.distance < 520) fail(`drove only ${dv.distance.toFixed(0)} m`);
harness.step(`drove ${dv.distance.toFixed(0)} m from the city across the flyover road to the airport (top speed ${(dv.maxSpeed * 3.6).toFixed(0)} km/h, ${dv.bumps} bump(s), ${dv.scrapes} edge scrape(s))`);
if (dv.swiftOverlap !== 0 || dv.minConvoyGap < 4.0) fail(`convoy overlap frames ${dv.swiftOverlap}, min gap ${dv.minConvoyGap.toFixed(2)}`);
if (dv.maxConvoyGap > 26) fail(`the Swift fell back ${dv.maxConvoyGap.toFixed(1)} m`);
if (dv.maxSwiftStep > 1.6) fail(`the Swift jumped ${dv.maxSwiftStep.toFixed(2)} m in one frame`);
harness.step(`the Swift followed in convoy: gap ${dv.minConvoyGap.toFixed(1)}–${dv.maxConvoyGap.toFixed(1)} m, never overlapped, biggest step ${dv.maxSwiftStep.toFixed(2)} m per frame`);
if (r.driveJump > 3) fail(`camera jumped ${r.driveJump.toFixed(2)} m during the drive at ${r.driveJumpAt}`);
harness.step(`the drive camera never jumped (max step ${r.driveJump.toFixed(2)} m)`);
if (m2eprobe.parked.gap < 6.5 || m2eprobe.parked.gap > 14 || m2eprobe.parked.dz > 2.5 || !m2eprobe.parked.inBay) fail(`parked: ${JSON.stringify(m2eprobe.parked)}`);
harness.step(`both cars parked in the drop-off bay, one behind the other (${m2eprobe.parked.gap.toFixed(1)} m apart)`);
// ---- 5-7: the airport ----
for (const need of ['5:arrival', '6:farewell', '7:bubu enters']) if (!r.seqs.includes(need)) fail(`missing ${need}`);
if (m2eprobe.boards.join(',') !== 'BOARDING,GATE CLOSING,DEPARTED') fail(`departure board: ${m2eprobe.boards.join(',')}`);
if (m2eprobe.plane.maxY < 40 || !m2eprobe.plane.gearUp || m2eprobe.plane.maxX < -200) fail(`takeoff: ${JSON.stringify(m2eprobe.plane)}`);
if (r.bubuVisibleInFlight) fail('Bubu was visible while the aircraft took off');
harness.step(`departure board went BOARDING → GATE CLOSING → DEPARTED; the aircraft rolled, lifted off (${m2eprobe.plane.maxY.toFixed(0)} m) and retracted its gear; Bubu was never shown on the runway`);
// ---- 8: home ----
if (!r.titles.includes('Back home')) fail(`titles: ${r.titles.join(' | ')}`);
if (!r.prompts.some((p) => p === 'E – Answer call')) fail(`prompts: ${r.prompts.join(' | ')}`);
if (!r.notices.some((n) => n.startsWith('Incoming video call'))) fail('incoming call notification missing');
harness.step('Dudu drove home, the family left, he entered the quiet house and answered the incoming call (player prompt)');
// ---- 9, 11: the split-screen calls ----
if (!r.callSeen || r.callSeen.left !== 'Dudu@Home' || r.callSeen.right !== 'Bubu@UAE') fail(`call overlay: ${JSON.stringify(r.callSeen)}`);
if (!r.splitDuringCall) fail('the call was shown without the split view');
if (m2eprobe.split.calls < 3 || m2eprobe.split.frames < 600) fail(`split ${JSON.stringify(m2eprobe.split)}`);
harness.step(`the video calls used the split screen with live timers (${m2eprobe.split.calls} calls, ${m2eprobe.split.frames} frames)`);
// ---- 10: the laptop ----
if (!r.prompts.includes('E – Open Laptop')) fail(`prompts: ${r.prompts.join(' | ')}`);
const ib = r.inbox;
if (!ib.seen || ib.idleOpen) fail(`inbox ${JSON.stringify(ib)}`);
if (!ib.minimiseRefused || !ib.openedNews || !ib.minimiseLockedAfterOther || !ib.openedAdcb || !ib.minimiseLockedWhileOpen || !ib.finished) fail(`inbox flow ${JSON.stringify(ib)}`);
if (ib.adcbFrom !== 'ADCB Recruitment Team' || ib.adcbSubject !== 'Congratulations – Selection Confirmation') fail(`ADCB mail: ${ib.adcbFrom} / ${ib.adcbSubject}`);
for (const need of ['Dear Dudu,', 'Congratulations!', 'We are pleased to inform you that you have been selected for the position at ADCB.', 'We appreciate your time and participation throughout the recruitment process.', 'Further onboarding details will be communicated to you.', 'Regards', 'Recruitment Team', 'ADCB']) {
  if (!ib.adcbBody.includes(need)) fail(`ADCB body lacks "${need}": ${ib.adcbBody}`);
}
if (/AED|salary|joining date|contract/i.test(ib.adcbBody)) fail('the ADCB email looks like an employment document');
if (inboxLog.opened.join(',') !== 'news,adcb' || inboxLog.minimised !== 1) fail(`inbox log ${JSON.stringify(inboxLog)}`);
harness.step('the laptop needed a real prompt; nothing opened by itself; the ADCB email had to be selected, read and closed before the laptop could be minimised');
if (r.laptopJump > 3.5) fail(`camera jumped ${r.laptopJump.toFixed(2)} m at the laptop`);
// ---- 12 and the ending ----
if (r.calendars.length < 8) fail(`calendar: ${r.calendars.join(', ')}`);
if (r.calendars.some((c) => /\b20\d\d\b/.test(c))) fail('the calendar shows a year / reunion date');
harness.step(`the montage flipped the calendar through ${r.calendars.length} dates with no reunion date: ${r.calendars.join(', ')}`);
if (!r.notices.includes('Bubu: Waiting for you ❤️')) fail(`messages: ${r.notices.join(' | ')}`);
const t1 = r.titles.findIndex((t) => t === 'MISSION 2 – COMPLETE');
const t2 = r.titles.findIndex((t) => t === 'UNTIL WE MEET AGAIN ❤️ / Two hearts. Two countries. One future.');
if (t1 < 0 || t2 < 0 || t1 > t2) fail(`titles: ${r.titles.join(' | ')}`);
if (!r.banner || r.banner.title !== 'MISSION 2 – COMPLETE') fail('completion banner missing');
harness.step('"Waiting for you ❤️" arrived, then the titles MISSION 2 – COMPLETE → UNTIL WE MEET AGAIN ❤️ → subtitle, then the banner');
const save = JSON.parse(dom.window.localStorage.getItem('dudu-bubu-save-v1') ?? '{}') as Record<string, unknown>;
if (save.m2s5Complete !== true) fail('save flag m2s5Complete missing');
if (save.m2s1Complete !== true || save.m2s2Complete !== true || save.m2s3Complete !== true || save.m2s4Complete !== true || save.scene4Complete !== true || save.home !== '2bhk') fail('earlier progress lost');
harness.step('progress saved; earlier scenes preserved');
for (let i = 0; i < 600; i++) await frame();
if (game.snapshot().scene !== 9) fail('another scene started automatically');
harness.step('no other scene (no Mission 3) was started automatically');
if (errors.length) fail(`console errors: ${errors.join(' | ')}`);
harness.step('no console errors');
game.dispose();
console.log('\nMission 2 – Final Scene playthrough passed');
process.exit(0);
