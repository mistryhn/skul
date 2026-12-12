// Draws a pretend camera picture of a cube, as a phone over your shoulder would
// see it: the top and the front, in perspective, with a bit of noise. Used by
// the tests, and by the browser test's fake camera.

import { FACES, STICKERS, type Face, type State } from "../cube/model";
import type { Rgb } from "./color";
import type { Frame, Pt } from "./detect";

type Vec = [number, number, number];

export interface SynthView {
  width?: number;
  height?: number;
  yaw?: number; // degrees the cube is turned about the vertical
  roll?: number; // degrees the cube leans left/right
  tilt?: number; // degrees the cube's top tips toward the camera
  pitch?: number; // camera height above the cube, degrees (over the shoulder ≈ 35)
  dist?: number; // camera distance, in cubies
  focal?: number; // pixels
  shift?: Pt; // where the cube sits in the picture, pixels from the centre
  noise?: number; // ± per channel
  seed?: number;
  busy?: boolean; // clutter in the background
  light?: number; // overall brightness, 1 = normal
  tint?: Rgb; // colour of the room's light, e.g. [1, 0.8, 0.55] for a warm bulb
  empty?: boolean; // no cube at all (background only)
}

export const SYNTH_COLORS: Record<string, Rgb> = {
  W: [238, 238, 232],
  Y: [250, 212, 30],
  G: [10, 158, 76],
  B: [12, 72, 178],
  R: [190, 22, 50],
  O: [255, 105, 10],
};

const FACE_NORMAL: Record<Face, Vec> = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };

const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec): Vec => mul(a, 1 / Math.hypot(...a));

function rotate(p: Vec, yaw: number, roll: number, tilt: number): Vec {
  const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
  let [x, y, z] = [p[0] * cy + p[2] * sy, p[1], -p[0] * sy + p[2] * cy]; // about y
  const [cr, sr] = [Math.cos(roll), Math.sin(roll)];
  [x, y] = [x * cr - y * sr, x * sr + y * cr]; // about z
  const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
  [y, z] = [y * ct - z * st, y * st + z * ct]; // about x (top toward the camera)
  return [x, y, z];
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fillPoly(frame: Frame, pts: Pt[], color: Rgb, noise: number, rand: () => number) {
  const { data, width: w, height: h } = frame;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs)));
  const x1 = Math.min(w - 1, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const y1 = Math.min(h - 1, Math.ceil(Math.max(...ys)));
  // convex polygon: inside when on the same side of every edge
  const sign = Math.sign((pts[1][0] - pts[0][0]) * (pts[2][1] - pts[0][1]) - (pts[1][1] - pts[0][1]) * (pts[2][0] - pts[0][0]));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      let inside = true;
      for (let k = 0; k < pts.length && inside; k++) {
        const [ax, ay] = pts[k];
        const [bx, by] = pts[(k + 1) % pts.length];
        if (sign * ((bx - ax) * (y + 0.5 - ay) - (by - ay) * (x + 0.5 - ax)) < 0) inside = false;
      }
      if (!inside) continue;
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) data[i + c] = color[c] + (rand() * 2 - 1) * noise;
      data[i + 3] = 255;
    }
}

/**
 * Picture of `state` (yellow on top, green toward you, as the lesson holds it).
 * Returns the frame and where each visible face's 9 sticker centres landed.
 */
export function renderCube(state: State, view: SynthView = {}): { frame: Frame; truth: Partial<Record<Face, Pt[]>> } {
  const w = view.width ?? 400;
  const h = view.height ?? 300;
  const rad = Math.PI / 180;
  const pitch = (view.pitch ?? 35) * rad;
  const dist = view.dist ?? 11;
  const f = view.focal ?? 420;
  const [sx, sy] = view.shift ?? [0, 0];
  const noise = view.noise ?? 6;
  const tint = view.tint ?? [1, 1, 1];
  const lit = (c: Rgb): Rgb => c.map((v, k) => v * (view.light ?? 1) * tint[k]) as Rgb; // everything the room's light falls on
  const rand = rng(view.seed ?? 1);
  const turn = (p: Vec) => rotate(p, (view.yaw ?? 0) * rad, (view.roll ?? 0) * rad, (view.tilt ?? 0) * rad);

  const cam: Vec = [0, dist * Math.sin(pitch), dist * Math.cos(pitch)];
  const fwd = norm(mul(cam, -1));
  const right = norm(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  const project = (p: Vec): Pt => {
    const q = sub(p, cam);
    const z = dot(q, fwd);
    return [w / 2 + sx + (f * dot(q, right)) / z, h / 2 + sy - (f * dot(q, up)) / z];
  };

  const frame: Frame = { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
  // background: soft gradient, optionally with clutter
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const g = 150 + (60 * y) / h;
      const bg = lit([g, g - 12, g - 30]);
      for (let c = 0; c < 3; c++) frame.data[i + c] = bg[c] + (rand() * 2 - 1) * noise;
      frame.data[i + 3] = 255;
    }
  if (view.busy)
    for (let k = 0; k < 25; k++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const r = 4 + rand() * 18;
      const c: Rgb = [rand() * 255, rand() * 255, rand() * 255];
      const pts: Pt[] = Array.from({ length: 6 }, (_, j) => [cx + r * Math.cos(j + rand()), cy + r * Math.sin(j + rand())] as Pt);
      fillPoly(frame, pts, lit(c), noise, rand);
    }

  const truth: Partial<Record<Face, Pt[]>> = {};
  const tangents = (n: Vec): [Vec, Vec] => {
    const axes: Vec[] = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
    const [a, b] = axes.filter((v) => dot(v, n) === 0);
    return [a, b];
  };
  const quad = (c: Vec, n: Vec, half: number): Pt[] => {
    const [a, b] = tangents(n);
    return [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([p, q]) => project(turn(add(c, add(mul(a, p * half), mul(b, q * half))))));
  };

  // far faces first
  const order = (view.empty ? [] : FACES).map((face) => ({ face, centre: turn(mul(FACE_NORMAL[face], 1.5)) }))
    .filter(({ face, centre }) => dot(turn(FACE_NORMAL[face]), sub(cam, centre)) > 0)
    .sort((a, b) => Math.hypot(...sub(b.centre, cam)) - Math.hypot(...sub(a.centre, cam)));
  for (const { face } of order) {
    const n = FACE_NORMAL[face];
    const shade = face === "U" ? 1 : face === "F" ? 0.9 : 0.8;
    fillPoly(frame, quad(mul(n, 1.5), n, 1.5), lit([22, 22, 24]), Math.max(4, noise), rand);
    const pts: Pt[] = [];
    STICKERS.forEach((s, i) => {
      if (s.face !== face) return;
      const c = add(s.pos as Vec, mul(n, 0.5));
      const col = lit(SYNTH_COLORS[state[i]].map((v) => v * shade) as Rgb);
      fillPoly(frame, quad(c, n, 0.42), col, noise, rand);
      pts.push(project(turn(c)));
    });
    truth[face] = pts;
  }
  return { frame, truth };
}

/** Draw a rendered frame into a canvas (browser only). */
export function paint(canvas: HTMLCanvasElement, frame: Frame) {
  canvas.width = frame.width;
  canvas.height = frame.height;
  canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(frame.data), frame.width, frame.height), 0, 0);
}
