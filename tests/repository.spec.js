import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const tracked = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { encoding: "utf8" }).trim().split("\n");

test("aucune photo ni aucun scan dans le dépôt public", () => {
  const images = tracked.filter((f) => /\.(png|jpe?g|webp|tiff?|heic|gif|bmp|pdf|zip|ged)$/i.test(f));
  expect(images.sort()).toEqual(["docs/apercu.png", "docs/demo.png"]);
});

test("aucune adresse e-mail dans les fichiers", () => {
  const found = tracked
    .filter((f) => !/\.png$|package-lock\.json$/.test(f))
    .filter((f) => /[\w.+-]+@[\w-]+\.(com|fr|org|net|pw|io)\b/i.test(readFileSync(f, "utf8")));
  expect(found).toEqual([]);
});

test("la fiche pour les moteurs de recherche est lisible", () => {
  const page = readFileSync("index.html", "utf8");
  const card = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(page)[1]);
  expect(card["@type"]).toBe("WebApplication");
  expect(page).toContain(`<link rel="canonical" href="${card.url}">`);
  expect(readFileSync("sitemap.xml", "utf8")).toContain(`<loc>${card.url}</loc>`);
});
