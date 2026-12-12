// Small iterative-deepening searches over face turns.
// Used for the daisy (bring white edges up) and for spotting a learner's
// small mistake (which 1-3 turns turn their cube into the expected one).

import { applyMove, moveSticker, type State } from "./model";

const AXIS: Record<string, number> = { U: 0, D: 0, R: 1, L: 1, F: 2, B: 2 };
const ORDER: Record<string, number> = { U: 0, D: 1, R: 2, L: 3, F: 4, B: 5 };

export const faceMoves = (faces: string) => faces.split("").flatMap((f) => [f, f + "'", f + "2"]);

/** Skip turning the same face twice, and only try opposite faces in one order. */
function allowed(move: string, last: string | null): boolean {
  if (!last) return true;
  const a = move[0];
  const b = last[0];
  if (a === b) return false;
  if (AXIS[a] === AXIS[b] && ORDER[a] < ORDER[b]) return false;
  return true;
}

/** Track a few sticker positions; fast because a move is just a lookup per sticker. */
export function searchTracked(
  start: number[],
  moves: string[],
  goal: (tracked: number[]) => boolean,
  maxDepth: number,
): string[] | null {
  const path: string[] = [];
  const dfs = (cur: number[], depth: number): boolean => {
    if (depth === 0) return goal(cur);
    const last = path.length ? path[path.length - 1] : null;
    for (const m of moves) {
      if (!allowed(m, last)) continue;
      path.push(m);
      if (dfs(cur.map((i) => moveSticker(i, m)), depth - 1)) return true;
      path.pop();
    }
    return false;
  };
  for (let d = 0; d <= maxDepth; d++) if (dfs(start, d)) return path;
  return null;
}

/** Same idea on the whole 54-sticker state (only for very short searches). */
export function searchState(
  start: State,
  moves: string[],
  goal: (s: State) => boolean,
  maxDepth: number,
): string[] | null {
  const path: string[] = [];
  const dfs = (cur: State, depth: number): boolean => {
    if (depth === 0) return goal(cur);
    const last = path.length ? path[path.length - 1] : null;
    for (const m of moves) {
      if (!allowed(m, last)) continue;
      path.push(m);
      if (dfs(applyMove(cur, m), depth - 1)) return true;
      path.pop();
    }
    return false;
  };
  for (let d = 0; d <= maxDepth; d++) if (dfs(start, d)) return path;
  return null;
}
