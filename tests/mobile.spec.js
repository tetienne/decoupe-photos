import { AxeBuilder } from "@axe-core/playwright";
import { expect, six, test, tools } from "./page.js";

for (const width of [360, 390, 430]) {
  test.describe(`téléphone de ${width} px`, () => {
    test.use({ viewport: { width, height: 700 } });
    test("rien ne dépasse, et Enregistrer reste à l'écran", async ({ tool }) => {
      // comme sur iPhone : pas d'accès aux dossiers, donc pas leurs boutons
      await tool.addInitScript(() => {
        delete window.showDirectoryPicker;
      });
      await tool.reload();
      await tool.evaluate(tools);
      const fits = () => tool.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      for (const language of ["en", "fr"]) {
        await tool.selectOption("#lang", language);
        expect(await fits(), `${language}, écran vide`).toBe(true);
      }
      await expect(tool.locator("#credit a")).toBeVisible();
      await expect(tool.locator("#save")).toBeHidden();
      await tool.evaluate(async (p) => add([await T.file(T.scan(p), "scan.png")]), six);
      for (const language of ["en", "fr"]) {
        await tool.selectOption("#lang", language);
        expect(await fits(), `${language}, avec un scan`).toBe(true);
      }
      // un seul scan : pas de liste, et la photo commence dans la moitié haute
      await expect(tool.locator("#scans")).toBeHidden();
      expect((await tool.locator("#stage").boundingBox()).y).toBeLessThan(300);
      await tool.evaluate(async (p) => add([await T.file(T.scan(p), "autre.png")]), six);
      await expect(tool.locator("#scans")).toBeVisible();
      await tool.click("#more");
      expect(await fits(), "réglages ouverts").toBe(true);
      await tool.locator("#crops > button").scrollIntoViewIfNeeded();
      await expect(tool.locator("#save")).toBeInViewport({ ratio: 1 });
      const { violations } = await new AxeBuilder({ page: tool }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
      expect(violations.map((v) => v.id)).toEqual([]);
    });
  });
}
