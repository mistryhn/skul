// Checks that 54 scanned/entered colours form a real, solvable cube.
// A single misread sticker almost always breaks one of these rules.

import {
  CORNERS,
  COLORS,
  EDGES,
  FACES,
  STICKERS,
  center,
  faceOfColor,
  type Color,
  type Face,
  type Piece,
  type State,
} from "./model";
import { COLOR_TEXT, oblique, tx, type Text } from "../i18n";

type Vec = [number, number, number];

const NORMAL: Record<Face, Vec> = {
  U: [0, 1, 0],
  R: [1, 0, 0],
  F: [0, 0, 1],
  D: [0, -1, 0],
  L: [-1, 0, 0],
  B: [0, 0, -1],
};
const OPPOSITE: Record<Face, Face> = { U: "D", D: "U", R: "L", L: "R", F: "B", B: "F" };

const det = (a: Vec, b: Vec, c: Vec) =>
  a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);

const isUD = (f: Face) => f === "U" || f === "D";
const isFB = (f: Face) => f === "F" || f === "B";

/** Order 3 items (with normals) as: U/D one first, then clockwise (det = -1). */
function cornerOrder<T>(items: { n: Vec; v: T }[]): T[] {
  const first = items.find((it) => it.n[1] !== 0)!;
  const [a, b] = items.filter((it) => it !== first);
  return det(first.n, a.n, b.n) === -1 ? [first.v, a.v, b.v] : [first.v, b.v, a.v];
}

function parity(perm: number[]): number {
  const seen = new Array(perm.length).fill(false);
  let p = 0;
  for (let i = 0; i < perm.length; i++) {
    if (seen[i]) continue;
    let len = 0;
    for (let j = i; !seen[j]; j = perm[j]) {
      seen[j] = true;
      len++;
    }
    p += len - 1;
  }
  return p % 2;
}

const posKey = (v: Vec) => v.map(String).join(",");

export interface Validation {
  ok: boolean;
  problems: Text[];
}

export function validate(s: State): Validation {
  const problems: Text[] = [];

  for (const c of COLORS) {
    const n = s.filter((x) => x === c).length;
    if (n !== 9)
      problems.push(tx(`There are ${n} ${COLOR_TEXT[c].en} stickers (should be 9).`, `${oblique(COLOR_TEXT[c].hi)} स्टिकर ${n} हैं (9 होने चाहिए)।`));
  }
  const centers = FACES.map((f) => center(s, f));
  if (new Set(centers).size !== 6) problems.push(tx("Two centres have the same colour.", "दो सेंटर का रंग एक जैसा है।"));
  if (problems.length) return { ok: false, problems };

  const faceOf = (c: Color) => faceOfColor(s, c);
  const name = (cs: Color[]) => ({
    en: cs.map((c) => COLOR_TEXT[c].en).join("-"),
    hi: cs.map((c) => COLOR_TEXT[c].hi).join("-"),
  });

  // ---- edges ----
  const edgeHome: number[] = [];
  let flips = 0;
  const seenEdges = new Set<string>();
  for (const p of EDGES) {
    const cols = p.stickers.map((i) => s[i]);
    const faces = cols.map(faceOf);
    if (faces[0] === faces[1] || OPPOSITE[faces[0]] === faces[1]) {
      problems.push(
        tx(`An edge shows ${name(cols).en}, which no real edge has.`, `एक एज पर ${name(cols).hi} दिख रहा है, ऐसा कोई असली एज नहीं होता।`),
      );
      continue;
    }
    const home = posKey(add(NORMAL[faces[0]], NORMAL[faces[1]]));
    if (seenEdges.has(home)) problems.push(tx(`The ${name(cols).en} edge appears twice.`, `${name(cols).hi} एज दो बार आया है।`));
    seenEdges.add(home);
    edgeHome.push(EDGES.findIndex((e) => posKey(e.pos) === home));
    // orientation
    const primarySticker = primaryEdgeSticker(p);
    const pieceFaces = faces;
    const primaryColorIdx = pieceFaces.findIndex(isUD) >= 0 ? pieceFaces.findIndex(isUD) : pieceFaces.findIndex(isFB);
    if (p.stickers[primaryColorIdx] !== primarySticker) flips++;
  }

  // ---- corners ----
  const cornerHome: number[] = [];
  let twists = 0;
  const seenCorners = new Set<string>();
  for (const p of CORNERS) {
    const cols = p.stickers.map((i) => s[i]);
    const faces = cols.map(faceOf);
    const axes = new Set(faces.map((f) => (isUD(f) ? "y" : isFB(f) ? "z" : "x")));
    if (axes.size !== 3) {
      problems.push(
        tx(`A corner shows ${name(cols).en}, which no real corner has.`, `एक कॉर्नर पर ${name(cols).hi} दिख रहा है, ऐसा कोई असली कॉर्नर नहीं होता।`),
      );
      continue;
    }
    const homeV = add(add(NORMAL[faces[0]], NORMAL[faces[1]]), NORMAL[faces[2]]);
    const home = posKey(homeV);
    if (seenCorners.has(home)) problems.push(tx(`The ${name(cols).en} corner appears twice.`, `${name(cols).hi} कॉर्नर दो बार आया है।`));
    seenCorners.add(home);
    cornerHome.push(CORNERS.findIndex((c) => posKey(c.pos) === home));

    const posOrder = cornerOrder(p.stickers.map((i) => ({ n: STICKERS[i].normal as Vec, v: s[i] })));
    const homeOrder = cornerOrder(cols.map((c) => ({ n: NORMAL[faceOf(c)], v: c })));
    const t = posOrder.indexOf(homeOrder[0]);
    const rotated = [posOrder[t], posOrder[(t + 1) % 3], posOrder[(t + 2) % 3]];
    if (rotated.join("") !== homeOrder.join("")) {
      problems.push(
        tx(
          `The ${name(cols).en} corner has its colours in an impossible order.`,
          `${oblique(name(cols).hi)} कॉर्नर के रंग ऐसे क्रम में हैं जो हो ही नहीं सकता।`,
        ),
      );
      continue;
    }
    twists += t;
  }

  if (problems.length) return { ok: false, problems };
  if (twists % 3 !== 0)
    problems.push(
      tx(
        "One corner looks twisted. A sticker on a corner was probably misread.",
        "एक कॉर्नर मुड़ा हुआ लगता है। शायद किसी कॉर्नर का स्टिकर ग़लत पढ़ा गया।",
      ),
    );
  if (flips % 2 !== 0)
    problems.push(
      tx("One edge looks flipped. A sticker on an edge was probably misread.", "एक एज उल्टा लगता है। शायद किसी एज का स्टिकर ग़लत पढ़ा गया।"),
    );
  if (parity(edgeHome) !== parity(cornerHome))
    problems.push(tx("Two pieces look swapped. Two stickers were probably misread.", "दो पीस आपस में बदले हुए लगते हैं। शायद दो स्टिकर ग़लत पढ़े गए।"));
  return { ok: problems.length === 0, problems };
}

function add(a: Vec, b: Vec): Vec {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function primaryEdgeSticker(p: Piece): number {
  const ud = p.stickers.find((i) => STICKERS[i].normal[1] !== 0);
  if (ud !== undefined) return ud;
  return p.stickers.find((i) => STICKERS[i].normal[2] !== 0)!;
}
