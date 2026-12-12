import { describe, expect, it } from "vitest";
import { STICKER_QUADS, arrowsFor } from "./drawing";

const dirOn = (move: string, face: string) => arrowsFor(move).arrows.find((a) => a.face === face)?.dir;

describe("drawn cube", () => {
  it("draws the 27 stickers of the top, front and right faces", () => {
    expect(STICKER_QUADS).toHaveLength(27);
  });

  it("R: the right column goes up the front and back over the top", () => {
    expect(dirOn("R", "F")).toEqual([0, 1, 0]);
    expect(dirOn("R", "U")).toEqual([0, 0, -1]);
    expect(dirOn("R", "R")).toBeUndefined(); // the turning face itself has no arrow
    expect(dirOn("R'", "F")).toEqual([0, -1, 0]);
  });

  it("U: the top row goes to the left on the front and right faces", () => {
    expect(dirOn("U", "F")).toEqual([-1, 0, 0]);
    expect(dirOn("U", "R")).toEqual([0, 0, 1]);
  });

  it("F, D, L and B are drawn on the faces you can see", () => {
    expect(dirOn("F", "U")).toEqual([1, 0, 0]);
    expect(dirOn("F", "R")).toEqual([0, -1, 0]);
    expect(dirOn("D", "F")).toEqual([1, 0, 0]);
    expect(dirOn("L", "F")).toEqual([0, -1, 0]);
    expect(dirOn("B", "U")).toEqual([-1, 0, 0]);
  });

  it("every face turn gets two arrows; a 2 is marked as double", () => {
    for (const m of ["U", "D", "R", "L", "F", "B"].flatMap((l) => [l, l + "'", l + "2"])) {
      expect(arrowsFor(m).arrows, m).toHaveLength(2);
    }
    expect(arrowsFor("R2").double).toBe(true);
    expect(dirOn("R2", "F")).toEqual([0, 1, 0]);
  });

  it("y turns the whole cube: middle row, front goes left", () => {
    const y = arrowsFor("y");
    expect(y.whole).toBe(true);
    expect(y.arrows).toHaveLength(2);
    expect(dirOn("y", "F")).toEqual([-1, 0, 0]);
    expect(dirOn("y'", "F")).toEqual([1, 0, 0]);
  });
});
