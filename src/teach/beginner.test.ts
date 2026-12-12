import { describe, expect, it } from "vitest";
import { LESSON_SCHEME, algLength, applyAlg, isSolved, parseAlg, solvedState, type State } from "../cube/model";
import { currentStage, solve } from "./beginner";
import { randomScramble, seeded } from "./scramble";

const solved = solvedState(LESSON_SCHEME);

function run(s: State) {
  const steps = solve(s);
  let cur = s;
  let lastStage = 0;
  for (const step of steps) {
    expect(step.alg.trim().length, `empty step in stage ${step.stage}`).toBeGreaterThan(0);
    // the tutor's line exists in both languages
    expect(step.say.en.trim(), `no English line in stage ${step.stage}`).not.toBe("");
    expect(step.say.hi.trim(), `no Hindi line in stage ${step.stage}`).not.toBe("");
    // set-up turns are the first moves of the step, and only y / U turns
    const setup = step.setup ? parseAlg(step.setup) : [];
    expect(parseAlg(step.alg).slice(0, setup.length)).toEqual(setup);
    expect(setup.every((m) => m[0] === "y" || m[0] === "U")).toBe(true);
    expect(step.stage).toBeGreaterThanOrEqual(lastStage); // never goes back a stage
    lastStage = step.stage;
    cur = applyAlg(cur, step.alg);
  }
  expect(isSolved(cur)).toBe(true);
  return { steps: steps.length, moves: steps.reduce((n, st) => n + algLength(st.alg), 0) };
}

describe("beginner method", () => {
  it("does nothing on a solved cube", () => {
    expect(solve(solved)).toEqual([]);
    expect(currentStage(solved)).toBe(8);
  });

  it("solves 1,000 random scrambles, every stage in order", () => {
    const rand = seeded(42);
    let maxMoves = 0;
    let maxSteps = 0;
    let total = 0;
    for (let i = 0; i < 1000; i++) {
      const s = applyAlg(solved, randomScramble(25, rand));
      const r = run(s);
      maxMoves = Math.max(maxMoves, r.moves);
      maxSteps = Math.max(maxSteps, r.steps);
      total += r.moves;
    }
    console.log(`avg moves ${(total / 1000).toFixed(0)}, max moves ${maxMoves}, max steps ${maxSteps}`);
    expect(maxMoves).toBeLessThan(300);
  });

  it("can start again from the middle of any stage (re-planning after a mistake)", () => {
    const rand = seeded(7);
    for (let i = 0; i < 100; i++) {
      const s = applyAlg(solved, randomScramble(25, rand));
      const steps = solve(s);
      let cur = s;
      const cut = Math.floor(rand() * steps.length);
      for (const step of steps.slice(0, cut)) cur = applyAlg(cur, step.alg);
      // a wrong extra turn, then plan again from there
      run(applyAlg(cur, "R"));
    }
  });
});
