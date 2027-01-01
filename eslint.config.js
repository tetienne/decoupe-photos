import js from "@eslint/js";
import globals from "globals";
import ts from "typescript-eslint";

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
  { ignores: ["index.html", "fr/", "en/", "node_modules/", "test-results/", "playwright-report/"] },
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
  ...[...ts.configs.strictTypeChecked, ...ts.configs.stylisticTypeChecked].map((c) => ({
    ...c,
    files: ["src/**/*.ts"],
  })),
  {
    files: ["src/**/*.ts"],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      // « void f() » dit qu'on n'attend pas la fin, exprès
      "no-void": ["error", { allowAsStatement: true }],
      // TypeScript fait déjà ces vérifications, en mieux
      "no-undef": "off",
      "no-use-before-define": "off",
      "no-shadow": "off",
      "@typescript-eslint/no-shadow": ["error", { allow: [..."abcdefghijklmnopqrstuvwxyz"] }],
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/strict-boolean-expressions": [
        "error",
        { allowNullableBoolean: true, allowNullableString: true },
      ],
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-import-type-side-effects": "error",
      "@typescript-eslint/promise-function-async": "error",
      // un texte vide compte comme absent : « || » est alors le bon choix
      "@typescript-eslint/prefer-nullish-coalescing": ["error", { ignorePrimitives: { string: true } }],
      // « .catch(() => {}) » : l'échec est sans conséquence, et c'est voulu
      "@typescript-eslint/no-empty-function": ["error", { allow: ["arrowFunctions"] }],
      // des nombres et des textes dans un message : voulu
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
    },
  },
];
