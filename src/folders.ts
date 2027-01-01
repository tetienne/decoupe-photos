/** Nom d'une erreur du navigateur, comme « NotFoundError ». */
export const errorName = (e: unknown) => (e instanceof Error ? e.name : "");

// Les dossiers choisis sont retenus d'une ouverture à l'autre ; le navigateur redemande seulement l'accord.
export const idb = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) =>
  new Promise<T>((ok, ko) => {
    const o = indexedDB.open("decoupe-photos", 1);
    o.onupgradeneeded = () => o.result.createObjectStore("h");
    o.onerror = () => {
      ko(o.error ?? Error("indexedDB"));
    };
    o.onsuccess = () => {
      const q = fn(o.result.transaction("h", mode).objectStore("h"));
      q.onsuccess = () => {
        ok(q.result);
        o.result.close();
      };
      q.onerror = () => {
        ko(q.error ?? Error("indexedDB"));
      };
    };
  });
export const remember = async (k: string, h: FileSystemDirectoryHandle) =>
  idb("readwrite", (s) => s.put(h, k)).catch(() => {});
// Surveille un dossier : un fichier est chargé quand sa taille ne bouge plus et qu'il se lit en entier.
export const isImg = (n: string) => /^[^.~].*\.(jpe?g|png|bmp|webp)$/i.test(n);
interface Watch {
  onScan: (f: File) => unknown;
  /** fichier qu'on n'arrive pas à lire */
  onBad: (name: string) => void;
  onLost: () => void;
  skipExisting: boolean;
  every?: number;
}
export async function watchDir(
  d: FileSystemDirectoryHandle,
  { onScan, onBad, skipExisting, every = 1500, onLost }: Watch,
) {
  const seenF = new Map<string, string>(),
    last = new Map<string, string>(),
    tries = new Map<string, number>();
  let stop = false,
    running = false,
    timer = 0,
    first = true;
  // l'arrêt peut être demandé pendant une lecture
  const stopped = () => stop;
  const list = async () => {
    const out: [string, File, string][] = [];
    for await (const [n, h] of d.entries()) {
      if (h instanceof FileSystemFileHandle && isImg(n)) {
        try {
          const f = await h.getFile();
          out.push([n, f, `${f.size}:${f.lastModified}`]);
        } catch (e) {
          if (errorName(e) === "NotAllowedError") {
            throw e;
          }
        }
      }
    }
    return out.sort(
      (a, b) => a[1].lastModified - b[1].lastModified || a[0].localeCompare(b[0], undefined, { numeric: true }),
    );
  };
  const whole = async (f: File) => {
    try {
      (await createImageBitmap(f)).close();
      return true;
    } catch {
      return false;
    }
  };
  const tick = async () => {
    if (stopped() || running) {
      return;
    }
    running = true;
    clearTimeout(timer);
    try {
      for (const [n, f, sig] of await list()) {
        if (stopped()) {
          break;
        }
        if (first && skipExisting) {
          seenF.set(n, sig);
          continue;
        }
        if (seenF.get(n) === sig) {
          continue;
        }
        if (!f.size || last.get(n) !== sig) {
          last.set(n, sig);
          tries.delete(n);
          continue;
        }
        if (!(await whole(f))) {
          const k = (tries.get(n) ?? 0) + 1;
          tries.set(n, k);
          if (k < 20) {
            continue;
          }
          seenF.set(n, sig);
          onBad(n);
          continue;
        }
        seenF.set(n, sig);
        await onScan(f);
      }
      first = false;
    } catch (e) {
      if (errorName(e) === "NotAllowedError" || errorName(e) === "NotFoundError") {
        end();
        onLost();
      } else {
        console.error(e);
      }
    } finally {
      running = false;
      if (!stopped()) {
        timer = window.setTimeout(tick, every);
      }
    }
  };
  const vis = () => {
      if (!document.hidden) {
        void tick();
      }
    },
    end = () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", vis);
    };
  document.addEventListener("visibilitychange", vis);
  await tick();
  return end;
}

export const mtime = async (d: FileSystemDirectoryHandle, n: string) => {
  try {
    return (await (await d.getFileHandle(n)).getFile()).lastModified;
  } catch (e) {
    if (errorName(e) === "NotFoundError") {
      return null;
    }
    throw e;
  }
};
export async function write(d: FileSystemDirectoryHandle, name: string, blob: Blob, fresh: boolean) {
  const h = await d.getFileHandle(name, { create: true });
  let w: FileSystemWritableFileStream | null = null;
  try {
    w = await h.createWritable();
    await w.write(blob);
    await w.close();
  } catch (e) {
    await w?.abort().catch(() => {});
    if (fresh) {
      await d.removeEntry(name).catch(() => {});
    }
    throw e;
  }
  return mtime(d, name);
}
export async function firstFree(d: FileSystemDirectoryHandle, name: string) {
  let n = 1;
  const q = `${name.normalize("NFC").toLowerCase()}-`;
  for await (const f of d.keys()) {
    const l = f.normalize("NFC").toLowerCase(),
      m = l.startsWith(q) ? /^(\d{1,6})\.\w+$/.exec(l.slice(q.length)) : null;
    if (m) {
      n = Math.max(n, Number(m[1]) + 1);
    }
  }
  return n;
}
