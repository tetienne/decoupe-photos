// L'image à l'intérieur du bord blanc
import { med } from "./geometry.ts";
import type { Img, Range, Rect, Side } from "./types.ts";

// Cherche l'image à l'intérieur du bord blanc : sur chaque côté, un trait droit et net parallèle au bord, avec du papier clair à l'extérieur.
// Quatre traits : on rogne. Trois traits très nets et du blanc sur le quatrième côté (ciel) : on rogne les trois, le quatrième reste tel quel, jamais deviné. Sinon null : on garde le tirage entier.
export function inner(img: Img, b: Rect) {
  const { width: W, height: H, data: D } = img,
    G = Math.PI / 180,
    m = Math.min(b.w, b.h),
    skip = Math.max(3, Math.round(m * 0.012));
  const nd = [0, 1, 2, 3].map((k) => Math.round((k % 2 ? b.w : b.h) * 0.3));
  // côtés : haut, droite, bas, gauche. Chaque ligne = luminance de l'extérieur vers l'intérieur (out : départ hors du tirage)
  const read = (k: number, a: number, [lo, hi]: Range, st: number, out = 0) => {
    const ca = Math.cos(a),
      sa = Math.sin(a),
      R: Float32Array[] = [];
    for (let t = lo; t <= hi; t += st) {
      const l = new Float32Array(nd[k] + 4);
      for (let d = 0; d < l.length; d++) {
        const u = k % 2 ? (k === 1 ? 1 : -1) * (b.w / 2 - d + out) : t,
          v = k % 2 ? t : (k === 2 ? 1 : -1) * (b.h / 2 - d + out),
          x = Math.min(W - 1, Math.max(0, Math.round(b.cx - 0.5 + u * ca - v * sa))),
          y = Math.min(H - 1, Math.max(0, Math.round(b.cy - 0.5 + u * sa + v * ca))),
          i = 4 * (y * W + x);
        l[d] = 0.3 * D[i] + 0.59 * D[i + 1] + 0.11 * D[i + 2];
      }
      R.push(l);
    }
    return R;
  };
  const step = (l: Float32Array, d: number) => (l[d - 1] + l[d - 2] + l[d - 3] - l[d + 1] - l[d + 2] - l[d + 3]) / 3,
    clip = (v: number, K: number) => Math.max(-K, Math.min(K, v));
  // marche clair→sombre moyenne à chaque profondeur, bornée à K : 1 = franche sur toute la longueur
  const prof = (R: Float32Array[], K: number) => {
    const S = new Float32Array(R[0].length);
    for (let d = skip; d < S.length - 4; d++) {
      let s = 0;
      for (const l of R) {
        s += clip(step(l, d), K);
      }
      S[d] = s / R.length / K;
    }
    return S;
  };
  // portion du côté à lire : tout sauf les bords voisins, une fois connus
  const span = (k: number, q: number, dep: number[] = []): Range => {
    const L = k % 2 ? b.h : b.w;
    if (!dep.length) {
      return [-L * q, L * q];
    }
    const p = dep[k % 2 ? 0 : 3],
      r = dep[k % 2 ? 2 : 1];
    return [-L / 2 + p + L * 0.04, L / 2 - r - L * 0.04];
  };
  let { a } = b;
  const turn = (c: number, w: number, s: number, st: number, K: number) => {
    let best = -1;
    for (let e = c - w; e <= c + w + 1e-9; e += s) {
      let z = 0;
      for (let k = 0; k < 4; k++) {
        z += Math.max(...prof(read(k, e, span(k, 0.33), st), K)) * K;
      }
      if (z > best) {
        best = z;
        a = e;
      }
    }
  };
  turn(b.a, 4 * G, 0.5 * G, 4, 20);
  turn(a, 0.4 * G, 0.1 * G, 2, 50);
  const o: number[] = [];
  for (let k = 0; k < 4; k++) {
    for (const l of read(k, a, span(k, 0.4), 4, 12)) {
      o.push(l[2], l[4]);
    }
  }
  const bg = med(o);
  let dep: number[] = [],
    sd: Side[] = [],
    P0 = 0;
  for (let pass = 0; pass < 3; pass++) {
    sd = [];
    for (let k = 0; k < 4; k++) {
      const R = read(k, a, span(k, 0.36, dep), 1.5),
        S = prof(R, 20),
        top = Math.max(...S),
        part = (n: number, j: number) => R.slice(Math.floor((j * R.length) / n), Math.floor(((j + 1) * R.length) / n));
      let hit: Side = { d: 0, p: 0, c: 0, s: 0, strong: false };
      // luminance du papier juste avant le trait, et part des lignes sans rien d'autre que du papier jusque-là
      const zone = (d: number): Range => {
        const p = med(R.map((l) => med(Array.from(l.slice(Math.max(1, d - 6), d - 1)))));
        let c = 0;
        for (const l of R) {
          let z = 0;
          for (let i = skip; i < d - 2; i++) {
            if (Math.abs(l[i] - p) > 22) {
              z++;
            }
          }
          if (z <= Math.max(1, (d - skip) * 0.3)) {
            c++;
          }
        }
        return [p, c / R.length];
      };
      // un bord d'image est rectiligne : la marche tombe à la même profondeur dans chaque tronçon ; un horizon ou un dégradé ondule
      const straight = (d: number, min: number) => {
        let c = 0,
          g = 0;
        for (let j = 0; j < 12; j++) {
          const Q = part(12, j),
            A: number[] = [];
          for (let i = -6; i <= 6; i++) {
            let s = 0;
            if (d + i > 3 && d + i < R[0].length - 3) {
              for (const l of Q) {
                s += step(l, d + i) / Q.length;
              }
            }
            A.push(s);
          }
          const e = A.reduce((x, v, i) => (v > A[x] ? i : x), 6);
          if (A[e] < min) {
            continue;
          }
          c++;
          if (Math.abs(e - 6) <= 2) {
            g++;
          }
        }
        return c >= 5 ? g / c : 0;
      };
      for (let d = skip + 1; d < S.length - 5; d++) {
        if (S[d] < S[d - 1] || S[d] < S[d + 1] || S[d] < S[d - 2] || S[d] < S[d + 2] || S[d] < 0.09) {
          continue;
        }
        const strong = S[d] > 0.4 && S[d] > top * 0.55;
        if (!strong) {
          // ciel presque blanc : marche faible mais présente sur (presque) tous les tronçons
          if (d >= nd[k] / 2 || S[d] <= 4 * med(Array.from(S.slice(skip, -4), Math.abs))) {
            continue;
          }
          let c = 0;
          for (let j = 0; j < 10; j++) {
            const Q = part(10, j);
            if (Q.reduce((s, l) => s + clip(step(l, d), 20), 0) / Q.length > 0.9) {
              c++;
            }
          }
          if (c < 9) {
            continue;
          }
        }
        const [p, c] = zone(d);
        if (p < 150 || c <= (strong ? 0.55 : 0.8) || (P0 && Math.abs(p - P0) > 22)) {
          continue;
        }
        if (d < skip + 7 && p > bg - 6 && med(R.map((l) => l[d + 3])) > p - 40) {
          continue;
        } // c'est le bord du papier, pas celui de l'image
        const F = prof(R, 60);
        let e = d;
        for (let i = d - 2; i <= d + 3; i++) {
          if (F[i] > F[e]) {
            e = i;
          }
        }
        if (straight(e, Math.min(3, S[d] * 8)) < (strong ? 0.65 : 0.8)) {
          continue;
        }
        hit = { d: e, p, c, s: S[d], strong };
        break;
      }
      if (!hit.d) {
        hit.p = med(R.flatMap((l) => Array.from(l.slice(skip, skip + Math.ceil(m * 0.03)))));
      }
      sd.push(hit);
    }
    dep = sd.map((e) => e.d);
    P0 = sd.map((e) => e.p).sort((p, q) => p - q)[1];
  }
  const f = sd.filter((e) => e.d),
    n = f.filter((e) => e.strong).length;
  if (f.length < 3 || n < 2) {
    return null;
  }
  const P = med(f.map((e) => e.p)),
    ds = f.map((e) => e.d),
    near = (t: number) => f.every((e) => Math.abs(e.p - P) <= t);
  if (!near(24)) {
    return null;
  }
  if (
    f.length < 4 &&
    (n < 3 ||
      !near(10) ||
      Math.abs((sd.find((e) => !e.d)?.p ?? P) - P) > 10 ||
      f.some((e) => e.c < 0.75 || e.s < 0.5) ||
      Math.max(...ds) > 2 * Math.min(...ds))
  ) {
    return null;
  }
  const [t, r, q, l] = dep.map((d) => d && d + 0.5),
    u = (l - r) / 2,
    v = (t - q) / 2,
    ca = Math.cos(a),
    sa = Math.sin(a);
  return { cx: b.cx + u * ca - v * sa, cy: b.cy + u * sa + v * ca, w: b.w - l - r, h: b.h - t - q, a, n: f.length };
}
