import { describe, expect, it } from "vitest";
import {
  LESSON_SCHEME,
  applyAlg,
  invertAlg,
  isSolved,
  repeatAlg,
  sameState,
  simplifyAlg,
  solvedState,
} from "./model";
import { validate } from "./validate";
import { randomScramble } from "../teach/scramble";

const solved = solvedState(LESSON_SCHEME);

describe("cube model", () => {
  it("each move four times is back to solved", () => {
    for (const m of ["U", "R", "F", "D", "L", "B", "x", "y", "z"]) {
      expect(isSolved(applyAlg(solved, repeatAlg(m, 4)))).toBe(true);
      expect(isSolved(applyAlg(solved, m))).toBe(m === "x" || m === "y" || m === "z");
    }
  });

  it("R U R' U' six times is back to solved", () => {
    expect(isSolved(applyAlg(solved, repeatAlg("R U R' U'", 6)))).toBe(true);
    expect(isSolved(applyAlg(solved, repeatAlg("R U R' U'", 3)))).toBe(false);
  });

  it("an alg followed by its inverse is solved", () => {
    const alg = "R U F' L2 D B' y R' U2";
    expect(isSolved(applyAlg(applyAlg(solved, alg), invertAlg(alg)))).toBe(true);
  });

  it("R moves the front-right column up to the top", () => {
    const s = applyAlg(solved, "R");
    // U face right column (U2, U5, U8) is now green (came from F)
    expect([s[2], s[5], s[8]]).toEqual(["G", "G", "G"]);
  });

  it("whole-cube y equals U D' plus the middle slice (centres move)", () => {
    const s = applyAlg(solved, "y");
    expect(s[22]).toBe("O"); // F centre is now the old R centre
  });

  it("simplifies neighbouring turns", () => {
    expect(simplifyAlg("U U")).toBe("U2");
    expect(simplifyAlg("U U'")).toBe("");
    expect(simplifyAlg("R U U U R'")).toBe("R U' R'");
    expect(simplifyAlg("y y y")).toBe("y'");
  });

  it("random scrambles stay valid", () => {
    for (let i = 0; i < 200; i++) {
      const s = applyAlg(solved, randomScramble(25));
      expect(validate(s).ok).toBe(true);
      expect(sameState(s, s)).toBe(true);
    }
  });
});
