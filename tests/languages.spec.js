import { readFileSync } from "node:fs";
import { expect, six, test } from "./page.js";

// tout ce qui se lit dans la page : textes, bulles, exemples et noms pour les lecteurs d'écran
const visible = (page) =>
  page.evaluate(() => {
    const all = [document.title];
    for (const e of document.querySelectorAll("body, body *")) {
      if (e.closest("script, .lang select")) {
        continue;
      }
      all.push(...[...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim()));
      all.push(...["title", "placeholder", "aria-label"].map((a) => e.getAttribute(a)));
    }
    return [...new Set(all.filter(Boolean))].filter((t) => t !== "Découpe photos");
  });
// accents, guillemets, et petits mots qui n'existent pas en anglais
const french = (texts) =>
  texts.filter((t) =>
    /[éèêàùçœ«»]|\b(le|la|les|des|une|et|ou|du|pour|dans|scans? à|photo \d+ :)\b/i.test(
      t.replace("Découpe photos", ""),
    ),
  );
const add1 = (page, photos) => page.evaluate(async (p) => add([await T.file(T.scan(p), "scan.png")]), photos);
const close = [
  { x: 400, y: 400, w: 300, h: 220, deg: 2 },
  { x: 560, y: 480, w: 300, h: 220, deg: -8 },
];

test("navigateur en français : page en français", async ({ tool }) => {
  await expect(tool.locator("html")).toHaveAttribute("lang", "fr");
  await expect(tool.locator("#open")).toHaveText("Ajouter des scans");
});

test("le menu passe en anglais, et le choix est retenu", async ({ tool }) => {
  await add1(tool, six);
  await expect(tool.locator("#verdict")).toContainText("Découpage parfait");
  await tool.selectOption("#lang", "en");
  await expect(tool.locator("#verdict")).toContainText("Perfect crop: 6 photos");
  await expect(tool.locator("#save")).toHaveText("Save 6 photos");
  await tool.reload();
  await expect(tool.locator("#open")).toHaveText("Add scans");
});

test.describe("navigateur dans une autre langue", () => {
  test.use({ locale: "de-DE" });
  test("page en anglais, sans aucun mot de français", async ({ tool }) => {
    await expect(tool.locator("html")).toHaveAttribute("lang", "en");
    expect(french(await visible(tool))).toEqual([]);
    await add1(tool, close);
    await expect(tool.locator("#verdict")).toContainText("To check");
    expect(french(await visible(tool))).toEqual([]);
    await add1(tool, six);
    await tool.locator("#crops button[aria-label^='Delete']").first().click();
    expect(french(await visible(tool))).toEqual([]);
  });

  test("les mots-clés inscrits dans le fichier sont en anglais", async ({ tool }) => {
    await add1(tool, six.slice(0, 1));
    await tool.getByRole("button", { name: "Torn, photo 1" }).click();
    const words = await tool.evaluate(async () => {
      dir = OUT;
      scans[0].ok = true;
      await save(todo());
      const file = await T.get(OUT, "photo-001.png");
      return new TextDecoder().decode(await file.arrayBuffer());
    });
    expect(words).toContain("<rdf:li>torn</rdf:li>");
    expect(words).toContain("<rdf:li>to repair</rdf:li>");
  });
});

test("les deux modes d'emploi ont les mêmes parties", () => {
  const count = (l, tag) => readFileSync(`src/i18n/guide.${l}.html`, "utf8").split(`<${tag}>`).length;
  for (const tag of ["h3", "p", "li", "kbd"]) {
    expect(count("en", tag), tag).toBe(count("fr", tag));
  }
});
