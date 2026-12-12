import { describe, expect, it } from "vitest";
import { LESSON_SCHEME, applyAlg, applyMove, faceStickers, solvedState, type Color, type State } from "../cube/model";
import type { Refs } from "../vision/classify";
import { rgbToLab } from "../vision/color";
import { SYNTH_COLORS } from "../vision/synth";
import { follow, visibleChange, type Seen } from "./follow";

const SOLVED = solvedState(LESSON_SCHEME);
const BEFORE = applyAlg(SOLVED, "R U F' L2 D B' R' U2 F D' L U' B2 R D2");
const lab = (c: Color) => rgbToLab(SYNTH_COLORS[c]);
const REFS = Object.fromEntries((Object.keys(SYNTH_COLORS) as Color[]).map((c) => [c, lab(c)])) as Refs;
const view = (s: State, top = true): Seen => ({ F: faceStickers(s, "F").map(lab), U: top ? faceStickers(s, "U").map(lab) : undefined });

describe("watching one move", () => {
  it("knows not-yet from done", () => {
    expect(follow(BEFORE, "R", REFS, view(BEFORE)).kind).toBe("before");
    expect(follow(BEFORE, "R", REFS, view(applyMove(BEFORE, "R"))).kind).toBe("after");
    expect(follow(BEFORE, "R", REFS, view(applyMove(BEFORE, "R"), false)).kind).toBe("after"); // top hidden
  });

  it("spots a wrong turn and says how to undo it", () => {
    expect(follow(BEFORE, "R", REFS, view(applyMove(BEFORE, "R'")))).toEqual({ kind: "slip", fix: "R", done: false });
    expect(follow(BEFORE, "R", REFS, view(applyMove(BEFORE, "L")))).toEqual({ kind: "slip", fix: "L'", done: false });
    // did the move, then one extra turn
    expect(follow(BEFORE, "R", REFS, view(applyAlg(BEFORE, "R U")))).toEqual({ kind: "slip", fix: "U'", done: true });
  });

  it("halfway through a double turn is not a mistake", () => {
    expect(follow(BEFORE, "R2", REFS, view(applyMove(BEFORE, "R"))).kind).toBe("unknown");
    expect(follow(BEFORE, "R2", REFS, view(applyMove(BEFORE, "R2"))).kind).toBe("after");
  });

  it("spots the whole cube held turned", () => {
    expect(follow(BEFORE, "R", REFS, view(applyMove(BEFORE, "y'")))).toEqual({ kind: "turnCube", fix: "y", done: false });
    expect(follow(BEFORE, "R", REFS, view(applyAlg(BEFORE, "R y")))).toEqual({ kind: "turnCube", fix: "y'", done: true });
  });

  it("a whole-cube turn that was asked for counts as done", () => {
    expect(follow(BEFORE, "y", REFS, view(applyMove(BEFORE, "y"))).kind).toBe("after");
  });

  it("can't tell without the front, or when something else happened", () => {
    expect(follow(BEFORE, "R", REFS, { U: view(BEFORE).U }).kind).toBe("unknown");
    expect(follow(BEFORE, "R", REFS, view(applyAlg(BEFORE, "F2 B2 U"))).kind).toBe("unknown");
  });

  it("every turn changes something the camera can see", () => {
    expect(visibleChange(BEFORE, "R")).toBe(true);
    expect(visibleChange(SOLVED, "U")).toBe(true); // the front's top row changes colour
    expect(visibleChange(BEFORE, "B")).toBe(true); // even the back: it moves the top's back row
    expect(visibleChange(BEFORE, "y2")).toBe(true);
  });
});
