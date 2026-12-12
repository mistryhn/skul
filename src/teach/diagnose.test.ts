import { describe, expect, it } from "vitest";
import { LESSON_SCHEME, applyAlg, sameState, solvedState, type Color } from "../cube/model";
import { solve } from "./beginner";
import { diagnose } from "./diagnose";

const start = applyAlg(solvedState(LESSON_SCHEME), "R U F' L2 D B' R' U2 F D' L U'");
const steps = solve(start);
const before = applyAlg(start, steps[0].alg);
const step = steps[1];
const expected = applyAlg(before, step.alg);

describe("diagnose", () => {
  it("ok when the cube is as expected", () => {
    expect(diagnose(expected, expected, before)).toEqual({ kind: "ok" });
  });

  it("notices the step wasn't done", () => {
    expect(diagnose(before, expected, before)).toEqual({ kind: "notDone" });
  });

  it("finds a short fix for a wrong turn", () => {
    // learner did R instead of R' somewhere: one extra/wrong turn at the end
    const actual = applyAlg(expected, "R2");
    const d = diagnose(actual, expected, before);
    expect(d.kind).toBe("fix");
    if (d.kind === "fix") expect(sameState(applyAlg(actual, d.alg), expected)).toBe(true);
  });

  it("finds the fix for R U R U' done instead of R U R' U'", () => {
    const base = applyAlg(solvedState(LESSON_SCHEME), "F2 D L'");
    const exp = applyAlg(base, "R U R' U'");
    const act = applyAlg(base, "R U R U'");
    const d = diagnose(act, exp, base);
    expect(d.kind).toBe("fix");
    if (d.kind === "fix") expect(sameState(applyAlg(act, d.alg), exp)).toBe(true);
  });

  it("spots a cube that is only held turned", () => {
    expect(diagnose(applyAlg(expected, "y'"), expected, before)).toEqual({ kind: "turnCube", alg: "y" });
  });

  it("asks to plan again when far off", () => {
    expect(diagnose(applyAlg(expected, "R U F D L"), expected, before).kind).toBe("replan");
  });

  it("reports an impossible scan", () => {
    const bad = expected.slice() as Color[];
    bad[0] = bad[0] === "W" ? "G" : "W";
    expect(diagnose(bad, expected, before).kind).toBe("invalid");
  });
});
