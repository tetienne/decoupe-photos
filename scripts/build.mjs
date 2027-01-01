// Assemble src/ en pages complètes, qui s'ouvrent sans serveur et sans Internet :
// index.html suit la langue du navigateur, fr/ et en/ ont une adresse fixe pour les moteurs de recherche.
// Avec --check, vérifie seulement que les fichiers enregistrés correspondent bien aux sources.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { build } from "esbuild";
import { head, sitemap } from "./head.mjs";

const read = (file) => readFile(file, "utf8");
const bundle = async (entry, format) => {
  const { outputFiles } = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format,
    target: "es2024",
    charset: "utf8",
    logLevel: "warning",
    loader: { ".html": "text" },
  });
  return outputFiles[0].text;
};
const [script, i18n, style, body] = await Promise.all([
  bundle("src/app.ts", "iife"),
  bundle("src/i18n/index.ts", "esm"),
  read("src/style.css"),
  read("src/page.html"),
]);
if (script.includes("</script")) {
  throw Error("le script refermerait sa propre balise");
}
const { LANGUAGES } = await import(`data:text/javascript;base64,${Buffer.from(i18n).toString("base64")}`);

const escape = (t) => t.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
function page(language, fixed) {
  const { texts, locale } = LANGUAGES[language],
    text = (key) => {
      if (!Object.hasOwn(texts.page, key)) {
        throw Error(`texte inconnu dans page.html : ${key}`);
      }
      return texts.page[key];
    },
    parts = {
      "<!-- head -->": head({ language, fixed, texts, locale, languages: Object.keys(LANGUAGES) }),
      "<!-- style -->": `<style>\n${style}</style>`,
      "<!-- script -->": `<script>\n${script}</script>`,
    };
  return body
    .replace(/<[^>]*\sdata-t-(title|placeholder|aria-label)="[^>]*>/g, (tag) =>
      tag.replace(
        /\sdata-t-(title|placeholder|aria-label)="(\w+)"/g,
        (mark, name, key) => `${mark} ${name}="${escape(text(key))}"`,
      ),
    )
    .replace(/(<[^>]*\sdata-t="(\w+)"[^>]*>)/g, (tag, _, key) => tag + escape(text(key)))
    .replace(/(<[^>]*\sdata-t-html="(\w+)"[^>]*>)/g, (tag, _, key) => tag + text(key))
    .replace(/<!-- (?:head|style|script) -->/g, (mark) => parts[mark]);
}

const files = { "index.html": page("fr", false), "sitemap.xml": sitemap(Object.keys(LANGUAGES)) };
for (const language of Object.keys(LANGUAGES)) {
  files[`${language}/index.html`] = page(language, true);
}
let wrong = 0;
for (const [file, content] of Object.entries(files)) {
  if (!process.argv.includes("--check")) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, content);
  } else if (content !== (await read(file).catch(() => ""))) {
    console.error(`${file} ne correspond pas à src/. Lancer « npm run build ».`);
    wrong++;
  }
}
process.exitCode = wrong ? 1 : 0;
