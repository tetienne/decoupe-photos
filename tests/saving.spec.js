import { execFileSync } from "node:child_process";
import { expect, six, test, tools } from "./page.js";

const python = process.platform === "win32" ? "python" : "python3";

const addScan = (page, name, photos = six.slice(0, 2), seed = 7) =>
  page.evaluate(async ([n, p, s]) => add([await T.file(T.scan(p, { seed: s }), n, s)]), [name, photos, seed]);
const files = (page) => page.evaluate(() => T.list(OUT));
const useFolder = (page) =>
  page.evaluate(() => {
    dir = OUT;
  });

test("les photos sont numérotées sans écraser les fichiers présents", async ({ tool }) => {
  await useFolder(tool);
  await tool.evaluate(() => T.put(OUT, "famille-001.png", new Blob(["à moi"])));
  await tool.fill("#name", "famille");
  await addScan(tool, "a.png");
  await tool.click("#save");
  await expect(tool.locator("#msg")).toContainText("2 photos enregistrées");
  expect(await files(tool)).toEqual(["famille-001.png", "famille-002.png", "famille-003.png"]);
  expect(await tool.evaluate(async () => (await T.get(OUT, "famille-001.png")).text())).toBe("à moi");
});

test("corriger un scan enregistré remplace les mêmes fichiers", async ({ tool }) => {
  await useFolder(tool);
  await addScan(tool, "a.png");
  await tool.evaluate(() => save(todo()));
  const before = await files(tool);
  await tool.evaluate(async () => {
    turn(0);
    await save(todo());
  });
  expect(await files(tool)).toEqual(before);
});

test("une photo redécoupée garde son nom, sans écraser l'ancienne", async ({ tool }) => {
  await useFolder(tool);
  await tool.evaluate(async () => {
    const f = await T.file(T.leftover(), "mamie.jpg");
    await T.put(OUT, "mamie.jpg", f);
    await add([f]);
    await save(todo());
  });
  expect(await files(tool)).toEqual(["mamie-2.jpg", "mamie.jpg"]);
});

test("changer l'année laisse le choix pour les scans en attente", async ({ tool, answers }) => {
  const years = () => tool.evaluate(() => scans.map((s) => s.lot.year));
  await addScan(tool, "a.png");
  // année encore vide : elle s'applique sans question
  await tool.fill("#year", "1945");
  await tool.press("#year", "Enter");
  expect(answers.asked).toEqual([]);
  expect(await years()).toEqual(["1945"]);
  // refus : le scan en attente garde 1945, le suivant prend 1952
  answers.accept = false;
  await tool.fill("#year", "1952");
  await tool.press("#year", "Enter");
  expect(answers.asked).toHaveLength(1);
  await addScan(tool, "b.png", six.slice(0, 2), 8);
  expect(await years()).toEqual(["1945", "1952"]);
  // accord : tous changent
  answers.accept = true;
  await tool.fill("#year", "1960");
  await tool.press("#year", "Enter");
  expect(await years()).toEqual(["1960", "1960"]);
});

test("une année impossible bloque l'enregistrement", async ({ tool }) => {
  await useFolder(tool);
  await addScan(tool, "a.png");
  await tool.fill("#year", "19");
  await tool.press("#year", "Enter");
  await tool.click("#save");
  await expect(tool.locator("#msg")).toContainText("4 chiffres");
  expect(await files(tool)).toEqual([]);
});

test("les réglages reviennent après une fermeture, et la page le dit", async ({ tool }) => {
  await tool.fill("#name", "famille");
  await tool.fill("#year", "1945");
  await tool.click("#more");
  await tool.fill("#kw", "Bretagne");
  await tool.selectOption("#fmt", "jpeg");
  await tool.start();
  await expect(tool.locator("#name")).toHaveValue("famille");
  await expect(tool.locator("#year")).toHaveValue("1945");
  await expect(tool.locator("#kw")).toHaveValue("Bretagne");
  await expect(tool.locator("#fmt")).toHaveValue("jpeg");
  await expect(tool.locator("#msg")).toContainText("Repris de la dernière fois : famille · 1945 · Bretagne");
});

test("un dossier surveillé charge, enregistre et reprend après une fermeture", async ({ tool }) => {
  const arrive = (name, seed) =>
    tool.evaluate(
      async ([n, s, p]) => T.put(IN, n, await T.file(T.scan(p, { seed: s }), n)),
      [name, seed, six.slice(0, 2)],
    );
  await tool.click("#watch");
  await tool.check("#auto");
  await arrive("un.png", 1);
  await expect.poll(() => files(tool), { timeout: 15_000 }).toHaveLength(2);
  await tool.start();
  await expect(tool.locator("#auto")).not.toBeChecked();
  await expect(tool.locator("#watch")).toContainText("Reprendre");
  await tool.evaluate(() => {
    FileSystemHandle.prototype.requestPermission = () => Promise.resolve("granted");
  });
  await tool.click("#watch");
  await expect(tool.locator("#auto")).toBeChecked();
  await arrive("deux.png", 2);
  await expect.poll(() => files(tool), { timeout: 15_000 }).toHaveLength(4);
});

test("un scan rajouté pour le corriger n'est pas réenregistré tout seul", async ({ tool }) => {
  await tool.check("#auto");
  await addScan(tool, "a.png");
  await expect.poll(() => tool.evaluate(() => scans.length)).toBe(0);
  const before = await files(tool);
  await addScan(tool, "a.png");
  expect(await tool.evaluate(() => scans.length)).toBe(1);
  expect(await files(tool)).toEqual(before);
});

test("le diagnostic ne contient ni nom, ni légende", async ({ tool, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await useFolder(tool);
  await tool.fill("#name", "Dupont");
  await addScan(tool, "secret-de-famille.png");
  await tool.locator("#crops textarea").first().fill("Tante Zoé");
  await tool.click("#more");
  await tool.fill("#kw", "mariage");
  await tool.press("#kw", "Enter");
  await tool.click("#diag");
  await expect(tool.locator("#msg")).toContainText("Diagnostic copié");
  const text = await tool.evaluate(() => navigator.clipboard.readText());
  expect(JSON.parse(text).scan.photos).toHaveLength(2);
  expect(text).not.toMatch(/Dupont|secret|Zoé|mariage|Famille/);
});

test("sans accès aux dossiers (Firefox, Safari), les photos arrivent dans un ZIP valide", async ({ tool }) => {
  await tool.addInitScript(() => {
    delete window.showDirectoryPicker;
  });
  await tool.reload();
  await tool.evaluate(tools);
  await expect(tool.locator("#dir")).toBeHidden();
  await addScan(tool, "a.png");
  const [download] = await Promise.all([tool.waitForEvent("download"), tool.click("#save")]);
  expect(download.suggestedFilename()).toBe("photos.zip");
  const list = execFileSync(python, ["-m", "zipfile", "-l", await download.path()], { encoding: "utf8" });
  execFileSync(python, ["-m", "zipfile", "-t", await download.path()]);
  expect(list).toMatch(/photo-001\.png[^]*photo-002\.png/);
});
