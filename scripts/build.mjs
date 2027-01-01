// Assemble src/ en une seule page, index.html : elle s'ouvre sans serveur et sans Internet.
// Avec --check, vérifie seulement que la page enregistrée correspond bien aux sources.
import { readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const read = (file) => readFile(file, "utf8");
const { outputFiles } = await build({
  entryPoints: ["src/app.ts"],
  bundle: true,
  write: false,
  format: "iife",
  target: "es2024",
  charset: "utf8",
  logLevel: "warning",
});
const [{ text: script }] = outputFiles;
if (script.includes("</script")) {
  throw Error("le script refermerait sa propre balise");
}
const parts = {
  "<!-- style -->": `<style>\n${await read("src/style.css")}</style>`,
  "<!-- script -->": `<script>\n${script}</script>`,
};
const page = (await read("src/page.html")).replace(/<!-- (?:style|script) -->/g, (mark) => parts[mark]);

if (process.argv.includes("--check")) {
  if (page !== (await read("index.html"))) {
    console.error("index.html ne correspond pas à src/. Lance « npm run build ».");
    process.exit(1);
  }
} else {
  await writeFile("index.html", page);
}
