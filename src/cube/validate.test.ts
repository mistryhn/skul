import { describe, expect, it } from "vitest";
import { LESSON_SCHEME, applyAlg, solvedState, type Color } from "./model";
import { validate } from "./validate";

const scrambled = applyAlg(solvedState(LESSON_SCHEME), "R U F' L2 D B' R' U2 F D'");

describe("validate", () => {
  it("accepts a real scrambled cube", () => {
    expect(validate(scrambled)).toEqual({ ok: true, problems: [] });
  });

  it("rejects a wrong sticker count", () => {
    const s = scrambled.slice() as Color[];
    s[0] = s[0] === "W" ? "Y" : "W";
    expect(validate(s).ok).toBe(false);
  });

  it("rejects two swapped stickers (impossible edge or corner)", () => {
    const s = scrambled.slice() as Color[];
    // swap two stickers of different colours on different pieces
    const a = 0;
    const b = s.findIndex((c, i) => i !== 4 && i % 9 !== 4 && c !== s[a] && i > 9);
    [s[a], s[b]] = [s[b], s[a]];
    expect(validate(s).ok).toBe(false);
  });

  it("rejects a twisted corner", () => {
    const s = solvedState(LESSON_SCHEME);
    // URF corner stickers: U8, R0, F2 -> rotate them
    [s[8], s[9], s[20]] = [s[20], s[8], s[9]];
    const v = validate(s);
    expect(v.ok).toBe(false);
    expect(v.problems.map((p) => p.en).join(" ")).toMatch(/twisted/);
  });

  it("rejects a flipped edge", () => {
    const s = solvedState(LESSON_SCHEME);
    // UF edge stickers: U7, F1
    [s[7], s[19]] = [s[19], s[7]];
    const v = validate(s);
    expect(v.ok).toBe(false);
    expect(v.problems.map((p) => p.en).join(" ")).toMatch(/flipped/);
  });

  it("rejects two swapped edges (parity)", () => {
    const s = solvedState(LESSON_SCHEME);
    // swap UF (U7,F1) with UR (U5,R1) as whole pieces
    [s[7], s[5]] = [s[5], s[7]];
    [s[19], s[10]] = [s[10], s[19]];
    const v = validate(s);
    expect(v.ok).toBe(false);
    expect(v.problems.map((p) => p.en).join(" ")).toMatch(/swapped/);
  });
});
