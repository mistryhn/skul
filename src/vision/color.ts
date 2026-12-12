import type { Color } from "../cube/model";

export type Lab = [number, number, number];
export type Rgb = [number, number, number];

const lin = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);

/** sRGB (0-255) to CIE Lab (D65). Lab spreads colours the way eyes see them. */
export function rgbToLab([r, g, b]: Rgb): Lab {
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

/** Colour distance. Lightness counts half: shadows and glare change it most. */
export function deltaE(a: Lab, b: Lab): number {
  const dl = (a[0] - b[0]) * 0.5;
  return Math.hypot(dl, a[1] - b[1], a[2] - b[2]);
}

/** Typical sticker colours, only used to name the four side centres. */
export const ANCHORS: Record<Color, Rgb> = {
  W: [235, 235, 235],
  Y: [250, 210, 20],
  G: [0, 155, 72],
  B: [0, 70, 173],
  R: [183, 18, 52],
  O: [255, 100, 0],
};

export const DISPLAY: Record<Color, string> = {
  W: "#f4f4f4",
  Y: "#ffd500",
  G: "#009b48",
  B: "#0046ad",
  R: "#b71234",
  O: "#ff5800",
};
