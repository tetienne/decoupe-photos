// Les tirages posés sur la vitre : fond du scanner, teinte du papier, contours
import { coords, fit, med, pxAt } from "./geometry.ts";
import { boxBlur, label, morph } from "./masks.ts";
import { seam, split, stairs } from "./touching.ts";
import type { Found, Img, Lid, Options, Shade } from "./types.ts";

// Fond du scanner : surface lisse (degré 2) ajustée aux pixels du capot, pour absorber vignettage et dérive de teinte.
function lid(w: Float32Array, l: Float32Array, W: number, H: number) {
  const N = W * H,
    h = new Int32Array(256),
    hw = new Int32Array(512);
  for (let i = 0; i < N; i++) {
    h[Math.min(255, Math.round(l[i]))]++;
  }
  let p = 255,
    n = 0;
  while (p > 0 && (n += h[p]) < N * 0.01) {
    p--;
  }
  const lo = Math.min(200, p * 0.8);
  for (let i = 0; i < N; i++) {
    if (l[i] > lo) {
      hw[Math.round(w[i]) + 255]++;
    }
  }
  let mx = 0;
  for (const v of hw) {
    mx = Math.max(mx, v);
  }
  // le fond est le pic le plus neutre/froid parmi les zones claires
  let k = 0;
  while (k < 510 && !(hw[k] >= mx * 0.2 && hw[k] >= hw[k + 1])) {
    k++;
  }
  const bw = k - 255,
    hl = new Int32Array(256);
  for (let i = 0; i < N; i++) {
    if (l[i] > lo && Math.abs(w[i] - bw) < 3) {
      hl[Math.min(255, Math.round(l[i]))]++;
    }
  }
  const bl = hl.indexOf(Math.max(...hl)),
    T = (i: number, j: number) => {
      const x = (2 * i) / W - 1,
        y = (2 * j) / H - 1;
      return [1, x, y, x * x, x * y, y * y];
    };
  const A = [bw, 0, 0, 0, 0, 0],
    B = [bl, 0, 0, 0, 0, 0];
  const ev = (C: number[], t: number[]) => C[0] + C[1] * t[1] + C[2] * t[2] + C[3] * t[3] + C[4] * t[4] + C[5] * t[5],
    S: [number[], number, number][] = [];
  for (let y = 3; y < H; y += 6) {
    for (let x = 3; x < W; x += 6) {
      if (l[y * W + x] > lo - 20) {
        S.push([T(x, y), w[y * W + x], l[y * W + x]]);
      }
    }
  }
  const tot = (W * H) / 36;
  for (let it = 0; it < 10; it++) {
    const q = it < 7 ? 1 : 0,
      I = S.filter((s) => {
        const a = s[1] - ev(A, s[0]),
          b = s[2] - ev(B, s[0]);
        return a > -4 - q && a < 2.5 + q && b > -6 - 5 * q && b < 8 + 6 * q;
      });
    if (I.length < tot * 0.02) {
      break;
    }
    const d = it > 3 && I.length > tot * 0.25 ? 6 : 3,
      M = Array.from({ length: d }, () => new Float64Array(d + 2));
    for (const [t, a, b] of I) {
      for (let i = 0; i < d; i++) {
        for (let j = 0; j < d; j++) {
          M[i][j] += t[i] * t[j];
        }
        M[i][d] += t[i] * a;
        M[i][d + 1] += t[i] * b;
      }
    }
    for (let i = 1; i < d; i++) {
      M[i][i] += I.length * 0.004;
    }
    for (let i = 0; i < d; i++) {
      for (let r = 0; r < d; r++) {
        if (r !== i) {
          const f = M[r][i] / M[i][i];
          for (let j = i; j < d + 2; j++) {
            M[r][j] -= f * M[i][j];
          }
        }
      }
    }
    for (let i = 0; i < 6; i++) {
      A[i] = i < d ? M[i][d] / M[i][i] : 0;
      B[i] = i < d ? M[i][d + 1] / M[i][i] : 0;
    }
  }
  // dw : chaleur au-dessus du fond ; dl : assombrissement sous le fond
  const dw = new Float32Array(N),
    dl = new Float32Array(N);
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) {
      const t = T(x, y);
      dw[i] = w[i] - ev(A, t);
      dl[i] = ev(B, t) - l[i];
    }
  }
  return { dw, dl };
}

// Papier presque blanc : le premier cadre s'arrête à l'image. On pousse chaque côté jusqu'au vrai bord du papier,
// en moyennant sur toute la longueur du côté, ce qui révèle un écart invisible pixel par pixel.
function grow(b: Found, all: Found[], W: number, H: number, dw: Float32Array, dl: Float32Array, tw: number) {
  const o = all.filter((x) => x !== b).map((x): [Found, number, number] => [x, Math.cos(x.a), Math.sin(x.a)]),
    out = [0, 0, 0, 0],
    TW = 1.7,
    TL = 2.5,
    O = 9;
  const line = (k: number, d: number): Shade | "off" | "hit" => {
    const L = (k % 2 ? b.h : b.w) * 0.44,
      A: number[] = [],
      B: number[] = [];
    let n = 0,
      off = 0,
      hit = 0;
    for (let t = -L; t < L; t += 2) {
      n++;
      const i =
        k % 2 ? pxAt(b, W, H, (k === 1 ? 1 : -1) * (b.w / 2 + d), t) : pxAt(b, W, H, t, (k ? 1 : -1) * (b.h / 2 + d));
      if (i < 0) {
        off++;
        continue;
      }
      const x = i % W,
        y = (i - x) / W;
      if (
        o.some(
          ([q, c, s]) =>
            Math.abs((x - q.cx) * c + (y - q.cy) * s) < q.w / 2 && Math.abs(-(x - q.cx) * s + (y - q.cy) * c) < q.h / 2,
        )
      ) {
        hit++;
        continue;
      }
      A.push(dw[i]);
      B.push(dl[i]);
    }
    if (off > n * 0.5) {
      return "off";
    }
    if (hit > n * 0.5 || !A.length) {
      return "hit";
    }
    const w = med(A),
      l = med(B);
    return { w, l };
  };
  for (let k = 0; k < 4; k++) {
    const s = line(k, -6);
    if (typeof s === "string") {
      continue;
    }
    const P: Shade[] = [],
      max = (k % 2 ? b.w : b.h) * 0.9;
    let end = "";
    for (let d = -9; d < max; d++) {
      const q = line(k, d);
      if (typeof q === "string") {
        end = q;
        break;
      }
      P.push(q);
      if (d > 4 && P.slice(-4).every((v) => v.w < TW && v.l < TL)) {
        break;
      }
    }
    const n = P.length;
    // palier = 6 lignes de suite au même niveau, donc du papier ; une ombre décroît sans palier
    const run = (f: (v: Shade) => number, lo: number, tol: number, i0: number) => {
        const flat = (from: number, z: number) => {
          for (let i = from; i <= z && i + 6 <= n; i++) {
            const v = P.slice(i, i + 6).map(f);
            if (Math.min(...v) > lo && Math.max(...v) - Math.min(...v) < tol) {
              return i;
            }
          }
          return -1;
        };
        let i = flat(i0, n),
          e = 0;
        while (i >= 0) {
          const p = med(P.slice(i, i + 6).map(f));
          let j = i + 6;
          // deux papiers bord à bord : la chaleur creuse un petit vallon au joint, puis remonte
          if (f === fw) {
            let q = Math.max(j - 3, O + 3);
            while (
              q < n - 3 &&
              P[q].w > p * 0.5 &&
              !(P[q].w < p - 0.8 && P[q].w <= P[q + 1].w && P[q + 3].w > P[q].w + 0.5 && P[q].l > P[i].l + 2)
            ) {
              q++;
            }
            if (q < n - 3 && P[q].w > p * 0.5) {
              return q;
            }
          }
          while (j < n && f(P[j]) > p * 0.5 && !(f === fl && P[j].l > p + 3)) {
            j++;
          }
          if (j >= n) {
            return end === "off" ? n : e;
          }
          if (f === fl && P[j].l > p + 3) {
            let q = j;
            while (q + 1 < n && P[q + 1].l >= P[q].l) {
              q++;
            }
            const h = (p + P[q].l) / 2;
            while (P[q].l > h) {
              q--;
            }
            return q + 1;
          }
          e = j;
          let z = j;
          while (z < n && f(P[z]) > lo) {
            z++;
          }
          i = flat(j - 1, Math.max(j + 5, z));
        }
        return e;
      },
      fw = (v: Shade) => v.w,
      fl = (v: Shade) => v.l;
    const g = run(fw, TW + 0.8, 0.45, 0) - O;
    out[k] = g > 2.5 ? g : s.w < tw ? Math.max(0, run(fl, TL + 0.4, 1.5, O) - O) : 0;
  }
  const [t, r, q, g] = out,
    u = (r - g) / 2,
    v = (q - t) / 2,
    c = Math.cos(b.a),
    s = Math.sin(b.a);
  return { ...b, cx: b.cx + u * c - v * s, cy: b.cy + u * s + v * c, w: b.w + r + g, h: b.h + t + q };
}

// une même image est analysée trois fois : le flou et le fond ne sont calculés qu'une
const memo = new WeakMap<Img, { w: Float32Array; l: Float32Array; F?: Lid }>();

export function detect(img: Img, opt: Options): Found[] {
  const { width: W, height: H, data: D } = img,
    N = W * H,
    dark = opt.bg === "dark";
  let w: Float32Array = new Float32Array(N),
    l: Float32Array = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const r = D[4 * i],
      g = D[4 * i + 1],
      b = D[4 * i + 2];
    w[i] = r - b;
    l[i] = 0.3 * r + 0.59 * g + 0.11 * b;
  }
  const C = memo.get(img) ?? { w: boxBlur(boxBlur(w, W, H, 1), W, H, 1), l: boxBlur(l, W, H, 1) };
  memo.set(img, C);
  ({ w, l } = C);
  let m = new Uint8Array(N),
    F: Lid | null = null,
    tw = 13 - opt.sens;
  if (dark) {
    const s = Float32Array.from(l).sort(),
      b = s[Math.floor(N * 0.03)],
      t = b + 75 - opt.sens * 6;
    for (let i = 0; i < N; i++) {
      m[i] = l[i] > t ? 1 : 0;
    }
  } else {
    const { dw, dl } = (F = C.F ??= lid(w, l, W, H));
    // aucun fond visible sur le pourtour : une seule photo couvre toute la vitre
    let n = 0,
      g = 0,
      c = 0;
    const z = (i: number) => {
      n++;
      if (dl[i] < -15) {
        c++;
      }
      if (Math.abs(dw[i]) < 3 && Math.abs(dl[i]) < 8) {
        g++;
      }
    };
    for (let x = 0; x < W; x += 2) {
      for (const y of [3, H - 4]) {
        z(y * W + x);
      }
    }
    for (let y = 0; y < H; y += 2) {
      for (const x of [3, W - 4]) {
        z(y * W + x);
      }
    }
    if (g < n * 0.04 || c > n * 0.5) {
      return [{ cx: W / 2, cy: H / 2, w: W, h: H, a: 0, rot: 0, whole: true }];
    }
    // seuil calé dans un creux : s'il tombe pile sur la teinte du papier, le masque serait mité
    const q = new Float64Array(80);
    for (let i = 0; i < N; i++) {
      if (dl[i] > 25) {
        continue;
      }
      const v = Math.round(dw[i] * 4);
      if (v >= 0 && v < 80) {
        q[v]++;
      }
    }
    const near = (t: number) => {
        let s = 0;
        for (let i = -3; i < 4; i++) {
          s += q[Math.round(t * 4) + i] || 0;
        }
        return s;
      },
      at0 = near(tw);
    let bt = tw,
      bn = at0;
    for (let t = Math.max(3, tw - 2.5); t <= tw + 1.5; t += 0.5) {
      if (near(t) < bn) {
        bn = near(t);
        bt = t;
      }
    }
    if (at0 > 2.5 * bn && at0 > N * 0.015) {
      tw = bt;
    }
    for (let i = 0; i < N; i++) {
      m[i] = dw[i] > tw || dl[i] > 65 ? 1 : 0;
    }
  }
  for (const c of label(morph(morph(m, W, H, 1, false), W, H, 1, true), W, H, 0)) {
    if (!c.edge) {
      for (const q of c.px) {
        m[q] = 1;
      }
    }
  }
  m = morph(morph(m, W, H, 1, false), W, H, 1, true);
  const r = Math.max(2, Math.round(Math.max(W, H) / 230));
  m = morph(morph(m, W, H, r, true), W, H, r, false);
  const out: Found[] = [],
    min = N * 0.008,
    todo = label(m, W, H, 1).map((c) => c.px),
    glued = new Set<Int32Array>();
  for (let px = todo.pop(); px; px = todo.pop()) {
    if (px.length < min) {
      continue;
    }
    const f = fit(coords(px, W));
    const own = glued.has(px);
    let parts = split(px, W, H, f, min);
    if (parts.length < 2 && px.length / (f.w * f.h) < 0.88) {
      parts = stairs(px, W, f);
    }
    if (parts.length < 2) {
      parts = seam(px, W, H, f, w, l);
    }
    if (parts.length > 1) {
      for (const p of parts) {
        glued.add(p);
      }
      todo.push(...parts);
      continue;
    }
    if (Math.min(f.w, f.h) < Math.max(W, H) * 0.04) {
      continue;
    }
    // le flou élargit la forme d'environ 1,5 px de chaque côté
    out.push({ cx: f.cx + 0.5, cy: f.cy + 0.5, w: f.w - 3, h: f.h - 3, a: f.a, rot: 0, glued: own });
  }
  const lit = F,
    res = lit ? out.map((b) => grow(b, out, W, H, lit.dw, lit.dl, tw)) : out;
  const row = H / 8;
  return res.sort((p, q) => (Math.abs(p.cy - q.cy) > row ? p.cy - q.cy : p.cx - q.cx));
}
