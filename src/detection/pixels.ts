// Lecture directe des pixels, pour la page et le diagnostic
import type { Img, Rect } from "./types.ts";

type Pixels = Img["data"];

const light = (D: Pixels, i: number) => 0.3 * D[i] + 0.59 * D[i + 1] + 0.11 * D[i + 2];

/** Passe l'image en noir et blanc, sur place. */
export function toGray(D: Pixels) {
  for (let i = 0; i < D.length; i += 4) {
    D[i] = D[i + 1] = D[i + 2] = light(D, i);
  }
}

/** Le scan a-t-il été fait en niveaux de gris ? Un pixel sur cent suffit pour le savoir. */
export function isGray(D: Pixels) {
  let g = 0,
    n = 0;
  for (let i = 0; i < D.length; i += 404) {
    n++;
    if (D[i] === D[i + 1] && D[i] === D[i + 2]) {
      g++;
    }
  }
  return g > n * 0.98;
}

/** Clarté moyenne, écart et rouge-bleu le long du côté v (haut, droite, bas, gauche), à la distance d du bord. */
export function profile({ data: D, width: W, height: H }: Img, b: Rect, v: number, d: number) {
  const C = Math.cos(b.a),
    S = Math.sin(b.a),
    A = v % 2 ? b.w / 2 : b.h / 2,
    B = v % 2 ? b.h / 2 : b.w / 2,
    g = v === 0 || v === 3 ? -1 : 1;
  let n = 0,
    r = 0,
    e = 0,
    z = 0;
  for (let i = 0; i < 160; i++) {
    const t = ((i / 159) * 2 - 1) * B * 0.94,
      u = g * (A + d),
      X = v % 2 ? u : t,
      Y = v % 2 ? t : u,
      x = Math.round(b.cx + X * C - Y * S),
      y = Math.round(b.cy + X * S + Y * C);
    if (x < 0 || y < 0 || x >= W || y >= H) {
      continue;
    }
    const p = 4 * (y * W + x),
      l = light(D, p);
    n++;
    r += D[p] - D[p + 2];
    e += l;
    z += l * l;
  }
  return n < 20
    ? null
    : [Math.round(e / n), Math.round(Math.sqrt(Math.max(0, z / n - (e / n) ** 2))), Math.round(r / n)];
}
