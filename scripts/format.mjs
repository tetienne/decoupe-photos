// Met en forme le JavaScript et le CSS d'index.html, sans toucher au HTML : ses espaces se voient à l'écran.
// Avec --check, signale seulement les fichiers mal formés.
import { glob, readFile, writeFile } from "node:fs/promises";
import prettier from "prettier";

const check = process.argv.includes("--check");
const options = { printWidth: 120 };
let wrong = 0;

async function save(file, before, after) {
  if (before === after) {
    return;
  }
  wrong++;
  if (check) {
    console.error(`Mal formé : ${file}`);
  } else {
    await writeFile(file, after);
    console.log(`Mis en forme : ${file}`);
  }
}

const page = await readFile("index.html", "utf8");
const parts = page.split(/(<script>\n?[^]*?<\/script>|<style>\n?[^]*?<\/style>)/);
const formatted = await Promise.all(
  parts.map(async (part) => {
    const block = /^<(script|style)>([^]*)<\/\1>$/.exec(part);
    if (!block) {
      return part;
    }
    const [, tag, code] = block;
    const parser = tag === "script" ? "babel" : "css";
    return `<${tag}>\n${await prettier.format(code, { ...options, parser })}</${tag}>`;
  }),
);
await save("index.html", page, formatted.join(""));

for await (const file of glob(["*.{js,mjs,json}", "{scripts,tests}/**/*.{js,mjs}", ".github/**/*.yml"])) {
  if (file === "package-lock.json") {
    continue;
  }
  const code = await readFile(file, "utf8");
  await save(file, code, await prettier.format(code, { ...options, filepath: file }));
}
if (check && wrong) {
  console.error("Lance « npm run format » pour corriger.");
  process.exit(1);
}
