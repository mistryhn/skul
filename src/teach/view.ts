// cubing.js draws its 3D cube as white-top/green-front. To show the learner's
// real cube we find the whole-cube turn that matches their colours, then
// "unsolve" it with the remaining plan reversed.

import { applyAlg, invertAlg, sameState, simplifyAlg, solvedState, type State } from "../cube/model";
import type { Step } from "./beginner";

const TWISTY_DEFAULT = solvedState({ U: "W", D: "Y", F: "G", B: "B", R: "R", L: "O" });

const ROTATIONS = ["", "x", "x2", "x'", "z", "z'"].flatMap((a) =>
  ["", "y", "y2", "y'"].map((b) => simplifyAlg(`${a} ${b}`.trim() || "")),
);

/** Setup moves for the 3D cube so it looks like `cube`, given a plan that solves `cube`. */
export function setupFor(cube: State, plan: Step[]): string {
  const all = plan.map((s) => s.alg).join(" ");
  const end = all.trim() ? applyAlg(cube, all) : cube;
  const rot = ROTATIONS.find((r) => sameState(r ? applyAlg(TWISTY_DEFAULT, r) : TWISTY_DEFAULT, end));
  return [rot ?? "", all.trim() ? invertAlg(all) : ""].filter(Boolean).join(" ");
}
