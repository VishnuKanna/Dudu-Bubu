// Headless playthrough of Mission 2 - Scene 4, started directly (as from the main menu after Mission 2 Scene 3 is complete).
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
dom.window.localStorage.setItem('dudu-bubu-save-v1', JSON.stringify({ scene1Complete: true, scene2Complete: true, scene3Complete: true, scene4Complete: true, m2s1Complete: true, m2s2Complete: true, m2s3Complete: true, home: '2bhk' }));

const { Game } = await import('../src/game/game');
const { playMission2d, M2D_LINES } = await import('./mission2d-play');
const { m2dprobe } = await import('../src/game/mission2d');
const game = new Game(
  dom.window.document.getElementById('c') as unknown as HTMLCanvasElement,
  dom.window.document.getElementById('overlay') as unknown as HTMLElement,
  { setSize() {}, render() {}, dispose() {} },
  { scene: 8 },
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
    throw new Error(`Timed out waiting for: ${name} (seq=${m2dprobe.log.join(',')} dudu=${s.x.toFixed(1)},${s.y.toFixed(2)},${s.z.toFixed(1)} prompt=${game.hud.get().prompt} sign=${game.hud.get().sign?.phase})`);
  },
  async steer() {
    throw new Error('not used');
  },
};
game.start();
const r = await playMission2d(harness);
const fail = (m: string): never => {
  throw new Error(m);
};
// ---- script ----
for (const [i, l] of M2D_LINES.entries()) if (!r.lines.includes(l)) fail(`missing spec line ${i}: ${l}`);
harness.step(`all ${M2D_LINES.length} scripted dialogue lines were spoken`);
const order = M2D_LINES.map((l) => r.lines.indexOf(l));
if (order.some((v, i) => i > 0 && v < (order[i - 1] ?? -1))) fail(`dialogue out of order: ${order.join(',')}`);
harness.step('dialogue is in script order');
const wantSeq = ['1:job struggles', "2:Bubu's offer", '3:one month of trying', '4:getting ready', '5:court marriage', '6:family photographs', '7:returning home'];
if (r.seqs.join('|') !== wantSeq.join('|')) fail(`sequences ran as ${r.seqs.join(' | ')}`);
harness.step('sequences ran in order: struggles, offer, one month, getting ready, court marriage, photographs, home');
// ---- sequence 1: the rejections ----
const rej = r.mails.filter((m) => m.startsWith('reject:'));
if (rej.length < 3) fail(`rejection emails: ${rej.length}`);
if (!r.calendars.includes('AUGUST 24') || !r.calendars.includes('SEPTEMBER 1')) fail(`calendar: ${r.calendars.join(', ')}`);
for (const t of ['Checking job portals', 'Updating his resume', 'Applying for jobs', 'An online interview', 'Waiting for the result']) if (!r.titles.includes(t)) fail(`montage caption missing: ${t}`);
harness.step(`the job-search montage ran over several mornings (${r.calendars.slice(0, 6).join(', ')}) with ${rej.length} rejection emails`);
// ---- sequence 2: the offer ----
const offer = r.mails.find((m) => m.startsWith('offer:'));
if (offer !== 'offer:Official Employment Offer – Khalifa University') fail(`offer mail: ${offer}`);
const ob = r.mailBodies[offer ?? ''] ?? '';
for (const need of ['Khalifa University', 'Monthly Salary: AED 10,000', 'Location: UAE', 'Dear Bubu,', 'Congratulations!', 'We are pleased to offer you an employment opportunity at Khalifa University, UAE.', 'We look forward to welcoming you to our university.', 'Please review your offer details and complete the required formalities.', 'Human Resources Team']) {
  if (!ob.includes(need)) fail(`offer email lacks "${need}": ${ob}`);
}
if (/Position: (?!\[)/.test(ob)) fail('the offer invents a specific position');
harness.step('Bubu\'s fictional offer email shows AED 10,000 per month, UAE, and a neutral position placeholder');
// ---- sequence 3: one month and the second round ----
const sec = r.mails.find((m) => m.startsWith('interview:'));
if (sec !== 'interview:Interview Update – Selected for Next Round') fail(`second-round mail: ${sec}`);
const sb = r.mailBodies[sec ?? ''] ?? '';
if (!sb.includes('shortlisted for the second round of interviews') || !sb.includes('Recruitment Team')) fail(`second-round body: ${sb}`);
if (/offer of employment|we are pleased to offer/i.test(sb)) fail('the second-round email claims a job offer');
if (r.mails.filter((m) => m.startsWith('interview:')).length !== 1) fail('more than one interview mail');
if (!['SEPTEMBER 5', 'SEPTEMBER 9', 'SEPTEMBER 15', 'SEPTEMBER 21', 'SEPTEMBER 27', 'OCTOBER 3'].every((c) => r.calendars.includes(c))) fail(`one-month calendar: ${r.calendars.join(', ')}`);
if (!r.titles.some((t) => t.startsWith('Second round shortlist'))) fail('second-round title missing');
if (!r.titles.includes('Java and system design')) fail('Java / system design preparation missing');
harness.step('the one-month montage ran September to October, then the second-round email arrived (no job offer shown)');
// ---- sequence 4 ----
if (!['OCTOBER 5', 'OCTOBER 8', 'OCTOBER 10', 'OCTOBER 12'].every((c) => r.calendars.includes(c))) fail(`marriage calendar: ${r.calendars.join(', ')}`);
if (!m2dprobe.outfits.includes('festive')) fail('no marriage outfits');
harness.step('the calendar moved to marriage day (12 October) and both wore their marriage outfits');
// ---- sequence 5: the registry and the signatures ----
const reg = m2dprobe.registry;
if (!reg || reg.lights.length < 3 || !reg.form || !reg.certificate) fail('registry environment missing');
const s = r.sign;
if (!s.tooSmallRejected) fail('a dot was accepted as a signature');
if (!s.groomNote || !s.groomBeforeBride) fail(`groom signature flow: ${JSON.stringify(s)}`);
if (!s.brideNoteOnReview) fail(`bride note: ${JSON.stringify(s)}`);
if (s.seenPhases.join(',') !== 'groom,bride,review,view') fail(`sign phases: ${s.seenPhases.join(',')}`);
harness.step('signing flow: groom pad, "Dudu\'s signature completed.", bride pad, "Bubu\'s signature completed.", review');
if (!s.redoUsed || m2dprobe.signSteps.join(',') !== 'groom,bride,review,redo,submitted,stamped,viewed') fail(`sign steps: ${m2dprobe.signSteps.join(',')}`);
harness.step('a signature was corrected on the review page before the final submit');
if (!s.registrarSeen || !s.stampSeen) fail('registrar signature / stamp missing');
if (s.docDate !== '12 October (in-game date)') fail(`form date: ${s.docDate}`);
if (!s.controlsHidden) fail('movement controls stayed visible while signing');
harness.step('the registrar added the in-game signature and stamp; the form shows the configured in-game date; controls hidden while signing');
const sg = m2dprobe.signatures;
if (!sg.groom || !sg.bride || sg.groom.length < 1 || sg.bride.length < 1) fail('signatures were not stored');
if (JSON.stringify(sg.groom) === JSON.stringify(sg.bride)) fail('both signatures are identical');
if (!s.viewOk) fail('the certificate view lost a signature');
harness.step('both drawn signatures were kept on the form and shown again when viewing the certificate');
// ---- sequence 6: photographs ----
const wantPhotos = ['Our marriage certificate', 'Standing together', "With Dudu's family", "With Bubu's family", 'Both families together', 'One big family'];
for (const t of wantPhotos) if (!r.photos.titles.some((p) => p.endsWith(t))) fail(`photo missing: ${t} (${r.photos.titles.join(' | ')})`);
if (!r.photos.previewSeen || !r.photos.shutterSeen) fail(`photo UI: ${JSON.stringify(r.photos)}`);
if (r.photos.album < 6) fail(`album has ${r.photos.album}`);
harness.step(`six family photographs taken with the in-game camera and saved to the album (${r.photos.album})`);
// ---- sequence 7 ----
if (!m2dprobe.certificateStored) fail('the certificate was not put away');
if (!r.prompt.some((p) => p.includes('Look at the certificate'))) fail(`prompts: ${r.prompt.join(' | ')}`);
harness.step('Dudu viewed the certificate (player prompt) and put it in a safe place');
if (r.maxJump > 3) fail(`camera jumped ${r.maxJump.toFixed(2)} m at ${r.jumpAt}`);
harness.step(`camera never jumped (max step ${r.maxJump.toFixed(2)} m)`);
const ti = r.titles.findIndex((t) => t.startsWith('MISSION 2 – SCENE 4 COMPLETE'));
const tj = r.titles.findIndex((t) => t === 'OFFICIALLY, FOREVER. / Two people, one journey, one lifetime together.');
if (ti < 0 || tj < 0 || ti > tj) fail(`titles: ${r.titles.join(' | ')}`);
if (!r.banner || r.banner.title !== 'MISSION 2 – SCENE 4 COMPLETE') fail('completion banner missing');
harness.step('final titles shown in order, then the completion banner');
const save = JSON.parse(dom.window.localStorage.getItem('dudu-bubu-save-v1') ?? '{}') as Record<string, unknown> & { signatures?: { groom: unknown[]; bride: unknown[] } };
if (save.m2s4Complete !== true) fail('save flag m2s4Complete missing');
if (!save.signatures || save.signatures.groom.length < 1 || save.signatures.bride.length < 1) fail('signatures missing from the save');
if (save.m2s1Complete !== true || save.m2s2Complete !== true || save.m2s3Complete !== true || save.scene4Complete !== true || save.home !== '2bhk') fail('earlier progress lost');
harness.step('progress saved with both signatures; earlier scenes preserved');
for (let i = 0; i < 600; i++) await frame();
if (game.snapshot().scene !== 8) fail('another scene started automatically');
harness.step('no other scene was started automatically');
if (errors.length) fail(`console errors: ${errors.join(' | ')}`);
harness.step('no console errors');
game.dispose();
console.log('\nMission 2 – Scene 4 playthrough passed');
process.exit(0);
