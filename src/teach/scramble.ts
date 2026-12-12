const FACES = ["U", "D", "R", "L", "F", "B"];
const SUFFIX = ["", "'", "2"];

/** Random face turns, never the same face twice in a row. */
export function randomScramble(length = 20, rand: () => number = Math.random): string {
  const out: string[] = [];
  let last = "";
  while (out.length < length) {
    const f = FACES[Math.floor(rand() * 6)];
    if (f === last) continue;
    last = f;
    out.push(f + SUFFIX[Math.floor(rand() * 3)]);
  }
  return out.join(" ");
}

/** Small seeded random generator so tests are repeatable. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
