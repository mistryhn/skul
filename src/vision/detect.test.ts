import { describe, expect, it } from "vitest";
import { LESSON_SCHEME, applyAlg, faceIndex, solvedState, type Face } from "../cube/model";
import { randomScramble, seeded } from "../teach/scramble";
import { detectFaces, type FaceGrid, type Pt } from "./detect";
import { roughColor } from "./sample";
import { roleOf } from "./scan";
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

/** Bilinear resize, like the browser's drawImage when it shrinks the camera picture. */
function resize(f: { data: Uint8ClampedArray; width: number; height: number }, w: number, h: number) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const fx = Math.max(0, ((x + 0.5) * f.width) / w - 0.5);
      const fy = Math.max(0, ((y + 0.5) * f.height) / h - 0.5);
      const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
      const [x1, y1] = [Math.min(f.width - 1, x0 + 1), Math.min(f.height - 1, y0 + 1)];
      const [ax, ay] = [fx - x0, fy - y0];
      for (let c = 0; c < 4; c++) {
        const p = (xx: number, yy: number) => f.data[(yy * f.width + xx) * 4 + c];
        out[(y * w + x) * 4 + c] = (p(x0, y0) * (1 - ax) + p(x1, y0) * ax) * (1 - ay) + (p(x0, y1) * (1 - ax) + p(x1, y1) * ax) * ay;
      }
    }
  return { data: out, width: w, height: h };
}

describe("finding the cube in a camera picture", () => {
  it("never takes the top's front row plus the front's top rows for one face", () => {
    // a shrunk, slightly blurred picture where the flat-looking top is often missed
    const state = applyAlg(SOLVED, "U B2 L' R L2 D F' D' L B D U L2 U2 L' F2 L2 F D' R y'");
    for (let seed = 1; seed <= 12; seed++) {
      const grids = detectFaces(resize(renderCube(state, { width: 480, height: 360, seed, noise: 4 }).frame, 400, 300));
      const front = grids.slice().sort((a, b) => b.origin[1] - a.origin[1])[0];
      expect(roughColor(front.labs[4]), `seed ${seed}`).toBe(state[faceIndex("F") * 9 + 4]);
    }
  });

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
    // a wide phone camera half a metre away: the cube is under a tenth of the picture
    run({ width: 640, height: 480, focal: 672, dist: 45, seed: 15 });
    run({ width: 640, height: 480, focal: 672, dist: 45, light: 0.35, seed: 16 });
  });
  it("works with a busy background and dim light", () => {
    run({ busy: true, seed: 11 });
    run({ light: 0.65, seed: 12 });
    run({ noise: 14, seed: 13 });
  });
  it("works in a dim room: dark, warm bulb, grainy camera", () => {
    const warm: [number, number, number] = [1, 0.8, 0.55];
    const rooms: SynthView[] = [{ light: 0.35 }, { light: 0.22, noise: 5 }, { light: 0.55, noise: 12, tint: warm }, { noise: 24 }];
    rooms.forEach((room, k) =>
      [0, 1, 2].forEach((n) => {
        const state = applyAlg(SOLVED, randomScramble(20, seeded(30 + n)));
        const view = { ...room, width: 640, height: 480, focal: 672, seed: 200 + 10 * k + n };
        const { frame, truth } = renderCube(state, view);
        const grids = detectFaces(frame);
        check(grids, truth.U!, "U", state, false);
        check(grids, truth.F!, "F", state, false);
        // still tells the yellow top and the white bottom from the sides
        const at = (t: Pt[]) => grids.find((g) => dist(g.origin, t[4]) < 0.35 * dist(t[4], t[5]))!;
        expect(roleOf(at(truth.U!).labs), `room ${k} top`).toBe("U");
        expect(roleOf(at(truth.F!).labs), `room ${k} front`).toBe("side");
        const tipped = renderCube(applyAlg(state, "x"), view);
        const bottom = detectFaces(tipped.frame).find((g) => dist(g.origin, tipped.truth.F![4]) < 0.35 * dist(tipped.truth.F![4], tipped.truth.F![5]));
        expect(bottom && roleOf(bottom.labs), `room ${k} bottom`).toBe("D");
      }),
    );
  });

  it("works on a solved cube too (same-coloured neighbours)", () => run({ seed: 14 }, SOLVED));
  it("works across many scrambles", () => {
    for (let n = 0; n < 15; n++) run({ yaw: (n % 7) * 6 - 18, roll: (n % 5) * 5 - 10, seed: 100 + n }, applyAlg(SOLVED, randomScramble(20, seeded(n + 1))));
  });
  it("finds nothing when there is no cube", () => {
    for (let seed = 1; seed <= 10; seed++) expect(detectFaces(renderCube(SOLVED, { empty: true, busy: true, seed }).frame)).toEqual([]);
    // a dark room is brightened before we look, which must not invent a cube
    for (let seed = 1; seed <= 10; seed++)
      expect(detectFaces(renderCube(SOLVED, { empty: true, busy: true, light: 0.25, noise: 10, seed }).frame)).toEqual([]);
  });
});
