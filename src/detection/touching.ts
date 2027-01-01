// Photos qui se touchent : où les séparer
import { med, pxAt } from "./geometry.ts";
import { label, morph } from "./masks.ts";
import type { Range, Rect } from "./types.ts";

// Deux photos qui se touchent ne remplissent pas leur rectangle commun : on amincit la forme jusqu'à ce qu'elle se sépare.
export function split(px: Int32Array, W: number, H: number, f: Rect, min: number) {
  if (px.length / (f.w * f.h) > 0.93) {
    return [px];
  }
  const m = new Uint8Array(W * H);
  for (const q of px) {
    m[q] = 1;
  }
  const top = Math.round(Math.max(W, H) * 0.06);
  for (let r = 4; r <= top; r += 3) {
    const cs = label(morph(m, W, H, r, true), W, H, 1).filter((c) => c.px.length > min * 0.4);
    if (cs.length < 2) {
      continue;
    }
    return cs.map((c) => {
      const k = new Uint8Array(W * H);
      for (const q of c.px) {
        k[q] = 1;
      }
      const g = morph(k, W, H, r, false),
        o: number[] = [];
      for (const q of px) {
        if (g[q]) {
          o.push(q);
        }
      }
      return Int32Array.from(o);
    });
  }
  return [px];
}

// Coupe une forme en deux le long d'une droite u=c (ou v=c) du repère du cadre.
function cutAt(px: Int32Array, W: number, f: Rect, ax: number, c: number) {
  const C = Math.cos(f.a),
    S = Math.sin(f.a),
    o: number[][] = [[], []];
  for (const q of px) {
    const x = (q % W) - f.cx,
      y = Math.floor(q / W) - f.cy;
    o[(ax ? -x * S + y * C : x * C + y * S) < c ? 0 : 1].push(q);
  }
  return o.map((v) => Int32Array.from(v));
}

// Photos accolées. 1) forme en escalier : la coupe droite qui donne deux rectangles pleins.
export function stairs(px: Int32Array, W: number, f: Rect) {
  const C = Math.cos(f.a),
    S = Math.sin(f.a);
  let best: { k: number; ax: number; c: number } | null = null;
  for (let ax = 0; ax < 2; ax++) {
    const L = Math.ceil(ax ? f.h : f.w) + 2,
      Q = ax ? f.w : f.h,
      lo = new Float32Array(L).fill(1e9),
      hi = new Float32Array(L).fill(-1e9),
      n = new Float64Array(L);
    for (const q of px) {
      const x = (q % W) - f.cx,
        y = Math.floor(q / W) - f.cy,
        u = x * C + y * S,
        v = -x * S + y * C,
        i = Math.round((ax ? v : u) + L / 2),
        z = ax ? u : v;
      if (i >= 0 && i < L) {
        n[i]++;
        lo[i] = Math.min(lo[i], z);
        hi[i] = Math.max(hi[i], z);
      }
    }
    const run = (d: number) => {
        let a = 1e9,
          b = -1e9,
          s = 0;
        const o: Range[] = [];
        for (let k = 0; k < L; k++) {
          const i = d ? L - 1 - k : k;
          if (n[i] > Q * 0.1) {
            a = Math.min(a, lo[i]);
            b = Math.max(b, hi[i]);
          }
          s += n[i];
          o.push([s, b - a + 1]);
        }
        return o;
      },
      l = run(0),
      r = run(1);
    for (let i = Math.round(L * 0.2); i < L * 0.8; i++) {
      const [p, g] = l[i],
        [q, h] = r[L - 2 - i],
        a = (i + 1) * g,
        b = (L - 1 - i) * h,
        k = (p + q) / (a + b);
      if (k > 0.93 && Math.min(p, q) > 0.2 * px.length && (!best || k > best.k)) {
        best = { k, ax, c: i + 0.5 - L / 2 };
      }
    }
  }
  return best ? cutAt(px, W, f, best.ax, best.c) : [px];
}

/** largeur la plus grande du trait de fond entre deux papiers qui se touchent, en pixels */
const JOINT = 4;

// 2) rectangle plein : une bande couleur papier, large comme deux bords, le traverse de part en part.
export function seam(px: Int32Array, W: number, H: number, f: Rect, w: Float32Array, l: Float32Array) {
  const m = Math.min(f.w, f.h),
    R: number[][] = [[], []];
  for (let k = 0; k < 4; k++) {
    const L = (k % 2 ? f.h : f.w) * 0.45;
    for (let t = -L; t < L; t += 3) {
      for (let d = 5; d < 8; d++) {
        const i =
          k % 2 ? pxAt(f, W, H, (k === 1 ? 1 : -1) * (f.w / 2 - d), t) : pxAt(f, W, H, t, (k ? 1 : -1) * (f.h / 2 - d));
        if (i >= 0) {
          R[0].push(w[i]);
          R[1].push(l[i]);
        }
      }
    }
  }
  if (!R[0].length) {
    return [px];
  }
  const pw = med(R[0]),
    pl = med(R[1]),
    z = R[1].length;
  if (pl < 150 || R[1][Math.floor(z * 0.9)] - R[1][Math.floor(z * 0.15)] > 25) {
    return [px];
  } // pas de bord uni autour
  const limits: Range[] = [
    [4, 7],
    [7, 16],
  ];
  for (const [tw, tl] of limits) {
    const S: { L: number; ok: number[]; n: number; joints: number[]; a: Range; z: Range }[] = [];
    let best: { r: number; ax: number; c: number } | null = null;
    for (let ax = 0; ax < 2; ax++) {
      const L = ax ? f.h : f.w,
        Q = (ax ? f.w : f.h) / 2 - 6,
        ok: number[] = [];
      for (let p = -L / 2 + 2; p < L / 2 - 2; p++) {
        let n = 0,
          g = 0;
        for (let t = -Q; t < Q; t += 3) {
          const i = ax ? pxAt(f, W, H, t, p) : pxAt(f, W, H, p, t);
          if (i < 0) {
            continue;
          }
          n++;
          if (Math.abs(w[i] - pw) < tw && Math.abs(l[i] - pl) < tl) {
            g++;
          }
        }
        ok.push(n && g / n > 0.9 ? 1 : 0);
      }
      // deux papiers bord à bord laissent voir entre eux un mince trait de fond : il ne coupe pas la bande, il dit où séparer
      const n = ok.length,
        joints: number[] = [];
      for (let i = 1; i < n; i++) {
        if (ok[i] || !ok[i - 1]) {
          continue;
        }
        let j = i;
        while (j < n && !ok[j]) {
          j++;
        }
        if (j < n && j - i <= JOINT) {
          ok.fill(1, i, j);
          joints.push((i + j) / 2);
        }
        i = j;
      }
      const z = m * 0.05 + 4,
        gap = (d: number): Range => {
          let i = 0;
          const g = (k: number) => ok[d ? n - 1 - k : k];
          while (i < z && !g(i)) {
            i++;
          }
          if (i >= z) {
            return [0, 0];
          }
          const s = i;
          while (i < n && g(i)) {
            i++;
          }
          return [i - s, i];
        };
      S.push({ L, ok, n, joints, a: gap(0), z: gap(1) });
    }
    const B = S.flatMap((s) => [s.a[0], s.z[0]]);
    if (Math.min(...B) < 3) {
      continue;
    }
    const bw = Math.min(...B),
      top = 2 * Math.min(Math.max(...B), 2 * bw + 4) + 10;
    for (const [ax, s] of S.entries()) {
      if (s.L < m * 0.9) {
        continue;
      }
      for (let i = s.a[1]; i < s.n - s.z[1]; i++) {
        if (!s.ok[i]) {
          continue;
        }
        let j = i;
        while (s.ok[j]) {
          j++;
        }
        const r = j - i,
          mid = (i + j) / 2,
          c = s.joints.find((q) => Math.abs(q - mid) < r / 4) ?? mid;
        if (
          r >= 1.8 * bw &&
          r <= top &&
          Math.min(c, s.n - c) > 0.4 * (ax ? f.w : f.h) &&
          c > s.n * 0.18 &&
          c < s.n * 0.82 &&
          (!best || r > best.r)
        ) {
          best = { r, ax, c: c - s.L / 2 + 2 };
        }
        i = j;
      }
    }
    if (best) {
      return cutAt(px, W, f, best.ax, best.c);
    }
  }
  return [px];
}
