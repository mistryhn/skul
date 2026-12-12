import { describe, expect, it } from "vitest";
import { LESSON_SCHEME, solvedState } from "../cube/model";
import { arOverlay, type SeenGrids } from "./overlay";

const STATE = solvedState(LESSON_SCHEME);
// front face below, top face above it and squashed, as over the shoulder
const GRIDS: SeenGrids = {
  F: { origin: [200, 200], u: [40, 0], v: [0, 40] },
  U: { origin: [200, 110], u: [40, 0], v: [0, 20] },
};

/** Each straight arrow as {x, y} of its middle and which way it points. */
function lines(move: string) {
  const plan = arOverlay(move, STATE, GRIDS);
  return {
    plan,
    lines: plan.shapes
      .filter((s) => s.points.length === 2)
      .map(({ points: [a, b] }) => ({
        x: Math.round((a[0] + b[0]) / 2),
        y: Math.round((a[1] + b[1]) / 2),
        dir: Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? (b[0] > a[0] ? "right" : "left") : b[1] > a[1] ? "down" : "up",
      })),
  };
}

describe("arrows on the real cube", () => {
  it("R: the right column goes up on the front and away on the top, in orange", () => {
    const { plan, lines: l } = lines("R");
    expect(plan.color).toBe("O");
    expect(l).toContainEqual({ x: 240, y: 200, dir: "up" });
    expect(l).toContainEqual({ x: 240, y: 110, dir: "up" });
    expect(lines("R'").lines).toContainEqual({ x: 240, y: 200, dir: "down" });
  });

  it("L: the left column comes down, in red", () => {
    const { plan, lines: l } = lines("L");
    expect(plan.color).toBe("R");
    expect(l).toContainEqual({ x: 160, y: 200, dir: "down" });
  });

  it("U and D: rows on the front, in yellow and white", () => {
    expect(lines("U").plan.color).toBe("Y");
    expect(lines("U").lines).toEqual([{ x: 200, y: 160, dir: "left" }]);
    expect(lines("U'").lines).toEqual([{ x: 200, y: 160, dir: "right" }]);
    expect(lines("D").plan.color).toBe("W");
    expect(lines("D").lines).toEqual([{ x: 200, y: 240, dir: "right" }]);
  });

  it("F: the front row of the top goes right, plus a clockwise circle on the front", () => {
    const { plan, lines: l } = lines("F");
    expect(plan.color).toBe("G");
    expect(l).toEqual([{ x: 200, y: 130, dir: "right" }]);
    const curve = plan.shapes.find((s) => s.points.length > 2)!.points;
    // starts on the left and goes over the top first
    expect(curve[0][0]).toBeLessThan(200);
    expect(curve[6][1]).toBeLessThan(200);
    const back = arOverlay("F'", STATE, GRIDS).shapes.find((s) => s.points.length > 2)!.points;
    expect(back[6][1]).toBeGreaterThan(200); // the other way: under first
  });

  it("y: the whole cube turns left, no side colour (drawn black)", () => {
    const { plan, lines: l } = lines("y");
    expect(plan.whole).toBe(true);
    expect(plan.color).toBeNull();
    expect(l).toEqual([{ x: 200, y: 200, dir: "left" }]);
  });

  it("x / x': the whole cube tips away (bottom to the front) or toward you (top to the front)", () => {
    expect(lines("x").lines).toContainEqual({ x: 200, y: 200, dir: "up" });
    expect(lines("x'").lines).toContainEqual({ x: 200, y: 200, dir: "down" });
    expect(lines("x").plan.color).toBeNull();
  });

  it("marks double turns and skips faces the camera can't see", () => {
    expect(lines("D2").plan.double).toBe(true);
    expect(arOverlay("R", STATE, { F: GRIDS.F }).shapes).toHaveLength(1);
    expect(arOverlay("R", STATE, {}).shapes).toHaveLength(0);
  });
});
