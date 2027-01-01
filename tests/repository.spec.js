import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test } from "@playwright/test";

const tracked = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { encoding: "utf8" }).trim().split("\n");

const DOCS = tracked.filter((f) => f.endsWith(".md"));

test("aucune photo ni aucun scan dans le dépôt public", () => {
  const images = tracked.filter((f) => /\.(png|jpe?g|webp|tiff?|heic|gif|bmp|pdf|zip|ged)$/i.test(f));
  expect(images.sort()).toEqual(["docs/apercu.en.png", "docs/apercu.png", "docs/demo.en.png", "docs/demo.png"]);
});

test("aucune adresse e-mail dans les fichiers", () => {
  const found = tracked
    .filter((f) => !/\.png$|package-lock\.json$/.test(f))
    .filter((f) => /[\w.+-]+@[\w-]+\.(com|fr|org|net|pw|io)\b/i.test(readFileSync(f, "utf8")));
  expect(found).toEqual([]);
});

for (const [file, url, language] of [
  ["index.html", "", "fr"],
  ["fr/index.html", "fr/", "fr"],
  ["en/index.html", "en/", "en"],
]) {
  test(`moteurs de recherche : ${file}`, () => {
    const page = readFileSync(file, "utf8"),
      site = "https://tetienne.github.io/decoupe-photos/",
      map = readFileSync("sitemap.xml", "utf8"),
      card = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(page)[1]);
    expect(card["@type"]).toBe("WebApplication");
    expect(card.url).toBe(site + url);
    expect(page).toContain(`<html lang="${language}"`);
    expect(page).toContain(`<link rel="canonical" href="${site}${url}">`);
    expect(map).toContain(`<loc>${site}${url}</loc>`);
    // chaque page annonce toutes les langues, elle comprise
    for (const l of ["fr", "en"]) {
      expect(page).toContain(`<link rel="alternate" hreflang="${l}" href="${site}${l}/">`);
    }
    expect(page).toContain(`<link rel="alternate" hreflang="x-default" href="${site}">`);
    // la licence MIT demande que cette mention suive chaque copie
    expect(page).toContain("Copyright (c) 2026 tetienne");
    for (const image of [card.image, card.screenshot]) {
      expect(tracked).toContain(image.replace(site, ""));
    }
  });
}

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
        : all.replace(/<script[\s\S]*?<\/script>|^```[\s\S]*?^```$/gm, "").replace(/`[^`\n]*`/g, "x");
    };
  for (const f of ["src/i18n/fr.ts", "src/i18n/guide.fr.html", ...DOCS]) {
    const t = texts(f);
    expect([...(t.match(pronoun) ?? []), ...(t.match(order) ?? [])], f).toEqual([]);
  }
});

test("la documentation ne cite que des fichiers qui existent", () => {
  expect(DOCS).toContain("CLAUDE.md");
  const missing = DOCS.flatMap((f) => {
    const t = readFileSync(f, "utf8"),
      // « xx » tient lieu de langue dans les explications
      named = [...t.matchAll(/`((?:src|tests|scripts|docs|\.github)\/[^`\s]*)`/g)].map(([, p]) => p),
      linked = [...t.matchAll(/\]\((?!https?:)([^)#]+)/g)].map(([, p]) => join(dirname(f), p));
    return [...named, ...linked].filter((p) => !p.includes(".xx.") && !existsSync(p)).map((p) => `${f} : ${p}`);
  });
  expect(missing).toEqual([]);
});
