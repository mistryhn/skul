import { useEffect, useRef } from "react";
import { TwistyAlgViewer, TwistyPlayer } from "cubing/twisty";

interface Props {
  setup: string; // moves that bring a solved cube to the learner's cube
  alg: string; // the moves to demonstrate
  playKey: number; // change it to play the demo from the start
  slow: boolean;
}

/** Animated 3D cube (cubing.js) showing the current step from the learner's real cube state. */
export function CubeView({ setup, alg, playKey, slow }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const movesRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<TwistyPlayer | null>(null);

  useEffect(() => {
    const player = new TwistyPlayer({
      puzzle: "3x3x3",
      background: "none",
      controlPanel: "none",
      hintFacelets: "none",
      backView: "top-right",
    });
    const viewer = new TwistyAlgViewer({ twistyPlayer: player });
    hostRef.current!.appendChild(player);
    movesRef.current!.appendChild(viewer);
    playerRef.current = player;
    return () => {
      player.remove();
      viewer.remove();
      playerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const p = playerRef.current!;
    p.experimentalSetupAlg = setup;
    p.alg = alg;
    p.jumpToStart({ flash: false });
  }, [setup, alg]);

  useEffect(() => {
    playerRef.current!.tempoScale = slow ? 0.45 : 1;
  }, [slow]);

  useEffect(() => {
    if (!playKey) return;
    const p = playerRef.current!;
    p.jumpToStart({ flash: false });
    // let the new setup render first
    const t = setTimeout(() => p.play(), 400);
    return () => clearTimeout(t);
  }, [playKey]);

  return (
    <div className="cubeview">
      <div ref={hostRef} className="twisty-host" />
      <div ref={movesRef} className="moves" />
    </div>
  );
}
