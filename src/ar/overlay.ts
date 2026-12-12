// Turns "the next move" into arrows drawn on the real cube in the camera picture.
// The arrows come from the same model as the drawn cube (arrowsFor), placed on
// the top and front faces the camera found. Each arrow is the colour of the
// side that turns, so "turn the orange side up" shows an orange arrow.

import { center, type Color, type Face, type State } from "../cube/model";
import { arrowsFor, type Vec } from "../ui/drawing";
import type { Pt } from "../vision/detect";

export interface Grid {
  origin: Pt; // centre sticker, in picture pixels
  u: Pt; // one sticker right
  v: Pt; // one sticker down (for the top face: toward you)
}

export type SeenGrids = Partial<Record<"U" | "F", Grid>>;

export interface ArShape {
  points: Pt[]; // a line or curve, arrowhead at the last point
  dashed: boolean;
}

export interface ArPlan {
  shapes: ArShape[];
  color: Color | null; // null for a whole-cube turn
  double: boolean;
  whole: boolean;
}

// How a point on each face's surface maps to (column, row) around its centre sticker.
const AXES: Record<"U" | "F", { right: Vec; down: Vec }> = {
  F: { right: [1, 0, 0], down: [0, -1, 0] },
  U: { right: [1, 0, 0], down: [0, 0, 1] },
};

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const gridPoint = (g: Grid, c: number, r: number): Pt => [
  g.origin[0] + c * g.u[0] + r * g.v[0],
  g.origin[1] + c * g.u[1] + r * g.v[1],
];

function onImage(g: Grid, face: "U" | "F", p: Vec): Pt {
  return gridPoint(g, dot(p, AXES[face].right), dot(p, AXES[face].down));
}

/** A 3/4 circle on the front face, clockwise as you look at it (or the other way). */
function spin(g: Grid, clockwise: boolean): Pt[] {
  const pts: Pt[] = [];
  const dir = clockwise ? 1 : -1;
  for (let k = 0; k <= 24; k++) {
    const t = Math.PI + (dir * k * 1.5 * Math.PI) / 24; // start on the left, go over the top
    pts.push(gridPoint(g, 1.05 * Math.cos(t), 1.05 * Math.sin(t)));
  }
  return pts;
}

export function arOverlay(move: string, state: State, grids: SeenGrids): ArPlan {
  const { arrows, double, whole } = arrowsFor(move);
  const letter = move[0];
  const shapes: ArShape[] = [];
  for (const a of arrows) {
    if (a.face !== "U" && a.face !== "F") continue;
    const g = grids[a.face];
    if (!g) continue;
    shapes.push({ points: [onImage(g, a.face, a.start), onImage(g, a.face, a.end)], dashed: whole });
  }
  if (letter === "F" && grids.F) shapes.push({ points: spin(grids.F, !move.endsWith("'")), dashed: false });
  return { shapes, color: whole ? null : center(state, letter as Face), double, whole };
}
