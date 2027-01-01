// Assemble les mesures et dit si le découpage est sûr
import { inner } from "./border.ts";
import { corners, gap, med } from "./geometry.ts";
import { detect } from "./paper.ts";
import type { Analysis, Img, Note, Options, Piece, Rect } from "./types.ts";

// Mesure si le découpage est sûr. Rien n'est « vu » : on vérifie que plusieurs indices concordent.
// Bandes claires, fines et droites à l'intérieur d'un cadre : le bord blanc d'un autre tirage posé dessus. Renvoie le nombre de lignes de lecture touchées, dans chaque sens.
function bands(img: Img, f: Rect) {
  const { width: W, height: H, data: D } = img,
    c = Math.cos(f.a),
    s = Math.sin(f.a),
    m = Math.min(f.w, f.h),
    res = [0, 0],
    lum = (u: number, v: number) => {
      const x = Math.round(f.cx + u * c - v * s),
        y = Math.round(f.cy + u * s + v * c);
      if (x < 0 || y < 0 || x >= W || y >= H) {
        return -99;
      }
      const i = 4 * (y * W + x);
      return 0.3 * D[i] + 0.59 * D[i + 1] + 0.11 * D[i + 2];
    };
  for (let ax = 0; ax < 2; ax++) {
    const L = ax ? f.h : f.w,
      Q = ax ? f.w : f.h,
      g = (t: number, p: number) => (ax ? lum(p, t) : lum(t, p));
    for (let p = -Q / 2 + m * 0.06; p < Q / 2 - m * 0.06; p += 3) {
      let st: number | null = null,
        ref = 0;
      for (let t = -L / 2 + m * 0.05; t <= L / 2 - m * 0.05 + 2; t += 2) {
        const v = t > L / 2 - m * 0.05 ? -99 : g(t, p);
        if (st === null) {
          if (v > 170) {
            st = t;
            ref = v;
          }
        } else if (!(v > 170 && Math.abs(v - ref) < 10)) {
          const len = t - st;
          if (len >= m * 0.22) {
            let ok = 0;
            for (const q of [0.25, 0.5, 0.75]) {
              const tm = st + len * q;
              let a = 0,
                b = 0;
              while (a < m * 0.14 && Math.abs(g(tm, p - a - 1) - ref) < 10) {
                a++;
              }
              while (b < m * 0.14 && Math.abs(g(tm, p + b + 1) - ref) < 10) {
                b++;
              }
              if (a + b >= 2 && a + b + 1 < m * 0.12) {
                ok++;
              }
            }
            if (ok === 3) {
              res[ax]++;
            }
          }
          st = null;
        }
      }
    }
  }
  return res;
}

export function analyse(img: Img, opt: Options): Analysis {
  const { width: W, height: H, data: D } = img,
    M = Math.max(W, H),
    out = detect(img, opt),
    alts = [-3, 3].map((d) => detect(img, { ...opt, sens: Math.max(1, Math.min(10, opt.sens + d)) })),
    page: Note[] = [];
  const boxes = out.map((b): Piece => ({ full: b, inn: inner(img, b), torn: false, own: false, why: [] }));
  // couleur du fond : médiane hors des cadres
  const inside = (x: number, y: number, b: Rect, g: number) => {
    const c = Math.cos(b.a),
      s = Math.sin(b.a),
      X = x - b.cx,
      Y = y - b.cy;
    return Math.abs(X * c + Y * s) < b.w / 2 + g && Math.abs(-X * s + Y * c) < b.h / 2 + g;
  };
  const free: number[] = [];
  for (let y = 4; y < H - 4; y += 5) {
    for (let x = 4; x < W - 4; x += 5) {
      if (!out.some((b) => inside(x, y, b, M * 0.009))) {
        free.push(4 * (y * W + x));
      }
    }
  }
  const bg = free.length > 30 ? [0, 1, 2].map((j) => med(free.map((i) => D[i + j]))) : null;
  const lum = (i: number) => 0.3 * D[i] + 0.59 * D[i + 1] + 0.11 * D[i + 2];
  if (bg) {
    const bl = 0.3 * bg[0] + 0.59 * bg[1] + 0.11 * bg[2],
      bw = bg[0] - bg[2],
      n = free.filter((i) => Math.abs(lum(i) - bl) > 35 || Math.abs(D[i] - D[i + 2] - bw) > 14).length;
    if (n * 25 > W * H * 0.004) {
      page.push("quelque chose reste hors des cadres");
    }
  }
  if (!out.length) {
    page.push("aucune photo trouvée");
  }
  if (alts.some((a) => a.length !== out.length)) {
    page.push("le nombre de photos est incertain");
  }
  boxes.forEach((o, k) => {
    const b = o.full,
      f = o.inn ?? b,
      why = o.why,
      m = Math.min(b.w, b.h);
    if (alts.some((a) => !a.some((q) => gap(b, q) < Math.max(4, M * 0.004)))) {
      why.push("contour incertain");
    }
    const cutOff = (q: Rect) => corners(q).some(([x, y]) => x < 2 || y < 2 || x > W - 2 || y > H - 2);
    if (cutOff(f)) {
      why.push("touche le bord du scan");
    } else if (cutOff(b)) {
      why.push("le papier dépasse du scan");
    }
    // déchirure : le fond du scanner se voit à l'intérieur du tirage, sur une bonne longueur d'un côté
    if (bg) {
      const c = Math.cos(b.a),
        s = Math.sin(b.a),
        bl = 0.3 * bg[0] + 0.59 * bg[1] + 0.11 * bg[2],
        bw = bg[0] - bg[2],
        d = Math.max(5, m * 0.022),
        runs: number[] = [];
      let all = 0,
        hit = 0;
      for (let k = 0; k < 4; k++) {
        const L = (k % 2 ? b.h : b.w) / 2 - d;
        let run = 0,
          top = 0,
          gapN = 0;
        for (let t = -L; t < L; t += 1.5) {
          const U = k % 2 ? (k === 1 ? 1 : -1) * (b.w / 2 - d) : t,
            V = k % 2 ? t : (k ? 1 : -1) * (b.h / 2 - d),
            x = Math.round(b.cx + U * c - V * s),
            y = Math.round(b.cy + U * s + V * c);
          if (x < 0 || y < 0 || x >= W || y >= H) {
            continue;
          }
          const i = 4 * (y * W + x),
            h = Math.abs(D[i] - D[i + 2] - bw) < 7 && Math.abs(lum(i) - bl) < 22;
          all++;
          if (h) {
            hit++;
            run += 1.5 + gapN;
            gapN = 0;
            top = Math.max(top, run);
          } else if ((gapN += 1.5) > 4) {
            run = 0;
            gapN = 0;
          }
        }
        runs.push(top);
      }
      o.torn = hit < all * 0.4 && Math.max(...runs) > m * 0.07;
      if (o.torn && o.inn) {
        let n = 0;
        const c = Math.cos(f.a),
          s = Math.sin(f.a);
        for (let k = 0; k < 4; k++) {
          const L = (k % 2 ? f.h : f.w) / 2 - 3;
          let run = 0;
          for (let t = -L; t < L; t += 1.5) {
            const U = k % 2 ? (k === 1 ? 1 : -1) * (f.w / 2 - 3) : t,
              V = k % 2 ? t : (k ? 1 : -1) * (f.h / 2 - 3),
              x = Math.round(f.cx + U * c - V * s),
              y = Math.round(f.cy + U * s + V * c);
            if (x < 0 || y < 0 || x >= W || y >= H) {
              continue;
            }
            const i = 4 * (y * W + x);
            if (Math.abs(D[i] - D[i + 2] - bw) < 7 && Math.abs(lum(i) - bl) < 22) {
              run += 1.5;
              n = Math.max(n, run);
            } else {
              run = 0;
            }
          }
        }
        o.torn = n > m * 0.03;
      }
    }
    if (b.whole) {
      why.push("aucun fond visible autour");
    }
    if (Math.max(b.w, b.h) / m > 1.65) {
      why.push("forme inhabituelle");
    }
    const g = bands(img, f);
    if (g[0] >= 5 && g[1] >= 5) {
      why.push("une autre photo semble posée dessus");
    }
    // voisines : sans risque si l'image gardée est délimitée sur ses 4 côtés et ne touche pas l'autre tirage
    const hit = (p: Rect, g: number) =>
        out.some(
          (q, j) =>
            j !== k &&
            (corners(q).some(([x, y]) => inside(x, y, p, g)) || corners(p).some(([x, y]) => inside(x, y, q, g))),
        ),
      own = o.inn?.n === 4 && !hit(f, M * 0.0035);
    o.own = own;
    if ((b.glued || hit(b, M * 0.0035)) && !own) {
      why.push("trop près d'une autre photo");
    }
    if (bg) {
      const c = Math.cos(f.a),
        s = Math.sin(f.a),
        z = Math.min(f.w, f.h) * 0.05;
      let bad = 0;
      for (const i of [-1, 1]) {
        for (const j of [-1, 1]) {
          let n = 0,
            t = 0;
          for (let u = 1; u < z; u += 1.5) {
            for (let v = 1; v < z; v += 1.5) {
              const U = i * (f.w / 2 - u - 1),
                V = j * (f.h / 2 - v - 1),
                x = Math.round(f.cx + U * c - V * s),
                y = Math.round(f.cy + U * s + V * c);
              t++;
              if (x < 0 || y < 0 || x >= W || y >= H) {
                n++;
                continue;
              }
              const q = 4 * (y * W + x);
              if ([0, 1, 2].every((e) => Math.abs(D[q + e] - bg[e]) < 6)) {
                n++;
              }
            }
          }
          if (n > t * 0.5) {
            bad++;
          }
        }
      }
      if (bad) {
        why.push("coin manquant ou déchiré");
      }
    }
    if (o.inn) {
      if (o.inn.n < 4) {
        why.push("bord blanc trouvé sur 3 côtés seulement");
      }
      const i = o.inn,
        c = Math.cos(b.a),
        s = Math.sin(b.a),
        u = (i.cx - b.cx) * c + (i.cy - b.cy) * s,
        v = -(i.cx - b.cx) * s + (i.cy - b.cy) * c,
        mg = [(b.h - i.h) / 2 + v, (b.w - i.w) / 2 - u, (b.h - i.h) / 2 - v, (b.w - i.w) / 2 + u],
        big = Math.max(...mg);
      if (big > m * 0.15 && Math.min(...mg) < big * 0.8) {
        why.push("bord blanc très inégal");
      }
    } else {
      // sans bord : sûr seulement si le pourtour n'a pas l'air d'une bande de papier unie
      const c = Math.cos(b.a),
        s = Math.sin(b.a),
        around: boolean[] = [];
      for (const d of [m * 0.03 + 3, 4]) {
        for (let k = 0; k < 4; k++) {
          const L = (k % 2 ? b.h : b.w) * 0.42,
            v: number[] = [];
          for (let t = -L; t < L; t += 2) {
            const U = k % 2 ? (k === 1 ? 1 : -1) * (b.w / 2 - d) : t,
              V = k % 2 ? t : (k ? 1 : -1) * (b.h / 2 - d),
              x = Math.round(b.cx + U * c - V * s),
              y = Math.round(b.cy + U * s + V * c);
            if (x >= 0 && y >= 0 && x < W && y < H) {
              v.push(lum(4 * (y * W + x)));
            }
          }
          const e = med([...v]);
          around.push(v.filter((q) => Math.abs(q - e) < 14).length / v.length > 0.8 && e > 150);
        }
      }
      if (around.some(Boolean)) {
        why.push("bord blanc incertain");
      }
    }
  });
  // photos séparées par calcul : si l'une des voisines est douteuse, les autres le sont aussi
  for (const o of boxes) {
    if (
      o.full.glued &&
      o.own &&
      !o.why.length &&
      boxes.some(
        (q) =>
          q !== o &&
          q.full.glued &&
          q.why.some((w) => !w.startsWith("le papier")) &&
          Math.hypot(q.full.cx - o.full.cx, q.full.cy - o.full.cy) <
            (Math.max(q.full.w, q.full.h) + Math.max(o.full.w, o.full.h)) * 0.6,
      )
    ) {
      o.why.push("trop près d'une autre photo");
    }
  }
  return { boxes, page };
}
