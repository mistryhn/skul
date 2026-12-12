import { useEffect, useState } from "react";

export type CameraError = "unsupported" | "blocked" | "failed";

/**
 * Opens a camera while the component is mounted, like a video call.
 * `deviceId` picks one (e.g. a phone used as a webcam); retry() asks again.
 */
export function useCamera(deviceId?: string): { stream: MediaStream | null; error: CameraError | null; retry: () => void } {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<CameraError | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("unsupported");
      return;
    }
    setError(null);
    let cancelled = false;
    let own: MediaStream | null = null;
    const size = { width: { ideal: 1280 }, height: { ideal: 720 } };
    navigator.mediaDevices
      .getUserMedia({ video: deviceId ? { ...size, deviceId: { exact: deviceId } } : size, audio: false })
      // the chosen camera may be gone (phone unplugged): fall back to any camera
      .catch((e: Error) => {
        if (deviceId && (e.name === "OverconstrainedError" || e.name === "NotFoundError"))
          return navigator.mediaDevices.getUserMedia({ video: size, audio: false });
        throw e;
      })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        own = s;
        setStream(s);
      })
      .catch((e: Error) => !cancelled && setError(e.name === "NotAllowedError" ? "blocked" : "failed"));
    return () => {
      cancelled = true;
      own?.getTracks().forEach((t) => t.stop());
    };
  }, [attempt, deviceId]);

  return { stream, error, retry: () => setAttempt((a) => a + 1) };
}

export interface CameraInfo {
  id: string;
  label: string;
}

/** The cameras this browser can see. Names only show once a camera has been allowed. */
export function useVideoInputs(stream: MediaStream | null): CameraInfo[] {
  const [list, setList] = useState<CameraInfo[]>([]);
  useEffect(() => {
    const md = navigator.mediaDevices;
    if (!md?.enumerateDevices) return;
    const load = () =>
      md
        .enumerateDevices()
        .then((all) =>
          setList(all.filter((d) => d.kind === "videoinput").map((d, i) => ({ id: d.deviceId, label: d.label || `Camera ${i + 1}` }))),
        )
        .catch(() => setList([]));
    load();
    md.addEventListener?.("devicechange", load);
    return () => md.removeEventListener?.("devicechange", load);
  }, [stream]);
  return list;
}

/** Which camera a stream is using. */
export const streamDeviceId = (s: MediaStream | null) => s?.getVideoTracks()[0]?.getSettings().deviceId;
