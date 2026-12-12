// Draws on the canvas that sits over the camera picture: the grids the camera
// found (while scanning) and the move's arrows (while teaching).

import { DISPLAY } from "../vision/color";
import type { FaceGrid, Pt } from "../vision/detect";
import type { ArPlan } from "./overlay";

/** Maps a point in the small detection frame to the canvas (the video is shown "contain"). */
export interface Mapper {
  ctx: CanvasRenderingContext2D;
  at: (p: Pt) => Pt;
  k: number; // frame pixels -> screen pixels
}

export function prepare(canvas: HTMLCanvasElement, video: HTMLVideoElement, frameWidth: number): Mapper | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;
  const s = Math.min(cw / vw, ch / vh);
  const ox = (cw - vw * s) / 2;
  const oy = (ch - vh * s) / 2;
  const k = (s * vw) / frameWidth;
  return { ctx, k, at: ([x, y]) => [ox + x * k, oy + y * k] };
}

/** Thin outlines of the stickers the camera found. */
export function paintGrids(m: Mapper, grids: FaceGrid[]) {
  const { ctx, at } = m;
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 4;
  for (const g of grids)
    for (const [cx, cy] of g.cells) {
      const corner = (a: number, b: number) => at([cx + a * 0.42 * g.u[0] + b * 0.42 * g.v[0], cy + a * 0.42 * g.u[1] + b * 0.42 * g.v[1]]);
      ctx.beginPath();
      ctx.moveTo(...corner(-1, -1));
      ctx.lineTo(...corner(1, -1));
      ctx.lineTo(...corner(1, 1));
      ctx.lineTo(...corner(-1, 1));
      ctx.closePath();
      ctx.stroke();
    }
  ctx.shadowBlur = 0;
}

/**
 * The move's arrows, in the turning side's colour, outlined so they show on any
 * sticker. A whole-cube turn is black with a white edge (no side is black).
 */
export function paintPlan(m: Mapper, plan: ArPlan, unit: number) {
  const { ctx, at } = m;
  const w = Math.max(6, unit * m.k * 0.2); // line width follows the sticker size on screen
  const fill = plan.color ? DISPLAY[plan.color] : "#111";
  const edge = plan.color ? "#111" : "#fff";
  for (const shape of plan.shapes) {
    const pts = shape.points.map(at);
    const [ex, ey] = pts[pts.length - 1];
    const [px, py] = pts[pts.length - 2];
    const len = Math.hypot(ex - px, ey - py) || 1;
    const dx = (ex - px) / len;
    const dy = (ey - py) / len;
    const head = w * 2.2;
    const base: Pt = [ex - dx * head, ey - dy * head];
    const tip: Pt[] = [
      [ex + dx * w * 0.4, ey + dy * w * 0.4],
      [base[0] - dy * head * 0.75, base[1] + dx * head * 0.75],
      [base[0] + dy * head * 0.75, base[1] - dx * head * 0.75],
    ];
    const line = () => {
      ctx.beginPath();
      ctx.moveTo(...pts[0]);
      for (const p of pts.slice(1, -1)) ctx.lineTo(...p);
      ctx.lineTo(...base);
    };
    const arrowhead = () => {
      ctx.beginPath();
      ctx.moveTo(...tip[0]);
      ctx.lineTo(...tip[1]);
      ctx.lineTo(...tip[2]);
      ctx.closePath();
    };
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // white halo, outline, then the colour
    for (const [color, width] of [
      ["rgba(255,255,255,0.95)", w + 10],
      [edge, w + 5],
      [fill, w],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      line();
      ctx.stroke();
    }
    arrowhead();
    ctx.lineWidth = 8;
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = edge;
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  const first = plan.shapes[0];
  if (!first) return;
  const [bx, by] = at(first.points[first.points.length - 1]);
  const label = plan.double ? "×2" : plan.whole ? "whole cube" : "";
  if (!label) return;
  ctx.font = `700 ${Math.round(Math.max(14, w * 1.4))}px system-ui, sans-serif`;
  const tw = ctx.measureText(label).width;
  const r = Math.max(16, w * 1.5);
  const x = bx + r * 1.2;
  const y = by - r * 1.2;
  ctx.fillStyle = "#111";
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x - tw / 2 - 10, y - r * 0.8, tw + 20, r * 1.6, r * 0.8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x, y + 1);
}
