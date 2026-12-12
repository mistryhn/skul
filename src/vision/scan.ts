// The "just show me your cube" scan. The camera watches while you turn the cube
// in your hands; every time a side it hasn't seen holds still, it's kept.
// Sides can come in any order: each one is placed by its centre colour.

import { FACES, LESSON_SCHEME, type Color, type Face } from "../cube/model";
import { validate } from "../cube/validate";
import type { Text } from "../i18n";
import { classifyCube, nameSideCenters, type Refs } from "./classify";
import { deltaE, type Lab } from "./color";
import type { FaceGrid } from "./detect";
import { roughColor } from "./sample";

export type Role = "U" | "D" | "side";

export interface Captured {
  role: Role;
  labs: Lab[]; // the 9 stickers, row by row as the camera saw them
}

/** Yellow centre = the top, white = the bottom (the lesson holds yellow up). */
export function roleOf(labs: Lab[]): Role {
  const c = roughColor(labs[4]);
  return c === "Y" ? "U" : c === "W" ? "D" : "side";
}

/**
 * Faces we may keep from one frame. The front face is the lowest grid in the
 * picture; a grid above it is the top, kept only when it's the yellow top
 * (a side seen up there is lying on its back, the wrong way round).
 */
export function candidates(grids: FaceGrid[]): Captured[] {
  if (!grids.length) return [];
  const sorted = grids.slice().sort((a, b) => a.origin[1] - b.origin[1]);
  const front = sorted[sorted.length - 1];
  const out: Captured[] = [{ role: roleOf(front.labs), labs: front.labs }];
  for (const g of sorted.slice(0, -1)) if (roleOf(g.labs) === "U") out.push({ role: "U", labs: g.labs });
  return out;
}

const SAME_CENTRE = 15; // colour distance below which two centres are the same side

export function isNew(captured: Captured[], face: Captured): boolean {
  if (face.role !== "side") return !captured.some((c) => c.role === face.role);
  const sides = captured.filter((c) => c.role === "side");
  return sides.length < 4 && sides.every((s) => deltaE(s.labs[4], face.labs[4]) > SAME_CENTRE);
}

/**
 * "Capture now": the first face in view we don't have yet. "none" when no face
 * is in view, "seen" when every face in view is kept already.
 */
export function pickCapture(captured: Captured[], inView: Captured[]): Captured | "none" | "seen" {
  if (!inView.length) return "none";
  return inView.find((c) => isNew(captured, c)) ?? "seen";
}

/** What to show next while the scan isn't done: another side, then the yellow top, then the white bottom. */
export function nextToShow(captured: Captured[]): Role {
  if (captured.filter((c) => c.role === "side").length < 4) return "side";
  return captured.some((c) => c.role === "U") ? "D" : "U";
}

export const seenCount = (captured: Captured[]) => captured.length;
export const scanDone = (captured: Captured[]) =>
  captured.some((c) => c.role === "U") && captured.some((c) => c.role === "D") && captured.filter((c) => c.role === "side").length === 4;

/** Which colour each captured face has (rough before the scan is done, exact after). */
export function capturedColors(captured: Captured[]): Color[] {
  const sides = captured.filter((c) => c.role === "side");
  const names = sides.length === 4 ? nameSideCenters(sides.map((s) => s.labs[4])) : sides.map((s) => roughColor(s.labs[4]));
  let k = 0;
  return captured.map((c) => (c.role === "U" ? "Y" : c.role === "D" ? "W" : names[k++]));
}

const mirror = (labs: Lab[]) => labs.map((_, i) => labs[i - (i % 3) + (2 - (i % 3))]);

function assemble(captured: Captured[], flip: boolean): Lab[][] {
  const colors = capturedColors(captured);
  const byFace = {} as Record<Face, Lab[]>;
  captured.forEach((c, i) => {
    const face = (Object.keys(LESSON_SCHEME) as Face[]).find((f) => LESSON_SCHEME[f] === colors[i])!;
    byFace[face] = flip ? mirror(c.labs) : c.labs;
  });
  return FACES.map((f) => byFace[f]);
}

export type Built =
  | { ok: true; state: Color[]; refs: Refs; mirrored: boolean }
  | { ok: false; state: Color[]; refs: Refs; problems: Text[] };

/**
 * Put the six faces together into a cube. If it doesn't check out, try the
 * picture mirrored: some phone-webcam apps flip it, which no real cube survives.
 */
export function buildCube(captured: Captured[]): Built {
  const plain = classifyCube(assemble(captured, false));
  const check = validate(plain.state);
  if (check.ok) return { ok: true, ...plain, mirrored: false };
  const flipped = classifyCube(assemble(captured, true));
  if (validate(flipped.state).ok) return { ok: true, ...flipped, mirrored: true };
  return { ok: false, ...plain, problems: check.problems };
}
