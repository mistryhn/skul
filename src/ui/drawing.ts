// Geometry for the drawn cube: an isometric view of the top (U), front (F) and
// right (R) faces, plus the arrows for one move. Everything is worked out from
// the model's sticker positions and moves, so the drawing can't disagree with
// the solver.

import { STICKERS, moveSticker, type Face } from "../cube/model";

export type Vec = [number, number, number];
export type Pt = [number, number];

const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const COS30 = Math.cos(Math.PI / 6);

/** 3D (x = right, y = up, z = toward you) to 2D screen units (y grows downward). */
export function project([x, y, z]: Vec): Pt {
  return [(x - z) * COS30, -y + (x + z) * 0.5];
}

export const VISIBLE: Face[] = ["U", "F", "R"];
const FACE_NORMAL: Record<Face, Vec> = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };

/** Centre of sticker i on the cube's surface (cubies are 1 unit, the surface is at ±1.5). */
const surface = (i: number): Vec => add(STICKERS[i].pos as Vec, scale(STICKERS[i].normal as Vec, 0.5));

/** The two axes that lie flat in a face. */
const tangents = (n: Vec): Vec[] =>
  ([
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ] as Vec[]).filter((v) => dot(v, n) === 0);

function square(c: Vec, n: Vec, half: number): Pt[] {
  const [a, b] = tangents(n);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([p, q]) => project(add(c, add(scale(a, p * half), scale(b, q * half)))));
}

/** Outline of a whole visible face (the dark body behind the stickers). */
export const faceOutline = (face: Face): Pt[] => square(scale(FACE_NORMAL[face], 1.5), FACE_NORMAL[face], 1.5);

/** One quad per visible sticker. */
export const STICKER_QUADS: { index: number; points: Pt[] }[] = STICKERS.flatMap((s, i) =>
  VISIBLE.includes(s.face) ? [{ index: i, points: square(surface(i), s.normal as Vec, 0.43) }] : [],
);

export interface Arrow {
  face: Face; // the visible face it's drawn on
  dir: Vec; // which way the stickers move, in 3D
  from: Pt;
  to: Pt;
  start: Vec; // the same two ends in 3D, on the cube's surface
  end: Vec;
}

const AXIS: Record<string, Vec> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  R: [1, 0, 0],
  L: [-1, 0, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
  x: [1, 0, 0],
  y: [0, 1, 0],
  z: [0, 0, 1],
};

/**
 * Arrows for a move, drawn on the visible faces it moves (the turning face itself
 * spins in place, so it gets none). A whole-cube turn (x/y/z) uses the middle line.
 */
export function arrowsFor(move: string): { arrows: Arrow[]; double: boolean; whole: boolean } {
  const letter = move[0];
  const double = move.endsWith("2");
  const quarter = move.endsWith("'") ? letter + "'" : letter;
  const whole = "xyz".includes(letter);
  const axis = AXIS[letter];
  const arrows: Arrow[] = [];
  for (const face of VISIBLE) {
    const n = FACE_NORMAL[face];
    if (Math.abs(dot(n, axis)) === 1) continue;
    const ids = STICKERS.flatMap((s, i) => (s.face === face ? [i] : []));
    const line = ids.filter((i) => (whole ? dot(STICKERS[i].pos as Vec, axis) === 0 : moveSticker(i, quarter) !== i));
    if (line.length !== 3) continue;
    // where the stickers go, keeping only the part that lies in this face
    const chord = line.reduce<Vec>((sum, i) => add(sum, sub(surface(moveSticker(i, quarter)), surface(i))), [0, 0, 0]);
    const flat = sub(chord, scale(n, dot(chord, n)));
    const dir = scale(flat, 1 / Math.hypot(...flat)).map((v) => Math.round(v)) as Vec;
    const sorted = line.slice().sort((a, b) => dot(surface(a), dir) - dot(surface(b), dir));
    const start = sub(surface(sorted[0]), scale(dir, 0.4));
    const end = add(surface(sorted[2]), scale(dir, 0.4));
    arrows.push({ face, dir, from: project(start), to: project(end), start, end });
  }
  return { arrows, double, whole };
}
