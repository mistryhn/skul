import { useEffect, type RefObject } from "react";

interface Props {
  stream: MediaStream | null;
  big: boolean; // bigger while scanning, so the guide square is easy to line up
  label: string;
  videoRef: RefObject<HTMLVideoElement | null>;
  overlayRef: RefObject<HTMLCanvasElement | null>; // the scanner draws its grid here
}

/** Your own camera in the bottom-right corner, as in a video call. Shown mirrored. */
export function SelfView({ stream, big, label, videoRef, overlayRef }: Props) {
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !stream) return;
    v.srcObject = stream;
    void v.play();
  }, [stream, videoRef]);

  if (!stream) return null;
  return (
    <div className={`selfview ${big ? "big" : ""}`}>
      <div className="selfview-media">
        <video ref={videoRef} playsInline muted />
        <canvas ref={overlayRef} />
      </div>
      <span className="selfview-label">{label}</span>
    </div>
  );
}
