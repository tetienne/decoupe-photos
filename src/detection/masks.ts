// Opérations sur des images noir et blanc : flou, épaississement, formes d'un seul tenant

// Le papier ancien est plus chaud (rouge > bleu) que le fond du scanner ; les ombres, elles, restent neutres.
export function boxBlur(a: Float32Array, W: number, H: number, r: number) {
  const t = new Float32Array(a.length),
    o = new Float32Array(a.length),
    n = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    let s = 0;
    for (let x = -r; x <= r; x++) {
      s += a[y * W + Math.min(W - 1, Math.max(0, x))];
    }
    for (let x = 0; x < W; x++) {
      t[y * W + x] = s / n;
      s += a[y * W + Math.min(W - 1, x + r + 1)] - a[y * W + Math.max(0, x - r)];
    }
  }
  const S = new Float64Array(W);
  for (let y = -r; y <= r; y++) {
    const p = Math.min(H - 1, Math.max(0, y)) * W;
    for (let x = 0; x < W; x++) {
      S[x] += t[p + x];
    }
  }
  for (let y = 0, p = 0; y < H; y++, p += W) {
    const a = Math.min(H - 1, y + r + 1) * W,
      b = Math.max(0, y - r) * W;
    for (let x = 0; x < W; x++) {
      o[p + x] = S[x] / n;
      S[x] += t[a + x] - t[b + x];
    }
  }
  return o;
}

// érosion (keep=1) ou dilatation (keep=0) par un carré ; hors image = même valeur que le bord
export function morph(m: Uint8Array, W: number, H: number, r: number, erode: boolean) {
  const t = new Uint8Array(W * H),
    o = new Uint8Array(W * H),
    v = erode ? 1 : 0;
  // t = 1 là où la fenêtre contient un pixel qui change le résultat (0 pour une érosion, 1 pour une dilatation)
  for (let y = 0, p = 0; y < H; y++, p += W) {
    let s = 0;
    for (let x = -r; x <= r; x++) {
      s += m[p + Math.min(W - 1, Math.max(0, x))] ^ v;
    }
    for (let x = 0; x < W; x++) {
      t[p + x] = s > 0 ? 1 : 0;
      s += (m[p + (x + r + 1 < W ? x + r + 1 : W - 1)] ^ v) - (m[p + (x - r > 0 ? x - r : 0)] ^ v);
    }
  }
  const S = new Int32Array(W);
  for (let y = -r; y <= r; y++) {
    const p = Math.min(H - 1, Math.max(0, y)) * W;
    for (let x = 0; x < W; x++) {
      S[x] += t[p + x];
    }
  }
  for (let y = 0, p = 0; y < H; y++, p += W) {
    const a = (y + r + 1 < H ? y + r + 1 : H - 1) * W,
      b = (y - r > 0 ? y - r : 0) * W;
    for (let x = 0; x < W; x++) {
      o[p + x] = (S[x] > 0 ? 1 : 0) ^ v;
      S[x] += t[a + x] - t[b + x];
    }
  }
  return o;
}

export function label(m: Uint8Array, W: number, H: number, v: number) {
  const L = new Int32Array(m.length),
    S = new Int32Array(m.length),
    out: { edge: boolean; px: Int32Array }[] = [];
  let id = 0;
  for (let i = 0; i < m.length; i++) {
    if (m[i] !== v || L[i]) {
      continue;
    }
    id++;
    let n = 0,
      p = 0,
      edge = false;
    S[n++] = i;
    L[i] = id;
    while (p < n) {
      const q = S[p++],
        x = q % W,
        y = (q - x) / W;
      if (!x || !y || x === W - 1 || y === H - 1) {
        edge = true;
      }
      if (x && m[q - 1] === v && !L[q - 1]) {
        L[q - 1] = id;
        S[n++] = q - 1;
      }
      if (x < W - 1 && m[q + 1] === v && !L[q + 1]) {
        L[q + 1] = id;
        S[n++] = q + 1;
      }
      if (y && m[q - W] === v && !L[q - W]) {
        L[q - W] = id;
        S[n++] = q - W;
      }
      if (y < H - 1 && m[q + W] === v && !L[q + W]) {
        L[q + W] = id;
        S[n++] = q + W;
      }
    }
    out.push({ edge, px: S.slice(0, n) });
  }
  return out;
}
