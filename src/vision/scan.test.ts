import { describe, expect, it } from "vitest";
import { FACES, LESSON_SCHEME, applyAlg, faceStickers, solvedState, type Color, type Face } from "../cube/model";
import { rgbToLab, type Lab } from "./color";
import type { FaceGrid } from "./detect";
import { buildCube, candidates, isNew, scanDone, type Captured } from "./scan";
import { SYNTH_COLORS } from "./synth";

const STATE = applyAlg(solvedState(LESSON_SCHEME), "R U F' L2 D B' R' U2 F D' L U' B2 R D2");

let seed = 7;
const jitter = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 6;
const lab = (c: Color): Lab => rgbToLab(SYNTH_COLORS[c].map((v) => Math.min(255, Math.max(0, v + jitter()))) as [number, number, number]);
const turn = (face: Color[], k: number) => {
  let out = face;
  for (let n = 0; n < k; n++) out = out.map((_, i) => out[(2 - (i % 3)) * 3 + Math.floor(i / 3)]);
  return out;
};
const seen = (face: Face, k = 0): Captured => {
  const colors = turn(faceStickers(STATE, face), k);
  return { role: face === "U" ? "U" : face === "D" ? "D" : "side", labs: colors.map(lab) };
};

describe("scanning by watching", () => {
  it("builds the cube from sides in any order and top/bottom any way round", () => {
    for (const order of [["F", "R", "B", "L"], ["L", "F", "B", "R"], ["B", "L", "R", "F"]] as Face[][]) {
      for (const [u, d] of [[0, 0], [1, 3], [2, 1]]) {
        const captured = [seen("U", u), ...order.map((f) => seen(f)), seen("D", d)];
        expect(scanDone(captured)).toBe(true);
        const built = buildCube(captured);
        expect(built.ok).toBe(true);
        expect(built.state.join("")).toBe(STATE.join(""));
        expect(built.ok && built.mirrored).toBe(false);
      }
    }
  });

  it("notices a mirrored picture and fixes it", () => {
    const flip = (c: Captured): Captured => ({ ...c, labs: c.labs.map((_, i) => c.labs[i - (i % 3) + (2 - (i % 3))]) });
    const built = buildCube(FACES.map((f) => flip(seen(f))));
    expect(built.ok && built.mirrored).toBe(true);
    expect(built.state.join("")).toBe(STATE.join(""));
  });

  it("reports a misread sticker", () => {
    const captured = FACES.map((f) => seen(f));
    const front = captured[2];
    front.labs[0] = front.labs[4] === front.labs[0] ? lab("B") : front.labs[4]; // copy the centre colour onto a corner
    const built = buildCube(captured);
    expect(built.ok).toBe(false);
    expect(!built.ok && built.problems.length).toBeGreaterThan(0);
  });

  it("only keeps new faces", () => {
    const captured = [seen("U"), seen("F")];
    expect(isNew(captured, seen("U", 1))).toBe(false);
    expect(isNew(captured, seen("F"))).toBe(false);
    expect(isNew(captured, seen("R"))).toBe(true);
    expect(isNew(captured, seen("D"))).toBe(true);
  });

  it("keeps the front face, and the face above only when it's the yellow top", () => {
    const grid = (c: Captured, y: number) => ({ origin: [200, y], labs: c.labs }) as unknown as FaceGrid;
    expect(candidates([grid(seen("U"), 100), grid(seen("F"), 200)]).map((c) => c.role).sort()).toEqual(["U", "side"]);
    // tipped over: a side on top, the white bottom in front
    expect(candidates([grid(seen("F"), 100), grid(seen("D"), 200)]).map((c) => c.role)).toEqual(["D"]);
  });
});
