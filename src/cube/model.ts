// 3x3 cube as 54 stickers. Face order and sticker numbering follow the
// common "Kociemba facelet" layout: U R F D L B, each face read row by row
// as you look straight at it (U with B at the top, D with F at the top,
// side faces with U at the top).

export type Color = "W" | "Y" | "G" | "B" | "R" | "O";
export type Face = "U" | "R" | "F" | "D" | "L" | "B";
export type State = readonly Color[];

export const FACES: Face[] = ["U", "R", "F", "D", "L", "B"];
export const COLORS: Color[] = ["W", "Y", "G", "B", "R", "O"];
export const COLOR_NAMES: Record<Color, string> = {
  W: "white",
  Y: "yellow",
  G: "green",
  B: "blue",
  R: "red",
  O: "orange",
};

type Vec = [number, number, number];

export interface Sticker {
  face: Face;
  pos: Vec; // cubie position, each coordinate -1, 0 or 1 (x = R, y = U, z = F)
  normal: Vec; // direction the sticker faces
}

const FACE_NORMAL: Record<Face, Vec> = {
  U: [0, 1, 0],
  R: [1, 0, 0],
  F: [0, 0, 1],
  D: [0, -1, 0],
  L: [-1, 0, 0],
  B: [0, 0, -1],
};

function stickerPos(face: Face, r: number, c: number): Vec {
  switch (face) {
    case "U":
      return [c - 1, 1, r - 1];
    case "D":
      return [c - 1, -1, 1 - r];
    case "F":
      return [c - 1, 1 - r, 1];
    case "B":
      return [1 - c, 1 - r, -1];
    case "R":
      return [1, 1 - r, 1 - c];
    case "L":
      return [-1, 1 - r, c - 1];
  }
}

export const STICKERS: Sticker[] = FACES.flatMap((face) =>
  Array.from({ length: 9 }, (_, i) => ({
    face,
    pos: stickerPos(face, Math.floor(i / 3), i % 3),
    normal: FACE_NORMAL[face],
  })),
);

const key = (pos: Vec, normal: Vec) => `${pos.map(String)}|${normal.map(String)}`;
const STICKER_BY_KEY = new Map(STICKERS.map((s, i) => [key(s.pos, s.normal), i]));

export const faceIndex = (face: Face) => FACES.indexOf(face);
export const centerIndex = (face: Face) => faceIndex(face) * 9 + 4;
export const center = (s: State, face: Face) => s[centerIndex(face)];

// Quarter turns, clockwise as you look at that face.
type Rot = (v: Vec) => Vec;
const QUARTER: Record<string, { rot: Rot; inLayer: (p: Vec) => boolean }> = {
  R: { rot: ([x, y, z]) => [x, z, -y], inLayer: (p) => p[0] === 1 },
  L: { rot: ([x, y, z]) => [x, -z, y], inLayer: (p) => p[0] === -1 },
  U: { rot: ([x, y, z]) => [-z, y, x], inLayer: (p) => p[1] === 1 },
  D: { rot: ([x, y, z]) => [z, y, -x], inLayer: (p) => p[1] === -1 },
  F: { rot: ([x, y, z]) => [y, -x, z], inLayer: (p) => p[2] === 1 },
  B: { rot: ([x, y, z]) => [-y, x, z], inLayer: (p) => p[2] === -1 },
  // whole-cube rotations
  x: { rot: ([x, y, z]) => [x, z, -y], inLayer: () => true },
  y: { rot: ([x, y, z]) => [-z, y, x], inLayer: () => true },
  z: { rot: ([x, y, z]) => [y, -x, z], inLayer: () => true },
};

// A move is stored as "to": the sticker at index i moves to index to[i].
type Perm = number[];

function quarterPerm(letter: string): Perm {
  const { rot, inLayer } = QUARTER[letter];
  return STICKERS.map((s, i) => {
    if (!inLayer(s.pos)) return i;
    const j = STICKER_BY_KEY.get(key(rot(s.pos), rot(s.normal)));
    if (j === undefined) throw new Error(`bad rotation for ${letter}`);
    return j;
  });
}

const compose = (a: Perm, b: Perm): Perm => a.map((j) => b[j]); // a then b

export const MOVE_TOKEN = /^([URFDLBxyz])(2'?|')?$/;
const PERMS = new Map<string, Perm>();
for (const letter of Object.keys(QUARTER)) {
  const q = quarterPerm(letter);
  const h = compose(q, q);
  PERMS.set(letter, q);
  PERMS.set(letter + "2", h);
  PERMS.set(letter + "'", compose(h, q));
}

export function parseAlg(alg: string): string[] {
  const tokens = alg.trim().split(/\s+/).filter(Boolean);
  return tokens.map((t) => {
    const m = MOVE_TOKEN.exec(t);
    if (!m) throw new Error(`Unknown move "${t}"`);
    return m[2] === "2'" ? m[1] + "2" : t;
  });
}

export function applyMove(s: State, move: string): Color[] {
  const perm = PERMS.get(move);
  if (!perm) throw new Error(`Unknown move "${move}"`);
  const next = new Array<Color>(54);
  for (let i = 0; i < 54; i++) next[perm[i]] = s[i];
  return next;
}

export function applyAlg(s: State, alg: string): Color[] {
  let cur = s.slice() as Color[];
  for (const m of parseAlg(alg)) cur = applyMove(cur, m);
  return cur;
}

/** Where sticker i ends up after a move (for fast tracking of a few stickers). */
export function moveSticker(i: number, move: string): number {
  return PERMS.get(move)![i];
}

const invertToken = (t: string) =>
  t.endsWith("2") ? t : t.endsWith("'") ? t.slice(0, -1) : t + "'";

export function invertAlg(alg: string): string {
  return parseAlg(alg).reverse().map(invertToken).join(" ");
}

/** Merge neighbouring turns of the same face: "U U" -> "U2", "U U'" -> "". */
export function simplifyAlg(alg: string): string {
  const out: { letter: string; q: number }[] = [];
  for (const t of parseAlg(alg)) {
    const q = t.endsWith("2") ? 2 : t.endsWith("'") ? 3 : 1;
    const last = out[out.length - 1];
    if (last && last.letter === t[0]) {
      last.q = (last.q + q) % 4;
      if (last.q === 0) out.pop();
    } else out.push({ letter: t[0], q });
  }
  return out.map(({ letter, q }) => letter + ["", "", "2", "'"][q]).join(" ");
}

export const repeatAlg = (alg: string, n: number) => Array(n).fill(alg).join(" ");

/** "U" turned k times (0..3) as a short token, e.g. 3 -> "U'". */
export const turns = (letter: string, k: number) => ["", letter, letter + "2", letter + "'"][((k % 4) + 4) % 4];

export const algLength = (alg: string) => (alg.trim() ? parseAlg(alg).length : 0);

export function solvedState(scheme: Record<Face, Color>): Color[] {
  return STICKERS.map((s) => scheme[s.face]);
}

/** Yellow on top, green in front: the standard colour scheme held the way the lesson asks. */
export const LESSON_SCHEME: Record<Face, Color> = { U: "Y", D: "W", F: "G", B: "B", R: "O", L: "R" };

export const stickerOk = (s: State, i: number) => s[i] === center(s, STICKERS[i].face);

export function isSolved(s: State): boolean {
  for (let i = 0; i < 54; i++) if (!stickerOk(s, i)) return false;
  return true;
}

export const sameState = (a: State, b: State) => a.every((c, i) => c === b[i]);

// ---- pieces ----

export interface Piece {
  pos: Vec;
  stickers: number[]; // sticker indices of this cubie position
}

function groupPieces(nonZero: number): Piece[] {
  const byPos = new Map<string, Piece>();
  STICKERS.forEach((s, i) => {
    if (s.pos.filter((v) => v !== 0).length !== nonZero) return;
    const k = s.pos.map(String).join(",");
    if (!byPos.has(k)) byPos.set(k, { pos: s.pos, stickers: [] });
    byPos.get(k)!.stickers.push(i);
  });
  return [...byPos.values()];
}

export const EDGES = groupPieces(2);
export const CORNERS = groupPieces(3);

export const pieceColors = (s: State, p: Piece) => p.stickers.map((i) => s[i]);

/** Find the edge or corner whose stickers have exactly these colours. */
export function findPiece(s: State, colors: Color[]): Piece {
  const list = colors.length === 2 ? EDGES : CORNERS;
  const want = [...colors].sort().join("");
  const found = list.find((p) => pieceColors(s, p).sort().join("") === want);
  if (!found) throw new Error(`No piece with colours ${colors.join("")}`);
  return found;
}

/** Face whose centre currently has this colour. */
export function faceOfColor(s: State, color: Color): Face {
  const f = FACES.find((face) => center(s, face) === color);
  if (!f) throw new Error(`No centre is ${color}`);
  return f;
}

export const samePos = (a: Vec, b: Vec) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** Cubie position that belongs between the centres with these colours. */
export function homePos(s: State, colors: Color[]): Vec {
  const v: Vec = [0, 0, 0];
  for (const c of colors) {
    const n = FACE_NORMAL[faceOfColor(s, c)];
    v[0] += n[0];
    v[1] += n[1];
    v[2] += n[2];
  }
  return v;
}

export const stickerOnFace = (p: Piece, face: Face) => p.stickers.find((i) => STICKERS[i].face === face);

export function faceStickers(s: State, face: Face): Color[] {
  const start = faceIndex(face) * 9;
  return s.slice(start, start + 9) as Color[];
}
