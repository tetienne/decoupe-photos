// Fabrique des scans par calcul : aucune vraie photo. Même graine, même scan.
// Tailles en pixels de la copie que reçoit la détection : 1 400 px pour une page A4, soit 4,7 px par millimètre.
const W = 990,
  H = 1400,
  MM = 4.7;

const random = (seed) => {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  between = (r, a, b) => a + (b - a) * r(),
  ease = (t) => t * t * (3 - 2 * t);

// Bruit lisse : n cases sur le petit côté, valeurs de 0 à 1
function cloud(r, w, h, n) {
  const k = n / Math.min(w, h),
    cols = Math.ceil(w * k) + 2,
    V = Float32Array.from({ length: cols * (Math.ceil(h * k) + 2) }, r),
    o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const j = Math.floor(y * k),
      v = ease(y * k - j);
    for (let x = 0; x < w; x++) {
      const i = Math.floor(x * k),
        u = ease(x * k - i),
        p = j * cols + i,
        q = p + cols;
      o[y * w + x] = (V[p] * (1 - u) + V[p + 1] * u) * (1 - v) + (V[q] * (1 - u) + V[q + 1] * u) * v;
    }
  }
  return o;
}

// Une image en gris : paysage flou, quelques formes nettes, et souvent un ciel clair
function picture(r, w, h, sky, white) {
  const o = new Float32Array(w * h),
    layers = [
      [3, 1],
      [9, 0.5],
      [40, 0.25],
    ].map(([n, a]) => [cloud(r, w, h, n), a]),
    dark = between(r, 15, 50),
    range = between(r, 130, 185);
  for (let i = 0; i < o.length; i++) {
    o[i] = dark + range * clamp(layers.reduce((s, [c, a]) => s + (c[i] - 0.5) * a, 0) * 1.1 + 0.5, 0, 1);
  }
  for (let n = 3 + Math.floor(r() * 5); n--;) {
    const cx = r() * w,
      cy = r() * h,
      a = between(r, 0.04, 0.2) * w,
      b = between(r, 0.05, 0.25) * h,
      tone = between(r, -90, 90),
      round = r() < 0.6;
    for (let y = Math.max(0, Math.ceil(cy - b)); y < Math.min(h, cy + b); y++) {
      for (let x = Math.max(0, Math.ceil(cx - a)); x < Math.min(w, cx + a); x++) {
        if (!round || ((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 < 1) {
          o[y * w + x] = clamp(o[y * w + x] + tone, 12, 225);
        }
      }
    }
  }
  if (sky) {
    const edge = cloud(r, w, h, 5),
      deep = between(r, 0.2, 0.5) * h,
      fade = between(r, 4, 30);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const k = clamp((deep + (edge[x] - 0.5) * h * 0.2 - y) / fade + 0.5, 0, 1);
        o[y * w + x] += (white - sky - (y / h) * 30 - o[y * w + x]) * k;
      }
    }
  }
  return o;
}

/**
 * Dessine un scan. Chaque photo : centre, taille du papier, angle en degrés.
 * Renvoie l'image et, pour chaque photo, le rectangle attendu : l'image sans son bord blanc.
 */
export function draw({
  seed,
  photos,
  width = W,
  height = H,
  lid = [247, 247, 247],
  // papier : assombrissement et chaleur (rouge - bleu) par rapport au fond
  paper = [4, 20],
  border = [2.5, 4.5],
  dark = false,
  sky = null,
  shadow = 25,
  noise = 1.5,
  grad = 0,
  vignette = 0,
  gray = false,
  dust = 0,
  band = null,
  torn = 0,
}) {
  const r = random(seed),
    N = width * height,
    I = new Float32Array(N * 3),
    truth = [],
    base = dark ? [247, 247, 247] : lid,
    [dL, warm] = paper,
    sheet = [base[0] - dL, base[1] - dL - warm * 0.3, base[2] - dL - warm],
    tint = [base[0] / 247, ((1 - warm * 0.001) * base[1]) / 247, ((1 - warm * 0.0035) * base[2]) / 247];
  for (let i = 0; i < I.length; i++) {
    I[i] = lid[i % 3];
  }
  for (const [cx, cy, pw, ph, deg] of photos) {
    const b = border ? between(r, ...border) * MM : 0,
      w = Math.round(pw - 2 * b),
      h = Math.round(ph - 2 * b),
      P = picture(r, w, h, sky ? between(r, ...sky) : r() < 0.25 ? between(r, 20, 50) : 0, sheet[0]),
      a = (deg * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a),
      reach = Math.hypot(pw, ph) / 2 + 25;
    // distance au bord du papier : négative dedans, positive dehors
    const edge = (u, v) =>
      Math.max(
        Math.abs(u) - pw / 2,
        Math.abs(v) - ph / 2,
        // coin arraché, en biais
        torn ? (torn * Math.min(pw, ph) - (u + pw / 2) - (v + ph / 2)) * 0.7 : -Infinity,
      );
    truth.push({ cx, cy, w, h, a });
    for (let y = Math.max(0, Math.floor(cy - reach)); y < Math.min(height, cy + reach); y++) {
      for (let x = Math.max(0, Math.floor(cx - reach)); x < Math.min(width, cx + reach); x++) {
        const X = x + 0.5 - cx,
          Y = y + 0.5 - cy,
          u = X * c + Y * s,
          v = -X * s + Y * c,
          i = 3 * (y * width + x);
        const out = edge(u, v);
        // un scanner étale chaque bord sur deux pixels environ
        const cover = clamp(0.5 - out / 2, 0, 1);
        if (!dark && cover < 1) {
          // l'ombre tombe en bas à droite
          const far = Math.max(0, edge(u - 2, v - 2));
          for (let k = 0; k < 3; k++) {
            I[i + k] -= shadow * Math.exp(-far / 3) * (1 - cover);
          }
        }
        if (cover > 0) {
          const inside = clamp(0.5 - Math.max(Math.abs(u) - w / 2, Math.abs(v) - h / 2) / 2, 0, 1),
            gx = clamp(u + w / 2 - 0.5, 0, w - 1.001),
            gy = clamp(v + h / 2 - 0.5, 0, h - 1.001),
            p = Math.floor(gy) * w + Math.floor(gx),
            fx = gx % 1,
            fy = gy % 1,
            // bande de la couleur du papier, en travers de l'image
            bare = band && gy > h * band[0] && gy < h * (band[0] + band[1]),
            g = (P[p] * (1 - fx) + P[p + 1] * fx) * (1 - fy) + (P[p + w] * (1 - fx) + P[p + w + 1] * fx) * fy;
          for (let k = 0; k < 3; k++) {
            const colour = bare ? sheet[k] : sheet[k] * (1 - inside) + g * tint[k] * inside;
            I[i + k] += (colour - I[i + k]) * cover;
          }
        }
      }
    }
  }
  for (let n = dust; n--;) {
    const x0 = r() * width,
      y0 = r() * height,
      size = between(r, 0.6, 3.5),
      tone = dark ? 200 : between(r, 60, 190);
    for (let y = Math.max(0, Math.floor(y0 - size)); y < Math.min(height, y0 + size); y++) {
      for (let x = Math.max(0, Math.floor(x0 - size)); x < Math.min(width, x0 + size); x++) {
        if (Math.hypot(x - x0, y - y0) < size) {
          I.fill(tone, 3 * (y * width + x), 3 * (y * width + x) + 3);
        }
      }
    }
  }
  const data = new Uint8ClampedArray(N * 4).fill(255);
  for (let i = 0; i < N; i++) {
    const x = (i % width) / width - 0.5,
      y = Math.floor(i / width) / height - 0.5,
      fall = 1 - (vignette / 247) * 2 * (x * x + y * y) - (grad / 247) * (y + 0.5),
      light = [fall, fall, fall - (grad / 247) * (x + 0.5)];
    for (let k = 0; k < 3; k++) {
      // trois tirages : un bruit en cloche suffit, et ne dépend d'aucune bibliothèque
      data[4 * i + k] = I[3 * i + k] * light[k] + (r() + r() + r() - 1.5) * 2 * noise;
    }
    if (gray) {
      data.fill(0.3 * data[4 * i] + 0.59 * data[4 * i + 1] + 0.11 * data[4 * i + 2], 4 * i, 4 * i + 3);
    }
  }
  return { img: { width, height, data }, truth };
}

// Photos rangées en grille, un peu de travers
function grid(seed, rows, cols, { width = W, height = H, turn = 9, jit = 18 } = {}) {
  const r = random(seed + 9999);
  return Array.from({ length: rows * cols }, (_, n) => [
    (width * ((n % cols) + 0.5)) / cols + between(r, -jit, jit),
    (height * (Math.floor(n / cols) + 0.5)) / rows + between(r, -jit, jit),
    (width / cols) * between(r, 0.63, 0.75),
    (height / rows) * between(r, 0.63, 0.75),
    between(r, -turn, turn),
  ]);
}
// Six photos séparées d'un écart exact, en millimètres
const rows = (gap, turn = 0) =>
  Array.from({ length: 6 }, (_, n) => {
    const i = Math.floor(n / 2),
      j = n % 2;
    return [
      W / 2 + (j - 0.5) * (360 + gap * MM),
      H / 2 + (i - 1) * (336 + gap * MM),
      360,
      336,
      (i + j) % 2 ? turn : -turn,
    ];
  });
const six = (s) => grid(s, 3, 2),
  night = { dark: true, lid: [22, 22, 22] };

/** Cas mesurés. « bg » est le réglage du fond de scanner ; le reste va à draw(). */
export const CASES = {
  "papier jauni": (s) => ({ photos: six(s) }),
  "papier crème": (s) => ({ photos: six(s), paper: [4, 10] }),
  "papier presque blanc": (s) => ({ photos: six(s), paper: [4, 6] }),
  "papier blanc, un peu gris": (s) => ({ photos: six(s), paper: [8, 0] }),
  "papier blanc comme le fond": (s) => ({ photos: six(s), paper: [2, 0] }),
  "papier blanc, sans ombre": (s) => ({ photos: six(s), paper: [8, 0], shadow: 0 }),
  "sans bord blanc": (s) => ({ photos: six(s), border: null }),
  "bord blanc fin": (s) => ({ photos: six(s), border: [1, 1.8] }),
  "bord blanc large": (s) => ({ photos: six(s), border: [6, 9] }),
  "ciel pâle": (s) => ({ photos: six(s), sky: [10, 25] }),
  "ciel presque blanc": (s) => ({ photos: six(s), sky: [1, 9] }),
  "ciel pâle, sans bord blanc": (s) => ({ photos: six(s), sky: [5, 25], border: null }),
  "bande claire fine": (s) => ({ photos: six(s), band: [0.45, 0.07] }),
  "bande claire large": (s) => ({ photos: six(s), band: [0.4, 0.2] }),
  "coin déchiré": (s) => ({ photos: six(s), torn: 0.3 }),
  "petit coin déchiré": (s) => ({ photos: six(s), torn: 0.12 }),
  "une seule photo": (s) => ({ photos: [[420 + 50 * (s % 3), 540, 540, 384, 3 * (s % 3) - 4]] }),
  "une petite photo": (s) => ({ photos: [[420 + 50 * (s % 3), 540, 250, 180, 3 * (s % 3) - 4]] }),
  "photo presque aussi grande que la vitre": (s) => ({ photos: [[W / 2, H / 2, W - 56, H - 56, 0.4 * (s % 3)]] }),
  "photo plus grande que la vitre": () => ({ photos: [[W / 2, H / 2, W + 30, H + 40, 0]] }),
  "huit photos": (s) => ({ photos: grid(s, 4, 2, { jit: 12 }) }),
  "douze photos": (s) => ({ photos: grid(s, 4, 3, { jit: 9 }) }),
  "douze photos, papier presque blanc": (s) => ({ photos: grid(s, 4, 3, { jit: 9 }), paper: [4, 6] }),
  "très penchées": (s) => ({
    photos: [
      [287, 300, 335, 240, 22 + (s % 3) * 4],
      [706, 335, 310, 228, -33 - (s % 3) * 4],
      [300, 778, 323, 240, 45 - (s % 3)],
      [700, 838, 310, 250, -25],
      [480, 1197, 335, 228, 38],
    ],
  }),
  collées: () => ({ photos: rows(0) }),
  "collées, de travers": () => ({ photos: rows(0.5, 1) }),
  "collées, papier presque blanc": () => ({ photos: rows(0.2), paper: [4, 6] }),
  "à 1 mm": () => ({ photos: rows(1) }),
  "à 2 mm": () => ({ photos: rows(2, 0.3) }),
  "à 2 mm, papier blanc": () => ({ photos: rows(2, 0.3), paper: [8, 0] }),
  "à 3 mm": () => ({ photos: rows(3, 0.4) }),
  "à 5 mm": () => ({ photos: rows(5, 0.8) }),
  "tailles différentes, collées": () => ({
    photos: [
      [335, 420, 420, 300, 0],
      [683, 456, 276, 396, 0],
      [480, 1018, 480, 336, 5],
    ],
  }),
  "dépassent de la vitre": () => ({
    photos: [
      [197, 300, 430, 335, 0],
      [748, 420, 335, 250, 4],
      [796, 1137, 420, 335, 0],
      [300, 898, 335, 250, -6],
    ],
  }),
  "vitre en paysage": (s) => ({ photos: grid(s, 2, 3, { width: H, height: W }), width: H, height: W }),
  "éclairage inégal": (s) => ({ photos: six(s), grad: 10 }),
  "éclairage inégal, papier crème": (s) => ({ photos: six(s), grad: 16, paper: [4, 8] }),
  "coins sombres": (s) => ({ photos: six(s), vignette: 25 }),
  "fond chaud": (s) => ({ photos: six(s), lid: [247, 240, 228] }),
  "fond chaud, papier crème": (s) => ({ photos: six(s), lid: [247, 243, 236], paper: [5, 17] }),
  "fond gris": (s) => ({ photos: six(s), lid: [215, 215, 215] }),
  "fond saturé": (s) => ({ photos: six(s), lid: [258, 258, 258] }),
  "image bruitée": (s) => ({ photos: six(s), noise: 4 }),
  "image bruitée, papier presque blanc": (s) => ({ photos: six(s), noise: 4, paper: [4, 6] }),
  poussières: (s) => ({ photos: six(s), dust: 60 }),
  "poussières, papier presque blanc": (s) => ({ photos: six(s), dust: 60, paper: [4, 6] }),
  "scan en gris": (s) => ({ photos: six(s), paper: [10, 20], gray: true }),
  "scan en gris, papier blanc": (s) => ({ photos: six(s), gray: true, paper: [4, 0] }),
  "fond noir": (s) => ({ photos: six(s), ...night }),
  "fond noir, sans bord blanc": (s) => ({ photos: six(s), border: null, ...night }),
  "fond noir, à 3 mm": () => ({ photos: rows(3, 0.4), ...night }),
  "fond noir, collées": () => ({ photos: rows(0), ...night }),
  "fond gris foncé": (s) => ({ photos: six(s), dark: true, lid: [60, 60, 60] }),
  "vitre vide": () => ({ photos: [] }),
  "vitre vide et sale": () => ({ photos: [], grad: 10, dust: 20 }),
};
