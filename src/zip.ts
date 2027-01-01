/* ---------- Export ---------- */
const CT = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) {
    n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  }
  return n;
});
export const crc = (a: Uint8Array) => {
  let c = -1;
  for (const b of a) {
    c = (CT[(c ^ b) & 255] ?? 0) ^ (c >>> 8);
  }
  return (c ^ -1) >>> 0;
};
export interface ZipEntry {
  name: string;
  blob: Blob;
  size: number;
  crc: number;
}
export function zip(files: ZipEntry[]) {
  const parts: BlobPart[] = [],
    entries: BlobPart[] = [],
    offsets: number[] = [];
  let off = 0;
  const d = new Date(),
    tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  // c : entrée du sommaire, placée à la fin ; elle redit où commence le fichier
  const hd = (f: ZipEntry, c: boolean, at = 0) => {
    const n = new TextEncoder().encode(f.name),
      b = new Uint8Array((c ? 46 : 30) + n.length),
      v = new DataView(b.buffer);
    let p = 0;
    const s = (x: number) => {
        v.setUint16(p, x, true);
        p += 2;
      },
      l = (x: number) => {
        v.setUint32(p, x, true);
        p += 4;
      };
    l(c ? 0x02014b50 : 0x04034b50);
    if (c) {
      s(20);
    }
    s(20);
    s(0x800);
    s(0);
    s(tm);
    s(dt);
    l(f.crc);
    l(f.size);
    l(f.size);
    s(n.length);
    s(0);
    if (c) {
      s(0);
      s(0);
      s(0);
      l(0);
      l(at);
    }
    b.set(n, p);
    return b;
  };
  for (const f of files) {
    offsets.push(off);
    const h = hd(f, false);
    parts.push(h, f.blob);
    off += h.length + f.size;
  }
  let n = 0;
  for (const [i, f] of files.entries()) {
    const h = hd(f, true, offsets[i]);
    entries.push(h);
    n += h.length;
  }
  const e = new Uint8Array(22),
    v = new DataView(e.buffer);
  v.setUint32(0, 0x06054b50, true);
  v.setUint16(8, files.length, true);
  v.setUint16(10, files.length, true);
  v.setUint32(12, n, true);
  v.setUint32(16, off, true);
  return new Blob([...parts, ...entries, e], { type: "application/zip" });
}
