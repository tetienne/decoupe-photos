# Architecture

## Vue d'ensemble

```
src/page.html ─┐
src/style.css ─┤
src/app.ts ────┼─ scripts/build.mjs ─→ index.html, fr/index.html, en/index.html, sitemap.xml
src/i18n/ ─────┤                       (un seul fichier par page, sans rien à charger)
scripts/head.mjs ┘
```

| Fichier | Rôle | À savoir |
|---|---|---|
| `src/app.ts` | État, écran, souris, clavier, enregistrement, diagnostic | Le seul module qui assemble tout |
| `src/detection/` | Trouve les photos et dit si c'est sûr | Calcul pur : pas d'écran, pas de texte affiché. Voir [detection.md](detection.md) |
| `src/types.ts` | `Scan`, `Box`, `Lot`, `Tag` | Chaque champ y est expliqué |
| `src/metadata.ts` | Lit et écrit Exif, XMP et IPTC dans les JPEG et PNG | Ne touche jamais aux pixels |
| `src/folders.ts` | Surveillance d'un dossier, écriture, numérotation, dossiers retenus | API de Chrome et Edge |
| `src/zip.ts` | Fichier ZIP sans compression, et somme de contrôle CRC | Remplace les dossiers quand le navigateur n'y a pas accès |
| `src/dom.ts` | `$("id")` typé, création de canevas | Liste de tous les `id` utilisés |
| `src/store.ts` | `localStorage`, sans planter si le navigateur refuse | |
| `src/i18n/` | Textes, mode d'emploi, choix de la langue | |
| `src/browser.d.ts` | Types que TypeScript ne connaît pas encore | |

Pas de framework. `src/app.ts` garde l'état dans des variables et redessine avec `render()`.

## État

- `scans` : les scans chargés. `cur` : celui affiché. `sel` : l'indice de la photo choisie, ou -1.
- `dir` : dossier d'enregistrement. `inDir` : dossier surveillé. `oldOut`, `oldIn` : ceux de la dernière fois, en attente de l'accord du navigateur.
- `busy` : un enregistrement est en cours. `document.body.inert` bloque alors la page.

Questions posées à un scan :

| Fonction | Sens |
|---|---|
| `whys(b)` | Raisons de douter d'une photo, selon le réglage du bord blanc |
| `doubtful(s)` | Il reste un doute, et le scan n'est pas validé |
| `perfect(s)` | Validé, ou aucun doute et aucun cadre touché |
| `sure(s)` | Peut être enregistré sans demander |
| `need(s)` | Attend un geste |
| `done(s)` | Déjà enregistré dans cet état |
| `intact(b)` | Photo ordinaire gardée entière : son fichier est copié tel quel |

Une photo (`Box`) est un rectangle penché : centre, taille, angle en radians, plus `rot` en quarts de tour. Les coordonnées sont celles du **scan d'origine**. `full` est le bord du papier, `inn` celui de l'image ; les deux valent `null` quand le cadre a été placé à la main.

`snap()` note l'état avant un changement, pour Annuler. `snap(true)` sert aux changements qui ne remettent pas le cadre en doute : étiquette, légende, quart de tour.

Après un changement d'état : `render()` redessine tout, `count()` met à jour la ligne de message, `bar()` les seuls boutons d'enregistrement.

## Parcours d'un scan

1. **Arrivée** : `add(files)`, depuis le bouton, le glisser-déposer ou `watchDir()`. Un fichier déjà enregistré est reconnu par son nom, sa taille et sa date.
2. **Copie réduite** : `view`, 1 800 px au plus, pour l'écran. La détection travaille sur une réduction à 1 400 px au plus.
3. **Détection** : `runDetect(s)` remplit `boxes` et `page`. Les cadres placés à la main sont gardés.
4. **Regard** : `verdict()` affiche le bandeau. Entrée appelle `validate()`, qui passe au scan suivant à vérifier.
5. **Enregistrement** : `save()` vérifie l'année, le dossier et qu'aucun autre onglet n'enregistre, puis `saveNow()` relit le **fichier d'origine en pleine résolution** et découpe avec `cut()`. Un cadre droit est calé sur les pixels par `grid()` : la copie est alors exacte.
6. **Automatique** : si la case est cochée, `sweep()` enregistre puis retire les scans `sure()`.

Les scans sont traités un par un, exprès : à 600 ppp, chacun occupe beaucoup de mémoire.

## Fichiers écrits

- **Nom** : `nom-001.jpg`, à partir du premier numéro libre. Un fichier rempli par une seule photo (`lone`) garde son nom, suivi de `-2`, `-3` s'il est pris.
- **Format** : celui du scan, sauf autre choix. JPEG à 95 %.
- **Correction** : `s.files` retient chaque fichier écrit et sa date. Il est remplacé seulement si cette date n'a pas bougé, sinon un nouveau fichier est créé.
- **Sans accès aux dossiers** : un ZIP.

Informations inscrites :

| Information | Où |
|---|---|
| Résolution | JFIF ou `pHYs` |
| Année tapée | Exif `DateTimeOriginal`, au 1er juillet à midi |
| Mots-clés, légende | XMP `dc:subject`, `dc:description` |
| « Déchirée », « abîmée » | Mots-clés, plus « à réparer » et l'étiquette rouge `xmp:Label` |

Quand le fichier contient une seule photo, `inherit()` reprend en plus sa date, sa légende, ses mots-clés et ses visages, dont les coordonnées suivent le nouveau cadre. Un bloc illisible ne doit jamais empêcher l'enregistrement.

## Ce que retient le navigateur

| Où | Clé | Contenu |
|---|---|---|
| `localStorage` | `decoupe-reglages` | Nom, année, mots-clés et réglages |
| | `decoupe-vus` | Scans déjà enregistrés |
| | `decoupe-zip` | Prochain numéro dans un ZIP |
| | `decoupe-langue` | Langue choisie |
| IndexedDB | base `decoupe-photos`, magasin `h` | Dossiers choisis : `in` et `out` |

Ces clés sont en service : les renommer ferait perdre leurs réglages aux utilisateurs.

## Textes et langues

`src/i18n/fr.ts` fixe la liste des textes ; `src/i18n/en.ts` est typé d'après lui, donc un oubli est une erreur de type. Dans le code, un texte s'écrit `T.cle`, ou `T.cle(valeur)` s'il contient une valeur.

Dans `src/page.html`, la clé cherchée est dans `T.page` :

| Attribut | Remplit |
|---|---|
| `data-t` | Le texte |
| `data-t-html` | Le contenu avec ses balises (nos fichiers seulement, jamais une saisie) |
| `data-t-title`, `data-t-placeholder`, `data-t-aria-label` | L'attribut du même nom |

`index.html` suit le choix retenu, puis la langue du navigateur, puis l'anglais. `fr/` et `en/` gardent leur langue (`data-fixed`), pour les moteurs de recherche.

### Ajouter une langue

1. Copier `src/i18n/en.ts` et `src/i18n/guide.en.html`, puis les traduire.
2. L'ajouter à `LANGUAGES`, dans `src/i18n/index.ts`.
3. Ajouter `docs/apercu.xx.png` (1200 × 630) et `docs/demo.xx.png`, les autoriser dans `.gitignore`, et compléter les listes de langues dans `tests/repository.spec.js`, `tests/languages.spec.js` et `tests/mobile.spec.js`.
4. Ajouter la page à `lint:html` dans `package.json`, et le dossier `xx/` à `.prettierignore` et à `eslint.config.js`.
5. Lancer `npm run build`. Le menu, l'adresse `/xx/` et le plan du site suivent tout seuls.

## Apparence

`src/style.css` commence par les variables : couleurs, espacements, rayons, tailles. Les employer plutôt que des valeurs écrites en dur.

- Le bleu sert à l'action et à la sélection, jamais à un état.
- Vert, orange et beige sont des états (bon, à vérifier, modifié), toujours doublés d'un mot ou d'un signe.
- Un seul bouton `.main` par zone ; `.quiet` pour les commandes secondaires.
- Sous 900 px de large ou 620 px de haut, la page défile. Sous 700 px, c'est la version téléphone : une colonne, et Enregistrer fixé en bas.
- Accessibilité : WCAG 2.2 AA, vérifiée par axe. Tout se fait aussi au clavier.

## Diagnostic

Réglages, puis « Copier le diagnostic » : `diagnose()` copie en JSON les réglages, les cadres, les raisons de douter et des profils de bords du scan affiché. Ni image, ni nom, ni légende. C'est le premier élément à demander quand un cadre est mauvais.

## Publication

- **Site** : GitHub Pages sert la racine de `main`. Un envoi sur `main` est en ligne en une minute environ.
- **CI** : `.github/workflows/ci.yml` (code, tests sur quatre navigateurs, sécurité des workflows) et `.github/workflows/codeql.yml`.
- **Moteurs de recherche** : balises et plan du site dans `scripts/head.mjs`, résumé pour les assistants dans `llms.txt`. Le fichier `.txt` au nom en hexadécimal est la clé publique IndexNow : ne pas le supprimer.
