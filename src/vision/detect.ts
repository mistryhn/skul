// Finds the cube's faces in a camera frame, the way a person spots them: a
// 3×3 grid of coloured squares. On a stickered cube every sticker is ringed by
// black plastic, so each sticker is its own bright blob. We find square-ish
// blobs, then look for nine of them sitting on a regular grid.
//
// Works on a small frame (about 400 px wide) so it can run ~12 times a second.

import { rgbToLab, type Lab, type Rgb } from "./color";

export type Pt = [number, number];

export interface Frame {
  data: Uint8ClampedArray; // RGBA, like ImageData
  width: number;
  height: number;
}

export interface FaceGrid {
  origin: Pt; // centre of the middle sticker
  u: Pt; // one sticker to the right (image coordinates)
  v: Pt; // one sticker down: row 0 is the face's top (for the top face, its back row)
  cells: Pt[]; // the 9 sticker centres, row by row
  labs: Lab[]; // colour read at each cell
  rgb: Rgb[];
  matched: number; // how many of the 9 stickers were found as blobs (7-9)
}

// ---- 1. which pixels could be sticker (not dark plastic) ----

let LUT: Uint8Array | null = null;
const lutIndex = (r: number, g: number, b: number) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

function stickerLut(): Uint8Array {
  if (LUT) return LUT;
  LUT = new Uint8Array(32768);
  for (let r = 0; r < 32; r++)
    for (let g = 0; g < 32; g++)
      for (let b = 0; b < 32; b++) {
        const [L, A, B] = rgbToLab([r * 8 + 4, g * 8 + 4, b * 8 + 4]);
        const chroma = Math.hypot(A, B);
        // bright (white stickers) or clearly coloured (blue is dark but very coloured)
        LUT[(r << 10) | (g << 5) | b] = L > 40 || (chroma > 20 && L > 15) ? 1 : 0;
      }
  return LUT;
}

// ---- 2. square-ish blobs ----

interface Blob {
  x: number;
  y: number;
  area: number;
  cxx: number; // covariance, for its size along any direction
  cyy: number;
  cxy: number;
}

/**
 * The blob's shape in grid units: a sticker of this grid spans about 0.85 of a
 * step along u and along v, with edges running along the grid. Worked out from
 * its covariance seen in (u, v) coordinates, so slanted faces still pass.
 */
function shapeInGrid(b: Blob, u: Pt, v: Pt): { a: number; b: number; skew: number } {
  const det = u[0] * v[1] - u[1] * v[0];
  // inverse of [u v]
  const i00 = v[1] / det;
  const i01 = -v[0] / det;
  const i10 = -u[1] / det;
  const i11 = u[0] / det;
  const c00 = i00 * i00 * b.cxx + 2 * i00 * i01 * b.cxy + i01 * i01 * b.cyy;
  const c11 = i10 * i10 * b.cxx + 2 * i10 * i11 * b.cxy + i11 * i11 * b.cyy;
  const c01 = i00 * i10 * b.cxx + (i00 * i11 + i01 * i10) * b.cxy + i01 * i11 * b.cyy;
  return { a: Math.sqrt(12 * c00), b: Math.sqrt(12 * c11), skew: c01 / Math.sqrt(c00 * c11) };
}

/** Sized and lined up like a sticker of this grid (rules out grids made from two faces). */
const fitsGrid = (blob: Blob, u: Pt, v: Pt) => {
  const { a, b, skew } = shapeInGrid(blob, u, v);
  return a > 0.55 && a < 1.08 && b > 0.55 && b < 1.08 && Math.abs(skew) < 0.35;
};

function findBlobs(frame: Frame): Blob[] {
  const { data, width: w, height: h } = frame;
  const lut = stickerLut();
  const mask = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) mask[i] = lut[lutIndex(data[p], data[p + 1], data[p + 2])];

  const minArea = Math.max(30, w * h * 0.0004);
  const maxArea = w * h * 0.05;
  const blobs: Blob[] = [];
  const stack = new Int32Array(w * h);
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] !== 1) continue;
    // flood fill this component, collecting its moments
    let top = 0;
    stack[top++] = start;
    mask[start] = 2;
    let n = 0;
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    let touchesEdge = false;
    while (top > 0) {
      const i = stack[--top];
      const x = i % w;
      const y = (i - x) / w;
      n++;
      sx += x;
      sy += y;
      sxx += x * x;
      syy += y * y;
      sxy += x * y;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touchesEdge = true;
      if (x > 0 && mask[i - 1] === 1) (mask[i - 1] = 2), (stack[top++] = i - 1);
      if (x < w - 1 && mask[i + 1] === 1) (mask[i + 1] = 2), (stack[top++] = i + 1);
      if (y > 0 && mask[i - w] === 1) (mask[i - w] = 2), (stack[top++] = i - w);
      if (y < h - 1 && mask[i + w] === 1) (mask[i + w] = 2), (stack[top++] = i + w);
    }
    if (touchesEdge || n < minArea || n > maxArea) continue;
    const mx = sx / n;
    const my = sy / n;
    const cxx = sxx / n - mx * mx;
    const cyy = syy / n - my * my;
    const cxy = sxy / n - mx * my;
    const det = cxx * cyy - cxy * cxy;
    if (det <= 0) continue;
    // A filled parallelogram of area A has sqrt(det(covariance)) = A / 12 exactly;
    // ragged or hollow shapes spread more than their area suggests.
    const fill = (12 * Math.sqrt(det)) / n;
    const tr = cxx + cyy;
    const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
    const stretch = (tr / 2 + disc) / Math.max(1e-6, tr / 2 - disc);
    if (fill < 0.8 || fill > 1.35 || stretch > 9) continue;
    blobs.push({ x: mx, y: my, area: n, cxx, cyy, cxy });
  }
  return blobs;
}

// ---- 3. nine blobs on a grid ----

const OFFSETS: Pt[] = [-1, 0, 1].flatMap((b) => [-1, 0, 1].map((a) => [a, b] as Pt)); // (column, row)

interface Hit {
  score: number;
  err: number;
  ids: (number | -1)[]; // blob per offset, -1 when missing
  u: Pt;
  v: Pt;
}

function nearest(blobs: Blob[], used: Uint8Array, x: number, y: number, tol: number): number {
  let best = -1;
  let bestD = tol * tol;
  for (let k = 0; k < blobs.length; k++) {
    if (used[k]) continue;
    const dx = blobs[k].x - x;
    const dy = blobs[k].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  }
  return best;
}

function bestGridAround(blobs: Blob[], used: Uint8Array, i: number): Hit | null {
  const c = blobs[i];
  const size = Math.sqrt(c.area);
  const near = blobs
    .map((b, k) => ({ k, d: Math.hypot(b.x - c.x, b.y - c.y), ratio: b.area / c.area }))
    .filter((o) => o.k !== i && !used[o.k] && o.ratio > 0.33 && o.ratio < 3 && o.d < size * 3.5)
    .sort((a, b) => a.d - b.d)
    .slice(0, 7);
  let best: Hit | null = null;
  for (let p = 0; p < near.length; p++)
    for (let q = p + 1; q < near.length; q++) {
      const u: Pt = [blobs[near[p].k].x - c.x, blobs[near[p].k].y - c.y];
      const v: Pt = [blobs[near[q].k].x - c.x, blobs[near[q].k].y - c.y];
      const lu = Math.hypot(...u);
      const lv = Math.hypot(...v);
      if (Math.abs(u[0] * v[1] - u[1] * v[0]) < 0.45 * lu * lv) continue; // too close to parallel
      if (lu / lv > 3 || lv / lu > 3) continue;
      if (!fitsGrid(c, u, v)) continue;
      const tol = 0.3 * Math.min(lu, lv);
      const ids: (number | -1)[] = [];
      let score = 0;
      let err = 0;
      for (const [a, b] of OFFSETS) {
        if (a === 0 && b === 0) {
          ids.push(i);
          score++;
          continue;
        }
        const x = c.x + a * u[0] + b * v[0];
        const y = c.y + a * u[1] + b * v[1];
        let k = nearest(blobs, used, x, y, tol);
        if (k >= 0 && !fitsGrid(blobs[k], u, v)) k = -1;
        ids.push(k);
        if (k >= 0) {
          score++;
          err += Math.hypot(blobs[k].x - x, blobs[k].y - y) / tol;
        }
      }
      if (score < 7) continue;
      if (!best || score > best.score || (score === best.score && err < best.err)) best = { score, err, ids, u, v };
    }
  return best;
}

/** Least-squares fit of p = origin + a·u + b·v over the matched stickers. */
function fitGrid(blobs: Blob[], hit: Hit): { origin: Pt; u: Pt; v: Pt } {
  const rows: { a: number; b: number; x: number; y: number }[] = [];
  hit.ids.forEach((k, j) => {
    if (k >= 0) rows.push({ a: OFFSETS[j][0], b: OFFSETS[j][1], x: blobs[k].x, y: blobs[k].y });
  });
  // normal equations for unknowns [o, u, v] (same matrix for x and y)
  const M = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const rx = [0, 0, 0];
  const ry = [0, 0, 0];
  for (const { a, b, x, y } of rows) {
    const d = [1, a, b];
    for (let r = 0; r < 3; r++) {
      for (let s = 0; s < 3; s++) M[r][s] += d[r] * d[s];
      rx[r] += d[r] * x;
      ry[r] += d[r] * y;
    }
  }
  const sx = solve3(M, rx);
  const sy = solve3(M, ry);
  if (!sx || !sy) return { origin: [blobs[hit.ids[4] as number].x, blobs[hit.ids[4] as number].y], u: hit.u, v: hit.v };
  return { origin: [sx[0], sy[0]], u: [sx[1], sy[1]], v: [sx[2], sy[2]] };
}

function solve3(M: number[][], r: number[]): number[] | null {
  const det = (m: number[][]) =>
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(M);
  if (Math.abs(D) < 1e-9) return null;
  return [0, 1, 2].map((col) => det(M.map((row, i) => row.map((v, j) => (j === col ? r[i] : v)))) / D);
}

/** Make u point right and v point down, so cell 0 is the face's top-left as you see it. */
function canonical(u: Pt, v: Pt): { u: Pt; v: Pt } {
  const options: Pt[] = [u, [-u[0], -u[1]], v, [-v[0], -v[1]]];
  const across = options.reduce((best, w) => (w[0] / Math.hypot(...w) > best[0] / Math.hypot(...best) ? w : best));
  const fromU = across === options[0] || across === options[1];
  let down = fromU ? v : u;
  if (down[1] < 0) down = [-down[0], -down[1]];
  return { u: across, v: down };
}

// ---- 4. read the colours ----

function median(values: number[]): number {
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)];
}

/** Median colour in a small square around each point (shrugs off glare and edges). */
export function sampleAt(frame: Frame, points: Pt[], half: number): { labs: Lab[]; rgb: Rgb[] } {
  const { data, width: w, height: h } = frame;
  const labs: Lab[] = [];
  const rgb: Rgb[] = [];
  const r = Math.max(1, Math.round(half));
  for (const [px, py] of points) {
    const R: number[] = [];
    const G: number[] = [];
    const B: number[] = [];
    const cx = Math.round(px);
    const cy = Math.round(py);
    for (let y = cy - r; y <= cy + r; y++)
      for (let x = cx - r; x <= cx + r; x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const i = (y * w + x) * 4;
        R.push(data[i]);
        G.push(data[i + 1]);
        B.push(data[i + 2]);
      }
    const c: Rgb = R.length ? [median(R), median(G), median(B)] : [0, 0, 0];
    rgb.push(c);
    labs.push(rgbToLab(c));
  }
  return { labs, rgb };
}

export function cellsOf(origin: Pt, u: Pt, v: Pt): Pt[] {
  return OFFSETS.map(([a, b]) => [origin[0] + a * u[0] + b * v[0], origin[1] + a * u[1] + b * v[1]] as Pt);
}

/**
 * Up to `max` faces found in the frame.
 * Over the shoulder, the top and front together look like one tall 3-wide grid,
 * so any three rows in a row look like a face. We pick the set of grids that
 * don't share stickers and explain the most of them: that is the real faces.
 */
export function detectFaces(frame: Frame, max = 3): FaceGrid[] {
  const blobs = findBlobs(frame);
  const none = new Uint8Array(blobs.length);
  const hits: Hit[] = [];
  for (let i = 0; i < blobs.length; i++) {
    const hit = bestGridAround(blobs, none, i);
    if (hit) hits.push(hit);
  }
  hits.sort((a, b) => b.score - a.score || a.err - b.err);
  const top = hits.slice(0, 30);
  const better = (a: Hit[], b: Hit[]) => {
    const sa = a.reduce((t, h) => t + h.score, 0);
    const sb = b.reduce((t, h) => t + h.score, 0);
    return sa !== sb ? sa > sb : a.reduce((t, h) => t + h.err, 0) < b.reduce((t, h) => t + h.err, 0);
  };
  let chosen: Hit[] = [];
  const search = (from: number, picked: Hit[], taken: Set<number>) => {
    if (better(picked, chosen)) chosen = picked;
    if (picked.length === max) return;
    for (let j = from; j < top.length; j++) {
      const ids = top[j].ids.filter((k) => k >= 0);
      if (ids.some((k) => taken.has(k))) continue;
      search(j + 1, [...picked, top[j]], new Set([...taken, ...ids]));
    }
  };
  search(0, [], new Set());

  return chosen.map((hit) => {
    const fit = fitGrid(blobs, hit);
    const { u, v } = canonical(fit.u, fit.v);
    const cells = cellsOf(fit.origin, u, v);
    const half = 0.16 * Math.min(Math.hypot(...u), Math.hypot(...v));
    return { origin: fit.origin, u, v, cells, ...sampleAt(frame, cells, half), matched: hit.score };
  });
}
