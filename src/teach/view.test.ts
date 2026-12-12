import { describe, expect, it } from "vitest";
import { LESSON_SCHEME, applyAlg, sameState, solvedState } from "../cube/model";
import { solve } from "./beginner";
import { setupFor } from "./view";

const TWISTY_DEFAULT = solvedState({ U: "W", D: "Y", F: "G", B: "B", R: "R", L: "O" });

describe("3D view setup", () => {
  it("rebuilds the learner's cube from the white-top default, at every step", () => {
    const start = applyAlg(solvedState(LESSON_SCHEME), "R U F' L2 D B' R' U2 F D' L U'");
    const plan = solve(start);
    let cube = start;
    for (let i = 0; i < plan.length; i++) {
      expect(sameState(applyAlg(TWISTY_DEFAULT, setupFor(cube, plan.slice(i))), cube)).toBe(true);
      cube = applyAlg(cube, plan[i].alg);
    }
  });

  it("shows a solved yellow-top cube with no plan", () => {
    const s = solvedState(LESSON_SCHEME);
    expect(sameState(applyAlg(TWISTY_DEFAULT, setupFor(s, [])), s)).toBe(true);
  });
});
