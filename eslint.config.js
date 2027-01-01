import js from "@eslint/js";
import globals from "globals";

// Donne à ESLint le script d'index.html, puis replace ses remarques aux bonnes lignes.
const starts = new Map();
const page = {
  meta: { name: "script-de-la-page" },
  supportsAutofix: true,
  preprocess(text, file) {
    const start = text.indexOf("<script>") + "<script>".length;
    starts.set(file, { start, lines: text.slice(0, start).split("\n").length - 1 });
    return [{ text: text.slice(start, text.lastIndexOf("</script>")), filename: "page.js" }];
  },
  postprocess([messages], file) {
    const { start, lines } = starts.get(file);
    return messages.map((m) => ({
      ...m,
      line: m.line + lines,
      ...(m.endLine ? { endLine: m.endLine + lines } : {}),
      ...(m.fix ? { fix: { ...m.fix, range: m.fix.range.map((n) => n + start) } } : {}),
    }));
  },
};

// Toutes les règles d'ESLint sont actives, sauf celles qui ne parlent que de goût.
const style = Object.fromEntries(
  [
    // noms courts, calculs et opérateurs sur les bits : courants dans du traitement d'image
    "id-length",
    "no-magic-numbers",
    "no-bitwise",
    "no-plusplus",
    "no-ternary",
    "no-nested-ternary",
    "no-multi-assign",
    "camelcase",
    // ordre et forme des déclarations
    "sort-vars",
    "sort-keys",
    "sort-imports",
    "one-var",
    "init-declarations",
    "func-style",
    "prefer-destructuring",
    "prefer-named-capture-group",
    "require-unicode-regexp",
    "no-undefined",
    "no-negated-condition",
    "no-continue",
    "no-param-reassign",
    "capitalized-comments",
    "no-inline-comments",
    // la page est un seul script classique
    "strict",
    "no-implicit-globals",
    // taille des fonctions
    "max-lines",
    "max-lines-per-function",
    "max-statements",
    "max-params",
    "max-depth",
    "complexity",
    // les scans sont traités un par un, exprès : la mémoire est limitée
    "no-await-in-loop",
    // « return say(…) » affiche un message et s'arrête là
    "consistent-return",
    // signale à tort des variables déjà protégées par un verrou
    "require-atomic-updates",
    "no-loop-func",
    // ne voit pas que la condition lit une variable modifiée dans la boucle
    "no-unmodified-loop-condition",
    // messages et confirmations voulus
    "no-alert",
    "no-console",
  ].map((rule) => [rule, "off"]),
);

export default [
  { ignores: ["node_modules/", "test-results/", "playwright-report/"] },
  { linterOptions: { reportUnusedDisableDirectives: "error" } },
  js.configs.all,
  {
    rules: {
      ...style,
      "no-use-before-define": ["error", { functions: false, variables: false }],
      // les noms d'une lettre se répètent d'un calcul à l'autre ; les vrais noms, non
      "no-shadow": ["error", { allow: [..."abcdefghijklmnopqrstuvwxyz"] }],
      "no-unused-expressions": ["error", { allowTernary: true, allowShortCircuit: true }],
      "new-cap": ["error", { capIsNewExceptions: ["T"] }],
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-empty-function": ["error", { allow: ["arrowFunctions", "methods"] }],
      "no-unused-vars": ["error", { caughtErrors: "none" }],
    },
  },
  { files: ["**/*.html"], processor: page },
  { files: ["**/*.js", "**/*.mjs"], languageOptions: { globals: globals.node } },
  {
    // les tests exécutent des morceaux de code dans la page : ils voient ses variables
    files: ["tests/**/*.js"],
    rules: { "no-empty-pattern": "off", "require-await": "off" },
    languageOptions: {
      globals: {
        ...globals.browser,
        ...Object.fromEntries(
          ["$", "IN", "OUT", "T", "add", "exif", "intact", "old", "perfect", "read", "readCaption", "readMeta"]
            .concat(["save", "scans", "stamp", "todo", "turn"])
            .map((name) => [name, "readonly"]),
        ),
        dir: "writable",
      },
    },
  },
  {
    files: ["**/*.html/*.js"],
    languageOptions: { sourceType: "script", globals: { ...globals.browser, status: "off" } },
  },
];
