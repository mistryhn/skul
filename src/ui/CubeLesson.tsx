import { useEffect, useRef, useState } from "react";
import { LESSON_SCHEME, faceStickers, solvedState, applyAlg, type Color } from "../cube/model";
import { validate } from "../cube/validate";
import { STAGES, checkHold, solve, type StageId, type Step } from "../teach/beginner";
import { diagnose, type Diagnosis } from "../teach/diagnose";
import { setupFor } from "../teach/view";
import { classifyCube, type Refs } from "../vision/classify";
import type { Lab } from "../vision/color";
import { UI, cat, smallSlip, stageDone, stageOf, tx, type Lang, type Text } from "../i18n";
import { CameraScan } from "./CameraScan";
import { FaceEditor, FaceGrid } from "./FaceEditor";
import { CubeIcon } from "./icons";
import { CubeDrawing, MoveGuide, Watch3D, type GuideApi } from "./MoveGuide";
import { SelfView } from "./SelfView";
import { Teacher, lastSpoken, speak, stopSpeaking } from "./Teacher";
import { useCamera } from "./useCamera";
import { isEcho, parseCommand, useListener } from "./voice";

type Mode = "camera" | "manual";
type Purpose = "start" | "recheck" | "stageCheck";
type Phase =
  | { kind: "intro" }
  | { kind: "notation" }
  | { kind: "scan"; purpose: Purpose; intro?: Text }
  | { kind: "enter"; purpose: Purpose }
  | { kind: "teach" }
  | { kind: "check" }
  | { kind: "solved" };

const SOLVED = solvedState(LESSON_SCHEME);

const NOTATION: { move: string; text: Text }[] = [
  { move: "R", text: tx("R: turn the right face away from you (up).", "R: दायाँ हिस्सा आपसे दूर (ऊपर) घुमाइए।") },
  { move: "R'", text: tx("R prime: turn the right face toward you (down).", "R प्राइम: दायाँ हिस्सा आपकी ओर (नीचे) घुमाइए।") },
  { move: "L", text: tx("L: turn the left face toward you (down).", "L: बायाँ हिस्सा आपकी ओर (नीचे) घुमाइए।") },
  { move: "L'", text: tx("L prime: turn the left face away from you (up).", "L प्राइम: बायाँ हिस्सा आपसे दूर (ऊपर) घुमाइए।") },
  { move: "U", text: tx("U: turn the top to the left.", "U: ऊपर की परत बाईं ओर घुमाइए।") },
  { move: "U'", text: tx("U prime: turn the top to the right.", "U प्राइम: ऊपर की परत दाईं ओर घुमाइए।") },
  { move: "D", text: tx("D: turn the bottom to the right.", "D: नीचे की परत दाईं ओर घुमाइए।") },
  { move: "D'", text: tx("D prime: turn the bottom to the left.", "D प्राइम: नीचे की परत बाईं ओर घुमाइए।") },
  {
    move: "F",
    text: tx("F: turn the front clockwise, like a steering wheel to the right.", "F: सामने का हिस्सा घड़ी की दिशा में घुमाइए, जैसे स्टीयरिंग दाईं ओर।"),
  },
  { move: "F'", text: tx("F prime: turn the front anticlockwise.", "F प्राइम: सामने का हिस्सा घड़ी की उल्टी दिशा में घुमाइए।") },
  { move: "U2", text: tx("A 2 means turn it twice. The direction doesn't matter.", "2 का मतलब है दो बार घुमाइए। दिशा से फ़र्क़ नहीं पड़ता।") },
  {
    move: "y",
    text: tx(
      "y: turn the whole cube so the right side comes to the front. Yellow stays on top.",
      "y: पूरे क्यूब को घुमाइए ताकि दायाँ हिस्सा सामने आ जाए। पीला ऊपर ही रहे।",
    ),
  },
];

function formatTime(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function problemsFor(s: Color[]): Text[] {
  const v = validate(s);
  if (!v.ok) return v.problems;
  const hold = checkHold(s);
  return hold ? [hold] : [];
}

const CAMERA_ERROR: Record<string, Text> = { unsupported: UI.cameraUnsupported, blocked: UI.cameraBlocked, failed: UI.cameraFailed };

export function CubeLesson({ voice, onVoice, onExit }: { voice: Lang; onVoice: (v: Lang) => void; onExit: () => void }) {
  const lang: Lang = "en"; // the screen is always in English; `voice` is the language the tutor speaks and listens in
  const cam = useCamera();
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);

  const [mode, setMode] = useState<Mode>("camera");
  const [phase, setPhase] = useState<Phase>({ kind: "intro" });
  const [text, setText] = useState<Text>(UI.hello);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const langRef = useRef(voice);
  langRef.current = voice;
  const [cube, setCube] = useState<Color[]>(SOLVED); // the learner's cube before the current step
  const [plan, setPlan] = useState<Step[]>([]); // plan[0] is the current step; all of it solves `cube`
  const [draft, setDraft] = useState<Color[]>(SOLVED); // colours being reviewed or entered
  const [refs, setRefs] = useState<Refs | null>(null);
  const [pending, setPending] = useState<{ before: Color[]; expected: Color[] } | null>(null);
  const [stepKey, setStepKey] = useState(0);
  const [demo, setDemo] = useState(NOTATION[0]);
  const [stats, setStats] = useState({ start: 0, steps: 0, fixes: 0 });
  const shownStage = useRef(0);
  const [heard, setHeard] = useState("");
  const guideRef = useRef<GuideApi>(null);
  const scanRef = useRef<{ capture(): void }>(null);
  const t = (x: Text) => x[lang];

  const speakOnly = (x: Text) => {
    if (!mutedRef.current) speak(x[langRef.current], langRef.current);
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

  // greet once (the click that opened the lesson lets the browser speak), stop talking when we leave
  useEffect(() => {
    speakOnly(UI.hello);
    return stopSpeaking;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (cam.error) setMode("manual");
  }, [cam.error]);

  // ---- lesson flow ----

  function teach(c: Color[], p: Step[], prefix?: Text) {
    const step = p[0];
    const n = step.stage;
    const intro =
      n !== shownStage.current
        ? cat(tx(`Stage ${n} of 7: ${STAGES[n].title.en}.`, `स्टेज ${n} / 7: ${STAGES[n].title.hi}।`), STAGES[n].intro)
        : null;
    shownStage.current = n;
    setCube(c);
    setPlan(p);
    setPhase({ kind: "teach" });
    setStepKey((k) => k + 1);
    say(cat(prefix, intro, step.say));
  }

  function finish() {
    setPhase({ kind: "solved" });
    say(UI.solvedSay);
  }

  function beginFrom(s: Color[], prefix: Text) {
    const p = solve(s);
    setCube(s);
    setPlan(p);
    setPending(null);
    if (!p.length) return finish();
    teach(s, p, prefix);
  }

  function advance(expected: Color[]) {
    const rest = plan.slice(1);
    setCube(expected);
    setPlan(rest);
    setPending(null);
    setStats((st) => ({ ...st, steps: st.steps + 1 }));
    if (!rest.length) return finish();
    if (mode === "camera" && rest[0].stage !== plan[0].stage) {
      setPhase({ kind: "scan", purpose: "stageCheck", intro: stageDone(plan[0].stage) });
      return;
    }
    teach(expected, rest, UI.praise[Math.floor(Math.random() * UI.praise.length)]);
  }

  function onDid() {
    const expected = applyAlg(cube, plan[0].alg);
    setPending({ before: cube, expected });
    setPhase({ kind: "check" });
    if (mode === "manual") say(UI.checkManualSay);
  }

  function onCheck(ok: boolean) {
    if (!pending) return;
    if (ok) return advance(pending.expected);
    if (mode === "camera") {
      setPhase({ kind: "scan", purpose: "recheck", intro: UI.notExpected });
    } else {
      setDraft(pending.expected);
      setPhase({ kind: "enter", purpose: "recheck" });
      say(UI.fixColours);
    }
  }

  function onScanned(samples: Lab[][], purpose: Purpose) {
    const { state, refs: r } = classifyCube(samples, refs ?? undefined);
    setRefs(r);
    setDraft(state);
    setPhase({ kind: "enter", purpose });
    say(problemsFor(state).length ? UI.scanUnsure : UI.scanOk);
  }

  function onEntered(purpose: Purpose) {
    if (problemsFor(draft).length) return;
    if (purpose === "start") {
      setStats({ start: Date.now(), steps: 0, fixes: 0 });
      shownStage.current = 0;
      return beginFrom(draft, UI.letsGo);
    }
    const expected = purpose === "recheck" ? pending!.expected : cube;
    const before = purpose === "recheck" ? pending!.before : cube;
    handleDiagnosis(diagnose(draft, expected, before), draft, purpose);
  }

  function handleDiagnosis(d: Diagnosis, actual: Color[], purpose: Purpose) {
    const rest = purpose === "recheck" ? plan.slice(1) : plan;
    switch (d.kind) {
      case "ok":
        return purpose === "recheck" ? advance(pending!.expected) : teach(cube, plan, UI.allGood);
      case "notDone":
        setPending(null);
        return teach(cube, plan, UI.sameAsBefore);
      case "turnCube":
      case "fix": {
        const fix: Step = {
          stage: (plan[0]?.stage ?? 7) as StageId,
          alg: d.alg,
          setup: "",
          say: d.kind === "turnCube" ? UI.heldDifferently : smallSlip(d.alg),
        };
        setPending(null);
        setStats((st) => ({ ...st, fixes: st.fixes + 1 }));
        return teach(actual, [fix, ...rest]);
      }
      case "replan":
        setStats((st) => ({ ...st, fixes: st.fixes + 1 }));
        return beginFrom(actual, UI.noProblem);
      case "invalid":
        return say(d.problems[0]);
    }
  }

  const goManual = (purpose: Purpose) => {
    setMode("manual");
    if (purpose === "start") setDraft(SOLVED);
    else setDraft(pending?.expected ?? cube);
    setPhase({ kind: "enter", purpose });
    say(purpose === "start" ? UI.paintIntro : UI.fixColours);
  };

  // ---- talking to the tutor ----

  function helpFor(): Text {
    if (phase.kind === "teach") return UI.helpTeach;
    if (phase.kind === "scan" || (phase.kind === "check" && mode === "camera")) return UI.helpScan;
    if (phase.kind === "check") return UI.helpCheck;
    if (phase.kind === "enter") return UI.helpEnter;
    return UI.helpStart;
  }

  function onPhrase(phrase: string) {
    if (isEcho(phrase, lastSpoken())) return; // the mic heard the tutor itself
    setHeard(phrase);
    const cmd = parseCommand(phrase);
    const answer = (x: Text) => speakOnly(x);
    if (cmd === "stop") return stopSpeaking();
    if (cmd === "repeat") return answer(text);
    if (cmd === "help") return answer(helpFor());
    switch (phase.kind) {
      case "teach":
        if (cmd === "next") return guideRef.current?.next();
        if (cmd === "back") return guideRef.current?.back();
        if (cmd === "explain") return guideRef.current?.explain();
        if (cmd === "done") return onDid();
        break;
      case "scan":
        if (cmd === "capture" || cmd === "next" || cmd === "done") return scanRef.current?.capture();
        break;
      case "check":
        if (mode === "camera" && (cmd === "capture" || cmd === "done" || cmd === "next")) return scanRef.current?.capture();
        if (mode === "manual" && cmd === "yes") return onCheck(true);
        if (mode === "manual" && cmd === "no") return onCheck(false);
        break;
      case "enter":
        if (cmd === "next" || cmd === "done" || cmd === "yes")
          return problemsFor(draft).length ? answer(UI.fixFirst) : onEntered(phase.purpose);
        break;
      case "intro":
      case "notation":
      case "solved":
        if (cmd === "start" || cmd === "next" || cmd === "yes") return startScan(UI.firstLook);
        break;
    }
    answer(cat(UI.didntCatch, helpFor()));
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

  const startScan = (intro: Text) => {
    if (cam.error) return goManual("start");
    setMode("camera");
    setPhase({ kind: "scan", purpose: "start", intro });
  };

  // ---- screens ----

  const inLesson = plan.length > 0 || phase.kind === "solved";
  const currentStage = plan[0]?.stage ?? (phase.kind === "solved" ? 8 : 0);
  const scanning = phase.kind === "scan" || (phase.kind === "check" && mode === "camera");

  return (
    <div className="lesson">
      <div className="lesson-bar">
        <strong className="lesson-title">
          <CubeIcon size={22} /> {t(UI.cubeTitle)}
        </strong>
        {inLesson && (
          <ol className="stages">
            {([1, 2, 3, 4, 5, 6, 7] as StageId[]).map((n) => (
              <li key={n} className={n < currentStage ? "done" : n === currentStage ? "now" : ""} title={t(STAGES[n].title)}>
                <span>{n}</span> {t(STAGES[n].title)}
              </li>
            ))}
          </ol>
        )}
        <button className="leave" onClick={onExit}>
          {t(UI.leave)}
        </button>
      </div>

      <main className="lesson-main">
        <section className="left">
          {phase.kind === "intro" && (
            <div className="panel canvas hero">
              <h2>{t(UI.heroTitle)}</h2>
              <p>{t(UI.heroText)}</p>
              {cam.error ? (
                <div className="row">
                  <p className="error">{t(CAMERA_ERROR[cam.error])}</p>
                  {cam.error !== "unsupported" && <button onClick={cam.retry}>{t(UI.retryCamera)}</button>}
                </div>
              ) : (
                !cam.stream && <p className="muted">{t(UI.cameraWaiting)}</p>
              )}
              <div className="row">
                <button className="primary" disabled={!!cam.error} onClick={() => startScan(UI.firstLook)}>
                  {t(UI.startCamera)}
                </button>
                <button onClick={() => goManual("start")}>{t(UI.byHand)}</button>
                <button
                  onClick={() => {
                    setPhase({ kind: "notation" });
                    setDemo(NOTATION[0]);
                    say(cat(UI.notationIntro, NOTATION[0].text));
                  }}
                >
                  {t(UI.learnMoves)}
                </button>
              </div>
            </div>
          )}

          {phase.kind === "notation" && (
            <div className="panel canvas">
              <CubeDrawing state={SOLVED} move={demo.move} lang={lang} />
              <div className="move-buttons">
                {NOTATION.map((n) => (
                  <button
                    key={n.move}
                    className={n.move === demo.move ? "selected" : ""}
                    onClick={() => {
                      setDemo(n);
                      say(n.text);
                    }}
                  >
                    {n.move}
                  </button>
                ))}
              </div>
              <Watch3D setup={setupFor(SOLVED, [])} alg={demo.move} lang={lang} />
              <div className="row">
                <button className="primary" onClick={() => startScan(UI.readyLook)}>
                  {t(cam.error ? UI.byHand : UI.readyScan)}
                </button>
                {!cam.error && <button onClick={() => goManual("start")}>{t(UI.byHand)}</button>}
              </div>
            </div>
          )}

          {phase.kind === "scan" && (
            <CameraScan
              key={`${phase.purpose}-${stats.steps}-${stats.fixes}`}
              ref={scanRef}
              ready={!!cam.stream}
              kind="full"
              lang={lang}
              intro={phase.intro}
              video={videoRef}
              overlay={overlayRef}
              onSay={say}
              onDone={(samples) => onScanned(samples, phase.purpose)}
              onManual={() => goManual(phase.purpose)}
              onCancel={() => {
                if (phase.purpose === "start") return setPhase({ kind: "intro" });
                if (phase.purpose === "stageCheck") return teach(cube, plan);
                goManual("recheck");
              }}
            />
          )}

          {phase.kind === "enter" && (
            <div className="panel canvas">
              <h2>{t(phase.purpose === "start" ? UI.yourCube : UI.yourCubeNow)}</h2>
              <FaceEditor value={draft} lang={lang} onChange={setDraft} />
              <ul className="problems">
                {problemsFor(draft).map((p) => (
                  <li key={p.en}>{t(p)}</li>
                ))}
              </ul>
              <div className="row">
                <button className="primary" disabled={problemsFor(draft).length > 0} onClick={() => onEntered(phase.purpose)}>
                  {t(UI.continue)}
                </button>
                {mode === "camera" && <button onClick={() => setPhase({ kind: "scan", purpose: phase.purpose })}>{t(UI.scanAgain)}</button>}
              </div>
            </div>
          )}

          {phase.kind === "teach" && plan[0] && (
            <MoveGuide
              key={stepKey}
              ref={guideRef}
              cube={cube}
              step={plan[0]}
              setup3d={setupFor(cube, plan)}
              lang={lang}
              onSpeak={speakOnly}
              onDone={onDid}
            />
          )}

          {phase.kind === "check" && pending && mode === "camera" && refs && (
            <CameraScan
              ref={scanRef}
              ready={!!cam.stream}
              kind="face"
              lang={lang}
              video={videoRef}
              overlay={overlayRef}
              expected={faceStickers(pending.expected, "B")}
              refs={refs}
              onSay={say}
              onDone={onCheck}
              onManual={() => goManual("recheck")}
              onCancel={() => onCheck(true)}
            />
          )}

          {phase.kind === "check" && pending && mode === "manual" && (
            <div className="panel canvas">
              <p>{t(UI.checkManual)}</p>
              <FaceGrid colors={faceStickers(pending.expected, "F")} label={UI.expectedFront.en} />
              <div className="row">
                <button className="primary" onClick={() => onCheck(true)}>
                  {t(UI.yesMatches)}
                </button>
                <button onClick={() => onCheck(false)}>{t(UI.noDifferent)}</button>
              </div>
            </div>
          )}

          {phase.kind === "solved" && (
            <div className="panel canvas hero">
              <h2>🎉 {t(UI.solvedTitle)}</h2>
              <p>
                {t(UI.time)}: {formatTime(Date.now() - stats.start)} · {t(UI.steps)}: {stats.steps} · {t(UI.fixes)}: {stats.fixes}
              </p>
              <div className="row">
                <button className="primary" onClick={() => (mode === "camera" ? startScan(UI.scrambleShow) : goManual("start"))}>
                  {t(UI.solveAgain)}
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="right">
          <Teacher text={text} voice={voice} onVoice={onVoice} muted={muted} onToggleMute={toggleMute} mic={mic} />
          {phase.kind === "teach" && plan[0] && (
            <div className="muted small stage-line">
              {t(stageOf(plan[0].stage))} · {t(STAGES[plan[0].stage].title)}
            </div>
          )}
        </section>
      </main>

      <SelfView stream={cam.stream} big={scanning} label={t(UI.you)} videoRef={videoRef} overlayRef={overlayRef} />
    </div>
  );
}
