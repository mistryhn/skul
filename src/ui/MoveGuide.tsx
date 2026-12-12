import { useEffect, useImperativeHandle, useMemo, useState, type Ref } from "react";
import { applyAlg, parseAlg, type State } from "../cube/model";
import { UI, moveOf, moveWords, type Lang, type Text } from "../i18n";
import type { Step } from "../teach/beginner";
import { DISPLAY } from "../vision/color";
import { CubeView } from "./CubeView";
import { STICKER_QUADS, VISIBLE, arrowsFor, faceOutline, type Pt } from "./drawing";

const S = 62; // screen units -> pixels
const pts = (p: Pt[]) => p.map(([x, y]) => `${x * S},${y * S}`).join(" ");

function ArrowShape({ from, to, dashed }: { from: Pt; to: Pt; dashed: boolean }) {
  const [x1, y1, x2, y2] = [from[0] * S, from[1] * S, to[0] * S, to[1] * S];
  const len = Math.hypot(x2 - x1, y2 - y1);
  const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
  const head = 26;
  const [bx, by] = [x2 - ux * head, y2 - uy * head]; // base of the head
  const tip = `${x2},${y2} ${bx - uy * 15},${by + ux * 15} ${bx + uy * 15},${by - ux * 15}`;
  const line = { x1, y1, x2: bx, y2: by, strokeLinecap: "round" as const, strokeDasharray: dashed ? "12 9" : undefined };
  return (
    <g>
      <line {...line} stroke="#fff" strokeWidth={15} />
      <polygon points={tip} fill="#fff" stroke="#fff" strokeWidth={6} strokeLinejoin="round" />
      <line {...line} stroke="#111" strokeWidth={8} />
      <polygon points={tip} fill="#111" />
    </g>
  );
}

/** The cube drawn from the front-right-top, with arrows for one move. */
export function CubeDrawing({ state, move, lang }: { state: State; move?: string; lang: Lang }) {
  const a = move ? arrowsFor(move) : null;
  const badgeAt = a?.arrows[0]?.to;
  return (
    <svg className="drawing" viewBox="-185 -205 370 410" role="img" aria-label={move ? `Cube, next move ${move}` : "Cube"}>
      {VISIBLE.map((f) => (
        <polygon key={f} points={pts(faceOutline(f))} fill="#1c1c1e" stroke="#1c1c1e" strokeWidth={6} strokeLinejoin="round" />
      ))}
      {STICKER_QUADS.map((q) => (
        <polygon key={q.index} points={pts(q.points)} fill={DISPLAY[state[q.index]]} stroke={DISPLAY[state[q.index]]} strokeWidth={3} strokeLinejoin="round" />
      ))}
      {a?.arrows.map((ar) => <ArrowShape key={ar.face} from={ar.from} to={ar.to} dashed={a.whole} />)}
      {a?.double && badgeAt && (
        <g transform={`translate(${badgeAt[0] * S + 22},${badgeAt[1] * S - 22})`}>
          <circle r={20} fill="#111" stroke="#fff" strokeWidth={3} />
          <text textAnchor="middle" dy="0.35em" fill="#fff" fontSize={17} fontWeight={700}>
            ×2
          </text>
        </g>
      )}
      {a?.whole && (
        <text x={0} y={198} textAnchor="middle" fontSize={17} fill="currentColor" className="muted">
          ⟲ {UI.wholeCube[lang]}
        </text>
      )}
    </svg>
  );
}

/** A "Watch in 3D" toggle with the animated cubing.js cube. */
export function Watch3D({ setup, alg, lang }: { setup: string; alg: string; lang: Lang }) {
  const [open, setOpen] = useState(false);
  const [playKey, setPlayKey] = useState(0);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (open) setPlayKey((k) => k + 1);
  }, [open, setup, alg]);
  return (
    <div className="watch3d">
      <div className="row center">
        <button onClick={() => setOpen((o) => !o)}>{open ? UI.hide3d[lang] : UI.watch3d[lang]}</button>
        {open && (
          <>
            <button onClick={() => setPlayKey((k) => k + 1)}>{UI.playAgain[lang]}</button>
            <button className={slow ? "selected" : ""} onClick={() => setSlow((v) => !v)}>
              {UI.slow[lang]}
            </button>
          </>
        )}
      </div>
      {open && <CubeView setup={setup} alg={alg} playKey={playKey} slow={slow} />}
    </div>
  );
}

/** What voice commands can do to the guide. */
export interface GuideApi {
  next(): void;
  back(): void;
  explain(): void;
}

interface GuideProps {
  ref?: Ref<GuideApi>;
  cube: State; // the learner's cube before this step
  step: Step;
  setup3d: string; // for the 3D view
  lang: Lang;
  onSpeak: (t: Text) => void; // says a line without changing the tutor's text
  onDone: () => void;
}

/** One move at a time: the drawn cube, an arrow for the move, and Next/Back. */
export function MoveGuide({ ref, cube, step, setup3d, lang, onSpeak, onDone }: GuideProps) {
  const moves = useMemo(() => parseAlg(step.alg), [step.alg]);
  const nSetup = step.setup ? parseAlg(step.setup).length : 0;
  const [k, setK] = useState(0);
  const state = useMemo(() => applyAlg(cube, moves.slice(0, k).join(" ")), [cube, moves, k]);
  const n = moves.length;
  const t = (x: Text) => x[lang];

  const go = (to: number) => {
    const next = Math.max(0, Math.min(n, to));
    if (next === k) return;
    setK(next);
    onSpeak(next < n ? moveWords(moves[next]) : UI.allMovesDone);
  };

  useImperativeHandle(ref, () => ({
    next: () => (k < n ? go(k + 1) : onSpeak(UI.allMovesDone)),
    back: () => go(k - 1),
    explain: () => onSpeak(k < n ? moveWords(moves[k]) : UI.allMovesDone),
  }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") go(k + 1);
      if (e.key === "ArrowLeft") go(k - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const chip = (m: string, i: number) => (
    <button
      key={i}
      className={`chip ${i < nSetup ? "setup" : ""} ${i === k ? "now" : i < k ? "done" : ""}`}
      onClick={() => go(i)}
    >
      {m}
    </button>
  );

  return (
    <div className="panel canvas">
      <div className="guide-head">
        <span className="move-big">{k < n ? moves[k] : "✓"}</span>
        <div>
          <div className="muted small">{k < n ? t(moveOf(k + 1, n)) : ""}</div>
          <div>{k < n ? t(moveWords(moves[k])).replace(/^\S+: /, "") : t(UI.allMovesDone)}</div>
        </div>
      </div>
      <CubeDrawing state={state} move={k < n ? moves[k] : undefined} lang={lang} />
      <div className="chips">
        {nSetup > 0 && (
          <div className="chip-group">
            <small>{t(UI.lineUp)}</small>
            <div>{moves.slice(0, nSetup).map((m, i) => chip(m, i))}</div>
          </div>
        )}
        <div className="chip-group">
          <small>{t(UI.moves)}</small>
          <div>{moves.slice(nSetup).map((m, i) => chip(m, i + nSetup))}</div>
        </div>
      </div>
      <div className="row center">
        <button onClick={() => go(k - 1)} disabled={k === 0}>
          {t(UI.back)}
        </button>
        <button className={k < n ? "primary" : ""} onClick={() => go(k + 1)} disabled={k === n}>
          {t(UI.next)}
        </button>
        <button className={k === n ? "primary" : ""} onClick={onDone}>
          {t(UI.didIt)}
        </button>
      </div>
      <p className="hint center">{t(UI.keyHint)}</p>
      <Watch3D setup={setup3d} alg={step.alg} lang={lang} />
    </div>
  );
}
