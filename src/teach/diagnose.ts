// After a failed checkpoint we rescan the whole cube. This works out what
// went wrong so the teacher can give a short fix instead of starting over.

import { applyAlg, sameState, type State } from "../cube/model";
import { faceMoves, searchState } from "../cube/search";
import { validate } from "../cube/validate";
import type { Text } from "../i18n";
import { checkHold } from "./beginner";

export type Diagnosis =
  | { kind: "ok" } // the cube is what we expected (the single-face check was a misread)
  | { kind: "notDone" } // the cube is still as it was before this step
  | { kind: "turnCube"; alg: string } // only held differently (whole-cube turn)
  | { kind: "fix"; alg: string } // 1-3 turns put it right
  | { kind: "replan" } // a valid cube, but too different: plan again from here
  | { kind: "invalid"; problems: Text[] }; // scan doesn't make a real cube

const ALL_FACE_MOVES = faceMoves("UDRLFB");

export function diagnose(actual: State, expected: State, before: State): Diagnosis {
  const v = validate(actual);
  if (!v.ok) return { kind: "invalid", problems: v.problems };
  const hold = checkHold(actual);
  if (hold) return { kind: "invalid", problems: [hold] };
  if (sameState(actual, expected)) return { kind: "ok" };
  if (sameState(actual, before)) return { kind: "notDone" };
  for (const y of ["y", "y2", "y'"]) if (sameState(applyAlg(actual, y), expected)) return { kind: "turnCube", alg: y };
  const fix = searchState(actual, ALL_FACE_MOVES, (s) => sameState(s, expected), 3);
  if (fix) return { kind: "fix", alg: fix.join(" ") };
  return { kind: "replan" };
}
