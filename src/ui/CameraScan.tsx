import { useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from "react";
import { FACES, type Color, type Face } from "../cube/model";
import { UI, cat, tx, type Lang, type Text } from "../i18n";
import { compareFace, type Refs } from "../vision/classify";
import { deltaE, type Lab } from "../vision/color";
import { gridBox, maxChange, meanChange, roughColor, sampleGrid, turn180 } from "../vision/sample";

// The learner holds the cube facing themselves, so the camera sees the BACK face.
// Full scan: back, then three quarter turns (y), then top and bottom tipped toward
// the camera (those two come out upside down, so they are turned 180°).
interface Target {
  face: Face;
  say: Text;
  expect: "side" | "Y" | "W";
  upsideDown?: boolean;
}

const FULL: Target[] = [
  {
    face: "B",
    expect: "side",
    say: tx(
      "Hold your cube with yellow on top and hold it up to the camera, just as it is.",
      "क्यूब को पीला ऊपर रखकर, जैसा है वैसा ही कैमरे के सामने रखिए।",
    ),
  },
  {
    face: "L",
    expect: "side",
    say: tx(
      "Turn the whole cube so the face on your left turns toward the camera. Keep yellow on top.",
      "पूरे क्यूब को घुमाइए ताकि आपकी बाईं ओर वाली साइड कैमरे की तरफ़ आ जाए। पीला ऊपर ही रहे।",
    ),
  },
  {
    face: "F",
    expect: "side",
    say: tx("Again: turn the face on your left toward the camera.", "फिर से: बाईं ओर वाली साइड कैमरे की तरफ़ घुमाइए।"),
  },
  {
    face: "R",
    expect: "side",
    say: tx("Once more: turn the face on your left toward the camera.", "एक बार और: बाईं ओर वाली साइड कैमरे की तरफ़ घुमाइए।"),
  },
  {
    face: "U",
    expect: "Y",
    upsideDown: true,
    say: tx(
      "Turn once more so you're back where you started. Now tip the top of the cube toward the camera so the yellow face looks at it.",
      "एक बार और घुमाइए ताकि क्यूब शुरुआत वाली स्थिति में आ जाए। अब क्यूब का ऊपरी हिस्सा कैमरे की ओर झुकाइए ताकि पीली साइड कैमरे को दिखे।",
    ),
  },
  {
    face: "D",
    expect: "W",
    upsideDown: true,
    say: tx("Now tip it the other way so the white face looks at the camera.", "अब उसे दूसरी ओर झुकाइए ताकि सफ़ेद साइड कैमरे को दिखे।"),
  },
];

interface Common {
  ref?: Ref<{ capture(): void }>; // lets a voice command take the picture
  ready: boolean; // the camera is on
  lang: Lang;
  intro?: Text; // said before the first instruction
  video: RefObject<HTMLVideoElement | null>; // the always-on camera (SelfView)
  overlay: RefObject<HTMLCanvasElement | null>; // drawn over the camera picture
  onCancel: () => void;
  onSay: (text: Text) => void;
  onManual: () => void;
}

export type ScanProps =
  | (Common & { kind: "full"; onDone: (samples: Lab[][]) => void })
  | (Common & {
      kind: "face";
      expected: Color[]; // the back face we expect to see
      refs: Refs;
      onDone: (ok: boolean) => void;
    });

const STABLE_FRAMES = 6; // ~0.7 s at the sampling rate below
const FRAME_MS = 120;

export function CameraScan(props: ScanProps) {
  const { video: videoRef, overlay: overlayRef, lang } = props;
  const grabRef = useRef<HTMLCanvasElement | null>(null);
  const [index, setIndex] = useState(0);
  const flashUntil = useRef(0);

  const indexRef = useRef(0);
  const captured = useRef<Partial<Record<Face, Lab[]>>>({});
  const latest = useRef<Lab[] | null>(null);
  const prevFrame = useRef<Lab[] | null>(null);
  const stable = useRef(0);
  const lastCapture = useRef<Lab[] | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  // When the teacher opens with an explanation, give them time to say it before auto-capturing.
  const autoFrom = useRef(Date.now() + (props.intro ? 4000 : 0));

  const instruction = props.kind === "full" ? FULL[index].say : UI.faceCheck;

  useEffect(
    () => props.onSay(index === 0 && props.intro ? cat(props.intro, instruction) : instruction),
    [instruction], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // the overlay belongs to the camera tile: clear our grid when we close
  useEffect(
    () => () => {
      const o = overlayRef.current;
      o?.getContext("2d")?.clearRect(0, 0, o.width, o.height);
    },
    [overlayRef],
  );

  const capture = () => {
    const cur = latest.current;
    if (!cur) return;
    lastCapture.current = cur;
    stable.current = 0;
    flashUntil.current = Date.now() + 300;
    const p = propsRef.current;
    if (p.kind === "face") {
      p.onDone(compareFace(cur, p.refs, p.expected).ok);
      return;
    }
    const target = FULL[indexRef.current];
    captured.current[target.face] = target.upsideDown ? turn180(cur) : cur;
    if (indexRef.current === FULL.length - 1) {
      p.onDone(FACES.map((f) => captured.current[f]!));
    } else {
      indexRef.current++;
      setIndex(indexRef.current);
    }
  };
  const captureRef = useRef(capture);
  captureRef.current = capture;
  useImperativeHandle(props.ref, () => ({ capture: () => captureRef.current() }));

  /** Does the face in view look like the one we're waiting for? */
  const looksRight = (cur: Lab[]): boolean => {
    const p = propsRef.current;
    if (p.kind === "face") return deltaE(cur[4], p.refs[p.expected[4]]) < 30;
    const target = FULL[indexRef.current];
    const rough = roughColor(cur[4]);
    if (target.expect !== "side") return rough === target.expect;
    if (rough === "Y" || rough === "W") return false;
    // must be a side we haven't captured yet
    return FULL.slice(0, indexRef.current).every((t) => deltaE(captured.current[t.face]![4], cur[4]) > 12);
  };

  // sample frames
  useEffect(() => {
    const timer = setInterval(() => {
      const v = videoRef.current;
      const overlay = overlayRef.current;
      if (!v || !overlay || v.readyState < 2 || !v.videoWidth) return;
      const w = v.videoWidth;
      const h = v.videoHeight;
      grabRef.current ??= document.createElement("canvas");
      const grab = grabRef.current;
      grab.width = w;
      grab.height = h;
      const g = grab.getContext("2d", { willReadFrequently: true })!;
      g.drawImage(v, 0, 0, w, h);
      const box = gridBox(w, h);
      const img = g.getImageData(box.x, box.y, box.size, box.size);
      const { lab, rgb } = sampleGrid(img.data, box.size, { x: 0, y: 0, size: box.size });

      // overlay: guide grid plus what we read in each cell
      overlay.width = w;
      overlay.height = h;
      const o = overlay.getContext("2d")!;
      o.clearRect(0, 0, w, h);
      const cell = box.size / 3;
      o.lineWidth = Math.max(2, w / 400);
      o.strokeStyle = "rgba(255,255,255,0.9)";
      for (let i = 0; i <= 3; i++) {
        o.beginPath();
        o.moveTo(box.x + cell * i, box.y);
        o.lineTo(box.x + cell * i, box.y + box.size);
        o.moveTo(box.x, box.y + cell * i);
        o.lineTo(box.x + box.size, box.y + cell * i);
        o.stroke();
      }
      rgb.forEach(([r, gg, b], i) => {
        const cx = box.x + cell * ((i % 3) + 0.5);
        const cy = box.y + cell * (Math.floor(i / 3) + 0.5);
        const s = cell * 0.22;
        o.fillStyle = `rgb(${r},${gg},${b})`;
        o.strokeStyle = "#111";
        o.fillRect(cx - s, cy - s, s * 2, s * 2);
        o.strokeRect(cx - s, cy - s, s * 2, s * 2);
      });
      if (Date.now() < flashUntil.current) {
        o.fillStyle = "rgba(255,255,255,0.55)";
        o.fillRect(0, 0, w, h);
      }

      // steady for a moment, the right face, and not the one we just took -> capture
      stable.current = prevFrame.current && maxChange(prevFrame.current, lab) < 10 ? stable.current + 1 : 0;
      prevFrame.current = lab;
      latest.current = lab;
      const moved = !lastCapture.current || meanChange(lastCapture.current, lab) > 12;
      const waited = Date.now() >= autoFrom.current;
      if (waited && stable.current >= STABLE_FRAMES && moved && looksRight(lab)) captureRef.current();
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [videoRef, overlayRef]);

  // Space = capture now
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        captureRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const redo = () => {
    if (indexRef.current === 0) return;
    indexRef.current--;
    delete captured.current[FULL[indexRef.current].face];
    lastCapture.current = null;
    setIndex(indexRef.current);
  };

  const t = (x: Text) => x[lang];
  return (
    <div className="panel canvas scan">
      <p className="scan-instruction">{t(instruction)}</p>
      {!props.ready && <p className="muted">{t(UI.cameraWaiting)}</p>}
      {props.kind === "full" && (
        <div className="scan-progress">
          {FULL.map((f, i) => (
            <span key={f.face} className={i < index ? "done" : i === index ? "now" : ""}>
              {i + 1}
            </span>
          ))}
        </div>
      )}
      <p className="hint">{t(UI.scanHint)}</p>
      <div className="row">
        <button className="primary" onClick={capture}>
          {t(UI.captureNow)}
        </button>
        {props.kind === "full" && index > 0 && <button onClick={redo}>{t(UI.redo)}</button>}
        <button onClick={props.onManual}>{t(UI.enterByHand)}</button>
        <button onClick={props.onCancel}>{t(props.kind === "face" ? UI.skipCheck : UI.cancel)}</button>
      </div>
    </div>
  );
}
