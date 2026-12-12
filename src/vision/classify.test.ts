import { describe, expect, it } from "vitest";
import { LESSON_SCHEME, applyAlg, faceStickers, FACES, solvedState, type Color } from "../cube/model";
import { randomScramble, seeded } from "../teach/scramble";
import { ANCHORS, rgbToLab, type Lab, type Rgb } from "./color";
import { classifyCube, compareFace } from "./classify";

// Fake camera: real sticker colours under a warm, dimmer light with noise.
function camera(c: Color, rand: () => number, light: Rgb = [0.85, 0.75, 0.6]): Lab {
  const rgb = ANCHORS[c].map((v, i) => Math.max(0, Math.min(255, v * light[i] + (rand() - 0.5) * 24))) as Rgb;
  return rgbToLab(rgb);
}

const rotateFace = (face: Color[]) => face.map((_, i) => face[(2 - (i % 3)) * 3 + Math.floor(i / 3)]);

describe("colour classification", () => {
  it("reads 200 scrambled cubes exactly under warm light", () => {
    const rand = seeded(3);
    for (let n = 0; n < 200; n++) {
      const state = applyAlg(solvedState(LESSON_SCHEME), randomScramble(25, rand));
      const samples = FACES.map((f) => faceStickers(state, f).map((c) => camera(c, rand)));
      expect(classifyCube(samples).state).toEqual(state);
    }
  });

  it("fixes a top face shown to the camera turned round", () => {
    const rand = seeded(5);
    const state = applyAlg(solvedState(LESSON_SCHEME), "R U F' L2 D B' R' U2 F D'");
    const faces = FACES.map((f) => faceStickers(state, f));
    faces[0] = rotateFace(rotateFace(faces[0])); // U shown upside down
    const samples = faces.map((face) => face.map((c) => camera(c, rand)));
    expect(classifyCube(samples).state).toEqual(state);
  });

  it("checks a single face, even in different light", () => {
    const rand = seeded(9);
    const state = applyAlg(solvedState(LESSON_SCHEME), "R U F' L2 D B'");
    const { refs } = classifyCube(FACES.map((f) => faceStickers(state, f).map((c) => camera(c, rand))));
    const front = faceStickers(state, "F");
    const brighter: Rgb = [1, 0.95, 0.85];
    const good = compareFace(front.map((c) => camera(c, rand, brighter)), refs, front);
    expect(good.ok).toBe(true);

    const changed = front.slice();
    changed[0] = changed[0] === "R" ? "B" : "R";
    const bad = compareFace(changed.map((c) => camera(c, rand, brighter)), refs, front);
    expect(bad.ok).toBe(false);
    expect(bad.wrong).toEqual([0]);
  });
});
