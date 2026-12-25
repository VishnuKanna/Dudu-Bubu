import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Game } from './game/game';
import { m2bprobe } from './game/mission2b';
import { m2cprobe } from './game/mission2c';
import { m2dprobe } from './game/mission2d';
import { m2eprobe } from './game/mission2e';
import { loadSave } from './game/save';
import { describe, MENU_LABEL, menuState, resumePoint, STORY, StepId } from './game/story';
import { GameHud } from './ui/GameHud';

declare global {
  interface Window {
    /** Set only when the page is opened with ?debug, so the simulation can be inspected and fast-forwarded. */
    __dudu?: Game;
    __m2b?: typeof m2bprobe;
    __m2c?: typeof m2cprobe;
    __m2d?: typeof m2dprobe;
    __m2e?: typeof m2eprobe;
  }
}

type Screen = 'menu' | 'playing';
type MenuPanel = 'main' | 'settings' | 'chapters';
type StartAt = StepId;

const SETTINGS_KEY = 'dudu-bubu-settings-v1';
interface Settings {
  music: boolean;
  sfx: boolean;
}
function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const p: unknown = JSON.parse(raw);
      if (typeof p === 'object' && p !== null) {
        const r = p as Record<string, unknown>;
        return { music: r.music !== false, sfx: r.sfx !== false };
      }
    }
  } catch {
    // storage unavailable: defaults
  }
  return { music: true, sfx: true };
}
function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function App() {
  const [screen, setScreen] = useState<Screen>('menu');
  const [panel, setPanel] = useState<MenuPanel>('main');
  const [session, setSession] = useState(0);
  const [startAt, setStartAt] = useState<StartAt>(1);
  const [save, setSave] = useState(() => loadSave());
  const [settings, setSettings] = useState(() => loadSettings());

  const play = (at: StartAt): void => {
    setStartAt(at);
    setSession((n) => n + 1);
    setScreen('playing');
  };

  if (screen === 'playing') {
    return (
      <GameView
        key={session}
        scene={startAt}
        settings={settings}
        onExit={() => {
          setSave(loadSave());
          setPanel('main');
          setScreen('menu');
        }}
        onReplay={(scene) => {
          setStartAt(scene);
          setSession((n) => n + 1);
        }}
      />
    );
  }

  const state = menuState(save);
  const resume = resumePoint(save);
  const changeSettings = (patch: Partial<Settings>): void => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveSettings(next);
  };

  return (
    <div className="menu">
      <div className="menu-card">
        <div className="logo">
          <span className="logo-a">Dudu</span>
          <span className="logo-amp">&amp;</span>
          <span className="logo-b">Bubu</span>
        </div>
        <p className="menu-sub">Our Love Story</p>

        {panel === 'main' && (
          <div className="menu-main">
            <button className="btn primary" onClick={() => play(state === 'continue' && resume !== null ? resume : 1)}>
              {MENU_LABEL[state]}
            </button>
            {state === 'continue' && resume !== null && <p className="menu-resume">Next: {describe(resume)}</p>}
            {state === 'replay' && (
              <button className="btn" onClick={() => setPanel('chapters')}>
                CHAPTERS
              </button>
            )}
            <button className="btn" onClick={() => setPanel('settings')}>
              SETTINGS
            </button>
          </div>
        )}

        {panel === 'settings' && (
          <div className="menu-panel">
            <h2>Settings</h2>
            <button className="btn" onClick={() => changeSettings({ music: !settings.music })}>
              Music: {settings.music ? 'On' : 'Off'}
            </button>
            <button className="btn" onClick={() => changeSettings({ sfx: !settings.sfx })}>
              Sound effects: {settings.sfx ? 'On' : 'Off'}
            </button>
            <button className="btn primary" onClick={() => setPanel('main')}>
              Back
            </button>
          </div>
        )}

        {panel === 'chapters' && state === 'replay' && (
          <div className="menu-panel">
            <h2>Chapters</h2>
            <p className="menu-resume">Start the story again from any chapter. It then continues in order to the end.</p>
            <ul className="chapter-list">
              {STORY.map((sc, i) => (
                <li key={sc.id}>
                  {(i === 0 || STORY[i - 1]?.chapter !== sc.chapter) && <div className="chap">{sc.chapter}</div>}
                  <button className="btn" onClick={() => play(sc.id)}>
                    {sc.order}. {sc.title}
                  </button>
                </li>
              ))}
            </ul>
            <button className="btn primary" onClick={() => setPanel('main')}>
              Back
            </button>
          </div>
        )}

        <p className="menu-keys">
          Move: W / S &nbsp; Turn: A / D &nbsp; Run: Shift &nbsp; Interact: E &nbsp; Hold trolley: Space &nbsp; Pause: Esc
          <br />
          On a phone: joystick on the left, buttons on the right.
        </p>
      </div>
    </div>
  );
}

function GameView({ scene, settings, onExit, onReplay }: { scene: StepId; settings: Settings; onExit: () => void; onReplay: (scene: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const overlay = overlayRef.current;
    if (!canvas || !overlay) return;
    if (!webglAvailable()) {
      setError('This device does not support WebGL, which the game needs.');
      return;
    }
    let g: Game;
    try {
      g = new Game(canvas, overlay, undefined, { scene, story: true });
    } catch (e) {
      console.error(e);
      setError('The game could not start. Please try another browser.');
      return;
    }
    setGame(g);
    g.start();
    g.setMusic(settings.music);
    g.setSfx(settings.sfx);
    if (new URLSearchParams(window.location.search).has('debug')) {
      window.__dudu = g;
      window.__m2b = m2bprobe;
      window.__m2c = m2cprobe;
      window.__m2d = m2dprobe;
      window.__m2e = m2eprobe;
    }
    return () => {
      g.dispose();
      if (window.__dudu === g) window.__dudu = undefined;
      setGame(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);

  return (
    <div className="stage">
      <canvas ref={canvasRef} className="stage-canvas" />
      <div ref={overlayRef} className="stage-overlay">
        {game && <Hud game={game} onExit={onExit} onReplay={onReplay} />}
      </div>
      {error && (
        <div className="error">
          <p>{error}</p>
          <button className="btn primary" onClick={onExit}>
            Back
          </button>
        </div>
      )}
    </div>
  );
}

function Hud({ game, onExit, onReplay }: { game: Game; onExit: () => void; onReplay: (scene: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9) => void }) {
  const hud = useSyncExternalStore(game.hud.subscribe, game.hud.get);
  return <GameHud game={game} hud={hud} onExit={onExit} onReplay={onReplay} />;
}
