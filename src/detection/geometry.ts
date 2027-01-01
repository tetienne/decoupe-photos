// Rectangles penchés : coins, écarts, rectangle couvrant une forme
import type { Range, Rect } from "./types.ts";

// Rectangle couvrant : chaque côté est placé là où au moins 15 % de sa longueur est du papier
// (une déchirure ne rogne pas le cadre, une poussière ne l'agrandit pas).
function fitAt(P: Float32Array, a: number) {
  const c = Math.cos(a),
    s = Math.sin(a),
    n = P.length / 2,
    O = 4000,
    U = new Int32Array(8000),
    V = new Int32Array(8000);
  for (let i = 0; i < n; i++) {
    const x = P[2 * i],
      y = P[2 * i + 1];
    U[Math.round(x * c + y * s) + O]++;
    V[Math.round(-x * s + y * c) + O]++;
  }
  const lim = (A: Int32Array): Range => {
    const v = A.filter((k) => k > 0).sort(),
      t = 0.15 * v[v.length >> 1];
    let i = 0,
      j = 7999;
    while (A[i] < t) {
      i++;
    }
    while (A[j] < t) {
      j--;
    }
    return [i - O - 0.5, j - O + 0.5];
  };
  const [u0, u1] = lim(U),
    [v0, v1] = lim(V),
    u = (u0 + u1) / 2,
    v = (v0 + v1) / 2;
  return { cx: u * c - v * s, cy: u * s + v * c, w: u1 - u0, h: v1 - v0, a };
}

export function fit(P: Float32Array) {
  const none = { cx: 0, cy: 0, w: Infinity, h: 1, a: 0, d: 0 };
  let best = none;
  const k = Math.floor(P.length / 2 / 40000);
  let Q = P;
  if (k > 1) {
    const n = Math.floor(P.length / 2 / k);
    Q = new Float32Array(2 * n);
    for (let i = 0; i < n; i++) {
      Q[2 * i] = P[2 * i * k];
      Q[2 * i + 1] = P[2 * i * k + 1];
    }
  }
  const go = (from: number, to: number, st: number, A: Float32Array) => {
    for (let d = from; d <= to + 1e-9; d += st) {
      const r = fitAt(A, (d * Math.PI) / 180);
      if (r.w * r.h < best.w * best.h) {
        best = { ...r, d };
      }
    }
  };
  go(-45, 44, 3, Q);
  let d = best.d;
  go(d - 3, d + 3, 0.5, Q);
  d = best.d;
  best = none;
  go(d - 0.5, d + 0.5, 0.1, P);
  return best;
}

export const coords = (px: Int32Array, W: number) => {
  const P = new Float32Array(px.length * 2);
  px.forEach((q, i) => {
    P[2 * i] = q % W;
    P[2 * i + 1] = Math.floor(q / W);
  });
  return P;
};

export const med = (v: number[]) => v.sort((p, q) => p - q)[v.length >> 1];

export const pxAt = (b: Rect, W: number, H: number, u: number, v: number) => {
  const c = Math.cos(b.a),
    s = Math.sin(b.a),
    x = Math.round(b.cx + u * c - v * s),
    y = Math.round(b.cy + u * s + v * c);
  return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
};

export const corners = (b: Rect) => {
  const c = Math.cos(b.a),
    s = Math.sin(b.a);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => [
    b.cx + ((i * b.w) / 2) * c - ((j * b.h) / 2) * s,
    b.cy + ((i * b.w) / 2) * s + ((j * b.h) / 2) * c,
  ]);
};

// plus grand écart entre les coins de deux cadres
export const gap = (p: Rect, q: Rect) => {
  const A = corners(p),
    B = corners(q);
  let m = 1e9;
  for (let r = 0; r < 4; r++) {
    m = Math.min(m, Math.max(...A.map((a, i) => Math.hypot(a[0] - B[(i + r) % 4][0], a[1] - B[(i + r) % 4][1]))));
  }
  return m;
};
