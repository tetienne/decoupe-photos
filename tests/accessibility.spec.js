import { AxeBuilder } from "@axe-core/playwright";
import { expect, six, test } from "./page.js";

// contrastes, noms des boutons, structure : règles WCAG 2.2 niveau AA
const faults = async (page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  return violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
};
const add1 = (page, photos) => page.evaluate(async (p) => add([await T.file(T.scan(p), "scan.png")]), photos);

test("écran vide, réglages et mode d'emploi", async ({ tool }) => {
  expect(await faults(tool)).toEqual([]);
  await tool.click("#more");
  expect(await faults(tool)).toEqual([]);
  await tool.click("#help");
  expect(await faults(tool)).toEqual([]);
});

test("scan parfait, puis modifié", async ({ tool }) => {
  await add1(tool, six);
  await expect(tool.locator("#verdict")).toContainText("parfait");
  expect(await faults(tool)).toEqual([]);
  await tool.locator("#crops button[aria-label^='Supprimer']").first().click();
  await expect(tool.locator("#verdict")).toContainText("Modifié");
  expect(await faults(tool)).toEqual([]);
});

test("scan à vérifier", async ({ tool }) => {
  await add1(tool, [
    { x: 400, y: 400, w: 300, h: 220, deg: 2 },
    { x: 560, y: 480, w: 300, h: 220, deg: -8 },
  ]);
  await expect(tool.locator("#verdict")).toContainText("À vérifier");
  expect(await faults(tool)).toEqual([]);
});

test("un scan se valide entièrement au clavier", async ({ tool }) => {
  await add1(tool, six);
  await tool.keyboard.press("ArrowDown");
  await tool.keyboard.press("r");
  await expect(tool.locator("#crops .crop.on")).toContainText("Photo 1");
  expect(await tool.evaluate(() => scans[0].boxes[0].rot)).toBe(1);
  await tool.keyboard.press("Enter");
  expect(await tool.evaluate(() => scans[0].ok)).toBe(true);
});
