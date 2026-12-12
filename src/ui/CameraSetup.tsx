import { useRef } from "react";
import { COACH, UI } from "../i18n";
import { ArView } from "./ArView";
import type { CameraError, CameraInfo } from "./useCamera";

const CAMERA_ERROR: Record<CameraError, string> = {
  unsupported: UI.cameraUnsupported.en,
  blocked: UI.cameraBlocked.en,
  failed: UI.cameraFailed.en,
};

interface Props {
  cameras: CameraInfo[];
  cameraId: string | undefined; // the camera in use
  onCamera: (id: string) => void;
  mirror: boolean;
  onMirror: (on: boolean) => void;
  stream: MediaStream | null;
  error: CameraError | null;
  onRetry: () => void;
  onStart: () => void;
  onNoCamera: () => void;
}

/** First screen of the cube lesson: pick the camera (your phone) and see what it sees. */
export function CameraSetup(p: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  return (
    <main className="setup">
      <h2>{COACH.setupTitle.en}</h2>
      <div className="setup-grid">
        <section className="panel">
          <label className="field">
            <span>{COACH.cameraLabel.en}</span>
            <select value={p.cameraId ?? ""} onChange={(e) => p.onCamera(e.target.value)} disabled={!p.cameras.length}>
              {!p.cameras.length && <option value="">No camera found</option>}
              {p.cameras.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <div className="setup-preview">
            {p.stream ? <ArView stream={p.stream} mirror={p.mirror} videoRef={videoRef} /> : <p className="muted">{p.error ? "" : UI.cameraWaiting.en}</p>}
          </div>
          <label className="check">
            <input type="checkbox" checked={p.mirror} onChange={(e) => p.onMirror(e.target.checked)} /> {COACH.mirror.en}
            <span className="muted small"> (if writing in the picture reads backwards)</span>
          </label>
          {p.error && (
            <div className="row">
              <p className="error">{CAMERA_ERROR[p.error]}</p>
              {p.error !== "unsupported" && <button onClick={p.onRetry}>{UI.retryCamera.en}</button>}
            </div>
          )}
          <div className="row">
            <button className="primary big" disabled={!p.stream} onClick={p.onStart}>
              {COACH.start.en}
            </button>
            <button className="link" onClick={p.onNoCamera}>
              {COACH.noCamera.en}
            </button>
          </div>
        </section>

        <section className="panel setup-help">
          <h3>Use your phone as the camera</h3>
          <ol>
            <li>
              <b>Make your phone a webcam.</b> Android on Windows 11: Settings › Bluetooth &amp; devices › Mobile devices, then turn on “Use as a
              connected camera”. Or install an app such as Camo, DroidCam or Iriun on the phone and the laptop (these work with iPhone too).
            </li>
            <li>
              <b>Pick it in the Camera list.</b> If skul runs on a remote or cloud PC, Remote Desktop passes the phone through like your laptop
              camera. Not in the list? Disconnect and reconnect Remote Desktop.
            </li>
            <li>
              <b>Put the phone where your eyes are.</b> Above or just behind your hands, looking down at the cube, so it sees what you see: the
              yellow top and the side facing you. Close enough that the cube fills at least an eighth of the picture's width.
            </li>
            <li>
              <b>Any room light, even dim.</b> Just avoid a lamp shining straight at the cube (glare hides colours).
            </li>
          </ol>
          <p className="muted small">The camera only works in Chrome or Edge, not inside the Claude app's own browser.</p>
        </section>
      </div>
    </main>
  );
}
