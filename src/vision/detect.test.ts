import { describe, expect, it } from "vitest";
import { LESSON_SCHEME, applyAlg, faceIndex, solvedState, type Face } from "../cube/model";
import { randomScramble, seeded } from "../teach/scramble";
import { detectFaces, type FaceGrid, type Pt } from "./detect";
import { roughColor } from "./sample";
import { renderCube, type SynthView } from "./synth";

const SOLVED = solvedState(LESSON_SCHEME);
const STATE = applyAlg(SOLVED, "R U F' L2 D B' R' U2 F D' L U' B2 R D2");

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The grid that sits on a rendered face, checked cell by cell (position and colour). */
function check(grids: FaceGrid[], truth: Pt[], face: Face, state = STATE, colours = true) {
  const grid = grids.find((g) => dist(g.origin, truth[4]) < 0.35 * dist(truth[4], truth[5]));
  expect(grid, `face ${face} found`).toBeTruthy();
  const step = Math.min(Math.hypot(...grid!.u), Math.hypot(...grid!.v));
  grid!.cells.forEach((c, k) => expect(dist(c, truth[k]), `${face} cell ${k} position`).toBeLessThan(0.3 * step));
  if (!colours) return;
  const seen = grid!.labs.map(roughColor).join("");
  const want = state.slice(faceIndex(face) * 9, faceIndex(face) * 9 + 9).join("");
  expect(seen, `${face} colours`).toBe(want);
}

// Colour names here use fixed typical colours, so they're only checked in normal
// light; the lesson itself calibrates on the centres (see classify.ts).
function run(view: SynthView, state = STATE) {
  const { frame, truth } = renderCube(state, view);
  const grids = detectFaces(frame);
  const colours = (view.light ?? 1) === 1;
  check(grids, truth.U!, "U", state, colours);
  check(grids, truth.F!, "F", state, colours);
}

describe("finding the cube in a camera picture", () => {
  it("finds the top and front over the shoulder", () => run({}));
  it("works with the cube turned, leaning and tipped", () => {
    run({ yaw: 20, seed: 2 });
    run({ yaw: -25, seed: 3 });
    run({ roll: 15, seed: 4 });
    run({ roll: -20, yaw: 10, seed: 5 });
    run({ tilt: 12, seed: 6 });
  });
  it("works near and far, anywhere in the picture", () => {
    run({ dist: 8, seed: 7 });
    run({ dist: 15, seed: 8 });
    run({ shift: [-90, 40], seed: 9 });
    run({ shift: [100, -50], dist: 14, seed: 10 });
  });
  it("works with a busy background and dim light", () => {
    run({ busy: true, seed: 11 });
    run({ light: 0.65, seed: 12 });
    run({ noise: 14, seed: 13 });
  });
  it("works on a solved cube too (same-coloured neighbours)", () => run({ seed: 14 }, SOLVED));
  it("works across many scrambles", () => {
    for (let n = 0; n < 15; n++) run({ yaw: (n % 7) * 6 - 18, roll: (n % 5) * 5 - 10, seed: 100 + n }, applyAlg(SOLVED, randomScramble(20, seeded(n + 1))));
  });
  it("finds nothing when there is no cube", () => {
    for (let seed = 1; seed <= 10; seed++) expect(detectFaces(renderCube(SOLVED, { empty: true, busy: true, seed }).frame)).toEqual([]);
  });
});
