// Reads the 9 sticker colours from a video frame inside the on-screen guide grid.

import { ANCHORS, deltaE, rgbToLab, type Lab, type Rgb } from "./color";
import type { Color } from "../cube/model";

export interface GridBox {
  x: number;
  y: number;
  size: number;
}

/** The guide square: centred, half of the shorter side. */
export function gridBox(w: number, h: number): GridBox {
  const size = Math.round(Math.min(w, h) * 0.5);
  return { x: Math.round((w - size) / 2), y: Math.round((h - size) / 2), size };
}

function median(values: number[]): number {
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)];
}

/** Median colour of a small square in the middle of each of the 9 cells (glare-tolerant). */
export function sampleGrid(data: Uint8ClampedArray, w: number, box: GridBox): { lab: Lab[]; rgb: Rgb[] } {
  const cell = box.size / 3;
  const half = Math.max(2, Math.round(cell * 0.2));
  const lab: Lab[] = [];
  const rgb: Rgb[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const cx = Math.round(box.x + cell * (c + 0.5));
      const cy = Math.round(box.y + cell * (r + 0.5));
      const R: number[] = [];
      const G: number[] = [];
      const B: number[] = [];
      for (let y = cy - half; y <= cy + half; y += 2) {
        for (let x = cx - half; x <= cx + half; x += 2) {
          const i = (y * w + x) * 4;
          R.push(data[i]);
          G.push(data[i + 1]);
          B.push(data[i + 2]);
        }
      }
      const px: Rgb = [median(R), median(G), median(B)];
      rgb.push(px);
      lab.push(rgbToLab(px));
    }
  }
  return { lab, rgb };
}

/** Largest change of any of the 9 readings between two frames. */
export function maxChange(a: Lab[], b: Lab[]): number {
  return Math.max(...a.map((v, i) => deltaE(v, b[i])));
}

export function meanChange(a: Lab[], b: Lab[]): number {
  return a.reduce((sum, v, i) => sum + deltaE(v, b[i]), 0) / a.length;
}

/** Closest typical cube colour (only a rough guess, before calibration). */
export function roughColor(lab: Lab): Color {
  let best: Color = "W";
  for (const c of Object.keys(ANCHORS) as Color[])
    if (deltaE(lab, rgbToLab(ANCHORS[c])) < deltaE(lab, rgbToLab(ANCHORS[best]))) best = c;
  return best;
}

/** Index i of the image grid -> same sticker on a face seen upside down. */
export const turn180 = (face: Lab[]) => face.map((_, i) => face[8 - i]);
