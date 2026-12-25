// The story manager's rules and the main menu: START / CONTINUE / REPLAY, no scene-selection list, settings.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost/' });
const g = globalThis as unknown as Record<string, unknown>;
g.window = dom.window;
g.document = dom.window.document;
g.localStorage = dom.window.localStorage;
g.HTMLElement = dom.window.HTMLElement;
g.IS_REACT_ACT_ENVIRONMENT = false;

const { createElement } = await import('react');
const { createRoot } = await import('react-dom/client');
const { flushSync } = await import('react-dom');
const { App } = await import('../src/App');
const { STORY, FINALE, nextStep, resumePoint, menuState, sceneDef } = await import('../src/game/story');
const { loadSave } = await import('../src/game/save');

let fails = 0;
const ok = (c: boolean, m: string): void => {
  if (!c) {
    fails++;
    console.error('FAIL - ' + m);
  } else console.log('  ok - ' + m);
};

// ---------- the registered story ----------
ok(STORY.length === 9, 'nine scenes are registered');
ok(STORY.every((s, i) => s.id === i + 1 && s.order === i + 1), 'scene ids and order are 1..9, in narrative order');
ok(new Set(STORY.map((s) => s.id)).size === 9 && new Set(STORY.map((s) => s.flag)).size === 9, 'no duplicate scene ids or completion flags');
ok(STORY.every((s, i) => s.next === (i === 8 ? FINALE : i + 2)), 'every scene points at its successor; the last points at the finale');
ok(nextStep(9) === FINALE && nextStep(1) === 2, 'nextStep follows the chain');
ok(STORY.map((s) => s.title).join('|') === 'The Arrival|Our First Night|A Day Together|A Bigger Dream|Our Everyday Routine|A New Journey|A Journey Home|Together Forever|UAE Visa, Airport Farewell and ADCB Selection', 'titles are in the required order');
ok(STORY.slice(0, 4).every((s) => s.chapter.startsWith('MISSION 1')) && STORY.slice(4, 8).every((s) => s.chapter.startsWith('MISSION 2')) && sceneDef(9).chapter.startsWith('FINAL CHAPTER'), 'chapters: Mission 1 (4), Mission 2 (4), Final Chapter (1)');
ok(sceneDef(4).kind === 'cinematic' && STORY.filter((s) => s.kind === 'playable').every((s) => s.required.length > 0), 'playable scenes name required objectives; the cinematic scene needs none');

// ---------- save -> menu state -> resume point ----------
const flagsUpTo = (n: number): Record<string, boolean> => Object.fromEntries(STORY.slice(0, n).map((s) => [s.flag, true]));
const withSave = (patch: Record<string, unknown>): ReturnType<typeof loadSave> => {
  dom.window.localStorage.setItem('dudu-bubu-save-v1', JSON.stringify(patch));
  return loadSave();
};
dom.window.localStorage.clear();
ok(menuState(loadSave()) === 'start' && resumePoint(loadSave()) === 1, 'no save: START OUR JOURNEY, begins at scene 1');
ok(menuState(withSave({ storyStarted: true, storyScene: 1 })) === 'continue' && resumePoint(loadSave()) === 1, 'started but nothing finished: CONTINUE resumes scene 1');
for (let n = 1; n <= 8; n++) {
  const sv = withSave({ ...flagsUpTo(n), home: '2bhk' });
  if (menuState(sv) !== 'continue' || resumePoint(sv) !== n + 1) ok(false, `after ${n} scene(s): continue at ${n + 1} (got ${menuState(sv)}, ${String(resumePoint(sv))})`);
}
ok(true, 'after every possible number of finished scenes, CONTINUE resumes at the next unfinished scene');
ok(resumePoint(withSave({ ...flagsUpTo(9) })) === FINALE && menuState(loadSave()) === 'continue', 'every scene done but credits unfinished: CONTINUE resumes the finale');
ok(menuState(withSave({ ...flagsUpTo(9), storyDone: true })) === 'replay' && resumePoint(loadSave()) === null, 'story complete: REPLAY OUR STORY');
ok(loadSave().scene1Complete === true && loadSave().storyDone === true, 'the saved flags survive a reload of the save');
withSave({ scene1Complete: true, storyScene: 99, objectives: ['1:x', 5] });
ok(loadSave().storyScene === undefined && (loadSave().objectives ?? []).length === 1, 'corrupt story fields in a save are ignored');

// ---------- the real main menu ----------
const rootEl = dom.window.document.getElementById('root') as HTMLElement;
const root = createRoot(rootEl);
const text = (): string => rootEl.textContent ?? '';
const buttons = (): string[] => Array.from(rootEl.querySelectorAll('button')).map((b) => (b.textContent ?? '').trim());
const click = (label: string): void => {
  const b = Array.from(rootEl.querySelectorAll('button')).find((x) => (x.textContent ?? '').trim() === label);
  if (!b) throw new Error(`no button "${label}" in [${buttons().join(' | ')}]`);
  flushSync(() => {
    b.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  });
};
const mount = (): void => {
  flushSync(() => root.render(createElement(App, { key: Math.random() })));
};

dom.window.localStorage.clear();
mount();
ok(text().includes('Dudu') && text().includes('Bubu') && text().includes('Our Love Story'), 'the menu shows DUDU & BUBU and "Our Love Story"');
ok(JSON.stringify(buttons()) === JSON.stringify(['START OUR JOURNEY', 'SETTINGS']), `a new player sees only START OUR JOURNEY and SETTINGS (${buttons().join(' | ')})`);

withSave({ ...flagsUpTo(6), home: '2bhk' });
mount();
ok(JSON.stringify(buttons()) === JSON.stringify(['CONTINUE OUR JOURNEY', 'SETTINGS']), `with progress: CONTINUE OUR JOURNEY and SETTINGS (${buttons().join(' | ')})`);
ok(text().includes('Next: Mission 2 · A Journey Home'), 'the menu says where Continue resumes');
ok(!/Replay|Play Scene|Play Mission|Replay Mission/i.test(text()), 'no list of scene or replay buttons on the main menu');

withSave({ ...flagsUpTo(9), storyDone: true, home: '2bhk' });
mount();
ok(JSON.stringify(buttons()) === JSON.stringify(['REPLAY OUR STORY', 'CHAPTERS', 'SETTINGS']), `a finished story offers REPLAY OUR STORY, CHAPTERS, SETTINGS (${buttons().join(' | ')})`);
ok(!/The Arrival|A Bigger Dream/.test(text()), 'chapter titles are not on the main screen');
click('CHAPTERS');
const chapterButtons = buttons().filter((b) => /^\d\. /.test(b));
ok(chapterButtons.length === 9 && chapterButtons[0] === '1. The Arrival' && chapterButtons[8]?.startsWith('9. UAE Visa'), 'the optional chapter screen (after completion) lists the nine chapters in order');
click('Back');

// ---------- settings ----------
dom.window.localStorage.clear();
mount();
click('SETTINGS');
ok(text().includes('Music: On') && text().includes('Sound effects: On'), 'settings: audio is on by default');
click('Music: On');
ok(text().includes('Music: Off'), 'settings: music toggles off');
ok(dom.window.localStorage.getItem('dudu-bubu-settings-v1')?.includes('"music":false') === true, 'settings are saved');
mount();
click('SETTINGS');
ok(text().includes('Music: Off'), 'settings survive a reload');
click('Back');
ok(JSON.stringify(buttons()) === JSON.stringify(['START OUR JOURNEY', 'SETTINGS']), 'Back returns to the main menu');

root.unmount();
if (fails) {
  console.error(`${fails} check(s) failed`);
  process.exit(1);
}
console.log('menu and story rules passed');
