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

test("les textes ne tutoient pas et ne vouvoient pas", () => {
  // pronoms, et impératifs des verbes employés dans l'outil
  const words =
      "tu|te|toi|ton|ta|tes|vous|votre|vos|\\p{L}{2,}ez|ajoute|attends|choisis|clique|coche|colle|contrôle|corrige|crée|décoche|dépose|désactive|essuie|fais|indique|laisse|lance|ouvre|passe|pense|pose|refais|regarde|relance|scanne|supprime|sélectionne|tape|télécharge|tire|trace|utilise|valide|vérifie",
    // « la page coche », « il passe » : une description, pas un ordre. Un ordre ouvre la phrase ou suit une virgule.
    pronoun = /(?<![\p{L}-])(?:tu|te|toi|ton|ta|tes|vous|votre|vos)(?![\p{L}])|(?<![\p{L}])t'/giu,
    order = new RegExp(`(?:^|[.:?!>"\`,] ?|puis |et )(?:${words})(?:-\\p{L}+)?(?![\\p{L}])`, "giu"),
    // dans le code, seuls les textes comptent
    texts = (f) => {
      const all = readFileSync(f, "utf8");
      return f.endsWith(".ts")
        ? all
            .replace(/^\s*\/\/.*$/gm, "")
            .match(/"[^"\n]*[ :][^"\n]*"|`[^`]*`/g)
            .join("\n")
        : all.replace(/<script[\s\S]*?<\/script>/g, "");
    };
  for (const f of ["src/page.html", "src/app.ts", "README.md", "llms.txt"]) {
    const t = texts(f);
    expect([...(t.match(pronoun) ?? []), ...(t.match(order) ?? [])], f).toEqual([]);
  }
});
