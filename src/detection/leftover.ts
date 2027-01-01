// Photo déjà découpée, avec un reste de bord blanc
import type { Analysis, Border, Img, Range, Rect } from "./types.ts";

// Photo déjà découpée : une seule image, avec un reste de bord blanc autour, sans fond de scanner sur lequel s'appuyer.
// On cherche, pour chaque côté, la droite la plus à l'extérieur où le papier laisse place à l'image.
export function single(img: Img) {
  const K = Math.min(1, 560 / Math.max(img.width, img.height)),
    W = Math.round(img.width * K),
    H = Math.round(img.height * K),
    D = img.data,
    L = new Float32Array(W * H),
    n = new Uint16Array(W * H);
  for (let y = 0; y < img.height; y++) {
    const Y = Math.min(H - 1, Math.floor(y * K));
    for (let x = 0; x < img.width; x++) {
      const i = 4 * (y * img.width + x),
        j = Y * W + Math.min(W - 1, Math.floor(x * K));
      L[j] += 0.3 * D[i] + 0.59 * D[i + 1] + 0.11 * D[i + 2];
      n[j]++;
    }
  }
  for (let i = 0; i < L.length; i++) {
    L[i] /= n[i] || 1;
  }
  const middle = (v: number[]) => (v.length ? v.sort((p, q) => p - q)[v.length >> 1] : NaN);
  // teinte du papier : ce qui précède la première zone franchement sombre, en venant de chaque bord
  const pre: number[] = [],
    walk = (m: number, f: (k: number) => number) => {
      for (let k = 3; k < m - 3; k++) {
        if (f(k) < 125 && f(k + 2) < 125) {
          if (k > 6) {
            pre.push(Math.max(f(k - 4), f(k - 5)));
          }
          return;
        }
      }
    };
  for (let y = 0; y < H; y += 2) {
    walk(W >> 1, (k) => L[y * W + k]);
    walk(W >> 1, (k) => L[y * W + W - 1 - k]);
  }
  for (let x = 0; x < W; x += 2) {
    walk(H >> 1, (k) => L[k * W + x]);
    walk(H >> 1, (k) => L[(H - 1 - k) * W + x]);
  }
  let P = middle(pre.filter((v) => v > 150));
  // autres teintes possibles du papier : les gris clairs les plus fréquents près des bords
  const hist = new Float32Array(64),
    edge = Math.round(Math.min(W, H) * 0.08);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (x < edge || y < edge || x >= W - edge || y >= H - edge) {
        hist[Math.min(63, L[y * W + x] >> 2)]++;
      }
    }
  }
  const tones: number[] = [];
  for (let k = 0; k < 3; k++) {
    let b = 0;
    for (let i = 38; i < 64; i++) {
      if (hist[i] > hist[b] || b < 38) {
        b = i;
      }
    }
    if (hist[b] < edge * W * 0.02) {
      break;
    }
    tones.push(b * 4 + 2);
    for (let i = Math.max(0, b - 3); i <= Math.min(63, b + 3); i++) {
      hist[i] = 0;
    }
  }
  if (P > 150) {
    tones.push(P);
  }
  if (!tones.length) {
    return null;
  }
  // l'image tournée de -a, lue côté par côté : s = profondeur depuis le bord, t = le long du côté
  const cx = W / 2,
    cy = H / 2,
    scan = (a: number, step: number, loose = false) => {
      const c = Math.cos(a),
        s = Math.sin(a),
        out: Border[] = [];
      for (let k = 0; k < 4; k++) {
        const ax = k % 2,
          A = ax ? W : H,
          B = ax ? H : W,
          sg = k < 2 ? -1 : 1; // 0 haut 1 gauche 2 bas 3 droite
        const N = Math.floor(A * 0.6),
          V = new Float32Array(N),
          O = new Float32Array(N),
          T = Math.floor(B / step);
        let tot = 0;
        const col = new Float32Array(N + 24);
        for (let q = 0; q < T; q++) {
          const t = q * step - B / 2;
          for (let d = 0; d < N + 24; d++) {
            const r = sg * (A / 2 - (d - 8)),
              u = ax ? r : t,
              v = ax ? t : r,
              x = Math.round(cx + u * c - v * s),
              y = Math.round(cy + u * s + v * c);
            col[d] = x < 0 || y < 0 || x >= W || y >= H ? -1 : L[y * W + x];
          }
          tot++;
          let dark = 0;
          for (let d = 0; d < N; d++) {
            const e = d + 8,
              o1 = col[e - 2],
              o2 = col[e - 3],
              i1 = col[e + 1],
              i2 = col[e + 2];
            if (o1 >= 0 && o1 < P - 60) {
              dark++;
            }
            O[d] += dark;
            if (o1 < 0 || o2 < 0 || i1 < 0 || i2 < 0) {
              continue;
            }
            const o = (o1 + o2) / 2,
              i = (i1 + i2) / 2;
            if (
              Math.abs(o - P) < 24 &&
              (loose || (col[e + 5] < P - 9 && col[e + 8] < P - 9)) &&
              (o - i > 13 || (Math.abs(col[e - 6] - P) < 20 && col[e - 6] - col[e + 7] > 24))
            ) {
              V[d]++;
            }
          }
        }
        for (let d = 0; d < N; d++) {
          V[d] /= tot;
          O[d] /= tot;
        }
        const S = V.map((v, d) => v - 0.05 * O[d]);
        let best = 0;
        for (let d = 0; d < N; d++) {
          if (S[d] > best) {
            best = S[d];
          }
        }
        let at = -1;
        for (let d = 0; d < N; d++) {
          if (S[d] >= Math.max(0.06, 0.4 * best)) {
            at = d;
            for (let e = d; e < Math.min(N, d + 5); e++) {
              if (S[e] > S[at]) {
                at = e;
              }
            }
            break;
          }
        }
        out.push({ d: at, v: at < 0 ? 0 : V[at], s: at < 0 ? 0 : S[at], o: at < 0 ? 0 : O[at], S, O });
      }
      return out;
    };
  const value = (r: Border[]) => r.reduce((q, o) => q + Math.max(0, o.s) ** 1.5, 0);
  let A = 0,
    R: Border[] = [],
    Q = -1,
    all: Range[] = [];
  const tryA = (a: number, st: number) => {
    const r = scan(a, st),
      q = value(r) - Math.abs(a) * 0.15;
    all.push([a, q]);
    if (q > Q) {
      Q = q;
      A = a;
      R = r;
    }
  };
  // la bonne teinte est celle qui donne les quatre côtés les plus nets
  // à score voisin, le cadre le plus petit : le couvercle du scanner autour du papier dessine aussi un rectangle
  const cand = tones.map((t) => {
      P = t;
      Q = -1;
      for (let g = -12; g <= 12; g += 2) {
        tryA((g * Math.PI) / 180, 6);
      }
      const d = (k: number) => Math.max(0, R[k].d);
      return { t, A, Q, S: (H - d(0) - d(2)) * (W - d(1) - d(3)) };
    }),
    top1 = Math.max(...cand.map((o) => o.Q)),
    win = cand.filter((o) => o.Q >= top1 * 0.72).sort((p, q) => p.S - q.S)[0],
    bp = win.t,
    bA = win.A;
  P = bp;
  Q = -1;
  for (let g = -2; g <= 2; g++) {
    tryA(bA + (g * Math.PI) / 180, 4);
  }
  const c0 = A;
  Q = -1;
  all = [];
  for (let g = -1; g <= 1.001; g += 0.2) {
    tryA(c0 + (g * Math.PI) / 180, 2);
  }
  {
    const ok = all.filter((o) => o[1] > Q - 0.02);
    A = ok.reduce((q, o) => q + o[0], 0) / ok.length;
    if (!scan(A, 1).some((o) => o.v >= 0.4)) {
      A = 0;
    }
  }
  R = scan(A, 1);
  // côté mal visible : on garde plus large plutôt que de couper dans l'image
  if (R.some((o) => o.v < 0.3)) {
    const F = scan(A, 1, true);
    R = R.map((o, k) => (o.v < 0.3 && F[k].d >= 0 && (o.d < 0 || F[k].d < o.d) ? { ...F[k], v: o.v } : o));
  }
  {
    // du sombre reste dehors sur une bonne largeur (un chapeau dans un ciel blanc) : le vrai bord est plus loin
    const F = scan(A, 1, true);
    R = R.map((o, k) => {
      if (o.d < 12 || o.o < 1.2 || o.v > 0.75) {
        return o;
      }
      let b = -1;
      for (let d = 2; d < o.d - 6; d++) {
        if (F[k].O[d] < o.o * 0.25 && F[k].S[d] > 0.05 && (b < 0 || F[k].S[d] > F[k].S[b])) {
          b = d;
        }
      }
      return b < 0 ? o : { ...o, d: b, v: Math.min(0.29, F[k].S[b]) };
    });
  }
  const lim = (k: number) => (R[k].d < 0 ? 0 : R[k].d + 1),
    top = -H / 2 + lim(0),
    left = -W / 2 + lim(1),
    bot = H / 2 - lim(2),
    right = W / 2 - lim(3),
    u = (left + right) / 2,
    v = (top + bot) / 2,
    c = Math.cos(A),
    s = Math.sin(A);
  if (right - left < W * 0.3 || bot - top < H * 0.3) {
    return null;
  }
  // un couloir de papier qui traverse tout le cadre : ce sont plusieurs photos
  let lane = false;
  const ways: [number, number, (i: number, j: number) => Range][] = [
    [bot - top, right - left, (i, j) => [left + j, top + i]],
    [right - left, bot - top, (i, j) => [left + i, top + j]],
  ];
  for (const [n, m, at] of ways) {
    const F: number[] = [];
    for (let i = 0; i < n; i++) {
      let w = 0,
        t = 0;
      for (let j = 2; j < m - 2; j += 2) {
        const [p, q] = at(i, j),
          x = Math.round(cx + p * c - q * s),
          y = Math.round(cy + p * s + q * c);
        if (x < 0 || y < 0 || x >= W || y >= H) {
          continue;
        }
        t++;
        if (L[y * W + x] > P - 16) {
          w++;
        }
      }
      F.push(t ? w / t : 1);
    }
    // de part et d'autre du couloir il doit y avoir de l'image, sinon c'est un ciel blanc
    const busy = (p: number, q: number) => F.slice(p, q).filter((v) => v < 0.6).length > n * 0.08;
    for (let i = Math.ceil(n * 0.12), run = 0; i < n * 0.88; i++) {
      run = F[i] > 0.96 ? run + 1 : 0;
      if (run > 2 && busy(0, i) && busy(i, F.length)) {
        lane = true;
      }
    }
  }
  return {
    cx: (cx + u * c - v * s) / K,
    cy: (cy + u * s + v * c) / K,
    w: (right - left) / K,
    h: (bot - top) / K,
    a: A,
    sides: R.map((o) => Number(o.v.toFixed(2))),
    P,
    lane,
  };
}

// Dernier réglage, sur l'image nette : chaque bord est poussé juste assez pour ne plus garder de filet blanc.
function trim(img: Img, r0: Rect) {
  const { width: W, height: H, data: D } = img,
    r = { ...r0 },
    z = Math.max(W, H) / 560,
    far = Math.ceil(4 * z + 4),
    lim = Math.min(r.w, r.h) * 0.015 + 2;
  const lum = (x: number, y: number) => {
    const X = Math.round(x),
      Y = Math.round(y);
    if (X < 0 || Y < 0 || X >= W || Y >= H) {
      return -1;
    }
    const i = 4 * (Y * W + X);
    return 0.3 * D[i] + 0.59 * D[i + 1] + 0.11 * D[i + 2];
  };
  // pour chaque tronçon du bord k : [place le long du bord, profondeur où le papier s'arrête]
  const edge = (k: number) => {
    const c = Math.cos(r.a),
      s = Math.sin(r.a),
      v = k % 2,
      A = v ? r.w : r.h,
      B = v ? r.h : r.w,
      sg = k < 2 ? -1 : 1,
      out: Range[] = [],
      N = 16;
    for (let q = 0; q < N; q++) {
      const t0 = B * (-0.48 + (0.96 * q) / N),
        t1 = B * (-0.48 + (0.96 * (q + 1)) / N),
        p: number[] = [];
      for (let d = -far; d <= far; d++) {
        const a: number[] = [];
        for (let t = t0; t < t1; t += 1.5) {
          const n = sg * (A / 2 - d),
            u = v ? n : t,
            w = v ? t : n,
            l = lum(r.cx + u * c - w * s, r.cy + u * s + w * c);
          if (l >= 0) {
            a.push(l);
          }
        }
        p.push(a.length > 3 ? a.sort((x, y) => x - y)[a.length >> 1] : -1);
      }
      const lo = p.slice(0, 4).filter((l) => l >= 0),
        hi = p.slice(-4).filter((l) => l >= 0);
      if (!lo.length || !hi.length) {
        continue;
      }
      const o = Math.max(...p.slice(0, far + 3)),
        i = hi.reduce((x, y) => x + y) / hi.length;
      if (o < 150 || o - i < 14) {
        continue;
      }
      let at = -1;
      for (let d = p.indexOf(o); d < p.length; d++) {
        if (p[d] >= 0 && p[d] < i + 0.25 * (o - i)) {
          at = d - far;
          break;
        }
      }
      if (at > -far) {
        out.push([(t0 + t1) / 2, at]);
      }
    }
    return out;
  };
  // pente commune aux quatre bords
  const sl: Range[] = [];
  for (let k = 0; k < 4; k++) {
    const e = edge(k),
      m: number[] = [];
    for (let i = 0; i < e.length; i++) {
      for (let j = i + 5; j < e.length; j++) {
        m.push((e[j][1] - e[i][1]) / (e[j][0] - e[i][0]));
      }
    }
    if (m.length > 12) {
      sl.push([m.sort((p, q) => p - q)[m.length >> 1] * (k === 0 || k === 3 ? 1 : -1), k % 2 ? r.h : r.w]);
    }
  }
  if (sl.length > 1) {
    const w = sl.reduce((q, o) => q + o[1], 0),
      a = sl.reduce((q, o) => q + o[0] * o[1], 0) / w;
    if (Math.abs(a) < 0.012) {
      r.a += a;
    }
  }
  const mv = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const e = edge(k)
      .map((o) => o[1])
      .sort((p, q) => p - q);
    if (e.length >= 6) {
      mv[k] = Math.max(-lim, Math.min(lim, e[Math.floor(e.length * 0.85)]));
    }
  }
  const u = (mv[1] - mv[3]) / 2,
    v = (mv[0] - mv[2]) / 2,
    c = Math.cos(r.a),
    s = Math.sin(r.a);
  r.cx += u * c - v * s;
  r.cy += u * s + v * c;
  r.w -= mv[1] + mv[3];
  r.h -= mv[0] + mv[2];
  return r;
}

// Bord invisible (ciel de la couleur du papier) : si l'image est sombre dans un coin, ce coin montre où passe le bord.
// On ne resserre jamais de plus de 3 % : au-delà, ce pourrait être un horizon sous un ciel blanc.
function corner(img: Img, r0: Rect, sides: number[]) {
  const { width: W, height: H, data: D } = img,
    r = { ...r0 };
  for (let k = 0; k < 4; k++) {
    if (sides[k] >= 0.45) {
      continue;
    }
    const c = Math.cos(r.a),
      s = Math.sin(r.a),
      v = k % 2,
      A = v ? r.w : r.h,
      B = v ? r.h : r.w,
      sg = k < 2 ? -1 : 1,
      far = Math.round(A * 0.03),
      need = Math.max(18, B * 0.035);
    let best: { d: number; run: number } | null = null;
    const at = (d: number, t: number) => {
      const n = sg * (A / 2 - d),
        u = v ? n : t,
        w = v ? t : n,
        X = Math.round(r.cx + u * c - w * s),
        Y = Math.round(r.cy + u * s + w * c);
      if (X < 0 || Y < 0 || X >= W || Y >= H) {
        return -1;
      }
      const i = 4 * (Y * W + X);
      return 0.3 * D[i] + 0.59 * D[i + 1] + 0.11 * D[i + 2];
    };
    for (const e of [-1, 1]) {
      if (sides[v ? (e < 0 ? 0 : 2) : e < 0 ? 1 : 3] < 0.5) {
        continue;
      } // le bord voisin doit être sûr
      for (let d = 2; d <= far; d++) {
        let run = 0,
          miss = 0;
        for (let t = 3; t < B * 0.5; t++) {
          const q = e * (B / 2 - t),
            o = Math.min(at(d - 3, q), at(d - 4, q)),
            i = Math.max(at(d + 2, q), at(d + 3, q));
          if (o > 150 && i >= 0 && o - i > 35) {
            run++;
          } else if (++miss > 2 + run * 0.1) {
            break;
          }
        }
        if (run >= need && (!best || run > best.run * 1.15)) {
          best = { d, run };
        }
      }
    }
    if (!best) {
      continue;
    }
    const m = best.d + 1,
      g = (sg * -m) / 2;
    r.cx += v ? g * c : -g * s;
    r.cy += v ? g * s : g * c;
    if (v) {
      r.w -= m;
    } else {
      r.h -= m;
    }
  }
  return r;
}

// À employer seulement quand la recherche habituelle n'a rien trouvé de net.
export function alone(img: Img, A: Analysis): (Rect & { sides: number[] }) | null {
  if (A.boxes.length && !A.page.length && A.boxes.every((b) => !b.why.length)) {
    return null;
  }
  // un petit cadre posé dans un plus grand n'est pas une deuxième photo
  const F = A.boxes.map((b) => b.full),
    free = A.boxes.filter(
      (_, i) =>
        !F.some((q, k) => {
          const o = F[i],
            dx = o.cx - q.cx,
            dy = o.cy - q.cy,
            c = Math.cos(q.a),
            s = Math.sin(q.a);
          return (
            k !== i &&
            q.w * q.h > o.w * o.h &&
            Math.abs(dx * c + dy * s) < q.w / 2 &&
            Math.abs(dy * c - dx * s) < q.h / 2
          );
        }),
    );
  if (free.filter((b) => !b.why.includes("contour incertain")).length > 1) {
    return null;
  }
  const r = single(img);
  return r && !r.lane && r.sides.filter((v) => v >= 0.4).length > 1 && r.w * r.h > 0.4 * img.width * img.height
    ? { ...corner(img, trim(img, r), r.sides), sides: r.sides }
    : null;
}
