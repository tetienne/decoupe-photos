import { $, mk, pen } from "./dom.ts";
import { alone, analyse, framed, isGray, plain, profile, type Rect, single, toGray } from "./detection/index.ts";
import { errorName, firstFree, idb, isImg, mtime, remember, watchDir, write } from "./folders.ts";
import { density, inherit, readCaption, readMeta, stamp, xmp } from "./metadata.ts";
import type { Area, Box, Lot, Point, Scan } from "./types.ts";
import { crc, zip, type ZipEntry } from "./zip.ts";

/* ---------- État ---------- */
const scans: Scan[] = [];
let cur: Scan | null = null,
  sel = -1,
  busy = false,
  dir: FileSystemDirectoryHandle | null = null,
  ids = 0,
  zipNext = 1;
const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};
zipNext = Number(store.get("decoupe-zip")) || 1;
// relit une valeur retenue par le navigateur ; null si elle manque ou si elle est abîmée
const recall = (k: string): unknown => {
  try {
    return JSON.parse(store.get(k) ?? "null");
  } catch {
    return null;
  }
};
const past = recall("decoupe-vus"),
  seen = new Set<unknown>(Array.isArray(past) ? past : []),
  mark = (f: File) => {
    seen.add(key(f));
    store.set("decoupe-vus", JSON.stringify([...seen].slice(-20000)));
  },
  key = (f: File) => [f.name, f.size, f.lastModified].join("|");
const say = (t: string, e = false) => {
  $("msg").textContent = t;
  $("msg").className = e ? "err" : "";
};
// le scan affiché, quand on sait qu'il y en a un
const here = () => {
  if (!cur) {
    throw Error("aucun scan affiché");
  }
  return cur;
};
type Memory = [Box[], boolean, boolean];
const mem = (s: Scan) => JSON.stringify([s.boxes, s.ok, s.touched] satisfies Memory),
  recollect = (t: string) => JSON.parse(t) as Memory;
// soft : étiquette ou quart de tour, qui ne remettent pas le cadre en doute
const snap = (soft = false) => {
  const s = here();
  s.hist.push(mem(s));
  if (s.hist.length > 100) {
    s.hist.shift();
  }
  lastVal = false;
  if (soft) {
    s.hold = true;
  } else {
    s.touched = true;
    s.ok = false;
  }
};
const frame = (i: number) => {
  const b = here().boxes[i];
  if (!b) {
    throw Error(`pas de photo ${i + 1}`);
  }
  return b;
};
// cadre placé à la main : les mesures de la page ne valent plus
const byHand = (b: Box) => {
  b.full = b.inn = null;
  b.why = [];
};
// sens de lecture : rangée par rangée, de gauche à droite
function order(B: Box[]) {
  const top = (b: Box) => b.cy - (Math.abs(Math.cos(b.a)) * b.h + Math.abs(Math.sin(b.a)) * b.w) / 2,
    rows: { cy: number; row: Box[] }[] = [];
  for (const b of [...B].sort((p, q) => top(p) - top(q))) {
    const r = rows.at(-1);
    if (r && top(b) < r.cy) {
      r.row.push(b);
    } else {
      rows.push({ cy: b.cy, row: [b] });
    }
  }
  return rows.flatMap((r) => r.row.sort((p, q) => p.cx - q.cx));
}
function runDetect(s: Scan) {
  const k = Math.min(1, 1400 / Math.max(s.W, s.H)),
    c = mk(s.W * k, s.H * k),
    x = pen(c);
  x.imageSmoothingQuality = "high";
  x.drawImage(s.view, 0, 0, c.width, c.height);
  const q = s.W / c.width;
  const I = x.getImageData(0, 0, c.width, c.height),
    up = (b: Rect): Rect => ({ cx: b.cx * q, cy: b.cy * q, w: b.w * q, h: b.h * q, a: b.a });
  const was = s.boxes,
    used = new Set<number>(),
    mine = was.filter((b) => !b.full);
  const A = analyse(I, { bg: $("bg").value, sens: Number($("sens").value) }),
    asis = plain(I, A),
    lone = !asis && $("edge").value === "cut" ? alone(I, A) : null;
  let found: { full: Rect; inn: Rect | null; torn: boolean; why: string[] }[] = A.boxes,
    { page } = A;
  if (lone) {
    const { cx, cy, w, h, a, sides } = lone,
      b = { cx, cy, w, h, a };
    page = [];
    found = [
      {
        full: b,
        inn: { ...b },
        torn: false,
        why: ["photo déjà découpée"].concat(Math.min(...sides) < 0.3 ? ["un bord est peu visible"] : []),
      },
    ];
  }
  if (asis) {
    const b = { cx: c.width / 2, cy: c.height / 2, w: c.width, h: c.height, a: 0 };
    page = [];
    found = [{ full: b, inn: null, torn: false, why: framed(I) < 10 ? ["photo entière ou tirage"] : [] }];
  }
  s.page = page;
  s.boxes = found.map((f): Box => {
    const full = up(f.full),
      inn = f.inn && up(f.inn);
    return {
      ...($("edge").value === "cut" ? (inn ?? full) : full),
      id: 0,
      rot: 0,
      full,
      inn,
      why: f.why,
      asis,
      tags: f.torn ? [TORN] : [],
    };
  });
  // un fichier rempli par une seule photo n'est pas un scan de la vitre : il gardera son nom
  s.lone = lone !== null || asis || (s.boxes.length === 1 && s.boxes.every((b) => b.w * b.h > 0.8 * s.W * s.H));
  if (!asis && $("bg").value === "light") {
    if (isGray(I.data)) {
      s.page.push("scan en niveaux de gris : à refaire en couleur");
    }
  }
  if (!asis && s.ppi && s.ppi < 250) {
    s.page.push(`scan à ${s.ppi} ppp seulement`);
  }
  for (const b of s.boxes) {
    const o = was.find((o) => !used.has(o.id) && Math.hypot(o.cx - b.cx, o.cy - b.cy) < 0.25 * Math.min(b.w, b.h));
    b.id = o ? o.id : ++ids;
    if (o) {
      b.rot = o.rot;
      b.tags = o.tags;
      if (o.cap !== undefined) {
        b.cap = o.cap;
      }
    }
    used.add(b.id);
  }
  // un cadre ajusté à la main n'est jamais remplacé
  const near = (b: Rect) => mine.some((o) => Math.hypot(o.cx - b.cx, o.cy - b.cy) < 0.35 * Math.min(o.w, o.h));
  s.boxes = [...mine, ...s.boxes.filter((b) => !mine.some((o) => o.id === b.id) && !near(b))];
  s.boxes = order(s.boxes);
  s.ok = s.touched = s.hold = false;
}
// Pourquoi ce scan mérite un regard
const whys = (b: Box) =>
  b.why.filter((w) => ($("edge").value === "cut" ? !w.startsWith("le papier") : !w.startsWith("bord blanc")));
// Légende : celle qu'on a tapée, sinon celle déjà inscrite dans une photo seule
const ownCap = (s: Scan) => (s.boxes.length === 1 ? s.cap : ""),
  capOf = (s: Scan, b: Box) => b.cap ?? ownCap(s);
function capField(b: Box, i: number) {
  const s = here(),
    e = document.createElement("textarea");
  let fresh = true;
  e.rows = 1;
  e.maxLength = 1000;
  e.placeholder = "Légende : qui, où, quand…";
  e.value = capOf(s, b);
  e.setAttribute("aria-label", `Légende, photo ${i + 1}`);
  e.onfocus = () => {
    fresh = true;
  };
  e.oninput = () => {
    if (fresh) {
      snap(true);
      fresh = false;
    }
    const t = e.value.replace(/\s*\n\s*/g, " ");
    if (t !== e.value) {
      e.value = t;
    }
    if (t.trim() === ownCap(s)) {
      delete b.cap;
    } else {
      b.cap = t.trim();
    }
    bar();
  };
  return e;
}
const TORN = "déchirée",
  WORN = "abîmée",
  TAGS = [TORN, WORN],
  tag = (i: number, t: string) => {
    snap(true);
    const b = frame(i),
      g = b.tags;
    b.tags = g.includes(t) ? g.filter((x) => x !== t) : [...g, t];
    render();
  };
function doubts(s: Scan) {
  if (s.ok) {
    return [];
  }
  const g: Record<string, number[]> = {};
  for (const [i, b] of s.boxes.entries()) {
    for (const w of whys(b)) {
      (g[w] ??= []).push(i + 1);
    }
  }
  return [
    ...s.page,
    ...(s.boxes.length || s.page.length ? [] : ["aucune photo trouvée"]),
    ...Object.entries(g).map(([w, n]) => `photo${n.length > 1 ? "s" : ""} ${n.join(", ")} : ${w}`),
  ];
}
// photo gardée entière, sans retouche : rien à découper
const SIDES = ["cx", "cy", "w", "h", "a"] as const,
  intact = ({ full, ...b }: Box) => full !== null && b.asis && !b.rot && SIDES.every((k) => b[k] === full[k]);
const HINT: Record<string, string | undefined> = {
  "photo entière ou tirage": "Photo à garder entière, ou vieux tirage sur une table ? Valider, ou tracer un cadre.",
  "photo déjà découpée": "Photo déjà découpée : vérifier les quatre bords.",
  "un bord est peu visible": "Un bord se confond avec le papier : le cadre est peut-être un peu large.",
  "contour incertain": "Le cadre suit-il bien les bords ? Sinon, tirer les ronds blancs.",
  "bord blanc incertain": "Reste-t-il du bord blanc, ou manque-t-il un morceau de l'image ?",
  "trop près d'une autre photo": "Une autre photo est tout près : vérifier que le cadre n'en prend pas un bout.",
  "bord blanc très inégal": "Le bord blanc est inégal : vérifier que l'image est entière.",
  "bord blanc trouvé sur 3 côtés seulement": "Un des quatre côtés est incertain : vérifier les quatre.",
  "coin manquant ou déchiré": "Un coin semble manquer : photo abîmée, ou cadre trop grand ?",
  "forme inhabituelle": "Photo très allongée : y en a-t-il deux dans le cadre ?",
  "touche le bord du scan": "La photo touche le bord du scan : elle est peut-être coupée.",
  "le papier dépasse du scan": "Le papier dépasse du scan : son bord est coupé.",
  "aucun fond visible autour": "Pas de fond visible autour : vérifier les quatre bords.",
  "une autre photo semble posée dessus": "Une autre photo semble posée dessus.",
};
const perfect = (s: Scan) => s.boxes.length > 0 && (s.ok || (!s.touched && !doubts(s).length)),
  sure = (s: Scan) => perfect(s) && !s.gone && (s.ok || (!s.hold && s.boxes.every((b) => b.full)));
// ce qui attend un geste de l'utilisateur
const need = (s: Scan) => s.gone || !perfect(s) || ($("auto").checked && !sure(s)),
  cls = (b: Box) => (here().ok ? "sure" : whys(b).length ? "doubt" : b.full ? "sure" : "mod");
const status = (s: Scan): [string, string] =>
  s.gone
    ? ["flag", "Fichier perdu"]
    : s.ok
      ? ["good", "Vérifié"]
      : !s.boxes.length || doubts(s).length
        ? ["flag", "À vérifier"]
        : s.touched
          ? ["modif", "Modifié"]
          : ["good", s.boxes.every(intact) ? "Entière" : "Parfait"];
let tally = 0,
  kept = 0,
  ac: AudioContext | null = null,
  unread: string[] = [],
  lastVal = false;
const backs: { s: Scan; i: number; ok: boolean }[] = [];
function beep(good: boolean) {
  if (!$("snd").checked) {
    return;
  }
  try {
    const a = (ac ??= new AudioContext()),
      t = a.currentTime;
    (good ? [660, 990] : [330, 247, 330]).forEach((f, i) => {
      const o = a.createOscillator(),
        g = a.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.15, t + i * 0.16);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.16 + 0.15);
      o.connect(g).connect(a.destination);
      o.start(t + i * 0.16);
      o.stop(t + i * 0.16 + 0.16);
    });
  } catch {}
}
const TITLE = document.title;
function verdict() {
  const s = cur,
    v = $("verdict");
  v.hidden = !s;
  document.title = s ? `${perfect(s) ? "✓ " : "⚠ "}Découpe photos` : TITLE;
  if (!s) {
    return;
  }
  const d = doubts(s),
    n = s.boxes.length,
    p = perfect(s);
  v.className = p ? "" : "warn";
  const m = !p && !d.length,
    t = $("vt"),
    e = document.createElement("small"),
    bad = s.boxes.map((b, i) => (whys(b).length ? i + 1 : 0)).filter(Boolean),
    others = scans.some((q) => q !== s && need(q));
  if (s.gone) {
    v.className = "warn";
    t.textContent = "⚠ Fichier du scan modifié ou supprimé : retirer ce scan de la liste, puis l'ajouter de nouveau.";
  } else {
    if (m) {
      v.className = "mod";
    }
    t.textContent =
      p && s.boxes.every(intact)
        ? "✓ Rien à découper : photo gardée telle quelle"
        : p
          ? `✓ ${s.ok ? "Vérifié" : "Découpage parfait"} : ${n} photo${n > 1 ? "s" : ""}`
          : m
            ? "✎ Modifié"
            : `⚠ À vérifier${bad.length ? ` : photo${bad.length > 1 ? "s" : ""} ${bad.join(", ")}` : ""}`;
    e.textContent = p
      ? need(s)
        ? "À valider pour l'enregistrer."
        : ""
      : m
        ? "Si le cadre convient, valider."
        : ((s.page
            .concat(n || s.page.length ? [] : ["Aucune photo trouvée : tracer un cadre à la souris."])
            .join(" · ") ||
            HINT[s.boxes.flatMap(whys)[0] ?? ""]) ??
          "");
    t.append(e);
  }
  t.title = t.textContent;
  $("okb").hidden = s.gone || (!need(s) && !others);
  $("okb").textContent =
    `${need(s) ? (s.boxes.length > 0 ? (others ? "C'est bon, scan suivant" : "C'est bon") : "Aucune photo ici, continuer") : "Prochain scan à vérifier"} ↵`;
  $("back").hidden = !backs.length;
}
function validate() {
  const s = cur,
    i = s ? scans.indexOf(s) : -1;
  if (!s || i < 0 || s.gone) {
    return;
  }
  if (!s.boxes.length) {
    if (!confirm("Aucune photo sur ce scan. Le retirer de la liste ?")) {
      return;
    }
    scans.splice(i, 1);
  } else {
    backs.push({ s, i, ok: s.ok });
    if (backs.length > 5) {
      backs.shift();
    }
    s.ok = true;
    lastVal = true;
  }
  cur = scans.slice(i).find(need) ?? scans.find(need) ?? scans[Math.min(i, scans.length - 1)] ?? null;
  sel = -1;
  render();
  count();
  void sweep();
}
// Revient au dernier scan validé, même s'il a déjà été enregistré et retiré : ses fichiers seront remplacés, pas doublés.
function goBack() {
  const b = backs.pop();
  if (!b) {
    return;
  }
  const i = scans.indexOf(b.s);
  if (i < 0) {
    scans.splice(Math.min(b.i, scans.length), 0, b.s);
    kept -= b.s.swept;
    if (b.s.auto) {
      tally -= b.s.swept;
    }
    b.s.swept = 0;
    b.s.auto = false;
  }
  b.s.ok = b.ok;
  b.s.hold = true;
  lastVal = false;
  cur = b.s;
  sel = -1;
  render();
  count();
}
// Enregistre puis retire de la liste les scans sans aucun doute
// Nom, année et mots-clés sont notés à l'arrivée du scan : les changer ensuite vaut pour la série suivante
const LOT: Lot = { name: "photo", year: "", kw: "" },
  KEYS = ["name", "year", "kw"] as const,
  WORD = { name: "le nom", year: "l'année", kw: "les mots-clés" },
  typed = { ...LOT };
let resumed = false;
const lotNow = (): Lot => {
  const l = { ...LOT };
  for (const k of KEYS) {
    l[k] = document.activeElement === $(k) ? typed[k] : $(k).value.trim() || LOT[k];
  }
  return l;
};
const lotText = (l: Lot) => [l.name === LOT.name ? "" : l.name, l.year, l.kw].filter(Boolean).join(" · ");
const yearOk = () => {
  const y = $("year").value.trim();
  return (
    !$("year").validity.badInput &&
    (!y || (/^\d{4}$/.test(y) && Number(y) >= 1840 && Number(y) <= new Date().getFullYear()))
  );
};
function relot(k: keyof Lot) {
  if (k === "year" && !yearOk()) {
    return;
  }
  const v = $(k).value.trim() || LOT[k],
    w = todo().filter((s) => s.lot[k] !== v);
  typed[k] = v;
  resumed = false;
  for (const s of w) {
    if (s.lot[k] === LOT[k]) {
      s.lot[k] = v;
    }
  }
  const old = w.filter((s) => s.lot[k] !== v),
    was = [...new Set(old.map((s) => s.lot[k]))].join(", "),
    n = old.length;
  if (
    n &&
    confirm(
      `${n} scan${n > 1 ? "s" : ""} en attente : ${WORD[k]} est « ${was} ».\n\nOK : ${n > 1 ? "ils passent" : "il passe"} à « ${v || "rien"} ».\nAnnuler : ${n > 1 ? "ils gardent" : "il garde"} « ${was} ». « ${v || "rien"} » servira aux prochains scans.`,
    )
  ) {
    for (const s of old) {
      s.lot[k] = v;
    }
  }
  savePrefs();
  count();
}
// 3. Les réglages reviennent à la prochaine ouverture
const KEPT = ["name", "year", "kw", "edge", "tone", "fmt", "bg", "sens"] as const;
let wantAuto = false;
const savePrefs = () => {
  store.set(
    "decoupe-reglages",
    JSON.stringify({
      ...Object.fromEntries(KEPT.map((k) => [k, $(k).value])),
      snd: $("snd").checked,
      auto: $("auto").checked || wantAuto,
    }),
  );
};
function loadPrefs() {
  const r = recall("decoupe-reglages");
  if (typeof r !== "object" || r === null) {
    return;
  }
  const p = r as Record<string, unknown>;
  for (const k of KEPT) {
    const e = $(k),
      v = p[k];
    if (typeof v === "string") {
      const was = e.value;
      e.value = v;
      // un choix qui n'existe plus dans la liste
      if (e instanceof HTMLSelectElement && e.selectedIndex < 0) {
        e.value = was;
      }
    }
  }
  if (!yearOk()) {
    $("year").value = "";
  }
  $("snd").checked = p["snd"] !== false;
  wantAuto = Boolean(p["auto"]) && canDir;
  Object.assign(typed, lotNow());
  resumed = Boolean(lotText(typed));
  if (resumed || wantAuto) {
    count();
  }
}
let sweeping = false;
async function sweep() {
  if (!$("auto").checked || !dir || busy || sweeping || svg?.onpointermove || !scans.some(sure)) {
    return;
  }
  sweeping = true;
  try {
    for (const s of scans.filter(sure)) {
      if (!done(s) && !(await save([s]))) {
        if (s.gone) {
          continue;
        }
        break;
      }
      const n = s.boxes.length,
        i = scans.indexOf(s);
      if (!done(s) || i < 0) {
        break;
      }
      tally += n;
      kept += n;
      s.swept = n;
      s.auto = true;
      scans.splice(i, 1);
      if (cur === s) {
        cur = scans.find(need) ?? scans[0] ?? null;
        sel = -1;
      }
    }
  } finally {
    sweeping = false;
    render();
    if (!$("msg").className) {
      count();
    }
  }
}
const reuse = () => {
  const d = scans.filter(done);
  if (
    d.length &&
    confirm(`Appliquer aussi ce réglage aux ${d.length} scans déjà enregistrés ? Leurs fichiers seront remplacés.`)
  ) {
    for (const s of d) {
      s.saved = null;
    }
  }
};
function edges() {
  reuse();
  for (const s of scans) {
    if (!done(s)) {
      for (const b of s.boxes) {
        if (b.full) {
          Object.assign(b, $("edge").value === "cut" ? (b.inn ?? b.full) : b.full);
        }
      }
    }
  }
  render();
}
async function add(files: File[], live = false) {
  const bad: string[] = [];
  let nb = 0;
  files = files.filter((f) => !scans.some((s) => key(s.file) === key(f)));
  const again = files.filter((f) => seen.has(key(f)));
  if (
    again.length &&
    !confirm(`${again.length} scan(s) déjà enregistré(s). Les ajouter encore créera des doublons. Continuer ?`)
  ) {
    files = files.filter((f) => !again.includes(f));
  }
  for (const f of files) {
    say(`Analyse ${++nb} sur ${files.length} : ${f.name}…`);
    await new Promise((r) => {
      setTimeout(r);
    });
    try {
      const b = await createImageBitmap(f),
        k = Math.min(1, 1800 / Math.max(b.width, b.height)),
        v = mk(b.width * k, b.height * k),
        x = pen(v);
      x.imageSmoothingQuality = "high";
      x.fillStyle = "#fff";
      x.fillRect(0, 0, v.width, v.height);
      x.drawImage(b, 0, 0, v.width, v.height);
      const W = b.width,
        H = b.height,
        lot = lotNow();
      b.close();
      const s: Scan = {
        file: f,
        W,
        H,
        view: v,
        thumb: mk(140, (140 * H) / W),
        boxes: [],
        page: [],
        hist: [],
        lot,
        ppi: await density(f),
        cap: await readCaption(f),
        ok: false,
        touched: false,
        hold: false,
        gone: false,
        lone: false,
        auto: false,
        swept: 0,
        saved: null,
        dir: null,
        files: {},
      };
      runDetect(s);
      if (again.includes(f)) {
        s.hold = true;
      }
      pen(s.thumb).drawImage(v, 0, 0, s.thumb.width, s.thumb.height);
      scans.push(s);
      if (!busy && (!cur || scans.length === 1 || (live && (cur.ok || done(cur))))) {
        cur = s;
        sel = -1;
      }
      if (!svg?.onpointermove) {
        render();
      }
      if (live) {
        beep(perfect(s));
      }
    } catch (e) {
      console.error(e);
      bad.push(f.name);
    }
  }
  if (!svg?.onpointermove) {
    render();
  }
  if (bad.length) {
    say(`Impossible de lire : ${bad.join(", ")}. Enregistrer ce scan en PNG ou en JPEG, puis réessayer.`, true);
  } else {
    count();
  }
  await sweep();
}
const total = () => scans.reduce((n, s) => n + s.boxes.length, 0);
// Un scan déjà enregistré n'est repris que si ses cadres ou les réglages ont changé.
const state = (s: Scan) => JSON.stringify(s.boxes),
  done = (s: Scan) => s.saved === state(s),
  todo = () =>
    scans.filter((s) => !done(s) && (s.boxes.length > 0 || (s.dir !== null && Object.keys(s.files).length > 0)));
const ready = () => todo().filter((s) => perfect(s) || !s.boxes.length);
function bar() {
  const l = ready(),
    n = l.reduce((k, s) => k + s.boxes.length, 0),
    t = l.length;
  $("save").disabled = busy || !t;
  $("save").textContent = n
    ? `Enregistrer ${n} photo${n > 1 ? "s" : ""}`
    : t
      ? "Mettre à jour le dossier"
      : "Enregistrer";
  $("save").title =
    !t && todo().length
      ? "Vérifier d'abord les scans orange."
      : "Enregistrer les scans parfaits et les scans vérifiés.";
  $("saveall").disabled = busy || !todo().length;
  $("clear").hidden = !scans.some(done);
  $("clear").disabled = $("dir").disabled = busy;
}
function count() {
  const n = total(),
    k = scans.length,
    t = tally ? ` ${tally} photo${tally > 1 ? "s" : ""} enregistrée${tally > 1 ? "s" : ""} automatiquement.` : "",
    w = scans.filter(need).length,
    l = lotText(lotNow()),
    q = l ? ` ${resumed ? "Repris de la dernière fois" : "Série en cours"} : ${l}.` : "",
    u = unread.length
      ? ` Illisible dans le dossier surveillé : ${unread.join(", ")}. À refaire en PNG ou en JPEG.`
      : "";
  if (!k) {
    say(
      (stopWatch ? `En attente de scans dans « ${inDir?.name} ».` : "Les photos restent sur cet ordinateur.") +
        t +
        q +
        (resumed ? " À changer pour une autre série." : "") +
        (wantAuto ? " L'enregistrement automatique reprendra avec la surveillance du dossier." : "") +
        u,
      Boolean(u),
    );
    return;
  }
  say(
    `Scan ${cur ? scans.indexOf(cur) + 1 : 0} sur ${k}, ${n} photo${n > 1 ? "s" : ""}. ${w ? `${w} scan${w > 1 ? "s" : ""} à vérifier.` : "Tout est bon, prêt à enregistrer."}${t}${q}${u}`,
    Boolean(u),
  );
}
const go = (i: number) => {
  const s = scans[i];
  if (!s) {
    return;
  }
  cur = s;
  sel = -1;
  render();
  count();
};
// Dessine une photo redressée. src couvre le scan entier, à l'échelle k.
function cut(src: CanvasImageSource, k: number, b: Box, z: number) {
  const odd = b.rot % 2,
    c = mk((odd ? b.h : b.w) * z, (odd ? b.w : b.h) * z),
    x = pen(c);
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = "high";
  x.translate(c.width / 2, c.height / 2);
  x.rotate((b.rot * Math.PI) / 2 - b.a);
  x.scale(z / k, z / k);
  x.drawImage(src, -b.cx * k, -b.cy * k);
  if ($("tone").value === "bw") {
    const d = x.getImageData(0, 0, c.width, c.height);
    toGray(d.data);
    x.putImageData(d, 0, 0);
  }
  return c;
}

/* ---------- Affichage ---------- */
const NS = "http://www.w3.org/2000/svg";
/** Photo agrandie : la partie visible du scan, et l'image nette quand elle est prête. */
interface Zoom {
  s: Scan;
  x: number;
  y: number;
  w: number;
  h: number;
  sharp: { c: HTMLCanvasElement; r: Area } | null;
}
let svg: SVGSVGElement | null = null,
  scale = 1,
  shown: Scan | null = null,
  zoom: Zoom | null = null,
  turning = false,
  tap = { i: -1, t: 0 };
// Agrandit une photo ; l'image nette vient du fichier d'origine
function zoomTo(i: number) {
  const s = cur,
    b = s?.boxes[i];
  if (!s || !b) {
    return;
  }
  const c = Math.abs(Math.cos(b.a)),
    k = Math.abs(Math.sin(b.a)),
    w = (b.w * c + b.h * k) * 1.16,
    h = (b.w * k + b.h * c) * 1.16,
    z: Zoom = { s, x: b.cx - w / 2, y: b.cy - h / 2, w, h, sharp: null };
  zoom = z;
  sel = i;
  render();
  const x = Math.max(0, Math.floor(z.x)),
    y = Math.max(0, Math.floor(z.y)),
    W = Math.min(s.W, Math.ceil(z.x + w)) - x,
    H = Math.min(s.H, Math.ceil(z.y + h)) - y,
    q = Math.min(1, scale * devicePixelRatio);
  createImageBitmap(s.file, x, y, W, H, {
    resizeWidth: Math.max(1, Math.round(W * q)),
    resizeHeight: Math.max(1, Math.round(H * q)),
    resizeQuality: "high",
  })
    .then((m) => {
      if (zoom === z) {
        z.sharp = { c: mk(m.width, m.height), r: [x, y, W, H] };
        pen(z.sharp.c).drawImage(m, 0, 0);
        if (!svg?.onpointermove) {
          render();
        }
      }
      m.close();
    })
    .catch(() => {});
}
const unzoom = () => {
    zoom = null;
    render();
  },
  twice = (i: number) => {
    const n = performance.now(),
      y = tap.i === i && n - tap.t < 400;
    tap = { i: y ? -1 : i, t: n };
    return y;
  };
// après un redessin, le clavier reste sur le même bouton
const keep = (box: HTMLElement, f: () => void) => {
  const a = document.activeElement,
    l = a && box.contains(a) ? (a.getAttribute("aria-label") ?? "on") : null,
    c = a instanceof HTMLTextAreaElement ? ([a.selectionStart, a.selectionEnd] as const) : null;
  f();
  if (l === null) {
    return;
  }
  const e = [...box.querySelectorAll<HTMLButtonElement | HTMLTextAreaElement>("button,textarea")].find((b) =>
    l === "on" ? b.classList.contains("on") : b.getAttribute("aria-label") === l,
  );
  e?.focus();
  if (c && e instanceof HTMLTextAreaElement) {
    e.setSelectionRange(...c);
  }
};
const el = (n: string, a: Record<string, string | number>, p: Element) => {
  const e = document.createElementNS(NS, n);
  for (const [k, v] of Object.entries(a)) {
    e.setAttribute(k, String(v));
  }
  p.append(e);
  return e;
};
const at = (b: Rect, u: number, v: number): Point => {
  const c = Math.cos(b.a),
    s = Math.sin(b.a);
  return [b.cx + u * c - v * s, b.cy + u * s + v * c];
};
function render() {
  const now = cur;
  if (zoom && zoom.s !== now) {
    zoom = null;
  }
  verdict();
  $("drop").hidden = Boolean(scans.length);
  $("unzoom").hidden = !zoom;
  const end = !scans.length && kept > 0;
  $("fin").hidden = !end;
  $("intro").hidden = end;
  $("back2").hidden = !backs.length;
  if (end) {
    $("fin1").textContent =
      `✓ ${stopWatch ? "" : "Terminé : "}${kept} photo${kept > 1 ? "s" : ""} enregistrée${kept > 1 ? "s" : ""}`;
    $("fin2").textContent =
      (dir ? `Dans le dossier « ${dir.name} ».` : "") + (stopWatch ? " En attente du prochain scan." : "");
  }
  const nw = scans.filter(need).length;
  $("qh").hidden = !scans.length;
  $("qn").textContent = `${nw} à vérifier · ${scans.length - nw} bon${scans.length - nw > 1 ? "s" : ""}`;
  bar();
  $("undo").disabled = !(now && now.hist.length > 0) && !(lastVal && backs.length);
  $("redo").disabled = $("redoall").disabled = !now;
  keep($("scans"), () => {
    $("list").replaceChildren(
      ...scans
        .filter((s) => !$("only").checked || s === now || need(s))
        .map((s) => {
          const b = document.createElement("button");
          b.className = `scan${s === now ? " on" : ""}`;
          const nm = document.createElement("span"),
            f = document.createElement("span"),
            q = document.createElement("span"),
            k = s.boxes.length,
            series = lotText(s.lot);
          nm.className = q.className = "nm";
          nm.textContent = `${done(s) ? "✓ " : ""}${s.file.name}`;
          [f.className, f.textContent] = status(s);
          // la série n'est rappelée que si elle diffère de celle affichée en haut
          q.textContent = `${k} photo${k > 1 ? "s" : ""}${series === lotText(lotNow()) ? "" : ` · ${series || "sans nom ni année"}`}`;
          b.append(s.thumb, nm, f, q);
          if (s === now) {
            b.setAttribute("aria-current", "true");
          }
          b.title = s.file.name;
          b.onclick = () => {
            go(scans.indexOf(s));
          };
          return b;
        }),
    );
  });
  const fresh = shown !== now;
  if (shown !== now) {
    shown = now;
    $("scans").querySelector(".on")?.scrollIntoView({ block: "nearest" });
  }
  const st = $("stage");
  st.replaceChildren();
  svg = null;
  if (now) {
    const R = st.getBoundingClientRect();
    const z = zoom ?? { x: 0, y: 0, w: now.W, h: now.H, sharp: null };
    st.className = zoom ? "zoomed" : "";
    scale = Math.min(R.width / z.w, R.height / z.h);
    const L = R.width / 2 - (z.x + z.w / 2) * scale,
      T = R.height / 2 - (z.y + z.h / 2) * scale,
      at4 = (x: number, y: number, w: number, h: number) =>
        `left:${L + x * scale}px;top:${T + y * scale}px;width:${w * scale}px;height:${h * scale}px`,
      css = at4(0, 0, now.W, now.H);
    now.view.style.cssText = css;
    const v = (svg = document.createElementNS(NS, "svg"));
    v.setAttribute("viewBox", `0 0 ${now.W} ${now.H}`);
    v.setAttribute("aria-label", `Scan ${now.file.name}`);
    v.style.cssText = css;
    st.append(now.view);
    if (z.sharp) {
      z.sharp.c.style.cssText = at4(...z.sharp.r);
      st.append(z.sharp.c);
    }
    st.append(v);
    v.onpointerdown = down;
    v.addEventListener("pointermove", (e) => {
      requestAnimationFrame(() => {
        if (cur && v === svg) {
          loupe(e);
        }
      });
    });
    v.addEventListener("pointerleave", () =>
      requestAnimationFrame(() => {
        $("loupe").hidden = true;
      }),
    );
  }
  $("loupe").hidden = true;
  draw();
  side();
  if (fresh && now) {
    const i = now.boxes.findIndex((b) => !now.ok && whys(b).length > 0);
    $("crops").scrollTop = 0;
    if (i > 0) {
      $("crops").children[i]?.scrollIntoView({ block: "nearest" });
    }
  }
}
const CORNERS: Point[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ],
  MIDDLES: Point[] = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
const TINT = { doubt: "#ff9a1f", sure: "#2fd27a", mod: "#fff" };
const outline = (b: Rect, d: number) => CORNERS.map(([u, v]) => at(b, u * (b.w / 2 + d), v * (b.h / 2 + d))),
  poly = (b: Rect, d: number) => outline(b, d).join(" ");
// Loupe : grossit l'endroit survolé dès que la souris approche du bord d'un cadre. Elle se range du côté opposé pour ne pas cacher la photo.
function loupe(e: PointerEvent) {
  const s = here(),
    c = $("loupe"),
    p = pt(e),
    near = s.boxes.some((b) => {
      const n = Math.sin(b.a),
        k = Math.cos(b.a),
        x = p[0] - b.cx,
        y = p[1] - b.cy,
        u = Math.abs(x * k + y * n) - b.w / 2,
        v = Math.abs(-x * n + y * k) - b.h / 2,
        g = 16 / scale;
      return Math.max(u, v) < g && Math.max(u, v) > -g;
    });
  c.hidden = !near;
  if (!near) {
    return;
  }
  const q = pen(c),
    z = (zoom ? 4 : 8) * scale,
    V = s.view.width / s.W;
  q.setTransform(1, 0, 0, 1, 0, 0);
  q.fillStyle = "#22262b";
  q.fillRect(0, 0, 400, 400);
  q.setTransform(z, 0, 0, z, 200 - p[0] * z, 200 - p[1] * z);
  q.save();
  q.scale(1 / V, 1 / V);
  q.drawImage(s.view, 0, 0);
  q.restore();
  if (zoom?.sharp) {
    q.drawImage(zoom.sharp.c, ...zoom.sharp.r);
  }
  const path = (b: Rect, d: number) => {
    for (const [x, y] of outline(b, d)) {
      q.lineTo(x, y);
    }
    q.closePath();
  };
  q.save();
  for (const b of s.boxes) {
    q.beginPath();
    q.rect(-1e5, -1e5, 2e5, 2e5);
    path(b, 0);
    q.clip("evenodd");
  }
  q.fillStyle = "#0b0d108c";
  q.fillRect(0, 0, s.W, s.H);
  q.restore();
  q.lineWidth = 5 / z;
  for (const b of s.boxes) {
    q.strokeStyle = TINT[cls(b)];
    q.beginPath();
    path(b, 2.5 / z);
    q.stroke();
  }
  const M = (c.parentElement ?? c).getBoundingClientRect(),
    S = $("stage").getBoundingClientRect();
  c.style.top = `${S.top - M.top}px`;
  c.style.left = `${e.clientX < S.left + S.width / 2 ? M.width - 212 : 8}px`;
}
function draw() {
  const s = cur,
    o = svg;
  if (!o || !s) {
    return;
  }
  o.replaceChildren();
  const r = 6 / scale;
  // tout ce qui sera coupé est assombri ; le trait passe juste à l'extérieur du cadre
  const m = el("mask", { id: "m", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: s.W, height: s.H }, o);
  el("rect", { width: s.W, height: s.H, fill: "#fff" }, m);
  for (const b of s.boxes) {
    el("polygon", { points: poly(b, 0), fill: "#000" }, m);
  }
  el("rect", { class: "veil", width: s.W, height: s.H, mask: "url(#m)" }, o);
  s.boxes.forEach((b, i) => {
    const g = el("g", { class: i === sel ? "sel" : "" }, o),
      X = b.w / 2,
      Y = b.h / 2;
    const rule = (name: string, p: Point, q: Point) =>
      el("line", { class: name, x1: p[0], y1: p[1], x2: q[0], y2: q[1] }, g);
    const P = poly(b, (i === sel ? 3 : 2.5) / scale),
      K = cls(b);
    el("polygon", { class: `box ${K}`, "data-i": i, points: P }, g);
    el("polygon", { class: "hair", points: poly(b, 0.5 / scale) }, g);
    // on peut attraper un côté n'importe où sur sa longueur
    for (const [u, v] of MIDDLES) {
      const p = at(b, u ? u * X : -X, v ? v * Y : -Y),
        q = at(b, u ? u * X : X, v ? v * Y : Y),
        flat = Math.abs(Math.sin(b.a)) < 0.7;
      el(
        "line",
        {
          class: "edge",
          "data-i": i,
          "data-h": `${u},${v}`,
          x1: p[0],
          y1: p[1],
          x2: q[0],
          y2: q[1],
          style: `cursor:${(u !== 0) === flat ? "ew" : "ns"}-resize`,
        },
        g,
      );
    }
    const no = at(b, -X + (i === sel ? 21 : 17) / scale, -Y + (i === sel ? 21 : 17) / scale);
    el(
      "circle",
      {
        class: "numc",
        cx: no[0],
        cy: no[1],
        r: 11 / scale,
        fill: TINT[K],
      },
      g,
    );
    el("text", { class: "num", x: no[0], y: no[1], "font-size": 14 / scale }, g).textContent = String(i + 1);
    if (i === sel && turning) {
      for (let n = 1; n < 6; n++) {
        const x = -X + (n * b.w) / 6,
          y = -Y + (n * b.h) / 6;
        rule("grid", at(b, x, -Y), at(b, x, Y));
        rule("grid", at(b, -X, y), at(b, X, y));
      }
      el("circle", { class: "numc", cx: b.cx, cy: b.cy, r: 30 / scale, fill: "#fff" }, g);
      el("text", { class: "num", x: b.cx, y: b.cy, "font-size": 15 / scale }, g).textContent =
        `${((b.a * 180) / Math.PI).toFixed(1).replace(".", ",")}°`;
    }
    if (i !== sel) {
      return;
    }
    const t = at(b, 0, -Y),
      k = at(b, 0, -Y + 30 / scale);
    rule("stem", t, k);
    const dot = (p: Point, h: string, z: number) => {
      el("circle", { class: "h", cx: p[0], cy: p[1], r: z }, g);
      el("circle", { class: "grab", "data-i": i, "data-h": h, cx: p[0], cy: p[1], r: 14 / scale }, g);
    };
    dot(k, "r", r * 1.2);
    for (const [u, v] of [...CORNERS, ...MIDDLES]) {
      dot(at(b, u * X, v * Y), `${u},${v}`, r);
    }
  });
}
function side() {
  keep($("crops"), cards);
}
function cards() {
  const now = cur;
  $("crops").replaceChildren(
    ...(now?.boxes ?? []).map((b, i) => {
      const s = here();
      const d = document.createElement("div");
      d.className = `crop${i === sel ? " on" : ""}`;
      const c = cut(s.view, s.view.width / s.W, b, Math.min(220 / Math.max(b.w, b.h), 1));
      c.title = "Double-clic : agrandir";
      c.onclick = () => {
        if (twice(i)) {
          zoomTo(i);
          return;
        }
        sel = i;
        draw();
        side();
      };
      const r = document.createElement("div"),
        n = document.createElement("span");
      n.textContent = `Photo ${i + 1}`;
      n.title = `${Math.round(b.w)} × ${Math.round(b.h)} pixels`;
      const g = document.createElement("div");
      g.className = "tags";
      const btn = (t: string, l: string, f: () => void) => {
        const e = document.createElement("button");
        e.textContent = t;
        e.title = l;
        e.setAttribute("aria-label", l);
        e.onclick = f;
        return e;
      };
      r.append(
        n,
        btn("⤢", `Agrandir, photo ${i + 1}`, () => {
          if (zoom && sel === i) {
            unzoom();
          } else {
            zoomTo(i);
          }
        }),
        btn("↻", `Pivoter d'un quart de tour, photo ${i + 1}`, () => {
          turn(i);
        }),
        btn("✕", `Supprimer le cadre, photo ${i + 1}`, () => {
          del(i);
        }),
      );
      const y = whys(b),
        q = document.createElement("p"),
        f = document.createElement("span");
      if (s.ok || !y.length) {
        f.className = "good";
        f.textContent = s.ok ? "Vérifié" : intact(b) ? "✓ Entière" : "✓ Parfait";
        if (cls(b) === "mod") {
          f.className = "modif";
          f.textContent = "Modifié";
        }
        q.append(f);
      } else {
        f.className = "flag";
        f.textContent = "À vérifier";
        q.append(f, `\n${y.map((w) => HINT[w] ?? w).join("\n")}`);
      }
      for (const t of TAGS) {
        const title = t.charAt(0).toUpperCase() + t.slice(1),
          e = btn(title, "Étiquette lue par LightCraft", () => {
            tag(i, t);
          });
        e.setAttribute("aria-pressed", String(b.tags.includes(t)));
        e.setAttribute("aria-label", `${title}, photo ${i + 1}`);
        g.append(e);
      }
      d.append(r, c, q, capField(b, i), g);
      return d;
    }),
  );
  if (now) {
    const e = document.createElement("button");
    e.textContent = "Retirer ce scan de la liste";
    e.onclick = () => {
      if (
        !done(now) &&
        now.boxes.length &&
        !confirm(
          "Ce scan a des photos non enregistrées. Le retirer quand même ? Le fichier du scan n'est pas supprimé.",
        )
      ) {
        return;
      }
      const i = scans.indexOf(now);
      scans.splice(i, 1);
      cur = scans[Math.min(i, scans.length - 1)] ?? null;
      sel = -1;
      render();
      count();
    };
    $("crops").append(e);
  }
}
const turn = (i: number) => {
    snap(true);
    const b = frame(i);
    b.rot = (b.rot + 1) % 4;
    render();
  },
  del = (i: number) => {
    snap();
    here().boxes.splice(i, 1);
    sel = -1;
    zoom = null;
    render();
    count();
  };
function pt(e: PointerEvent): Point {
  const R = (svg ?? $("stage")).getBoundingClientRect();
  return [(e.clientX - R.left) / scale, (e.clientY - R.top) / scale];
}
function down(e: PointerEvent) {
  const t = e.target,
    area = svg;
  if (e.button || !area || !(t instanceof SVGElement)) {
    return;
  }
  e.preventDefault();
  const s = here(),
    { h } = t.dataset,
    p0 = pt(e),
    before = mem(s),
    i = t.dataset["i"] === undefined ? -1 : Number(t.dataset["i"]),
    made = i < 0,
    b: Box = made
      ? {
          cx: p0[0],
          cy: p0[1],
          w: 0,
          h: 0,
          a: 0,
          rot: 0,
          id: ++ids,
          full: null,
          inn: null,
          why: [],
          asis: false,
          tags: [],
        }
      : frame(i),
    o = { ...b };
  if (!made) {
    sel = i;
    draw();
  }
  area.setPointerCapture(e.pointerId);
  let moved = false;
  const min = 12 / scale;
  area.onpointermove = (m) => {
    const p = pt(m),
      dx = p[0] - p0[0],
      dy = p[1] - p0[1];
    if (!moved && Math.hypot(dx, dy) * scale < 3) {
      return;
    }
    if (!moved) {
      if (made) {
        s.boxes.push(b);
        sel = s.boxes.length - 1;
      }
      s.touched = true;
      s.ok = false;
      lastVal = false;
      turning = h === "r";
    }
    moved = true;
    byHand(b);
    if (made) {
      b.w = Math.abs(dx);
      b.h = Math.abs(dy);
      b.cx = (p[0] + p0[0]) / 2;
      b.cy = (p[1] + p0[1]) / 2;
    } else if (!h) {
      b.cx = o.cx + dx;
      b.cy = o.cy + dy;
    } else if (h === "r") {
      const an = (q: Point) => Math.atan2(q[1] - o.cy, q[0] - o.cx);
      let d = an(p) - an(p0);
      d = Math.atan2(Math.sin(d), Math.cos(d));
      b.a = o.a + d / 4;
    } else {
      const [u = 0, v = 0] = h.split(",").map(Number),
        c = Math.cos(o.a),
        n = Math.sin(o.a),
        du = dx * c + dy * n,
        dv = -dx * n + dy * c;
      b.w = u ? Math.max(min, o.w + u * du) : o.w;
      b.h = v ? Math.max(min, o.h + v * dv) : o.h;
      [b.cx, b.cy] = at(o, (u * (b.w - o.w)) / 2, (v * (b.h - o.h)) / 2);
    }
    draw();
  };
  area.onpointerup = area.onpointercancel = () => {
    area.onpointermove = area.onpointerup = area.onpointercancel = null;
    turning = false;
    if (!moved && i >= 0 && !h && twice(i)) {
      if (zoom) {
        unzoom();
      } else {
        zoomTo(i);
      }
      return;
    }
    if (made && (!moved || Math.min(b.w, b.h) * scale < 40)) {
      if (moved) {
        s.boxes.pop();
        [, s.ok, s.touched] = recollect(before);
      }
      sel = -1;
    } else if (moved) {
      s.hist.push(before);
    }
    render();
    if (moved) {
      count();
    }
    void sweep();
  };
}

// Un cadre droit est calé sur les pixels du scan : la copie est alors exacte
const grid = (b: Box): Box => {
  if (b.a) {
    return b;
  }
  const w = Math.round(b.w),
    h = Math.round(b.h);
  return { ...b, w, h, cx: Math.round(b.cx - w / 2) + w / 2, cy: Math.round(b.cy - h / 2) + h / 2 };
};
const canDir = window.showDirectoryPicker !== undefined;
if (!canDir) {
  $("dir").hidden = true;
}
let inDir: FileSystemDirectoryHandle | null = null,
  stopWatch: (() => void) | null = null,
  oldIn: FileSystemDirectoryHandle | null = null,
  oldOut: FileSystemDirectoryHandle | null = null;
// le même dossier ne peut pas servir à la fois d'entrée et de sortie
const same = async (d: FileSystemDirectoryHandle, q: FileSystemDirectoryHandle | null) =>
  q !== null && (await d.isSameEntry(q));
const SAME = "Il faut deux dossiers différents : un pour les scans, un pour les photos découpées.";
async function pick() {
  if (!window.showDirectoryPicker) {
    return false;
  }
  try {
    const d = await window.showDirectoryPicker({ id: "photos", mode: "readwrite" });
    if (stopWatch && (await same(d, inDir))) {
      say(SAME, true);
      return false;
    }
    dir = d;
    oldOut = null;
    $("dir").textContent = `Photos : ${d.name}`;
    void remember("out", d);
    render();
    return true;
  } catch (e) {
    if (errorName(e) !== "AbortError") {
      console.error(e);
      say("Impossible d'ouvrir ce dossier. En choisir un autre, par exemple dans Images.", true);
    }
    return false;
  }
}

const watchLabel = () => {
  $("watch").textContent = stopWatch
    ? `Ne plus surveiller « ${inDir?.name} »`
    : oldIn
      ? `Reprendre la surveillance de « ${oldIn.name} »`
      : "Surveiller un dossier de scans";
  $("watch").classList.toggle("live", stopWatch !== null);
};
async function toggleWatch() {
  if (!window.showDirectoryPicker) {
    return;
  }
  if (stopWatch) {
    stopWatch();
    stopWatch = null;
    oldIn = null;
    watchLabel();
    count();
    return;
  }
  try {
    let d: FileSystemDirectoryHandle | null = null;
    if (oldIn) {
      const h = oldIn;
      oldIn = null;
      if ((await h.requestPermission({ mode: "read" })) === "granted") {
        d = h;
      }
    }
    d ??= await window.showDirectoryPicker({ id: "scans", mode: "read" });
    if ((await same(d, dir)) || (await same(d, oldOut))) {
      watchLabel();
      say(SAME, true);
      return;
    }
    let n = 0;
    for await (const [f, h] of d.entries()) {
      if (h instanceof FileSystemFileHandle && isImg(f) && !seen.has(key(await h.getFile()))) {
        n++;
      }
    }
    unread = [];
    const skipExisting =
      n > 0 &&
      !confirm(
        `« ${d.name} » contient ${n} image${n > 1 ? "s" : ""} pas encore enregistrée${n > 1 ? "s" : ""}. OK pour les charger, Annuler pour attendre seulement les nouveaux scans.`,
      );
    inDir = d;
    stopWatch = await watchDir(d, {
      skipExisting,
      onScan: async (f) => {
        if (!seen.has(key(f))) {
          await add([f], true);
        }
      },
      onBad: (bad) => {
        unread.push(bad);
        beep(false);
        count();
      },
      onLost: () => {
        stopWatch = null;
        oldIn = inDir;
        watchLabel();
        beep(false);
        say(
          "La surveillance s'est arrêtée : le dossier n'est plus accessible. Cliquer sur « Reprendre » pour relancer.",
          true,
        );
      },
    });
    void remember("in", d);
    watchLabel();
    if (wantAuto && (dir || (await restoreOut()))) {
      wantAuto = false;
      $("auto").checked = true;
      savePrefs();
      void sweep();
    }
    count();
  } catch (e) {
    watchLabel();
    if (errorName(e) !== "AbortError") {
      console.error(e);
      say("Impossible de surveiller ce dossier. En choisir un autre, par exemple Documents/Scans.", true);
    }
  }
}

async function restoreOut() {
  if (!oldOut) {
    return false;
  }
  const h = oldOut;
  oldOut = null;
  if (
    (await h.requestPermission({ mode: "readwrite" }).catch(() => "denied")) === "granted" &&
    !(stopWatch && (await same(h, inDir)))
  ) {
    dir = h;
    $("dir").textContent = `Photos : ${h.name}`;
    return true;
  }
  return false;
}
/** Renvoie false si rien n'a pu être enregistré ou si un problème est signalé. */
async function save(only: Scan[]) {
  if (busy) {
    return false;
  }
  if (!yearOk()) {
    $("year").focus();
    say("L'année doit avoir 4 chiffres, par exemple 1945. La case peut aussi rester vide.", true);
    return false;
  }
  if (canDir && !dir) {
    await restoreOut();
  }
  if (canDir && !dir && !(await pick())) {
    return false;
  }
  // un seul onglet enregistre à la fois
  busy = true;
  try {
    await navigator.locks.request("decoupe-photos", { ifAvailable: true }, async (l) => {
      if (l) {
        await saveNow(only);
      } else {
        say("Un autre onglet est en train d'enregistrer. Attendre qu'il ait fini, puis relancer.", true);
      }
    });
  } finally {
    busy = false;
    bar();
  }
  return !$("msg").className;
}
async function saveNow(list: Scan[]) {
  const n = list.reduce((k, s) => k + s.boxes.length, 0),
    files: ZipEntry[] = [],
    lost: string[] = [],
    next = new Map<FileSystemDirectoryHandle, Map<string, number>>(),
    clean = (t: string) => t.replace(/[\\/:*?"<>|]/g, "-") || "photo";
  let k = 0,
    ok = 0,
    name = "photo";
  busy = true;
  document.body.inert = true;
  bar();
  try {
    for (const s of list) {
      name = clean(s.lot.name);
      const date = s.lot.year ? `${s.lot.year}:07:01 12:00:00` : "",
        want = $("fmt").value,
        fmt = want !== "same" ? want : s.file.type === "image/jpeg" || /\.jpe?g$/i.test(s.file.name) ? "jpeg" : "png",
        ext = fmt === "png" ? ".png" : ".jpg";
      let bmp: ImageBitmap | null = null;
      if (s.boxes.length) {
        try {
          bmp = await createImageBitmap(s.file);
        } catch (e) {
          console.error(e);
          lost.push(s.file.name);
          s.gone = true;
          k += s.boxes.length;
          continue;
        }
      }
      try {
        if (s.dir) {
          try {
            await s.dir.keys().next();
          } catch (e) {
            if (dir && (await same(dir, s.dir).catch(() => true))) {
              throw e;
            }
            s.dir = null;
            s.files = {};
          }
        }
        const st = state(s),
          d = s.dir ?? dir;
        s.dir = d;
        s.saved = null;
        const own1 = s.lone && s.boxes.length === 1 ? s.file.name.replace(/\.\w+$/, "") : "";
        let from = new Map<string, number>();
        if (d) {
          from = next.get(d) ?? from;
          next.set(d, from);
          if (!own1 && !from.has(name)) {
            from.set(name, await firstFree(d, name));
          }
        }
        for (const b of s.boxes) {
          say(`Enregistrement ${++k} sur ${n}…`);
          const own = b.tags;
          let blob: Blob | null = null,
            again = 0;
          // rien à découper : le fichier d'origine est copié à l'identique, avec sa date et sa qualité
          if (intact(b) && !own.length && b.cap === undefined && s.file.type === `image/${fmt}`) {
            blob = s.file;
          } else if (bmp) {
            const c = cut(bmp, 1, grid(b), 1);
            blob = await new Promise<Blob | null>((r) => {
              c.toBlob(r, `image/${fmt}`, 0.95);
            });
            if (!blob) {
              throw Error("canvas");
            }
            const tags = [
              ...new Set([
                ...own,
                ...(own.length ? ["à réparer"] : []),
                ...s.lot.kw
                  .split(",")
                  .map((t) => t.trim().slice(0, 60))
                  .filter(Boolean),
              ]),
            ].slice(0, 40);
            // une seule photo dans le fichier : sa date, sa légende et ses mots-clés la suivent
            const q =
              s.boxes.length === 1
                ? inherit(await readMeta(s.file), c, grid(b), bmp, date, tags, own.length > 0, b.cap)
                : null;
            c.width = c.height = 0;
            blob = q
              ? await stamp(blob, s.ppi, q.date, q.xmp, q.tiff, q.iptc)
              : await stamp(blob, s.ppi, date, xmp(tags, own.length > 0, b.cap));
          }
          if (!blob) {
            throw Error("image");
          }
          // on ne remplace que nos propres fichiers, restés tels qu'on les a écrits
          const o = s.files[b.id],
            mine = o !== undefined && (!d || (await mtime(d, o.name)) === o.t);
          let f: string | null = o && mine ? o.name.replace(/\.\w+$/, "") + ext : null;
          if (d && f && f !== o?.name && (await mtime(d, f)) !== null) {
            f = null;
          }
          const fresh = f !== o?.name;
          // une photo redécoupée garde son nom, suivi de -2, -3… si ce nom est déjà pris
          while (!f) {
            if (own1) {
              f = own1 + (again++ ? `-${again}` : "") + ext;
            } else {
              const i = (d && from.get(name)) ?? zipNext++;
              from.set(name, i + 1);
              f = `${name}-${String(i).padStart(3, "0")}${ext}`;
            }
            if (d ? (await mtime(d, f)) !== null : files.some((z) => z.name === f)) {
              f = null;
            }
          }
          if (d) {
            const t = await write(d, f, blob, fresh);
            s.files[b.id] = { name: f, t };
            if (o && mine && o.name !== f) {
              await d.removeEntry(o.name);
            }
          } else {
            files.push({ name: f, blob, size: blob.size, crc: crc(new Uint8Array(await blob.arrayBuffer())) });
            s.files[b.id] = { name: f, t: null };
          }
          ok++;
        }
        if (d) {
          const gone = new Set<string>();
          for (const [id, o] of Object.entries(s.files)) {
            if (!s.boxes.some((b) => String(b.id) === id)) {
              if ((await mtime(d, o.name)) === o.t) {
                await d.removeEntry(o.name);
              }
              gone.add(id);
            }
          }
          s.files = Object.fromEntries(Object.entries(s.files).filter(([id]) => !gone.has(id)));
        }
        if (d) {
          s.saved = st;
          mark(s.file);
        }
      } finally {
        bmp?.close();
      }
    }
    if (!dir && files.length) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(zip(files));
      a.download = `${name}s.zip`;
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(a.href);
      }, 60000);
      for (const s of list) {
        if (!lost.includes(s.file.name)) {
          s.saved = state(s);
          mark(s.file);
        }
      }
      store.set("decoupe-zip", String(zipNext));
    }
    busy = false;
    render();
    if (lost.length) {
      say(
        `${ok} photo(s) enregistrée(s). Scans introuvables ou modifiés depuis leur ajout : ${lost.join(", ")}. À ajouter de nouveau.`,
        true,
      );
    } else {
      say(
        `${ok} photo${ok > 1 ? "s" : ""} enregistrée${ok > 1 ? "s" : ""} dans ${dir ? `le dossier « ${[...next.keys()].map((d) => d.name).join(" » et « ") || dir.name} »` : `${name}s.zip, dans les téléchargements. Pour écrire directement dans un dossier, ouvrir cette page avec Chrome ou Edge`}.${((w) => (w ? ` ${w} scan${w > 1 ? "s restent" : " reste"} à vérifier.` : ""))(scans.filter(need).length)}`,
      );
    }
  } catch (e) {
    console.error(e);
    busy = false;
    render();
    say(
      "L'enregistrement s'est arrêté. Vérifier que le dossier existe toujours et qu'il reste de la place, puis relancer : les scans marqués ✓ ne seront pas refaits.",
      true,
    );
  }
  document.body.inert = false;
}

/* ---------- Diagnostic ---------- */
// Mesures utiles pour comprendre un mauvais cadre, sans image ni texte personnel
const faults: string[] = [];
{
  const log = console.error,
    put = (e: unknown) => {
      faults.push(
        String(e instanceof Error ? (e.stack ?? e.message) : e)
          .replace(/(?:https?|file|blob):[^\s)]*?(:\d+:\d+)?(?=[\s)]|$)/g, "page$1")
          .slice(0, 400),
      );
      if (faults.length > 8) {
        faults.shift();
      }
    };
  console.error = (...a: unknown[]) => {
    put(a.find((e) => e instanceof Error) ?? a[0]);
    log(...a);
  };
  addEventListener("error", (e) => {
    put(e.error ?? e.message);
  });
  addEventListener("unhandledrejection", (e) => {
    put(e.reason);
  });
}
function diagnose() {
  const n1 = (v: number) => Math.round(v * 10) / 10,
    hide = (t: string) => {
      const names = [
        ...scans.map((s) => s.file.name),
        ...unread,
        dir?.name,
        inDir?.name,
        $("name").value.trim(),
        ...$("kw")
          .value.split(",")
          .map((k) => k.trim()),
      ]
        .filter((w): w is string => w !== undefined && w.length > 1)
        .sort((a, b) => b.length - a.length);
      return names.reduce((q, w) => q.split(w).join("…"), t);
    };
  const box = (b: Rect & { rot?: number }) => ({
      x: n1(b.cx),
      y: n1(b.cy),
      l: n1(b.w),
      h: n1(b.h),
      deg: Math.round((b.a * 18000) / Math.PI) / 100,
      ...(b.rot !== undefined && b.rot > 0 ? { rot: b.rot } : {}),
    }),
    one = (s: Scan) => ({
      px: [s.W, s.H],
      ppp: s.ppi,
      type: s.file.type.replace("image/", "") || "?",
      Mo: n1(s.file.size / 1e6),
      page: s.page,
      etat: [
        perfect(s) ? "parfait" : "a verifier",
        s.ok && "valide",
        s.touched && "modifie",
        s.hold && "retenu",
        s.gone && "introuvable",
        done(s) && "enregistre",
      ]
        .filter(Boolean)
        .join("+"),
      photos: s.boxes.map((b) => ({
        ...box(b),
        alertes: b.why,
        ...(b.asis ? { entiere: 1 } : {}),
        ...(b.tags.length ? { abimee: b.tags.length } : {}),
        ...(b.full ? {} : { manuel: 1 }),
      })),
    });
  const o = {
    outil: "decoupe-photos",
    page: document.lastModified,
    nav: navigator.userAgent,
    ecran: [innerWidth, innerHeight, devicePixelRatio],
    reglages: {
      ...Object.fromEntries((["edge", "tone", "fmt", "bg", "sens"] as const).map((k) => [k, $(k).value])),
      auto: $("auto").checked,
      annee: Boolean($("year").value),
      dossier: Boolean(dir),
      surveille: Boolean(stopWatch),
    },
    message: hide($("msg").textContent),
    erreurs: faults.map(hide),
    scans: scans.length,
    averifier: scans.filter(need).length,
  };
  if (!cur) {
    return o;
  }
  const s = cur,
    k = Math.min(1, 1400 / Math.max(s.W, s.H)),
    c = mk(s.W * k, s.H * k),
    x = pen(c, { willReadFrequently: true });
  x.imageSmoothingQuality = "high";
  x.drawImage(s.view, 0, 0, c.width, c.height);
  const I = x.getImageData(0, 0, c.width, c.height),
    W = I.width,
    H = I.height;
  const OFF = [-16, -10, -6, -4, -3, -2, -1, 0, 1, 2, 3, 4, 6, 10, 16],
    small = (b: Rect): Rect => ({ ...b, cx: b.cx * k, cy: b.cy * k, w: b.w * k, h: b.h * k }),
    prof = (b: Rect) =>
      Object.fromEntries(
        ["haut", "droite", "bas", "gauche"].map((m, v) => [m, OFF.map((d) => profile(I, small(b), v, d))]),
      );
  const all = { cx: W / 2, cy: H / 2, w: W, h: H, a: 0 };
  const [first] = s.hist;
  const trials = () => {
    const A = analyse(I, { bg: $("bg").value, sens: Number($("sens").value) }),
      r = single(I);
    return {
      page: A.page,
      cadres: A.boxes.map((b) => ({ papier: box(b.full), image: b.inn && box(b.inn), alertes: b.why })),
      entiere: plain(I, A),
      tirage: n1(Math.min(999, framed(I))),
      seule: r ? { ...box(r), bords: r.sides.map((v) => Math.round(v * 100) / 100), lane: r.lane } : null,
    };
  };
  const safe = () => {
    try {
      return trials();
    } catch (e) {
      return `erreur : ${String(e)}`;
    }
  };
  return {
    ...o,
    scan: { numero: scans.indexOf(s) + 1, ...one(s) },
    ...(first === undefined ? {} : { avant_modif: recollect(first)[0].map(box) }),
    echelle: Math.round(k * 1e4) / 1e4,
    profils: {
      lire: "[clarte, ecart, rouge-bleu] a chaque distance du bord, negatif = dans la photo",
      distances: OFF,
      bords: s.boxes.slice(0, 12).map(prof),
    },
    tour: Object.fromEntries(
      ["haut", "droite", "bas", "gauche"].map((m, v) => [m, [-2, -6, -12, -24].map((d) => profile(I, all, v, d))]),
    ),
    essais: safe(),
    autres: scans
      .filter((t) => t !== s)
      .slice(0, 30)
      .map((t) =>
        [t.boxes.length, perfect(t) ? "ok" : "?", ...new Set([...t.page, ...t.boxes.flatMap((b) => b.why)])].join(
          " | ",
        ),
      ),
  };
}
$("diag").onclick = async () => {
  const t = JSON.stringify(diagnose());
  try {
    await navigator.clipboard.writeText(t);
    say("Diagnostic copié, sans photo ni nom. À coller dans un message, en précisant ce qui ne va pas.");
  } catch {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([t], { type: "text/plain" }));
    a.download = "diagnostic.txt";
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
    }, 60000);
    say("Diagnostic enregistré dans les téléchargements : diagnostic.txt. Il ne contient ni photo ni nom.");
  }
};

/* ---------- Commandes ---------- */
$("year").max = String(new Date().getFullYear());
loadPrefs();
$("open").onclick = () => {
  $("file").click();
};
$("file").onchange = () => {
  void add([...($("file").files ?? [])]);
  $("file").value = "";
};
const again = () => {
  if (!cur) {
    return;
  }
  snap();
  runDetect(cur);
  sel = -1;
  render();
  count();
};
$("redoall").onclick = async () => {
  const l = scans.filter((s) => !done(s));
  let i = 0;
  document.body.inert = true;
  try {
    for (const s of l) {
      say(`Détection ${++i} sur ${l.length}…`);
      await new Promise((r) => {
        setTimeout(r);
      });
      s.hist.push(mem(s));
      runDetect(s);
    }
  } finally {
    document.body.inert = busy;
  }
  sel = -1;
  render();
  count();
};
$("more").onclick = () => {
  const o = $("opts");
  o.hidden = o.hidden === false;
  $("more").setAttribute("aria-expanded", String(!o.hidden));
  render();
};
$("open2").onclick = () => {
  $("file").click();
};
$("help").onclick = $("help2").onclick = () => {
  $("guide").showModal();
};
$("gclose").onclick = () => {
  $("guide").close();
};
if (canDir) {
  $("watch").onclick = toggleWatch;
  const folder = async (k: string) =>
    idb("readonly", (q) => q.get(k) as IDBRequest<FileSystemDirectoryHandle | undefined>);
  Promise.all([folder("in"), folder("out")])
    .then(([a, b]) => {
      if (!stopWatch && a) {
        oldIn = a;
        watchLabel();
      }
      if (!dir && b) {
        oldOut = b;
        $("dir").textContent = `Photos : ${b.name}`;
      }
    })
    .catch(() => {});
} else {
  $("watch").hidden = true;
}
// après un clic de souris, Entrée doit valider le scan et non recliquer sur le bouton
addEventListener("click", (e) => {
  if (e.detail && e.target instanceof Element && e.target.closest("button") && !$("guide").open) {
    blur();
  }
});
$("redo").onclick = $("sens").onchange = $("bg").onchange = again;
$("tone").onchange = $("fmt").onchange = () => {
  reuse();
  render();
};
$("save").onclick = async () => {
  await save(ready());
  void sweep();
};
$("saveall").onclick = async () => {
  await save(todo());
  void sweep();
};
$("okb").onclick = validate;
$("back").onclick = $("back2").onclick = goBack;
$("unzoom").onclick = unzoom;
$("only").onchange = render;
$("open3").onclick = () => {
  $("file").click();
};
// rend le clavier à la page : Entrée et les flèches agissent de nouveau sur le scan
const blur = () => {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
};
let mouse = false;
addEventListener(
  "pointerdown",
  () => {
    mouse = true;
  },
  true,
);
addEventListener(
  "keydown",
  () => {
    mouse = false;
  },
  true,
);
addEventListener("change", (e) => {
  const t = e.target;
  if (!(t instanceof HTMLElement) || t.matches("textarea")) {
    return;
  }
  const lotKey = KEYS.find((k) => k === t.id);
  if (lotKey) {
    relot(lotKey);
  } else {
    savePrefs();
  }
  if (mouse && t.matches("select,[type=checkbox]")) {
    t.blur();
  }
  render();
});
$("auto").onchange = async () => {
  wantAuto = false;
  if (!$("auto").checked) {
    return;
  }
  if (!canDir) {
    $("auto").checked = false;
    say("L'enregistrement automatique demande Chrome ou Edge.", true);
    return;
  }
  if (!dir && !(await restoreOut()) && !(await pick())) {
    $("auto").checked = false;
    return;
  }
  void sweep();
};
$("dir").onclick = pick;
$("edge").onchange = edges;
$("clear").onclick = () => {
  for (let i = scans.length; i--;) {
    const s = scans[i];
    if (s && done(s)) {
      s.swept = s.boxes.length;
      kept += s.swept;
      scans.splice(i, 1);
    }
  }
  if (cur && !scans.includes(cur)) {
    cur = scans[0] ?? null;
    sel = -1;
  }
  render();
  count();
};
const undo = () => {
  if (lastVal && backs.length) {
    goBack();
    return;
  }
  const was = cur?.hist.pop();
  if (cur && was !== undefined) {
    [cur.boxes, cur.ok, cur.touched] = recollect(was);
    sel = -1;
    render();
    count();
  }
};
$("undo").onclick = undo;
addEventListener("dragover", (e) => {
  e.preventDefault();
  document.body.classList.add("over");
});
addEventListener("dragleave", () => {
  document.body.classList.remove("over");
});
addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("over");
  void add([...(e.dataTransfer?.files ?? [])]);
});
addEventListener("resize", render);
addEventListener("beforeunload", (e) => {
  if (busy || todo().length) {
    e.preventDefault();
  }
});
const ARROWS: Record<string, Point | undefined> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
addEventListener("keydown", (e) => {
  const t = e.target,
    k = e.key,
    s = cur;
  if (
    busy ||
    document.body.inert ||
    $("guide").open ||
    !(t instanceof HTMLElement) ||
    (!s && !(lastVal && backs.length))
  ) {
    return;
  }
  if (t.matches("input,select,textarea")) {
    if (k === "Enter" && t.matches("[type=text],[type=number],textarea")) {
      e.preventDefault();
      t.blur();
    }
    return;
  }
  if (e.metaKey || e.ctrlKey) {
    if (k.toLowerCase() === "z" && !e.shiftKey) {
      e.preventDefault();
      undo();
    }
    return;
  }
  if (!s) {
    return;
  }
  const n = s.boxes.length,
    arrow = ARROWS[k];
  const hand = () => {
    e.preventDefault();
    snap();
    const b = frame(sel);
    byHand(b);
    return b;
  };
  if (arrow && e.shiftKey) {
    if (sel < 0) {
      return;
    }
    const b = hand();
    if (e.altKey) {
      b.w = Math.max(12 / scale, b.w + (arrow[0] * 2) / scale);
      b.h = Math.max(12 / scale, b.h + (arrow[1] * 2) / scale);
    } else {
      b.cx += (arrow[0] * 2) / scale;
      b.cy += (arrow[1] * 2) / scale;
    }
    render();
  } else if (sel >= 0 && (k === "," || k === ".")) {
    const b = hand();
    b.a += ((k === "." ? 1 : -1) * Math.PI) / 1800;
    render();
  } else if (arrow && arrow[0] !== 0) {
    e.preventDefault();
    go(scans.indexOf(s) + arrow[0]);
  } else if (arrow) {
    if (!n) {
      return;
    }
    e.preventDefault();
    sel =
      sel < 0
        ? arrow[1] > 0
          ? Math.max(
              0,
              s.boxes.findIndex((b) => !s.ok && whys(b).length > 0),
            )
          : n - 1
        : (sel + arrow[1] + n) % n;
    if (zoom) {
      zoomTo(sel);
    } else {
      draw();
      side();
    }
    $("crops").querySelector(".on")?.scrollIntoView({ block: "nearest" });
  } else if (k === "Enter") {
    if (t.closest("button") || e.repeat) {
      return;
    }
    e.preventDefault();
    validate();
  } else if (k === "Escape") {
    if (zoom) {
      unzoom();
    } else {
      sel = -1;
      draw();
      side();
    }
  } else if (k.toLowerCase() === "z" && n) {
    if (zoom) {
      unzoom();
    } else {
      zoomTo(
        sel < 0
          ? Math.max(
              0,
              s.boxes.findIndex((b) => whys(b).length),
            )
          : sel,
      );
    }
  } else if (sel >= 0 && (k === "Delete" || k === "Backspace")) {
    e.preventDefault();
    del(sel);
  } else if (sel >= 0 && k.toLowerCase() === "r") {
    turn(sel);
  } else if (sel >= 0 && k.toLowerCase() === "d") {
    tag(sel, TORN);
  } else if (sel >= 0 && k.toLowerCase() === "a") {
    tag(sel, WORN);
  }
});
render();
count();
