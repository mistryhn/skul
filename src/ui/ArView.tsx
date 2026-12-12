import { useEffect, type RefObject } from "react";

interface Props {
  stream: MediaStream | null;
  mirror: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef?: RefObject<HTMLCanvasElement | null>; // arrows and grids are drawn here
  className?: string;
}

/** The camera picture, filling its box, with a drawing layer on top. */
export function ArView({ stream, mirror, videoRef, canvasRef, className = "" }: Props) {
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !stream) return;
    v.srcObject = stream;
    void v.play().catch(() => {});
  }, [stream, videoRef]);

  return (
    <div className={`ar-stage ${className}`}>
      <video ref={videoRef} playsInline muted className={mirror ? "mirror" : ""} />
      {canvasRef && <canvas ref={canvasRef} className="ar-overlay" />}
    </div>
  );
}
