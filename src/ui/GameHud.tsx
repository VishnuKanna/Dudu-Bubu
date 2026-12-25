import { Game } from '../game/game';
import { HudState } from '../game/store';
import { CREDITS, CREDITS_SECONDS } from '../game/story';
import { Joystick } from './Joystick';
import { CallOverlay, InboxScreen, MailScreen, NoticeCard, SignScreen } from './SignScreen';

const isTouch = (): boolean => window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

interface Props {
  game: Game;
  hud: HudState;
  onExit: () => void;
  onReplay: (scene: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9) => void;
}

export function GameHud({ game, hud, onExit, onReplay }: Props) {
  const touch = isTouch();
  const input = game.input;
  const tap = (fn: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      fn();
    },
  });

  return (
    <>
      <div className={`letterbox top ${hud.letterbox ? 'on' : ''}`} />
      <div className={`letterbox bottom ${hud.letterbox ? 'on' : ''}`} />

      {hud.hud && (
        <div className="topbar">
          <div className="mission">
            <div className="mission-title">{hud.mission}</div>
            {hud.subtitle && <div className="mission-sub">{hud.subtitle}</div>}
            <div className="mission-obj">{hud.objective}</div>
            <div className="progress" aria-label={`Progress ${hud.step} of ${hud.steps}`}>
              {Array.from({ length: hud.steps }, (_, i) => (
                <span key={i} className={i < hud.step ? 'dot done' : 'dot'} />
              ))}
            </div>
          </div>
          <div className="top-actions">
            {hud.floor && <div className="floor-badge">{hud.floor}</div>}
            <button className="icon-btn" aria-label={hud.musicOn ? 'Mute music' : 'Unmute music'} onClick={() => game.setMusic(!hud.musicOn)}>
              {hud.musicOn ? '♪' : '♪̸'}
            </button>
            <button className="icon-btn" aria-label="Pause" onClick={() => game.pause()}>
              ❚❚
            </button>
          </div>
        </div>
      )}

      {hud.workout && (
        <div className="workout" role="status" aria-label={`${hud.workout.name} ${hud.workout.reps} of ${hud.workout.target}`}>
          <div className="workout-name">{hud.workout.name}</div>
          <div className="workout-instr">{hud.workout.instr}</div>
          {hud.workout.target > 0 && (
            <div className="workout-reps">
              Reps <b>{hud.workout.reps}</b> / {hud.workout.target}
            </div>
          )}
          <div className="workout-bar">
            <span style={{ width: `${Math.round(Math.min(1, Math.max(0, hud.workout.progress)) * 100)}%` }} />
          </div>
          {hud.workout.stats.length > 0 && <div className="workout-stats">{hud.workout.stats.join('  ·  ')}</div>}
          {touch && (
            <div className="workout-actions">
              {hud.workout.actions.map((a) => (
                <button key={a.id} className="btn small" {...tap(() => input.pushAction(a.id))}>
                  {a.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {hud.toast && <div className="toast">{hud.toast}</div>}

      {hud.hud && hud.prompt && !touch && <div className="prompt">{hud.prompt}</div>}
      {hud.hud && hud.prompt && touch && <div className="prompt">Interact – {hud.promptTouch ?? ''}</div>}
      {hud.hud && hud.guide && (
        <div className="guide" role="img" aria-label={`${hud.guide.label} is ${hud.guide.dist} metres away`}>
          <div className="guide-arrow" style={{ transform: `rotate(${hud.guide.angle.toFixed(3)}rad)` }}>
            <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true">
              <path d="M24 4 L40 38 L24 30 L8 38 Z" fill="#ffd36b" stroke="#7a3d8f" strokeWidth="3" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="guide-text">{hud.guide.label} · {hud.guide.dist} m</div>
        </div>
      )}
      {hud.hud && hud.context && !touch && (
        <div className="prompt secondary">{hud.context === 'Hold' ? 'Press Space to hold the trolley' : hud.context === 'Release' ? 'Press Space to release the trolley' : `Space – ${hud.context}`}</div>
      )}

      {hud.controls && touch && (
        <>
          <Joystick input={input} />
          {hud.driving ? (
            <div className="actions">
              <button
                className={`act brake ${hud.driving.braking ? 'active' : ''}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  input.touchBrake = true;
                }}
                onPointerUp={() => (input.touchBrake = false)}
                onPointerCancel={() => (input.touchBrake = false)}
                onPointerLeave={() => (input.touchBrake = false)}
                aria-label="Brake"
              >
                <span>Brake</span>
              </button>
              <button className="act camera" {...tap(() => input.pressCamera())} aria-label="Camera">
                <span>Camera</span>
              </button>
            </div>
          ) : (
          <div className="actions">
            <button className={`act interact ${hud.prompt ? 'active' : ''}`} {...tap(() => input.pressInteract())} aria-label="Interact">
              <span>{hud.promptTouch ?? 'Interact'}</span>
            </button>
            {hud.context && (
              <button className="act context active" {...tap(() => input.pressContext())} aria-label={hud.context}>
                <span>{hud.context}</span>
              </button>
            )}
            <button
              className={`act run ${hud.running ? 'active' : ''}`}
              onPointerDown={(e) => {
                e.preventDefault();
                input.touchRun = true;
              }}
              onPointerUp={() => (input.touchRun = false)}
              onPointerCancel={() => (input.touchRun = false)}
              onPointerLeave={() => (input.touchRun = false)}
              aria-label="Run"
            >
              <span>Run</span>
            </button>
          </div>
          )}
        </>
      )}

      {hud.driving && (
        <div className="drive-panel" role="status" aria-label="Driving">
          <div className="drive-speed">
            <b>{hud.driving.kmh}</b> <small>km/h</small>
          </div>
          <div className="drive-gear">
            Gear <b>{hud.driving.gear}</b> · {hud.driving.cam} camera
          </div>
        </div>
      )}

      {hud.controls && !touch && hud.driving && (
        <div className="legend">
          <b>W/S</b> accelerate / reverse &nbsp; <b>A/D</b> steer &nbsp; <b>Space</b> brake &nbsp; <b>C</b> camera &nbsp; <b>Esc</b> pause
        </div>
      )}

      {hud.controls && !touch && !hud.driving && (
        <div className="legend">
          <b>W/S</b> move &nbsp; <b>A/D</b> turn &nbsp; <b>Shift</b> run &nbsp; <b>E</b> interact &nbsp; <b>Space</b> trolley / rep &nbsp; <b>Esc</b> pause
        </div>
      )}


      {hud.camera && (
        <div className="viewfinder" role="region" aria-label="Camera">
          <div className="vf-frame" aria-hidden="true">
            <i className="c tl" />
            <i className="c tr" />
            <i className="c bl" />
            <i className="c br" />
            <i className="grid g1" />
            <i className="grid g2" />
            <i className="grid g3" />
            <i className="grid g4" />
          </div>
          <div className="vf-top">
            <span className="vf-rec">● {hud.camera.place}</span>
            <span className="vf-count">
              {hud.camera.taken}/{hud.camera.min} photos needed
            </span>
          </div>
          <div className="vf-hint">{hud.camera.hint}</div>
          <div className="vf-bottom">
            <div className="vf-subjects">
              {hud.camera.subjects.map((sj, i) => (
                <button key={sj.id} className={`chip ${i === hud.camera?.selected ? 'on' : ''} ${sj.done ? 'done' : ''}`} {...tap(() => input.pushAction(`pick:${i}`))}>
                  {sj.done ? '✓ ' : ''}
                  {sj.label}
                </button>
              ))}
            </div>
            <div className="vf-actions">
              <button className="btn small" aria-label="Previous angle" {...tap(() => input.pushAction('prev'))}>
                ◀
              </button>
              <button className="shutter" aria-label="Take photograph" {...tap(() => input.pushAction('rep'))}>
                <span />
              </button>
              <button className="btn small" aria-label="Next angle" {...tap(() => input.pushAction('next'))}>
                ▶
              </button>
              <button className={`btn small ${hud.camera.taken >= hud.camera.min ? 'primary' : ''}`} {...tap(() => input.pushAction('finish'))}>
                Done
              </button>
            </div>
            {!touch && (
              <div className="vf-keys">
                <b>A/D</b> angle &nbsp; <b>E / Space</b> shutter &nbsp; <b>B</b> album &nbsp; <b>Q</b> done
              </div>
            )}
          </div>
          <div className="cam-flash" style={{ opacity: hud.camera.flash }} />
        </div>
      )}

      {hud.photoPreview && (
        <div className="photo-preview" role="status">
          {hud.photoPreview.dataUrl ? <img src={hud.photoPreview.dataUrl} alt={hud.photoPreview.title} /> : <div className="ph-blank" />}
          <div className="ph-title">{hud.photoPreview.title}</div>
          <div className="ph-sub">Saved to your photo album ({hud.album.length})</div>
        </div>
      )}

      {hud.album.length > 0 && !hud.email && !hud.endButtons && !hud.banner && (
        <button className="album-btn" aria-label="Open photo album" onClick={() => game.toggleAlbum(true)}>
          📷 Album · {hud.album.length}
        </button>
      )}

      {hud.albumOpen && (
        <div className="album" role="dialog" aria-label="Travel album">
          <div className="album-card">
            <div className="album-head">
              <h2>Our photo album</h2>
              <button className="btn small" onClick={() => game.toggleAlbum(false)}>
                Close
              </button>
            </div>
            <div className="album-grid">
              {hud.album.map((ph) => (
                <figure key={ph.id} className="album-item">
                  {ph.dataUrl ? <img src={ph.dataUrl} alt={ph.title} /> : <div className="ph-blank" />}
                  <figcaption>
                    <b>{ph.title}</b>
                    <span>{ph.caption}</span>
                    <small>{ph.place}</small>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </div>
      )}

      {hud.email && (
        <div className="email-screen" role="dialog" aria-label="Email on Bubu's laptop">
          <div className="laptop">
            <div className="mail-bar">
              <span>✉ Mail</span>
              <small>In-game story email (fictional)</small>
            </div>
            {hud.email === 'inbox' ? (
              <ul className="mail-list">
                <li>
                  <b>Travel Bus Co.</b>
                  <span>Your ticket receipt</span>
                </li>
                <li>
                  <b>Photo Prints</b>
                  <span>20% off your holiday album</span>
                </li>
                <li className="unread">
                  <b>Khalifa University Admissions</b>
                  <span>Selection Confirmation – Khalifa University</span>
                </li>
                <li>
                  <b>Amma</b>
                  <span>Reached home safely?</span>
                </li>
              </ul>
            ) : (
              <div className="mail-open">
                <div className="mail-meta">
                  <div>
                    <b>From:</b> Khalifa University Admissions
                  </div>
                  <div>
                    <b>Subject:</b> Selection Confirmation – Khalifa University
                  </div>
                </div>
                <div className="mail-body">
                  <p>Dear Bubu,</p>
                  <p>
                    <b>Congratulations!</b>
                  </p>
                  <p>We are pleased to inform you that you have been selected for an opportunity at Khalifa University, UAE.</p>
                  <p>We congratulate you on this achievement and look forward to welcoming you.</p>
                  <p>Best regards,</p>
                  <p>
                    Admissions Team
                    <br />
                    Khalifa University
                  </p>
                </div>
              </div>
            )}
            <div className="mail-note">Fictional email shown as part of the story. It is not a real message or admission document.</div>
          </div>
        </div>
      )}

      {hud.inbox && <InboxScreen inbox={hud.inbox} />}
      {hud.call && <CallOverlay call={hud.call} />}
      {hud.notice && <NoticeCard notice={hud.notice} />}
      {hud.mail && <MailScreen mail={hud.mail} who={hud.mail.kind === 'interview' || hud.mail.kind === 'reject' || hud.mail.kind === 'selection' ? 'Dudu' : 'Bubu'} />}
      {hud.sign && <SignScreen sign={hud.sign} />}

      <div className="fade" style={{ opacity: hud.fade }} />

      {hud.calendar && (
        <div className="calendar" role="img" aria-label={`${hud.calendar.month} ${hud.calendar.day}`}>
          <div className="calendar-top">{hud.calendar.month}</div>
          <div key={hud.calendar.flips} className="calendar-page">
            <span>{hud.calendar.day}</span>
          </div>
          {hud.calendar.caption && <div className="calendar-caption">{hud.calendar.caption}</div>}
        </div>
      )}

      {hud.banner && hud.banner.scene === 4 && (
        <div className="title-card">
          <div className="title-main">{hud.banner.title}</div>
          <div className="title-sub">{hud.banner.sub}</div>
        </div>
      )}

      {hud.title && (
        <div className="title-card">
          <div className="title-main">{hud.title.main}</div>
          {hud.title.sub && <div className="title-sub">{hud.title.sub}</div>}
        </div>
      )}

      {hud.endButtons && (
        <div className="end-card">
          <p>Mission 1 – Scene 4 complete</p>
          <button className="btn primary" onClick={() => void game.continueToMission2()}>
            Continue to Mission 2
          </button>
          <button className="btn" onClick={() => onReplay(4)}>
            Play again
          </button>
          <button className="btn" onClick={onExit}>
            Main menu
          </button>
        </div>
      )}

      {hud.banner && hud.banner.scene !== 4 && (
        <div className="banner-wrap">
          <div className="banner">
            <div className="banner-ribbon">{hud.banner.title}</div>
            <div className="banner-sub">{hud.banner.sub}</div>
            <div className="banner-hearts">♥ ♥</div>
            {hud.banner.auto && <p className="banner-continues">Our journey continues…</p>}
            {!hud.banner.auto && hud.banner.scene === 3 && <p className="banner-saved">Next: Scene 4 – A Bigger Dream</p>}
            <div className={`banner-actions ${hud.banner.scene !== 3 ? 'three' : ''} ${hud.banner.auto ? 'auto' : ''}`} hidden={hud.banner.scene === 3 || hud.banner.auto === true}>
              {hud.banner.scene === 1 && (
                <button className="btn primary wide" onClick={() => void game.continueToScene2()}>
                  Continue to Scene 2
                </button>
              )}
              {hud.banner.scene === 2 && (
                <button className="btn primary wide" onClick={() => void game.continueToScene3()}>
                  Continue to Scene 3
                </button>
              )}
              {hud.banner.scene === 5 && (
                <button className="btn primary wide" onClick={() => void game.continueToMission2b()}>
                  Continue to Mission 2 – Scene 2
                </button>
              )}
              {hud.banner.scene === 6 && (
                <button className="btn primary wide" onClick={() => void game.continueToMission2c()}>
                  Continue to Mission 2 – Scene 3
                </button>
              )}
              {hud.banner.scene === 7 && (
                <button className="btn primary wide" onClick={() => void game.continueToMission2d()}>
                  Continue to Mission 2 – Scene 4
                </button>
              )}
              {hud.banner.scene === 8 && (
                <button className="btn primary wide" onClick={() => void game.continueToMission2e()}>
                  Continue to Mission 2 – Final Scene
                </button>
              )}
              <button className={hud.banner.scene === 3 ? 'btn primary' : 'btn'} onClick={() => onReplay(hud.banner?.scene ?? 1)}>
                Play again
              </button>
              <button className="btn" onClick={onExit}>
                Main menu
              </button>
            </div>
            {!hud.banner.auto && <p className="banner-saved">Progress saved</p>}
          </div>
        </div>
      )}

      {hud.finale && <Finale game={game} phase={hud.finale.phase} onReplay={onReplay} onExit={onExit} />}

      {hud.paused && (
        <div className="pause">
          <div className="pause-card">
            <h2>Paused</h2>
            <button className="btn primary" onClick={() => game.resume()}>
              Resume
            </button>
            <button className="btn" onClick={() => game.setMusic(!hud.musicOn)}>
              Music: {hud.musicOn ? 'On' : 'Off'}
            </button>
            <button className="btn" onClick={() => game.setSfx(!hud.sfxOn)}>
              Sound effects: {hud.sfxOn ? 'On' : 'Off'}
            </button>
            <button className="btn" onClick={onExit}>
              Quit to menu
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** After the last scene: the closing card, the rolling credits and the completion screen. */
function Finale({ game, phase, onReplay, onExit }: { game: Game; phase: 'title' | 'credits' | 'done'; onReplay: (scene: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9) => void; onExit: () => void }) {
  return (
    <div className={`finale finale-${phase}`} role="region" aria-label="The end">
      {phase === 'title' && (
        <div className="finale-title">
          <div className="finale-logo">DUDU &amp; BUBU</div>
          <div className="finale-main">OUR STORY CONTINUES…</div>
          <div className="finale-sub">Two hearts. Two countries. One future.</div>
        </div>
      )}
      {phase === 'credits' && (
        <>
          <div className="credits-window">
            <div className="credits-roll" style={{ animationDuration: `${CREDITS_SECONDS}s` }}>
              <div className="credits-head">DUDU &amp; BUBU</div>
              <div className="credits-sub">Our Love Story</div>
              {CREDITS.map((c) => (
                <div key={c.role} className="credits-block">
                  <div className="credits-role">{c.role}</div>
                  {c.names.map((n) => (
                    <div key={n} className="credits-name">
                      {n}
                    </div>
                  ))}
                </div>
              ))}
              <div className="credits-end">♥</div>
            </div>
          </div>
          <button className="btn small credits-skip" onClick={() => game.skipCreditRoll()}>
            Skip credits
          </button>
        </>
      )}
      {phase === 'done' && (
        <div className="finale-done">
          <div className="finale-complete">YOU COMPLETED OUR STORY ❤️</div>
          <div className="finale-buttons">
            <button className="btn primary" onClick={() => onReplay(1)}>
              Replay Our Story
            </button>
            <button className="btn" onClick={onExit}>
              Return to Main Menu
            </button>
          </div>
          <p className="banner-saved">Progress saved</p>
        </div>
      )}
    </div>
  );
}
