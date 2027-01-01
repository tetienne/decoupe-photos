# Tests

Playwright ouvre la page publiée dans un vrai navigateur. Les scans sont fabriqués sur place : aucune image n'est rangée dans le dépôt.

| Fichier | Vérifie |
|---|---|
| `tests/detection.spec.js` | Photos trouvées, doutes signalés, photos ordinaires intactes |
| `tests/saving.spec.js` | Noms, corrections, dossier surveillé, réglages retenus, ZIP, diagnostic |
| `tests/metadata.spec.js` | Date, légende, mots-clés et visages conservés |
| `tests/languages.spec.js` | Choix de la langue, aucun mot français dans la page anglaise |
| `tests/accessibility.spec.js` | Règles WCAG 2.2 AA, et parcours entier au clavier |
| `tests/mobile.spec.js` | Téléphone : rien ne dépasse, Enregistrer visible |
| `tests/repository.spec.js` | Ni photo ni e-mail dans le dépôt, balises, formulation des textes, chemins cités dans la doc |
| `tests/page.js` | Outils communs, pas un test |

## Écrire un test

```js
import { expect, six, test } from "./page.js";

test("ce que voit l'utilisateur, en une phrase", async ({ tool }) => {
  await tool.evaluate(async (photos) => add([await T.file(T.scan(photos), "scan.png")]), six);
  expect(await tool.evaluate(() => perfect(scans[0]))).toBe(true);
});
```

- `tool` est la page ouverte. Le test échoue si elle plante ou tente une requête.
- `answers` règle les réponses aux questions de la page (`answers.accept`) et retient celles posées (`answers.asked`).
- `tool.start()` rouvre la page dans le même profil, pour vérifier ce qui est retenu.
- `six` : six photos penchées, un scan parfait.

Dans la page, `T` fabrique et relit :

| Outil | Rôle |
|---|---|
| `T.scan(photos, options)` | Un scan. Photos : centre, taille, angle `deg` en degrés, bande claire `band` |
| `T.leftover(options)` | Une photo déjà découpée, avec un reste de papier |
| `T.picture(w, h, seed, colour)` | Une image seule |
| `T.file(canvas, nom, date)` | Un fichier PNG ou JPEG, selon le nom |
| `T.list`, `T.put`, `T.get` | Lire et écrire dans un dossier |

`IN` et `OUT` sont de vrais dossiers privés du navigateur : le dossier surveillé et celui d'enregistrement.

Pour atteindre une autre fonction de la page, l'ajouter à `NAMES` dans `tests/page.js`, et aux `globals` des tests dans `eslint.config.js`. Préférer un geste d'utilisateur quand il suffit.

## En cas d'échec

- Lancer `npm run build` : les tests lisent `index.html`.
- `npx playwright test mobile --headed` montre la page ; `--trace on` enregistre chaque étape.
- Dans la CI, le rapport est joint à l'exécution pendant sept jours.
- `CHANNEL=chrome` ou `CHANNEL=msedge` emploie le navigateur installé au lieu de Chromium.
- Aucun test n'est relancé automatiquement : un échec intermittent est un défaut à corriger.

L'aspect visuel n'est pas testé. Après un changement d'apparence, regarder la page à 1280 et 390 px de large, vide puis avec un scan.
