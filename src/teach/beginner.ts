// Beginner (layer-by-layer) method, yellow centre on top the whole time.
// Given any cube state it produces the next teachable step: a short move
// sequence plus what the teacher says. solve() strings the steps together.

import {
  CORNERS,
  EDGES,
  STICKERS,
  applyAlg,
  center,
  findPiece,
  homePos,
  isSolved,
  moveSticker,
  parseAlg,
  pieceColors,
  repeatAlg,
  samePos,
  stickerOk,
  turns,
  type Color,
  type Piece,
  type State,
} from "../cube/model";
import { faceMoves, searchTracked } from "../cube/search";
import { COLOR_TEXT, oblique, tx, type Text } from "../i18n";

export type StageId = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Step {
  stage: StageId;
  alg: string; // every move of the step, set-up turns included
  setup: string; // the set-up turns at the start of alg ("" if none), shown apart from the pattern
  say: Text;
}

export const STAGES: Record<StageId, { title: Text; intro: Text }> = {
  1: {
    title: tx("White cross", "सफ़ेद क्रॉस"),
    intro: tx(
      "First we make a white cross on the bottom. We start with a daisy: four white edges around the yellow centre on top.",
      "पहले हम नीचे सफ़ेद क्रॉस बनाएँगे। शुरुआत डेज़ी से: ऊपर पीले सेंटर के चारों ओर चार सफ़ेद एज।",
    ),
  },
  2: {
    title: tx("White corners", "सफ़ेद कॉर्नर"),
    intro: tx(
      "Now the white corners. One move pattern does all the work: R U R' U'. Right up, top left, right down, top right.",
      "अब सफ़ेद कॉर्नर। सारा काम एक ही पैटर्न करता है: R U R' U'। दायाँ ऊपर, ऊपर वाली परत बाएँ, दायाँ नीचे, ऊपर वाली परत दाएँ।",
    ),
  },
  3: {
    title: tx("Middle layer", "बीच की परत"),
    intro: tx(
      "The bottom two layers come next. We slide each middle edge into place from the top.",
      "अब नीचे की दो परतें पूरी करेंगे। बीच के हर एज को ऊपर से उसकी जगह में सरकाएँगे।",
    ),
  },
  4: {
    title: tx("Yellow cross", "पीला क्रॉस"),
    intro: tx("Now the top. First a yellow cross with one pattern: F R U R' U' F'.", "अब ऊपर की बारी। पहले एक पैटर्न से पीला क्रॉस: F R U R' U' F'।"),
  },
  5: {
    title: tx("Yellow edges", "पीले एज"),
    intro: tx(
      "Now we make the yellow edges match the side centres, using R U R' U R U2 R'.",
      "अब पीले एज को साइड के सेंटर से मिलाएँगे, R U R' U R U2 R' से।",
    ),
  },
  6: {
    title: tx("Yellow corners in place", "पीले कॉर्नर अपनी जगह"),
    intro: tx(
      "Next we move each yellow corner to its own spot. Don't worry about the twist yet.",
      "अब हर पीले कॉर्नर को उसकी सही जगह पर ले जाएँगे। अभी उसके घुमाव की चिंता मत कीजिए।",
    ),
  },
  7: {
    title: tx("Twist the yellow corners", "पीले कॉर्नर घुमाइए"),
    intro: tx(
      "Last stage! We twist each yellow corner with R' D' R D. The bottom will look messy in the middle of this. That's normal, keep going.",
      "आख़िरी स्टेज! हर पीले कॉर्नर को R' D' R D से घुमाएँगे। बीच में नीचे का हिस्सा बिखरा दिखेगा। यह सामान्य है, चलते रहिए।",
    ),
  },
};

export const RIGHT_INSERT = "U R U' R' U' F' U F";
export const LEFT_INSERT = "U' L' U L U F U' F'";
export const SEXY = "R U R' U'";
export const YELLOW_CROSS = "F R U R' U' F'";
export const SUNE = "R U R' U R U2 R'";
export const CORNER_CYCLE = "U R U' L' U R' U' L";
export const TWIST = "R' D' R D";

const name = (c: Color) => COLOR_TEXT[c];
const layer = (list: Piece[], y: number) => list.filter((p) => p.pos[1] === y);
const piecesOk = (s: State, list: Piece[]) => list.every((p) => p.stickers.every((i) => stickerOk(s, i)));

const D_EDGES = layer(EDGES, -1);
const D_CORNERS = layer(CORNERS, -1);
const E_EDGES = layer(EDGES, 0);
const U_EDGES = layer(EDGES, 1);
const U_CORNERS = layer(CORNERS, 1);
const U_EDGE_STICKERS = [1, 3, 5, 7];
const UFR: [number, number, number] = [1, 1, 1];
const DFR: [number, number, number] = [1, -1, 1];

const uSticker = (p: Piece) => p.stickers.find((i) => STICKERS[i].face === "U")!;

// ---- stage checks ----

const crossDone = (s: State) => piecesOk(s, D_EDGES);
const firstLayerDone = (s: State) => crossDone(s) && piecesOk(s, D_CORNERS);
const twoLayersDone = (s: State) => firstLayerDone(s) && piecesOk(s, E_EDGES);
const yellowCrossDone = (s: State) => twoLayersDone(s) && U_EDGES.every((p) => stickerOk(s, uSticker(p)));
const yellowEdgesDone = (s: State) => twoLayersDone(s) && piecesOk(s, U_EDGES);
const cornersPlaced = (s: State) =>
  yellowEdgesDone(s) &&
  U_CORNERS.every((p) => {
    const want = p.stickers.map((i) => center(s, STICKERS[i].face)).sort().join("");
    return pieceColors(s, p).sort().join("") === want;
  });

const DONE: ((s: State) => boolean)[] = [crossDone, firstLayerDone, twoLayersDone, yellowCrossDone, yellowEdgesDone, cornersPlaced];

/** First stage that is not finished yet (8 = solved). */
export function currentStage(s: State): StageId | 8 {
  if (isSolved(s)) return 8;
  const i = DONE.findIndex((done) => !done(s));
  return (i === -1 ? 7 : i + 1) as StageId;
}

export function checkHold(s: State): Text | null {
  if (center(s, "U") !== "Y" || center(s, "D") !== "W")
    return tx(
      "Hold the cube with the yellow centre on top and the white centre at the bottom.",
      "क्यूब ऐसे पकड़िए कि पीला सेंटर ऊपर और सफ़ेद सेंटर नीचे हो।",
    );
  return null;
}

// ---- helpers ----

/** Smallest k (0..3) of whole-cube y turns that makes test() true. */
function findY(s: State, test: (s2: State) => boolean): number {
  for (let k = 0; k < 4; k++) if (test(applyAlg(s, turns("y", k)))) return k;
  throw new Error("no y rotation fits");
}

function findU(s: State, test: (s2: State) => boolean): number {
  for (let k = 0; k < 4; k++) if (test(applyAlg(s, turns("U", k)))) return k;
  throw new Error("no U turn fits");
}

// Keep set-up turns and the pattern apart (no merging) so the moves match what the teacher says.
const join = (...parts: string[]) => parts.filter(Boolean).join(" ");

/** Words for set-up turns like "y U2" before a pattern (each part ends with a space). */
function setupText(s: State, setup: string): Text {
  const tokens = setup ? parseAlg(setup) : [];
  const y = tokens.find((t) => t[0] === "y");
  const u = tokens.find((t) => t[0] === "U");
  const out = tx("", "");
  if (y) {
    const c = name(center(applyAlg(s, y), "F"));
    out.en += `Turn the whole cube so the ${c.en} centre faces you. `;
    out.hi += `पूरे क्यूब को घुमाइए ताकि ${c.hi} सेंटर आपकी तरफ़ हो। `;
  }
  if (u) {
    out.en += `Turn the top (${u}). `;
    out.hi += `ऊपर की परत घुमाइए (${u})। `;
  }
  return out;
}

const turnCubeText = (s: State, k: number): Text => setupText(s, turns("y", k));

// ---- stage 1: daisy, then white cross ----

const DAISY_MOVES = faceMoves("UDFRL"); // no B turns: awkward for beginners

function whiteEdgeStickers(s: State): number[] {
  return EDGES.flatMap((p) => p.stickers.filter((i) => s[i] === "W"));
}

const petalCount = (stickers: number[]) => stickers.filter((i) => U_EDGE_STICKERS.includes(i)).length;

function otherSticker(i: number): number {
  return EDGES.find((p) => p.stickers.includes(i))!.stickers.find((j) => j !== i)!;
}

function planCross(s: State): Step {
  const white = whiteEdgeStickers(s);
  const petals = white.filter((i) => U_EDGE_STICKERS.includes(i));
  const placed = D_EDGES.filter((p) => p.stickers.every((i) => stickerOk(s, i))).length;

  if (petals.length > 0 && petals.length + placed === 4) {
    // Daisy is ready: turn the top until a petal's side colour matches the
    // centre under it, then turn that face twice.
    let best: { k: number; petal: number; face: string } | null = null;
    for (const p of petals) {
      for (let k = 0; k < 4; k++) {
        const sideNow = trackIndex(otherSticker(p), turns("U", k));
        const face = STICKERS[sideNow].face;
        if (s[otherSticker(p)] === center(s, face) && (!best || k < best.k)) best = { k, petal: p, face };
      }
    }
    if (!best) throw new Error("daisy petal cannot be placed");
    const c = name(s[otherSticker(best.petal)]);
    const setup = turns("U", best.k);
    const alg = join(setup, best.face + "2");
    const say =
      best.k === 0
        ? tx(
            `The white–${c.en} edge is above the ${c.en} centre. Turn that side twice: ${best.face}2.`,
            `सफ़ेद–${c.hi} एज ${oblique(c.hi)} सेंटर के ऊपर है। उस साइड को दो बार घुमाइए: ${best.face}2।`,
          )
        : tx(
            `Turn the top until the white–${c.en} edge sits above the ${c.en} centre, then turn that side twice.`,
            `ऊपर की परत तब तक घुमाइए जब तक सफ़ेद–${c.hi} एज ${oblique(c.hi)} सेंटर के ऊपर न आ जाए, फिर उस साइड को दो बार घुमाइए।`,
          );
    return { stage: 1, alg, setup, say };
  }

  // Build the daisy: one more white edge up around the yellow centre, white facing up.
  const target = petals.length + 1;
  const path = searchTracked(white, DAISY_MOVES, (t) => petalCount(t) >= target, 7);
  if (!path) throw new Error("daisy search failed");
  const alg = path.join(" ");
  const after = applyAlg(s, alg);
  const newPetal = U_EDGE_STICKERS.find((i) => after[i] === "W" && !petals.some((p) => trackIndex(p, alg) === i));
  const c = newPetal !== undefined ? name(after[otherSticker(newPetal)]) : null;
  const say = c
    ? tx(
        `Bring the white–${c.en} edge up next to the yellow centre, white side facing up.`,
        `सफ़ेद–${oblique(c.hi)} एज को ऊपर पीले सेंटर के पास लाइए, सफ़ेद रंग ऊपर की ओर।`,
      )
    : tx(
        "Bring another white edge up next to the yellow centre, white side facing up.",
        "एक और सफ़ेद एज को ऊपर पीले सेंटर के पास लाइए, सफ़ेद रंग ऊपर की ओर।",
      );
  return { stage: 1, alg, setup: "", say };
}

/** Where sticker i ends up after an alg. */
function trackIndex(i: number, alg: string): number {
  return parseAlg(alg).reduce((j, m) => moveSticker(j, m), i);
}

// ---- stage 2: white corners ----

function planCorners(s: State): Step {
  const top = layer(CORNERS, 1).find((p) => pieceColors(s, p).includes("W"));
  if (top) {
    const cols = pieceColors(s, top);
    const others = cols.filter((c) => c !== "W");
    const k = findY(s, (s2) => samePos(homePos(s2, cols), DFR));
    const s2 = applyAlg(s, turns("y", k));
    const m = findU(s2, (s3) => samePos(findPiece(s3, cols).pos, UFR));
    const s3 = applyAlg(s2, turns("U", m));
    let n = 1;
    while (n <= 5 && !piecesOk(applyAlg(s3, repeatAlg(SEXY, n)), [CORNERS.find((p) => samePos(p.pos, DFR))!])) n++;
    if (n > 5) throw new Error("corner did not go in");
    const setup = join(turns("y", k), turns("U", m));
    const alg = join(setup, repeatAlg(SEXY, n));
    const [a, b] = [name(others[0]), name(others[1])];
    const turn = turnCubeText(s, k);
    const u = turns("U", m);
    const say = tx(
      `Find the white–${a.en}–${b.en} corner on top. ${turn.en}` +
        (m ? `Turn the top (${u}) until the corner is above its spot at the front-right. ` : "It's already above its spot at the front-right. ") +
        `Then repeat R U R' U' until it drops in (${n} time${n > 1 ? "s" : ""}).`,
      `ऊपर सफ़ेद–${a.hi}–${b.hi} कॉर्नर ढूँढिए। ${turn.hi}` +
        (m ? `ऊपर की परत घुमाइए (${u}) ताकि कॉर्नर सामने-दाईं जगह के ठीक ऊपर आ जाए। ` : "यह पहले से सामने-दाईं जगह के ऊपर है। ") +
        `फिर R U R' U' तब तक दोहराइए जब तक यह अपनी जगह न बैठ जाए (${n} बार)।`,
    );
    return { stage: 2, alg, setup, say };
  }
  // a white corner is stuck in the bottom layer in the wrong place or twisted
  const k = findY(s, (s2) => !piecesOk(s2, [CORNERS.find((p) => samePos(p.pos, DFR))!]));
  const turn = turnCubeText(s, k);
  return {
    stage: 2,
    alg: join(turns("y", k), SEXY),
    setup: turns("y", k),
    say: tx(
      `A white corner is stuck at the bottom. ${turn.en}It's now at the front-right. Do R U R' U' once to bring it up to the top.`,
      `एक सफ़ेद कॉर्नर नीचे फँसा है। ${turn.hi}अब वह सामने-दाईं ओर है। उसे ऊपर लाने के लिए एक बार R U R' U' कीजिए।`,
    ),
  };
}

// ---- stage 3: middle layer ----

function planMiddle(s: State): Step {
  const yellow = center(s, "U");
  const top = U_EDGES.find((p) => !pieceColors(s, p).includes(yellow));
  if (top) {
    const topColor = s[uSticker(top)];
    const sideColor = pieceColors(s, top).find((_, idx) => top.stickers[idx] !== uSticker(top))!;
    const k = findY(s, (s2) => center(s2, "F") === sideColor);
    const s2 = applyAlg(s, turns("y", k));
    const m = findU(s2, (s3) => samePos(findPiece(s3, [sideColor, topColor]).pos, [0, 1, 1]));
    const s3 = applyAlg(s2, turns("U", m));
    const right = topColor === center(s3, "R");
    const insert = right ? RIGHT_INSERT : LEFT_INSERT;
    const setup = join(turns("y", k), turns("U", m));
    const alg = join(setup, insert);
    const [sc, tc] = [name(sideColor), name(topColor)];
    const turn = turnCubeText(s, k);
    const u = turns("U", m);
    const say = tx(
      `Find the ${sc.en}–${tc.en} edge on top. ${turn.en}` +
        (m ? `Turn the top (${u}) so its ${sc.en} side sits above the ${sc.en} centre. ` : "") +
        `Its top colour is ${tc.en}, so it goes to the ${right ? "right" : "left"}: ${insert}.`,
      `ऊपर ${sc.hi}–${tc.hi} एज ढूँढिए। ${turn.hi}` +
        (m ? `ऊपर की परत घुमाइए (${u}) ताकि उसका ${sc.hi} हिस्सा ${oblique(sc.hi)} सेंटर के ऊपर आ जाए। ` : "") +
        `इसका ऊपर वाला रंग ${tc.hi} है, इसलिए यह ${right ? "दाईं" : "बाईं"} ओर जाएगा: ${insert}।`,
    );
    return { stage: 3, alg, setup, say };
  }
  const FR_SLOT = E_EDGES.find((p) => samePos(p.pos, [1, 0, 1]))!;
  const k = findY(s, (s2) => !piecesOk(s2, [FR_SLOT]));
  const turn = turnCubeText(s, k);
  return {
    stage: 3,
    alg: join(turns("y", k), RIGHT_INSERT),
    setup: turns("y", k),
    say: tx(
      `An edge is stuck in the middle layer in the wrong spot. ${turn.en}It's now at the front-right. Do the right-insert moves once to pop it out to the top.`,
      `बीच की परत में एक एज ग़लत जगह फँसा है। ${turn.hi}अब वह सामने-दाईं ओर है। उसे ऊपर निकालने के लिए दाईं ओर वाली चालें एक बार कीजिए।`,
    ),
  };
}

// ---- stages 4-6: last-layer patterns found by a tiny search ----

const U_TURNS = ["", "U", "U2", "U'"];
const Y_TURNS = ["", "y", "y2", "y'"];

/** Find the first step of the shortest way to finish using one pattern (with set-up turns). */
function llStep(
  s: State,
  prefixes: string[],
  pattern: string,
  finals: string[],
  done: (s: State) => boolean,
  maxReps = 3,
): { alg: string; reps: number; prefix: string; final: string } {
  for (const f of finals) if (f && done(applyAlg(s, f))) return { alg: f, reps: 0, prefix: "", final: f };
  let level: { s: State; first: string | null }[] = [{ s, first: null }];
  for (let depth = 1; depth <= maxReps; depth++) {
    const next: typeof level = [];
    for (const node of level) {
      for (const p of prefixes) {
        const s1 = applyAlg(node.s, join(p, pattern));
        const first = node.first ?? p;
        for (const f of finals) {
          if (done(applyAlg(s1, f))) {
            const final = depth === 1 ? f : "";
            return { alg: join(first, pattern, final), reps: depth, prefix: first, final };
          }
        }
        next.push({ s: s1, first });
      }
    }
    level = next;
  }
  throw new Error(`no ${pattern} sequence found`);
}

function yellowShape(s: State): Text {
  const up = U_EDGE_STICKERS.filter((i) => s[i] === center(s, "U"));
  if (up.length === 0) return tx("a yellow dot", "पीला बिंदु");
  if (up.length === 2) {
    const line = (up.includes(1) && up.includes(7)) || (up.includes(3) && up.includes(5));
    return line ? tx("a yellow line", "पीली लाइन") : tx("a yellow L", "पीला L");
  }
  return tx("a yellow cross", "पीला क्रॉस");
}

function planYellowCross(s: State): Step {
  const { alg, prefix } = llStep(s, U_TURNS, YELLOW_CROSS, [""], yellowCrossDone);
  const [shape, pre] = [yellowShape(s), setupText(s, prefix)];
  return {
    stage: 4,
    alg,
    setup: prefix,
    say: tx(`On top you have ${shape.en}. ${pre.en}Do F R U R' U' F'.`, `ऊपर ${shape.hi} है। ${pre.hi}F R U R' U' F' कीजिए।`),
  };
}

function planYellowEdges(s: State): Step {
  const { alg, reps, prefix, final } = llStep(
    s,
    Y_TURNS.flatMap((y) => U_TURNS.map((u) => join(y, u))),
    SUNE,
    U_TURNS,
    yellowEdgesDone,
  );
  if (reps === 0)
    return {
      stage: 5,
      alg,
      setup: "",
      say: tx(
        `Turn the top (${alg}) so all four yellow edges match their side centres.`,
        `ऊपर की परत घुमाइए (${alg}) ताकि चारों पीले एज अपने साइड सेंटर से मिल जाएँ।`,
      ),
    };
  const pre = setupText(s, prefix);
  const then = final
    ? tx(` Then turn the top (${final}) so the edges match their centres.`, ` फिर ऊपर की परत घुमाइए (${final}) ताकि एज अपने सेंटर से मिल जाएँ।`)
    : tx(" Watch how the top edges swap.", " देखिए ऊपर के एज कैसे अदला-बदली करते हैं।");
  return {
    stage: 5,
    alg,
    setup: prefix,
    say: tx(`${pre.en}Do R U R' U R U2 R'.${then.en}`, `${pre.hi}R U R' U R U2 R' कीजिए।${then.hi}`),
  };
}

function planCornerPlaces(s: State): Step {
  const { alg, prefix } = llStep(s, Y_TURNS, CORNER_CYCLE, [""], cornersPlaced);
  const pre = setupText(s, prefix);
  const turn = prefix
    ? tx(
        `${pre.en}Now a corner that's already in its spot is at the front-right-top. `,
        `${pre.hi}अब जो कॉर्नर पहले से सही जगह पर है, वह सामने-दाएँ-ऊपर है। `,
      )
    : tx("", "");
  return {
    stage: 6,
    alg,
    setup: prefix,
    say: tx(
      `${turn.en}Do U R U' L' U R' U' L to move the other yellow corners around.`,
      `${turn.hi}बाक़ी पीले कॉर्नर घुमाने के लिए U R U' L' U R' U' L कीजिए।`,
    ),
  };
}

// ---- stage 7: twist the yellow corners (planned as a whole, the bottom is messy in between) ----

const cornerUp = (s: State, p: Piece) => s[uSticker(p)] === center(s, "U");

function planTwists(s: State): Step[] {
  const steps: Step[] = [];
  let cur = s;
  const UFR_CORNER = U_CORNERS.find((p) => samePos(p.pos, UFR))!;
  if (U_CORNERS.some((p) => !cornerUp(cur, p))) {
    let prefix = turns("y", findY(cur, (s2) => !cornerUp(s2, UFR_CORNER)));
    let first = true;
    for (;;) {
      const s2 = applyAlg(cur, prefix);
      let n = 1;
      while (n <= 6 && !cornerUp(applyAlg(s2, repeatAlg(TWIST, n)), UFR_CORNER)) n++;
      const alg = join(prefix, repeatAlg(TWIST, n));
      const say = first
        ? tx(
            `${prefix ? "Turn the whole cube so a yellow corner that isn't facing up is at the front-right-top. " : ""}` +
              `Repeat R' D' R D until its yellow faces up (${n} times). Don't turn the whole cube again until the end!`,
            `${prefix ? "पूरे क्यूब को घुमाइए ताकि ऐसा पीला कॉर्नर जिसका पीला रंग ऊपर नहीं है, सामने-दाएँ-ऊपर आ जाए। " : ""}` +
              `R' D' R D तब तक दोहराइए जब तक उसका पीला रंग ऊपर न आ जाए (${n} बार)। अब आख़िर तक पूरा क्यूब मत घुमाइए!`,
          )
        : tx(
            `${prefix ? `Turn only the top (${prefix}) to bring the next twisted corner to the front-right-top. ` : ""}` +
              `Repeat R' D' R D until its yellow faces up (${n} times).`,
            `${prefix ? `सिर्फ़ ऊपर की परत घुमाइए (${prefix}) ताकि अगला मुड़ा हुआ कॉर्नर सामने-दाएँ-ऊपर आ जाए। ` : ""}` +
              `R' D' R D तब तक दोहराइए जब तक उसका पीला रंग ऊपर न आ जाए (${n} बार)।`,
          );
      steps.push({ stage: 7, alg, setup: prefix, say });
      cur = applyAlg(cur, alg);
      first = false;
      if (U_CORNERS.every((p) => cornerUp(cur, p))) break;
      prefix = turns("U", findU(cur, (s3) => !cornerUp(s3, UFR_CORNER)));
    }
  }
  if (!isSolved(cur)) {
    const m = findU(cur, isSolved);
    steps.push({
      stage: 7,
      alg: turns("U", m),
      setup: "",
      say: tx("Turn the top to line everything up. That's it!", "ऊपर की परत घुमाकर सब कुछ मिला दीजिए। बस, हो गया!"),
    });
  }
  return steps;
}

// ---- public ----

export function planNext(s: State): Step[] {
  const hold = checkHold(s);
  if (hold) throw new Error(hold.en);
  switch (currentStage(s)) {
    case 1:
      return [planCross(s)];
    case 2:
      return [planCorners(s)];
    case 3:
      return [planMiddle(s)];
    case 4:
      return [planYellowCross(s)];
    case 5:
      return [planYellowEdges(s)];
    case 6:
      return [planCornerPlaces(s)];
    case 7:
      return planTwists(s);
    case 8:
      return [];
  }
}

/** All steps from this state to solved. */
export function solve(s: State): Step[] {
  const steps: Step[] = [];
  let cur = s;
  for (let guard = 0; !isSolved(cur); guard++) {
    if (guard > 80) throw new Error("solver did not finish");
    for (const step of planNext(cur)) {
      steps.push(step);
      cur = applyAlg(cur, step.alg);
    }
  }
  return steps;
}
