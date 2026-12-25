import { useEffect, useRef, useState } from 'react';
import { enoughInk, signBridge } from '../game/signing';
import { inboxBridge } from '../game/inbox';
import { CallHud, InboxHud, MailView, NoticeHud, SignHud, Stroke } from '../game/store';

const VW = 1000;
const VH = 500;
/** The registrar / witness scribbles are drawn in their own 1000x300 space. */
const SVH = 300;

/** Smooth path through the points of one stroke (quadratic curves through the midpoints). */
export function strokePath(s: Stroke): string {
  const n = s.length / 2;
  if (n === 0) return '';
  const px = (i: number): number => (s[i * 2] ?? 0) * VW;
  const py = (i: number): number => (s[i * 2 + 1] ?? 0) * VH;
  if (n === 1) return `M ${px(0).toFixed(1)} ${py(0).toFixed(1)} l 0.1 0.1`;
  let d = `M ${px(0).toFixed(1)} ${py(0).toFixed(1)}`;
  for (let i = 1; i < n - 1; i++) {
    const mx = (px(i) + px(i + 1)) / 2;
    const my = (py(i) + py(i + 1)) / 2;
    d += ` Q ${px(i).toFixed(1)} ${py(i).toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  d += ` L ${px(n - 1).toFixed(1)} ${py(n - 1).toFixed(1)}`;
  return d;
}

/** A signature drawn by the player, shown (not editable) inside a signature box. */
export function Ink({ strokes, label }: { strokes: Stroke[]; label: string }) {
  return (
    <svg className="ink" viewBox={`0 0 ${VW} ${VH}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={label}>
      {strokes.map((s, i) => (
        <path key={i} d={strokePath(s)} />
      ))}
    </svg>
  );
}

/** The freehand drawing surface: mouse, finger or pen (pointer events), smooth strokes that stay visible. */
function Pad({ who, onChange, strokes }: { who: 'groom' | 'bride'; strokes: Stroke[]; onChange: (s: Stroke[]) => void }) {
  const ref = useRef<SVGSVGElement>(null);
  const live = useRef<Stroke | null>(null);
  /** True only between a pointer press that began ON the pad and its release. */
  const pressed = useRef(false);
  /** The strokes as of the latest pointer event (React may not have re-rendered yet between two fast events). */
  const all = useRef<Stroke[]>(strokes);
  useEffect(() => {
    if (strokes.length === 0) {
      all.current = [];
      live.current = null;
    }
  }, [strokes]);

  const norm = (e: React.PointerEvent): [number, number, boolean] => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) return [0, 0, false];
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000, x >= 0 && x <= 1 && y >= 0 && y <= 1];
  };
  const begin = (x: number, y: number): void => {
    live.current = [x, y];
    all.current = [...all.current, live.current];
    onChange(all.current);
  };
  const extend = (x: number, y: number): void => {
    const cur = live.current;
    if (!cur) return;
    const lx = cur[cur.length - 2] ?? 0;
    const ly = cur[cur.length - 1] ?? 0;
    if (Math.hypot((x - lx) * VW, (y - ly) * VH) < 2.5) return;
    const next = [...cur, x, y];
    live.current = next;
    all.current = [...all.current.slice(0, -1), next];
    onChange(all.current);
  };
  const down = (e: React.PointerEvent<SVGSVGElement>): void => {
    e.preventDefault();
    const [x, y, inside] = norm(e);
    if (!inside) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // not every environment supports pointer capture
    }
    pressed.current = true;
    begin(x, y);
  };
  const move = (e: React.PointerEvent<SVGSVGElement>): void => {
    const [x, y, inside] = norm(e);
    if (live.current) {
      // leaving the pad ends the stroke: nothing is ever drawn outside the signature area
      if (inside) extend(x, y);
      else live.current = null;
    } else if (inside && pressed.current) {
      // the press began on the pad, left it and came back: start a fresh stroke
      begin(x, y);
    }
  };
  const up = (): void => {
    pressed.current = false;
    live.current = null;
  };
  return (
    <svg
      ref={ref}
      className="pad"
      data-who={who}
      viewBox={`0 0 ${VW} ${VH}`}
      preserveAspectRatio="none"
      role="application"
      aria-label={who === 'groom' ? "Groom's signature pad" : "Bride's signature pad"}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <line x1="40" y1="390" x2="960" y2="390" className="pad-line" />
      <text x="48" y="378" className="pad-x">
        ✕
      </text>
      {strokes.map((s, i) => (
        <path key={i} d={strokePath(s)} className="pad-ink" />
      ))}
    </svg>
  );
}

/** Wraps the pad so it keeps a fixed 2:1 shape and is as large as the space allows. */
function PadBox(props: { who: 'groom' | 'bride'; strokes: Stroke[]; onChange: (s: Stroke[]) => void }) {
  return (
    <div className="pad-wrap">
      <Pad {...props} />
    </div>
  );
}

const REG_SCRIBBLE = 'M 60 190 C 120 60 170 80 200 170 S 280 220 330 120 S 420 60 450 160 S 560 230 640 110 S 760 150 900 120';
const WIT_SCRIBBLE_A = 'M 80 170 C 140 90 200 90 250 170 S 360 230 420 130 S 540 120 600 170';
const WIT_SCRIBBLE_B = 'M 70 150 C 120 210 190 80 250 150 S 330 210 400 140 S 520 90 640 160';

export function SignScreen({ sign }: { sign: SignHud }) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [hint, setHint] = useState<string | null>(null);
  const drawing = sign.phase === 'groom' || sign.phase === 'bride';

  // every new pad starts empty
  useEffect(() => {
    setStrokes([]);
    setHint(null);
  }, [sign.phase]);

  const confirm = (): void => {
    if (sign.phase !== 'groom' && sign.phase !== 'bride') return;
    if (!enoughInk(strokes)) {
      setHint('Please sign a little more clearly, then press Confirm.');
      return;
    }
    signBridge.confirm(sign.phase, strokes);
  };
  const clear = (): void => {
    setStrokes([]);
    setHint(null);
    signBridge.cleared();
  };

  const who = sign.phase === 'groom' ? 'groom' : 'bride';
  const instruction = sign.phase === 'groom' ? 'Sign your name below.' : sign.phase === 'bride' ? 'Help Bubu sign the marriage certificate.' : null;

  return (
    <div className={`sign-screen ${sign.phase}`} role="dialog" aria-label="Marriage registration form">
      <div className="sign-doc" data-zoom={sign.zoom} data-phase={sign.phase}>
        <div className="doc-top">
          <h2>MARRIAGE REGISTRATION CERTIFICATE</h2>
          <p className="doc-fiction">Fictional in-game document for the story. It is not a legal or government certificate.</p>
        </div>
        <dl className="doc-fields">
          <div>
            <dt>Groom</dt>
            <dd>Dudu</dd>
          </div>
          <div>
            <dt>Bride</dt>
            <dd>Bubu</dd>
          </div>
          <div>
            <dt>Registration date</dt>
            <dd>{sign.date}</dd>
          </div>
        </dl>

        <div className="sig-grid">
          <section className={`sig ${sign.phase === 'groom' ? 'active' : ''}`} aria-label="Groom's signature">
            <h3>GROOM&apos;S SIGNATURE</h3>
            {sign.phase === 'groom' ? <PadBox who="groom" strokes={strokes} onChange={setStrokes} /> : sign.groom ? <Ink strokes={sign.groom} label="Dudu's signature" /> : <div className="sig-empty" />}
          </section>
          <section className={`sig ${sign.phase === 'bride' ? 'active' : ''}`} aria-label="Bride's signature">
            <h3>BRIDE&apos;S SIGNATURE</h3>
            {sign.phase === 'bride' ? <PadBox who="bride" strokes={strokes} onChange={setStrokes} /> : sign.bride ? <Ink strokes={sign.bride} label="Bubu's signature" /> : <div className="sig-empty" />}
          </section>
          <section className="sig small" aria-label="Registrar's signature">
            <h3>REGISTRAR</h3>
            <svg className="ink reg" viewBox={`0 0 ${VW} ${SVH}`} preserveAspectRatio="xMidYMid meet">
              {sign.registrar && <path d={REG_SCRIBBLE} className="draw" />}
            </svg>
            {sign.stamp && <div className="stamp">REGISTERED<small>IN-GAME STAMP</small></div>}
          </section>
          <section className="sig small" aria-label="Witness signatures">
            <h3>WITNESSES</h3>
            <svg className="ink wit" viewBox={`0 0 ${VW} ${SVH}`} preserveAspectRatio="xMidYMid meet">
              {sign.registrar && <path d={WIT_SCRIBBLE_A} className="draw" transform="scale(0.8)" />}
              {sign.registrar && <path d={WIT_SCRIBBLE_B} className="draw" transform="translate(500 140) scale(0.8)" />}
            </svg>
          </section>
        </div>

        {sign.note && (
          <div className="sign-note" role="status">
            ✓ {sign.note}
          </div>
        )}
      </div>

      <div className="sign-bar">
        {instruction && <p className="sign-instr">{instruction}</p>}
        {hint && <p className="sign-hint" role="alert">{hint}</p>}
        {drawing && (
          <div className="sign-actions">
            <button className="btn" onClick={clear} disabled={strokes.length === 0}>
              Clear
            </button>
            <button className="btn primary" onClick={confirm} data-who={who}>
              Confirm Signature
            </button>
          </div>
        )}
        {sign.phase === 'review' && (
          <div className="sign-actions">
            <button className="btn" onClick={() => signBridge.redo('groom')}>
              Redo Dudu&apos;s signature
            </button>
            <button className="btn" onClick={() => signBridge.redo('bride')}>
              Redo Bubu&apos;s signature
            </button>
            <button className="btn primary" onClick={() => signBridge.submit()}>
              Hand the form to the registrar
            </button>
          </div>
        )}
        {sign.phase === 'view' && (
          <div className="sign-actions">
            <button className="btn primary" onClick={() => signBridge.close()}>
              Close certificate
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** The body of an in-game email (shared by the laptop mail view and the inbox). */
export function MailBody({ mail }: { mail: MailView }) {
  return (
    <div className="mail-open">
      {mail.kind === 'visa' && (
        <div className="visa-banner" role="status">
          <span className="visa-tick">✓</span>
          <b>UAE VISA APPROVED</b>
        </div>
      )}
      <div className="mail-meta">
        <div>
          <b>From:</b> {mail.from}
        </div>
        <div>
          <b>Subject:</b> {mail.subject}
        </div>
        {mail.fields.map(([k, v]) => (
          <div key={k}>
            <b>{k}:</b> {v}
          </div>
        ))}
      </div>
      <div className="mail-body">
        {mail.body.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        <p>
          {mail.sign.map((l, i) => (
            <span key={i}>
              {l}
              {i < mail.sign.length - 1 && <br />}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}

/** A fictional in-game email: rejections, Bubu's offer, Dudu's second-round news, Bubu's visa screen. */
export function MailScreen({ mail, who }: { mail: MailView; who: string }) {
  return (
    <div className="email-screen" role="dialog" aria-label={`Email on ${who}'s laptop`}>
      <div className="laptop">
        <div className="mail-bar">
          <span>✉ Mail</span>
          <small>In-game story email (fictional)</small>
        </div>
        <MailBody mail={mail} />
        <div className="mail-note">Fictional email shown as part of the story. It is not a real message, visa, job offer or employment document.</div>
      </div>
    </div>
  );
}

/** Dudu's laptop inbox: the player clicks or taps an email to open it, reads it, closes it, then minimises the laptop. */
export function InboxScreen({ inbox }: { inbox: InboxHud }) {
  const open = inbox.phase === 'open' ? inbox.items.find((i) => i.id === inbox.openId) : undefined;
  return (
    <div className="email-screen inbox" role="dialog" aria-label="Email on Dudu's laptop">
      <div className="laptop">
        <div className="mail-bar">
          <span>✉ Inbox</span>
          <small>In-game story email (fictional)</small>
        </div>
        {open ? (
          <>
            <MailBody mail={open.mail} />
            <div className="inbox-actions">
              <button className="btn" onClick={() => inboxBridge.back()}>
                Close email
              </button>
            </div>
          </>
        ) : (
          <>
            <ul className="mail-list" aria-label="Inbox">
              {inbox.items.map((it) => (
                <li key={it.id} className={it.unread ? 'unread' : ''}>
                  <button className="mail-row" onClick={() => inboxBridge.open(it.id)} aria-label={`Open email from ${it.from}: ${it.subject}`}>
                    <b>{it.from}</b>
                    <span>{it.subject}</span>
                    <em>{it.preview}</em>
                  </button>
                </li>
              ))}
            </ul>
            <div className="inbox-actions">
              <button className="btn" onClick={() => inboxBridge.minimise()} disabled={!inbox.canMinimise} title={inbox.canMinimise ? '' : 'Open the new email first'}>
                Minimise laptop
              </button>
            </div>
          </>
        )}
        <div className="mail-note">Fictional emails shown as part of the story. They are not real messages or employment documents.</div>
      </div>
    </div>
  );
}

const mmss = (s: number): string => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Frames, names and a live timer drawn over the two video-call halves (the halves themselves are the 3D scene). */
export function CallOverlay({ call }: { call: CallHud }) {
  return (
    <div className="call-overlay" aria-label="Video call" role="img">
      <div className="call-half left">
        <span className="call-name">{call.left.name}</span>
        <span className="call-place">{call.left.place}</span>
      </div>
      <div className="call-half right">
        <span className="call-name">{call.right.name}</span>
        <span className="call-place">{call.right.place}</span>
      </div>
      <div className="call-live">
        <i /> LIVE {mmss(call.seconds)}
      </div>
    </div>
  );
}

/** A phone-style notification that slides in at the top. */
export function NoticeCard({ notice }: { notice: NoticeHud }) {
  return (
    <div className="notice" role="status">
      <div className="notice-icon">✉</div>
      <div>
        <b>{notice.title}</b>
        <span>{notice.body}</span>
      </div>
    </div>
  );
}
