// Watching the learner do one move, like a tutor looking over their shoulder.
// The camera sees the top and the front; we compare them with how they should
// look before and after the move, and spot the usual mix-ups.

import { applyMove, faceStickers, invertAlg, type State } from "../cube/model";
import { faceMoves } from "../cube/search";
import { compareFace, type Refs } from "../vision/classify";
import type { Lab } from "../vision/color";

export interface Seen {
  U?: Lab[]; // the top, if the camera found it
  F?: Lab[]; // the face toward you
}

export type Verdict =
  | { kind: "before" } // not done yet (or nothing visible changed)
  | { kind: "after" } // done
  | { kind: "turnCube"; fix: string; done: boolean } // the whole cube is held turned
  | { kind: "slip"; fix: string; done: boolean } // one wrong turn; `done` = the asked move was also made
  | { kind: "unknown" }; // can't tell (hands in the way, or something else happened)

const SLIPS = faceMoves("UDRLFB");
const TURNS = ["y", "y'", "y2"];

function looksLike(state: State, seen: Seen, refs: Refs): boolean {
  if (!seen.F || !compareFace(seen.F, refs, faceStickers(state, "F")).ok) return false;
  return !seen.U || compareFace(seen.U, refs, faceStickers(state, "U")).ok;
}

/** Does this move change anything the camera can see? (If not, the learner presses Next.) */
export function visibleChange(before: State, move: string): boolean {
  const after = applyMove(before, move);
  return ["U", "F"].some((f) => faceStickers(before, f as "U" | "F").join("") !== faceStickers(after, f as "U" | "F").join(""));
}

export function follow(before: State, move: string, refs: Refs, seen: Seen): Verdict {
  if (!seen.F) return { kind: "unknown" };
  const after = applyMove(before, move);
  const isBefore = looksLike(before, seen, refs);
  if (looksLike(after, seen, refs) && !isBefore) return { kind: "after" };
  if (isBefore) return { kind: "before" };
  for (const t of TURNS) {
    if (looksLike(applyMove(before, t), seen, refs)) return { kind: "turnCube", fix: invertAlg(t), done: false };
    if (looksLike(applyMove(after, t), seen, refs)) return { kind: "turnCube", fix: invertAlg(t), done: true };
  }
  // halfway through a double turn looks like a single turn of the same side: that's fine
  const halfway = (m: string) => move.endsWith("2") && m[0] === move[0];
  for (const m of SLIPS) {
    if (halfway(m)) continue;
    if (m !== move && looksLike(applyMove(before, m), seen, refs)) return { kind: "slip", fix: invertAlg(m), done: false };
    if (looksLike(applyMove(after, m), seen, refs)) return { kind: "slip", fix: invertAlg(m), done: true };
  }
  return { kind: "unknown" };
}
