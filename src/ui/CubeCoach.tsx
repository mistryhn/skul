// The cube lesson with the camera as the tutor's eye. The phone (used as a
// webcam) looks over your shoulder; skul scans the cube just by watching you
// turn it, then shows the picture full screen with an arrow drawn on the real
// cube for each move, and moves on by itself when it sees you've done it.

import { useEffect, useRef, useState } from "react";
import { arOverlay, type Grid } from "../ar/overlay";
import { paintGrids, paintPlan, prepare, type Mapper } from "../ar/paint";
import { COLORS, LESSON_SCHEME, applyAlg, applyMove, center, invertAlg, parseAlg, solvedState, type Color } from "../cube/model";
import { validate } from "../cube/validate";
import { COACH, UI, cat, moveOf, moveSay, moveWords, stageOf, tx, type Lang, type Text } from "../i18n";
import { STAGES, checkHold, solve, type Step } from "../teach/beginner";
import { follow, visibleChange, type Verdict } from "../teach/follow";
import type { Refs } from "../vision/classify";
import { ANCHORS, DISPLAY, deltaE, rgbToLab, type Lab } from "../vision/color";
import type { FaceGrid } from "../vision/detect";
import { maxChange } from "../vision/sample";
import { buildCube, candidates, capturedColors, isNew, nextToShow, pickCapture, roleOf, scanDone, type Captured } from "../vision/scan";
import { ArView } from "./ArView";
import { CameraSetup } from "./CameraSetup";
import { FaceEditor } from "./FaceEditor";
import { CubeIcon } from "./icons";
import { Teacher, lastSpoken, speak, stopSpeaking } from "./Teacher";
import { streamDeviceId, useCamera, useVideoInputs } from "./useCamera";
import { useFrames } from "./useFrames";
import { isEcho, parseCommand, useListener } from "./voice";

type Phase = "setup" | "scan" | "fix" | "teach" | "solved";

/** Where we are in the current step: the cube as it is now, the moves left, the moves done. */
interface Track {
  cur: Color[];
  todo: string[];
  done: string[];
}

const SOLVED = solvedState(LESSON_SCHEME);
const CAMERA_KEY = "skul.camera";
const MIRROR_KEY = "skul.mirror";
const TYPICAL_REFS = Object.fromEntries(COLORS.map((c) => [c, rgbToLab(ANCHORS[c])])) as Refs;

// Frames in a row (about 12 a second) a reading must hold before we act on it.
const NEED: Record<Verdict["kind"], number> = { after: 4, before: Infinity, turnCube: 6, slip: 8, unknown: 24 };
const HOLD_MS = 600; // a face must stay still this long to be captured
const STILL = 14; // colour wobble allowed while "still"
const GRACE_MS = 300; // a dropped or odd frame (a finger, a misread) doesn't restart the count
const NUDGE_MS = 5000; // a side we have, held this long: remind them to turn
const RECENT_MS = 2000; // "Capture now" still uses a side seen this long ago (a hand went to the mouse)
const NEXT_LINE = { side: COACH.scanNextSide, U: COACH.scanTop, D: COACH.scanBottom };
const NEXT_TURN = { side: "y", U: "x'", D: "x" }; // the black arrow for each of those

/** A face being watched to see if it holds still. */
interface Hold {
  labs: Lab[];
  since: number; // first seen like this
  seen: number; // last seen like this
  nudged: boolean;
}

function problemsFor(s: Color[]): Text[] {
  const v = validate(s);
  if (!v.ok) return v.problems;
  const hold = checkHold(s);
  return hold ? [hold] : [];
}

function nearestColor(lab: Lab, refs: Refs): Color {
  let best: Color = "W";
  for (const c of COLORS) if (deltaE(lab, refs[c]) < deltaE(lab, refs[best])) best = c;
  return best;
}

/** The yellow top, and the face toward you (the one we expect, else the lowest other face). */
function pickFaces(grids: FaceGrid[], refs: Refs, cur: Color[]): { U?: FaceGrid; F?: FaceGrid } {
  const named = grids.map((g) => ({ g, c: nearestColor(g.labs[4], refs) }));
  const U = named.filter((n) => n.c === "Y").sort((a, b) => a.g.origin[1] - b.g.origin[1])[0]?.g;
  const others = named.filter((n) => n.g !== U);
  const F = (others.find((n) => n.c === center(cur, "F")) ?? others.sort((a, b) => b.g.origin[1] - a.g.origin[1])[0])?.g;
  return { U, F };
}

const asGrid = (g?: FaceGrid): Grid | undefined => (g ? { origin: g.origin, u: g.u, v: g.v } : undefined);
const unitOf = (g: Grid) => Math.min(Math.hypot(...g.u), Math.hypot(...g.v));

function formatTime(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

interface Props {
  voice: Lang;
  onVoice: (v: Lang) => void;
  onExit: () => void;
  onDrawings: () => void; // the lesson without a camera
}

export function CubeCoach({ voice, onVoice, onExit, onDrawings }: Props) {
  const lang: Lang = "en"; // the screen is in English; `voice` is what the tutor speaks and listens in

  // ---- camera ----
  const [cameraId, setCameraId] = useState<string | undefined>(() => localStorage.getItem(CAMERA_KEY) || undefined);
  const [mirror, setMirror] = useState(() => localStorage.getItem(MIRROR_KEY) === "1");
  const cam = useCamera(cameraId);
  const cameras = useVideoInputs(cam.stream);
  useEffect(() => {
    if (cameraId) localStorage.setItem(CAMERA_KEY, cameraId);
  }, [cameraId]);
  useEffect(() => {
    localStorage.setItem(MIRROR_KEY, mirror ? "1" : "0");
  }, [mirror]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);

  // ---- lesson state ----
  const [phase, setPhase] = useState<Phase>("setup");
  const [text, setText] = useState<Text>(COACH.hello);
  const [status, setStatus] = useState<Text | null>(null);
  const statusKey = useRef<string | null>(null);
  const [captured, setCaptured] = useState<Captured[]>([]);
  const capturedRef = useRef<Captured[]>([]);
  const holds = useRef<Record<"front" | "top", Hold | null>>({ front: null, top: null });
  const lastCandidates = useRef<{ faces: Captured[]; at: number }>({ faces: [], at: 0 });
  const [draft, setDraft] = useState<Color[]>(SOLVED);
  const [refs, setRefs] = useState<Refs | null>(null);
  const [plan, setPlan] = useState<Step[]>([]); // plan[0] is the current step
  const [track, setTrack] = useState<Track | null>(null);
  const trackRef = useRef<Track | null>(null);
  const run = useRef({ key: "", n: 0 });
  const lastSeen = useRef<{ faces: { U?: Grid; F?: Grid }; at: number }>({ faces: {}, at: 0 });
  const shownStage = useRef(0);
  const [stats, setStats] = useState({ start: 0, moves: 0, fixes: 0 });
  const [flash, setFlash] = useState(0);
  const [full, setFull] = useState(false);

  // ---- speech ----
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const lastSaid = useRef<Text>(COACH.hello);
  const speakOnly = (x: Text) => {
    lastSaid.current = x;
    if (!mutedRef.current) speak(x[voiceRef.current], voiceRef.current);
  };
  const say = (x: Text) => {
    setText(x);
    speakOnly(x);
  };
  const toggleMute = () => {
    mutedRef.current = !mutedRef.current;
    setMuted(mutedRef.current);
    if (mutedRef.current) stopSpeaking();
  };
  const showStatus = (key: string | null, value: Text | null = null) => {
    if (statusKey.current === key) return;
    statusKey.current = key;
    setStatus(value);
  };

  useEffect(() => {
    const onChange = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      stopSpeaking();
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  const updateTrack = (t: Track | null) => {
    trackRef.current = t;
    setTrack(t);
  };

  // ---- scan: keep each new side once it holds still ----

  function startScan(intro: Text = COACH.scanStart) {
    capturedRef.current = [];
    setCaptured([]);
    holds.current = { front: null, top: null };
    lastCandidates.current = { faces: [], at: 0 };
    updateTrack(null);
    showStatus(null);
    setPhase("scan");
    say(intro);
  }

  function setKept(next: Captured[]) {
    capturedRef.current = next;
    setCaptured(next);
    holds.current = { front: null, top: null };
  }

  function capture(face: Captured) {
    const next = [...capturedRef.current, face];
    setKept(next);
    if (scanDone(next)) return finishScan(next);
    say(cat(COACH.scanGot(next.length), NEXT_LINE[nextToShow(next)]));
  }

  /** Keep the side in view now, or one seen a moment ago; always say what happened. */
  function captureNow() {
    const { faces, at } = lastCandidates.current;
    const pick = pickCapture(capturedRef.current, performance.now() - at < RECENT_MS ? faces : []);
    if (pick === "none") return say(COACH.scanNone);
    if (pick === "seen") return say(cat(COACH.scanSeen, NEXT_LINE[nextToShow(capturedRef.current)]));
    capture(pick);
  }

  function redoLast() {
    setKept(capturedRef.current.slice(0, -1));
    say(COACH.scanRedo);
  }

  function finishScan(all: Captured[]) {
    const built = buildCube(all);
    setRefs(built.refs);
    if (built.ok && built.mirrored) setMirror((m) => !m);
    if (!built.ok) {
      setDraft(built.state);
      setPhase("fix");
      return say(COACH.scanBad);
    }
    startTeaching(built.state, built.refs, cat(COACH.scanDone, built.mirrored ? COACH.scanMirrored : null, COACH.showCube(built.state)));
  }

  function scanFrame(grids: FaceGrid[], m: Mapper | null) {
    if (m) paintGrids(m, grids);
    const cands = candidates(grids);
    const now = performance.now();
    const kept = capturedRef.current;
    if (cands.length) lastCandidates.current = { faces: cands, at: now };

    // a side we have is in front: the black arrow shows which way to turn the whole cube
    if (m && kept.length && cands[0] && !isNew(kept, cands[0])) {
      const sorted = grids.slice().sort((a, b) => a.origin[1] - b.origin[1]);
      const F = sorted[sorted.length - 1];
      const U = sorted.slice(0, -1).find((g) => roleOf(g.labs) === "U");
      paintPlan(m, arOverlay(NEXT_TURN[nextToShow(kept)], SOLVED, { F: asGrid(F), U: asGrid(U) }), unitOf(F));
    }

    const slots: ["front" | "top", Captured | undefined][] = [
      ["front", cands[0]],
      ["top", cands.slice(1).find((c) => c.role === "U")],
    ];
    for (const [slot, face] of slots) {
      const held = holds.current[slot];
      if (!face || !held || maxChange(held.labs, face.labs) > STILL) {
        if (!held || now - held.seen > GRACE_MS) holds.current[slot] = face ? { labs: face.labs, since: now, seen: now, nudged: false } : null;
        continue;
      }
      held.seen = now;
      if (now - held.since < HOLD_MS) continue;
      if (isNew(kept, face)) return capture(face);
      if (slot === "front" && !held.nudged && now - held.since > NUDGE_MS) {
        held.nudged = true;
        say(cat(COACH.scanSeen, NEXT_LINE[nextToShow(kept)]));
      }
    }
  }

  // ---- teach: one move at a time, watched ----

  function startTeaching(state: Color[], r: Refs, prefix: Text | null) {
    setRefs(r);
    setStats((s) => (s.start ? s : { start: Date.now(), moves: 0, fixes: 0 }));
    const p = solve(state);
    if (!p.length) return finish(prefix);
    beginStep(state, p, prefix);
  }

  function beginStep(cur: Color[], p: Step[], prefix: Text | null) {
    const step = p[0];
    const n = step.stage;
    const intro =
      n !== shownStage.current ? cat(tx(`Stage ${n} of 7: ${STAGES[n].title.en}.`, `स्टेज ${n} / 7: ${STAGES[n].title.hi}।`), STAGES[n].intro) : null;
    shownStage.current = n;
    const moves = parseAlg(step.alg);
    setPlan(p);
    run.current = { key: "", n: 0 };
    showStatus(null);
    setPhase("teach");
    if (!moves.length) return stepDone(cur, p);
    updateTrack({ cur, todo: moves, done: [] });
    const lead = cat(prefix, intro, step.say);
    setText(lead);
    speakOnly(cat(lead, moveSay(moves[0], cur)));
  }

  function finish(prefix: Text | null = null) {
    updateTrack(null);
    showStatus(null);
    setPhase("solved");
    say(cat(prefix, UI.solvedSay));
  }

  function stepDone(cur: Color[], p: Step[]) {
    const rest = p.slice(1);
    if (!rest.length) return finish();
    beginStep(cur, rest, UI.praise[Math.floor(Math.random() * UI.praise.length)]);
  }

  function moveDone() {
    const t = trackRef.current;
    if (!t || !t.todo.length) return;
    const [move, ...todo] = t.todo;
    const cur = applyMove(t.cur, move);
    run.current = { key: "", n: 0 };
    setStats((s) => ({ ...s, moves: s.moves + 1 }));
    setFlash((f) => f + 1);
    showStatus(null);
    updateTrack({ cur, todo, done: [...t.done, move] });
    if (!todo.length) return stepDone(cur, plan);
    speakOnly(moveSay(todo[0], cur));
  }

  function moveBack() {
    const t = trackRef.current;
    if (!t || !t.done.length) return;
    const move = t.done[t.done.length - 1];
    const cur = applyAlg(t.cur, invertAlg(move));
    run.current = { key: "", n: 0 };
    updateTrack({ cur, todo: [move, ...t.todo], done: t.done.slice(0, -1) });
    speakOnly(moveSay(move, cur));
  }

  /** The cube isn't where we expected but one turn explains it: undo that first. */
  function detour(fix: string, done: boolean, message: Text) {
    const t = trackRef.current!;
    const move = t.todo[0];
    const base = done ? applyMove(t.cur, move) : t.cur;
    const actual = applyAlg(base, invertAlg(fix));
    run.current = { key: "", n: 0 };
    updateTrack({ cur: actual, todo: [fix, ...(done ? t.todo.slice(1) : t.todo)], done: done ? [...t.done, move] : t.done });
    setStats((s) => ({ ...s, fixes: s.fixes + 1 }));
    const line = cat(message, moveSay(fix, actual));
    showStatus("detour", line);
    speakOnly(line);
  }

  function teachFrame(grids: FaceGrid[], m: Mapper | null) {
    const t = trackRef.current;
    if (!t || !t.todo.length) return;
    const r = refs ?? TYPICAL_REFS;
    const now = performance.now();
    const faces = pickFaces(grids, r, t.cur);
    const move = t.todo[0];
    const v = faces.F ? follow(t.cur, move, r, { U: faces.U?.labs, F: faces.F.labs }) : null;
    // draw only on a cube held the way we expect; keep it a moment while hands are in the way
    if (v?.kind === "before") lastSeen.current = { faces: { U: asGrid(faces.U), F: asGrid(faces.F) }, at: now };
    const shown = now - lastSeen.current.at < 500 ? lastSeen.current.faces : {};
    if (m && shown.F) paintPlan(m, arOverlay(move, t.cur, shown), unitOf(shown.F));

    if (!v) {
      if (now - lastSeen.current.at > 1500 && statusKey.current !== "detour") showStatus("show", COACH.showCube(t.cur));
      return;
    }
    if ((v.kind === "before" || v.kind === "after") && (statusKey.current === "show" || statusKey.current === "lost")) showStatus(null);
    const key = v.kind === "slip" || v.kind === "turnCube" ? `${v.kind}:${v.fix}:${v.done}` : v.kind;
    run.current = run.current.key === key ? { key, n: run.current.n + 1 } : { key, n: 1 };
    if (run.current.n !== NEED[v.kind]) return;
    if (v.kind === "after") moveDone();
    else if (v.kind === "turnCube") detour(v.fix, v.done, COACH.turnedCube);
    else if (v.kind === "slip") detour(v.fix, v.done, COACH.slip);
    else if (v.kind === "unknown" && statusKey.current !== "detour") {
      // not what we expect: help them put it back, without starting over on our own
      const line = cat(COACH.showCube(t.cur), COACH.lost);
      showStatus("lost", line);
      speakOnly(line);
    }
  }

  // a move the camera can't see change: the learner says when it's done
  useEffect(() => {
    if (phase === "teach" && track?.todo.length && !visibleChange(track.cur, track.todo[0])) showStatus("next", COACH.pressNext);
  }, [phase, track]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrames(videoRef, mirror, phase === "scan" || phase === "teach", (grids, frameWidth) => {
    const canvas = overlayRef.current;
    const video = videoRef.current;
    const m = canvas && video ? prepare(canvas, video, frameWidth) : null;
    if (phase === "scan") scanFrame(grids, m);
    else if (phase === "teach") teachFrame(grids, m);
  });

  // clear the drawing when nothing is being watched
  useEffect(() => {
    const c = overlayRef.current;
    if (c && phase !== "scan" && phase !== "teach") c.getContext("2d")?.clearRect(0, 0, c.width, c.height);
  }, [phase]);

  // ---- talking to the tutor ----

  const [heard, setHeard] = useState("");
  function onPhrase(phrase: string) {
    if (isEcho(phrase, lastSpoken())) return;
    setHeard(phrase);
    const cmd = parseCommand(phrase);
    const help = phase === "scan" ? COACH.helpScan : COACH.help;
    if (cmd === "stop") return stopSpeaking();
    if (cmd === "repeat") return speakOnly(lastSaid.current);
    if (cmd === "help") return speakOnly(help);
    if (phase === "scan" && (cmd === "capture" || cmd === "done" || cmd === "next")) return captureNow();
    if (phase === "teach") {
      const t = trackRef.current;
      if (cmd === "next" || cmd === "done") return moveDone();
      if (cmd === "back") return moveBack();
      if (cmd === "explain" && t?.todo.length) return speakOnly(cat(moveSay(t.todo[0], t.cur), moveWords(t.todo[0])));
    }
    if (phase === "solved" && (cmd === "start" || cmd === "yes")) return startScan();
    speakOnly(cat(UI.didntCatch, help));
  }
  const listener = useListener(voice, onPhrase);
  const mic = {
    ...listener,
    heard,
    toggle: () => {
      if (!listener.on) {
        setHeard("");
        speakOnly(UI.listeningNow);
      }
      listener.toggle();
    },
  };

  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  };

  // ---- screens ----

  if (phase === "setup")
    return (
      <CameraSetup
        cameras={cameras}
        cameraId={streamDeviceId(cam.stream) ?? cameraId}
        onCamera={setCameraId}
        mirror={mirror}
        onMirror={setMirror}
        stream={cam.stream}
        error={cam.error}
        onRetry={cam.retry}
        onStart={() => {
          void document.documentElement.requestFullscreen?.().catch(() => {});
          startScan();
        }}
        onNoCamera={onDrawings}
      />
    );

  const step = plan[0];
  const move = track?.todo[0];
  const sideColor = move && track && move[0] !== "y" ? center(track.cur, move[0] as "U") : null;
  const colors = capturedColors(captured);
  const problems = phase === "fix" ? problemsFor(draft) : [];

  return (
    <div className="coach">
      <ArView stream={cam.stream} mirror={mirror} videoRef={videoRef} canvasRef={overlayRef} />

      <header className="coach-top">
        <strong className="coach-title">
          <CubeIcon size={20} /> {UI.cubeTitle.en}
        </strong>
        {phase === "teach" && step && (
          <span className="coach-chip">
            {stageOf(step.stage).en} · {STAGES[step.stage].title.en}
          </span>
        )}
        <div className="coach-actions">
          {phase === "teach" && <button onClick={() => startScan()}>{COACH.scanAgain.en}</button>}
          <button onClick={toggleFull}>{full ? "Exit full screen" : "Full screen"}</button>
          <button onClick={onExit}>{UI.leave.en}</button>
        </div>
      </header>

      <div className="coach-bottom">
        <div className="coach-main">
          {phase === "scan" && (
            <div className="coach-card">
              <div className="scan-dots" aria-label={`${captured.length} of 6 sides seen`}>
                {Array.from({ length: 6 }, (_, i) => (
                  <span key={i} className={i < captured.length ? "on" : ""} style={i < captured.length ? { background: DISPLAY[colors[i]] } : undefined} />
                ))}
                <small>{captured.length} / 6</small>
              </div>
              <p className="small">{COACH.scanHint.en}</p>
              <div className="row">
                <button onClick={captureNow}>{COACH.captureNow.en}</button>
                <button onClick={redoLast} disabled={!captured.length}>
                  {UI.redo.en}
                </button>
                <button
                  onClick={() => {
                    setDraft(SOLVED);
                    setPhase("fix");
                    say(UI.paintIntro);
                  }}
                >
                  {UI.enterByHand.en}
                </button>
              </div>
            </div>
          )}

          {phase === "teach" && track && move && (
            <div className="coach-card move-card" key={flash}>
              <span className="move-swatch" style={{ background: sideColor ? DISPLAY[sideColor] : "transparent" }} aria-hidden />
              <div className="move-text">
                <small>
                  {moveOf(track.done.length + 1, track.done.length + track.todo.length).en} · {move}
                </small>
                <strong>{moveSay(move, track.cur).en}</strong>
              </div>
              <div className="row">
                <button onClick={moveBack} disabled={!track.done.length}>
                  ◀ {UI.back.en}
                </button>
                <button className="primary" onClick={moveDone}>
                  {UI.next.en} ▶
                </button>
              </div>
            </div>
          )}

          {status && <p className="coach-status">{status.en}</p>}

          {phase === "fix" && (
            <div className="coach-card fix-card">
              <FaceEditor value={draft} lang={lang} onChange={setDraft} />
              {problems.length > 0 && (
                <ul className="problems">
                  {problems.map((p, i) => (
                    <li key={i}>{p.en}</li>
                  ))}
                </ul>
              )}
              <div className="row">
                <button className="primary" disabled={problems.length > 0} onClick={() => startTeaching(draft, refs ?? TYPICAL_REFS, null)}>
                  {COACH.useColours.en}
                </button>
                <button onClick={() => startScan()}>{COACH.scanAgain.en}</button>
              </div>
            </div>
          )}

          {phase === "solved" && (
            <div className="coach-card">
              <h2>🎉 {UI.solvedTitle.en}</h2>
              <p>
                {UI.time.en}: {formatTime(Date.now() - stats.start)} · Moves: {stats.moves} · {UI.fixes.en}: {stats.fixes}
              </p>
              <div className="row">
                <button
                  className="primary"
                  onClick={() => {
                    setStats({ start: 0, moves: 0, fixes: 0 });
                    startScan();
                  }}
                >
                  {UI.solveAgain.en}
                </button>
                <button onClick={onExit}>{UI.leave.en}</button>
              </div>
            </div>
          )}
        </div>
        <Teacher text={text} voice={voice} onVoice={onVoice} muted={muted} onToggleMute={toggleMute} mic={mic} />
      </div>
    </div>
  );
}
