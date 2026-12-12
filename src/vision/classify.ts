// Turns camera colour samples into sticker colours.
// The centre of each face calibrates for the room's lighting: every other
// sticker is matched to the nearest centre colour, and each colour must be
// used exactly 9 times, which sorts out white/yellow and red/orange mix-ups.

import { FACES, type Color } from "../cube/model";
import { validate } from "../cube/validate";
import { ANCHORS, deltaE, rgbToLab, type Lab } from "./color";

export type Refs = Record<Color, Lab>;

const SIDE_FACES = [1, 2, 4, 5]; // R F L B in FACES order
const SIDE_COLORS: Color[] = ["G", "B", "R", "O"];

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((x, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((p) => [x, ...p]));
}

/** Name the four side centres by best overall match (to old refs, or typical colours). */
export function nameSideCenters(centers: Lab[], prev?: Refs): Color[] {
  const target = (c: Color) => (prev ? prev[c] : rgbToLab(ANCHORS[c]));
  let best: Color[] = SIDE_COLORS;
  let bestCost = Infinity;
  for (const perm of permutations(SIDE_COLORS)) {
    const cost = perm.reduce((sum, c, i) => sum + deltaE(centers[i], target(c)), 0);
    if (cost < bestCost) {
      bestCost = cost;
      best = perm;
    }
  }
  return best;
}

/**
 * samples: 6 faces in U R F D L B order, 9 Lab readings each, read the way the
 * scan shows each face. The learner holds yellow on top and white at the bottom.
 */
export function classifyCube(samples: Lab[][], prev?: Refs): { state: Color[]; refs: Refs } {
  const centerColor: Color[] = new Array(6);
  centerColor[0] = "Y";
  centerColor[3] = "W";
  const sideNames = nameSideCenters(
    SIDE_FACES.map((f) => samples[f][4]),
    prev,
  );
  SIDE_FACES.forEach((f, i) => (centerColor[f] = sideNames[i]));

  const refs = {} as Refs;
  FACES.forEach((_, f) => (refs[centerColor[f]] = samples[f][4]));

  const state = new Array<Color>(54);
  const count = {} as Record<Color, number>;
  for (const c of Object.keys(refs) as Color[]) count[c] = 1;
  FACES.forEach((_, f) => (state[f * 9 + 4] = centerColor[f]));

  const pairs: { i: number; c: Color; d: number }[] = [];
  samples.forEach((face, f) =>
    face.forEach((lab, k) => {
      if (k === 4) return;
      for (const c of Object.keys(refs) as Color[]) pairs.push({ i: f * 9 + k, c, d: deltaE(lab, refs[c]) });
    }),
  );
  pairs.sort((a, b) => a.d - b.d);
  for (const { i, c } of pairs) {
    if (state[i] || count[c] >= 9) continue;
    state[i] = c;
    count[c]++;
  }
  return { state: orientUpDown(state), refs };
}

/** Rotate one face's 9 stickers clockwise k times. */
function turnFace(face: Color[], k: number): Color[] {
  let out = face;
  for (let n = 0; n < k; n++) out = out.map((_, i) => out[(2 - (i % 3)) * 3 + Math.floor(i / 3)]);
  return out;
}

/**
 * The top and bottom faces are easy to show the camera turned the wrong way.
 * If the cube doesn't check out, try the other ways round for U and D.
 */
export function orientUpDown(state: Color[]): Color[] {
  if (validate(state).ok) return state;
  for (let u = 0; u < 4; u++)
    for (let d = 0; d < 4; d++) {
      const s = state.slice();
      s.splice(0, 9, ...turnFace(state.slice(0, 9), u));
      s.splice(27, 9, ...turnFace(state.slice(27, 36), d));
      if (validate(s).ok) return s;
    }
  return state;
}

/**
 * Compare one face held up to the camera with what we expect.
 * Shifts all readings by how far the centre is off (lighting change), and is
 * a little forgiving when a reading sits between two colours.
 */
export function compareFace(samples: Lab[], refs: Refs, expected: Color[]): { ok: boolean; wrong: number[]; seen: Color[] } {
  const ref = refs[expected[4]];
  const shift = samples[4].map((v, i) => v - ref[i]);
  const adjusted = samples.map((lab) => lab.map((v, i) => v - shift[i]) as Lab);
  const colors = Object.keys(refs) as Color[];
  const seen: Color[] = [];
  const wrong: number[] = [];
  adjusted.forEach((lab, i) => {
    let nearest = colors[0];
    for (const c of colors) if (deltaE(lab, refs[c]) < deltaE(lab, refs[nearest])) nearest = c;
    seen.push(nearest);
    const dExp = deltaE(lab, refs[expected[i]]);
    if (nearest !== expected[i] && dExp > deltaE(lab, refs[nearest]) * 1.35 + 4) wrong.push(i);
  });
  return { ok: wrong.length === 0, wrong, seen };
}
