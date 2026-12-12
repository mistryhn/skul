import { useEffect, useState } from "react";

export type CameraError = "unsupported" | "blocked" | "failed";

/** Opens the camera while the component is mounted, like a video call. retry() asks again. */
export function useCamera(): { stream: MediaStream | null; error: CameraError | null; retry: () => void } {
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
    navigator.mediaDevices
      .getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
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
  }, [attempt]);

  return { stream, error, retry: () => setAttempt((a) => a + 1) };
}
