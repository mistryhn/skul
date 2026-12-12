import { useEffect, useRef, type RefObject } from "react";
import { detectFaces, type FaceGrid } from "../vision/detect";

// Detection works on a smaller copy of the picture. Not too small: the top face is
// seen at a flat angle, and at 400 px the thin gaps between its stickers blur away.
const WIDTH = 640;

/**
 * While `active`, reads the camera picture about `fps` times a second, finds the
 * cube's faces and hands them to onFrame. With `mirror` the picture is flipped
 * first, so what we read matches what is shown.
 */
export function useFrames(
  videoRef: RefObject<HTMLVideoElement | null>,
  mirror: boolean,
  active: boolean,
  onFrame: (grids: FaceGrid[], frameWidth: number) => void,
  fps = 12,
) {
  const cb = useRef(onFrame);
  cb.current = onFrame;

  useEffect(() => {
    if (!active) return;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    let timer = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v && v.readyState >= 2 && v.videoWidth) {
        const h = Math.round((WIDTH * v.videoHeight) / v.videoWidth);
        if (canvas.width !== WIDTH || canvas.height !== h) {
          canvas.width = WIDTH;
          canvas.height = h;
        }
        ctx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? WIDTH : 0, 0);
        ctx.drawImage(v, 0, 0, WIDTH, h);
        cb.current(detectFaces(ctx.getImageData(0, 0, WIDTH, h)), WIDTH);
      }
      timer = window.setTimeout(tick, 1000 / fps);
    };
    timer = window.setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, [active, mirror, videoRef, fps]);
}
