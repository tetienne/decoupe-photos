# Découpe photos

Page web qui trouve chaque vieille photo dans un scan, la redresse, retire son bord blanc et enregistre une image par photo. Tout se passe dans le navigateur : ni serveur, ni requête, ni dépendance à l'exécution.

Public visé : des particuliers qui numérisent des centaines de tirages. L'outil doit demander le moins de gestes possible, et ne jamais annoncer « Parfait » à tort.

## Où lire quoi

| Sujet | Fichier |
|---|---|
| Modules, état, parcours d'un scan, enregistrement, textes, apparence, publication | [docs/architecture.md](docs/architecture.md) |
| Trouver les photos, juger si c'est sûr, modifier un seuil | [docs/detection.md](docs/detection.md) |
| Écrire et lancer un test, fabriquer un scan, analyser un échec | [docs/tests.md](docs/tests.md) |
| Ce que voit l'utilisateur | `src/i18n/guide.fr.html` |
| Présentation publique, fiabilité mesurée | [README.md](README.md) |

## Commandes

Node.js 22.13 ou plus récent.

```sh
npm ci
npx playwright install chromium   # inutile si un Chromium compatible est déjà là
npm run build                     # après toute modification de src/ ou scripts/
npm run check                     # tout ce que vérifie la CI, sauf npm audit et la sécurité des workflows
npx playwright test saving        # un seul fichier de tests
npx playwright test -g "légende"  # un test par son nom
npm run format                    # mise en forme
```

Les tests ouvrent `index.html`, pas `src/` : sans `npm run build`, ils vérifient l'ancienne version.

## Règles

1. **Aucune vraie photo dans le dépôt**, qui est public : ni scan, ni nom de personne, ni arbre généalogique, ni adresse e-mail. Seules les quatre images de `docs/` sont admises, et elles sont fabriquées par ordinateur.
2. **Aucune requête réseau** dans la page. Pas de police, de script ou de statistique venus d'ailleurs. Un test échoue à la moindre requête.
3. **Ne jamais modifier à la main** `index.html`, `fr/index.html`, `en/index.html` et `sitemap.xml` : ils sont produits par `npm run build`, et se valident avec les sources dans le même commit.
4. **Dans le doute, « À vérifier »**. Une photo signalée pour rien coûte un clic ; une photo mal coupée annoncée parfaite peut passer inaperçue.
5. **Ne jamais écraser un fichier** que la page n'a pas écrit elle-même, ou qui a changé depuis.
6. **Pas de texte affiché dans `src/app.ts`** : tout passe par `src/i18n/`, en français et en anglais.
7. **Ni tutoiement ni vouvoiement** en français, dans la page comme dans la doc : des infinitifs (« Choisir un dossier »). Phrases courtes, mots de tous les jours.
8. **Un comportement qui change se répercute** dans les deux modes d'emploi, et au besoin dans `README.md`, `llms.txt` et `docs/`.
9. Garder la mention de copyright en tête des pages : la licence MIT la demande.

## Pièges

- **Pousser sur `main` publie le site**, même si la CI échoue : GitHub Pages n'attend pas les tests. Lancer `npm run check` avant.
- Les raisons de douter (`Reason`, `Note` dans `src/detection/types.ts`) ressemblent à du texte, mais ce sont des **codes**. Leur début compte : `whys()` ignore ceux en « le papier… » quand le bord blanc est retiré, et ceux en « bord blanc… » quand il est gardé.
- `T` est le dictionnaire de la langue en cours dans `src/`, mais la boîte à outils des tests dans `tests/`. Ne pas nommer `T` une variable locale.
- Les tests atteignent certaines fonctions de `src/app.ts` et `src/metadata.ts` **par leur nom**. Si deux modules ont le même nom au premier niveau, esbuild en renomme un et les tests échouent. C'est pourquoi les aides du dictionnaire s'appellent `nScans`, `nPhotos`, `nSaved`.
- Un nouvel `id` dans `src/page.html` doit être ajouté à la liste de `src/dom.ts` avant d'être lu avec `$("id")`.
- Changer les cadres d'un scan passe par `snap()` **avant** la modification, sinon Annuler ne marche plus.
- Prettier ne touche ni aux `.html` de `src/` ni aux `.md` : dans la page, les espaces se voient à l'écran.
- `showDirectoryPicker` n'existe ni dans Firefox, ni dans Safari, ni sur iPhone. Tout ce qui en dépend se teste avec `canDir`.

## Style du code

- TypeScript et ESLint au plus strict. Corriger la cause plutôt que désactiver une règle ; les exceptions sont dans `eslint.config.js`, chacune avec sa raison.
- Commentaires en français, pour dire pourquoi, pas ce que fait la ligne. Noms courts admis dans les calculs d'image.
- Pas de nouvelle dépendance à l'exécution. Versions exactes dans `package.json`, actions GitHub fixées par leur empreinte.
- Messages de commit en français : une ligne qui dit ce qui change pour l'utilisateur, puis des puces au besoin.
