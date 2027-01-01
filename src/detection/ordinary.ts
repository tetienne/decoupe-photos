// Photo ordinaire : rien à découper
import type { Analysis, Img } from "./types.ts";

// Photo ordinaire glissée parmi les scans : aucun de ses bords ne ressemble à du papier, à un fond de scanner ou à une page d'album.
export function plain(img: Img, A: Pick<Analysis, "boxes">) {
  if (A.boxes.some((b) => !b.why.length && !b.full.whole)) {
    return false;
  }
  const { width: W, height: H, data: D } = img,
    m = Math.min(W, H);
  let free = 0;
  for (let k = 0; k < 4; k++) {
    let flat = 0;
    for (const d of [2, Math.round(m * 0.008) + 2, Math.round(m * 0.02) + 2]) {
      const n = k % 2 ? H : W,
        h = new Uint32Array(256),
        v: number[] = [];
      let r = 0,
        b = 0;
      for (let t = Math.round(n * 0.03); t < n * 0.97; t += 2) {
        const x = k === 0 || k === 2 ? t : k === 1 ? d : W - 1 - d,
          y = k === 0 ? d : k === 2 ? H - 1 - d : t,
          i = 4 * (y * W + x),
          l = 0.3 * D[i] + 0.59 * D[i + 1] + 0.11 * D[i + 2];
        h[l | 0]++;
        v.push(l);
        r += D[i];
        b += D[i + 2];
      }
      let s = 0,
        top = 0;
      for (let i = 0; i < 256; i++) {
        s += h[i] - (i > 27 ? h[i - 28] : 0);
        top = Math.max(top, s);
      }
      const u = top / v.length,
        l = v.sort((p, q) => p - q)[v.length >> 1],
        c = (r - b) / v.length;
      flat = Math.max(flat, u);
      if (u > 0.7 && ((l > 165 && c > -15 && c < 55) || l < 60)) {
        return false;
      }
    }
    if (flat < 0.7) {
      free++;
    }
  }
  return free >= 1;
}

// Y a-t-il un tirage dans l'image ? On cherche de longs bords droits qui se rejoignent en coin.
// Renvoie la variété des couleurs dans le rectangle le plus uni : sous 10, ce peut être un tirage noir et blanc ou sépia.
export function framed(img: Img, LEN = 0.3, T = 12) {
  const K = 360 / Math.max(img.width, img.height),
    W = Math.round(img.width * K),
    H = Math.round(img.height * K),
    D = img.data,
    C = [0, 1, 2].map(() => new Float32Array(W * H)),
    n = new Uint16Array(W * H);
  for (let y = 0; y < img.height; y += 2) {
    const Y = Math.min(H - 1, Math.floor(y * K));
    for (let x = 0; x < img.width; x += 2) {
      const i = 4 * (y * img.width + x),
        j = Y * W + Math.min(W - 1, Math.floor(x * K));
      n[j]++;
      for (let c = 0; c < 3; c++) {
        C[c][j] += D[i + c];
      }
    }
  }
  for (const c of C) {
    for (let i = 0; i < c.length; i++) {
      c[i] /= n[i] || 1;
    }
  }
  const S = Math.ceil(Math.hypot(W, H)),
    min = LEN * Math.min(W, H),
    tol = 0.035 * Math.max(W, H) + 2;
  const lo = [999, 999];
  for (let g = -15; g <= 15; g++) {
    const a = (g * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a),
      R = new Int32Array(S * S).fill(-1);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x - S / 2,
          v = y - S / 2,
          X = Math.round(W / 2 + u * c - v * s),
          Y = Math.round(H / 2 + u * s + v * c);
        if (X >= 0 && Y >= 0 && X < W && Y < H) {
          R[y * S + x] = Y * W + X;
        }
      }
    }
    // segs[0] : bords horizontaux, segs[1] : verticaux ; [position, début, fin]
    const segs: [number, number, number, number][][] = [[], []];
    for (const o of [0, 1]) {
      for (let p = 3; p < S - 3; p++) {
        let st = -1,
          last = -9,
          sum = [0, 0, 0],
          hit = 0;
        const end = () => {
          if (st >= 0 && last - st >= min && hit > (last - st) * 0.8) {
            segs[o].push([p, st, last, hit]);
          }
          st = -1;
          hit = 0;
          sum = [0, 0, 0];
        };
        for (let t = 0; t < S; t++) {
          const A = o ? R[t * S + p - 2] : R[(p - 2) * S + t],
            B = o ? R[t * S + p + 2] : R[(p + 2) * S + t];
          if (A < 0 || B < 0) {
            if (t - last > 4) {
              end();
            }
            continue;
          }
          const d = [C[0][A] - C[0][B], C[1][A] - C[1][B], C[2][A] - C[2][B]],
            m = Math.hypot(...d) / 1.73;
          if (m > T && (st < 0 || d[0] * sum[0] + d[1] * sum[1] + d[2] * sum[2] >= 0)) {
            if (st < 0) {
              st = t;
            }
            last = t;
            hit++;
            for (let k = 0; k < 3; k++) {
              sum[k] = sum[k] * 0.9 + d[k];
            }
          } else if (st >= 0 && t - last > 4) {
            end();
          }
        }
        end();
      }
    }
    // variété des couleurs dans le rectangle qui part du coin : presque nulle pour un tirage noir et blanc ou sépia
    const tint = (x0: number, x1: number, y0: number, y1: number) => {
      let n = 0,
        a = 0,
        b = 0,
        e = 0,
        aa = 0,
        ab = 0,
        ae = 0,
        bb = 0,
        ee = 0;
      const X = Math.min(x0, x1) + 3,
        Y = Math.min(y0, y1) + 3,
        U = Math.abs(x1 - x0) - 6,
        V = Math.abs(y1 - y0) - 6;
      for (let j = 0; j < 16; j++) {
        for (let i = 0; i < 16; i++) {
          const q = R[Math.round(Y + (V * (j + 0.5)) / 16) * S + Math.round(X + (U * (i + 0.5)) / 16)];
          if (!(q >= 0)) {
            continue;
          }
          const r = C[0][q],
            g = C[1][q],
            z = C[2][q],
            l = 0.3 * r + 0.59 * g + 0.11 * z,
            p = r - z,
            k = g - (r + z) / 2;
          n++;
          a += l;
          b += p;
          e += k;
          aa += l * l;
          ab += l * p;
          ae += l * k;
          bb += p * p;
          ee += k * k;
        }
      }
      if (n < 100) {
        return 999;
      }
      a /= n;
      b /= n;
      e /= n;
      const vl = aa / n - a * a + 1,
        c1 = ab / n - a * b,
        c2 = ae / n - a * e;
      return Math.sqrt(Math.max(0, bb / n - b * b - (c1 * c1) / vl) + Math.max(0, ee / n - e * e - (c2 * c2) / vl));
    };
    const near = (p: number, q: number) => Math.abs(p - q) < tol;
    for (const v of segs[1]) {
      for (const o of [1, 2]) {
        let m = 0,
          t = 999;
        for (const h of segs[0]) {
          if (near(h[0], v[o])) {
            for (const e of [1, 2]) {
              if (near(h[e], v[0])) {
                m |= 1;
                const q = tint(h[1], h[2], v[1], v[2]);
                t = Math.min(t, q);
                if (o === 1) {
                  for (const g of segs[0]) {
                    if (near(g[0], v[2]) && near(g[e], v[0])) {
                      lo[1] = Math.min(lo[1], q);
                    }
                  }
                }
              }
            }
          }
        }
        if (m) {
          lo[0] = Math.min(lo[0], t);
        }
      }
    }
  }
  return Math.min(...lo);
}
