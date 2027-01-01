import type { Rect } from "./detection/index.ts";
import { crc } from "./zip.ts";

/** Blocs d'informations trouvés dans un fichier. */
export interface Meta {
  tiff?: Uint8Array;
  xmp?: string;
  iptc?: Uint8Array;
}
/** Ce qu'il faut inscrire dans la photo découpée. */
interface Infos {
  tags: string[];
  bad: boolean;
  /** undefined : garder la légende d'origine */
  cap: string | undefined;
  desc: string;
  title: string | undefined;
  date: string;
  noDate: boolean;
  turned: boolean;
  b: Rect & { rot: number };
  W: number;
  H: number;
  w: number;
  h: number;
}

// Résolution inscrite dans le scan (0 si absente)
export async function density(f: File) {
  const v = new DataView(await f.slice(0, 65536).arrayBuffer()),
    n = v.byteLength;
  try {
    if (v.getUint32(0) === 0x89504e47) {
      for (let p = 8; p + 17 < n; p += 12 + v.getUint32(p)) {
        if (v.getUint32(p + 4) === 0x70485973) {
          return v.getUint8(p + 16) === 1 ? Math.round(v.getUint32(p + 8) * 0.0254) : 0;
        }
      }
    } else if (v.getUint16(0) === 0xffd8) {
      for (let p = 2; p + 16 < n && v.getUint8(p) === 255; p += 2 + v.getUint16(p + 2)) {
        const m = v.getUint16(p);
        if (m === 0xffe0 && v.getUint32(p + 4) === 0x4a464946) {
          const u = v.getUint8(p + 11),
            d = v.getUint16(p + 12);
          if (u && d > 1) {
            return Math.round(u === 2 ? d * 2.54 : d);
          }
        }
        if (m === 0xffda) {
          break;
        }
      }
    }
  } catch {}
  return 0;
}
// Lit les informations déjà présentes dans une photo : date, légende, mots-clés, visages
export async function readMeta(f: Blob) {
  const a = new Uint8Array(await f.slice(0, 8 << 20).arrayBuffer()),
    v = new DataView(a.buffer),
    n = a.length,
    o: Meta = {},
    is = (p: number, s: string) => {
      for (let i = 0; i < s.length; i++) {
        if (a[p + i] !== s.charCodeAt(i)) {
          return false;
        }
      }
      return true;
    },
    X = "http://ns.adobe.com/xap/1.0/\0";
  try {
    if (v.getUint32(0) === 0x89504e47) {
      for (let p = 8; p + 12 < n;) {
        const l = v.getUint32(p),
          q = p + 8;
        if (q + l > n) {
          break;
        }
        if (is(p + 4, "eXIf")) {
          o.tiff = a.slice(q, q + l);
        } else if (is(p + 4, "iTXt") && is(q, "XML:com.adobe.xmp\0") && a[q + 18] === 0) {
          let e = q + 20;
          e = a.indexOf(0, e) + 1;
          e = a.indexOf(0, e) + 1;
          o.xmp = new TextDecoder().decode(a.subarray(e, q + l));
        }
        p = q + l + 4;
      }
    } else if (v.getUint16(0) === 0xffd8) {
      for (let p = 2; p + 4 < n && a[p] === 255;) {
        const m = a[p + 1],
          l = v.getUint16(p + 2),
          q = p + 4,
          e = p + 2 + l;
        if (m === 0xda || e > n) {
          break;
        }
        if (m === 0xe1 && is(q, "Exif\0\0")) {
          o.tiff ??= a.slice(q + 6, e);
        } else if (m === 0xe1 && is(q, X)) {
          o.xmp ||= new TextDecoder().decode(a.subarray(q + X.length, e));
        } else if (m === 0xed && is(q, "Photoshop 3.0\0")) {
          o.iptc ??= a.slice(q + 14, e);
        }
        p = e;
      }
    }
  } catch (e) {
    console.error(e);
  }
  return o;
}
/** Étiquettes Exif : numéro et 12 octets bruts. */
type Tags = Map<number, Uint8Array<ArrayBuffer>>;

// Champs IPTC : [numéro, début, longueur]
function iptcFields(a: Uint8Array) {
  const v = new DataView(a.buffer, a.byteOffset, a.length),
    out: [number, number, number][] = [];
  for (let p = 0; p + 12 <= a.length && v.getUint32(p) === 0x3842494d;) {
    const id = v.getUint16(p + 4);
    let q = p + 6 + ((v.getUint8(p + 6) + 2) & ~1);
    const l = v.getUint32(q);
    q += 4;
    if (q + l > a.length) {
      break;
    }
    if (id === 0x404) {
      for (let r = q; r + 5 <= q + l && a[r] === 0x1c;) {
        const k = v.getUint16(r + 3);
        if (k & 0x8000 || r + 5 + k > q + l) {
          break;
        }
        out.push([v.getUint8(r + 1) * 1000 + v.getUint8(r + 2), r + 5, k]);
        r += 5 + k;
      }
    }
    p = q + ((l + 1) & ~1);
  }
  return out;
}
const utf = (b: Uint8Array) => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("windows-1252").decode(b);
  }
};
// Légende déjà inscrite dans le fichier
export async function readCaption(f: Blob) {
  try {
    const o = await readMeta(f);
    if (o.xmp) {
      const X = new DOMParser().parseFromString(o.xmp.replace(/\0/g, "").trim(), "text/xml"),
        e = X.getElementsByTagNameNS(XNS.dc, "description")[0],
        l = e ? [...e.getElementsByTagNameNS(XNS.rdf, "li")] : [],
        t = (l.find((q) => q.getAttribute("xml:lang")?.includes("default")) ?? l[0] ?? e)?.textContent.trim();
      if (t) {
        return t;
      }
    }
    if (o.iptc) {
      const c = iptcFields(o.iptc).find((q) => q[0] === 2120);
      if (c) {
        return utf(o.iptc.subarray(c[1], c[1] + c[2])).trim();
      }
    }
    return o.tiff ? exif(o.tiff, 1, 1, "").info.desc : "";
  } catch {
    return "";
  }
}
// Retire la légende du bloc IPTC quand elle a été changée
function dropCaption(a: Uint8Array) {
  const v = new DataView(a.buffer, a.byteOffset, a.length),
    parts: Uint8Array[] = [];
  let p = 0;
  while (p + 12 <= a.length && v.getUint32(p) === 0x3842494d) {
    const q = p + 6 + ((v.getUint8(p + 6) + 2) & ~1);
    const l = v.getUint32(q),
      e = q + 4 + ((l + 1) & ~1);
    if (v.getUint16(p + 4) !== 0x404) {
      parts.push(a.subarray(p, e));
    } else {
      const others: Uint8Array[] = [];
      for (const [k, r, n] of iptcFields(a.subarray(p, e))) {
        if (k !== 2120) {
          others.push(a.subarray(p + r - 5, p + r + n));
        }
      }
      const n = others.reduce((z, b) => z + b.length, 0),
        h = a.slice(p, q + 4);
      new DataView(h.buffer).setUint32(q - p, n);
      parts.push(h, ...others);
      if (n & 1) {
        parts.push(new Uint8Array(1));
      }
    }
    p = e;
  }
  const out = new Uint8Array(parts.reduce((z, b) => z + b.length, 0));
  let o = 0;
  for (const b of parts) {
    out.set(b, o);
    o += b.length;
  }
  return out;
}
// Recopie le bloc Exif pour la photo découpée : image déjà à l'endroit, nouvelles dimensions, sans l'ancienne vignette. Une année tapée remplace la date, sauf si elle est identique
function exif(t: Uint8Array, w: number, h: number, date: string, noDate = false, cap?: string) {
  const v = new DataView(t.buffer, t.byteOffset, t.length),
    le = v.getUint16(0) === 0x4949,
    u2 = (p: number) => v.getUint16(p, le),
    u4 = (p: number) => v.getUint32(p, le);
  if (u2(2) !== 42) {
    throw Error("exif");
  }
  const list = (p: number) => {
      const o: Tags = new Map(),
        n = u2(p);
      for (let i = 0; i < n; i++) {
        const q = p + 2 + 12 * i;
        o.set(u2(q), t.slice(q, q + 12));
      }
      return o;
    },
    text = (e: Uint8Array | undefined) => {
      if (!e) {
        return "";
      }
      const d = new DataView(e.buffer),
        n = d.getUint32(4, le),
        q = d.getUint32(8, le);
      return utf(n > 4 ? t.subarray(q, q + n) : e.subarray(8, 8 + n))
        .replace(/\0[^]*$/, "")
        .trim();
    };
  const a = list(u4(4)),
    sub = a.get(0x8769),
    x = sub ? list(new DataView(sub.buffer).getUint32(8, le)) : (new Map() as Tags),
    flip = a.get(274),
    info = {
      desc: text(a.get(270)),
      turned: flip !== undefined && new DataView(flip.buffer).getUint16(8, le) > 1,
      date: text(x.get(0x9003)),
    };
  if (date && info.date.startsWith(date.slice(0, 4))) {
    date = "";
  }
  const num = (m: Tags, k: number, z: number) => {
    const e = new Uint8Array(12),
      d = new DataView(e.buffer);
    d.setUint16(0, k, le);
    d.setUint16(2, z > 65535 || k === 0x8769 ? 4 : 3, le);
    d.setUint32(4, 1, le);
    if (z > 65535 || k === 0x8769) {
      d.setUint32(8, z, le);
    } else {
      d.setUint16(8, z, le);
    }
    m.set(k, e);
  };
  for (const k of [256, 257, 258, 259, 262, 273, 277, 278, 279, 282, 283, 296, 330, 513, 514]) {
    a.delete(k);
  }
  if (cap !== undefined) {
    a.delete(270);
  }
  if (a.has(274)) {
    num(a, 274, 1);
  }
  if (x.has(0xa002)) {
    num(x, 0xa002, w);
  }
  if (x.has(0xa003)) {
    num(x, 0xa003, h);
  }
  if (x.has(0xa001)) {
    num(x, 0xa001, 1);
  }
  if (date || noDate) {
    a.delete(306);
    for (const k of [0x9003, 0x9004, 0x9290, 0x9291, 0x9292, 0x9010, 0x9011, 0x9012]) {
      x.delete(k);
    }
  }
  const base = (t.length + 1) & ~1,
    ds = date ? 20 : 0,
    xp = base + ds,
    ap = xp + 6 + 12 * x.size + (date ? 12 : 0),
    out = new Uint8Array(ap + 6 + 12 * (a.size + (a.has(0x8769) ? 0 : 1))),
    d = new DataView(out.buffer);
  out.set(t);
  // l'ancienne vignette montre la photo d'avant la découpe
  const i1 = u4(u4(4) + 2 + 12 * u2(u4(4)));
  if (i1 && i1 + 2 < t.length) {
    const l = list(i1),
      g = (k: number) => {
        const e = l.get(k);
        return e ? new DataView(e.buffer).getUint32(8, le) : 0;
      };
    if (g(513)) {
      out.fill(0, g(513), g(513) + g(514));
    }
  }
  if (date) {
    out.set(new TextEncoder().encode(date), base);
    const e = new Uint8Array(12),
      z = new DataView(e.buffer);
    z.setUint16(0, 0x9003, le);
    z.setUint16(2, 2, le);
    z.setUint32(4, 20, le);
    z.setUint32(8, base, le);
    x.set(0x9003, e);
  }
  num(a, 0x8769, xp);
  const put = (p: number, m: Tags) => {
    d.setUint16(p, m.size, le);
    [...m]
      .sort(([i], [j]) => i - j)
      .forEach(([, e], i) => {
        out.set(e, p + 2 + 12 * i);
      });
  };
  put(xp, x);
  put(ap, a);
  d.setUint32(4, ap, le);
  return { tiff: out, info };
}
type Space = keyof typeof XNS;
const XNS = {
  rdf: "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
  dc: "http://purl.org/dc/elements/1.1/",
  xmp: "http://ns.adobe.com/xap/1.0/",
  photoshop: "http://ns.adobe.com/photoshop/1.0/",
  exif: "http://ns.adobe.com/exif/1.0/",
  tiff: "http://ns.adobe.com/tiff/1.0/",
  crs: "http://ns.adobe.com/camera-raw-settings/1.0/",
  note: "http://ns.adobe.com/xmp/note/",
  mwg: "http://www.metadataworkinggroup.com/schemas/regions/",
  area: "http://ns.adobe.com/xmp/sType/Area#",
  dim: "http://ns.adobe.com/xap/1.0/sType/Dimensions#",
};
// Complète le bloc XMP d'origine ; les visages suivent le nouveau cadre
function mergeXmp(src: string, infos: Infos): string {
  const { tags, bad, cap, desc, title, date, noDate, turned, b, W, H, w, h } = infos,
    X = new DOMParser().parseFromString((src || xmp(["x"])).replace(/\0/g, "").trim(), "text/xml"),
    all = (n: Space, k: string, r: Document | Element = X) => [...r.getElementsByTagNameNS(XNS[n], k)],
    D = all("rdf", "Description").find((e) => e.parentElement?.localName === "RDF"),
    R = D?.parentElement;
  if (!D || !R || X.querySelector("parsererror")) {
    return src ? mergeXmp("", infos) : "";
  }
  const tops = [...R.children],
    drop = (n: Space, ks?: string[]) => {
      for (const e of tops) {
        for (const q of [...e.attributes]) {
          if (q.namespaceURI === XNS[n] && (!ks || ks.includes(q.localName))) {
            e.removeAttributeNode(q);
          }
        }
        for (const q of [...e.children]) {
          if (q.namespaceURI === XNS[n] && (!ks || ks.includes(q.localName))) {
            q.remove();
          }
        }
      }
    };

  const make = (p: Element, n: Space, k: string) => p.appendChild(X.createElementNS(XNS[n], `${n}:${k}`)),
    bag = (k: string, t: string, l: string[], lang = false) => {
      const s = make(make(D, "dc", k), "rdf", t);
      for (const q of l) {
        const e = make(s, "rdf", "li");
        if (lang) {
          e.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:lang", "x-default");
        }
        e.textContent = q;
      }
    };
  if (!src) {
    all("dc", "subject")[0]?.remove();
  }
  drop("crs");
  drop("note");
  drop("tiff", ["Orientation", "ImageWidth", "ImageLength", "XResolution", "YResolution", "ResolutionUnit"]);
  drop("exif", ["PixelXDimension", "PixelYDimension", "ColorSpace"]);
  drop("xmp", ["Thumbnails"]);
  drop("photoshop", ["ICCProfile"]);
  const names: string[] = [];
  for (const reg of all("mwg", "Regions")) {
    const size = all("mwg", "AppliedToDimensions", reg)[0];
    for (const li of all("rdf", "li", reg)) {
      const ar = all("mwg", "Area", li)[0];
      if (!ar) {
        continue;
      }
      const get = (k: string) => Number(ar.getAttributeNS(XNS.area, k) || all("area", k, ar)[0]?.textContent || NaN),
        set = (k: string, z: string) => {
          const e = all("area", k, ar)[0];
          if (e) {
            e.textContent = z;
          } else {
            ar.setAttributeNS(XNS.area, `stArea:${k}`, z);
          }
        };
      const named = [li, ...all("rdf", "Description", li)].find((q) => q.hasAttributeNS(XNS.mwg, "Name")) ?? li,
        nm = named.getAttributeNS(XNS.mwg, "Name") || all("mwg", "Name", named)[0]?.textContent,
        C = Math.cos(b.a),
        S = Math.sin(b.a),
        dx = get("x") * W - b.cx,
        dy = get("y") * H - b.cy;
      let x = (dx * C + dy * S) / b.w + 0.5,
        y = (-dx * S + dy * C) / b.h + 0.5,
        rw = (get("w") * W) / b.w,
        rh = (get("h") * H) / b.h;
      for (let i = 0; i < b.rot; i++) {
        [x, y] = [1 - y, x];
        [rw, rh] = [rh, rw];
      }
      if (turned || !(x > 0 && x < 1 && y > 0 && y < 1) || !(rw > 0)) {
        if (turned && nm) {
          names.push(nm);
        }
        li.remove();
        continue;
      }
      set("x", x.toFixed(5));
      set("y", y.toFixed(5));
      set("w", Math.min(1, rw).toFixed(5));
      if (ar.hasAttributeNS(XNS.area, "h") || all("area", "h", ar).length) {
        set("h", Math.min(1, rh).toFixed(5));
      }
    }
    if (!all("rdf", "li", reg).length) {
      reg.remove();
    } else if (size) {
      for (const [k, z] of Object.entries({ w, h })) {
        const e = all("dim", k, size)[0];
        if (e) {
          e.textContent = String(z);
        } else {
          size.setAttributeNS(XNS.dim, `stDim:${k}`, String(z));
        }
      }
    }
  }
  const old = all("dc", "subject").flatMap((e) => all("rdf", "li", e).map((q) => q.textContent)),
    kw = [...new Set([...old, ...tags, ...names])];
  drop("dc", ["subject"]);
  if (kw.length) {
    bag("subject", "Bag", kw);
  }
  const txt = (k: string) => all("dc", k).some((e) => e.textContent.trim());
  if (cap !== undefined) {
    drop("dc", ["description"]);
    if (cap) {
      bag("description", "Alt", [cap], true);
    }
  } else if (desc && !txt("description")) {
    drop("dc", ["description"]);
    bag("description", "Alt", [desc], true);
  }
  if (title && !txt("title")) {
    drop("dc", ["title"]);
    bag("title", "Alt", [title], true);
  }
  if (date || noDate) {
    drop("photoshop", ["DateCreated"]);
    drop("exif", ["DateTimeOriginal", "DateTimeDigitized"]);
    drop("xmp", ["CreateDate", "ModifyDate", "MetadataDate"]);
    if (date) {
      D.setAttributeNS(XNS.photoshop, "photoshop:DateCreated", date.replace(/^(\d+):(\d+):(\d+) /, "$1-$2-$3T"));
    }
  }
  if (bad) {
    drop("xmp", ["Label"]);
    D.setAttributeNS(XNS.xmp, "xmp:Label", "Red");
  }
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>${new XMLSerializer().serializeToString(
    X.documentElement,
  )}<?xpacket end="w"?>`;
}
// Ce que la photo découpée hérite de la photo de départ
export function inherit(
  o: Meta,
  c: HTMLCanvasElement,
  b: Rect & { rot: number },
  bmp: ImageBitmap,
  date: string,
  tags: string[],
  bad: boolean,
  cap?: string,
) {
  if (!o.tiff && !o.xmp && !o.iptc) {
    return null;
  }
  const w = c.width,
    h = c.height,
    W = bmp.width,
    H = bmp.height,
    noDate = !date && b.w * b.h < (W * H) / 2;
  let tiff: Uint8Array | null = null,
    info = { desc: "", date: "", turned: false },
    iptc: Uint8Array | null = null,
    F: ReturnType<typeof iptcFields> = [];
  const old = o.iptc ?? new Uint8Array();
  if (o.tiff) {
    try {
      ({ tiff, info } = exif(o.tiff, w, h, date, noDate, cap));
    } catch (e) {
      console.error(e);
    }
  }
  try {
    F = iptcFields(old);
  } catch (e) {
    console.error(e);
  }
  const get = (k: number) =>
    F.filter((f) => f[0] === k)
      .map(([, p, l]) => utf(old.subarray(p, p + l)).trim())
      .filter(Boolean);
  const was = info.date || get(2055)[0] || "";
  if (date && was.startsWith(date.slice(0, 4))) {
    date = "";
  }
  if (F.length && !noDate) {
    iptc = old.slice();
    if (date) {
      for (const [k, p, l] of F) {
        if (k === 2055 && l === 8) {
          iptc.set(new TextEncoder().encode(date.slice(0, 10).replace(/:/g, "")), p);
        }
      }
    }
    if (cap !== undefined) {
      iptc = dropCaption(iptc);
    }
  }
  const q: Infos = {
    tags: [...get(2025), ...tags],
    bad,
    cap,
    desc: get(2120)[0] || info.desc,
    title: get(2005)[0],
    date,
    noDate,
    turned: info.turned,
    b,
    W,
    H,
    w,
    h,
  };
  let x = mergeXmp(o.xmp ?? "", q);
  if (x.length > 60000) {
    x = mergeXmp("", q);
  }
  if (tiff && tiff.length > 65000) {
    tiff = null;
    date ||= noDate ? "" : info.date;
  }
  if (!tiff && !date && !noDate && /^\d{8}$/.test(was)) {
    date = was.replace(/(....)(..)(..)/, "$1:$2:$3 12:00:00");
  }
  return { tiff, iptc, xmp: x, date };
}
// Inscrit la résolution et la date dans le fichier, sans toucher aux pixels
export function xmp(tags: string[], bad = false, cap = "") {
  const e = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  if (!tags.length && !cap) {
    return "";
  }
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/"${bad ? ' xmp:Label="Red"' : ""}>${tags.length ? `<dc:subject><rdf:Bag>${tags.map((t) => `<rdf:li>${e(t)}</rdf:li>`).join("")}</rdf:Bag></dc:subject>` : ""}${cap ? `<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${e(cap)}</rdf:li></rdf:Alt></dc:description>` : ""}</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
}
export async function stamp(
  blob: Blob,
  ppi: number,
  date: string,
  meta: string,
  tiff?: Uint8Array | null,
  iptc?: Uint8Array | null,
) {
  if (!ppi && !date && !meta && !tiff && !iptc) {
    return blob;
  }
  const u8 = (s: string) => new TextEncoder().encode(s);
  const a = new Uint8Array(await blob.arrayBuffer()),
    v = new DataView(a.buffer),
    tx = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
  const pack = (n: number, f: (d: DataView, b: Uint8Array) => void) => {
    const b = new Uint8Array(n);
    f(new DataView(b.buffer), b);
    return b;
  };
  if (!tiff && date) {
    tiff = pack(64, (d, b) => {
      b.set(tx("MM\0*"));
      d.setUint32(4, 8);
      d.setUint16(8, 1);
      d.setUint16(10, 0x8769);
      d.setUint16(12, 4);
      d.setUint32(14, 1);
      d.setUint32(18, 26);
      d.setUint16(26, 1);
      d.setUint16(28, 0x9003);
      d.setUint16(30, 2);
      d.setUint32(32, 20);
      d.setUint32(36, 44);
      b.set(tx(date), 44);
    });
  }
  if (v.getUint32(0) === 0x89504e47) {
    const chunk = (t: string, p: Uint8Array) =>
        pack(12 + p.length, (d, b) => {
          d.setUint32(0, p.length);
          b.set(tx(t), 4);
          b.set(p, 8);
          d.setUint32(8 + p.length, crc(b.subarray(4, 8 + p.length)));
        }),
      m = Math.round(ppi / 0.0254),
      out = [a.subarray(0, 33)];
    if (ppi) {
      out.push(
        chunk(
          "pHYs",
          pack(9, (d, b) => {
            d.setUint32(0, m);
            d.setUint32(4, m);
            b[8] = 1;
          }),
        ),
      );
    }
    if (tiff) {
      out.push(chunk("eXIf", tiff));
    }
    if (meta) {
      out.push(chunk("iTXt", u8(`XML:com.adobe.xmp\0\0\0\0\0${meta}`)));
    }
    for (let p = 33; p < a.length;) {
      const n = 12 + v.getUint32(p);
      if (v.getUint32(p + 4) !== 0x70485973) {
        out.push(a.subarray(p, p + n));
      }
      p += n;
    }
    return new Blob(out, { type: "image/png" });
  }
  if (v.getUint16(0) !== 0xffd8) {
    return blob;
  }
  const jfif = pack(18, (d, b) => {
    d.setUint16(0, 0xffe0);
    d.setUint16(2, 16);
    b.set(tx("JFIF\0"), 4);
    b[9] = b[10] = 1;
    b[11] = ppi ? 1 : 0;
    d.setUint16(12, ppi || 1);
    d.setUint16(14, ppi || 1);
  });
  const app1 =
      tiff &&
      pack(10 + tiff.length, (d, b) => {
        d.setUint16(0, 0xffe1);
        d.setUint16(2, 8 + tiff.length);
        b.set(tx("Exif\0\0"), 4);
        b.set(tiff, 10);
      }),
    rest = v.getUint16(2) === 0xffe0 ? 4 + v.getUint16(4) : 2;
  return new Blob(
    [
      a.subarray(0, 2),
      jfif,
      ...(app1 ? [app1] : []),
      ...(meta
        ? [
            (() => {
              const p = u8(`http://ns.adobe.com/xap/1.0/\0${meta}`);
              return pack(4 + p.length, (d, b) => {
                d.setUint16(0, 0xffe1);
                d.setUint16(2, p.length + 2);
                b.set(p, 4);
              });
            })(),
          ]
        : []),
      ...(iptc
        ? [
            pack(18 + iptc.length, (d, b) => {
              d.setUint16(0, 0xffed);
              d.setUint16(2, 16 + iptc.length);
              b.set(tx("Photoshop 3.0\0"), 4);
              b.set(iptc, 18);
            }),
          ]
        : []),
      a.subarray(rest),
    ],
    { type: "image/jpeg" },
  );
}
