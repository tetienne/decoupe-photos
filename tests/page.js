import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
// Ouvre la page dans un navigateur, avec de vrais dossiers privés et des scans fabriqués sur place.
// Aucune photo n'est rangée dans le dépôt.
import { test as base, expect } from "@playwright/test";

const URL = "http://localhost/";

// S'exécute dans la page : window.T fabrique les scans et lit les dossiers.
function tools() {
  const random = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
  // une image grise et floue, comme un vieux tirage sans sujet ; en couleurs si on le demande
  const picture = (w, h, seed, colour) => {
    const r = random(seed),
      small = canvas(12, 12),
      x = small.getContext("2d"),
      c = canvas(w, h),
      y = c.getContext("2d");
    for (let i = 0; i < 144; i++) {
      const g = 45 + r() * 130;
      x.fillStyle = colour ? `hsl(${r() * 360} 75% ${25 + r() * 30}%)` : `rgb(${g + 6},${g},${g - 8})`;
      x.fillRect(i % 12, Math.floor(i / 12), 1, 1);
    }
    y.imageSmoothingQuality = "high";
    y.drawImage(small, 1, 1, 10, 10, 0, 0, w, h);
    return c;
  };
  const grain = (c, seed, size = 3) => {
    const r = random(seed),
      x = c.getContext("2d"),
      d = x.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < d.data.length; i += 4) {
      const n = (r() - 0.5) * size;
      for (let k = 0; k < 3; k++) {
        d.data[i + k] += n;
      }
    }
    x.putImageData(d, 0, 0);
  };
  const file = async (c, name, last = 1) => {
    const type = name.endsWith(".png") ? "image/png" : "image/jpeg",
      blob = await new Promise((done) => {
        c.toBlob(done, type, 0.95);
      });
    return new File([blob], name, { type, lastModified: last });
  };
  const PAPER = "rgb(236,226,204)";
  window.T = {
    file,
    picture,
    // photos : [{ x, y, w, h, deg, band }], centre et taille de l'image, sans le bord blanc
    scan(photos, { w = 1000, h = 1400, border = 18, seed = 7 } = {}) {
      const c = canvas(w, h),
        x = c.getContext("2d");
      x.fillStyle = "rgb(250,250,250)";
      x.fillRect(0, 0, w, h);
      photos.forEach((p, i) => {
        x.save();
        x.translate(p.x, p.y);
        x.rotate(((p.deg || 0) * Math.PI) / 180);
        x.fillStyle = PAPER;
        x.fillRect(-p.w / 2 - border, -p.h / 2 - border, p.w + 2 * border, p.h + 2 * border);
        x.drawImage(picture(p.w, p.h, seed + i), -p.w / 2, -p.h / 2);
        if (p.band) {
          x.fillStyle = PAPER;
          x.fillRect(-p.band / 2, -p.h / 2, p.band, p.h);
        }
        x.restore();
      });
      grain(c, seed);
      return c;
    },
    // une photo déjà découpée, avec un reste de papier autour (left : 0 si le côté gauche n'en a plus)
    leftover({ w = 800, h = 600, edge = 24, left = edge, seed = 3 } = {}) {
      const c = canvas(w + edge + left, h + 2 * edge),
        x = c.getContext("2d");
      x.fillStyle = PAPER;
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(picture(w, h, seed), left, edge);
      grain(c, seed);
      return c;
    },
    async list(dir) {
      const names = [];
      for await (const name of dir.keys()) {
        names.push(name);
      }
      return names.sort();
    },
    async put(dir, name, blob) {
      const out = await (await dir.getFileHandle(name, { create: true })).createWritable();
      await out.write(blob);
      await out.close();
    },
    get: async (dir, name) => (await dir.getFileHandle(name)).getFile(),
  };
}

const six = [
  { x: 260, y: 230, w: 300, h: 220, deg: 3 },
  { x: 730, y: 240, w: 320, h: 230, deg: -4 },
  { x: 250, y: 680, w: 290, h: 220, deg: 0 },
  { x: 740, y: 690, w: 220, h: 300, deg: 6 },
  { x: 260, y: 1140, w: 310, h: 230, deg: -2 },
  { x: 730, y: 1150, w: 300, h: 220, deg: 1.5 },
];

// La page publiée, avec une porte d'entrée : les tests voient ces noms, cachés dans son script
const NAMES = [
  "$",
  "add",
  "exif",
  "intact",
  "perfect",
  "readCaption",
  "readMeta",
  "save",
  "scans",
  "stamp",
  "todo",
  "turn",
];
async function inside() {
  const page = await readFile("index.html", "utf8"),
    end = page.lastIndexOf("})();\n</script>"),
    door = `Object.assign(window, { ${NAMES.join(", ")} });
      Object.defineProperty(window, "dir", { get: () => dir, set: (d) => { dir = d; } });`;
  expect(end).toBeGreaterThan(0);
  return page.slice(0, end) + door + page.slice(end);
}

const test = base.extend({
  // ce que répond l'utilisateur aux questions de la page, et les questions posées
  answers: async ({}, use) => use({ accept: true, asked: [] }),
  // un vrai profil, comme chez l'utilisateur : la fenêtre privée par défaut garde mal les dossiers choisis
  context: async ({ playwright, channel, viewport, locale }, use) => {
    const profile = await mkdtemp(join(tmpdir(), "decoupe-")),
      context = await playwright.chromium.launchPersistentContext(profile, { channel, viewport, locale });
    await use(context);
    await context.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  },
  page: async ({ context }, use) => use(context.pages()[0]),
  tool: async ({ page, answers }, use) => {
    const problems = [];
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("dialog", (d) => {
      answers.asked.push(d.message());
      return answers.accept ? d.accept() : d.dismiss();
    });
    await page.route("**/*", async (route) => {
      const url = route.request().url();
      if (url === URL) {
        return route.fulfill({ body: await inside(), contentType: "text/html" });
      }
      problems.push(`requête vers ${url}`);
      return route.abort();
    });
    page.start = async () => {
      await page.goto(URL);
      await page.evaluate(tools);
      await page.evaluate(async () => {
        const root = await navigator.storage.getDirectory();
        window.IN = await root.getDirectoryHandle("Scans", { create: true });
        window.OUT = await root.getDirectoryHandle("Famille", { create: true });
        window.showDirectoryPicker = (o) => Promise.resolve(o.id === "scans" ? window.IN : window.OUT);
      });
    };
    await page.start();
    await use(page);
    // la page ne doit ni planter, ni contacter Internet
    expect(problems).toEqual([]);
  },
});

export { expect, six, test, tools };
