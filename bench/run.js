// Mesure la détection sur des scans fabriqués, et compare avec les derniers résultats enregistrés.
//   npm run bench              la moitié des scans, en une minute environ ; échoue si la détection est moins sûre
//   npm run bench -- --full    tous les scans
//   npm run bench -- --save    tous les scans, puis enregistre les nouveaux résultats
//   npm run bench -- ciel      seulement les cas dont le nom contient « ciel », avec le détail
import { readFile, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { build } from "esbuild";
import { format } from "prettier";
import { CASES, draw } from "./scans.js";

const SEEDS = [1, 2, 3, 4],
  QUICK = 2,
  // un cadre est bon si chacun de ses coins est à moins de 7 px, sur 1 400
  NEAR = 7,
  FILE = new URL("results.json", import.meta.url),
  COUNTS = ["photos", "good", "perfect", "wrong", "needless", "scans", "perfectScans", "wrongScans"];

const corners = ({ cx, cy, w, h, a }) =>
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => [
    cx + (i * w * Math.cos(a) - j * h * Math.sin(a)) / 2,
    cy + (i * w * Math.sin(a) + j * h * Math.cos(a)) / 2,
  ]);
// plus grand écart entre les coins de deux cadres
const gap = (p, q) =>
  Math.max(...corners(p).map(([x, y]) => Math.min(...corners(q).map(([u, v]) => Math.hypot(x - u, y - v)))));

function measure(decide, name, seed) {
  const { img, truth } = draw({ seed, ...CASES[name](seed) }),
    { boxes, page } = decide(
      img,
      { bg: name.startsWith("fond noir") || name === "fond gris foncé" ? "dark" : "light", sens: 6 },
      true,
    ),
    // comme dans la page : le papier qui dépasse du scan n'a pas d'importance quand on retire le bord blanc
    found = boxes.map((b) => {
      const box = b.inn ?? b.full;
      return {
        why: b.why.filter((w) => !w.startsWith("le papier")),
        // la photo attendue la plus proche, et l'écart
        ...truth.reduce((best, t, i) => (gap(box, t) < best.gap ? { i, gap: gap(box, t) } : best), {
          i: -1,
          gap: Infinity,
        }),
      };
    }),
    good = found.filter((f) => f.gap < NEAR),
    sure = boxes.length > 0 && !page.length && found.every((f) => !f.why.length),
    right = good.length === truth.length && found.length === truth.length;
  return {
    name,
    seed,
    photos: truth.length,
    good: new Set(good.map((f) => f.i)).size,
    perfect: found.filter((f) => !f.why.length).length,
    wrong: found.filter((f) => !f.why.length && f.gap >= NEAR).length,
    needless: good.filter((f) => f.why.length).length,
    scans: 1,
    perfectScans: sure ? 1 : 0,
    wrongScans: sure && !right ? 1 : 0,
    detail: [...page, ...found.map((f) => [f.gap.toFixed(1), ...f.why].join(" "))],
  };
}

async function worker() {
  const { decide } = await import(workerData);
  parentPort.on("message", (job) => {
    if (!job) {
      parentPort.close();
      return;
    }
    parentPort.postMessage(measure(decide, ...job));
  });
}

async function measureAll(names, seeds) {
  const { outputFiles } = await build({
      entryPoints: ["src/detection/index.ts"],
      bundle: true,
      write: false,
      format: "esm",
      target: "es2024",
    }),
    code = `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString("base64")}`,
    jobs = names.flatMap((name) => seeds.map((seed) => [name, seed])),
    results = [];
  await Promise.all(
    Array.from(
      { length: Math.min(jobs.length, availableParallelism()) },
      () =>
        new Promise((ok, ko) => {
          const w = new Worker(new URL(import.meta.url), { workerData: code });
          w.on("message", (r) => {
            results.push(r);
            w.postMessage(jobs.shift());
          });
          w.on("error", ko);
          w.on("exit", ok);
          w.postMessage(jobs.shift());
        }),
    ),
  );
  return results;
}

const sum = (list) => Object.fromEntries(COUNTS.map((k) => [k, list.reduce((n, r) => n + r[k], 0)]));

async function main() {
  const args = process.argv.slice(2),
    save = args.includes("--save"),
    word = args.find((a) => !a.startsWith("--")),
    names = Object.keys(CASES).filter((n) => !word || n.includes(word)),
    seeds = save || word || args.includes("--full") ? SEEDS : SEEDS.slice(0, QUICK),
    results = await measureAll(names, seeds),
    now = Object.fromEntries(names.map((n) => [n, sum(results.filter((r) => r.name === n))])),
    // results.json : pour chaque cas, une ligne de nombres par scan, dans l'ordre de SEEDS et de COUNTS
    known = JSON.parse(await readFile(FILE, "utf8").catch(() => "{}")),
    before = Object.fromEntries(
      names
        .filter((n) => known[n])
        .map((n) => [
          n,
          sum(known[n].slice(0, seeds.length).map((l) => Object.fromEntries(COUNTS.map((k, i) => [k, l[i]])))),
        ]),
    );
  const show = (n) => {
    const r = now[n],
      old = before[n],
      change = (k) => (old && old[k] !== r[k] ? ` (avant ${old[k]})` : "");
    return {
      "bien découpées": `${r.good}/${r.photos}${change("good")}`,
      parfaites: `${r.perfect}${change("perfect")}`,
      "à tort": `${r.wrong}${change("wrong")}`,
      "scans parfaits": `${r.perfectScans}/${r.scans}${change("perfectScans")}`,
      "scans à tort": `${r.wrongScans}${change("wrongScans")}`,
    };
  };
  console.table(Object.fromEntries(names.map((n) => [n, show(n)])));
  if (word) {
    for (const r of results.sort((p, q) => p.name.localeCompare(q.name) || p.seed - q.seed)) {
      console.log(`${r.name} ${r.seed} :`, r.detail.join(" | "));
    }
    return;
  }
  const all = sum(results),
    old = sum(names.map((n) => before[n] ?? now[n]));
  console.log(`Scans : ${all.scans}, photos : ${all.photos}
Photos bien découpées : ${all.good} (avant ${old.good})
Photos déclarées parfaites : ${all.perfect} (avant ${old.perfect}), dont à tort : ${all.wrong} (avant ${old.wrong})
Scans déclarés parfaits : ${all.perfectScans} (avant ${old.perfectScans}), dont à tort : ${all.wrongScans} (avant ${old.wrongScans})
Photos bien découpées mais signalées : ${all.needless} (avant ${old.needless})`);
  if (save) {
    await writeFile(
      FILE,
      await format(
        JSON.stringify(
          Object.fromEntries(
            names.map((n) => [
              n,
              SEEDS.map((seed) => {
                const r = results.find((q) => q.name === n && q.seed === seed);
                return COUNTS.map((k) => r[k]);
              }),
            ]),
          ),
        ),
        { parser: "json", printWidth: 120 },
      ),
    );
  } else if (all.wrong > old.wrong || all.wrongScans > old.wrongScans || all.good < old.good) {
    console.error("La détection est moins sûre qu'avant. Si c'est voulu : npm run bench -- --save");
    process.exitCode = 1;
  }
}

await (isMainThread ? main() : worker());
